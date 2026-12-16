import {amount,availableUnits,checkOrderStock,createOrder,saveCustomer,assignCustomer,cancelSentItem} from './pos.mjs';
import {usableStock,stockItems,stockedDish,mainKitchen,kitchenProfit} from './kitchen.mjs';
import {recipeAllergens,dayOf} from './bakery.mjs';
import {starterPhoto} from './photos.mjs';

export function onlineCatalog(state,{branchId,location=mainKitchen,terminal,revision}){
  if(!state.kitchen.locations.some(row=>row.id===location))throw new Error('Choose a kitchen for online orders.');
  const reserved=state.orders.filter(order=>order.external||order.gateway).filter(order=>(order.location ?? mainKitchen)===location);
  const resources=stockItems(state).filter(item=>Number.isSafeInteger(item.stock)).map(item=>({id:item.id,qty:usableStock(state,item,location)}));
  // The server reserves published availability; accepted local orders stay reserved until settlement.
  const items=state.menu.filter(row=>row.active).map(item=>({id:item.id,name:item.name,category:item.category,price:item.price,
    taxBasisPoints:item.taxBasisPoints ?? state.taxBasisPoints,hsn:item.hsn,stock:availableUnits(state,item,location) ?? null,
    recipe:!stockedDish(item)?{recipe:item.recipe,recipeYield:item.recipeYield ?? 1}:undefined,tracked:stockedDish(item)&&Number.isSafeInteger(item.stock),
    allergens:recipeAllergens(state,item),image:starterPhoto(item)}));
  const today=dayOf(new Date()),profit=kitchenProfit(state,{from:today,to:today,location});
  const trend=Array.from({length:7},(_,index)=>{const date=new Date();date.setDate(date.getDate()-6+index);const day=dayOf(date);return {day,...kitchenProfit(state,{from:day,to:day,location})};});
  const itemTotals=new Map(),yesterday=trend.at(-2).day;
  for(const receipt of state.receipts.filter(row=>dayOf(new Date(row.createdAt))>=trend[0].day&&(row.location ?? mainKitchen)===location))for(const line of receipt.lines.filter(row=>!row.service)){
    const id=line.productId ?? line.id,row=itemTotals.get(id)??{id,name:line.name,qty:0,total:0,previousQty:0,weekQty:0};
    if(dayOf(new Date(receipt.createdAt))===today){row.qty+=line.qty;row.total+=line.price*line.qty;}
    if(dayOf(new Date(receipt.createdAt))===yesterday)row.previousQty+=line.qty;
    row.weekQty+=line.qty;itemTotals.set(id,row);
  }
  return {branchId,terminal,revision,location,items,resources,taxBasisPoints:state.taxBasisPoints,untaxed:Boolean(state.taxOff),gst:Boolean(state.gst?.gstin),
    gstin:state.gst?.gstin,fssai:state.gst?.fssai,tables:(state.dining?.tables ?? []).filter(row=>row.status!=='disabled').map(row=>({id:row.id,name:row.name,seats:row.seats,busy:state.orders.some(order=>order.table===row.id)||Boolean(row.reservation)})),
    performance:{date:today,...profit,items:[...itemTotals.values()].sort((a,b)=>b.total-a.total),trend},
    acknowledgements:onlineResults(state),bookingAcknowledgements:state.online?.bookingResults ?? [],reservations:reserved.filter(row=>row.external).map(row=>({id:row.external.id,lines:row.lines.map(line=>({id:line.id,qty:line.qty-(line.prepared ?? []).reduce((sum,row)=>sum+row.qty,0)})).filter(row=>row.qty>0)}))};
}

export function importOnlineOrder(state,remote){
  const receipt=state.receipts.find(row=>row.external?.id===remote.id),existing=state.orders.find(row=>row.external?.id===remote.id);
  if(receipt)return {receipt};if(existing)return {order:existing};
  if(!['Pending','Accepted'].includes(remote.status)||!remote.id||!remote.orderId||!remote.quote?.lines?.length)throw new Error('Choose an available customer order.');
  const order=createOrder(remote.mode);order.id=remote.orderId;order.location=remote.location;order.number=state.orders.reduce((sum,row)=>Math.max(sum,row.number ?? 0),0)+1;
  order.lines=remote.quote.lines.map(line=>({...structuredClone(line),sent:0}));
  Object.assign(order,{discount:remote.quote.discount ?? 0,taxBasisPoints:remote.quote.taxBasisPoints,untaxed:remote.quote.untaxed,gst:remote.quote.gst,
    note:[remote.notes,remote.address&&'Delivery: '+remote.address,'Online order '+remote.reference].filter(Boolean).join(' · '),external:{id:remote.id,reference:remote.reference,source:remote.source,quotedTotal:remote.quote.total,prepaid:Boolean(remote.prepaid),requestedAt:remote.requestedAt}});
  if(amount(order,state.taxBasisPoints).total!==remote.quote.total)throw new Error('The quoted total changed. Refresh the order before accepting.');
  if(order.lines.some(line=>line.id!=='__delivery__'&&!state.menu.some(item=>item.id===line.id&&item.active)))throw new Error('An ordered item is no longer available.');
  const other=state.orders.filter(row=>row.external||row.gateway).flatMap(row=>row.lines.map(line=>({...line,location:row.location})));
  checkOrderStock(state,{location:order.location,lines:[...order.lines,...other]});
  state.orders.push(order);
  let customer=state.customers.find(row=>row.phone.replace(/\D/g,'')===remote.phone.replace(/\D/g,''));
  if(!customer)customer=saveCustomer(state,{name:remote.customerName,phone:remote.phone,limit:0});
  assignCustomer(state,order,customer.id);
  return {order};
}

export function assertOnlineBills(before,after){
  const economic=order=>({lines:order.lines.map(({id,price,qty,taxBasisPoints})=>({id,price,qty,taxBasisPoints})),discount:order.discount,untaxed:order.untaxed,gst:order.gst,taxBasisPoints:order.taxBasisPoints,external:order.external,mode:order.mode});
  for(const order of before.orders.filter(row=>row.external)){
    const current=after.orders.find(row=>row.id===order.id);
    if(current){if(JSON.stringify(economic(order))!==JSON.stringify(economic(current)))throw new Error('Customer order prices and quantities are fixed. Cancel it from Customer orders if the customer needs a change.');}
    else if(!after.receipts.some(row=>row.orderId===order.id)&&!after.online?.results?.some(row=>row.id===order.external.id&&row.status==='Cancelled'))throw new Error('Cancel this online order from Customer orders so the site and kitchen stay in sync.');
  }
}

export function cancelOnlineOrder(state,id,reason){
  const order=state.orders.find(row=>row.external?.id===id);
  if(!order||order.gateway||!String(reason).trim())throw new Error('Choose an open online bill and enter a cancellation reason.');
  if(order.external.prepaid)throw new Error('Resolve the prepaid cancellation with the marketplace before recording it.');
  for(const line of [...order.lines])if(line.sent&&!line.service)cancelSentItem(state,order,line.id,line.sent,reason);
  state.orders=state.orders.filter(row=>row.id!==order.id);
  (state.online.results ??= []).push({id,status:'Cancelled',reason:String(reason).trim()});
}

export function onlineResults(state){
  const records=[...(state.online?.results ?? [])];
  for(const order of state.orders.filter(row=>row.external)){
    const tickets=state.tickets.filter(row=>row.orderId===order.id&&!row.kind);
    records.push({id:order.external.id,status:tickets.some(row=>row.status==='Ready')?'Ready':tickets.some(row=>row.status==='Preparing')?'Preparing':'Accepted'});
  }
  for(const receipt of state.receipts.filter(row=>row.external))records.push({id:receipt.external.id,status:'Completed',receiptId:receipt.id,total:receipt.total,
    refunded:state.refunds.filter(row=>row.receiptId===receipt.id).reduce((sum,row)=>sum+row.total,0)});
  return [...new Map(records.map(row=>[row.id,row])).values()];
}
