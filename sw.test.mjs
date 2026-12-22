import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

test('cached app files and versioned icons return without waiting for a stalled network, while API requests stay online',{timeout:1000},async()=>{
  const handlers=new Map();
  let requests=0;
  const cached={status:200,body:'cached app'};
  const offlinePaths=['/app.mjs','/icons/app-192.png','/quickbill-mobile.css','/ui-icons.mjs','/mobile-shell.mjs','/mobile-workspace.mjs','/locale-catalog.mjs','/fonts/Inter-latin.woff2','/fonts/Inter-latin-ext.woff2'];
  const cache={match:async path=>offlinePaths.includes(path)?cached:undefined};
  runInNewContext(await readFile(new URL('./app/sw.js',import.meta.url),'utf8'),{
    URL,
    self:{location:{origin:'http://localhost:4173'},addEventListener:(name,handler)=>handlers.set(name,handler)},
    caches:{open:async()=>cache},
    fetch:()=>{requests++;return new Promise(()=>{});}
  });
  for(const path of [...offlinePaths,'/icons/app-192.png?v=2']){
    let response;
    handlers.get('fetch')({request:{method:'GET',url:'http://localhost:4173'+path},respondWith:value=>{response=value;}});
    assert.equal(await response,cached);
  }
  assert.equal(requests,0);
  for(const request of [
    {method:'GET',url:'http://localhost:4173/api/owner'},
    {method:'POST',url:'http://localhost:4173/api/sync'},
    {method:'GET',url:'https://example.com/app.mjs'}
  ]){
    let intercepted=false;
    handlers.get('fetch')({request,respondWith:()=>{intercepted=true;}});
    assert.equal(intercepted,false);
  }
});


test('every offline app asset exists so an update cannot fail on a missing bundled file',async()=>{
  const handlers=new Map();let assets;
  runInNewContext(await readFile(new URL('./app/sw.js',import.meta.url),'utf8'),{
    URL,self:{addEventListener:(name,handler)=>handlers.set(name,handler),skipWaiting:()=>{}},
    caches:{open:async()=>({addAll:async files=>{assets=files;}})}
  });
  let installation;handlers.get('install')({waitUntil:pending=>{installation=pending;}});await installation;
  assert.ok(assets.includes('/mobile-workspace.mjs'));
  assert.ok(assets.includes('/locale-catalog.mjs'));
  assert.ok(assets.includes('/fonts/Inter-latin-ext.woff2'));
  await Promise.all(assets.map(path=>readFile(new URL('./app/'+(path==='/'?'index.html':path.slice(1)),import.meta.url))));
});
