import test from 'node:test';
import assert from 'node:assert/strict';
import {locales,translate,translateDisplay} from './app/locale.mjs';

test('every offered language has bundled Quickbill navigation and payment text',()=>{
  for(const language of locales.keys()){
    if(language==='en')continue;
    for(const label of ['Home','Billing','Transactions','Reports','Customers','Stock','Purchases','Products','Receipt printing','Settings','Cash','Card','Credit','Save','Save & print']){
      assert.notEqual(translate(label,language),label,`${language}: ${label}`);
    }
  }
});

test('dynamic counts, accessible actions and brand names remain usable',()=>{
  assert.match(translateDisplay('Page 1 of 3','hi'),/^पेज 1 का 3$/);
  assert.match(translateDisplay('Showing 1–10 of 26 products','ta'),/1–10.*26/);
  assert.match(translateDisplay('Add Milk bread loaf','hi'),/Milk bread loaf/);
  assert.equal(translate('Eromart Quickbill','hi'),'Eromart Quickbill');
  assert.equal(translate('Outstanding','hi'),'बकाया');
});
