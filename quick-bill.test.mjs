import test from 'node:test';
import assert from 'node:assert/strict';
import {availablePlan,subscriptionPlans} from './app/plans.mjs';
import {createQuickRegister} from './app/quick-bill-model.mjs';
import {receiptLogoMarkup,saleReceipt} from './app/receipt.mjs';
import {receiptWhatsapp,whatsappPhone} from './app/sharing.mjs';
import {addBillingItem,newBillingOrder,payBillingOrder,setBillingPrice} from './app/billing-model.mjs';
import {billingSessionSummary} from './app/closing.mjs';
import {paymentBalances,refundBill,updateShift} from './app/pos.mjs';
import {editReceipt} from './app/receipts-model.mjs';

const product={id:'p1',name:'Filter coffee',category:'Drinks',price:3500,active:true,stock:5};
const logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';

test('the sample shop opens with completed sales',()=>{
  const state=createQuickRegister([product],'Sample shop',{demo:true});
  assert.equal(state.receipts.length,18);
  assert.equal(state.orders.length,0);
  assert.equal(product.stock,5);
});

test('only Quick bill enables the register workspaces and dedicated receipt printing',()=>{
  assert.deepEqual(subscriptionPlans.map(plan=>plan.name),['Quick bill','Plus','Mart']);
  assert.deepEqual(availablePlan('quick-bill').modules,['Overview','Register','Receipts','Reports','Customers','Stock','Menu','ReceiptPrinting','Settings']);
  assert.throws(()=>availablePlan('plus'),/not available/);
  assert.throws(()=>availablePlan('mart'),/not available/);
});

test('the original receipt renderer prints the saved logo and WhatsApp uses the saved receipt',()=>{
  const state=createQuickRegister([product],'Test shop');
  state.receiptSettings.logo=logo;
  const order=newBillingOrder(state);
  addBillingItem(state,order.id,product.id);
  const receipt=payBillingOrder(state,order.id,{method:'Cash',received:'50',expectedTotal:3500});
  assert.equal(receipt.change,1500);
  assert.equal(state.menu[0].stock,4);
  assert.ok(saleReceipt(receipt,state.receiptSettings).includes(logo));
  assert.equal(receiptLogoMarkup('data:image/svg+xml;base64,AAA'),'');
  const link=new URL(receiptWhatsapp(receipt,state.receiptSettings,whatsappPhone('9876500199')));
  assert.equal(link.pathname,'/919876500199');
  assert.match(link.searchParams.get('text'),/Receipt E00001/);
  assert.match(link.searchParams.get('text'),/Total paid: ₹35\.00/);
});

test('a billing session reconciles only its transactions and keeps digital payments out of the drawer',()=>{
  const state=createQuickRegister([product],'Test shop');
  const sell=payment=>{
    const order=newBillingOrder(state);
    addBillingItem(state,order.id,product.id);
    return payBillingOrder(state,order.id,payment);
  };
  const earlier=sell({method:'Cash',received:'35'});
  updateShift(state,'open',20000);
  const [session]=state.shifts;
  assert.throws(()=>updateShift(state,'open',0),/current shift/);
  sell({method:'Cash',received:'50'});
  sell({method:'Split',split:{Cash:'10',UPI:'15',Card:'10'}});
  refundBill(state,earlier.id,'Sample return',false,true);
  updateShift(state,'in',500,'Extra change');
  assert.deepEqual(billingSessionSummary(state,session),{
    shiftId:session.id,opening:20000,cashCollected:4500,cashReturned:3500,upi:1500,card:1000,
    totalPayments:3500,cashMovements:500,expected:21500,openBills:0,
  });
  updateShift(state,'close',21500);
  assert.equal(session.counted,session.expected);
  assert.ok(session.closedAt);
  updateShift(state,'open',0);
  assert.equal(billingSessionSummary(state,state.shifts[0]).expected,0);
  assert.equal(billingSessionSummary(state,state.shifts[0]).totalPayments,0);
});

test('bill prices stay local to the sale and historical corrections keep the original record',()=>{
  const state=createQuickRegister([product],'Test shop');
  updateShift(state,'open',10000);
  const order=newBillingOrder(state);
  addBillingItem(state,order.id,product.id);
  setBillingPrice(state,order.id,product.id,'30.25');
  addBillingItem(state,order.id,product.id);
  assert.equal(state.menu[0].price,3500);
  assert.equal(order.lines[0].price,3025);
  const receipt=payBillingOrder(state,order.id,{method:'Cash',received:'60.50',expectedTotal:6050});
  const correction={quickBill:true,mode:'Quick bill',customerName:'Sample customer',reason:'Revised payment',
    paymentMethod:'Split',paymentSplit:{Cash:'20.50',UPI:'40'},paymentConfirmed:true,refundConfirmed:true,
    additions:[{id:product.id,qty:1}],additionMode:'Quick bill',additionPayment:'open'};
  assert.throws(()=>editReceipt(state,receipt.id,{...correction,paymentSplit:{Cash:'20',UPI:'40'}}),/remaining/);
  const edit=editReceipt(state,receipt.id,correction);
  const saved=state.receipts.find(row=>row.id===receipt.id);
  assert.equal(saved.total,6050);
  assert.equal(saved.customerName,'Sample customer');
  assert.equal(saved.method,'Cash');
  assert.deepEqual(paymentBalances(state,saved),[{method:'Cash',amount:2050},{method:'UPI',amount:4000}]);
  assert.equal(billingSessionSummary(state,state.shifts[0]).expected,12050);
  assert.equal(edit.ticketId,undefined);
  assert.equal(state.orders.find(row=>row.id===edit.orderId).lines[0].sent,0);
});
