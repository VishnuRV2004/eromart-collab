import {creditDue,customerDue,receiptTenders,refundBill,returnableLines,quoteReturn,openOrder,addLine,makeTicket,
  checkOrderStock,amount,settle,modes,tables,tenders,paymentBalances,currentPayment} from './pos.mjs';
import {billingSplit} from './billing-model.mjs';

export const returnReasons=['Incorrect item','Quality issue','Order cancelled after payment','Customer request','Other'];
export const receiptDay=value=>new Date(value).toLocaleDateString('sv-SE');
export function shiftReceiptDay(day,offset) {
  const date=new Date(day+'T12:00:00');date.setDate(date.getDate()+offset);return receiptDay(date);
}
const validDay=day=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&receiptDay(day+'T12:00:00')===day;
export const validReceiptRange=(from,to)=>validDay(from)&&validDay(to)&&from<=to;
export const receiptCashier=receipt=>receipt.staff||receipt.cashierName||receipt.cashier||'Counter 01';
export const receiptRegister=receipt=>receipt.registerName||receipt.register||'Counter 01';
export const receiptCustomer=receipt=>receipt.customerName||'Walk-in customer';
const sum=(rows,key)=>rows.reduce((total,row)=>total+(row[key]||0),0);
export function receiptInfo(state,receipt) {
  const refunds=state.refunds.filter(row=>row.receiptId===receipt.id);
  const returned=sum(refunds,'total'),due=creditDue(state,receipt);
  const originalPaid=sum(receiptTenders(receipt).filter(row=>row.method!=='Credit'),'amount');
  const received=receipt.method==='Credit'?sum(state.collections.filter(row=>row.receiptId===receipt.id),'total'):originalPaid;
  const refundedPayments=sum(refunds.flatMap(receiptTenders).filter(row=>row.method!=='Credit'),'amount');
  const status=returned>0?(returned>=receipt.total?'Refunded':'Partially refunded'):due>0?'Credit due':'Paid';
  return {refunds,returned,due,originalPaid,received,retained:received-refundedPayments,status,payment:currentPayment(state,receipt)};
}
export function receiptRange(state,from,to) {
  const valid=validReceiptRange(from,to);
  const inside=row=>valid&&receiptDay(row.createdAt)>=from&&receiptDay(row.createdAt)<=to;
  const receipts=state.receipts.filter(inside);
  const originals=new Map(state.receipts.map(receipt=>[receipt.id,receipt]));
  const returns=state.refunds.filter(inside).map(refund=>({receipt:originals.get(refund.receiptId),refund})).filter(row=>row.receipt);
  const info=receipts.map(receipt=>receiptInfo(state,receipt));
  return {valid,receipts,returns,summary:{issued:receipts.length,billed:sum(receipts,'total'),
    payments:info.reduce((total,row)=>total+row.originalPaid,0),refunds:returns.reduce((total,row)=>total+row.refund.total,0)},
    counts:{all:receipts.length,paid:info.filter((row,i)=>!row.due&&(row.returned<receipts[i].total||!receipts[i].total)).length,
      credit:info.filter(row=>row.due>0).length,returns:returns.length}};
}
export function receiptRows(state,filters) {
  const range=receiptRange(state,filters.from,filters.to);
  const query=(filters.query||'').trim().toLowerCase();
  const source=filters.tab==='returns'?range.returns:range.receipts.map(receipt=>({receipt}));
  return source.filter(({receipt,refund})=>{
    const info=receiptInfo(state,receipt);
    if(filters.type&&receipt.mode!==filters.type||filters.payment&&info.payment!==filters.payment||filters.cashier&&receiptCashier(receipt)!==filters.cashier) return false;
    if(filters.tab==='paid'&&(info.due||receipt.total>0&&info.returned>=receipt.total)) return false;
    if(filters.tab==='credit'&&!info.due) return false;
    return !query||[receipt.id,receipt.sourceReceiptId,receiptCustomer(receipt),receipt.customerPhone,receipt.mode,receipt.table,receiptCashier(receipt),receipt.method,info.payment,
      ...receiptTenders(receipt).map(row=>row.method),...receipt.lines.map(line=>line.name),refund?.id,refund?.reason,refund?.note].join(' ').toLowerCase().includes(query);
  }).sort((a,b)=>{
    const value=row=>filters.sort==='amount'?(row.refund||row.receipt).total:filters.sort==='id'?(row.refund||row.receipt).id:Date.parse((row.refund||row.receipt).createdAt);
    const x=value(a),y=value(b);
    return (typeof x==='number'?x-y:String(x).localeCompare(String(y),undefined,{numeric:true}))*(filters.direction===1?1:-1);
  });
}
export function receiptCsv(state,filters) {
  const rows=receiptRows(state,filters),returns=filters.tab==='returns';
  const head=returns?['Return','Receipt','Date','Reason','Refund amount INR','Methods']:['Receipt','Customer','Order type','Date','Payment','Status','Original total INR','Refunded INR','Outstanding INR','Cashier'];
  const values=rows.map(({receipt,refund})=>{
    const info=receiptInfo(state,receipt);
    return refund?[refund.id,receipt.id,refund.createdAt,refund.reason,(refund.total/100).toFixed(2),receiptTenders(refund).map(row=>row.method).join('+')]:
      [receipt.id,receiptCustomer(receipt),receipt.mode,receipt.createdAt,info.payment,info.status,(receipt.total/100).toFixed(2),(info.returned/100).toFixed(2),(info.due/100).toFixed(2),receiptCashier(receipt)];
  });
  const quote=value=>'"'+String(value??'').replace(/^(\s*[=+\-@])/,"'$1").replaceAll('"','""')+'"';
  return '\ufeff'+[head,...values].map(row=>row.map(quote).join(',')).join('\r\n');
}
export function recordReceiptReturn(state,{receiptId,quantities,reason,notes='',confirmed,operationId}) {
  const existing=operationId&&state.refunds.find(row=>row.receiptId===receiptId&&row.operationId===operationId);
  if(existing) return existing;
  const receipt=state.receipts.find(row=>row.id===receiptId);
  if(!receipt) throw new Error('This receipt is unavailable.');
  if(creditDue(state,receipt)>0) throw new Error('Settle the outstanding credit before returning items.');
  if(!returnReasons.includes(reason)||reason==='Other'&&!notes.trim()) throw new Error('Choose a return reason and add notes for Other.');
  const refund=refundBill(state,receiptId,reason,false,confirmed,quantities,operationId,false);
  refund.note=notes.trim();refund.processedBy=state.cashierName||'Counter 01';
  return refund;
}

export function receiptEditVersion(state,id) {
  return JSON.stringify({receipt:state.receipts.find(row=>row.id===id),refunds:state.refunds.filter(row=>row.receiptId===id),
    collections:state.collections.filter(row=>row.receiptId===id)});
}

function editContact(state,input) {
  const account=input.customerId?state.customers.find(row=>row.id===input.customerId):null;
  if(input.customerId&&!account) throw new Error('Choose an available customer account.');
  const name=String(input.customerName??account?.name??'').trim();
  const phone=String(input.customerPhone??account?.phone??'').trim();
  if(name.length>120||phone.length>60||phone&&!/\d/.test(phone)||(phone||account)&&!name) throw new Error('Enter a customer name and valid phone number.');
  return {customerId:account?.id,customerName:name||undefined,customerPhone:name?phone:undefined};
}

function validateChannel(state,mode,table,historicalTable) {
  if(!modes.includes(mode)) throw new Error('Choose a valid order type.');
  if(mode==='Dine-in'&&!(state.dining?.tables.map(row=>row.id) ?? tables).includes(table)&&!(historicalTable&&table===historicalTable)) throw new Error('Choose a valid dine-in table.');
}

function additionalOrder(state,receipt,input,contact,commit=false) {
  const additions=input.additions||[];
  if(!additions.length) return null;
  const mode=input.additionMode||'Pickup',table=input.additionTable||null;
  validateChannel(state,mode,table);
  if(mode==='Dine-in'&&state.orders.some(row=>row.table===table)) throw new Error('This table already has an open bill. Choose a different table for the additional order.');
  const seating=mode==='Dine-in'&&state.dining?.tables.find(row=>row.id===table);
  if(seating&&(['cleaning','disabled'].includes(seating.status)||seating.reservation)) throw new Error('This table is not ready for seating.');
  const order=commit?openOrder(state,mode,table,receipt.location):{mode,table:mode==='Dine-in'?table:null,location:receipt.location,lines:[],taxBasisPoints:state.taxBasisPoints,
    untaxed:state.taxOff,gst:!state.taxOff&&Boolean(state.gst?.gstin)};
  for(const row of additions) {
    const item=state.menu.find(item=>item.id===row.id);
    if(!item||!item.active||!Number.isSafeInteger(row.qty)||row.qty<1||row.qty>100) throw new Error('Choose an available menu item and a quantity from 1 to 100.');
    for(let n=0;n<row.qty;n++) addLine(order,item);
  }
  checkOrderStock(state,order);
  Object.assign(order,contact,{sourceReceiptId:receipt.id,note:[input.additionNote?.trim(),`Additional items for ${receipt.id}`].filter(Boolean).join(' · ')});
  return order;
}

export function quoteReceiptEdit(state,id,input) {
  const receipt=state.receipts.find(row=>row.id===id);
  if(!receipt) throw new Error('This receipt is unavailable.');
  if(input.version&&input.version!==receiptEditVersion(state,id)) throw new Error('This receipt changed while you were editing. Reopen the editor and review the latest details.');
  validateChannel(state,input.mode,input.table,receipt.mode==='Dine-in'?receipt.table:undefined);
  const contact=editContact(state,input),remaining=returnableLines(state,receipt),remove=new Map();
  const kept=input.kept instanceof Map?input.kept:new Map(remaining.map(line=>[line.id,line.remaining]));
  if([...kept.keys()].some(key=>!remaining.some(line=>line.id===key))) throw new Error('An original receipt item is unavailable. Reopen the editor.');
  for(const line of remaining) {
    const qty=kept.has(line.id)?kept.get(line.id):line.remaining;
    if(!Number.isSafeInteger(qty)||qty<0||qty>line.remaining) throw new Error(`Keep between 0 and ${line.remaining} for ${line.name}. Add extra quantities under Additional items.`);
    if(qty<line.remaining) remove.set(line.id,line.remaining-qty);
  }
  const refund=remove.size?quoteReturn(state,receipt,remove):null;
  const order=additionalOrder(state,receipt,input,contact);
  const extra=order?amount(order,state.taxBasisPoints):{subtotal:0,tax:0,total:0};
  const externalRefund=(refund?.tenders||[]).filter(row=>row.method!=='Credit').reduce((sum,row)=>sum+row.amount,0);
  const creditReduction=(refund?.tenders||[]).filter(row=>row.method==='Credit').reduce((sum,row)=>sum+row.amount,0);
  const sourceDue=creditDue(state,receipt)-creditReduction;
  if(receipt.method==='Credit'&&sourceDue>0&&contact.customerId!==receipt.customerId) {
    const customer=state.customers.find(row=>row.id===contact.customerId);
    if(!customer||sourceDue>customer.limit-customerDue(state,customer.id)) throw new Error('Choose a customer account with enough available credit for this receipt.');
  }
  const method=input.additionPayment||'open';
  if(order&&!['open','Cash','UPI','Card','Credit'].includes(method)) throw new Error('Choose a payment method for the additional items.');
  if(order&&method==='Credit') {
    const customer=state.customers.find(row=>row.id===contact.customerId);
    let due=customer?customerDue(state,customer.id):0;
    if(contact.customerId===receipt.customerId) due-=creditReduction;
    else if(receipt.method==='Credit') due+=sourceDue;
    if(!customer||extra.total>customer.limit-due) throw new Error('Choose a customer account with enough available credit for the additional items.');
  }
  const beforeTotal=receipt.total-state.refunds.filter(r=>r.receiptId===id).reduce((n,r)=>n+r.total,0);
  const revisedTotal=beforeTotal-(refund?.total||0)+extra.total;
  const target=input.paymentMethod||'keep', current=currentPayment(state,receipt);
  const changing=target!=='keep'&&(target!==current||target==='Split');
  let paymentChange=null;
  const flows=new Map();const flow=(m,v)=>{if(m!=='Credit'&&v)flows.set(m,(flows.get(m)||0)+v);};
  for(const p of refund?.tenders||[]) flow(p.method,-p.amount);
  if(changing){
    if(!(tenders.includes(target)||target==='Split'&&input.quickBill)||![...tenders,'Split'].includes(receipt.method)||receipt.gateway||receipt.advances?.length) throw new Error('This payment cannot be switched here.');
    const returned=paymentBalances(state,receipt).map(p=>({method:p.method,amount:p.amount-(refund?.tenders||[]).filter(r=>r.method===p.method).reduce((n,r)=>n+r.amount,0)})).filter(p=>p.amount>0);
    const collected=beforeTotal-(refund?.total||0);
    if(collected<0||returned.reduce((n,p)=>n+p.amount,0)!==collected) throw new Error('Payment balance does not match the receipt.');
    if(collected) {
      const split=target==='Split'?billingSplit(input.paymentSplit??{}):null;
      if(split&&(split.length<2||sum(split,'amount')!==collected))
        throw new Error(`Split at least two payments across the remaining ₹${(collected/100).toFixed(2)} on the original bill.`);
      if(!split||returned.length!==split.length||split.some(tender=>!returned.some(row=>row.method===tender.method&&row.amount===tender.amount))) {
        paymentChange={method:target,returned,collected,...(split?{tenders:split}:{})};
        returned.forEach(p=>flow(p.method,-p.amount));
        (split??[{method:target,amount:collected}]).forEach(p=>flow(p.method,p.amount));
      }
    }
  }
  if(['Cash','UPI','Card'].includes(method)) flow(method,extra.total);
  const cashFlows=[...flows].map(([method,amount])=>({method,amount})).filter(p=>p.amount!==0);
  const toReturn=cashFlows.filter(p=>p.amount<0).reduce((n,p)=>n-p.amount,0),toCollect=cashFlows.filter(p=>p.amount>0).reduce((n,p)=>n+p.amount,0);
  return {contact,remove,refund,externalRefund,creditReduction,extra,sourceDue,beforeTotal,revisedTotal,paymentChange,cashFlows,toReturn,toCollect,
    additionalItems:order?.lines||[],payment:method};
}

export function editReceipt(state,id,input) {
  const existing=state.receipts.find(row=>row.id===id)?.edits?.find(row=>input.operationId&&row.operationId===input.operationId);
  if(existing) return existing;
  const quote=quoteReceiptEdit(state,id,input);
  if(!String(input.reason||'').trim()) throw new Error('Enter a reason for the receipt change.');
  if(quote.toReturn&&!input.refundConfirmed) throw new Error('Confirm that the refund has been paid outside Eromart.');
  if(quote.toCollect&&!input.paymentConfirmed) throw new Error('Confirm that the additional payment has been received.');
  // Commit all related records together; a failed stock or payment check leaves the register intact.
  const next=structuredClone(state),receipt=next.receipts.find(row=>row.id===id);
  const before={customerId:receipt.customerId,customerName:receipt.customerName,customerPhone:receipt.customerPhone,
    mode:receipt.mode,table:receipt.table,note:receipt.note};
  receipt.originalDetails??=structuredClone(before);
  const operationId=input.operationId||crypto.randomUUID();
  const refund=quote.refund?refundBill(next,id,`Receipt edit: ${input.reason.trim()}`,false,true,quote.remove,operationId+':return',false):null;
  if(refund) {refund.note='Items removed while editing '+id;refund.processedBy=next.cashierName||'Counter 01';}
  Object.assign(receipt,quote.contact,{mode:input.mode,table:input.mode==='Dine-in'?input.table:null,note:String(input.note||'').trim()});
  for(const ticket of next.tickets.filter(ticket=>ticket.orderId===receipt.orderId&&['New','Preparing','Ready'].includes(ticket.status))) {
    ticket.mode=receipt.mode;ticket.table=receipt.table;
  }
  const order=additionalOrder(next,receipt,input,quote.contact,true);
  let ticket=null,additionalReceipt=null;
  if(order) {
    order.receiptEditOperation=operationId;
    if(!(input.quickBill&&order.mode==='Quick bill')&&order.lines.some(line=>!line.service&&!line.noKitchen&&line.qty>line.sent)) ticket=makeTicket(next,order);
    if(quote.payment!=='open') {
      additionalReceipt=settle(next,order,quote.payment,quote.payment==='Cash'?quote.extra.total:0,[],quote.contact.customerId);
      additionalReceipt.cashierName=receiptCashier(receipt);additionalReceipt.registerName=receiptRegister(receipt);
    }
  }
  const after={customerId:receipt.customerId,customerName:receipt.customerName,customerPhone:receipt.customerPhone,
    mode:receipt.mode,table:receipt.table,note:receipt.note};
  const edit={id:'A-'+operationId,operationId,createdAt:new Date().toISOString(),reason:input.reason.trim(),before,after,
    removed:quote.refund?.lines.map(line=>({id:line.id,name:line.name,qty:line.qty}))||[],refundId:refund?.id,
    added:(order?.lines||[]).map(line=>({id:line.id,name:line.name,qty:line.qty})),
    orderId:order?.id,ticketId:ticket?.id,additionalReceiptId:additionalReceipt?.id,additionalMode:order?.mode,
    additionalTotal:quote.extra.total,refundTotal:quote.refund?.total||0,
    ...(quote.paymentChange?{paymentChange:{...quote.paymentChange,shiftId:next.shifts.find(s=>!s.closedAt)?.id}}:{})};
  (receipt.edits??=[]).unshift(edit);
  Object.assign(state,next);
  return edit;
}
