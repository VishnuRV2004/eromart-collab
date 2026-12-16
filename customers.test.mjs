import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialState,openOrder,addLine,settle,refundBill,customerDue} from './app/pos.mjs';
import {saveCustomerProfile,customerDirectory,collectCustomerPayment,customerDay} from './app/customers-model.mjs';
import {dailySummary} from './app/closing.mjs';

const fields={name:'Anu',phone:'9000012345',email:'anu@example.com',address:'Main Street',notes:'Account contact',group:'Business',limit:100000};
function fixture(){
  const state=initialState([{id:'A',name:'Coffee',category:'Drinks',active:true,price:10000}]);
  const customer=saveCustomerProfile(state,fields);
  const sale=(qty,date)=>{const bill=openOrder(state,'Quick bill');for(let n=0;n<qty;n++)addLine(bill,state.menu[0]);const receipt=settle(state,bill,'Credit',0,[],customer.id);receipt.createdAt=date;return receipt;};
  const first=sale(1,'2026-12-12T12:00:00Z'),second=sale(2,'2026-12-13T12:00:00Z');
  return {state,customer,first,second};
}

test('customer profiles preserve identifiers, GST details and existing debt when credit is disabled',()=>{
  const {state,customer,first}=fixture();customer.gstin='33ABCDE1234F1Z5';
  const snapshot=structuredClone(first),code=customer.code;
  saveCustomerProfile(state,{...fields,name:'Anu revised',group:'Regular',limit:0},customer.id);
  assert.equal(customer.gstin,'33ABCDE1234F1Z5');assert.equal(customer.code,code);
  assert.equal(customer.email,fields.email);assert.equal(customer.notes,fields.notes);
  assert.equal(customerDue(state,customer.id),30000);assert.deepEqual(first,snapshot);
  assert.equal(customerDirectory(state)[0].group,'Regular');
});

test('profile validation rejects normalized duplicate phones and invalid fields before changing records',()=>{
  const {state}=fixture();const before=structuredClone(state.customers);
  assert.throws(()=>saveCustomerProfile(state,{...fields,phone:'+91 9000012345',email:'bad',group:'Business'}),/email/);
  assert.throws(()=>saveCustomerProfile(state,{...fields,phone:'90000 12345'}),/already used/);
  assert.throws(()=>saveCustomerProfile(state,{...fields,phone:'9000099999',group:'Unknown'}),/group/);
  assert.throws(()=>saveCustomerProfile(state,{...fields,limit:NaN}),/credit limit/);
  assert.deepEqual(state.customers,before);
});

test('collections allocate oldest bills first and retries never post twice',()=>{
  const {state,customer,first,second}=fixture();
  const payment={amount:15000,method:'UPI',reference:'TX-1',operationId:'batch-1'};
  const rows=collectCustomerPayment(state,customer.id,payment);
  assert.deepEqual(rows.map(row=>[row.receiptId,row.total]),[[first.id,10000],[second.id,5000]]);
  assert.equal(customerDue(state,customer.id),15000);
  assert.deepEqual(collectCustomerPayment(state,customer.id,payment),rows);
  assert.equal(state.collections.length,2);
  assert.throws(()=>collectCustomerPayment(state,customer.id,{...payment,amount:14000}),/already used/);
  const before=structuredClone(state.collections);
  assert.throws(()=>collectCustomerPayment(state,customer.id,{...payment,amount:15001,operationId:'overpay'}),/outstanding/);
  assert.deepEqual(state.collections,before);
});

test('bank collections remain refundable and credit returns reconcile the customer ledger',()=>{
  const {state,customer,first,second}=fixture();
  collectCustomerPayment(state,customer.id,{amount:15000,method:'Bank transfer',reference:'BANK-1',operationId:'bank-1'});
  const r1=refundBill(state,first.id,'Return',false,true);
  assert.deepEqual(r1.tenders,[{method:'Bank transfer',amount:10000}]);
  const r2=refundBill(state,second.id,'Return',false,true);
  assert.deepEqual(r2.tenders,[{method:'Credit',amount:15000},{method:'Bank transfer',amount:5000}]);
  const directory=customerDirectory(state)[0];
  assert.equal(directory.outstanding,0);assert.equal(directory.ledger.at(-1).balance,0);
  assert.equal(directory.payments.reduce((n,row)=>n+row.amount,0),15000);
  assert.equal(directory.ledger.filter(row=>row.desc.startsWith('Credit return')).length,1);
});

test('daily closing includes bank collections and refunds in the original payment method',()=>{
  const {state,customer,first}=fixture(),date='2026-12-15T09:00:00Z';
  const rows=collectCustomerPayment(state,customer.id,{amount:15000,method:'Bank transfer',operationId:'closing-bank'});
  rows.forEach(row=>{row.createdAt=date;});
  const summary=()=>dailySummary(state,customerDay(date));
  assert.equal(summary().creditCollections,15000);
  assert.equal(summary().collected,15000);
  assert.equal(summary().byMethod.find(row=>row.method==='Bank transfer').total,15000);
  refundBill(state,first.id,'Return',false,true).createdAt=date;
  assert.equal(summary().collected,5000);
  assert.equal(summary().byMethod.find(row=>row.method==='Bank transfer').total,5000);
  assert.equal(summary().byMethod.find(row=>row.method==='Cash').total,0);
});

test('legacy customer codes stay unique without rewriting receipt associations',()=>{
  const {state,customer,first}=fixture();delete customer.code;
  state.customers.push({id:'legacy-other',name:'Other',phone:'9000088888',limit:0,code:'C0001'});
  const before=customerDirectory(state);assert.equal(new Set(before.map(c=>c.id)).size,2);
  const display=before.find(c=>c.key===customer.id).id;
  saveCustomerProfile(state,fields,customer.id);
  assert.equal(customer.code,display);assert.equal(first.customerId,customer.id);
});

test('restored duplicate or invalid display codes cannot select a different account',()=>{
  const {state,customer}=fixture();
  state.customers.push({id:'duplicate',name:'Second',phone:'9000088888',limit:0,code:customer.code},
    {id:'invalid',name:'Third',phone:'9000077777',limit:0,code:'<invalid>'});
  const directory=customerDirectory(state);
  assert.equal(new Set(directory.map(c=>c.id)).size,3);
  assert.ok(directory.every(c=>/^C\d{4,}$/.test(c.id)));
  assert.equal(directory[0].id,customer.code);
});

test('the customer form can add, change and clear a GSTIN, and rejects an invalid one',()=>{
  const state=initialState([]);
  const fields={name:'Acme',phone:'9000012345',group:'Business',limit:0};
  const saved=saveCustomerProfile(state,{...fields,gstin:'27aapfu0939f1zv'});
  assert.equal(saved.gstin,'27AAPFU0939F1ZV');
  saveCustomerProfile(state,fields,saved.id);
  assert.equal(saved.gstin,'27AAPFU0939F1ZV');
  assert.throws(()=>saveCustomerProfile(state,{...fields,gstin:'27AAPFU0939F1ZX'},saved.id),/GSTIN/);
  saveCustomerProfile(state,{...fields,gstin:''},saved.id);
  assert.equal(saved.gstin,undefined);
});
