import {checkoutUpiRequest, upiAmountMarkup} from './upi-qr.mjs';
import { receiptTenders } from './pos.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const decimal = value => (value / 100).toLocaleString('en-IN', {minimumFractionDigits:2,maximumFractionDigits:2});
const money = value => '₹' + decimal(value);
const date = value => new Date(value).toLocaleString('en-IN', {dateStyle:'medium',timeStyle:'short'});
const text = value => '<bdi dir="auto">' + escape(value) + '</bdi>';
const row = (label, value, className='') => '<div class="receipt-row '+className+'"><span>'+escape(label)+'</span><strong>'+value+'</strong></div>';

export function receiptPrintConfig(state) {
  const config=state.receiptSettings??{};
  const quick=state.subscription?.plan==='quick-bill';
  return {...config,gstin:state.gst?.gstin??config.gstin,fssai:config.fssai??state.gst?.fssai,
    showPayments:config.showPayments??!quick,showFssai:config.showFssai??!quick};
}

export function receiptLogoMarkup(value) {
  const valid=typeof value==='string'&&value.length<=360000&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(value);
  return valid?'<img class="receipt-logo" src="'+value+'" alt="Business logo">':'';
}

export async function readReceiptLogo(file) {
  const imageTypes=['image/png','image/jpeg','image/webp'];
  if(!file.size||file.size>5*1024*1024||!imageTypes.includes(file.type)) {
    throw Error('Choose a PNG, JPEG or WebP image up to 5 MB.');
  }
  let bitmap;
  try{bitmap=await createImageBitmap(file);}
  catch{throw Error('This logo could not be opened. Choose another image.');}
  try {
    const scale=Math.min(1,360/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    const logo=canvas.toDataURL('image/png');
    if(!receiptLogoMarkup(logo))throw Error('This logo is too detailed. Choose a smaller image.');
    return logo;
  }finally{bitmap.close();}
}

function header(config, title, id, createdAt, copy=false, referenceLabel='Receipt') {
  return '<article class="print-body receipt-sheet"><header class="receipt-business">'+receiptLogoMarkup(config.logo)+'<h2>'+text(config.name ?? 'Eromart POS')+'</h2>'+
    (config.address?'<p>'+text(config.address)+'</p>':'')+(config.gstin?'<p>GSTIN '+escape(config.gstin)+'</p>':'')+
    (config.showMobile&&config.mobile?'<p>Mobile '+text(config.mobile)+'</p>':'')+
    (config.showFssai!==false&&config.fssai?'<p>FSSAI '+escape(config.fssai)+'</p>':'')+'</header><div class="receipt-document"><h3>'+title+'</h3>'+
    (copy?'<span>Copy</span>':'')+'</div><dl class="receipt-meta">'+(config.showBillNumber===false?'':'<div><dt>'+(referenceLabel==='Receipt'?'Bill number':referenceLabel)+'</dt><dd>'+text(id)+'</dd></div>')+
    '<div><dt>Date</dt><dd>'+escape(date(createdAt))+'</dd></div>';
}

function customer(receipt) {
  return '<div><dt>Customer</dt><dd>'+text(receipt.customerName || 'Walk-in customer')+
    (receipt.customerPhone?'<span class="receipt-contact">'+text(receipt.customerPhone)+'</span>':'')+
    (receipt.customerGstin?'<span class="receipt-contact">GSTIN '+escape(receipt.customerGstin)+'</span>':'')+'</dd></div>';
}

function saleTitle(receipt) {
  if (!receipt.gstin) return 'Customer receipt';
  const taxed=receipt.taxes.filter(group=>group.rate).length;
  return !taxed?'Bill of supply':taxed<receipt.taxes.length?'Invoice-cum-bill of supply':'Tax invoice';
}
function taxRows(receipt) {
  if (receipt.taxes && !receipt.taxes.length) return '';
  if (!receipt.gstin) return row('Tax',money(receipt.tax));
  return receipt.taxes.filter(group=>group.rate).sort((a,b)=>a.rate-b.rate).map(group=>['CGST','SGST'].map(name=>
    row(name+' '+group.rate/200+'% on '+money(group.taxable),money(group.tax/2))).join('')).join('');
}

function footer(config) {
  const message=config.footer ?? 'Thank you for your visit';
  return (message?'<footer class="receipt-footer">'+text(message)+'</footer>':'')+'</article>';
}

export function saleReceipt(receipt, config={}, {copy=false, due=0, refunded=0}={}) {
  const payments=receiptTenders(receipt);
  const cash=payments.find(payment=>payment.method==='Cash');
  const payee=receipt.upiPayee ?? config;
  const upi=payments.filter(payment=>payment.method==='UPI').reduce((sum,payment)=>sum+payment.amount,0);
  const request=config.showUpiQr!==false && !receipt.deletedAt && !refunded && !receipt.gateway
    ? checkoutUpiRequest(payee,{UPI:(upi/100).toFixed(2)},receipt.total,{id:receipt.orderId ?? receipt.id}) : null;
  const units=receipt.lines.reduce((total,line)=>total+line.qty,0);
  return header({...config,gstin:receipt.gstin},saleTitle(receipt),receipt.id,receipt.createdAt,copy)+
    '<div><dt>Order type</dt><dd>'+text(receipt.mode)+'</dd></div>'+
    (receipt.table?'<div><dt>Table</dt><dd>'+text(receipt.table)+'</dd></div>':'')+
    (receipt.cakeOrderNumber?'<div><dt>Cake order</dt><dd>'+text(receipt.cakeOrderNumber)+'</dd></div>':'')+
    (receipt.staff?'<div><dt>Cashier</dt><dd>'+text(receipt.staff)+'</dd></div>':'')+customer(receipt)+'</dl>'+
    '<table class="receipt-items"><thead><tr><th scope="col">Item / qty × rate</th><th scope="col">Amount (₹)</th></tr></thead><tbody>'+
    receipt.lines.map(line=>'<tr><td><b class="receipt-item-name">'+text(line.printName||line.name)+'</b><span class="receipt-item-detail">'+
      line.qty+' × '+money(line.price)+(config.hsn?'<span class="receipt-hsn">HSN '+escape(line.hsn || '—')+'</span>':'')+
      '</span>'+(line.comboName?'<span class="receipt-item-detail">'+text('Meal: '+line.comboName)+'</span>':'')+(receipt.cakeDetails?'<span class="receipt-item-detail">'+text([receipt.cakeDetails.flavour,receipt.cakeDetails.eggless?'Eggless':'With egg',
        receipt.cakeDetails.message&&'Message: '+receipt.cakeDetails.message].filter(Boolean).join(' · '))+'</span>':'')+
      '</td><td>'+decimal(line.qty*line.price)+'</td></tr>').join('')+'</tbody></table>'+
    '<p class="receipt-item-count">'+receipt.lines.length+(receipt.lines.length===1?' item':' items')+' · '+units+(units===1?' unit':' units')+'</p><section class="receipt-totals" aria-label="Bill totals">'+
    row('Subtotal',money(receipt.subtotal))+(receipt.discount?row('Discount','−'+money(receipt.discount)):'')+
    taxRows(receipt)+row('Total',money(receipt.total),'receipt-grand-total')+'</section>'+
    (config.showPayments!==false?'<section class="receipt-payments" aria-label="Payment"><h3>Payment</h3>'+payments.map(payment=>
      row({Credit:'Charged to account',Advance:'Advance paid'}[payment.method] ?? payment.method,money(payment.amount))).join('')+
    (cash?row('Cash received',money(cash.amount+(receipt.change ?? 0)))+row('Change',money(receipt.change ?? 0)):'')+
    (due>0?row('Current outstanding',money(due)):'')+
    (receipt.gateway?'<p class="receipt-reference">Payment reference '+text(receipt.gateway.paymentId)+'</p>':'')+'</section>':'')+
    (refunded?'<p class="receipt-refunds">Refunds recorded '+money(refunded)+'<span>Original sale totals shown above</span></p>':'')+
    (request?upiAmountMarkup(payee,request,money,true):'')+footer(config);
}

export function collectionReceipt(entry, receipt, config={}, due=0) {
  return header(config,'Credit payment receipt',entry.id,entry.createdAt)+
    '<div><dt>Original bill</dt><dd>'+text(receipt.id)+'</dd></div>'+customer(receipt)+'</dl>'+
    '<section class="receipt-totals" aria-label="Payment received">'+row('Payment method',escape(entry.method))+
    row('Amount received',money(entry.total),'receipt-grand-total')+row('Current outstanding',money(due))+'</section>'+footer(config);
}

export function cakeReceipt(order, {total,paid,payments}, config={}) {
  const cancelled=order.status==='Cancelled', collected=order.status==='Collected';
  return header(config,cancelled?'Cancelled cake order':'Cake order',order.number,order.createdAt,false,'Order')+
    '<div><dt>Pickup</dt><dd>'+escape(date(order.pickupAt))+'</dd></div>'+customer({customerName:order.customerName,customerPhone:order.phone})+'</dl>'+
    '<section class="receipt-totals" aria-label="Cake">'+row('Cake',text(order.name))+row('Weight',order.weight/1000+' kg')+
    (order.flavour?row('Flavour',text(order.flavour)):'')+row('Type',order.eggless?'Eggless':'With egg')+
    (order.message?row('Message',text(order.message)):'')+(order.notes?row('Notes',text(order.notes)):'')+'</section>'+
    '<section class="receipt-payments" aria-label="Payment">'+row(cancelled?'Quoted total with tax':'Total with tax',money(total))+
    payments.map(entry=>row((entry.total<0?'Refund ':'Advance ')+entry.method+' · '+date(entry.createdAt),money(Math.abs(entry.total)))).join('')+
    (collected?row('Paid at collection',money(total-paid))+row('Final bill',text(order.receiptId)):'')+
    row(cancelled?'Amount retained':collected?'Balance due':'Balance at pickup',money(cancelled?paid:collected?0:total-paid),'receipt-grand-total')+'</section>'+footer(config);
}

export function kitchenReceipt(ticket, config={}) {
  return header(config,ticket.kind==='Cancellation'?'Kitchen cancellation':'Kitchen ticket',ticket.id,ticket.createdAt,false,'Ticket')+
    '<div><dt>Order type</dt><dd>'+text(ticket.mode)+'</dd></div>'+
    (ticket.table?'<div><dt>Table</dt><dd>'+text(ticket.table)+'</dd></div>':'')+'</dl>'+
    '<table class="receipt-items receipt-kitchen"><thead><tr><th scope="col">Item</th><th scope="col">Qty</th></tr></thead><tbody>'+
    ticket.lines.map(line=>'<tr><td><b class="receipt-item-name">'+text(line.printName||line.name)+'</b>'+
      (line.modifier?'<span class="receipt-item-detail">'+text(line.modifier)+'</span>':'')+
      (line.cancelled?'<span class="receipt-item-detail">'+line.cancelled+' cancelled</span>':'')+'</td><td>'+line.qty+'</td></tr>').join('')+
    '</tbody></table>'+(ticket.note?'<section class="receipt-note"><h3>Kitchen note</h3><p>'+text(ticket.note)+'</p></section>':'')+'</article>';
}
