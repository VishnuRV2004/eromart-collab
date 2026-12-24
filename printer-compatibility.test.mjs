import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {savedPrinter,connectReceiptPrinting} from './app/bluetooth-printer.mjs';
import {createSaasClient} from './app/saas-client.mjs';
import {createBackup,readBackup,restoredState} from './app/backup.mjs';
import {saveReceiptSettings,saveRegisterLanguage} from './app/settings-model.mjs';
import {eromartServer} from './server.mjs';

// Existing PR #34 data, written before this integration. Treat the key and fields as an upgrade contract.
const printerKey='eromart.bluetooth.printer';
const legacySetup='{"address":"00:11:22:33:44:55","name":"Shop receipt printer","width":"80 mm","cut":true}';
function memory(){
  const values=new Map(),writes=[];
  return {writes,getItem:key=>values.get(key)??null,setItem:(key,value)=>{writes.push(key);values.set(key,String(value));},removeItem:key=>{writes.push(key);values.delete(key);}};
}
function globals(t,values){
  const previous=Object.fromEntries(Object.keys(values).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for(const [key,value]of Object.entries(values))Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{for(const [key,descriptor]of Object.entries(previous))if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];});
}

test('an upgrade reads existing 58/80 mm printer selections without rewriting or resetting them',async t=>{
  const storage=memory();globals(t,{localStorage:storage});
  const upgraded=await import('./app/bluetooth-printer.mjs?upgrade-compatibility');
  for(const width of ['58 mm','80 mm'])for(const cut of [false,true]){
    const original=JSON.stringify({...JSON.parse(legacySetup),width,cut});
    storage.setItem(printerKey,original);storage.writes.length=0;
    assert.deepEqual(upgraded.savedPrinter(),{...JSON.parse(original),feed:'25 mm'});
    const android={printer:{}};upgraded.connectReceiptPrinting(android,()=>{});
    assert.equal(android.receiptPrinter({paper:'A4'}),false);
    assert.equal(storage.getItem(printerKey),original);
    assert.deepEqual(storage.writes,[],'loading the integration or opening the system print path must not change printer setup');
  }
});

test('receipt corrections, cloud sync, backup restore and switching tenant accounts preserve the device printer',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'eromart-printer-compat-'));
  const server=eromartServer({directory,saasEnabled:true,log:()=>{}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true});});
  const address='http://127.0.0.1:'+server.address().port,storage=memory(),session=memory(),reloads=[];
  storage.setItem(printerKey,legacySetup);storage.writes.length=0;
  globals(t,{localStorage:storage,sessionStorage:session,window:{eromartAndroid:{accountServer:address,version:'compatibility-test'},dispatchEvent(){}},location:{origin:'https://appassets.androidplatform.net',reload:()=>reloads.push(true),replace(){}}});
  const cloud=createSaasClient();await cloud.configuration();
  const credentials={password:'Printer-test-account-2026!',name:'Test owner'};
  const owner=await cloud.signUp({...credentials,email:'first@printer.test',business:'First shop'});
  const first=await cloud.context(owner);t.after(()=>first.dispose?.());
  const state=JSON.parse(storage.getItem(first.registerKey));
  saveRegisterLanguage(state,'ta');
  saveReceiptSettings(state,{business:'Corrected shop heading',address:'Updated shop address',footer:'Updated footer',paper:'58 mm',showHsn:true});
  storage.setItem(first.registerKey,JSON.stringify(state));first.onPersist(state,'Settings');
  assert.equal((await first.syncNow()).dirty,false);
  await first.cloudCopy();assert.equal(reloads.length,1);
  assert.equal(JSON.parse(storage.getItem(first.registerKey)).receiptSettings.name,'Corrected shop heading');
  assert.equal(storage.getItem(printerKey),legacySetup);
  const backup=createBackup(state),snapshot=readBackup(backup);
  assert.ok(!backup.includes('00:11:22:33:44:55'),'register backups must not copy a phone-specific printer');
  assert.ok(!JSON.stringify(await cloud.request('register')).includes('00:11:22:33:44:55'),'cloud sync must not copy a phone-specific printer');
  await first.signOut();assert.equal(storage.getItem(printerKey),legacySetup);
  const member=await cloud.signUp({...credentials,email:'second@printer.test',business:'Second shop'});
  const second=await cloud.context(member);t.after(()=>second.dispose?.());
  assert.notEqual(second.registerKey,first.registerKey);
  const restored=restoredState(JSON.parse(storage.getItem(second.registerKey)),snapshot.state);
  storage.setItem(second.registerKey,JSON.stringify(restored));
  assert.deepEqual(savedPrinter(),{...JSON.parse(legacySetup),feed:'25 mm'});
  await second.signOut();
  assert.equal(storage.getItem(printerKey),legacySetup);
  assert.ok(!storage.writes.includes(printerKey),'account and register workflows must never clear or rewrite device printer preferences');
});

test('Android app IDs and WebView origin stay compatible with existing printer storage',async()=>{
  const gradle=await readFile(new URL('./android/app/build.gradle.kts',import.meta.url),'utf8');
  const assets=await readFile(new URL('./android/app/src/main/java/com/eromart/pos/WebAssets.kt',import.meta.url),'utf8');
  assert.equal(gradle.match(/applicationId\s*=\s*"([^"]+)"/)?.[1],'com.eromart.pos','changing release identity creates a separate Android data sandbox');
  assert.equal(gradle.match(/applicationIdSuffix\s*=\s*"([^"]+)"/)?.[1],'.debug','debug previews keep a separate sandbox');
  assert.equal(assets.match(/HOST\s*=\s*"([^"]+)"/)?.[1],'appassets.androidplatform.net','changing the WebView origin hides existing localStorage printer preferences');
  assert.match(assets,/ORIGIN\s*=\s*"https:\/\/\$HOST"/);
  assert.match(assets,/HOME\s*=\s*"\$ORIGIN\/"/);
});
