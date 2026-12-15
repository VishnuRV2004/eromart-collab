import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,openOrder,addLine,settle,makeTicket,cancelSentItem,refundBill,cancelKitchenTicket} from './app/pos.mjs';
import {normalizeState,createBackup,readBackup,restoredState} from './app/backup.mjs';
import {saveCakeOrder,cancelCake} from './app/cakes.mjs';
import {saleReceipt} from './app/receipt.mjs';
import {hashPin,hashSecret,matches,newRecoveryCode,canOpenPage,saveStaff,assertCanTry,recordTry,sensitiveChanges,recordStaff,staffSales} from './app/staff.mjs';

const secret={salt:'s',hash:'h'};
function shop() {
  const state=normalizeState(initialState([{id:'A',name:'Bun',category:'Breads',price:1000,active:true}]));
  saveStaff(state,{name:'Mary',role:'Manager',secret});
  saveStaff(state,{name:'Ravi',role:'Cashier',secret});
  return state;
}
const actions=(state,change)=>{ const next=structuredClone(state); change(next); return sensitiveChanges(state,next).map(row=>row.action); };
function bill(state,table) {
  const order=openOrder(state,table?'Dine-in':'Quick bill',table);
  addLine(order,state.menu[0]);
  return order;
}

test('PINs and recovery codes are stored hashed and checked',async()=>{
  const saved=await hashPin('4821');
  assert.ok(!JSON.stringify(saved).includes('4821'));
  assert.notEqual(saved.hash,(await hashPin('4821')).hash);
  assert.equal(await matches(saved,'4821'),true);
  assert.equal(await matches(saved,'4822'),false);
  assert.equal(await matches(undefined,''),false);
  for (const pin of ['123','123456789','12a4','']) await assert.rejects(hashPin(pin),/4 to 8 digits/);
  const code=newRecoveryCode();
  assert.match(code,/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(await matches(await hashSecret(code),code.toLowerCase().replaceAll('-',' ')),true);
});

test('five wrong PINs block the name for a minute and a correct one clears the count',()=>{
  let member={};
  for (let i=0;i<4;i++) member=recordTry(member,false,1000);
  assertCanTry(member,1000);
  assert.equal(recordTry(member,true,1000).failed,0);
  member=recordTry(member,false,1000);
  assert.throws(()=>assertCanTry(member,2000),/59 seconds/);
  assertCanTry(member,61000);
});

test('the staff list keeps a manager and unique names',()=>{
  const state=shop();
  const [mary,ravi]=state.staff;
  assert.throws(()=>saveStaff(structuredClone(state),{name:'ravi ',role:'Cashier',secret}),/already used/);
  assert.throws(()=>saveStaff(structuredClone(state),{name:'New',role:'Cashier'}),/PIN/);
  assert.throws(()=>saveStaff(structuredClone(state),{name:'Mary',role:'Cashier'},mary.id),/active manager/);
  assert.throws(()=>saveStaff(structuredClone(state),{name:'Mary',role:'Manager',active:false},mary.id),/active manager/);
  assert.equal(canOpenPage(state,ravi,'Settings'),false);
  assert.equal(canOpenPage(state,ravi,'Register'),true);
  assert.equal(canOpenPage(state,mary,'Settings'),true);
  assert.equal(canOpenPage({staff:[]},undefined,'Settings'),true);
});

test('only discounts, refunds, cancellations, prices and settings need a manager',()=>{
  const state=shop();
  const order=bill(state);
  const same=row=>row.id===order.id;
  assert.deepEqual(actions(state,next=>addLine(next.orders.find(same),next.menu[0])),[]);
  assert.deepEqual(actions(state,next=>makeTicket(next,next.orders.find(same))),[]);
  assert.deepEqual(actions(state,next=>settle(next,next.orders.find(same),'UPI')),[]);
  assert.deepEqual(actions(state,next=>{next.orders.find(same).discount=100;}),['Discount']);
  assert.deepEqual(actions(state,next=>{next.menu[0].price=1;}),['Menu price or tax changed']);
  assert.deepEqual(actions(state,next=>{next.menu[0].stock=5;}),[]);
  assert.deepEqual(actions(state,next=>{next.taxOff=true;}),['Settings changed']);
  order.discount=100;
  assert.deepEqual(actions(state,next=>{next.orders.find(same).discount=50;}),[]);
  assert.deepEqual(actions(state,next=>{const target=bill(next); target.discount=100; next.orders=next.orders.filter(row=>!same(row));}),[]);
  makeTicket(state,order);
  assert.deepEqual(actions(state,next=>cancelSentItem(next,next.orders.find(same),'A',1,'Mistake')),['Item cancelled']);
  assert.deepEqual(actions(state,next=>cancelKitchenTicket(next,next.tickets[0].id,'Mistake')),['Kitchen ticket cancelled']);
  const receipt=settle(state,order,'UPI');
  assert.deepEqual(actions(state,next=>refundBill(next,receipt.id,'Wrong',false,true)),['Refund']);
  const cake=saveCakeOrder(state,{customerName:'Anu',phone:'9000012345',pickupAt:'2027-01-01T10:00',name:'Cake',weight:1000,price:5000},{},new Date('2026-12-15T10:00:00'));
  assert.deepEqual(actions(state,next=>cancelCake(next,cake.id,'Changed mind',0)),['Cake order cancelled']);
});

test('work is recorded against the cashier and the approving manager',()=>{
  const state=shop();
  const [mary,ravi]=state.staff;
  const order=bill(state);
  let next=structuredClone(state);
  next.orders[0].discount=200;
  recordStaff(state,next,ravi,mary,sensitiveChanges(state,next));
  assert.deepEqual([next.approvals[0].action,next.approvals[0].value,next.approvals[0].staff,next.approvals[0].approvedBy],['Discount',200,'Ravi','Mary']);
  const before=next;
  next=structuredClone(before);
  const receipt=settle(next,next.orders.find(row=>row.id===order.id),'UPI');
  recordStaff(before,next,ravi,undefined,sensitiveChanges(before,next));
  assert.equal(receipt.staff,'Ravi');
  assert.ok(saleReceipt(receipt).includes('Cashier'));
  assert.equal(next.approvals.length,1);
  assert.deepEqual(staffSales(next.receipts,[]),[{name:'Ravi',bills:1,sales:800,discounts:200,refunds:0}]);
});

test('backups leave out PINs, and restoring keeps this register\'s login',()=>{
  const state=shop();
  state.recovery=secret;
  const text=createBackup(state);
  assert.ok(!text.includes('"secret"') && !text.includes('"recovery"') && !text.includes('"hash"'));
  const other=JSON.parse(text);
  other.state.staff=[{id:'x',name:'Intruder',role:'Manager',active:true,secret}];
  other.state.recovery={salt:'x',hash:'y'};
  const restored=restoredState(state,readBackup(JSON.stringify(other)).state);
  assert.deepEqual(restored.staff,state.staff);
  assert.deepEqual(restored.recovery,secret);
});
