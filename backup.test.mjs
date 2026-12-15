import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,openOrder,addLine,settle} from './app/pos.mjs';
import {createBackup,normalizeState,readBackup,restoredState} from './app/backup.mjs';

const terminal='11111111-1111-4111-8111-111111111111';
function register(bills=1) {
  const product={id:'B01',name:'Bread & <butter>',price:6500,active:true,stock:20};
  const state=normalizeState(initialState([product]));
  for(let i=0;i<bills;i++){const order=openOrder(state,'Quick bill');addLine(order,product);settle(state,order,'Cash',6500);}
  return state;
}
const edit=(state,change)=>{const data=JSON.parse(createBackup(state));change(data);return JSON.stringify(data);};

test('a backup restores every record and photo',()=>{
  const state=register(2);
  openOrder(state,'Dine-in','T01');
  const backup=readBackup(createBackup(state,{B01:'data:image/png;base64,AAAA'}));
  assert.deepEqual(backup.state,JSON.parse(JSON.stringify(state)));
  assert.deepEqual(backup.photos,{B01:'data:image/png;base64,AAAA'});
});

test('damaged, foreign and unsafe files are rejected',()=>{
  const state=register();
  assert.throws(()=>readBackup('{"format":'),/not a readable/);
  assert.throws(()=>readBackup('{}'),/not an Eromart backup/);
  assert.throws(()=>readBackup('null'),/not an Eromart backup/);
  assert.throws(()=>readBackup(edit(state,data=>{data.version=2;})),/newer version/);
  assert.throws(()=>readBackup(edit(state,data=>{delete data.state.receipts;})),/incomplete/);
  assert.throws(()=>readBackup(edit(state,data=>{delete data.state;})),/incomplete/);
  assert.throws(()=>readBackup(edit(state,data=>{data.state.customers={};})),/incomplete/);
  assert.throws(()=>readBackup(edit(state,data=>{data.state.receipts[0].total='1';})),/incomplete/);
  assert.throws(()=>readBackup(edit(state,data=>{data.state.receipts[0].id='<img src=x>';})),/invalid records/);
});

test('the access key never leaves the register, and pairing survives a restore',()=>{
  const saved=register();
  saved.sync={terminal,revision:4,acked:4,server:'',key:'secret-key'};
  const text=createBackup(saved);
  assert.equal(text.includes('secret-key'),false);
  assert.equal(saved.sync.key,'secret-key');
  const backup=readBackup(text).state;
  const current=structuredClone(saved);
  current.sync.revision=9;current.sync.acked=9;
  assert.deepEqual(restoredState(current,backup).sync,{...current.sync,revision:10});
  assert.equal(restoredState(register(),backup).sync.terminal,terminal);
  backup.sync.terminal='22222222-2222-4222-8222-222222222222';
  assert.throws(()=>restoredState(current,backup),/different paired register/);
});

test('a pending online payment blocks a restore',()=>{
  const current=register();
  openOrder(current,'Quick bill').gateway={id:'attempt'};
  assert.throws(()=>restoredState(current,register()),/pending online payment/);
});
