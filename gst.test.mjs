import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,openOrder,addLine,settle,amount,refundBill,saveCustomer} from './app/pos.mjs';
import {saleReceipt} from './app/receipt.mjs';
import {normalizeState} from './app/backup.mjs';
import {accountingJournal} from './app/accounts.mjs';
import {saveCakeOrder,collectCake,cakeTotal} from './app/cakes.mjs';
import {checkGstin,gstReport,saveCategoryTax,saveGst,setTaxOn} from './app/gst.mjs';

const gstin='27AAPFU0939F1ZV';
function shop() {
  const state=normalizeState(initialState([
    {id:'A',name:'Bread',category:'Breads',price:3333,active:true,taxBasisPoints:0,hsn:'1905'},
    {id:'B',name:'Meal',category:'Meals',price:10101,active:true},
    {id:'C',name:'Drink',category:'Drinks',price:4999,active:true,taxBasisPoints:1800}]));
  saveGst(state,{rate:'5',gstin:gstin.toLowerCase(),fssai:'12345678901234'});
  return state;
}
function bill(state,items,discount=0) {
  const order=openOrder(state,'Quick bill');
  for (const id of items) addLine(order,state.menu.find(item=>item.id===id));
  order.discount=discount;
  return order;
}
const pay=(state,order)=>settle(state,order,'UPI');

test('GSTIN, FSSAI and rates are validated',()=>{
  assert.equal(checkGstin(' 27aapfu0939f1zv '),gstin);
  assert.equal(checkGstin(''),'');
  assert.throws(()=>checkGstin('27AAPFU0939F1ZW'),/GSTIN/);
  assert.throws(()=>checkGstin('hello'),/GSTIN/);
  const state=shop();
  assert.throws(()=>saveGst(state,{rate:'5',gstin:'',fssai:'123'}),/14 digits/);
  assert.throws(()=>saveGst(state,{rate:'101',gstin:''}),/0 to 100/);
  assert.equal(saveCategoryTax(state,'Meals','12','9963'),1);
  assert.equal(state.menu[1].taxBasisPoints,1200);
  saveCategoryTax(state,'Meals','','');
  assert.equal('taxBasisPoints' in state.menu[1],false);
  assert.equal(state.menu[1].hsn,'9963');
});

test('each item uses its own rate and CGST always equals SGST',()=>{
  const state=shop();
  const customer=saveCustomer(state,{name:'Acme',phone:'',limit:0,gstin});
  const order=bill(state,['A','B','B','C'],1000);
  order.customerId=customer.id;
  const receipt=pay(state,order);
  assert.equal(receipt.taxes.reduce((total,row)=>total+row.taxable,0),receipt.subtotal-1000);
  assert.equal(receipt.taxes.reduce((total,row)=>total+row.tax,0),receipt.tax);
  assert.ok(receipt.taxes.every(row=>row.tax%2===0));
  assert.equal(receipt.total,receipt.subtotal-1000+receipt.tax);
  const html=saleReceipt(receipt,{fssai:'12345678901234'});
  for (const text of ['Invoice-cum-bill of supply','GSTIN '+gstin,'FSSAI 12345678901234','CGST 2.5%','SGST 9%']) assert.ok(html.includes(text),text);
  assert.equal(html.split('GSTIN '+gstin).length,3);
  assert.ok(saleReceipt(pay(state,bill(state,['B']))).includes('Tax invoice'));
  assert.ok(saleReceipt(pay(state,bill(state,['A']))).includes('Bill of supply'));
});

test('returning items one at a time reverses exactly the tax charged',()=>{
  const state=shop();
  const receipt=pay(state,bill(state,['A','A','B','B','B','C','C'],777));
  const taxed=refundBill(state,receipt.id,'Wrong item',false,true,new Map([['A',1]]));
  assert.equal(taxed.tax,0);
  for (const id of ['B','C','B','A','C','B']) {
    const refund=refundBill(state,receipt.id,'Return',false,true,new Map([[id,1]]));
    assert.equal(refund.tax%2,0);
  }
  for (const key of ['tax','total','discount','subtotal']) assert.equal(state.refunds.reduce((total,row)=>total+row[key],0),receipt[key],key);
  const report=gstReport(state,state.receipts,state.refunds);
  assert.ok([...report.rates,...report.hsn].every(row=>row.tax===0&&row.taxable===0&&row.qty===0));
  assert.equal(accountingJournal(state).length,8);
});

test('switching tax off clears it from open and new bills but not finished ones, and keeps the rates',()=>{
  const state=shop();
  const finished=pay(state,bill(state,['B']));
  const open=bill(state,['B','C']);
  const pending=bill(state,['B']);
  pending.gateway={id:'attempt'};
  const before=amount(open,state.taxBasisPoints), pendingTotal=amount(pending,state.taxBasisPoints).total;
  setTaxOn(state,false);
  assert.equal(amount(open,state.taxBasisPoints).tax,0);
  assert.equal(amount(bill(state,['C']),state.taxBasisPoints).tax,0);
  assert.equal(amount(pending,state.taxBasisPoints).total,pendingTotal);
  assert.equal(finished.tax,506);
  setTaxOn(state,true);
  assert.deepEqual(amount(open,state.taxBasisPoints),before);
  setTaxOn(state,false);
  const receipt=pay(state,open);
  assert.equal(receipt.tax,0);
  const html=saleReceipt(receipt);
  assert.ok(html.includes('Customer receipt')&&!html.includes('GST')&&!html.includes('Tax'));
  assert.equal(refundBill(state,receipt.id,'Return',false,true).total,receipt.total);
  const report=gstReport(state,state.receipts,state.refunds);
  assert.equal(report.excluded,1);
  assert.deepEqual(report.rates.map(row=>[row.rate,row.taxable,row.tax]),[[500,10101,506]]);
});

test('bills saved before this change still print and return with their original tax',()=>{
  const state=shop();
  const receipt=pay(state,bill(state,['B','B']));
  delete receipt.taxes; delete receipt.gstin;
  receipt.lines.forEach(line=>{delete line.taxBasisPoints;});
  assert.ok(saleReceipt(receipt).includes('<span>Tax</span>'));
  assert.equal(refundBill(state,receipt.id,'Return',false,true).tax,receipt.tax);
});

test('cake orders keep the tax chosen at booking',()=>{
  const state=shop();
  const order=saveCakeOrder(state,{customerName:'Anu',phone:'9000012345',pickupAt:'2027-01-01T10:00',name:'Cake',flavour:'',weight:1000,
    message:'',notes:'',price:100000,taxBasisPoints:1800,hsn:'1905'},{},new Date('2026-12-15T10:00:00'));
  assert.equal(cakeTotal(order),118000);
  setTaxOn(state,false);
  const receipt=collectCake(state,order.id,'UPI');
  assert.equal(receipt.tax,18000);
  assert.equal(receipt.lines[0].hsn,'1905');
});
