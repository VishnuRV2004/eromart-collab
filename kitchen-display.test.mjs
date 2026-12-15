import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,openOrder,addLine,makeTicket,advanceTicket,setTicketItemDone,
  cancelKitchenTicket,recallKitchenTicket,saveIngredient,saveRecipe} from './app/pos.mjs';
import {quickPurchase,mainKitchen} from './app/kitchen.mjs';
import {kitchenWorkspaces} from './app/accounts.mjs';

function kitchenOrder() {
  const dish={id:'dish',name:'Dish',price:10000,active:true,category:'Meals'};
  const state=initialState([dish]);
  saveIngredient(state,'Rice','g');
  const rice=state.ingredients[0];
  quickPurchase(state,rice.id,mainKitchen,1000,5000,'Opening stock','opening');
  saveRecipe(state,dish.id,[{id:rice.id,qty:100}]);
  const order=openOrder(state,'Quick bill');
  addLine(order,dish);
  return {state,order,ticket:makeTicket(state,order),rice};
}

test('checklists do not issue stock; ready posts once and recalled handoffs never prepare again',()=>{
  const {state,ticket,rice}=kitchenOrder();
  assert.throws(()=>setTicketItemDone(state,ticket.id,0,true),/preparing/);
  advanceTicket(state,ticket.id);
  assert.ok(ticket.startedAt);
  setTicketItemDone(state,ticket.id,0,true);
  setTicketItemDone(state,ticket.id,0,false);
  assert.equal(rice.stock,1000);
  advanceTicket(state,ticket.id);
  assert.equal(rice.stock,900);
  assert.equal(ticket.lines[0].done,true);
  assert.ok(ticket.readyAt);
  advanceTicket(state,ticket.id);
  const readyAt=ticket.readyAt,servedAt=ticket.servedAt;
  advanceTicket(state,ticket.id);
  assert.equal(ticket.servedAt,servedAt);
  recallKitchenTicket(state,ticket.id);
  assert.equal(ticket.status,'Ready');
  assert.equal(ticket.readyAt,readyAt);
  assert.equal(ticket.servedAt,undefined);
  assert.equal(ticket.handoffs[0].servedAt,servedAt);
  assert.ok(ticket.handoffAt);
  advanceTicket(state,ticket.id);
  assert.equal(rice.stock,900);
  assert.equal(state.stockMovements.filter(row=>row.reason==='Preparation').length,1);
});

test('kitchen cancellation preserves bill and inventory and leaves the staff queue',()=>{
  const {state,order,ticket,rice}=kitchenOrder();
  advanceTicket(state,ticket.id);
  const bill=structuredClone(order),movements=structuredClone(state.stockMovements);
  assert.throws(()=>cancelKitchenTicket(state,ticket.id,'  '),/reason/);
  cancelKitchenTicket(state,ticket.id,'Guest changed their mind');
  advanceTicket(state,ticket.id);
  assert.equal(ticket.status,'Cancelled');
  assert.ok(ticket.cancelledAt);
  assert.equal(ticket.cancellationReason,'Guest changed their mind');
  assert.deepEqual(order,bill);
  assert.deepEqual(state.stockMovements,movements);
  assert.equal(rice.stock,1000);
  assert.equal(kitchenWorkspaces(state)[0].tickets.length,0);
  assert.throws(()=>recallKitchenTicket(state,ticket.id),/served/);
  assert.throws(()=>setTicketItemDone(state,ticket.id,0,true),/preparing/);
});

test('cancellation notices retain acknowledgement behavior and cannot be recalled as food',()=>{
  const {state,ticket}=kitchenOrder();
  ticket.kind='Cancellation';
  assert.throws(()=>cancelKitchenTicket(state,ticket.id,'Duplicate'),/active/);
  advanceTicket(state,ticket.id);
  assert.equal(ticket.status,'Served');
  assert.ok(ticket.servedAt);
  assert.throws(()=>recallKitchenTicket(state,ticket.id),/served/);
});
