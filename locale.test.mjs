import test from 'node:test';
import assert from 'node:assert/strict';
import {locales,translate,translateDisplay} from './app/locale.mjs';
import {readFileSync} from 'node:fs';
import {billingProducts} from './app/billing-model.mjs';
import {productRows} from './app/products-model.mjs';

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
  assert.equal(translateDisplay('Add Milk bread loaf','hi'),'जोड़ें मिल्क ब्रेड लोफ');
  assert.equal(translate('Eromart Quickbill','hi'),'Eromart Quickbill');
  assert.equal(translate('Outstanding','hi'),'बकाया');
});

test('starter product names are translated and searchable in every offered language',()=>{
  const products=JSON.parse(readFileSync(new URL('./app/menu.json',import.meta.url)));
  const billingState={menu:products};
  const snapshot={products:products.map(item=>({id:item.id,name:item.name,print:item.name,cat:item.category,price:item.price/100,active:true}))};
  for(const language of locales.keys()){
    if(language==='en')continue;
    for(const product of products){
      const name=translate(product.name,language);
      assert.notEqual(name,product.name,`${language}: ${product.name}`);
      assert.equal(billingProducts(billingState,{query:name})[0]?.id,product.id);
      assert.equal(productRows(snapshot,{query:name})[0]?.id,product.id);
    }
  }
  assert.match(translateDisplay('Filter coffee × 2','hi'),/^फ़िल्टर कॉफ़ी × 2$/);
});
