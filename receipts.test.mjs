import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,openOrder,addLine,settle,saveCustomer,collectCredit} from './app/pos.mjs';
import {receiptDay,receiptRange,receiptInfo,receiptRows,receiptCsv,recordReceiptReturn,validReceiptRange} from './app/receipts-model.mjs';
import {renderReceiptPaper,renderReturnPaper} from './app/receipts-view.mjs';
import {saveGst} from './app/gst.mjs';

test('receipt paper retains GST, customer tax identity, HSN and the historical product print name',()=>{
  const state=initialState([{id:'bread',name:'Bread',printName:'Printed bread',hsn:'1905',price:3333,active:true}]);
  saveGst(state,{rate:'5',gstin:'27AAPFU0939F1ZV',fssai:'12345678901234'});
  state.receiptSettings={name:'Eromart',hsn:true};
  const customer=saveCustomer(state,{name:'Customer',phone:'',gstin:'27AAPFU0939F1ZV',limit:0});
  const order=openOrder(state,'Quick bill');addLine(order,state.menu[0]);
  const receipt=settle(state,order,'UPI',0,[],customer.id),paper=renderReceiptPaper(state,receipt);
  assert.match(paper,/Tax invoice/);assert.match(paper,/GSTIN/);assert.match(paper,/Customer GSTIN/);
  assert.match(paper,/CGST 2.5%/);assert.match(paper,/SGST 2.5%/);assert.match(paper,/1905/);
  assert.match(paper,/12345678901234/);assert.match(paper,/Printed bread/);
  assert.equal(receipt.total,3499);assert.equal(receipt.tax,166);
});

function fixture(credit=false) {
  const state=initialState([{id:'B01',name:'Bread',price:10000,stock:10,active:true}]);state.taxBasisPoints=0;
  const order=openOrder(state,'Quick bill');addLine(order,state.menu[0]);addLine(order,state.menu[0]);
  const customer=saveCustomer(state,{name:'Customer',phone:'',limit:100000});
  const receipt=settle(state,order,credit?'Credit':'Cash',credit?0:20000,[],customer.id);
  return {state,receipt,day:receiptDay(receipt.createdAt)};
}

test('receipt date ranges validate actual dates and separate original sales from later refunds',()=>{
  const {state,receipt}=fixture();receipt.createdAt='2026-12-14T12:00:00';
  const refund=recordReceiptReturn(state,{receiptId:receipt.id,quantities:new Map([['B01',1]]),reason:'Customer request',confirmed:true,operationId:'range'});refund.createdAt='2026-12-15T12:00:00';
  assert.equal(receiptRange(state,'2026-12-14','2026-12-14').summary.billed,20000);
  const range=receiptRange(state,'2026-12-15','2026-12-15');assert.equal(range.summary.issued,0);assert.equal(range.summary.refunds,10000);
  assert.equal(validReceiptRange('2026-02-30','2026-03-01'),false);assert.equal(validReceiptRange('2026-12-15','2026-12-14'),false);
});

test('credit collection changes paid and due tabs without rewriting original receipt tenders',()=>{
  const {state,receipt,day}=fixture(true);const tenders=structuredClone(receipt.tenders),filters={from:day,to:day,tab:'credit'};
  assert.equal(receiptRows(state,filters).length,1);collectCredit(state,receipt.id,'UPI',20000,'collection');
  assert.equal(receiptRows(state,filters).length,0);assert.equal(receiptRows(state,{...filters,tab:'paid'}).length,1);
  assert.deepEqual(receipt.tenders,tenders);assert.equal(receiptInfo(state,receipt).originalPaid,0);assert.equal(receiptInfo(state,receipt).received,20000);
});

test('partial receipt returns preserve sale amounts and stock and avoid duplicate posting',()=>{
  const {state,receipt}=fixture();const original=structuredClone(receipt),stock=state.menu[0].stock;
  const payload={receiptId:receipt.id,quantities:new Map([['B01',1]]),reason:'Customer request',confirmed:true,operationId:'once'};
  const refund=recordReceiptReturn(state,payload);assert.equal(recordReceiptReturn(state,payload),refund);assert.equal(state.refunds.length,1);
  assert.deepEqual(receipt,original);assert.equal(state.menu[0].stock,stock);assert.equal(receiptInfo(state,receipt).retained,10000);
});

test('search and CSV use filtered receipt rows and protect spreadsheet formula cells',()=>{
  const {state,receipt,day}=fixture();receipt.customerName='=malicious()';
  const filters={from:day,to:day,tab:'all',query:'Bread'};assert.equal(receiptRows(state,filters).length,1);
  assert.ok(receiptCsv(state,filters).includes("'=malicious()"));assert.equal(receiptRows(state,{...filters,query:'Missing'}).length,0);
  receipt.sourceReceiptId='E-original';assert.equal(receiptRows(state,{...filters,query:'E-original'}).length,1);
});

test('receipt and return paper escape custom names and notes and retain references and amounts',()=>{
  const {state,receipt}=fixture();receipt.customerName='<img src=x>';receipt.note='<script>unsafe</script>';receipt.sourceReceiptId='E-original';
  const paper=renderReceiptPaper(state,receipt);assert.ok(paper.includes('&lt;img'));assert.ok(paper.includes('&lt;script&gt;'));assert.ok(!paper.includes('<script>'));assert.ok(paper.includes('E-original'));assert.ok(paper.includes('₹200.00'));
  const refund=recordReceiptReturn(state,{receiptId:receipt.id,quantities:new Map([['B01',1]]),reason:'Other',notes:'<b>Reason</b>',confirmed:true,operationId:'paper'});
  const returnPaper=renderReturnPaper(state,receipt,refund);assert.ok(returnPaper.includes(refund.id));assert.ok(returnPaper.includes('&lt;b&gt;Reason'));assert.ok(returnPaper.includes('₹100.00'));
});
