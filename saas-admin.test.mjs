import test from 'node:test';
import assert from 'node:assert/strict';
import {planOptions,renewalDefaults,suggestedSubscriptionEnd} from './app/saas-admin.mjs';

test('subscription options retain the current archived plan without offering other inactive plans',()=>{
  const plans=[{id:'legacy',name:'Legacy',status:'archived'},{id:'active',name:'Current',status:'active'},{id:'draft',name:'Draft',status:'draft'}];
  const edit=planOptions(plans,'legacy',false,true);
  assert.match(edit,/<option value="legacy" selected>Legacy · archived<\/option>/);
  assert.ok(edit.includes('value="active"'));assert.ok(!edit.includes('value="draft"'));
  const create=planOptions(plans,'legacy');assert.ok(!create.includes('value="legacy"'));
});

test('changing the renewal plan selects that plan’s duration and price and preserves a manual tender',()=>{
  const monthly={price:49900,durationDays:30},quarterly={price:249999,durationDays:90};
  assert.deepEqual(renewalDefaults(monthly),{amount:'499.00',days:30,method:'Bank transfer'});
  assert.deepEqual(renewalDefaults(quarterly,'UPI'),{amount:'2499.99',days:90,method:'UPI'});
  assert.deepEqual(renewalDefaults(quarterly,'Complimentary'),{amount:'2499.99',days:90,method:'Bank transfer'});
  assert.deepEqual(renewalDefaults({price:0,durationDays:14},'Cash'),{amount:'0.00',days:14,method:'Complimentary'});
});


test('suggested subscription ends use the selected plan duration and inclusive UTC dates',()=>{
  assert.equal(suggestedSubscriptionEnd('2028-02-28',3),'2028-03-01');
  assert.equal(suggestedSubscriptionEnd('2026-12-23',90),'2027-03-22');
  assert.equal(suggestedSubscriptionEnd('2026-12-23',1),'2026-12-23');
  assert.equal(suggestedSubscriptionEnd('',30),'');
});
