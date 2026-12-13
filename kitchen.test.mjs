import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,openOrder,saveIngredient,saveRecipe,addLine,makeTicket,advanceTicket,confirmPreparation,settle,
  cancelSentItem,refundBill,saveSupplier,savePurchase,changePurchase,receivePurchase} from './app/pos.mjs';
import {mainKitchen,stockPosition,usableStock,quickPurchase,estimateRecipe,kitchenProfit,recordExpense,saveKitchenSettings,
  addLocation,transferInventory,finishTransfer,prepareBatch,recipeDemand,requestStockCount,resolveStockCount,
  receiveStock,issueStock,ingredientVariance} from './app/kitchen.mjs';

const day=()=>new Date().toLocaleDateString('sv-SE');
const period=()=>({from:day(),to:day()});

test('preparation and checkout share quantity, cost snapshots, refunds, and actual period profit',()=>{
  const burger={id:'burger',name:'Burger',active:true,price:10000};
  const state=initialState([burger]);
  saveIngredient(state,'Tomato','g');
  const ingredient=state.ingredients[0];
  quickPurchase(state,ingredient.id,mainKitchen,1000,3000,'Receipt 1','one');
  quickPurchase(state,ingredient.id,mainKitchen,1000,3000,'Receipt 1','one');
  quickPurchase(state,ingredient.id,mainKitchen,1000,5000,'Receipt 2','two');
  saveRecipe(state,burger.id,[{id:ingredient.id,qty:100}],{yield:2});
  assert.equal(estimateRecipe(state,burger),200);
  assert.equal(ingredient.stock,2000);
  const order=openOrder(state,'Dine-in','T01');
  addLine(order,burger);
  addLine(order,burger);
  const ticket=makeTicket(state,order);
  advanceTicket(state,ticket.id);
  advanceTicket(state,ticket.id);
  assert.equal(ingredient.stock,1900);
  assert.equal(confirmPreparation(state,order,ticket.id),false);
  const receipt=settle(state,order,'Card');
  assert.equal(ingredient.stock,1900);
  assert.equal(receipt.lines[0].inventoryUses[0].parts[0].value,400);
  refundBill(state,receipt.id,'Cooked return',false,true,new Map([[burger.id,1]]),'return',true);
  assert.equal(ingredient.stock,1900);
  recordExpense(state,{id:'gas',category:'Gas',location:mainKitchen,value:1500,...period()});
  assert.deepEqual(kitchenProfit(state,period()),{net:10000,foodCost:200,waste:200,expenses:1500,profit:8100,units:2});
  quickPurchase(state,ingredient.id,mainKitchen,100,1000,'Receipt 3','three');
  assert.equal(estimateRecipe(state,burger),215);
  assert.equal(receipt.lines[0].inventoryUses[0].parts[0].value,400);
});

test('a prepared cancellation reclassifies its share as waste while a sale never issues it again',()=>{
  const dish={id:'D',name:'Dish',active:true,price:1000};
  const state=initialState([dish]);
  saveIngredient(state,'Dough','g');
  const dough=state.ingredients[0];
  quickPurchase(state,dough.id,mainKitchen,100,1000,'Dough','purchase');
  saveRecipe(state,dish.id,[{id:dough.id,qty:100}],{yield:3});
  assert.deepEqual([0,1,2].map(start=>recipeDemand(dish,1,start)[0].qty),[34,33,33]);
  const order=openOrder(state,'Quick bill');
  for(let index=0;index<3;index++) addLine(order,dish);
  confirmPreparation(state,order,'prep');
  cancelSentItem(state,order,dish.id,1,'Guest cancelled');
  assert.equal(dough.stock,0);
  const sale=settle(state,order,'Cash',2000);
  assert.equal(sale.lines[0].qty,2);
  assert.equal(dough.stock,0);
  const result=kitchenProfit(state,period());
  assert.equal(result.foodCost+result.waste,1000);
  assert.ok(result.waste>0);
});

test('quality receiving and FEFO transfers retain batches and stock value through production',()=>{
  const state=initialState([]);
  saveKitchenSettings(state,{mode:'advanced',posting:'prepare',batches:true,production:true});
  addLocation(state,'Bakery kitchen');
  const kitchen=state.kitchen.locations.at(-1).id;
  saveIngredient(state,'Flour','g');
  saveIngredient(state,'Dough','g');
  const [flour,dough]=state.ingredients;
  saveRecipe(state,dough.id,[{id:flour.id,qty:100}],{yield:80});
  saveSupplier(state,{name:'Supplier',contact:''});
  const order=savePurchase(state,state.suppliers[0].id,[{id:flour.id,qty:150,cost:10}]);
  changePurchase(state,order.id,'approve');
  receivePurchase(state,order.id,'one',new Map([[flour.id,50]]),new Map([[flour.id,{batch:'expired',expiry:'2000-01-01',rejected:25}]]));
  receivePurchase(state,order.id,'two',new Map([[flour.id,100]]),new Map([[flour.id,{batch:'fresh',expiry:'2099-12-31'}]]));
  assert.equal(stockPosition(flour).qty,150);
  assert.equal(usableStock(state,flour),100);
  assert.throws(()=>transferInventory(state,{id:'wrong',productId:flour.id,from:mainKitchen,to:kitchen,qty:101}),/only 100/);
  transferInventory(state,{id:'move',productId:flour.id,from:mainKitchen,to:kitchen,qty:100});
  assert.equal(stockPosition(flour).qty,50);
  assert.equal(stockPosition(flour,kitchen).qty,0);
  finishTransfer(state,'move');
  assert.equal(stockPosition(flour,kitchen).lots[0].batch,'fresh');
  assert.equal(stockPosition(flour,kitchen).value,1000);
  prepareBatch(state,{id:'batch',outputId:dough.id,location:kitchen,planned:80,output:75,
    inputs:[{id:flour.id,qty:100}],reason:'5 g yield loss'});
  assert.equal(stockPosition(flour,kitchen).qty,0);
  assert.equal(stockPosition(dough,kitchen).qty,75);
  assert.equal(stockPosition(dough,kitchen).value,1000);
  assert.equal(kitchenProfit(state,{...period(),location:kitchen}).waste,0);
});

test('large physical counts wait for approval and cannot overwrite movements posted after the count',()=>{
  const state=initialState([]);
  saveIngredient(state,'Flour','g');
  const flour=state.ingredients[0];
  quickPurchase(state,flour.id,mainKitchen,100,1000,'Opening','opening');
  saveKitchenSettings(state,{mode:'advanced',countThreshold:5});
  const count=(id,actual)=>requestStockCount(state,{id,productId:flour.id,location:mainKitchen,actual,reason:'Physical count'});
  assert.equal(count('first',85),true);
  assert.equal(flour.stock,100);
  quickPurchase(state,flour.id,mainKitchen,10,100,'Receipt','new stock');
  assert.throws(()=>resolveStockCount(state,'first','approve'),/Stock moved/);
  resolveStockCount(state,'first','reject');
  assert.equal(count('next',100),true);
  resolveStockCount(state,'next','approve');
  assert.equal(flour.stock,100);
  assert.equal(stockPosition(flour).value,1000);
  assert.throws(()=>resolveStockCount(state,'next','approve'),/already resolved/);
  assert.equal(kitchenProfit(state,period()).waste,100);
});

test('sale of produced dishes only issues finished stock and preserves the rolled-up value',()=>{
  const bun={id:'bun',name:'Bun',price:2000,active:true};
  const state=initialState([bun]);
  saveKitchenSettings(state,{mode:'advanced',production:true,posting:'prepare'});
  saveIngredient(state,'Dough','g');
  const dough=state.ingredients[0];
  quickPurchase(state,dough.id,mainKitchen,200,600,'Dough','receipt');
  saveRecipe(state,bun.id,[{id:dough.id,qty:100}],{yield:2,productionOutput:true});
  const order=openOrder(state,'Quick bill');
  assert.throws(()=>addLine(order,bun),/has only 0/);
  prepareBatch(state,{id:'buns',outputId:bun.id,location:mainKitchen,planned:2,output:2,
    inputs:[{id:dough.id,qty:100}],reason:'Baked'});
  addLine(order,bun);
  assert.equal(confirmPreparation(state,order,'prep'),false);
  const sale=settle(state,order,'Cash',2000);
  assert.equal(sale.lines[0].inventoryUses[0].parts[0].id,bun.id);
  assert.equal(sale.lines[0].inventoryUses[0].parts[0].value,150);
  assert.equal(dough.stock,100);
  assert.equal(bun.stock,1);
});

test('FEFO selects the earlier usable lot while costs use the weighted average and variance keeps waste separate',()=>{
  const state=initialState([]);
  saveKitchenSettings(state,{mode:'advanced',batches:true,countThreshold:0});
  saveIngredient(state,'Milk','ml');
  const milk=state.ingredients[0];
  receiveStock(state,milk,mainKitchen,100,800,'Purchase receipt','later',[{qty:100,batch:'later',expiry:'2099-07-01'}]);
  receiveStock(state,milk,mainKitchen,100,1200,'Purchase receipt','earlier',[{qty:100,batch:'earlier',expiry:'2099-01-01'}]);
  const used=issueStock(state,milk,mainKitchen,50,'Preparation','test',false,{consumption:true});
  assert.equal(used.lots[0].batch,'earlier');
  assert.equal(used.value,500);
  issueStock(state,milk,mainKitchen,10,'Waste','Spill',false,{loss:'waste'});
  requestStockCount(state,{id:'count',productId:milk.id,location:mainKitchen,actual:135,reason:'Count'});
  const [variance]=ingredientVariance(state,{...period(),location:mainKitchen});
  assert.equal(variance.expected,50);
  assert.equal(variance.actual,65);
  assert.equal(variance.waste,10);
  assert.equal(variance.unresolved,5);
  assert.equal(variance.estimatedValue,50);
});
