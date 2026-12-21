import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialState,saveIngredient,saveSupplier,saveRecipe,savePurchase,openOrder,addLine,amount} from './app/pos.mjs';
import {receiveStock,stockPosition,resolveStockCount,addLocation} from './app/kitchen.mjs';
import {projectStock,stockQuantity,updateStock,stockProfit,stockDay} from './app/stock-model.mjs';
import {saveProduct} from './app/products-model.mjs';
import {normalizeState,createBackup,readBackup} from './app/backup.mjs';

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

test('every new purchase gets a new short order number and retries retain it',()=>{
 const {state,flour,milk,supplier}=fixture(),data={supplierName:supplier.name,lines:[{id:flour.id,qty:1,cost:60},{id:milk.id,qty:1,cost:50}]};
 action(state,'simplePurchase',data,'number-one');action(state,'simplePurchase',data,'number-one');
 assert.equal(view(state).receiving[0].orderNumber,'PO-0001');assert.equal(state.kitchen.manualPurchases.length,2);
 const po=savePurchase(state,supplier.id,[{id:flour.id,qty:1000,cost:6}]);assert.equal(po.id,'PO-0002');
 action(state,'simplePurchase',data,'number-three');
 assert.equal(view(state).receiving.find(r=>r.id==='PUR-number-three').orderNumber,'PO-0003');
 assert.equal(view(state).receiving.find(r=>r.id==='PUR-number-one').orderNumber,'PO-0001');
});

test('existing purchase references keep working after short numbering and backup restore',()=>{
 const {state,flour,supplier}=fixture();
 action(state,'simplePurchase',{supplierName:supplier.name,lines:[{id:flour.id,qty:1,cost:60}]},'legacy-number');
 for(const record of state.kitchen.manualPurchases)delete record.orderNumber;
 const before=structuredClone(state.kitchen.manualPurchases);normalizeState(state);
 assert.equal(state.kitchen.manualPurchases[0].orderNumber,'PO-0001');assert.equal(state.kitchen.manualPurchases[0].reference,before[0].reference);
 const restored=readBackup(createBackup(state)).state;restored.kitchen.manualPurchases.reverse();normalizeState(restored);
 assert.equal(view(restored).receiving[0].orderNumber,'PO-0001');
 action(restored,'simplePurchase',{supplierName:supplier.name,lines:[{id:flour.id,qty:1,cost:60}]},'restored-number');
 assert.equal(view(restored).receiving.find(r=>r.id==='PUR-restored-number').orderNumber,'PO-0002');
});

test('invalid purchases do not consume short order numbers',()=>{
 const {state,flour,supplier}=fixture(),before=structuredClone(state);
 assert.throws(()=>action(state,'simplePurchase',{supplierName:supplier.name,lines:[{id:flour.id,qty:0,cost:60}]},'failed-number'));assert.deepEqual(state,before);
 action(state,'simplePurchase',{supplierName:supplier.name,lines:[{id:flour.id,qty:1,cost:60}]},'valid-number');assert.equal(view(state).receiving[0].orderNumber,'PO-0001');
});

test('supplier details save, edit and stay linked to purchases without duplication',()=>{
 const {state,flour}=fixture(),details={name:'Sample supplies',phone:'+91 98765 00123',email:'supplier@example.test',address:'12 Market Road\nChennai',gstin:'27AAPFU0939F1ZV'};
 const saved=action(state,'supplier',details,'supplier-details');action(state,'supplier',details,'supplier-details');
 assert.equal(state.suppliers.length,2);let record=view(state).suppliers.find(s=>s.id===saved.id);
 for(const [key,value]of Object.entries(details))assert.equal(record[key],value);
 action(state,'simplePurchase',{supplierName:details.name,lines:[{id:flour.id,qty:1,cost:60}]},'linked-purchase');
 action(state,'supplier',{...details,id:saved.id,name:'Sample supplies updated',phone:'9876500124'},'supplier-update');
 record=view(state).suppliers.find(s=>s.id===saved.id);assert.equal(record.name,'Sample supplies updated');assert.equal(record.phone,'9876500124');assert.equal(record.address,details.address);
 assert.equal(view(state).receiving.find(p=>p.id==='PUR-linked-purchase').supplier,saved.id);assert.equal(state.suppliers.length,2);
});

test('invalid supplier details leave the supplier register unchanged',()=>{
 const {state,supplier}=fixture(),before=structuredClone(state);
 for(const fields of [{name:''},{name:'Supplier'},{name:'New',phone:'abc'},{name:'New',phone:'123'},{name:'New',email:'invalid'},{name:'New',gstin:'invalid'},{name:'New',address:'x'.repeat(301)},{id:'missing',name:'New'}]){
  assert.throws(()=>action(state,'supplier',fields));assert.deepEqual(state,before);
 }
 action(state,'supplier',{id:supplier.id,name:supplier.name,email:'existing@example.test',address:'Existing address'});
 action(state,'supplier',{id:supplier.id,name:supplier.name,phone:'9000000002'});
 const row=view(state).suppliers.find(s=>s.id===supplier.id);assert.equal(row.email,'existing@example.test');assert.equal(row.address,'Existing address');
});

test('simple purchases receive multiple items once and retain one exact purchase total',()=>{
 const {state,flour,milk}=fixture(),before=view(state),data={supplierName:'Local dairy',lines:[{id:flour.id,qty:.125,cost:60},{id:milk.id,qty:1.5,cost:50}]};
 action(state,'simplePurchase',data,'simple-purchase');action(state,'simplePurchase',data,'simple-purchase');
 const after=view(state),purchase=after.receiving.find(r=>r.id==='PUR-simple-purchase');
 assert.equal(after.items.find(i=>i.id===flour.id).lots.reduce((n,l)=>n+l.qty,0),10.125);
 assert.equal(after.items.find(i=>i.id===milk.id).lots.reduce((n,l)=>n+l.qty,0),11.5);
 assert.equal(purchase.lines.length,2);assert.equal(purchase.lines.reduce((n,l)=>n+Math.round(l.qty*l.cost*100),0),8250);
 assert.equal(state.suppliers.find(s=>s.name==='Local dairy').id,purchase.supplier);assert.equal(state.purchases.length,0);
 assert.equal(after.receiving.length,before.receiving.length+1);assert.equal(state.kitchen.manualPurchases.length,2);
});

test('simple purchases accept no supplier and reuse matching supplier names',()=>{
 const {state,flour,supplier}=fixture(),lines=[{id:flour.id,qty:1,cost:55}];
 action(state,'simplePurchase',{supplierName:'',lines},'unnamed');
 assert.equal(view(state).receiving.find(r=>r.id==='PUR-unnamed').supplier,'');assert.equal(state.suppliers.length,1);
 action(state,'simplePurchase',{supplierName:' supplier ',lines},'existing');
 assert.equal(view(state).receiving.find(r=>r.id==='PUR-existing').supplier,supplier.id);assert.equal(state.suppliers.length,1);
});

test('purchases and stock counts preserve kilogram product units and purchase costs',()=>{
 const {state}=fixture(),product=saveProduct(state,{name:'Bulk flour',cat:'Breads',price:'75',purchasePrice:'60',mrp:'80',pack:'1',unit:'kg',mode:'stock',stock:'0',location:'main',tax:'',hsn:'',diet:'Vegetarian',station:'Main kitchen',active:true});
 action(state,'simplePurchase',{supplierName:'',lines:[{id:product.id,qty:1.5,cost:60}]},'bulk-purchase');
 const snapshot=view(state),row=snapshot.items.find(i=>i.id===product.id),purchase=snapshot.receiving.find(r=>r.id==='PUR-bulk-purchase');
 assert.equal(stockPosition(state.menu.find(i=>i.id===product.id)).qty,1500);
 assert.equal(row.unit,'kg');assert.equal(row.cost,60);assert.equal(row.lots[0].qty,1.5);
 assert.equal(purchase.lines[0].qty,1.5);assert.equal(purchase.lines[0].cost,60);
 action(state,'count',{item:row.id,lot:row.lots[0].id,expectedToken:row.lots[0].token,actual:1.25,reason:'Physical count'});
 assert.equal(stockPosition(state.menu.find(i=>i.id===product.id)).qty,1250);
});

test('invalid simple purchases cannot partially receive stock or create suppliers',()=>{
 const {state,flour}=fixture(),before=structuredClone(state);
 for(const lines of [[],[{id:flour.id,qty:1,cost:60},{id:'missing',qty:1,cost:50}],[{id:flour.id,qty:1,cost:60},{id:flour.id,qty:2,cost:50}],[{id:flour.id,qty:0,cost:50}],[{id:flour.id,qty:1,cost:-1}]]){
   assert.throws(()=>action(state,'simplePurchase',{supplierName:'Do not save',lines}));assert.deepEqual(state,before);
 }
});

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
