import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,drawerTotal,updateShift,refundBill,advanceTicket,receiptTenders,cancelKitchenTicket} from './app/pos.mjs';
import {accountingJournal,kitchenWorkspaces} from './app/accounts.mjs';
import {kitchenReceipt,cakeReceipt,saleReceipt} from './app/receipt.mjs';
import {createBackup,normalizeState,readBackup} from './app/backup.mjs';
import {cakeDue,cakePaid,cakeStatus,cakeTotal,cancelCake,collectCake,saveCakeOrder,sendCake,takeAdvance} from './app/cakes.mjs';

const now=new Date('2026-12-15T10:00:00');
const fields={customerName:'Anu',phone:'90000 12345',pickupAt:'2026-12-20T17:00',name:'Birthday cake',flavour:'Black forest',weight:1500,
  eggless:true,message:'Happy Birthday',notes:'',price:100000};
function register() {
  const state=normalizeState(initialState([]));
  state.taxBasisPoints=500;
  updateShift(state,'open',10000);
  return state;
}
const book=(state,advance=0,method='Cash',change={})=>saveCakeOrder(state,{...fields,...change},{advance,method,operationId:crypto.randomUUID()},now);
const balance=(state,account)=>accountingJournal(state).flatMap(entry=>entry.lines).filter(line=>line.account===account)
  .reduce((value,line)=>value+line.debit-line.credit,0);

test('an advance reaches the drawer once and pickup takes only the balance',()=>{
  const state=register();
  const order=book(state,30000);
  assert.equal(cakeTotal(order),105000);
  assert.equal(drawerTotal(state,state.shifts[0]),40000);
  assert.equal(balance(state,'Customer advances'),-30000);
  takeAdvance(state,order.id,'UPI',20000,'second');
  takeAdvance(state,order.id,'UPI',20000,'second');
  assert.equal(cakeDue(state,order),55000);
  assert.throws(()=>takeAdvance(state,order.id,'Cash',55001),/within the cake total/);
  assert.throws(()=>collectCake(state,order.id,'Cash',54999),/must cover/);
  assert.throws(()=>collectCake(state,order.id,'Credit'),/balance/);
  const receipt=collectCake(state,order.id,'Cash',60000);
  assert.equal(receipt.total,105000);
  assert.equal(receipt.tax,5000);
  assert.equal(receipt.change,5000);
  assert.equal(receipt.customerName,'Anu');
  assert.deepEqual(receiptTenders(receipt),[{method:'Cash',amount:55000},{method:'Advance',amount:50000}]);
  assert.equal(drawerTotal(state,state.shifts[0]),10000+30000+55000);
  assert.equal(balance(state,'Customer advances'),0);
  assert.equal(balance(state,'Cash'),85000);
  assert.equal(balance(state,'Sales'),-100000);
  assert.throws(()=>collectCake(state,order.id,'Cash',60000),/already collected/);
});

test('a fully paid cake is billed without another payment, and a return pays back the original methods',()=>{
  const state=register();
  const order=book(state,5000);
  takeAdvance(state,order.id,'Card',100000);
  const receipt=collectCake(state,order.id);
  assert.equal(receipt.method,'Advance');
  const refund=refundBill(state,receipt.id,'Damaged',false,true);
  assert.deepEqual(refund.tenders,[{method:'Cash',amount:5000},{method:'Card',amount:100000}]);
  assert.equal(drawerTotal(state,state.shifts[0]),10000);
});

test('cancelling splits the advance between refund and income',()=>{
  const state=register();
  const order=book(state,30000);
  sendCake(state,order.id);
  assert.throws(()=>cancelCake(state,order.id,'Changed mind',30001,'Cash'),/within the advance/);
  cancelCake(state,order.id,'Changed mind',20000,'Cash');
  assert.equal(drawerTotal(state,state.shifts[0]),20000);
  assert.equal(balance(state,'Customer advances'),0);
  assert.equal(balance(state,'Cancelled order income'),-10000);
  assert.equal(state.tickets[0].status,'Cancelled');
  assert.equal(cakeStatus(state,order),'Cancelled');
});

test('kitchen progress and edits stay in step with the order',()=>{
  const state=register();
  const order=book(state);
  assert.equal(cakeStatus(state,order),'Booked');
  const ticket=sendCake(state,order.id);
  const staffTicket=kitchenWorkspaces(state)[0].tickets[0];
  assert.match(staffTicket.items[0].modifier,/1\.5 kg, Black forest, Eggless/);
  assert.match(staffTicket.note,/Happy Birthday/);
  assert.equal(staffTicket.dueAt,ticket.dueAt);
  assert.throws(()=>sendCake(state,order.id),/already with the kitchen/);
  saveCakeOrder(state,{...fields,message:'Congrats'},{id:order.id},now);
  assert.match(ticket.note,/Congrats/);
  assert.match(kitchenReceipt(ticket),/1\.5 kg, Black forest, Eggless/);
  advanceTicket(state,ticket.id);advanceTicket(state,ticket.id);
  assert.equal(cakeStatus(state,order),'Ready');
  collectCake(state,order.id,'UPI');
  assert.equal(ticket.status,'Served');
});

test('booking validates input, keeps its tax rate and does not repeat',()=>{
  const state=register();
  for (const change of [{phone:'12'},{customerName:' '},{pickupAt:'2026-12-14T10:00'},{pickupAt:'soon'},{weight:0},{price:0}]) {
    assert.throws(()=>book(state,0,'Cash',change));
  }
  const options={advance:50000,method:'Cash',operationId:'same'};
  const order=saveCakeOrder(state,fields,options,now);
  assert.equal(saveCakeOrder(state,fields,options,now),order);
  assert.equal(state.cakeOrders.length,1);
  assert.equal(cakePaid(state,order),50000);
  state.taxBasisPoints=1800;
  assert.equal(cakeTotal(order),105000);
  assert.throws(()=>saveCakeOrder(state,{...fields,price:40000},{id:order.id},now),/lower than the advance/);
  assert.deepEqual(readBackup(createBackup(state)).state.cakeOrders,JSON.parse(JSON.stringify(state.cakeOrders)));
});

test('invalid booking advances and impossible pickup dates leave no partial order or payment',()=>{
  for (const advance of [-1,NaN,Infinity,1.5,105001]) {
    const state=register(), before=structuredClone(state);
    assert.throws(()=>book(state,advance),/advance within/);
    assert.deepEqual(state,before);
  }
  const state=register(), before=structuredClone(state);
  assert.throws(()=>book(state,100,'Credit'),/advance within/);
  for (const pickupAt of ['2027-02-30T17:00','2027-04-31T17:00','2027-12-01T25:00']) {
    assert.throws(()=>book(state,0,'Cash',{pickupAt}),/valid pickup/);
  }
  assert.throws(()=>book(state,0,'Cash',{price:Number.MAX_SAFE_INTEGER}),/cake price/);
  assert.deepEqual(state,before);
});

test('payment retries cannot reuse another order or change the recorded method or amount',()=>{
  const state=register(), a=book(state), b=book(state);
  const payment=takeAdvance(state,a.id,'Cash',10000,'payment');
  assert.equal(takeAdvance(state,a.id,'Cash',10000,'payment'),payment);
  const before=structuredClone(state);
  for (const [id,method,value] of [[b.id,'Cash',10000],[a.id,'Card',10000],[a.id,'Cash',20000]]) {
    assert.throws(()=>takeAdvance(state,id,method,value,'payment'),/different advance/);
  }
  assert.throws(()=>saveCakeOrder(state,fields,{operationId:'payment'},now),/different advance/);
  assert.deepEqual(state,before);
});

test('cake changes reopen ready work once with history while price and customer edits keep preparation',()=>{
  const state=register(), order=book(state), ticket=sendCake(state,order.id);
  advanceTicket(state,ticket.id);advanceTicket(state,ticket.id);
  const values={...fields,price:110000,customerName:'Updated customer'};
  saveCakeOrder(state,values,{id:order.id},now);
  assert.equal(ticket.status,'Ready');
  saveCakeOrder(state,{...values,flavour:'Vanilla'},{id:order.id},now);
  assert.equal(ticket.status,'New');
  assert.equal(ticket.lines[0].done,undefined);
  assert.equal(ticket.readyAt,undefined);
  assert.equal(ticket.revisions.length,1);
  assert.match(ticket.revisions[0].lines[0].modifier,/Black forest/);
  assert.match(ticket.lines[0].modifier,/Vanilla/);
  assert.equal(state.tickets.length,1);
  advanceTicket(state,ticket.id);advanceTicket(state,ticket.id);
  const receipt=collectCake(state,order.id,'UPI');
  assert.equal(ticket.status,'Served');
  assert.match(saleReceipt(receipt),/Vanilla/);
  assert.match(saleReceipt(receipt),/A00001/);
});

test('a cancelled kitchen ticket requires an explicit resend and cannot be collected silently',()=>{
  const state=register(), order=book(state,10000), ticket=sendCake(state,order.id);
  cancelKitchenTicket(state,ticket.id,'Oven unavailable');
  assert.equal(cakeStatus(state,order),'Kitchen cancelled');
  assert.throws(()=>collectCake(state,order.id,'UPI'),/kitchen ticket was cancelled/);
  assert.equal(cakePaid(state,order),10000);
  const replacement=sendCake(state,order.id);
  assert.notEqual(replacement.id,ticket.id);
  assert.equal(ticket.status,'Cancelled');
  assert.equal(state.tickets.filter(row=>row.status==='New').length,1);
  assert.throws(()=>sendCake(state,order.id),/already with/);
});

test('closed order prints do not demand payment again and cancellation shows only retained money',()=>{
  const state=register(), order=book(state,30000);
  const receipt=collectCake(state,order.id,'UPI');
  assert.equal(cakeDue(state,order),0);
  const print=()=>cakeReceipt(order,{total:cakeTotal(order),paid:cakePaid(state,order),payments:state.advances.filter(row=>row.orderId===order.id)});
  assert.match(print(),/Balance due<\/span><strong>₹0\.00/);
  assert.ok(print().includes(receipt.id));
  assert.ok(!print().includes('Balance at pickup'));
  const cancelled=book(state,30000);
  cancelCake(state,cancelled.id,'Changed plans',20000,'Cash');
  assert.equal(cakeDue(state,cancelled),0);
  const copy=cakeReceipt(cancelled,{total:cakeTotal(cancelled),paid:cakePaid(state,cancelled),payments:state.advances.filter(row=>row.orderId===cancelled.id&&row.kind!=='Kept')});
  assert.match(copy,/Cancelled cake order/);
  assert.match(copy,/Amount retained<\/span><strong>₹100\.00/);
  assert.ok(!copy.includes('Balance at pickup'));
});

test('cash, UPI and card advances reconcile with each final tender and tax rate, including full returns',()=>{
  for (const rate of [0,500,1800]) for (const advanceMethod of ['Cash','UPI','Card']) for (const finalMethod of ['Cash','UPI','Card']) {
    const state=register();state.taxBasisPoints=rate;
    const order=book(state,30000,advanceMethod), due=cakeDue(state,order);
    const ticket=sendCake(state,order.id);advanceTicket(state,ticket.id);advanceTicket(state,ticket.id);
    const receipt=collectCake(state,order.id,finalMethod,finalMethod==='Cash'?due+10000:undefined);
    assert.equal(cakeDue(state,order),0);
    assert.equal(receiptTenders(receipt).reduce((value,row)=>value+row.amount,0),cakeTotal(order));
    assert.equal(balance(state,'Customer advances'),0);
    assert.equal(drawerTotal(state,state.shifts[0]),10000+(advanceMethod==='Cash'?30000:0)+(finalMethod==='Cash'?due:0));
    assert.equal(receipt.change,finalMethod==='Cash'?10000:0);
    assert.equal(state.receipts.length,1);
    assert.throws(()=>collectCake(state,order.id,finalMethod,due),/already collected/);
    refundBill(state,receipt.id,'Test return',false,true);
    assert.equal(drawerTotal(state,state.shifts[0]),10000);
    assert.equal(balance(state,'Customer advances'),0);
    assert.equal(state.stockMovements.length,0);
  }
});

test('an advance remains on its original shift and final collection posts only the new cash',()=>{
  const state=register(), original=state.shifts[0], order=book(state,30000);
  updateShift(state,'close',40000);updateShift(state,'open',5000);
  collectCake(state,order.id,'Cash',75000);
  assert.equal(drawerTotal(state,original),40000);
  assert.equal(drawerTotal(state,state.shifts[0]),80000);
  assert.equal(balance(state,'Customer advances'),0);
});

test('restored non-contiguous cake and advance numbers do not produce duplicate references',()=>{
  const state=register();
  const first=book(state,10000);book(state);
  state.cakeOrders=state.cakeOrders.filter(row=>row.id!==first.id);
  const next=book(state);
  assert.equal(next.number,'A00003');
  takeAdvance(state,next.id,'Cash',1000,'first');
  takeAdvance(state,next.id,'Cash',1000,'second');
  state.advances=state.advances.filter(row=>row.orderId!==next.id || row.operationId!=='first');
  assert.equal(takeAdvance(state,next.id,'Cash',1000,'third').id,'A00003-3');
});
