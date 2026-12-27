import test from 'node:test';
import assert from 'node:assert/strict';
import {checkoutUpiRequest,upiPaymentUri,upiQrSvg,validUpiId} from './app/upi-qr.mjs';
import {selectBillingPayment,newBillingOrder,addBillingItem,payBillingOrder} from './app/billing-model.mjs';
import {initialState} from './app/pos.mjs';
import {normalizeState} from './app/backup.mjs';
import {saleReceipt} from './app/receipt.mjs';
import {saveReceiptSettings,settingsSnapshot,settingsReceiptPreview} from './app/settings-model.mjs';

const config={name:'Test & Store',upiId:'test.shop@bank'},order={id:'O00001',number:1};
const params=request=>new URL(request.uri).searchParams;

test('full UPI has an exact amount and a unique bill reference, while split UPI uses the static shop code',()=>{
  const request=checkoutUpiRequest(config,{Cash:'40',UPI:'60'},10000,order);
  assert.equal(params(request).has('am'),false);
  assert.equal(params(request).has('tr'),false);
  assert.equal(request.paise,6000);
  assert.equal(params(request).get('pa'),config.upiId);
  assert.equal(params(request).get('pn'),'Test & Store');
  assert.equal(params(request).get('cu'),'INR');
  const revised=checkoutUpiRequest(config,{Cash:'25',UPI:'75'},10000,order);
  assert.equal(revised.paise,7500);
  assert.equal(revised.uri,request.uri);
  const full=checkoutUpiRequest(config,{UPI:'100'},10000,order);
  const other=checkoutUpiRequest(config,{UPI:'100'},10000,{id:'O00002'});
  assert.equal(params(full).get('am'),'100.00');
  assert.notEqual(params(full).get('tr'),params(other).get('tr'));
  assert.equal(checkoutUpiRequest(config,{UPI:'60'},10000,order),null);
  assert.equal(checkoutUpiRequest(config,{UPI:'0.29'},29,order).paise,29);
  assert.deepEqual(checkoutUpiRequest(config,{UPI:'60',Cash:'40'},10000,order),request);
});

test('cash/card/credit, missing payee, invalid values and overpayments generate no QR',()=>{
  for(const amounts of [{Cash:'100'},{Card:'100'},{Credit:'100'},{UPI:'0'},
    {UPI:'101'},{Cash:'100',UPI:'100'},{UPI:'-1'},{UPI:'1e2'},{UPI:'1.001'},
    {UPI:'NaN'},{UPI:'10',Credit:'bad'},{UPI:'9007199254740991'}]){
    assert.equal(checkoutUpiRequest(config,amounts,10000,order),null,JSON.stringify(amounts));
  }
  for(const upiId of ['', 'bad', 'a@b?am=1', 'a b@bank', '<script>@bank']){
    assert.equal(validUpiId(upiId),false);
    assert.equal(checkoutUpiRequest({...config,upiId},{UPI:'100'},10000,order),null);
  }
  assert.equal(upiPaymentUri({...config,paise:0,reference:'O1'}),'');
  assert.equal(upiQrSvg('https://example.com'), '');
});

test('switching from a full UPI suggestion removes its QR but preserves a manual split',()=>{
  const upi=selectBillingPayment({}, {}, 'UPI',10000);
  assert.equal(checkoutUpiRequest(config,upi.amounts,10000,order).paise,10000);
  const card=selectBillingPayment(upi.amounts,upi.automatic,'Card',10000);
  assert.equal(checkoutUpiRequest(config,card.amounts,10000,order),null);
  const split=selectBillingPayment({Cash:'40'}, {},'UPI',10000);
  assert.equal(checkoutUpiRequest(config,split.amounts,10000,order).paise,6000);
});

test('settings retain existing receipt options and permit clearing UPI without changing printer data',()=>{
  const state=normalizeState(initialState([]));
  state.receiptSettings={...config,showMobile:false,showFssai:false,showPayments:false,showBillNumber:true,logo:'saved'};
  const fields={business:'Test & Store',address:'',footer:'Thank you',paper:'58 mm',showHsn:false,upiId:'test.shop@bank'};
  saveReceiptSettings(state,fields);
  assert.equal(settingsSnapshot(state).upiId,config.upiId);
  assert.equal(state.receiptSettings.logo,'saved');
  assert.equal(state.receiptSettings.showPayments,false);
  const before=structuredClone(state);
  assert.throws(()=>saveReceiptSettings(state,{...fields,upiId:'bad value'}));
  assert.deepEqual(state,before);
  saveReceiptSettings(state,{...fields,upiId:''});
  assert.equal(state.receiptSettings.upiId,'');
});

test('QR generation leaves bills open; save captures the payee and print shows the split share next to the static QR',()=>{
  const state=normalizeState(initialState([{id:'item',name:'Item',category:'General',price:10000,active:true}]));
  state.receiptSettings={...config};
  const bill=newBillingOrder(state,'Quick bill');
  addBillingItem(state,bill.id,'item');
  const original=structuredClone(state);
  const request=checkoutUpiRequest(config,{Cash:'40',UPI:'60'},10000,bill);
  assert.ok(request);
  assert.deepEqual(state,original);
  const receipt=payBillingOrder(state,bill.id,{paymentAmounts:{Cash:'40',UPI:'60'},expectedTotal:10000});
  const saved=structuredClone(receipt);
  const html=saleReceipt(receipt,{...config,upiId:'new@bank',showPayments:false});
  assert.ok(html.includes('data-upi-qr="'+request.uri.replaceAll('&','&amp;')+'"'));
  assert.ok(html.includes('₹60.00'));
  assert.ok(!html.includes(config.upiId));
  assert.deepEqual(receipt,saved);
  assert.equal(saleReceipt({...receipt,tenders:[{method:'Cash',amount:10000}]},config).includes('data-upi-qr'),false);
  assert.equal(saleReceipt({...receipt,deletedAt:'2026-12-27'},config).includes('data-upi-qr'),false);
  assert.equal(saleReceipt(receipt,config,{refunded:1000}).includes('data-upi-qr'),false);
  assert.match(upiQrSvg(request.uri),/shape-rendering="crispEdges"/);
});

test('receipt QR print choice removes QR from receipts and previews while preserving checkout QR and payee',()=>{
  const state=normalizeState(initialState([]));
  state.receiptSettings={...config};
  const fields={business:config.name,address:'',footer:'',paper:'58 mm',showHsn:false,showUpiQr:false};
  saveReceiptSettings(state,fields);
  assert.equal(settingsSnapshot(state).showUpiQr,false);
  assert.equal(state.receiptSettings.upiId,config.upiId);
  assert.ok(checkoutUpiRequest(state.receiptSettings,{UPI:'100'},10000,order));
  const receipt={id:'E00001',orderId:order.id,createdAt:'2026-12-27T00:00:00Z',mode:'Quick bill',
    lines:[{name:'Item',price:10000,qty:1}],subtotal:10000,tax:0,total:10000,method:'UPI',upiPayee:config};
  assert.equal(saleReceipt(receipt,state.receiptSettings).includes('data-upi-qr'),false);
  assert.equal(settingsReceiptPreview({...fields,upiId:config.upiId}).html.includes('data-upi-qr'),false);
  saveReceiptSettings(state,{...fields,showUpiQr:true});
  assert.equal(saleReceipt(receipt,state.receiptSettings).includes('data-upi-qr'),true);
  assert.equal(settingsReceiptPreview({...fields,upiId:config.upiId,showUpiQr:true}).html.includes('data-upi-qr'),true);
  const preview=settingsReceiptPreview({...fields,upiId:config.upiId,showUpiQr:true}).html;
  assert.equal(params({uri:preview.match(/data-upi-qr="([^"]+)"/)[1].replaceAll('&amp;','&')}).get('am'),'190.00');
  saveReceiptSettings(state,{...fields,showUpiQr:undefined});
  assert.equal(settingsSnapshot(state).showUpiQr,true);
  assert.equal(settingsSnapshot(normalizeState(initialState([]))).showUpiQr,true);
});
