import test from 'node:test';
import assert from 'node:assert/strict';
import {selectBillingPayment,billingPaymentRows} from './app/billing-model.mjs';
const blank=()=>({Cash:'',UPI:'',Card:'',Credit:''});
test('switching suggested payment rows never accumulates amounts or leaves UPI at zero',()=>{
  let state={amounts:blank(),automatic:{}};
  for(const method of ['Cash','UPI','Card','Credit','UPI','Card','UPI']){
    state=selectBillingPayment(state.amounts,state.automatic,method,20500);
    for(const other of Object.keys(state.amounts).filter(name=>name!==method))assert.equal(state.amounts[other],'');
    assert.equal(state.amounts[method],method==='Cash'?'':method==='Credit'?'0':'205.00');
    if(['UPI','Card'].includes(method))assert.equal(billingPaymentRows(state.amounts,20500).method,method);
  }
});
test('a manually entered full tender is replaced when choosing another method',()=>{
  const next=selectBillingPayment({...blank(),Cash:'205'}, {}, 'UPI',20500);
  assert.deepEqual(next.amounts,{Cash:'',UPI:'205.00',Card:'',Credit:''});
  const cash=selectBillingPayment(next.amounts,next.automatic,'Cash',20500);
  assert.deepEqual(cash.amounts,blank(),'Cash remains empty so typing 100 cannot append a suggested amount');
});
test('intentional partial payments survive switching and the remainder is suggested once',()=>{
  let next=selectBillingPayment({...blank(),Cash:'40'}, {}, 'UPI',10000);
  assert.deepEqual(next.amounts,{Cash:'40',UPI:'60.00',Card:'',Credit:''});
  next=selectBillingPayment(next.amounts,{},'Card',10000);
  assert.equal(next.amounts.Card,'','an already covered manual split must not suggest zero or an extra total');
  assert.deepEqual(billingPaymentRows(next.amounts,10000),{method:'Split',split:next.amounts});
  const credit=selectBillingPayment({...blank(),Cash:'40',Credit:'60'}, {}, 'Credit',10000);
  assert.equal(credit.amounts.Credit,'60','manual credit allocation is retained');
});
test('zero and invalid entries cannot produce a misleading new payment suggestion',()=>{
  assert.equal(selectBillingPayment({...blank(),UPI:'0.00'}, {},'UPI',20500).amounts.UPI,'205.00');
  const next=selectBillingPayment({...blank(),Cash:'oops'}, {},'UPI',20500);
  assert.equal(next.amounts.Cash,'oops');assert.equal(next.amounts.UPI,'');
  assert.throws(()=>billingPaymentRows(next.amounts,20500),/amount/);
});
