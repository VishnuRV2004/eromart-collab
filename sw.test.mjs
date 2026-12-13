import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

test('cached app files and versioned icons return without waiting for a stalled network, while API requests stay online',{timeout:1000},async()=>{
  const handlers=new Map();
  let requests=0;
  const cached={status:200,body:'cached app'};
  const cache={match:async path=>['/app.mjs','/icons/app-192.png'].includes(path)?cached:undefined};
  runInNewContext(await readFile(new URL('./app/sw.js',import.meta.url),'utf8'),{
    URL,
    self:{location:{origin:'http://localhost:4173'},addEventListener:(name,handler)=>handlers.set(name,handler)},
    caches:{open:async()=>cache},
    fetch:()=>{requests++;return new Promise(()=>{});}
  });
  for(const path of ['/app.mjs','/icons/app-192.png?v=2']){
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
