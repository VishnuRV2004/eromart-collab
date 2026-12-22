import test from 'node:test';
import assert from 'node:assert/strict';
import {indianMobile} from './app/mobile-number.mjs';
import {passwordCredentials,verifyPassword} from './app/quick-bill-store.mjs';
import {createQuickRegister} from './app/quick-bill-model.mjs';
import {saveCustomer} from './app/pos.mjs';

test('Indian mobile entries require ten subscriber digits and report an error',()=>{
  assert.equal(indianMobile('9876500123'),'9876500123');
  assert.equal(indianMobile('+91 98765 00123'),'+91 98765 00123');
  for(const value of ['987650123','98765001234','1234567890','98765abc23']){
    assert.throws(()=>indianMobile(value),/10-digit Indian mobile number/);
  }
  const state=createQuickRegister('Shop');
  saveCustomer(state,{name:'One',phone:'9876500123',limit:null});
  assert.throws(()=>saveCustomer(state,{name:'Two',phone:'+91 9876500123',limit:null}),/already used/);
});

test('Quickbill accepts a nonempty password shorter than ten characters',async()=>{
  const credentials=await passwordCredentials('abc');
  assert.equal(await verifyPassword('abc',credentials),true);
  assert.equal(await verifyPassword('other',credentials),false);
  await assert.rejects(passwordCredentials(''),/Enter a password/);
});
