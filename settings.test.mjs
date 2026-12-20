import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,openOrder,addLine,settle} from './app/pos.mjs';
import {normalizeState,createBackup,readBackup,restoredState} from './app/backup.mjs';
import {sensitiveChanges} from './app/staff.mjs';
import {translate} from './app/locale.mjs';
import {settingsSnapshot,settingsLanguages,saveRegisterLanguage,saveTaxSettings,saveSettingsCategory,saveReceiptSettings,saveExpirySettings,registerServerOrigin,registerAccessKey,portalAddress,settingsReceiptPreview} from './app/settings-model.mjs';

const shop=()=>normalizeState(initialState([
  {id:'bread',name:'Bread',category:'Breads',active:true,price:5000},
  {id:'bun',name:'Bun',category:'Breads',active:true,price:2000,hsn:'1905',taxBasisPoints:500},
  {id:'coffee',name:'Coffee',category:'Drinks',active:true,price:6500,taxBasisPoints:1800}
]));
const tax={taxOn:true,rate:'5',gstin:'27AAPFU0939F1ZV',fssai:'12345678901234'};

test('settings reject invalid GST, rate and FSSAI before changing any register data',()=>{
  for(const fields of [{rate:''},{rate:'5.123'},{rate:'1e1'},{rate:'-1'},{rate:'101'},{gstin:'27AAPFU0939F1ZW'},{fssai:'123'},{taxOn:'false'}]) {
    const state=shop(),before=structuredClone(state);
    assert.throws(()=>saveTaxSettings(state,{...tax,...fields}));
    assert.deepEqual(state,before);
  }
});

test('settings use native tax changes while preserving finished and payment-locked bills',()=>{
  const state=shop();saveTaxSettings(state,tax);
  const order=openOrder(state,'Quick bill');addLine(order,state.menu[0]);
  const receipt=settle(state,order,'UPI'),history=structuredClone(receipt);
  const pending=openOrder(state,'Quick bill');addLine(pending,state.menu[0]);pending.gateway={id:'pending'};
  const locked=structuredClone(pending),open=openOrder(state,'Quick bill');addLine(open,state.menu[0]);
  saveTaxSettings(state,{...tax,taxOn:false,rate:'12.50'});
  assert.equal(state.taxBasisPoints,1250);assert.equal(open.untaxed,true);
  assert.deepEqual(pending,locked);assert.deepEqual(receipt,history);
  assert.equal(openOrder(state,'Quick bill').untaxed,true);
});

test('category settings target products and clearing overrides preserves receipt history',()=>{
  const state=shop(),order=openOrder(state,'Quick bill');addLine(order,state.menu[1]);
  const receipt=settle(state,order,'UPI'),history=structuredClone(receipt);
  assert.equal(settingsSnapshot(state).categoryTax.Breads.mixed,true);
  assert.equal(saveSettingsCategory(state,{category:'Breads',rate:'12',hsn:'1905'}),2);
  assert.equal(state.menu[2].taxBasisPoints,1800);
  saveSettingsCategory(state,{category:'Breads',rate:'',hsn:''});
  assert.ok(state.menu.slice(0,2).every(row=>!('hsn' in row)&&!('taxBasisPoints' in row)));
  assert.deepEqual(receipt,history);
  for(const fields of [{category:'Missing',rate:'5',hsn:''},{category:'Breads',rate:'2.345',hsn:''},{category:'Breads',rate:'5',hsn:'123'}]) {
    const before=structuredClone(state);assert.throws(()=>saveSettingsCategory(state,fields));assert.deepEqual(state,before);
  }
});

test('receipt settings validate atomically and preview safely for each paper size',()=>{
  const state=shop(),fields={business:'Eromart & Sons',address:'First line\nSecond line',footer:'Visit again',paper:'80 mm',showHsn:true};
  saveReceiptSettings(state,fields);
  assert.equal(settingsSnapshot(state).business,fields.business);
  for(const change of [{business:''},{business:'a'.repeat(101)},{address:'a'.repeat(301)},{footer:'a'.repeat(201)},{paper:'Letter'},{showHsn:'true'}]) {
    const before=structuredClone(state);assert.throws(()=>saveReceiptSettings(state,{...fields,...change}));assert.deepEqual(state,before);
  }
  for(const [paper,width] of [['58 mm','50mm'],['80 mm','76mm'],['A4','180mm']]) {
    const result=settingsReceiptPreview({...fields,business:'<img src=x>',footer:'<script>bad()</script>',paper});
    assert.equal(result.width,width);assert.ok(result.html.includes('&lt;img src=x&gt;'));assert.ok(!result.html.includes('<script>'));
    assert.match(result.html,/HSN \/ SAC/);assert.match(result.html,/₹190.00/);
  }
  assert.ok(!settingsReceiptPreview({...fields,showHsn:false}).html.includes('HSN / SAC'));
});

test('language and expiry settings survive register backup and retain local credentials',()=>{
  const state=shop();state.staff=[{id:'manager',name:'Mary',role:'Manager',active:true,secret:{salt:'private',hash:'hash'}}];
  state.sync={server:'https://example.com',key:'private-key',revision:3};state.recovery={salt:'local',hash:'recovery'};
  for(const [code] of settingsLanguages){saveRegisterLanguage(state,code);assert.equal(settingsSnapshot(state).language,code);}
  assert.throws(()=>saveRegisterLanguage(state,'xx'));
  assert.equal(translate('Missing translation','kn'),'Missing translation');
  saveExpirySettings(state,'0');assert.equal(state.kitchen.expiryAlertDays,0);
  saveExpirySettings(state,'365');assert.equal(settingsSnapshot(state).expiry,365);
  for(const value of ['',-1,366,'2.5','bad'])assert.throws(()=>saveExpirySettings(state,value));
  const encoded=createBackup(state);assert.ok(!encoded.includes('private-key'));assert.ok(!encoded.includes('"staff"'));
  const restored=restoredState(state,readBackup(encoded).state);
  assert.equal(restored.registerPreferences.language,'gu');assert.equal(restored.kitchen.expiryAlertDays,365);
  assert.deepEqual(restored.staff,state.staff);assert.deepEqual(restored.recovery,state.recovery);assert.equal(restored.sync.key,'private-key');
  const next=structuredClone(state);saveRegisterLanguage(next,'en');
  assert.ok(sensitiveChanges(state,next).some(row=>row.action==='Settings changed'));
});

test('owner connection validates origins and portal controls use fixed workspace paths',()=>{
  assert.equal(registerServerOrigin('https://example.com/','http://localhost:4210'),'https://example.com');
  assert.equal(registerServerOrigin('http://127.0.0.1:4210','http://127.0.0.1:4210'),'');
  assert.equal(registerServerOrigin('','http://localhost:4210'),'');
  assert.equal(registerServerOrigin('http://localhost:4173','https://example.com'),'http://localhost:4173');
  for(const value of ['bad','javascript:alert(1)','http://example.com','https://user:password@example.com','https://example.com/api','https://example.com?key=secret','https://example.com/#owner'])assert.throws(()=>registerServerOrigin(value,'http://localhost:4210'));
  assert.equal(portalAddress('https://example.com','owner'),'https://example.com/owner');
  assert.equal(portalAddress('','accounting'),'/back-office');assert.equal(portalAddress('','staff'),'/staff');
  assert.throws(()=>portalAddress('','__proto__'));
  for(const server of ['javascript:alert(1)','data:text/html,bad','https://user:password@example.com','http://example.com'])assert.throws(()=>portalAddress(server,'owner'));
});

test('restored registers require a fresh access key before authenticated requests',()=>{
  const source=shop();source.sync={server:'https://example.com',key:'private-key',revision:3};
  const restored=restoredState(shop(),readBackup(createBackup(source)).state);
  assert.equal(restored.sync.key,undefined);
  assert.throws(()=>registerAccessKey(restored.sync.key),/access key/);
  for(const key of ['', '   ', null, 123])assert.throws(()=>registerAccessKey(key));
  assert.equal(registerAccessKey('  settings-test-key  '),'settings-test-key');
});
