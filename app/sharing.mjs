import {cakeTotal,cakePaid,cakeDue} from './cakes.mjs';
const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(value/100);

export function whatsappPhone(value) {
  const raw=String(value ?? '').trim();
  if (!/^[+\d\s()-]+$/.test(raw)) throw new Error('Enter a valid phone number.');
  let digits=raw.replace(/\D/g,'');
  if(digits.startsWith('00'))digits=digits.slice(2);
  if(digits.length===10 && !raw.startsWith('+') && !raw.startsWith('00'))digits='91'+digits;
  if(!/^[1-9]\d{10,14}$/.test(digits))throw new Error('Use a country code, or enter a 10-digit Indian mobile number.');
  return digits;
}

export function whatsappLink(phone,message) {
  if (!String(message).trim())throw new Error('Enter a message to share.');
  return 'https://wa.me/'+whatsappPhone(phone)+'?text='+encodeURIComponent(message);
}

export function receiptWhatsapp(receipt,settings,phone) {
  const lines=[
    settings?.name||'Eromart POS',
    'Receipt '+receipt.id,
    ...receipt.lines.map(line=>line.qty+' × '+(line.printName||line.name)+' · '+money(line.qty*line.price)),
    receipt.discount?'Discount: '+money(receipt.discount):'',
    receipt.tax?'Tax: '+money(receipt.tax):'',
    (receipt.method==='Credit'?'Charged to account: ':'Total paid: ')+money(receipt.total),
    'Payment: '+receipt.method,
    settings?.footer||'Thank you!'
  ];
  return whatsappLink('+'+phone,lines.filter(Boolean).join('\n'));
}

export function cakeConfirmation(state,order) {
  const business=state.receiptSettings?.name || 'Eromart';
  const lines=[business,'Cake order '+order.number,'Hello '+order.customerName+',',order.name+' · '+order.weight/1000+' kg',
    order.flavour,order.eggless?'Eggless':'With egg',order.message&&'Cake message: '+order.message,
    'Pickup: '+new Date(order.pickupAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}),
    'Total: '+money(cakeTotal(order))];
  if(order.status==='Cancelled')lines.push('Order cancelled','Amount retained after refunds: '+money(cakePaid(state,order)));
  else if(order.status==='Collected')lines.push('Collected and paid in full','Bill: '+order.receiptId);
  else lines.push('Advance paid: '+money(cakePaid(state,order)),'Balance at pickup: '+money(cakeDue(state,order)));
  return lines.filter(Boolean).join('\n');
}
