import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,drawerTotal,updateShift,refundBill,advanceTicket,receiptTenders} from './app/pos.mjs';
import {accountingJournal} from './app/accounts.mjs';
import {kitchenReceipt} from './app/receipt.mjs';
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
