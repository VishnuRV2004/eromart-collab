import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {availablePlan,subscriptionPlans} from './app/plans.mjs';
import {createQuickRegister,createSampleRegister,expandSampleCatalog} from './app/quick-bill-model.mjs';
import {receiptLogoMarkup,saleReceipt,receiptPrintConfig} from './app/receipt.mjs';
import {saveReceiptSettings,settingsReceiptPreview,settingsSnapshot} from './app/settings-model.mjs';
import {renderReceiptPaper} from './app/receipts-view.mjs';
import {receiptWhatsapp,whatsappPhone} from './app/sharing.mjs';
import {addBillingItem,newBillingOrder,payBillingOrder,setBillingPrice,billingProducts} from './app/billing-model.mjs';
import {billingSessionSummary} from './app/closing.mjs';
import {collectCredit,paymentBalances,refundBill,saveCustomer,updateShift} from './app/pos.mjs';
import {editReceipt,receiptCsv} from './app/receipts-model.mjs';
import {customerCreditRows,customerDirectory} from './app/customers-model.mjs';
import {reportDay,reportExportRows} from './app/reports-model.mjs';
import {productsSnapshot} from './app/products-model.mjs';
import {translate,locales} from './app/locale.mjs';
import {projectStock} from './app/stock-model.mjs';

const product={id:'p1',name:'Filter coffee',category:'Drinks',price:3500,active:true,stock:5};
const logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';

function registerWithProduct(){
  const state=createQuickRegister('Test shop');
  state.menu.push({...product});
  return state;
}

test('new accounts have no products, categories, stock, customers, or sales',()=>{
  const state=createQuickRegister('My shop');
  const catalog=productsSnapshot(state);
  assert.deepEqual(catalog.products,[]);
  assert.deepEqual(catalog.categories,[]);
  assert.deepEqual(catalog.combos,[]);
  assert.deepEqual(projectStock(state).items,[]);
  assert.deepEqual(customerDirectory(state),[]);
  assert.deepEqual(state.receipts,[]);
  assert.equal(state.receiptSettings.name,'My shop');
});

test('optional shop contact, FSSAI and payment breakdown agree across receipt formats',()=>{
  const state=registerWithProduct();
  const order=newBillingOrder(state);
  addBillingItem(state,order.id,product.id);
  const receipt=payBillingOrder(state,order.id,{method:'Cash',received:'50'});
  const fields={business:'Shop',address:'High Street',footer:'Thank you',paper:'58 mm',showHsn:false,
    mobile:'+91 9876500199',receiptFssai:'12345678901234',showMobile:true,showFssai:true,showPayments:true};
  assert.equal(settingsSnapshot(state).showPayments,false);
  for(const enabled of [true,false]){
    saveReceiptSettings(state,{...fields,showMobile:enabled,showFssai:enabled,showPayments:enabled});
    const print=saleReceipt(receipt,receiptPrintConfig(state));
    const transaction=renderReceiptPaper(state,receipt,false);
    const preview=settingsReceiptPreview({...fields,showMobile:enabled,showFssai:enabled,showPayments:enabled}).html;
    for(const html of [print,transaction,preview]){
      assert.equal(html.includes('9876500199'),enabled);
      assert.equal(html.includes('12345678901234'),enabled);
      assert.equal(/>Cash<\//.test(html),enabled);
      assert.ok(html.includes('Total'));
    }
    assert.equal(state.receiptSettings.mobile,fields.mobile);
    assert.equal(state.receiptSettings.fssai,fields.receiptFssai);
  }
  const before=structuredClone(state);
  for(const change of [{mobile:'-------'},{receiptFssai:'123'},{showPayments:'yes'}]){
    assert.throws(()=>saveReceiptSettings(state,{...fields,...change}));
    assert.deepEqual(state,before);
  }
});

test('receipt print options retain the configured GSTIN',()=>{
  const state=registerWithProduct();state.gst={gstin:'27AAPFU0939F1ZV'};
  const order=newBillingOrder(state);addBillingItem(state,order.id,product.id);
  const receipt=payBillingOrder(state,order.id,{method:'Cash',received:'50'});
  assert.match(saleReceipt(receipt,receiptPrintConfig(state)),/GSTIN 27AAPFU0939F1ZV/);
  assert.equal(receiptPrintConfig(state).showPayments,false);
});

test('Quick bill accepts a single checkout amount without an open shift',()=>{
  const state=registerWithProduct();
  const draft=()=>{
    const order=newBillingOrder(state);
    addBillingItem(state,order.id,product.id);
    return order.id;
  };
  const cashOrder=draft();
  assert.throws(()=>payBillingOrder(state,cashOrder,{method:'Cash',paymentAmount:'20'}),/cash received/i);
  assert.equal(state.receipts.length,0);
  assert.equal(state.menu[0].stock,5);
  const cash=payBillingOrder(state,cashOrder,{method:'Cash',paymentAmount:'50.25'});
  assert.equal(cash.change,1525);
  assert.equal(cash.shiftId,undefined);
  assert.deepEqual(state.shifts,[]);

  for(const method of ['UPI','Card']){
    const orderId=draft();
    assert.throws(()=>payBillingOrder(state,orderId,{method,paymentAmount:'34.99'}),/full bill amount/i);
    assert.throws(()=>payBillingOrder(state,orderId,{method,paymentAmount:'35.01'}),/full bill amount/i);
    const receipt=payBillingOrder(state,orderId,{method,paymentAmount:'35'});
    assert.deepEqual(receipt.tenders,[{method,amount:3500}]);
  }
  const orderId=draft();
  assert.throws(()=>payBillingOrder(state,orderId,{method:'Split',paymentAmount:'35'}),/choose one payment method/i);
});

test('part cash and part credit create the exact customer balance and bill number',()=>{
  const state=registerWithProduct();
  const customer=saveCustomer(state,{name:'New shopper',phone:'9876500471',limit:null});
  const order=newBillingOrder(state);
  addBillingItem(state,order.id,product.id);
  setBillingPrice(state,order.id,order.lines[0].id,'500');
  const receipt=payBillingOrder(state,order.id,{paymentAmounts:{Cash:'200',Credit:'300'},creditCustomerId:customer.id,expectedTotal:50000});
  assert.equal(receipt.method,'Split');
  assert.deepEqual(receipt.tenders,[{method:'Cash',amount:20000},{method:'Credit',amount:30000}]);
  assert.equal(customerDirectory(state)[0].outstanding,30000);
  assert.match(saleReceipt(receipt,receiptPrintConfig(state)),/Bill number/);
  saveReceiptSettings(state,{business:'Test shop',address:'',footer:'Thanks',paper:'80 mm',showHsn:false,showBillNumber:false});
  assert.doesNotMatch(saleReceipt(receipt,receiptPrintConfig(state)),/Bill number/);
  const collection=collectCredit(state,receipt.id,'UPI',10000,'partial-credit-test');
  assert.equal(collection.total,10000);
  assert.equal(customerDirectory(state)[0].outstanding,20000);
});

test('payment rows combine Cash, UPI and Card and reject mismatched totals before saving',()=>{
  const state=registerWithProduct();
  const order=newBillingOrder(state);
  addBillingItem(state,order.id,product.id);
  setBillingPrice(state,order.id,order.lines[0].id,'100');
  const pay=paymentAmounts=>payBillingOrder(state,order.id,{paymentAmounts,expectedTotal:10000});
  assert.throws(()=>pay({Cash:'40',UPI:'59.99'}),/add up/i);
  assert.throws(()=>pay({Cash:'40',UPI:'60.01'}),/add up/i);
  assert.throws(()=>pay({Cash:'40',UPI:'oops'}),/amount/i);
  assert.throws(()=>pay({Cash:'40',Credit:'60'}),/credit/i);
  assert.equal(state.receipts.length,0);
  assert.equal(state.menu[0].stock,5);
  const receipt=pay({Cash:'40',UPI:'60',Card:''});
  assert.equal(receipt.method,'Split');
  assert.deepEqual(receipt.tenders,[{method:'Cash',amount:4000},{method:'UPI',amount:6000}]);
  assert.equal(receipt.total,10000);
  assert.equal(receipt.change,0);
  assert.equal(receipt.cashReceived,4000);
  assert.equal(state.menu[0].stock,4);
  const day=reportDay(receipt.createdAt);
  const exported=reportExportRows(state,{from:day,to:day},3);
  assert.equal(exported.slice(1).reduce((sum,row)=>sum+row[5],0),100);
});

test('Quick bill credit requires an approved registered customer and reconciles across exports',()=>{
  const state=registerWithProduct();
  const customer=saveCustomer(state,{name:'Arun Kumar',phone:'9876500199',limit:5000});
  const smaller=saveCustomer(state,{name:'Meena R',phone:'9876500200',limit:3400});
  const order=newBillingOrder(state);
  addBillingItem(state,order.id,product.id);
  const payment={method:'Credit',expectedTotal:3500,paymentAmount:'35'};

  assert.throws(()=>payBillingOrder(state,order.id,payment),/customer/i);
  assert.throws(()=>payBillingOrder(state,order.id,{...payment,creditCustomerId:smaller.id}),/credit/i);
  assert.equal(state.menu[0].stock,5);
  assert.equal(state.orders[0],order);
  assert.equal(state.receipts.length,0);

  const receipt=payBillingOrder(state,order.id,{...payment,creditCustomerId:customer.id});
  assert.equal(receipt.customerId,customer.id);
  assert.equal(receipt.customerName,customer.name);
  assert.equal(state.menu[0].stock,4);
  const collection=collectCredit(state,receipt.id,'UPI',1000);
  const account=customerDirectory(state).find(row=>row.key===customer.id);
  assert.equal(account.outstanding,2500);
  assert.deepEqual(customerCreditRows(account).slice(1).map(row=>[row[3],row[4],...row.slice(6)]),[
    [receipt.id,receipt.id,35,0,35],
    [receipt.id,collection.id,0,10,25],
  ]);

  const day=reportDay(receipt.createdAt);
  const period={from:day,to:day};
  for(const search of ['arun',receipt.id]){
    assert.deepEqual(reportExportRows(state,period,4,{search})[1],['Arun Kumar',receipt.id,day,35,10,0,25]);
  }
  assert.equal(reportExportRows(state,period,4,{search:'Meena'}).length,1);
  assert.equal(reportExportRows(state,{from:'2020-01-01',to:'2020-01-01'},4).length,1);
  assert.match(receiptCsv(state,{...period,query:receipt.id,tab:'credit'}),/"Credit","Credit due","35\.00","0\.00","25\.00"/);
});

test('Quick bill records an explicitly approved above-limit credit bill and prints it',()=>{
  const state=registerWithProduct();
  const customer=saveCustomer(state,{name:'Credit customer',phone:'9876500199',limit:1000});
  const order=newBillingOrder(state);
  order.customerName='Walk-in customer';
  addBillingItem(state,order.id,product.id);
  const payment={creditCustomerId:customer.id,expectedTotal:3500,paymentAmounts:{Cash:'',UPI:'',Card:'',Credit:'35.00'}};
  assert.throws(()=>payBillingOrder(state,order.id,payment),/available credit/);
  assert.equal(state.receipts.length,0);
  const receipt=payBillingOrder(state,order.id,{...payment,allowCreditOverLimit:true});
  assert.equal(receipt.method,'Credit');
  assert.equal(receipt.creditLimitOverride,true);
  assert.equal(receipt.customerId,customer.id);
  assert.equal(receipt.customerName,customer.name);
  assert.equal(customerDirectory(state).find(row=>row.key===customer.id).outstanding,3500);
  assert.match(saleReceipt(receipt,receiptPrintConfig(state)),/35\.00/);
});

test('the sample shop opens with completed sales',()=>{
  const state=createSampleRegister([product]);
  assert.equal(state.demoSeeded,true);
  assert.equal(productsSnapshot(state).products.length,1);
  assert.equal(state.receipts.length,18);
  assert.equal(state.orders.length,0);
  assert.equal(product.stock,5);
  assert.ok(state.customers.every(customer=>customer.limit===null));
});

test('unset credit is unlimited while a saved limit includes the outstanding balance',()=>{
  const state=registerWithProduct();
  const customer=saveCustomer(state,{name:'Shopper',phone:'9876500490',limit:null});
  const charge=(cash,credit)=>{
    const order=newBillingOrder(state);
    addBillingItem(state,order.id,product.id);
    return ()=>payBillingOrder(state,order.id,{creditCustomerId:customer.id,paymentAmounts:{Cash:cash,Credit:credit},expectedTotal:3500});
  };
  charge('','35')();
  assert.equal(customerDirectory(state)[0].outstanding,3500);
  saveCustomer(state,{name:customer.name,phone:customer.phone,limit:5000},customer.id);
  const rejected=charge('19.99','15.01');
  assert.throws(rejected,/available credit/);
  assert.equal(state.receipts.length,1);
  charge('20','15')();
  assert.equal(customerDirectory(state)[0].outstanding,5000);
});

test('legacy sample defaults become unset without changing saved customer limits',()=>{
  const state=createSampleRegister([product]);
  delete state.sampleCreditDefaultsVersion;
  state.customers[0].limit=0;
  state.customers[1].limit=25000;
  const custom=saveCustomer(state,{name:'Custom shopper',phone:'9876500491',limit:0});
  expandSampleCatalog(state,[]);
  assert.equal(state.customers[0].limit,null);
  assert.equal(state.customers[1].limit,25000);
  assert.equal(custom.limit,0);
  state.customers[0].limit=0;
  expandSampleCatalog(state,[]);
  assert.equal(state.customers[0].limit,0);
});

test('retail samples extend only the demo shop without duplicating or replacing products',()=>{
  const bakery=JSON.parse(readFileSync(new URL('./app/menu.json',import.meta.url)));
  const retail=JSON.parse(readFileSync(new URL('./app/sample-retail.json',import.meta.url)));
  assert.equal(retail.length,40);
  assert.equal(new Set(retail.map(item=>item.id)).size,retail.length);
  assert.equal(new Set(retail.map(item=>item.category)).size,14);
  const fresh=createQuickRegister('New shop');
  assert.equal(fresh.menu.length,0);
  assert.equal(fresh.kitchen.locations[0].name,'Main stock');
  const demo=createSampleRegister(bakery);
  delete demo.sampleCatalogVersion;
  demo.menu[0].price=12345;
  expandSampleCatalog(demo,[...bakery,...retail]);
  expandSampleCatalog(demo,[...bakery,...retail]);
  assert.equal(demo.menu.length,bakery.length+retail.length);
  assert.equal(demo.menu[0].price,12345);
  assert.equal(demo.kitchen.locations[0].name,'Main stock');
  assert.equal(productsSnapshot(demo).products.find(item=>item.id==='SR023').diet,'Not applicable');
  assert.equal(billingProducts(demo,{vegOnly:true}).some(item=>item.id==='SR023'),false);
  assert.equal(billingProducts(demo,{query:translate('HB pencil','ta')}).some(item=>item.id==='SR024'),true);
  for(const language of [...locales.keys()].slice(1))for(const label of [...new Set(retail.map(item=>item.category)),...retail.map(item=>item.name)]){
    assert.notEqual(translate(label,language),label,`${language}: ${label}`);
  }
});

test('only Quick bill enables the register workspaces and dedicated receipt printing',()=>{
  assert.deepEqual(subscriptionPlans.map(plan=>plan.name),['Quick bill','Plus','Mart']);
  assert.deepEqual(availablePlan('quick-bill').modules,['Overview','Register','Receipts','Reports','Customers','Stock','Purchases','Menu','ReceiptPrinting','Settings']);
  assert.throws(()=>availablePlan('plus'),/not available/);
  assert.throws(()=>availablePlan('mart'),/not available/);
});

test('the original receipt renderer prints the saved logo and WhatsApp uses the saved receipt',()=>{
  const state=registerWithProduct();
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
  const state=registerWithProduct();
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
  const state=registerWithProduct();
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
