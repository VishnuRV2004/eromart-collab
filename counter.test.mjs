import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,openOrder,addLine,settle,saveCustomer,collectCredit,refundBill,updateShift,saveIngredient,saveRecipe,confirmPreparation,makeTicket} from './app/pos.mjs';
import {saveCakeOrder,collectCake,cancelCake,cakeDue} from './app/cakes.mjs';
import {closingPreview,dailySummary,closeRegister,pickupPlanner,localDay} from './app/closing.mjs';
import {saveCombo,addCombo,removeCombo,quoteCombo} from './app/combos.mjs';
import {mainKitchen,quickPurchase} from './app/kitchen.mjs';
import {sensitiveChanges,canOpenPage,hashPin,matches} from './app/staff.mjs';
import {cakeConfirmation,whatsappLink,whatsappPhone} from './app/sharing.mjs';
import {createBackup,readBackup,normalizeState} from './app/backup.mjs';
import {accountingJournal} from './app/accounts.mjs';
import {saveGst,setTaxOn} from './app/gst.mjs';

const now=new Date('2026-12-15T20:00:00');
const today='2026-12-15T12:00:00';
const yesterday='2026-12-14T12:00:00';
const stamp=(row,date=today)=>(row.createdAt=new Date(date).toISOString(),row);
function register(){return normalizeState(initialState([{id:'bun',name:'Bun',active:true,stock:100,price:10000,category:'Bakery'}]));}
const fields={name:'Birthday cake',customerName:'Anu',phone:'9000012345',pickupAt:'2026-12-20T17:00',weight:1000,price:100000,flavour:'Vanilla',message:'Happy birthday',eggless:true};
const book=(state,advance=0,method='Cash',changes={})=>saveCakeOrder(state,{...fields,...changes},{advance,method,operationId:crypto.randomUUID()},new Date(yesterday));
function bill(state,method='UPI',customerId){const order=openOrder(state,'Quick bill');addLine(order,state.menu[0]);return stamp(settle(state,order,method,10000,[],customerId));}
const close=(state,changes={})=>{const p=closingPreview(state,now);return closeRegister(state,{counted:p.drawer.expected,acknowledged:true,token:p.token,operationId:crypto.randomUUID(),...changes},now);};

test('closing separates old cake advances, full sales, credit collections and unpaid balances',()=>{
  const state=register(),cake=book(state,30000);stamp(state.advances[0],yesterday);
  stamp(collectCake(state,cake.id,'Cash',70000));
  const future=book(state,20000,'Card');stamp(state.advances[0]);
  const customer=saveCustomer(state,{name:'Credit customer',phone:'',limit:100000});
  const oldCredit=bill(state,'Credit',customer.id);stamp(oldCredit,yesterday);
  stamp(collectCredit(state,oldCredit.id,'UPI',4000));
  bill(state,'Credit',customer.id);
  const open=openOrder(state,'Pickup');addLine(open,state.menu[0]);
  const result=closingPreview(state,now);
  assert.equal(result.summary.sales,110000);
  assert.equal(result.summary.creditCollections,4000);
  assert.equal(result.summary.advanceReceived,20000);
  assert.equal(result.summary.collected,94000);
  assert.deepEqual(result.summary.byMethod.map(row=>row.total),[70000,4000,20000,0]);
  assert.equal(result.unpaid.total,10000+6000+10000+cakeDue(state,future));
  const before=accountingJournal(state),orders=structuredClone(state.orders);
  close(state);
  assert.deepEqual(accountingJournal(state),before);
  assert.deepEqual(state.orders,orders);
  assert.equal(state.cakeOrders.find(row=>row.id===future.id).status,'Open');
});

test('sales, credit and cake refunds use the right totals without treating retained deposits as new cash',()=>{
  const state=register(),customer=saveCustomer(state,{name:'Credit',phone:'',limit:100000});
  const cash=bill(state,'Cash'),credit=bill(state,'Credit',customer.id);
  stamp(refundBill(state,cash.id,'Return',true,true));
  stamp(refundBill(state,credit.id,'Return',true,true));
  const cake=book(state,30000);stamp(state.advances[0]);
  cancelCake(state,cake.id,'Cancelled',20000,'Cash');
  state.advances.forEach(row=>stamp(row));
  const s=dailySummary(state,localDay(now));
  assert.equal(s.sales,20000);assert.equal(s.salesRefunds,20000);assert.equal(s.netSales,0);
  assert.equal(s.advanceReceived,30000);assert.equal(s.advanceRefunded,20000);
  assert.equal(s.retainedIncome,10000);assert.equal(s.collected,10000);
  assert.equal(closingPreview(state,now).unpaid.total,0);
});

test('overnight drawer includes opening cash and movements, while today sales stay in today',()=>{
  const state=register();updateShift(state,'open',5000);state.shifts[0].openedAt=new Date(yesterday).toISOString();
  stamp(bill(state,'Cash'),yesterday);bill(state,'Cash');
  updateShift(state,'in',2000,'Float');updateShift(state,'out',1000,'Supplies');
  const p=closingPreview(state,now);
  assert.equal(p.summary.sales,10000);assert.equal(p.drawer.expected,26000);
  assert.equal(p.drawer.opening,5000);assert.equal(p.drawer.cashIn,2000);assert.equal(p.drawer.cashOut,1000);
  const record=close(state);
  assert.equal(state.shifts[0].closedAt,record.closedAt);
  assert.equal(state.shifts[0].counted,26000);
  assert.equal(closingPreview(state,now).drawer.expected,0);
  assert.equal(closingPreview(state,now).summary.sales,10000);
});

test('closing rejects stale reviews, missing carryover approval, invalid counts and pending gateway payments',()=>{
  const state=register(),open=openOrder(state,'Quick bill');addLine(open,state.menu[0]);
  assert.throws(()=>close(state,{acknowledged:false}),/Confirm/);
  assert.throws(()=>close(state,{counted:-1}),/cash counted/);
  assert.throws(()=>close(state,{counted:100}),/note/);
  const token=closingPreview(state,now).token;bill(state);
  assert.throws(()=>close(state,{token}),/Transactions changed/);
  open.gateway={id:'pending'};
  assert.throws(()=>close(state),/pending online/);
  assert.equal(state.closings.length,0);
});

test('closing is idempotent and saved totals cannot change with later transactions',()=>{
  const state=register();bill(state,'Cash');
  const p=closingPreview(state,now),options={token:p.token,counted:10000,operationId:'once'};
  const saved=closeRegister(state,options,now),snapshot=structuredClone(saved);
  assert.equal(closeRegister(state,options,now),saved);
  assert.throws(()=>closeRegister(state,{...options,counted:0},now),/already used/);
  const later=bill(state,'Cash');stamp(later,'2026-12-15T20:01:00');
  const next=closingPreview(state,new Date('2026-12-15T20:02:00'));
  assert.equal(next.drawer.expected,10000);assert.equal(next.summary.sales,20000);
  assert.deepEqual(saved,snapshot);assert.equal(state.closings.length,1);
  assert.deepEqual(readBackup(createBackup(state)).state.closings,[JSON.parse(JSON.stringify(saved))]);
});

test('pickup planner handles local day, overdue time, tomorrow and closed cakes',()=>{
  const state=register();
  const early=book(state,0,'Cash',{pickupAt:'2026-12-15T09:00'});
  const late=book(state,0,'Cash',{pickupAt:'2026-12-15T22:00'});
  const tomorrow=book(state,0,'Cash',{pickupAt:'2026-12-16T10:00'});
  const closed=book(state);closed.status='Collected';
  const p=pickupPlanner(state,now);
  assert.deepEqual(p.today.map(row=>row.id),[early.id,late.id]);
  assert.deepEqual(p.overdue.map(row=>row.id),[early.id]);
  assert.deepEqual(p.tomorrow.map(row=>row.id),[tomorrow.id]);assert.equal(p.done.length,1);
  assert.equal(localDay(new Date('2026-01-01T00:01:00')),'2026-01-01');
});

test('a new cash payment at the exact closing millisecond is not lost or counted twice',()=>{
  const state=register();stamp(bill(state,'Cash'),now);
  close(state);
  assert.equal(closingPreview(state,now).drawer.expected,0);
  stamp(bill(state,'Cash'),now);
  assert.equal(closingPreview(state,now).drawer.expected,10000);
  close(state);
  assert.equal(closingPreview(state,now).drawer.expected,0);
});

const meal=(state,options={})=>saveCombo(state,{name:'Tea meal',price:10001,groups:[{label:'Main',qty:2,options:['bun']},{label:'Drink',qty:1,options:['tea'],optional:true,charge:500}],...options});
function comboState(){const state=register();state.menu.push({id:'tea',name:'Tea',active:true,stock:10,price:2500});return state;}

test('combo choices allocate every paise and partial returns restore the chosen SKU exactly once',()=>{
  const state=comboState(),combo=meal(state),order=openOrder(state,'Quick bill');
  addLine(order,state.menu[0]);
  const group=addCombo(state,order,combo.id,{'choice-0':'bun','choice-1':'tea'});
  assert.equal(quoteCombo(state,combo.id,{'choice-0':'bun'}).total,10001);
  assert.equal(order.lines.filter(row=>row.comboGroup===group).reduce((sum,row)=>sum+row.price*row.qty,0),10501);
  const receipt=settle(state,order,'UPI');assert.equal(receipt.total,20501);
  assert.equal(state.menu[0].stock,97);assert.equal(state.menu[1].stock,9);
  const line=receipt.lines.find(row=>row.productId==='bun');
  const returned=refundBill(state,receipt.id,'Partial return',true,true,new Map([[line.id,1]]),'once');
  assert.equal(state.menu[0].stock,98);assert.equal(state.menu[1].stock,9);
  assert.equal(refundBill(state,receipt.id,'Partial return',true,true,new Map([[line.id,1]]),'once'),returned);
  assert.equal(state.menu[0].stock,98);
  const rest=refundBill(state,receipt.id,'Rest',true,true);
  assert.equal(returned.total+rest.total,receipt.total);assert.equal(state.menu[0].stock,100);assert.equal(state.menu[1].stock,10);
});

test('combo stock validation is atomic, aggregates repeated choices, and rejects paused or missing items',()=>{
  const state=comboState(),combo=meal(state),order=openOrder(state,'Quick bill');
  state.menu[0].stock=1;
  assert.throws(()=>addCombo(state,order,combo.id,{'choice-0':'bun'}),/stock/);assert.equal(order.lines.length,0);
  state.menu[0].stock=10;state.menu[0].active=false;
  assert.throws(()=>addCombo(state,order,combo.id,{'choice-0':'bun'}),/paused/);
  assert.throws(()=>quoteCombo(state,combo.id,{}),/Choose/);
  state.menu[0].active=true;
  const group=addCombo(state,order,combo.id,{'choice-0':'bun'});
  removeCombo(order,group);assert.equal(order.lines.length,0);
  addCombo(state,order,combo.id,{'choice-0':'bun'});makeTicket(state,order);
  assert.throws(()=>removeCombo(order,order.lines[0].comboGroup),/Cancel sent/);
});

test('combo components retain their own GST rates, tax-off behavior and exact refund tax',()=>{
  const state=comboState();saveGst(state,{rate:'5',gstin:'27AAPFU0939F1ZV'});
  state.menu[0].taxBasisPoints=0;state.menu[1].taxBasisPoints=1800;
  const combo=meal(state),order=openOrder(state,'Quick bill');
  addCombo(state,order,combo.id,{'choice-0':'bun','choice-1':'tea'});
  const receipt=settle(state,order,'UPI');
  assert.deepEqual(receipt.taxes.map(row=>row.rate),[0,1800]);
  const drink=receipt.lines.find(row=>row.productId==='tea');
  assert.equal(receipt.tax,2*Math.round(drink.price*1800/20000));
  const partial=refundBill(state,receipt.id,'Drink returned',true,true,new Map([[drink.id,1]]));
  assert.equal(partial.tax,receipt.tax);
  const rest=refundBill(state,receipt.id,'Rest returned',true,true);assert.equal(partial.total+rest.total,receipt.total);
  setTaxOn(state,false);const untaxed=openOrder(state,'Quick bill');addCombo(state,untaxed,combo.id,{'choice-0':'bun','choice-1':'tea'});
  assert.equal(settle(state,untaxed,'UPI').tax,0);
});

test('combo and regular recipe lines share yield rounding through staged preparation, sale and returns',()=>{
  const state=comboState();delete state.menu[0].stock;
  saveIngredient(state,'Flour','g');const flour=state.ingredients[0];
  quickPurchase(state,flour.id,mainKitchen,100,1000,'Flour','one');
  saveRecipe(state,'bun',[{id:flour.id,qty:100}],{yield:3});
  const combo=meal(state),order=openOrder(state,'Quick bill');addLine(order,state.menu[0]);
  addCombo(state,order,combo.id,{'choice-0':'bun'});
  confirmPreparation(state,order,'first',new Map([['bun',1]]));assert.equal(flour.stock,66);
  confirmPreparation(state,order,'second');assert.equal(flour.stock,0);
  confirmPreparation(state,order,'second');assert.equal(flour.stock,0);
  const receipt=settle(state,order,'UPI');assert.equal(flour.stock,0);
  assert.equal(receipt.lines.flatMap(row=>row.inventoryUses.flatMap(use=>use.parts)).reduce((sum,row)=>sum+row.qty,0),100);
  const line=receipt.lines.find(row=>row.productId==='bun');
  refundBill(state,receipt.id,'Prepared food returned',false,true,new Map([[line.id,1]]),'partial',true);
  assert.equal(flour.stock,0);
  refundBill(state,receipt.id,'Remainder',false,true,undefined,'rest',true);assert.equal(flour.stock,0);
});

test('unprepared combo recipe returns restore only the selected original ingredients',()=>{
  const state=comboState();delete state.menu[0].stock;
  saveIngredient(state,'Flour','g');const flour=state.ingredients[0];
  quickPurchase(state,flour.id,mainKitchen,100,1000,'Flour','one');
  saveRecipe(state,'bun',[{id:flour.id,qty:100}],{yield:3});
  const combo=meal(state),order=openOrder(state,'Quick bill');addLine(order,state.menu[0]);
  addCombo(state,order,combo.id,{'choice-0':'bun'});
  const receipt=settle(state,order,'UPI');assert.equal(flour.stock,0);
  const line=receipt.lines.find(row=>row.productId==='bun');
  refundBill(state,receipt.id,'Unprepared return',false,true,new Map([[line.id,1]]),'partial',true);
  assert.equal(flour.stock,33);
  refundBill(state,receipt.id,'Rest',false,true,undefined,'rest',true);assert.equal(flour.stock,100);
});

test('existing cashier roles protect new counter setup, cake prices and credit limits without blocking billing',async()=>{
  const state=register(),cashier={role:'Cashier',active:true};state.staff=[cashier];
  const next=structuredClone(state),order=openOrder(next,'Quick bill');addLine(order,next.menu[0]);settle(next,order,'UPI');
  assert.deepEqual(sensitiveChanges(state,next),[]);
  for(const change of [n=>n.menu[0].price++,n=>n.taxBasisPoints=500,n=>n.customers.push({id:'new',name:'New',limit:100}),n=>n.combos.push({id:'new'}),n=>n.dining.tables[0].seats++]){
    const altered=structuredClone(state);change(altered);assert.ok(sensitiveChanges(state,altered).length);
  }
  const cake=book(state),altered=structuredClone(state);altered.cakeOrders.find(row=>row.id===cake.id).price++;
  assert.equal(sensitiveChanges(state,altered)[0].action,'Cake price or weight changed');
  assert.equal(canOpenPage(state,cashier,'Closing'),true);assert.equal(canOpenPage(state,cashier,'Settings'),false);
  const pin=await hashPin('123456');assert.equal(await matches(pin,'123456'),true);
});

test('WhatsApp sharing preserves regional text in a draft and validates the recipient',()=>{
  const state=register(),order=book(state,20000);const message=cakeConfirmation(state,order)+'\nவாழ்த்துகள் & cake';
  const url=new URL(whatsappLink(order.phone,message));
  assert.equal(url.hostname,'wa.me');assert.equal(url.pathname,'/919000012345');assert.equal(url.searchParams.get('text'),message);
  assert.match(message,/Advance paid: ₹200/);assert.match(message,/Balance at pickup: ₹800/);
  assert.equal(whatsappPhone('+44 7700 900123'),'447700900123');assert.equal(whatsappPhone('0091 90000 12345'),'919000012345');
  assert.throws(()=>whatsappLink('123456',message),/country code/);assert.throws(()=>whatsappLink(order.phone,''),/message/);
  assert.throws(()=>whatsappLink('javascript:123',message),/phone/);
});
