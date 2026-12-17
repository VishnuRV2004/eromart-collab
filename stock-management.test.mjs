import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialState,saveIngredient,saveSupplier,saveRecipe,savePurchase,openOrder,addLine,amount} from './app/pos.mjs';
import {receiveStock,stockPosition,resolveStockCount,addLocation} from './app/kitchen.mjs';
import {projectStock,stockQuantity,updateStock,stockProfit,stockDay} from './app/stock-model.mjs';

function fixture(){
 const state=initialState([{id:'B01',name:'Bun',price:5000,stock:0,active:true,category:'Breads'},{id:'M01',name:'Coffee',price:6500,active:true,category:'Drinks'}]);
 Object.assign(state.kitchen,{mode:'advanced',batches:true,production:true,costing:true});
 saveIngredient(state,'Flour','g');saveIngredient(state,'Milk','ml');
 const [flour,milk]=state.ingredients;
 receiveStock(state,flour,'main',10000,60000,'Purchase receipt','OPEN',[{qty:4000,batch:'A',expiry:'2027-12-01'},{qty:6000,batch:'B',expiry:'2027-12-02'}]);
 receiveStock(state,milk,'main',10000,50000,'Purchase receipt','OPEN');
 saveSupplier(state,{name:'Supplier',contact:'9000000001'});
 return {state,flour,milk,supplier:state.suppliers[0]};
}
const view=state=>projectStock(state,{locationId:'main'});
const action=(state,kind,data,id=crypto.randomUUID())=>updateStock(state,kind,{location:'Main kitchen',...data},id);

test('inventory uses exact gram/ml conversion and rejects fractional pieces or precision loss',()=>{
 const {flour}=fixture();assert.equal(stockQuantity(flour,.125),125);
 assert.throws(()=>stockQuantity(flour,.0001),/three decimal/);
 assert.throws(()=>stockQuantity({unit:'pcs'},1.1),/whole pieces/);
 assert.throws(()=>stockQuantity(flour,-1));
});

test('partial receipts keep original order prices, record actual costs, and do not post retries twice',()=>{
 const {state,flour,supplier}=fixture();
 const purchase=action(state,'purchase',{supplier:supplier.id,due:stockDay(),lines:[{id:flour.id,qty:2,cost:55.5}]},'po');
 const data={id:purchase.id,lines:[{id:flour.id,qty:.5,cost:65.5,lot:'NEW-A',expiry:'2027-12-31'}]};
 const before=stockPosition(state.ingredients[0]).value;
 const result=action(state,'receive',data,'receipt');action(state,'receive',data,'receipt');
 assert.equal(stockPosition(state.ingredients[0]).qty,10500);assert.equal(stockPosition(state.ingredients[0]).value,before+3275);
 const order=state.purchases[0];assert.equal(order.status,'Part received');assert.equal(order.lines[0].cost,5.55);
 assert.equal(order.deliveries[0].lines[0].cost,6.55);assert.equal(order.deliveries.length,1);
 assert.equal(projectStock(state).receiving[0].lines[0].cost,65.5);assert.equal(result.id,purchase.id);
 assert.throws(()=>action(state,'receive',{...data,lines:[{...data.lines[0],qty:1}]},'receipt'),/already saved/);
});

test('invalid multi-line receipts and duplicate batch references leave no partial stock changes',()=>{
 const {state,flour,milk,supplier}=fixture();
 const purchase=action(state,'purchase',{supplier:supplier.id,due:stockDay(),lines:[{id:flour.id,qty:1,cost:60},{id:milk.id,qty:1,cost:50}]});
 const before=structuredClone(state);
 assert.throws(()=>action(state,'receive',{id:purchase.id,lines:[{id:flour.id,qty:.5,cost:60,lot:'NEW',expiry:'2027-12-31'},{id:milk.id,qty:5,cost:50,lot:'MILK',expiry:'2027-12-31'}]}),/balance/);
 assert.deepEqual(state,before);
 assert.throws(()=>action(state,'direct',{supplier:supplier.id,item:flour.id,qty:1,cost:60,lot:'A',expiry:'2027-12-31'}),/already exists/);
 assert.deepEqual(state,before);
});

test('existing draft purchases can be edited, approved and closed without removing received stock',()=>{
 const {state,flour,supplier}=fixture();
 const draft=savePurchase(state,supplier.id,[{id:flour.id,qty:1000,cost:6}]);
 action(state,'purchase',{id:draft.id,supplier:supplier.id,due:stockDay(),lines:[{id:flour.id,qty:2,cost:65}]});
 assert.equal(state.purchases.length,1);assert.equal(state.purchases[0].status,'Draft');assert.equal(state.purchases[0].lines[0].qty,2000);
 action(state,'purchaseStatus',{id:draft.id,action:'approve'});
 action(state,'receive',{id:draft.id,lines:[{id:flour.id,qty:.5,cost:65,lot:'PARTIAL',expiry:'2027-12-31'}]});
 const quantity=stockPosition(state.ingredients[0]).qty;
 action(state,'purchaseStatus',{id:draft.id,action:'cancel'});
 assert.equal(state.purchases[0].status,'Closed with balance');assert.equal(stockPosition(state.ingredients[0]).qty,quantity);
 assert.equal(state.purchases[0].deliveries.length,1);
});

test('batch counts change only the chosen lot and reject stale forms',()=>{
 const {state,flour}=fixture();const lot=view(state).items.find(i=>i.id===flour.id).lots[1];
 action(state,'count',{item:flour.id,lot:lot.id,expectedToken:lot.token,actual:5,reason:'Physical count'});
 assert.deepEqual(stockPosition(state.ingredients[0]).lots.map(l=>l.qty),[4000,5000]);
 assert.equal(stockPosition(state.ingredients[0]).value,54000);
 const before=structuredClone(state);assert.throws(()=>action(state,'count',{item:flour.id,lot:lot.id,expectedToken:lot.token,actual:4,reason:'Physical count'}),/changed/);assert.deepEqual(state,before);
});

test('batch growth stays in that batch, and large counts retain selected-lot approval',()=>{
 const {state,flour}=fixture();let lot=view(state).items.find(i=>i.id===flour.id).lots[0];
 action(state,'count',{item:flour.id,lot:lot.id,expectedToken:lot.token,actual:4.5,reason:'Physical count'});
 assert.deepEqual(stockPosition(state.ingredients[0]).lots.map(l=>l.qty),[4500,6000]);
 state.kitchen.countThreshold=200;lot=view(state).items.find(i=>i.id===flour.id).lots[0];
 const before=stockPosition(state.ingredients[0]).qty;
 assert.equal(action(state,'count',{item:flour.id,lot:lot.id,expectedToken:lot.token,actual:3,reason:'Physical count'},'review').pending,true);
 assert.equal(stockPosition(state.ingredients[0]).qty,before);resolveStockCount(state,'review','approve');
 assert.deepEqual(stockPosition(state.ingredients[0]).lots.map(l=>l.qty),[3000,6000]);
});

test('expired batch wastage is allowed, cannot overdraw stock, and retains the loss reason',()=>{
 const {state,flour}=fixture();state.ingredients[0].buckets.main.lots[0].expiry='2020-01-01';
 const lot=view(state).items.find(i=>i.id===flour.id).lots[0];
 action(state,'waste',{item:flour.id,lot:lot.id,expectedToken:lot.token,qty:1,reason:'Expired',notes:'Inspection'});
 assert.equal(stockPosition(state.ingredients[0]).lots[0].qty,3000);assert.equal(view(state).waste[0].reason,'Expired');
 const current=view(state).items.find(i=>i.id===flour.id).lots[0],before=structuredClone(state);
 assert.throws(()=>action(state,'waste',{item:flour.id,lot:current.id,expectedToken:current.token,qty:100,reason:'Expired'}),/stock/);assert.deepEqual(state,before);
});

test('production across locations consumes once and finished sales use the produced stock',()=>{
 const {state,flour}=fixture();saveRecipe(state,'B01',[{id:flour.id,qty:1000}],{yield:10,productionOutput:true});addLocation(state,'Counter');
 action(state,'production',{product:'B01',batches:2,destination:'Counter',lot:'BAKE-A',expiry:'2027-12-31'},'production');
 assert.equal(stockPosition(state.ingredients[0]).qty,8000);
 const counter=state.kitchen.locations.find(l=>l.name==='Counter').id;
 assert.equal(stockPosition(state.menu[0],counter).qty,20);assert.equal(stockPosition(state.menu[0]).qty,0);
 action(state,'sale',{location:'Counter',product:'B01',qty:2,price:50,method:'UPI'},'sale');
 assert.equal(stockPosition(state.ingredients[0]).qty,8000);assert.equal(stockPosition(state.menu[0],counter).qty,18);
 assert.equal(state.receipts.length,1);assert.equal(state.receipts[0].total,10000);
});

test('made-to-order sales reconcile with billing, reject overselling atomically, and preserve other open bills',()=>{
 const {state,milk}=fixture();saveRecipe(state,'M01',[{id:milk.id,qty:200}],{yield:1});
 const draft=openOrder(state,'Quick bill');addLine(draft,state.menu[1]);const original=structuredClone(draft);
 const data={product:'M01',qty:2,price:65,method:'Cash'};action(state,'sale',data,'sale');action(state,'sale',data,'sale');
 assert.equal(stockPosition(state.ingredients[1]).qty,9600);assert.equal(state.receipts.length,1);assert.deepEqual(state.orders[0],original);
 assert.equal(amount(state.orders[0],0).total,6500);
 const before=structuredClone(state);assert.throws(()=>action(state,'sale',{...data,qty:100}),/stock/);assert.deepEqual(state,before);
});

test('expense editing preserves periods and selected-date allocation without duplicate expenses',()=>{
 const {state}=fixture();const today=stockDay();
 action(state,'expense',{date:today,until:today,cat:'Utilities',desc:'Power',amount:120,pay:'UPI'},'expense');
 const id=state.kitchen.expenses[0].id;action(state,'expense',{id,date:today,cat:'Utilities',desc:'Power revised',amount:150,pay:'Card'});
 assert.equal(state.kitchen.expenses.length,1);assert.equal(state.kitchen.expenses[0].value,15000);assert.equal(view(state).expenses[0].amount,150);
});

test('profit count variance is counted once and inventory forms preserve existing receipt snapshots',()=>{
 const {state,flour}=fixture();const lot=view(state).items.find(i=>i.id===flour.id).lots[0];
 action(state,'count',{item:flour.id,lot:lot.id,expectedToken:lot.token,actual:3,reason:'Physical count'});
 const p=stockProfit(state,{locationId:'main',from:stockDay(),to:stockDay()});assert.equal(p.waste,0);assert.equal(p.variance,-60);assert.equal(p.profit,-60);
 const receipt={id:'EOLD',createdAt:new Date().toISOString(),total:100,subtotal:100,discount:0,tax:0,lines:[],method:'Cash'};state.receipts.push(receipt);const original=structuredClone(receipt);
 action(state,'item',{id:'B01',itemType:'Finished',name:'Bun revised',sku:'B01',cat:'Bakery',min:3,price:55});
 assert.deepEqual(state.receipts[0],original);
});
