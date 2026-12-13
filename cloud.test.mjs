import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { eromartServer } from './server.mjs';
import { razorpayGateway } from './razorpay.mjs';
import { initialState, openOrder, addLine, makeTicket, settle } from './app/pos.mjs';
import { accountingJournal, kitchenWorkspaces, applyRegisterWork } from './app/accounts.mjs';
import { kitchenProfit, mainKitchen, saveKitchenSettings, addLocation, stockPosition } from './app/kitchen.mjs';

async function fixture(t,gateway) {
  const directory=await mkdtemp(join(tmpdir(),'eromart-test-'));
  const options={directory,gateway,registerKey:'fixture-register-key',ownerKey:'fixture-owner-key'};
  let server,origin;
  async function start() {
    server=eromartServer(options);
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    origin='http://127.0.0.1:'+server.address().port;
  }
  const stop=()=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  await start();
  t.after(async()=>{ await stop(); await rm(directory,{recursive:true,force:true}); });
  return {
    async request(path,data,key=path==='/api/owner'?options.ownerKey:options.registerKey) {
      const response=await fetch(origin+path,{method:data===undefined?'GET':'POST',
        headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
      return {status:response.status,body:await response.json()};
    },
    async restart() { await stop(); await start(); }
  };
}

test('out-of-order and repeated owner sync keep bills once and stock at the latest absolute balance',async t=>{
  const {request,restart}=await fixture(t);
  const terminal=randomUUID();
  const make=(revision,receipts,stock)=>({ terminal,revision,receipts,stock:[{id:'B01',name:'Bread',stock,unit:'pcs'}],
    refunds:[],collections:[],creditDue:0 });
  const bill={id:'E00001',orderId:randomUUID(),total:6500,method:'Cash',createdAt:new Date().toISOString()};
  const first=make(1,[],18);
  const sale=make(4,[bill],17);
  assert.equal((await request('/api/owner',undefined,'fixture-register-key')).status,401);
  assert.equal((await request('/api/sync',first,'fixture-owner-key')).status,401);
  assert.equal((await request('/api/sync',first)).status,200);
  const replies=await Promise.all([request('/api/sync',sale),request('/api/sync',sale),request('/api/sync',first)]);
  assert.deepEqual(replies.map(result=>result.status),[200,200,200]);
  await restart();
  assert.equal((await request('/api/sync',sale)).body.revision,4);
  assert.equal((await request('/api/sync',{...sale,stock:[]})).status,409);
  assert.equal((await request('/api/sync',make(5,[],18))).status,409);
  assert.equal((await request('/api/sync',{...sale,terminal:randomUUID()})).status,409);
  const {snapshot}=(await request('/api/owner')).body;
  assert.equal(snapshot.stock[0].stock,17);
  assert.deepEqual(snapshot.receipts,[bill]);
});

test('Razorpay verification recovers a lost create reply and only accepts one captured payment for the bill',async t=>{
  let paymentLink, createCalls=0, paid=false, correctAmount=false;
  const gateway=razorpayGateway({key:'rzp_test_fixture',secret:'fixture',mode:'test',
    request:async (input,options)=>{
      const url=new URL(input);
      assert.equal(url.origin,'https://api.razorpay.com');
      if (url.pathname==='/v1/payment_links' && options.method==='POST') {
        const record=JSON.parse(options.body);
        createCalls++;
        paymentLink={id:'plink_fixture',reference_id:record.reference_id,short_url:'https://rzp.io/i/fixture',
          amount:record.amount,currency:'INR',status:'created',order_id:'order_fixture',amount_paid:0};
        throw new Error('Response lost after creation');
      }
      if (url.pathname==='/v1/payment_links') {
        return Response.json({payment_links:paymentLink?.reference_id===url.searchParams.get('reference_id')?[paymentLink]:[]});
      }
      if (url.pathname==='/v1/payment_links/plink_fixture') return Response.json(paid?{...paymentLink,status:'paid',
        amount_paid:6500,payments:[{payment_id:'pay_fixture',status:'captured',amount:6500}]}:paymentLink);
      if (url.pathname==='/v1/payments/pay_fixture') return Response.json({id:'pay_fixture',order_id:'order_fixture',
        status:'captured',amount:correctAmount?6500:6501,amount_refunded:0,currency:'INR',method:'upi'});
      throw new Error('Unexpected endpoint');
    }
  });
  const {request,restart}=await fixture(t,gateway);
  const input={id:randomUUID(),terminal:randomUUID(),orderId:randomUUID(),amount:6500};
  assert.equal((await request('/api/payment/start',input)).status,502);
  await restart();
  const pending=(await request('/api/payment/start',input)).body;
  assert.equal(pending.status,'pending');
  assert.equal(createCalls,1);
  paid=true;
  assert.equal((await request('/api/payment/check',input)).status,502);
  correctAmount=true;
  const result=(await request('/api/payment/check',input)).body;
  assert.equal(result.status,'captured');
  assert.equal(result.method,'UPI');
  assert.deepEqual((await request('/api/payment/start',input)).body,result);
  assert.equal((await request('/api/payment/start',{...input,id:randomUUID()})).status,409);
  const snapshot={terminal:input.terminal,revision:1,receipts:[{id:'E00001',orderId:input.orderId,total:6500,method:'UPI',
    gateway:{id:input.id,paymentId:result.paymentId}}],refunds:[],collections:[],stock:[],creditDue:0};
  assert.equal((await request('/api/sync',snapshot)).status,200);
  const duplicate={...snapshot.receipts[0],id:'E00002',orderId:randomUUID()};
  assert.equal((await request('/api/sync',{...snapshot,revision:2,receipts:[...snapshot.receipts,duplicate]})).status,409);
});

test('staff kitchen and action permissions are enforced, and payroll posts wages and payouts once',async t=>{
  const {request}=await fixture(t);
  const owner='fixture-owner-key';
  const password='fixture-strong-password';
  const login=async code=>(await request('/api/staff/login',{login:code,password},'')).body.token;
  const dish={id:'dish',name:'Dosa',price:6000,active:true,stock:12};
  const state=initialState([dish]);
  saveKitchenSettings(state,{mode:'advanced'});
  addLocation(state,'Bakery');
  const bakery=state.kitchen.locations.at(-1).id;
  const order=openOrder(state,'Dine-in','T01',mainKitchen);
  addLine(order,dish);
  const ticket=makeTicket(state,order);
  const other=openOrder(state,'Dine-in','T02',bakery);
  addLine(other,dish);
  const foreign=makeTicket(state,other);
  const terminal=randomUUID();
  let revision=0;
  const sync=()=>request('/api/sync',{terminal,revision:++revision,workspaces:kitchenWorkspaces(state),
    journal:accountingJournal(state),receipts:[],refunds:[],collections:[],stock:[],creditDue:0});
  assert.equal((await sync()).status,200);
  const chef=(await request('/api/back-office/staff',{login:'chef.a',name:'Chef A',password,role:'kitchen',kitchen:mainKitchen,rate:12000},owner)).body;
  await request('/api/back-office/staff',{login:'stock.b',name:'Stock B',password,role:'stock',kitchen:bakery,rate:9000},owner);
  const chefToken=await login('chef.a');
  const stockToken=await login('stock.b');
  const scope=(await request('/api/staff/workspace',undefined,chefToken)).body;
  assert.deepEqual(scope.tickets.map(row=>row.id),[ticket.id]);
  assert.equal(scope.rate,undefined);
  assert.deepEqual(scope.stock,[]);
  assert.equal((await request('/api/staff/workspace?kitchen='+bakery,undefined,chefToken)).status,403);
  assert.equal((await request('/api/back-office/state',undefined,chefToken)).status,401);
  assert.equal((await request('/api/staff/actions',{kitchen:mainKitchen,kind:'ticket',target:foreign.id,expected:'New'},chefToken)).status,403);
  assert.equal((await request('/api/staff/actions',{kitchen:mainKitchen,kind:'count',target:dish.id,quantity:5,reason:'Count'},chefToken)).status,403);
  assert.equal((await request('/api/staff/actions',{kitchen:bakery,kind:'ticket',target:foreign.id,expected:'New'},stockToken)).status,403);
  const work=results=>request('/api/register/work',{terminal,results});
  const queued=await request('/api/staff/actions',{kitchen:mainKitchen,kind:'ticket',target:ticket.id,expected:'New'},chefToken);
  assert.equal(queued.status,200);
  const [command]=(await work([])).body.commands;
  assert.equal(applyRegisterWork(state,command),'Posted to register.');
  assert.equal(ticket.status,'Preparing');
  assert.throws(()=>applyRegisterWork(state,command),/changed/);
  await work([{id:command.id,status:'Applied'}]);
  const stockRequest=await request('/api/staff/actions',{kitchen:bakery,kind:'count',target:dish.id,quantity:5,reason:'Verified opening count'},stockToken);
  assert.equal(stockRequest.status,200);
  const [stockWork]=(await work([])).body.commands;
  assert.equal(applyRegisterWork(state,stockWork),'Physical count posted.');
  assert.equal(stockPosition(dish,bakery).qty,5);
  assert.equal(stockPosition(dish,mainKitchen).qty,12);
  await work([{id:stockWork.id,status:'Applied'}]);
  await request('/api/staff/logout',{},stockToken);
  assert.equal((await request('/api/staff/workspace',undefined,stockToken)).status,401);
  const date=new Date().toLocaleDateString('sv-SE');
  assert.equal((await request('/api/staff/time',{kitchen:mainKitchen,date,minutes:90},chefToken)).status,200);
  assert.equal((await request('/api/staff/time',{kitchen:bakery,date,minutes:90},chefToken)).status,403);
  const draft=(await request('/api/back-office/payroll',{action:'create',kitchen:mainKitchen,from:date,to:date},owner)).body;
  assert.equal(draft.status,'Draft');
  assert.equal((await request('/api/back-office/payroll',{id:draft.id,action:'finalize'},owner)).status,409);
  const processed=(await request('/api/back-office/payroll',{id:draft.id,action:'process'},owner)).body;
  assert.equal(processed.gross,18000);
  assert.equal((await request('/api/staff/time',{kitchen:mainKitchen,date,minutes:100},chefToken)).status,409);
  await request('/api/back-office/payroll',{id:draft.id,action:'finalize'},owner);
  assert.equal((await request('/api/back-office/payroll',{id:draft.id,action:'finalize'},owner)).status,409);
  await request('/api/back-office/payroll',{id:draft.id,action:'pay',reference:'Bank-1'},owner);
  assert.equal((await request('/api/back-office/payroll',{id:draft.id,action:'pay',reference:'Bank-1'},owner)).status,409);
  const commands=(await work([])).body.commands;
  assert.deepEqual(commands.map(command=>command.kind),['payroll','payroll-paid']);
  for (const command of [...commands,...commands]) applyRegisterWork(state,command);
  await work(commands.map(command=>({id:command.id,status:'Applied'})));
  settle(state,order,'Cash',6000);
  assert.equal(kitchenProfit(state,{from:date,to:date,location:mainKitchen}).expenses,18000);
  assert.equal(kitchenProfit(state,{from:date,to:date,location:bakery}).expenses,0);
  assert.equal(state.kitchen.expenses.length,1);
  const journal=accountingJournal(state);
  assert.equal(journal.flatMap(row=>row.lines).filter(row=>row.account==='Wages expense').length,1);
  assert.equal(journal.flatMap(row=>row.lines).filter(row=>row.account==='Bank')[0].credit,18000);
  assert.equal(journal.flatMap(row=>row.lines).reduce((value,row)=>value+row.debit-row.credit,0),0);
  assert.equal((await sync()).status,200);
  const finance=(await request('/api/back-office/state',undefined,owner)).body;
  assert.equal(finance.journal.length,journal.length);
  assert.equal(finance.staff.some(row=>row.password||row.salt),false);
  await request('/api/back-office/staff',{...chef,kitchen:bakery,active:true},owner);
  assert.equal((await request('/api/staff/workspace',undefined,chefToken)).status,401);
  const reassigned=(await request('/api/staff/workspace',undefined,await login('chef.a'))).body;
  assert.deepEqual(reassigned.tickets.map(row=>row.id),[foreign.id]);
});
