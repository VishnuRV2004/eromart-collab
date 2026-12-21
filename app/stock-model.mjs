import {stockItems,stockPosition,mainKitchen,receiveStock,issueStock,saveKitchenSettings,addLocation,setReorderPoint,requestStockCount,resolveStockCount,prepareBatch,recipeDemand,kitchenProfit,recordExpense,transferInventory,finishTransfer,validExpiry} from './kitchen.mjs';
import {saveIngredient,saveRecipe,saveSupplier,savePurchase,changePurchase,receivePurchase,openOrder,addLine,settle,amount,isTracked,portionInventory} from './pos.mjs';
import {checkGstin} from './gst.mjs';
import {purchaseOrderNumbers,manualPurchaseKey} from './purchase-numbers.mjs';

export const stockDay=(value=new Date())=>{const d=new Date(value);return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');};
const total=(a,fn)=>a.reduce((n,x)=>n+fn(x),0);
export const stockScale=item=>item.unit?(['g','ml'].includes(item.unit)?1000:1):(['kg','L'].includes(item.saleUnit)?1000:1);
export const stockUnit=item=>item.unit?(({g:'kg',ml:'L'})[item.unit]??'pcs'):(item.saleUnit||'pcs');
const real=(state,id)=>stockItems(state).find(x=>x.id===id);
const money=value=>{const n=Number(value);if(!Number.isFinite(n)||n<0||!Number.isSafeInteger(Math.round(n*100)))throw new Error('Enter a valid amount.');return Math.round(n*100);};
export function stockQuantity(item,value){const n=Number(value),scaled=n*stockScale(item);if(!Number.isFinite(n)||n<0||!Number.isSafeInteger(Math.round(scaled))||Math.abs(scaled-Math.round(scaled))>1e-6)throw new Error('Use whole pieces or up to three decimal places for kg / L.');return Math.round(scaled);}
const text=(v,max=200)=>{const s=String(v??'').trim();if(s.length>max)throw new Error('This field is too long.');return s;};
const cost=(item,value)=>money(value)/stockScale(item);
function expiry(value){if(value&&(!validExpiry(value)||value<stockDay()))throw new Error('Choose a valid current or future expiry date.');return value||'';}
function location(state,name){const row=state.kitchen.locations.find(x=>x.id===name||x.name===name);if(!row)throw new Error('Choose a valid stock location.');return row.id;}
function lotRows(item,loc){const position=stockPosition(item,loc),scale=stockScale(item);return position.lots.map((lot,index)=>({id:(lot.batch||'LOT-'+item.id+'-'+(index+1))+'~'+index,display:lot.batch||'LOT-'+(index+1),qty:lot.qty/scale,expiry:lot.expiry||'',date:stockDay(lot.createdAt||new Date()),selector:{index,qty:lot.qty,batch:lot.batch,expiry:lot.expiry},token:JSON.stringify([index,lot.qty,lot.batch??'',lot.expiry??''])}));}
function selectedLot(item,loc,key,expected){const lot=lotRows(item,loc).find(x=>x.id===key);if(!lot||expected!==lot.token)throw new Error('This batch changed. Reopen the stock form.');return lot.selector;}
function uniqueBatch(state,item,batch){if(batch&&Object.values(item.buckets??{main:stockPosition(item)}).some(p=>p.lots.some(l=>l.batch===batch)))throw new Error('This batch reference already exists for the item.');return batch||'LOT-'+crypto.randomUUID().slice(0,8);}
function allocatedExpense(row,from,to){const start=Math.max(Date.parse(row.from),Date.parse(from)),end=Math.min(Date.parse(row.to),Date.parse(to));if(start>end)return 0;return Math.round(row.value*((end-start)/86400000+1)/((Date.parse(row.to)-Date.parse(row.from))/86400000+1));}

export function projectStock(state,{locationId=mainKitchen,from=stockDay(),to=stockDay()}={}){
  const purchaseNumbers=purchaseOrderNumbers(state);
  const locations=state.kitchen.locations,locName=id=>locations.find(l=>l.id===id)?.name??id;
  const items=stockItems(state).filter(x=>x.unit||isTracked(x)).map(x=>{
    const scale=stockScale(x),position=stockPosition(x,locationId),assigned=new Set([...(x.stockLocations??[]),...Object.keys(x.buckets??{main:{}})]);
    return {id:x.id,name:x.name,cat:x.stockCategory??x.category??'Ingredients',type:x.unit?'Ingredient':'Finished',unit:stockUnit(x),cost:position.qty?position.value*scale/position.qty/100:(x.inventoryDefaultCost??0)*scale/100,
      price:(x.price??0)/100,min:(x.reorder?.[locationId]?.minimum??(x.unit?0:5))/scale,locations:[...assigned].map(locName),lots:lotRows(x,locationId).map(l=>({...l,location:locName(locationId)}))};
  });
  const moves=state.stockMovements.filter(x=>real(state,x.productId)).map(x=>{const i=real(state,x.productId);return {id:x.id,date:stockDay(x.createdAt),item:x.productId,type:x.reason==='Stock count'?'Count adjustment':x.reason==='Waste'?'Wastage':x.reason,qty:x.quantity/stockScale(i),value:x.valueDelta/100,ref:x.reference??'',location:locName(x.location??mainKitchen)};});
  const po=state.purchases.map(p=>({...p,orderNumber:purchaseNumbers.orders.get(p.id),supplier:p.supplierId,date:stockDay(p.createdAt),due:p.expectedAt??stockDay(p.createdAt),location:locName(p.location??mainKitchen),lines:p.lines.map(l=>{const i=real(state,l.id);return {...l,qty:l.qty/stockScale(i),received:l.received/stockScale(i),cost:l.cost*stockScale(i)/100};})}));
  const manual=new Map();
  for(const d of state.kitchen.manualPurchases??[]){const i=real(state,d.productId),id=d.reference||d.id,key=manualPurchaseKey(d);const record=manual.get(key)??{id,orderNumber:purchaseNumbers.receipts.get(key),createdAt:d.createdAt,po:'',supplier:d.supplierId,date:stockDay(d.createdAt),location:locName(d.location??mainKitchen),lines:[]};record.lines.push({id:d.productId,qty:d.qty/stockScale(i),cost:d.qty?d.value/d.qty*stockScale(i)/100:0,lot:d.batch??'',expiry:d.expiry??''});manual.set(key,record);}
  const receiving=state.purchases.flatMap(p=>p.deliveries.map((d,index)=>({id:d.reference||p.id+'-'+index,createdAt:d.createdAt,po:p.id,supplier:p.supplierId,date:stockDay(d.createdAt),location:locName(p.location??mainKitchen),lines:d.lines.map(l=>{const i=real(state,l.id),line=p.lines.find(x=>x.id===l.id);return {...l,qty:l.qty/stockScale(i),cost:(l.cost??line.cost)*stockScale(i)/100,lot:l.batch};})}))).concat([...manual.values()]).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const waste=state.stockMovements.filter(x=>x.reason==='Waste'&&real(state,x.productId)).map(x=>{const i=real(state,x.productId),qty=-x.quantity/stockScale(i);return {id:x.id,date:stockDay(x.createdAt),item:x.productId,lot:x.lots?.map(l=>l.batch||'Opening batch').join(', ')||'—',qty,cost:qty?-x.valueDelta/100/qty:0,reason:x.wasteReason??x.reference??'Other',notes:x.notes??'',location:locName(x.location??mainKitchen)};});
  const counts=state.stockMovements.filter(x=>x.reason==='Stock count'&&real(state,x.productId)).map(x=>{const i=real(state,x.productId),scale=stockScale(i);return {id:x.id,date:stockDay(x.createdAt),item:x.productId,lot:x.selectedLot?.batch??'',before:x.before/scale,actual:x.stock/scale,cost:x.quantity?x.valueDelta/x.quantity*scale/100:0,reason:x.reference,location:locName(x.location??mainKitchen)};});
  const sales=[];
  for(const r of state.receipts){let position=0;for(const l of r.lines.filter(l=>!l.service)){
    const start=position;position+=l.price*l.qty;const discount=(r.discount??0),discountShare=r.subtotal?Math.round(discount*position/r.subtotal)-Math.round(discount*start/r.subtotal):0;
    const returns=state.refunds.filter(f=>f.receiptId===r.id).flatMap(f=>(f.lines??[]).filter(x=>x.id===l.id));
    const qty=l.qty-total(returns,x=>x.qty),net=l.price*l.qty-discountShare-total(returns,x=>x.subtotal-(x.discount??0));
    const used=total(l.inventoryUses??[],u=>total(u.parts??[],p=>p.value??0));
    const remaining=qty===l.qty?used:total(portionInventory(l,l.qty-qty,qty),p=>p.value??0);
    sales.push({id:r.id,item:l.productId??l.id,date:stockDay(r.createdAt),qty,net:net/100,cost:remaining/100,location:locName(r.location??mainKitchen)});
  }}
  return {settings:{expiry:state.kitchen.expiryAlertDays??3},locations:locations.map(x=>x.name),items,menu:state.menu.filter(x=>!isTracked(x)).map(x=>[x.id,x.name,x.price/100]),
    recipes:state.menu.filter(x=>x.recipe?.length).map(x=>({id:x.id,yield:x.recipeYield??1,lines:x.recipe.map(l=>({id:l.id,qty:l.qty/stockScale(real(state,l.id))}))})),
    suppliers:state.suppliers.map(x=>({...x,phone:x.contact??''})),po,receiving,moves,waste,counts,sales,
    expenses:state.kitchen.expenses.map(x=>({id:x.id,date:x.from,until:x.to,cat:x.category,desc:x.description??x.category,pay:x.payment??'Unspecified',amount:allocatedExpense(x,from,to)/100,fullAmount:x.value/100,location:locName(x.location??mainKitchen)}))};
}

export function stockProfit(state,{locationId,from,to}){
  const p=kitchenProfit(state,{location:locationId,from,to}),within=x=>(x.location??mainKitchen)===locationId&&stockDay(x.createdAt)>=from&&stockDay(x.createdAt)<=to;
  const counts=state.stockMovements.filter(x=>within(x)&&x.reason==='Stock count');
  const countLoss=-total(counts.filter(x=>x.loss),x=>x.valueDelta),variance=total(counts,x=>x.valueDelta),waste=p.waste-countLoss;
  return {net:p.net/100,cost:p.foodCost/100,waste:waste/100,expense:p.expenses/100,variance:variance/100,profit:(p.net-p.foodCost-waste-p.expenses+variance)/100};
}

function apply(state,kind,d,op){
  const loc=d.location?location(state,d.location):mainKitchen;
  if(kind==='item'){
    const current=d.id?real(state,d.id):null,name=text(d.name,80),sku=text(d.sku,40),category=text(d.cat,50);
    if(!name||!category||(!current&&!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(sku)))throw new Error('Enter a name, category and valid SKU.');
    if(stockItems(state).some(x=>x.id!==current?.id&&(x.id===sku||x.name.toLowerCase()===name.toLowerCase())))throw new Error('The SKU or item name already exists.');
    let saved=current;
    if(d.itemType==='Ingredient'){
      const unit=current?.unit??({kg:'g',L:'ml',pcs:'pcs'})[d.unit];if(!unit)throw new Error('Choose a valid stock unit.');
      saveIngredient(state,name,unit,current?.id,current??{});saved=current??state.ingredients.at(-1);if(!current)saved.id=sku;
    }else{
      if(!saved){saved={id:sku,stock:0,active:true,diet:'veg'};state.menu.push(saved);}saved.name=name;saved.price=money(d.price);if(!saved.price)throw new Error('Selling price must be greater than zero.');saved.category=category;
    }
    saved.stockCategory=category;saved.stockLocations=[...new Set([...(saved.stockLocations??[]),loc])];
    if(!current)saved.inventoryDefaultCost=cost(saved,d.cost);
    const min=stockQuantity(saved,d.min);setReorderPoint({...state,kitchen:{...state.kitchen,mode:'advanced'}},saved.id,loc,min,Math.max(min,saved.reorder?.[loc]?.target??min*2));return {id:saved.id};
  }
  if(kind==='supplier'){
    const existing=state.suppliers.find(s=>s.id===d.id),name=text(d.name,80),phone=text(d.phone??existing?.contact,100),email=text(d.email??existing?.email,120),address=text(d.address??existing?.address,300),gstin=checkGstin(d.gstin??existing?.gstin);
    if(!name)throw new Error('Enter a supplier name.');
    if(phone&&(!/^[+\d\s().-]+$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15))throw new Error('Enter a valid supplier phone number.');
    if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Enter a valid supplier email address.');
    saveSupplier(state,{name,contact:phone},d.id||undefined);
    const saved=existing??state.suppliers.at(-1);Object.assign(saved,{email,address,gstin});return {id:saved.id};
  }
  if(kind==='purchase'){
    if(!d.lines.length||new Set(d.lines.map(x=>x.id)).size!==d.lines.length)throw new Error('Choose each item once.');
    const lines=d.lines.map(l=>{const i=real(state,l.id);if(!i)throw new Error('Select a valid item.');const qty=stockQuantity(i,l.qty);if(!qty)throw new Error('Quantity must be greater than zero.');return {id:i.id,qty,cost:cost(i,l.cost)};});
    const p=savePurchase(state,d.supplier,lines,d.id||undefined,loc);if(!validExpiry(d.due)||!d.due)throw new Error('Choose an expected delivery date.');p.expectedAt=d.due;if(!d.id)changePurchase(state,p.id,'approve');return {id:p.id};
  }
  if(kind==='purchaseStatus'){if(!['approve','cancel'].includes(d.action))throw new Error('Choose a valid purchase action.');changePurchase(state,d.id,d.action);return {id:d.id};}
  if(kind==='receive'){
    const p=state.purchases.find(x=>x.id===d.id);if(!p)throw new Error('This purchase is unavailable.');
    if(!Array.isArray(d.lines)||new Set(d.lines.map(x=>x.id)).size!==d.lines.length)throw new Error('Choose each received item once.');
    const quantities=new Map(),details=new Map();
    for(const row of d.lines){const i=real(state,row.id),line=p.lines.find(x=>x.id===row.id);if(!i||!line)throw new Error('This item is not on the purchase order.');const qty=stockQuantity(i,row.qty);if(qty>line.qty-line.received)throw new Error('Received quantity exceeds the order balance.');if(!qty)continue;quantities.set(i.id,qty);details.set(i.id,{cost:cost(i,row.cost),batch:uniqueBatch(state,i,text(row.lot,80)),expiry:expiry(row.expiry)});}
    receivePurchase(state,p.id,'GRN-'+op.slice(0,12),quantities,details);return {id:p.id};
  }
  if(kind==='simplePurchase'){
    if(!Array.isArray(d.lines)||!d.lines.length||new Set(d.lines.map(l=>l.id)).size!==d.lines.length)throw new Error('Add each item once.');
    const name=text(d.supplierName,80),lines=d.lines.map(l=>{const i=real(state,l.id);if(!i||(!i.unit&&!isTracked(i)))throw new Error('Select a valid stock item.');const qty=stockQuantity(i,l.qty);if(!qty)throw new Error('Quantity must be greater than zero.');return {i,qty,value:Math.round(qty*cost(i,l.cost))};});
    let supplier=state.suppliers.find(s=>s.name.toLowerCase()===name.toLowerCase());
    if(name&&!supplier){saveSupplier(state,{name,contact:''});supplier=state.suppliers.at(-1);}
    const reference='PUR-'+op,createdAt=new Date().toISOString(),orderNumber=purchaseOrderNumbers(state,{persist:true}).next;
    for(const [index,{i,qty,value}] of lines.entries()){
      const batch=uniqueBatch(state,i,'');
      receiveStock(state,i,loc,qty,value,'Purchase receipt',reference,[{qty,batch,expiry:'',createdAt}]);
      state.kitchen.manualPurchases.unshift({id:op+'-'+index,productId:i.id,location:loc,qty,value,batch,expiry:'',reference,orderNumber,supplierId:supplier?.id??'',createdAt});
    }
    return {id:reference};
  }
  if(kind==='direct'){
    const i=real(state,d.item);if(!i||(!i.unit&&!isTracked(i)))throw new Error('Select a valid stock item.');
    if(!state.suppliers.some(s=>s.id===d.supplier))throw new Error('Choose a supplier.');
    const qty=stockQuantity(i,d.qty);if(!qty)throw new Error('Quantity must be greater than zero.');
    const value=Math.round(qty*cost(i,d.cost)),batch=uniqueBatch(state,i,text(d.lot,80)),exp=expiry(d.expiry),reference='GRN-'+op.slice(0,12);
    receiveStock(state,i,loc,qty,value,'Purchase receipt',reference,[{qty,batch,expiry:exp,createdAt:new Date().toISOString()}]);
    const orderNumber=purchaseOrderNumbers(state,{persist:true}).next;
    state.kitchen.manualPurchases.unshift({id:op,productId:i.id,location:loc,qty,value,batch,expiry:exp,reference,orderNumber,supplierId:d.supplier,createdAt:new Date().toISOString()});return {id:reference};
  }
  if(kind==='count'||kind==='waste'){
    const i=real(state,d.item);if(!i)throw new Error('Select a valid item.');
    const selected=d.lot==='__new'?undefined:selectedLot(i,loc,d.lot,d.expectedToken),book=selected?.qty??0;
    if(kind==='waste'){
      const qty=stockQuantity(i,d.qty);if(!qty||!selected)throw new Error('Choose a batch and positive quantity.');
      if(qty>selected.qty)throw new Error('Waste quantity exceeds available batch stock.');
      if(!['Expired','Damaged','Spoilage','Overproduction','Preparation waste','Other'].includes(d.reason))throw new Error('Choose a waste reason.');
      issueStock(state,i,loc,qty,'Waste',text(d.reason),true,{loss:'waste',selectedLot:selected,wasteReason:text(d.reason),notes:text(d.notes,300)});return {};
    }
    const actual=stockQuantity(i,d.actual);if(actual===book)throw new Error('No difference to record.');
    const options=selected?{selectedLot:selected}:{newLot:{batch:'CNT-'+op.slice(0,8),expiry:expiry(d.expiry)},unitCost:i.inventoryDefaultCost??0};
    const target=selected?actual:stockPosition(i,loc).qty+actual;
    const pending=requestStockCount(state,{id:op,productId:i.id,location:loc,actual:target,reason:text(d.reason),options});return {pending};
  }
  if(kind==='recipe'){
    const product=state.menu.find(x=>x.id===d.product);if(!product)throw new Error('Choose a product.');
    const lines=d.lines.map(l=>{const i=real(state,l.id);if(!i?.unit)throw new Error('Choose recipe ingredients.');const qty=stockQuantity(i,l.qty);if(!qty)throw new Error('Use positive ingredient quantities.');return {id:i.id,qty};});
    const yieldUnits=Number(d.yield);if(!Number.isSafeInteger(yieldUnits)||yieldUnits<1)throw new Error('Yield must be a whole number.');
    saveRecipe(state,product.id,lines,{yield:yieldUnits,...(isTracked(product)?{productionOutput:true}:{})});return {};
  }
  if(kind==='production'){
    const i=real(state,d.product),batches=Number(d.batches);if(!i?.recipe?.length||!isTracked(i)||!Number.isSafeInteger(batches)||batches<1)throw new Error('Choose a finished recipe and whole batches.');
    const output=batches*(i.recipeYield??1),destination=location(state,d.destination);if(!Number.isSafeInteger(output)||output>1000000)throw new Error('This batch is too large.');
    const batch=uniqueBatch(state,i,text(d.lot,80)),exp=expiry(d.expiry);i.productionOutput=true;
    const oldSettings=state.kitchen;saveKitchenSettings(state,{...oldSettings,mode:'advanced',production:true,batches:true});
    prepareBatch(state,{id:op,outputId:i.id,location:loc,planned:output,output,inputs:recipeDemand(i,output),reason:'Recorded production',batch,expiry:exp});
    if(destination!==loc){transferInventory(state,{id:op+'-transfer',productId:i.id,from:loc,to:destination,qty:output});finishTransfer(state,op+'-transfer');}return {id:op};
  }
  if(kind==='sale'){
    const i=state.menu.find(x=>x.id===d.product&&x.active),qty=Number(d.qty);if(!i||!Number.isSafeInteger(qty)||qty<1||qty>10000)throw new Error('Choose a product and whole quantity.');
    if(!['Cash','UPI','Card'].includes(d.method))throw new Error('Choose a payment method.');
    const order=openOrder(state,'Quick bill',undefined,loc);addLine(order,{...i,price:money(d.price)});order.lines[0].qty=qty;
    const receipt=settle(state,order,d.method,amount(order,state.taxBasisPoints).total);return {id:receipt.id};
  }
  if(kind==='expense'){
    const value=money(d.amount);if(!value||!text(d.desc,160)||!['Cash','UPI','Card','Bank transfer'].includes(d.pay)||d.date>stockDay())throw new Error('Enter an expense date, description, positive amount and payment.');
    const current=d.id?state.kitchen.expenses.find(x=>x.id===d.id):undefined;if(d.id&&!current)throw new Error('This expense is unavailable.');
    const row={id:current?.id??op,category:text(d.cat,60),value,location:loc,from:d.date,to:d.until||current?.to||d.date,description:text(d.desc,160),payment:d.pay};
    const temporary={...state,kitchen:{...state.kitchen,expenses:[]}};recordExpense(temporary,row);
    if(current)Object.assign(current,row);else state.kitchen.expenses.unshift(temporary.kitchen.expenses[0]);return {};
  }
  if(kind==='settings'){const n=Number(d.expiry);if(!Number.isSafeInteger(n)||n<0||n>365)throw new Error('Enter an expiry window from 0 to 365 days.');state.kitchen.expiryAlertDays=n;return {};}
  if(kind==='location'){addLocation(state,text(d.name,60));return {};}
  if(kind==='transfer'){const i=real(state,d.item);if(!i)throw new Error('Choose a stock item.');const qty=stockQuantity(i,d.qty);transferInventory(state,{id:op,productId:i.id,from:loc,to:location(state,d.destination),qty});return {};}
  if(kind==='finishTransfer'){finishTransfer(state,d.id,!!d.cancel);return {};}
  if(kind==='approval'){resolveStockCount(state,d.id,d.decision);return {};}
  throw new Error('This inventory action is unavailable.');
}

export function updateStock(state,kind,data,operationId){
  if(typeof operationId!=='string'||!operationId)throw new Error('Reopen this form before saving.');
  const signature=JSON.stringify({kind,data}),prior=state.inventoryOperations?.[operationId];
  if(prior){if(prior.signature!==signature)throw new Error('This operation was already saved with different values.');return prior.result;}
  const next=structuredClone(state),result=apply(next,kind,data,operationId);
  (next.inventoryOperations??={})[operationId]={signature,result};Object.assign(state,next);return result;
}
