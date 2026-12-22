import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,openOrder,addLine,assignCustomer,makeTicket,settle,saveCustomer,creditDue,customerDue,refundBill,paymentBalances,currentPayment,drawerTotal,updateShift,collectCredit} from './app/pos.mjs';
import {editReceipt,quoteReceiptEdit,receiptEditVersion,voidReceipt} from './app/receipts-model.mjs';
import {receiptDay,receiptRows,receiptCsv} from './app/receipts-model.mjs';
import {dailySummary,closingPreview,closeRegister} from './app/closing.mjs';
import {accountingJournal} from './app/accounts.mjs';
import {buildSalesReport,reportDrawer} from './app/reports-model.mjs';
import {sensitiveChanges,recordStaff} from './app/staff.mjs';
import {saveGst} from './app/gst.mjs';

function fixture(method='UPI') {
  const state=initialState([{id:'B01',name:'Bread',price:10000,active:true,stock:25},{id:'B02',name:'Bun',price:3000,active:true,stock:25}]);
  state.taxBasisPoints=0;
  const customer=saveCustomer(state,{name:'Anu',phone:'9000012345',limit:100000});
  const order=openOrder(state,'Dine-in','T01');assignCustomer(state,order,customer.id);
  addLine(order,state.menu[0]);addLine(order,state.menu[0]);
  const ticket=makeTicket(state,order),receipt=settle(state,order,method,method==='Cash'?20000:0);
  const input={customerId:customer.id,customerName:customer.name,customerPhone:customer.phone,mode:receipt.mode,table:receipt.table,
    reason:'Customer request',operationId:crypto.randomUUID()};
  return {state,receipt,customer,ticket,input};
}

test('payment corrections preserve the sale and reconcile drawer, accounting, reports and closing once',()=>{
  const {state,receipt,input}=fixture('Cash');
  updateShift(state,'open',5000);const shift=state.shifts[0];receipt.shiftId=shift.id;
  const original=structuredClone(receipt),stock=state.menu[0].stock;
  const payload={...input,paymentMethod:'UPI',refundConfirmed:true,paymentConfirmed:true};
  const quote=quoteReceiptEdit(state,receipt.id,payload);
  assert.deepEqual(quote.cashFlows,[{method:'Cash',amount:-20000},{method:'UPI',amount:20000}]);
  editReceipt(state,receipt.id,payload);editReceipt(state,receipt.id,payload);
  const saved=state.receipts[0];
  assert.deepEqual(saved.tenders,original.tenders);assert.deepEqual(saved.lines,original.lines);assert.equal(saved.total,original.total);
  assert.equal(saved.edits.length,1);assert.equal(state.menu[0].stock,stock);
  assert.deepEqual(paymentBalances(state,saved),[{method:'UPI',amount:20000}]);assert.equal(currentPayment(state,saved),'UPI');
  assert.equal(drawerTotal(state,shift),5000);assert.equal(reportDrawer(state).corrections,-20000);
  const day=receiptDay(saved.createdAt),daily=dailySummary(state,day);
  assert.equal(daily.byMethod.find(row=>row.method==='Cash').total,0);assert.equal(daily.byMethod.find(row=>row.method==='UPI').total,20000);
  assert.equal(daily.collected,20000);assert.equal(daily.netSales,20000);
  const report=buildSalesReport(state,{from:day,to:day});
  assert.equal(report.payments.find(row=>row.name==='Cash').amount,0);assert.equal(report.payments.find(row=>row.name==='UPI').amount,20000);
  assert.equal(report.reconciliation.difference,0);assert.equal(report.movements.filter(row=>row.kind==='Payment correction').length,2);
  const entries=accountingJournal(state),entry=entries.find(row=>row.summary.startsWith('Payment correction'));
  assert.deepEqual(entry.lines,[{account:'Cash',debit:0,credit:20000},{account:'Payment clearing',debit:20000,credit:0}]);
  assert.equal(entries.flatMap(row=>row.lines).filter(row=>row.account==='Sales').reduce((n,row)=>n+row.credit,0),20000);
  const filters={from:day,to:day,tab:'all',payment:'UPI'};
  assert.equal(receiptRows(state,filters).length,1);assert.match(receiptCsv(state,filters),/UPI/);
  const preview=closingPreview(state);const close=closeRegister(state,{counted:5000,token:preview.token});
  assert.equal(close.difference,0);assert.equal(close.summary.netSales,20000);
});

test('repeated switches and subsequent partial returns refund only the remaining current tenders',()=>{
  const {state,receipt,input}=fixture('Cash');
  editReceipt(state,receipt.id,{...input,paymentMethod:'UPI',refundConfirmed:true,paymentConfirmed:true});
  const refund=refundBill(state,receipt.id,'Customer request',false,true,new Map([['B01',1]]),'after-switch');
  assert.deepEqual(refund.tenders,[{method:'UPI',amount:10000}]);
  editReceipt(state,receipt.id,{...input,operationId:'second-switch',paymentMethod:'Card',refundConfirmed:true,paymentConfirmed:true});
  assert.deepEqual(paymentBalances(state,state.receipts[0]),[{method:'Card',amount:10000}]);
  const final=refundBill(state,receipt.id,'Customer request',false,true,new Map([['B01',1]]),'after-second-switch');
  assert.deepEqual(final.tenders,[{method:'Card',amount:10000}]);
  assert.deepEqual(paymentBalances(state,state.receipts[0]),[]);assert.equal(currentPayment(state,state.receipts[0]),'Card');
});

test('split payment switches return each remaining component without changing original split values',()=>{
  const {state,receipt,input}=fixture();receipt.method='Split';receipt.tenders=[{method:'Cash',amount:5000},{method:'UPI',amount:15000}];
  const quote=quoteReceiptEdit(state,receipt.id,{...input,paymentMethod:'Card',kept:new Map([['B01',1]])});
  assert.deepEqual(quote.refund.tenders,[{method:'Cash',amount:5000},{method:'UPI',amount:5000}]);
  assert.deepEqual(quote.paymentChange.returned,[{method:'UPI',amount:10000}]);
  assert.deepEqual(quote.cashFlows,[{method:'Cash',amount:-5000},{method:'UPI',amount:-15000},{method:'Card',amount:10000}]);
});

test('same-method additions and removals require only the net settlement confirmation',()=>{
  const {state,receipt,input}=fixture('Cash');
  const payload={...input,kept:new Map([['B01',1]]),additions:[{id:'B01',qty:1}],additionMode:'Pickup',additionPayment:'Cash'};
  const quote=quoteReceiptEdit(state,receipt.id,payload);
  assert.equal(quote.toReturn,0);assert.equal(quote.toCollect,0);assert.equal(quote.revisedTotal,20000);
  const edit=editReceipt(state,receipt.id,payload);
  assert.equal(state.refunds[0].total,10000);assert.equal(state.receipts.find(row=>row.id===edit.additionalReceiptId).total,10000);
  assert.equal(dailySummary(state,receiptDay(receipt.createdAt)).collected,20000);
});

test('receipt rates can be corrected and new items use the entered rate without changing net stock',()=>{
  const {state,receipt,input}=fixture('Cash');
  const stock=state.menu[0].stock;
  const change={...input,repriced:new Map([['B01','120.00']]),additionMode:'Pickup',additionPayment:'Cash',paymentConfirmed:true};
  const quote=quoteReceiptEdit(state,receipt.id,change);
  assert.equal(quote.revisedTotal,24000);
  assert.equal(quote.toCollect,4000);
  const edit=editReceipt(state,receipt.id,change);
  assert.equal(state.menu[0].stock,stock);
  assert.equal(state.receipts.find(row=>row.id===edit.additionalReceiptId).lines[0].price,12000);
  const extra={...input,operationId:'new-item-rate',additions:[{id:'B02',qty:2,price:'25.00'}],additionMode:'Pickup',additionPayment:'Cash',paymentConfirmed:true};
  assert.equal(quoteReceiptEdit(state,receipt.id,extra).extra.total,5000);
  assert.throws(()=>quoteReceiptEdit(state,receipt.id,{...extra,additions:[{id:'B02',qty:1,price:'25.123'}]}),/valid item rate/);
});

test('deleting a bill reverses its remaining sale and preserves an owner audit record',()=>{
  const {state,receipt}=fixture('Cash');
  const originalStock=state.menu[0].stock;
  assert.throws(()=>voidReceipt(state,receipt.id,{reason:'Duplicate bill',confirmed:false}),/Confirm/);
  const deleted=voidReceipt(state,receipt.id,{reason:'Duplicate bill',confirmed:true,operationId:'void-test'});
  assert.equal(deleted.deletedReason,'Duplicate bill');
  assert.equal(state.refunds.find(row=>row.id===deleted.deletedRefundId).total,receipt.total);
  assert.equal(state.menu[0].stock,originalStock+2);
  assert.equal(receiptRows(state,{from:receiptDay(receipt.createdAt),to:receiptDay(receipt.createdAt),tab:'all'}).length,0);
  assert.equal(voidReceipt(state,receipt.id,{reason:'Again',confirmed:true}),deleted);
});

test('deleting a credit bill reverses collected payment and clears the customer balance',()=>{
  const {state,receipt,customer}=fixture('Credit');
  collectCredit(state,receipt.id,'Cash',5000,'collection-before-delete');
  assert.equal(customerDue(state,customer.id),15000);
  const deleted=voidReceipt(state,receipt.id,{reason:'Duplicate bill',confirmed:true});
  const reversal=state.refunds.find(row=>row.id===deleted.deletedRefundId);
  assert.deepEqual(reversal.tenders,[{method:'Credit',amount:15000},{method:'Cash',amount:5000}]);
  assert.equal(customerDue(state,customer.id),0);
  assert.equal(dailySummary(state,receiptDay(receipt.createdAt)).netSales,0);
});

test('unsupported or unconfirmed payment switches fail atomically while fully returned receipts stay editable',()=>{
  for(const method of ['Credit','Online','Marketplace','Advance']) {
    const {state,receipt,input}=fixture();receipt.method=method;receipt.tenders=[{method,amount:receipt.total}];
    const before=structuredClone(state);
    assert.throws(()=>editReceipt(state,receipt.id,{...input,paymentMethod:'Card',refundConfirmed:true,paymentConfirmed:true}),/cannot be switched/);
    assert.deepEqual(state,before);
  }
  const {state,receipt,input}=fixture('Cash');const before=structuredClone(state);
  assert.throws(()=>editReceipt(state,receipt.id,{...input,paymentMethod:'Card'}),/refund has been paid/);assert.deepEqual(state,before);
  assert.throws(()=>editReceipt(state,receipt.id,{...input,paymentMethod:'Card',refundConfirmed:true}),/payment has been received/);assert.deepEqual(state,before);
  refundBill(state,receipt.id,'Customer request',false,true,undefined,'full');
  editReceipt(state,receipt.id,{...input,paymentMethod:'Card',customerName:'Corrected'});
  assert.equal(state.receipts[0].customerName,'Corrected');assert.equal(state.receipts[0].edits[0].paymentChange,undefined);
});

test('corrections post on their own date and later shifts leave closed snapshots unchanged',()=>{
  const {state,receipt,input}=fixture('Cash');receipt.createdAt='2026-01-01T12:00:00';
  updateShift(state,'open',0);const shift=state.shifts[0];
  editReceipt(state,receipt.id,{...input,paymentMethod:'UPI',refundConfirmed:true,paymentConfirmed:true});
  const day=receiptDay(new Date()),summary=dailySummary(state,day),report=buildSalesReport(state,{from:day,to:day});
  assert.equal(summary.sales,0);assert.equal(summary.collected,0);assert.equal(summary.byMethod.find(row=>row.method==='Cash').total,-20000);
  assert.equal(report.stats.total,0);assert.equal(report.reconciliation.difference,0);assert.equal(drawerTotal(state,shift),-20000);
  const closed=state.shifts.find(row=>row.id===shift.id);closed.closedAt=new Date().toISOString();closed.expected=-20000;
  updateShift(state,'open',0);
  editReceipt(state,receipt.id,{...input,operationId:'later',paymentMethod:'Cash',refundConfirmed:true,paymentConfirmed:true});
  assert.equal(state.shifts.find(row=>row.id===shift.id).expected,-20000);assert.equal(drawerTotal(state,state.shifts[0]),20000);
  state.shifts=[];assert.equal(closingPreview(state).drawer.expected,0);
});

test('credit returns retain bank transfer collections and edit approvals identify the signed-in operator',()=>{
  const {state,receipt,input}=fixture('Credit');
  collectCredit(state,receipt.id,'Bank transfer',15000,'bank');
  const before=structuredClone(state);
  editReceipt(state,receipt.id,{...input,kept:new Map([['B01',1]]),refundConfirmed:true});
  assert.deepEqual(state.refunds[0].tenders,[{method:'Credit',amount:5000},{method:'Bank transfer',amount:5000}]);
  assert.equal(creditDue(state,state.receipts[0]),0);
  const changes=sensitiveChanges(before,state);assert.equal(changes.some(row=>row.action==='Receipt edited'),true);
  recordStaff(before,state,{name:'Signed-in cashier'},null,changes);
  assert.equal(state.receipts[0].edits[0].staff,'Signed-in cashier');assert.equal(state.refunds[0].staff,'Signed-in cashier');
});

test('GST extra-item preview equals the committed bill and no-kitchen items do not require a ticket',()=>{
  const {state,receipt,input}=fixture();saveGst(state,{rate:'5',gstin:'27AAPFU0939F1ZV',fssai:''});
  state.menu[1].price=3333;state.menu[1].station='No kitchen ticket';
  const payload={...input,additions:[{id:'B02',qty:1}],additionMode:'Pickup',additionPayment:'UPI',paymentConfirmed:true};
  const quote=quoteReceiptEdit(state,receipt.id,payload),edit=editReceipt(state,receipt.id,payload),extra=state.receipts.find(row=>row.id===edit.additionalReceiptId);
  assert.equal(quote.extra.tax,166);assert.equal(extra.total,quote.extra.total);assert.equal(extra.tax,quote.extra.tax);assert.equal(extra.gstin,state.gst.gstin);
  assert.equal(edit.ticketId,undefined);assert.equal(state.tickets.length,1);
});

test('custom dine-in tables work and failed seating commits leave all receipt adjustments intact',()=>{
  const {state,receipt,input}=fixture();state.dining={tables:[{id:'custom',name:'Garden',status:'available'}]};
  editReceipt(state,receipt.id,{...input,mode:'Dine-in',table:'custom'});
  assert.equal(state.receipts[0].table,'custom');
  state.dining.tables[0].status='cleaning';const before=structuredClone(state);
  assert.throws(()=>editReceipt(state,receipt.id,{...input,operationId:'blocked',mode:'Dine-in',table:'custom',additions:[{id:'B02',qty:1}],additionMode:'Dine-in',additionTable:'custom'}),/not ready/);
  assert.deepEqual(state,before);
});

test('receipts from removed tables still accept contact corrections without reopening a retired table',()=>{
  const {state,receipt,input}=fixture();state.dining={tables:[]};
  editReceipt(state,receipt.id,{...input,customerName:'Corrected name'});
  assert.equal(state.receipts[0].customerName,'Corrected name');assert.equal(state.receipts[0].table,'T01');
  assert.throws(()=>quoteReceiptEdit(state,receipt.id,{...input,additions:[{id:'B02',qty:1}],additionMode:'Dine-in',additionTable:'T01'}),/valid dine-in table/);
});

test('direct customer name and phone edits persist on the receipt without changing its account or payments',()=>{
  const {state,receipt,customer,input}=fixture('Credit');
  const original=structuredClone(receipt),stock=state.menu[0].stock;
  editReceipt(state,receipt.id,{...input,customerName:'Anu takeaway',customerPhone:'9000099999'});
  const saved=state.receipts[0];
  assert.equal(saved.customerName,'Anu takeaway');assert.equal(saved.customerPhone,'9000099999');assert.equal(saved.customerId,customer.id);
  assert.equal(state.customers[0].name,'Anu');assert.equal(state.customers[0].phone,'9000012345');
  assert.equal(creditDue(state,saved),20000);assert.equal(customerDue(state,customer.id),20000);
  assert.deepEqual(saved.lines,original.lines);assert.deepEqual(saved.tenders,original.tenders);assert.equal(saved.total,original.total);
  assert.equal(state.menu[0].stock,stock);assert.equal(saved.edits[0].after.customerName,'Anu takeaway');
});

test('walk-in receipts accept typed customer details and can be changed back to walk-in',()=>{
  const {state,receipt,input}=fixture();
  editReceipt(state,receipt.id,{...input,customerId:'',customerName:'Guest',customerPhone:'9000088888'});
  assert.equal(state.receipts[0].customerName,'Guest');assert.equal(state.receipts[0].customerId,undefined);
  editReceipt(state,receipt.id,{...input,operationId:crypto.randomUUID(),customerId:'',customerName:'',customerPhone:''});
  assert.equal(state.receipts[0].customerName,undefined);assert.equal(state.receipts[0].customerPhone,undefined);
});

test('receipt fulfillment edits update active tickets while preserving served ticket history',()=>{
  const {state,receipt,ticket,input}=fixture();
  state.tickets.push({...structuredClone(ticket),id:'served',status:'Served'});
  editReceipt(state,receipt.id,{...input,mode:'Pickup',table:null,note:'Pack separately'});
  assert.equal(state.receipts[0].mode,'Pickup');assert.equal(state.receipts[0].table,null);
  assert.equal(state.tickets.find(row=>row.id===ticket.id).mode,'Pickup');assert.equal(state.tickets.find(row=>row.id==='served').mode,'Dine-in');
});

test('takeaway reorders create linked bills and tickets, settle once, and keep original dine-in details',()=>{
  const {state,receipt,input}=fixture();const stock=state.menu[1].stock;
  const payload={...input,additions:[{id:'B02',qty:2}],additionMode:'Pickup'};
  const edit=editReceipt(state,receipt.id,payload);
  assert.equal(state.receipts[0].mode,'Dine-in');assert.equal(state.receipts[0].total,20000);
  const order=state.orders.find(row=>row.id===edit.orderId),ticket=state.tickets.find(row=>row.id===edit.ticketId);
  assert.equal(order.mode,'Pickup');assert.equal(order.sourceReceiptId,receipt.id);assert.equal(ticket.lines[0].qty,2);
  assert.equal(ticket.sourceReceiptId,receipt.id);assert.equal(state.menu[1].stock,stock);
  assert.equal(editReceipt(state,receipt.id,payload).id,edit.id);assert.equal(state.orders.length,1);
  const extra=settle(state,order,'UPI');assert.equal(extra.sourceReceiptId,receipt.id);assert.equal(extra.total,6000);
  assert.equal(state.menu[1].stock,stock-2);
});

test('paid added items retain typed contact overrides on the linked receipt and preserve source tender',()=>{
  const {state,receipt,input}=fixture('Cash');
  const payload={...input,customerName:'Anu takeaway',customerPhone:'9000099999',additions:[{id:'B02',qty:1}],additionMode:'Pickup',additionPayment:'UPI'};
  const before=structuredClone(state);assert.throws(()=>editReceipt(state,receipt.id,payload),/payment has been received/);assert.deepEqual(state,before);
  const edit=editReceipt(state,receipt.id,{...payload,paymentConfirmed:true});
  const extra=state.receipts.find(row=>row.id===edit.additionalReceiptId),original=state.receipts.find(row=>row.id===receipt.id);
  assert.equal(extra.customerName,'Anu takeaway');assert.equal(extra.customerPhone,'9000099999');assert.equal(extra.customerId,input.customerId);
  assert.equal(extra.method,'UPI');assert.equal(extra.total,3000);assert.equal(original.method,'Cash');assert.equal(original.total,20000);
});

test('removing paid quantities requires refund confirmation and never restores food to saleable stock',()=>{
  const {state,receipt,input}=fixture();const stock=state.menu[0].stock;
  const payload={...input,kept:new Map([['B01',1]])};
  assert.equal(quoteReceiptEdit(state,receipt.id,payload).externalRefund,10000);
  assert.throws(()=>editReceipt(state,receipt.id,payload),/refund has been paid/);
  const edit=editReceipt(state,receipt.id,{...payload,refundConfirmed:true});
  assert.equal(state.refunds.find(row=>row.id===edit.refundId).total,10000);assert.equal(state.menu[0].stock,stock);
  assert.equal(state.receipts[0].lines[0].qty,2);assert.equal(state.receipts[0].total,20000);
});

test('clearing an account phone persists on both the edited receipt and additional receipt',()=>{
  const {state,receipt,input}=fixture();
  const edit=editReceipt(state,receipt.id,{...input,customerPhone:'',additions:[{id:'B02',qty:1}],additionMode:'Pickup',additionPayment:'UPI',paymentConfirmed:true});
  const source=state.receipts.find(row=>row.id===receipt.id),extra=state.receipts.find(row=>row.id===edit.additionalReceiptId);
  assert.equal(source.customerPhone,'');assert.equal(extra.customerPhone,'');
  assert.equal(JSON.parse(JSON.stringify(source)).customerPhone,'');assert.equal(state.customers[0].phone,'9000012345');
});

test('credit reductions and extra credit are validated together and committed atomically',()=>{
  const {state,receipt,input}=fixture('Credit');state.customers[0].limit=20000;
  const payload={...input,kept:new Map([['B01',1]]),additions:[{id:'B02',qty:2}],additionMode:'Pickup',additionPayment:'Credit'};
  const quote=quoteReceiptEdit(state,receipt.id,payload);assert.equal(quote.creditReduction,10000);assert.equal(quote.externalRefund,0);
  const edit=editReceipt(state,receipt.id,payload);assert.ok(edit.additionalReceiptId);assert.equal(customerDue(state,input.customerId),16000);
  const before=structuredClone(state);
  assert.throws(()=>editReceipt(state,receipt.id,{...input,operationId:crypto.randomUUID(),additions:[{id:'B02',qty:2}],additionMode:'Pickup',additionPayment:'Credit'}),/available credit/);
  assert.deepEqual(state,before);
});

test('fully returned receipts remain editable and can create a new takeaway order',()=>{
  const {state,receipt,input}=fixture();refundBill(state,receipt.id,'Customer request',false,true,new Map([['B01',2]]),'full',false);
  editReceipt(state,receipt.id,{...input,customerName:'Guest update',additions:[{id:'B02',qty:1}],additionMode:'Pickup'});
  assert.equal(state.receipts[0].customerName,'Guest update');assert.equal(state.orders[0].mode,'Pickup');assert.equal(state.refunds.length,1);
});

test('stale editor snapshots and stock failures leave the register unchanged',()=>{
  const {state,receipt,input}=fixture();const version=receiptEditVersion(state,receipt.id);state.receipts[0].note='Another change';
  const before=structuredClone(state);
  assert.throws(()=>editReceipt(state,receipt.id,{...input,version}),/changed while you were editing/);assert.deepEqual(state,before);
  state.menu[1].stock=0;const stockBefore=structuredClone(state);
  assert.throws(()=>editReceipt(state,receipt.id,{...input,additions:[{id:'B02',qty:1}],additionMode:'Pickup'}),/stock/);assert.deepEqual(state,stockBefore);
});

test('invalid contacts, original quantities and dine-in tables are rejected before mutation',()=>{
  const {state,receipt,input}=fixture();const before=structuredClone(state);
  for(const update of [{customerName:'',customerPhone:'9000012345'},{customerPhone:'invalid'},{kept:new Map([['B01',3]])},{mode:'Dine-in',table:'T99'}]) {
    assert.throws(()=>editReceipt(state,receipt.id,{...input,...update}));assert.deepEqual(state,before);
  }
});

test('changing a custom linked bill back to walk-in clears contact details before checkout',()=>{
  const {state,receipt,input}=fixture();const edit=editReceipt(state,receipt.id,{...input,customerId:'',customerName:'Guest',customerPhone:'9000012345',additions:[{id:'B02',qty:1}],additionMode:'Pickup'});
  const order=state.orders.find(row=>row.id===edit.orderId);assert.equal(order.customerName,'Guest');assignCustomer(state,order,'');
  const extra=settle(state,order,'UPI');assert.equal(extra.customerName,undefined);assert.equal(extra.customerPhone,undefined);assert.equal(extra.sourceReceiptId,receipt.id);
});
