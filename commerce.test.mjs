import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {join,dirname,resolve,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID,createHmac} from 'node:crypto';
import {eromartServer} from './server.mjs';
import {initialState,settle,refundBill,saveIngredient,saveRecipe,confirmPreparation,makeTicket} from './app/pos.mjs';
import {normalizeState,createBackup,readBackup,restoredState} from './app/backup.mjs';
import {onlineCatalog,importOnlineOrder,onlineResults,assertOnlineBills,cancelOnlineOrder} from './app/online.mjs';
import {quickPurchase,mainKitchen} from './app/kitchen.mjs';
import {dailySummary,localDay} from './app/closing.mjs';
import {accountingJournal} from './app/accounts.mjs';

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'eromart-commerce-')),config={directory,registerKey:'register-test',ownerKey:'owner-test',marketplaceKey:'marketplace-test',log:()=>{}};
  let server,origin;
  async function start(){server=eromartServer(config);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;}
  const stop=()=>new Promise(resolve=>server.close(resolve));await start();
  t.after(async()=>{await stop();assert.equal(dirname(resolve(directory)),resolve(tmpdir()));assert.ok(basename(directory).startsWith('eromart-commerce-'));await rm(directory,{recursive:true,force:true});});
  async function request(path,input,key){const response=await fetch(origin+path,{method:input===undefined?'GET':'POST',headers:{...(key?{Authorization:'Bearer '+key}:{}),...(input===undefined?{}:{'Content-Type':'application/json'})},body:input===undefined?undefined:JSON.stringify(input)});return {status:response.status,data:await response.json()};}
  const post=async(path,input,key)=>{const result=await request(path,input,key);assert.equal(result.status,200,JSON.stringify(result.data));return result.data;};
  const branch=async(name='Bhavani')=>(await post('/api/commerce/admin/branch',{name,slug:name.toLowerCase(),address:'Main road',phone:'9000012345'},'owner-test')).branch;
  return {request,post,branch,restart:async()=>{await stop();await start();},signed:async input=>{const raw=JSON.stringify(input),signature=createHmac('sha256',config.marketplaceKey).update(raw).digest('hex');const response=await fetch(origin+'/api/marketplace/order',{method:'POST',headers:{'Content-Type':'application/json','x-eromart-signature':signature},body:raw});return {status:response.status,data:await response.json()};}};
}
function register(branchId,stock=10){const state=normalizeState(initialState([{id:'bun',name:'Butter bun',category:'Bakery',price:5000,stock,active:true,allergens:'Milk, Wheat'}]));state.taxBasisPoints=500;state.online={branchId,terminal:randomUUID(),revision:0,location:mainKitchen,key:'register-test',results:[]};return state;}
const publish=async(f,state)=>{state.online.revision++;return f.post('/api/commerce/register/publish',onlineCatalog(state,{...state.online,revision:state.online.revision}),'register-test');};
const orderInput=(branchId,changes={})=>({branchId,clientId:randomUUID(),customerName:'Anu',phone:'9000012345',mode:'Pickup',items:[{id:'bun',qty:1}],...changes});
const inbox=async(f,state)=>f.post('/api/commerce/register/inbox',{branchId:state.online.branchId,terminal:state.online.terminal},'register-test');

test('public ordering, lost replies, POS acceptance, offline settlement, returns and verified reviews form one ledger',async t=>{
  const f=await fixture(t),branch=await f.branch(),state=register(branch.id,2);await publish(f,state);
  const input=orderInput(branch.id),placed=await f.post('/api/shop/order',input);
  assert.equal(placed.order.quote.total,5250);assert.deepEqual(await f.post('/api/shop/order',input),placed);
  await f.restart();assert.deepEqual(await f.post('/api/shop/order',input),placed);
  assert.equal((await f.post('/api/shop/recover',{clientId:input.clientId})).record.id,placed.order.id);
  assert.equal((await f.request('/api/shop/order',{...input,items:[{id:'bun',qty:2}]})).status,409);
  const remote=(await inbox(f,state)).orders[0];const {order}=importOnlineOrder(state,remote);assert.equal(importOnlineOrder(state,remote).order,order);assert.equal(state.menu[0].stock,2);
  assert.throws(()=>settle(state,order,'Credit'),/must be paid/);
  await publish(f,state);assert.equal((await f.post('/api/shop/status',{id:placed.order.id,token:placed.token})).record.status,'Accepted');
  const changed=structuredClone(state);changed.orders[0].lines[0].qty++;assert.throws(()=>assertOnlineBills(state,changed),/fixed/);
  const receipt=settle(state,order,'UPI');assert.equal(state.menu[0].stock,1);assert.equal(onlineResults(state)[0].status,'Completed');
  assert.throws(()=>settle(state,order,'UPI'),/already been paid/);
  await publish(f,state);await publish(f,state);assert.equal((await f.post('/api/shop/status',{id:placed.order.id,token:placed.token})).record.receiptId,receipt.id);
  assert.equal((await f.request('/api/shop/status',{id:placed.order.id,token:'bad'})).status,404);
  await f.post('/api/shop/review',{id:placed.order.id,token:placed.token,rating:5,comment:'Fresh bread'});
  assert.equal((await f.post('/api/shop/menu',{branchId:branch.id})).reviews.length,0);
  const admin=await f.post('/api/commerce/admin/state',undefined,'owner-test');await f.post('/api/commerce/admin/review',{id:admin.reviews[0].id,approved:true},'owner-test');
  assert.equal((await f.post('/api/shop/menu',{branchId:branch.id})).reviews[0].comment,'Fresh bread');
  refundBill(state,receipt.id,'Returned',true,true);assert.equal(state.menu[0].stock,2);await publish(f,state);
  assert.equal((await f.post('/api/shop/status',{id:placed.order.id,token:placed.token})).record.refunded,5250);
  for(const entry of accountingJournal(state))assert.equal(entry.lines.reduce((sum,row)=>sum+row.debit-row.credit,0),0);
});

test('concurrent orders cannot oversell resources, client totals cannot replace prices and branch data stays separate',async t=>{
  const f=await fixture(t),a=await f.branch(),b=await f.branch('Kumara'),first=register(a.id,1),second=register(b.id,7);await publish(f,first);await publish(f,second);
  const outcomes=await Promise.all([f.request('/api/shop/order',orderInput(a.id)),f.request('/api/shop/order',orderInput(a.id))]);
  assert.deepEqual(outcomes.map(row=>row.status).sort(),[200,400]);
  assert.equal((await f.post('/api/shop/order',orderInput(b.id))).order.quote.total,5250);
  assert.equal((await f.request('/api/shop/order',orderInput(b.id,{expectedTotal:1}))).status,409);
  assert.equal((await f.request('/api/commerce/register/inbox',{branchId:a.id,terminal:second.online.terminal},'register-test')).status,403);
  assert.equal((await inbox(f,first)).orders.length,1);assert.equal((await inbox(f,second)).orders.length,1);
  assert.equal((await f.request('/api/commerce/admin/state',undefined,'register-test')).status,401);
});

test('coupons, delivery zones and quote review are authoritative and have repeat-safe usage limits',async t=>{
  const f=await fixture(t),branch=await f.branch(),state=register(branch.id);await publish(f,state);
  await f.post('/api/commerce/admin/zone',{branchId:branch.id,name:'Nearby',postcodes:'638301, 638302',minimum:5000,fee:2000},'owner-test');
  await f.post('/api/commerce/admin/coupon',{branchId:branch.id,code:'FIRST',type:'percent',value:1000,minimum:5000,maximum:1000,limit:1,active:true},'owner-test');
  const input=orderInput(branch.id,{mode:'Delivery',postcode:'638301',address:'Main road',coupon:'FIRST'});
  const quote=(await f.post('/api/shop/quote',input)).quote;assert.equal(quote.delivery,2000);assert.equal(quote.discount,700);assert.equal(quote.total,6615);
  const result=await f.post('/api/shop/order',{...input,expectedTotal:quote.total});assert.equal((await f.post('/api/shop/order',input)).order.id,result.order.id);
  const imported=importOnlineOrder(state,(await inbox(f,state)).orders[0]).order;
  assert.deepEqual(makeTicket(state,imported).lines.map(row=>row.name),['Butter bun']);
  assert.equal((await f.request('/api/shop/order',orderInput(branch.id,{...input,clientId:randomUUID()}))).status,400);
  assert.equal((await f.request('/api/shop/quote',{...input,postcode:'999999'})).status,400);
  const active=await f.post('/api/commerce/admin/state',undefined,'owner-test'),zone=active.branches[0].zones[0];
  await f.post('/api/commerce/admin/zone',{...zone,branchId:branch.id,postcodes:'638301',fee:1000},'owner-test');
  assert.equal((await f.post('/api/commerce/admin/state',undefined,'owner-test')).branches[0].zones.length,1);
});

test('table bookings reserve real capacity, retry once and do not expose private customer details',async t=>{
  const f=await fixture(t),branch=await f.branch(),state=register(branch.id);state.dining.tables=state.dining.tables.slice(0,1);await publish(f,state);
  const input={branchId:branch.id,clientId:randomUUID(),customerName:'Anu',phone:'9000099999',at:new Date(Date.now()+3600000).toISOString(),guests:4};
  const booked=await f.post('/api/shop/book',input);assert.equal((await f.post('/api/shop/book',input)).booking.id,booked.booking.id);
  assert.equal((await f.request('/api/shop/book',{...input,clientId:randomUUID()})).status,400);
  const pending=(await inbox(f,state)).bookings[0];assert.equal(pending.customerName,'Anu');
  await f.post('/api/commerce/register/decision',{branchId:branch.id,terminal:state.online.terminal,id:pending.id,status:'Confirmed'},'register-test');
  state.online.bookingResults=[{id:pending.id,status:'Seated'}];await publish(f,state);
  assert.equal((await f.post('/api/shop/status',{id:pending.id,token:booked.token})).record.status,'Seated');
  assert.ok(!JSON.stringify((await f.post('/api/shop/menu',{branchId:branch.id}))).includes('9000099999'));
});

test('signed marketplace intake verifies paid amounts and never collects or deducts again on retry',async t=>{
  const f=await fixture(t),branch=await f.branch(),state=register(branch.id);await publish(f,state);
  const input=orderInput(branch.id,{source:'Zomato',externalId:'Z1001',prepaid:true,paidTotal:5250,total:5250});
  assert.equal((await f.request('/api/marketplace/order',input)).status,401);
  const result=await f.signed(input);assert.equal(result.status,200);assert.equal((await f.signed(input)).data.order.id,result.data.order.id);
  const remote=(await inbox(f,state)).orders[0],{order}=importOnlineOrder(state,remote);
  assert.throws(()=>settle(state,order,'Cash',5250),/already prepaid/);
  const receipt=settle(state,order,'Marketplace');assert.equal(receipt.total,5250);assert.equal(state.menu[0].stock,9);
  assert.equal(dailySummary(state,localDay()).byMethod.find(row=>row.method==='Marketplace').total,5250);
  await publish(f,state);assert.equal((await f.post('/api/shop/status',{id:result.data.order.id,token:result.data.token})).record.status,'Completed');
});

test('recipe preparation, cancellation and subsequent publication release only unused reservations',async t=>{
  const f=await fixture(t),branch=await f.branch(),state=register(branch.id);delete state.menu[0].stock;
  saveIngredient(state,'Flour','g',undefined,{allergens:'Wheat'});const flour=state.ingredients[0];quickPurchase(state,flour.id,mainKitchen,200,1000,'Purchase','one');saveRecipe(state,'bun',[{id:flour.id,qty:100}],{yield:1});await publish(f,state);
  await f.post('/api/shop/order',orderInput(branch.id));const {order}=importOnlineOrder(state,(await inbox(f,state)).orders[0]);makeTicket(state,order);confirmPreparation(state,order,'prepare');assert.equal(state.ingredients[0].stock,100);
  await publish(f,state);assert.equal((await f.post('/api/shop/order',orderInput(branch.id))).order.status,'Pending');
  cancelOnlineOrder(state,order.external.id,'Customer cancelled');assert.equal(state.ingredients[0].stock,100);await publish(f,state);
  assert.equal(state.orders.length,0);assert.ok(state.stockMovements.some(row=>row.reason==='Prepared waste'));
});

test('public branch metadata hides access keys and backups retain the register connection only on its original device',()=>{
  const state=register(randomUUID());state.online.server='https://orders.example.com';state.online.pendingPublication={revision:1};
  const backup=createBackup(state);assert.ok(!backup.includes('register-test'));
  const saved=readBackup(backup).state;assert.equal(saved.online.key,undefined);
  const restored=restoredState(state,saved);assert.equal(restored.online.key,'register-test');assert.equal(restored.online.pendingPublication,undefined);
});

test('publication retries preserve one revision and malformed or stale publications cannot replace the menu',async t=>{
  const f=await fixture(t),branch=await f.branch(),state=register(branch.id),payload=onlineCatalog(state,{...state.online,revision:1});
  const first=await f.post('/api/commerce/register/publish',payload,'register-test');
  assert.deepEqual(await f.post('/api/commerce/register/publish',payload,'register-test'),first);
  const changed=structuredClone(payload);changed.items[0].price++;
  assert.equal((await f.request('/api/commerce/register/publish',changed,'register-test')).status,409);
  const unsafe=structuredClone(payload);unsafe.revision=2;unsafe.performance.items=[{id:'bun',name:'Bun',qty:'<img src=x>',total:1}];
  assert.equal((await f.request('/api/commerce/register/publish',unsafe,'register-test')).status,400);
  assert.equal((await f.post('/api/shop/menu',{branchId:branch.id})).items[0].price,5000);
  assert.equal((await f.request('/api/shop/order',null)).status,400);
});
