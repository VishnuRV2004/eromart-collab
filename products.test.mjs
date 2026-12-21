import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,openOrder,addLine,settle,makeTicket,availableUnits,checkOrderStock,refundBill} from './app/pos.mjs';
import {receiveStock,stockPosition} from './app/kitchen.mjs';
import {saveCategory as createCategory} from './app/categories.mjs';
import {addCombo} from './app/combos.mjs';
import {saleReceipt,kitchenReceipt} from './app/receipt.mjs';
import {ensureDining,seatDiningTable,addDiningItems,requestDiningBill,settleDiningBill} from './app/tables-model.mjs';
import {saveProduct,productsSnapshot,setProductAvailability,renameProductCategory,saveProductRecipe,saveProductCombo,productRows,productsCsv,productMode} from './app/products-model.mjs';

function fixture(){const state=initialState([]);createCategory(state,'Breads');return state;}
const fields=(overrides={})=>({name:'Bread',print:'Bread print',cat:'Breads',price:'65.50',pack:'1',unit:'pcs',barcode:'9900001',mode:'stock',stock:'8',location:'main',tax:'5',hsn:'190590',diet:'Vegetarian',station:'Bakery counter',active:true,...overrides});

test('purchase price and MRP persist as exact paise and remain available in the product editor',()=>{
 const state=fixture(),product=saveProduct(state,fields({purchasePrice:'40.25',mrp:'75.50'}));
 assert.equal(product.purchasePrice,4025);assert.equal(product.mrp,7550);assert.equal(product.inventoryDefaultCost,4025);
 assert.equal(stockPosition(product).value,32200);
 let snapshot=productsSnapshot(state).products[0];assert.equal(snapshot.purchasePrice,40.25);assert.equal(snapshot.mrp,75.5);
 const stock=structuredClone(stockPosition(product));
 saveProduct(state,fields({purchasePrice:'42.50',mrp:'80.00'}),product.id);
 assert.equal(product.purchasePrice,4250);assert.equal(product.mrp,8000);assert.deepEqual(stockPosition(product),stock);
 saveProduct(state,fields(),product.id);assert.equal(product.purchasePrice,4250);assert.equal(product.mrp,8000);
 for(const override of [{purchasePrice:'-1'},{purchasePrice:'NaN'},{purchasePrice:'1.001'},{mrp:'-2'},{mrp:'1.001'}]){
  const before=structuredClone(state);assert.throws(()=>saveProduct(state,fields(override),product.id));assert.deepEqual(state,before);
 }
 saveProduct(state,fields({purchasePrice:'',mrp:''}),product.id);snapshot=productsSnapshot(state).products[0];assert.equal(snapshot.purchasePrice,'');assert.equal(snapshot.mrp,'');
});

test('product fields map into billing money, tax, barcode, print names and one opening inventory entry',()=>{
 const state=fixture(),product=saveProduct(state,fields());
 assert.equal(product.price,6550);assert.equal(product.taxBasisPoints,500);assert.equal(product.stock,8);assert.equal(state.stockMovements.length,1);
 assert.equal(product.printName,'Bread print');assert.equal(product.barcode,'9900001');assert.equal(productMode(product),'stock');
 const order=openOrder(state,'Quick bill');addLine(order,product);const ticket=makeTicket(state,order);assert.match(kitchenReceipt(ticket),/Bread print/);
 const receipt=settle(state,order,'UPI');assert.equal(receipt.subtotal,6550);assert.equal(receipt.tax,328);assert.equal(receipt.total,6878);assert.equal(product.stock,7);assert.match(saleReceipt(receipt),/Bread print/);
});

test('editing product metadata preserves receipts, open prices, stock balances and availability flags',()=>{
 const state=fixture(),product=saveProduct(state,fields());const first=openOrder(state,'Quick bill');addLine(first,product);const receipt=settle(state,first,'UPI');
 const saved=structuredClone(receipt),order=openOrder(state,'Quick bill');addLine(order,product);const beforeStock=product.stock;
 saveProduct(state,fields({name:'New Bread',price:'75.00',stock:'999',tax:'',diet:'Vegan',barcode:'new-barcode'}),product.id);
 assert.deepEqual(receipt,saved);assert.equal(order.lines[0].price,6550);assert.equal(product.price,7500);assert.equal(product.stock,beforeStock);assert.equal(product.taxBasisPoints,undefined);assert.equal(product.diet,'vegan');
 setProductAvailability(state,product.id);assert.equal(product.active,false);assert.throws(()=>addLine(openOrder(state,'Quick bill'),product),/paused/);
});

test('invalid names, duplicate barcodes, tax, price, quantity, codes and stock fail without changing a product',()=>{
 const state=fixture(),first=saveProduct(state,fields());saveProduct(state,fields({name:'Bun',barcode:'other'}));
 for(const override of [{name:' Bun '},{barcode:'other'},{price:'NaN'},{price:' '},{price:'-1'},{price:'1.001'},{pack:'0'},{pack:'0.5'},{tax:'101'},{hsn:'abc'},{cat:'missing'},{unit:'invalid'},{diet:'invalid'},{mode:'bad'}]){
  const before=structuredClone(state);assert.throws(()=>saveProduct(state,fields(override),first.id));assert.deepEqual(state,before);
 }
 const before=structuredClone(state);assert.throws(()=>saveProduct(state,fields({name:'Zero',barcode:'zero',stock:-1})));assert.deepEqual(state,before);
});

test('a blank optional opening balance creates zero stock after changing the tracking selection',()=>{
 const state=fixture(),product=saveProduct(state,fields({stock:''}));assert.equal(product.stock,0);assert.equal(state.stockMovements.length,0);assert.equal(productsSnapshot(state).products[0].stock,0);
});

test('category renames update billing products while preserving tax and saved receipt categories',()=>{
 const state=fixture(),product=saveProduct(state,fields());const order=openOrder(state,'Quick bill');addLine(order,product);const receipt=settle(state,order,'UPI');
 renameProductCategory(state,'Breads','Fresh breads');assert.equal(product.category,'Fresh breads');assert.equal(receipt.lines[0].category,'Breads');assert.equal(product.taxBasisPoints,500);
 assert.deepEqual(productsSnapshot(state).categories,['Fresh breads']);createCategory(state,'Cakes');assert.throws(()=>renameProductCategory(state,'Fresh breads','cakes'),/already exists/);
 assert.throws(()=>renameProductCategory(state,'Fresh breads','All'),/reserved/);
});

test('kilogram sale quantities use integer grams for stock checks, settlement and linked returns',()=>{
 const state=fixture(),product=saveProduct(state,fields({name:'Granola',unit:'kg',pack:'0.25',stock:'1.5',tax:''}));
 assert.equal(product.stock,1500);assert.equal(product.stockPerSale,250);assert.equal(availableUnits(state,product),6);assert.equal(productsSnapshot(state).products[0].stock,1.5);
 const order=openOrder(state,'Quick bill');addLine(order,product);addLine(order,product);const receipt=settle(state,order,'UPI');assert.equal(product.stock,1000);
 const refund=refundBill(state,receipt.id,'Return',true,true,new Map([[product.id,1]]),'kg-return');assert.equal(refund.lines[0].inventoryParts[0].qty,250);assert.equal(product.stock,1250);
});

test('stock unit and tracking changes protect existing stock, open bills and outstanding purchases',()=>{
 const state=fixture(),product=saveProduct(state,fields());
 assert.throws(()=>saveProduct(state,fields({mode:'none'}),product.id),/Clear existing stock/);
 assert.throws(()=>saveProduct(state,fields({unit:'kg'}),product.id),/Clear existing stock/);
 const order=openOrder(state,'Quick bill');addLine(order,product);assert.throws(()=>saveProduct(state,fields({pack:2}),product.id),/Complete open bills/);assert.throws(()=>saveProduct(state,fields({station:'No kitchen ticket'}),product.id),/Complete open bills/);
 state.orders=[];product.stock=0;product.buckets.main.qty=0;state.purchases.push({status:'Ordered',lines:[{id:product.id,qty:2,received:0}]});
 assert.throws(()=>saveProduct(state,fields({mode:'recipe'}),product.id),/pending purchases/);
});

test('opening stock goes to the selected actual location rather than the main kitchen',()=>{
 const state=fixture();state.kitchen.locations.push({id:'bakery',name:'Bakery counter'});const product=saveProduct(state,fields({location:'bakery'}));
 assert.equal(stockPosition(product,'bakery').qty,8);assert.equal(stockPosition(product,'main').qty,0);assert.equal(productsSnapshot(state).products[0].location,'Bakery counter');
 assert.equal(availableUnits(state,product,'bakery'),8);assert.equal(availableUnits(state,product,'main'),0);
});

test('recipes convert ingredient kilograms and litres into canonical stock units and consume the configured yield',()=>{
 const state=fixture(),product=saveProduct(state,fields({mode:'recipe'}));
 const rice={id:'rice',name:'Rice',unit:'g',stock:0};state.ingredients.push(rice);receiveStock(state,rice,'main',10000,58000,'Opening');
 assert.throws(()=>checkOrderStock(state,{lines:[{id:product.id,qty:1,sent:0}]}),/Set a recipe/);
 saveProductRecipe(state,product.id,{yield:10,lines:[{id:'rice',qty:0.6}]});assert.equal(product.recipe[0].qty,600);assert.equal(product.recipeYield,10);
 assert.equal(productsSnapshot(state).ingredients[0][2],'kg');assert.equal(productsSnapshot(state).ingredients[0][3],58);
 const order=openOrder(state,'Quick bill');addLine(order,product);settle(state,order,'UPI');assert.equal(rice.stock,9940);
 const before=structuredClone(state);assert.throws(()=>saveProductRecipe(state,product.id,{yield:0,lines:[{id:'rice',qty:1}]}));assert.deepEqual(state,before);
 assert.throws(()=>saveProductRecipe(state,product.id,{yield:1,lines:[{id:'rice',qty:1},{id:'rice',qty:2}]}),/once/);
});

test('finished products can have costing recipes without consuming ingredients when sold',()=>{
 const state=fixture(),product=saveProduct(state,fields());const flour={id:'flour',name:'Flour',unit:'g',stock:10000};state.ingredients.push(flour);
 saveProductRecipe(state,product.id,{yield:2,lines:[{id:'flour',qty:0.5}]});assert.equal(product.productionOutput,true);assert.equal(productMode(product),'stock');
 const order=openOrder(state,'Quick bill');addLine(order,product);settle(state,order,'UPI');assert.equal(product.stock,7);assert.equal(flour.stock,10000);
});

test('meal combos save native choices and charges and share product stock scaling in billing',()=>{
 const state=fixture(),first=saveProduct(state,fields({name:'Tea bottle',unit:'L',pack:0.25,stock:2})),second=saveProduct(state,fields({name:'Bun',barcode:'bun'}));
 const combo=saveProductCombo(state,{name:'Tea and bun',price:100,active:true,choices:[{name:'Tea',qty:1,extra:5,optional:false,ids:[first.id]},{name:'Snack',qty:1,extra:0,optional:true,ids:[second.id]}]});
 const order=openOrder(state,'Quick bill');addCombo(state,order,combo.id,{'choice-0':first.id,'choice-1':second.id});const receipt=settle(state,order,'UPI');
 assert.equal(receipt.subtotal,10500);assert.equal(first.stock,1750);assert.equal(second.stock,7);assert.equal(productsSnapshot(state).combos[0].choices[0].extra,5);
 assert.throws(()=>saveProductCombo(state,{name:'Empty',price:1,choices:[{name:'Missing',qty:1,extra:0,ids:[]}]}),/each choice/);
});

test('no-kitchen products are excluded from tickets and saved print names remain historical',()=>{
 const state=fixture(),first=saveProduct(state,fields({station:'No kitchen ticket'})),second=saveProduct(state,fields({name:'Bun',barcode:'bun',print:'Bun ticket'}));
 const order=openOrder(state,'Quick bill');addLine(order,first);assert.throws(()=>makeTicket(state,order),/Add an item/);addLine(order,second);const ticket=makeTicket(state,order);
 assert.equal(ticket.lines.length,1);assert.equal(order.lines[0].sent,0);assert.equal(ticket.lines[0].printName,'Bun ticket');second.printName='Changed';assert.match(kitchenReceipt(ticket),/Bun ticket/);
});

test('products needing no kitchen preparation can be billed and settled for dine-in without a KOT',()=>{
 const state=fixture(),product=saveProduct(state,fields({station:'No kitchen ticket'}));ensureDining(state);const order=seatDiningTable(state,'T01',1,'Arun');
 addDiningItems(state,'T01',[{id:product.id,qty:1}]);assert.equal(order.lines[0].noKitchen,true);product.station='Main kitchen';
 assert.throws(()=>makeTicket(state,order),/Add an item/);requestDiningBill(state,'T01');const receipt=settleDiningBill(state,'T01','UPI');assert.equal(receipt.total,6878);assert.equal(product.stock,7);assert.equal(state.tickets.length,0);
});

test('search filters, numeric sorting and CSV exports share the same rows and escape spreadsheet formulas',()=>{
 const state=fixture();saveProduct(state,fields({name:'  =Bread ',barcode:'code-a'}));saveProduct(state,fields({name:'Bun',barcode:'code-b',price:10,diet:'Vegan'}));const snapshot=productsSnapshot(state);
 assert.equal(productRows(snapshot,{query:'code-b'}).length,1);assert.equal(productRows(snapshot,{diet:'Vegan'})[0].name,'Bun');assert.equal(productRows(snapshot,{sort:'price'})[0].name,'Bun');
 assert.equal(productRows(snapshot,{query:'missing'}).length,0);assert.match(productsCsv(snapshot,{query:'=bread'}),/"'=Bread"/);assert.ok(!productsCsv(snapshot,{query:'=bread'}).includes('"Bun"'));
});
