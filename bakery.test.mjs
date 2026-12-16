import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,saveIngredient,saveRecipe,openOrder,addLine,settle,refundBill} from './app/pos.mjs';
import {normalizeState,createBackup,readBackup} from './app/backup.mjs';
import {quickPurchase,mainKitchen,stockPosition} from './app/kitchen.mjs';
import {planBake,completeBake,saveBakeryCost,recipeCost,recipeAllergens,foodLabelData,saveFoodLabel,dayOf,weekPlan,scheduleDelivery,finishDelivery,calendarOrders} from './app/bakery.mjs';
import {saveCakeOrder,collectCake} from './app/cakes.mjs';
import {accountingJournal} from './app/accounts.mjs';

function bakery(){
  const state=normalizeState(initialState([{id:'bread',name:'Milk bread loaf',active:true,price:6000,stock:0,productionOutput:true}]));
  saveIngredient(state,'Wheat flour','g',undefined,{allergens:'Wheat, Gluten'});const flour=state.ingredients[0];
  quickPurchase(state,flour.id,mainKitchen,1000,2000,'Flour','purchase');
  saveRecipe(state,'bread',[{id:flour.id,qty:100}],{yield:2,productionOutput:true,instructions:'Bake carefully'});
  return {state,item:state.menu[0],flour};
}
const day=()=>dayOf(new Date());
test('cost versions and weekly plans retain their original recipe, labour, overhead and instructions',()=>{
  const {state,item,flour}=bakery();saveBakeryCost(state,item.id,{labour:200,overhead:100});
  assert.equal(recipeCost(state,item,4).total,1000);
  const plan=planBake(state,{productId:item.id,quantity:4,date:day()});
  const version=plan.recipe.recipeVersion;
  saveRecipe(state,item.id,[{id:flour.id,qty:300}],{yield:3,instructions:'New method',bakeryCost:{labour:900,overhead:500}});
  assert.equal(item.recipeHistory.at(-1).bakeryCost.labour,200);
  completeBake(state,plan.id,{output:4,batch:'B1',expiry:'2099-01-01'});
  const latest=state.menu[0],saved=state.bakePlans[0];
  assert.equal(latest.bakeryCost.labour,900);assert.equal(latest.instructions,'New method');assert.equal(latest.recipeYield,3);
  assert.equal(saved.recipe.recipeVersion,version);assert.equal(saved.materialCost,400);assert.equal(saved.totalEstimate,1000);assert.equal(latest.stock,4);
  assert.equal(weekPlan(state,day())[0].batches[0].id,plan.id);
  const run=state.kitchen.productionRuns[0];assert.equal(run.recipe.recipeVersion,version);
  const before=structuredClone(state);completeBake(state,plan.id,{output:4,batch:'B1',expiry:'2099-01-01'});assert.deepEqual(state,before);
  assert.deepEqual(readBackup(createBackup(state)).state.bakePlans,JSON.parse(JSON.stringify(state.bakePlans)));
});

test('batch completion selects earliest unexpired lots and rejects shortage atomically',()=>{
  const {state,item,flour}=bakery();
  state.kitchen.batches=true;flour.buckets.main={qty:500,value:1000,lots:[{qty:100,batch:'EXPIRED',expiry:'2000-01-01'},{qty:200,batch:'LATE',expiry:'2099-12-01'},{qty:200,batch:'EARLY',expiry:'2099-01-01'}]};flour.stock=500;
  const plan=planBake(state,{productId:item.id,quantity:6,date:day()});
  completeBake(state,plan.id,{output:5,batch:'BAKED',expiry:'2099-02-01'});
  assert.deepEqual(state.kitchen.productionRuns[0].consumed[0].lots.map(row=>[row.batch,row.qty]),[['EARLY',200],['LATE',100]]);
  const next=planBake(state,{productId:item.id,quantity:6,date:day()}),before=structuredClone(state);
  assert.throws(()=>completeBake(state,next.id,{output:6,batch:'NO STOCK',expiry:'2099-02-01'}),/only 100/);assert.deepEqual(state,before);
});

test('finished bakery sale and partial return move finished stock without consuming flour twice',()=>{
  const {state,item}=bakery(),plan=planBake(state,{productId:item.id,quantity:4,date:day()});
  completeBake(state,plan.id,{output:4,batch:'B1',expiry:'2099-01-01'});
  const flourBefore=state.ingredients[0].stock,order=openOrder(state,'Quick bill');addLine(order,state.menu[0]);addLine(order,state.menu[0]);
  const receipt=settle(state,order,'UPI');assert.equal(state.ingredients[0].stock,flourBefore);assert.equal(state.menu[0].stock,2);
  refundBill(state,receipt.id,'Unopened bread returned',true,true,new Map([['bread',1]]));assert.equal(state.menu[0].stock,3);assert.equal(state.ingredients[0].stock,flourBefore);
  for(const entry of accountingJournal(state))assert.equal(entry.lines.reduce((sum,row)=>sum+row.debit-row.credit,0),0);
});

test('allergens travel through sub-recipes and labels keep the batch ingredients, including later corrections',()=>{
  const {state,item,flour}=bakery();saveIngredient(state,'Dough','g',undefined,{allergens:'none'});const dough=state.ingredients[1];
  saveRecipe(state,dough.id,[{id:flour.id,qty:100}],{yield:100});
  saveRecipe(state,item.id,[{id:dough.id,qty:100}],{yield:2,productionOutput:true});
  assert.deepEqual(recipeAllergens(state,item).contains,['Gluten','Wheat']);
  quickPurchase(state,dough.id,mainKitchen,500,1000,'Dough','dough');
  const plan=planBake(state,{productId:item.id,quantity:2,date:day()});completeBake(state,plan.id,{output:2,batch:'L1',expiry:'2099-01-01'});
  const saved=state.bakePlans[0];state.receiptSettings={name:'Bakery',address:'Bhavani'};state.gst={fssai:'12345678901234'};
  saveFoodLabel(state,item.id,{mrp:6000,netQuantity:'400 g',ingredients:'Wheat flour, water',nutrition:'Per 100 g: supplied statement',contact:'9000012345',declaration:'Vegetarian'});
  assert.equal(foodLabelData(state,saved).missing.length,0);
  state.ingredients[0].allergens='Wheat, Gluten, Milk';assert.ok(foodLabelData(state,saved).allergens.contains.includes('Milk'));
  state.ingredients[0].allergens='';assert.ok(foodLabelData(state,saved).missing.includes('ingredient allergen declarations'));
});

test('delivery completion requires final cake billing and scheduling does not move stock or money',()=>{
  const {state}=bakery(),pickup=new Date(Date.now()+86400000),fields={name:'Cake',customerName:'Anu',phone:'9000012345',pickupAt:dayOf(pickup)+'T20:00',weight:1000,price:50000};
  const cake=saveCakeOrder(state,fields,{advance:10000,method:'Cash'}),before=accountingJournal(state);
  const delivery=scheduleDelivery(state,{orderId:cake.id,at:pickup.toISOString(),address:'Bhavani',driver:'Arun'});
  assert.deepEqual(accountingJournal(state),before);assert.throws(()=>finishDelivery(state,delivery.id),/bill the cake/);
  collectCake(state,cake.id,'UPI');finishDelivery(state,delivery.id);assert.equal(state.deliveries[0].status,'Delivered');
});

test('online orders stay on the calendar after billing and can be assigned a delivery without charging again',()=>{
  const {state}=bakery(),id=crypto.randomUUID(),requestedAt=new Date(Date.now()+86400000).toISOString();
  state.online={inbox:{orders:[{id,reference:'WEB-1',customerName:'Anu',requestedAt,mode:'Delivery',status:'Pending'}]}};
  const delivery=scheduleDelivery(state,{source:'online',orderId:id,address:'Bhavani',at:requestedAt,driver:'Arun'});
  assert.throws(()=>finishDelivery(state,delivery.id),/bill the cake or online order/);
  state.receipts.push({id:'R1',external:{id,reference:'WEB-1',requestedAt},customerName:'Anu',mode:'Delivery',method:'UPI',lines:[],total:1000,tax:0});
  state.online.inbox.orders=[];
  assert.equal(calendarOrders(state)[0].status,'Completed');assert.equal(calendarOrders(state)[0].requestedAt,requestedAt);
  finishDelivery(state,delivery.id);assert.equal(delivery.status,'Delivered');assert.equal(state.receipts.length,1);
});
