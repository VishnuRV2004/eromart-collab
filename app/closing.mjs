import {amount,creditDue,drawerTotal,receiptTenders,receiptPaymentChanges,tenders} from './pos.mjs';
import {cakeDue,isOpenCake} from './cakes.mjs';

export const localDay=(value=new Date())=>[value.getFullYear(),String(value.getMonth()+1).padStart(2,'0'),String(value.getDate()).padStart(2,'0')].join('-');
const sum=(rows,key='total')=>rows.reduce((value,row)=>value+(row[key] ?? 0),0);
const baseMethods=['Cash','UPI','Card','Online'];
const payments=(rows,methods)=>methods.map(method=>({method,total:sum(rows.flatMap(receiptTenders).filter(row=>row.method===method),'amount')}));
const cashEvents=state=>[['sale',state.receipts],['collection',state.collections],['advance',(state.advances ?? []).filter(row=>row.kind!=='Kept')],['refund',state.refunds],['correction',receiptPaymentChanges(state)]]
  .flatMap(([kind,rows])=>rows.map(row=>({key:kind+':'+row.id,row,sign:kind==='refund'?-1:1})));

export function billingSessionSummary(state,shift) {
  const payments=cashEvents(state).filter(event=>event.row.shiftId===shift.id)
    .flatMap(({row,sign})=>receiptTenders(row).map(tender=>({...tender,amount:sign*tender.amount})))
    .filter(tender=>tenders.includes(tender.method));
  const cash=payments.filter(tender=>tender.method==='Cash');
  return {
    shiftId:shift.id,
    opening:shift.opening,
    cashCollected:sum(cash.filter(row=>row.amount>0),'amount'),
    cashReturned:0-sum(cash.filter(row=>row.amount<0),'amount'),
    upi:sum(payments.filter(row=>row.method==='UPI'),'amount'),
    card:sum(payments.filter(row=>row.method==='Card'),'amount'),
    totalPayments:sum(payments,'amount'),
    cashMovements:sum(shift.movements,'amount'),
    expected:drawerTotal(state,shift),
    openBills:state.orders.filter(row=>row.lines.length).length,
  };
}

export function dailySummary(state,day=localDay()) {
  const inDay=row=>localDay(new Date(row.createdAt))===day;
  const sales=state.receipts.filter(inDay), refunds=state.refunds.filter(inDay);
  const collections=state.collections.filter(inDay);
  const advances=(state.advances ?? []).filter(inDay);
  const deposits=advances.filter(row=>row.kind==='Advance');
  const depositRefunds=advances.filter(row=>row.kind==='Refund');
  const methods=[...baseMethods,...(state.receipts.some(row=>row.method==='Marketplace')?['Marketplace']:[]),
    ...([...collections,...refunds].flatMap(receiptTenders).some(row=>row.method==='Bank transfer')?['Bank transfer']:[])];
  const incoming=payments([...sales,...collections,...deposits,...depositRefunds,...receiptPaymentChanges(state).filter(inDay)],methods);
  const outgoing=payments(refunds,methods);
  const byMethod=incoming.map((row,index)=>({...row,total:row.total-outgoing[index].total}));
  return {day,billCount:sales.length,sales:sum(sales),salesTax:sum(sales,'tax'),salesRefunds:sum(refunds),
    refundCount:refunds.length,netSales:sum(sales)-sum(refunds),netTax:sum(sales,'tax')-sum(refunds,'tax'),
    advanceReceived:sum(deposits),advanceRefunded:0-sum(depositRefunds),netAdvances:sum(deposits)+sum(depositRefunds),
    retainedIncome:0-sum(advances.filter(row=>row.kind==='Kept')),creditCollections:sum(collections),
    creditSales:sum(sales.filter(row=>row.method==='Credit')),byMethod,collected:sum(byMethod)};
}

export function unpaidBills(state) {
  const open=state.orders.filter(row=>row.lines.length).map(row=>({id:row.id,label:row.table?'Table '+row.table:'Open bill '+row.number,
    total:amount(row,state.taxBasisPoints).total,pendingPayment:Boolean(row.gateway)}));
  const credit=state.receipts.filter(row=>creditDue(state,row)>0).map(row=>({id:row.id,label:row.customerName || 'Credit customer',total:creditDue(state,row)}));
  const cakes=(state.cakeOrders ?? []).filter(isOpenCake).filter(row=>cakeDue(state,row)>0)
    .map(row=>({id:row.id,label:row.number+' · '+row.customerName,total:cakeDue(state,row),pickupAt:row.pickupAt}));
  return {open,credit,cakes,total:sum([...open,...credit,...cakes]),pendingPayments:open.filter(row=>row.pendingPayment).length};
}

export function closingPreview(state,now=new Date()) {
  const summary=dailySummary(state,localDay(now));
  const unpaid=unpaidBills(state);
  const shift=state.shifts.find(row=>!row.closedAt);
  const last=(state.closings ?? []).filter(row=>localDay(new Date(row.closedAt))===summary.day).sort((a,b)=>b.closedAt.localeCompare(a.closedAt))[0];
  let drawer;
  if (shift) drawer={shiftId:shift.id,openedAt:shift.openedAt,opening:shift.opening,
    cashIn:sum(shift.movements.filter(row=>row.amount>0),'amount'),cashOut:0-sum(shift.movements.filter(row=>row.amount<0),'amount'),
    expected:drawerTotal(state,shift),scope:'shift'};
  else {
    const start=last?.closedAt ?? summary.day+'T00:00:00';
    const since=event=>{
      const date=new Date(event.row.createdAt),cutoff=new Date(start);
      return date<=now&&(date>cutoff||date.getTime()===cutoff.getTime()&&(!last||Array.isArray(last.boundary)&&!last.boundary.includes(event.key)));
    };
    const cash=cashEvents(state).filter(since).reduce((value,event)=>value+event.sign*receiptTenders(event.row)
      .filter(row=>row.method==='Cash').reduce((sum,row)=>sum+row.amount,0),0);
    drawer={shiftId:null,openedAt:start,opening:0,cashIn:0,cashOut:0,expected:cash,scope:'since-close'};
  }
  const reference={summary,unpaid,drawer};
  return {...reference,token:JSON.stringify(reference)};
}

export function closeRegister(state,{counted,notes='',acknowledged=false,token,operationId},now=new Date()) {
  const existing=(state.closings ?? []).find(row=>operationId && row.operationId===operationId);
  if (existing) {
    if(existing.counted!==counted || existing.notes!==notes.trim())throw new Error('This closing request was already used. Open a new review.');
    return existing;
  }
  if (!Number.isSafeInteger(counted)||counted<0) throw new Error('Enter the cash counted as zero or a positive amount.');
  const preview=closingPreview(state,now);
  if (token!==preview.token) throw new Error('Transactions changed. Review the updated totals before closing.');
  if (preview.unpaid.pendingPayments) throw new Error('Resolve pending online payments before closing the drawer.');
  if (preview.unpaid.total && !acknowledged) throw new Error('Confirm that unpaid bills and future cake balances will stay open.');
  const difference=counted-preview.drawer.expected;
  if (difference && !notes.trim()) throw new Error('Add a short note explaining the cash difference.');
  const record={id:'DC-'+crypto.randomUUID(),operationId,closedAt:now.toISOString(),day:preview.summary.day,
    summary:structuredClone(preview.summary),drawer:structuredClone(preview.drawer),unpaid:structuredClone(preview.unpaid),
    counted,difference,notes:notes.trim(),boundary:cashEvents(state).filter(event=>new Date(event.row.createdAt).getTime()===now.getTime()).map(event=>event.key)};
  if (preview.drawer.shiftId) {
    const shift=state.shifts.find(row=>row.id===preview.drawer.shiftId);
    Object.assign(shift,{expected:preview.drawer.expected,counted,closedAt:record.closedAt});
  }
  (state.closings ??= []).unshift(record);
  return record;
}

export function pickupPlanner(state,now=new Date()) {
  const today=localDay(now),next=new Date(now);next.setDate(next.getDate()+1);
  const tomorrow=localDay(next);
  const open=(state.cakeOrders ?? []).filter(isOpenCake).sort((a,b)=>a.pickupAt.localeCompare(b.pickupAt));
  return {today:open.filter(row=>row.pickupAt.slice(0,10)===today),tomorrow:open.filter(row=>row.pickupAt.slice(0,10)===tomorrow),
    overdue:open.filter(row=>new Date(row.pickupAt)<now),open,done:(state.cakeOrders ?? []).filter(row=>!isOpenCake(row))};
}
