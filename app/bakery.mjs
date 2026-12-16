import {findStock,mainKitchen,recipeDemand,prepareBatch,stockPosition,validExpiry} from './kitchen.mjs';
import {saveRecipe} from './pos.mjs';

const whole=value=>Number.isSafeInteger(value)&&value>=0;
const scaled=(value,qty,yieldUnits)=>Number((BigInt(value)*BigInt(qty)+BigInt(yieldUnits)-1n)/BigInt(yieldUnits));
export const dayOf=value=>[value.getFullYear(),String(value.getMonth()+1).padStart(2,'0'),String(value.getDate()).padStart(2,'0')].join('-');
const text=value=>String(value ?? '').trim();
function allergenSources(state,item,visited=new Set()){
  if(!item||visited.has(item.id))return [];
  visited.add(item.id);
  return [{id:item.id,name:item.name,leaf:!item.recipe?.length},...(item.recipe ?? []).flatMap(part=>allergenSources(state,findStock(state,part.id),visited))];
}

export function recipeAllergens(state,item,visited=new Set()){
  if(!item||visited.has(item.id))return {contains:[],unknown:[]};
  const seen=new Set(visited);seen.add(item.id);
  const own=text(item.allergens),contains=own.split(/[,;\n]/).map(text).filter(value=>value&&!/^(none|no known allergens)$/i.test(value));
  const unknown=!item.recipe?.length&&!own?[item.name]:[];
  for(const part of item.recipe ?? []){
    const source=findStock(state,part.id);
    if(!source){unknown.push(part.id);continue;}
    const result=recipeAllergens(state,source,seen);contains.push(...result.contains);unknown.push(...result.unknown);
  }
  return {contains:[...new Set(contains)].sort(),unknown:[...new Set(unknown)].sort()};
}

export function recipeCost(state,item,quantity=item.recipeYield ?? 1,location=mainKitchen){
  if(!whole(quantity)||!quantity)throw new Error('Enter a positive production quantity.');
  const yieldUnits=item.recipeYield ?? 1;
  const ingredients=recipeDemand(item,quantity).map(part=>{
    if(!whole(part.qty))throw new Error('The scaled recipe quantity is too large. Use a smaller batch.');
    const ingredient=findStock(state,part.id);if(!ingredient)throw new Error('A recipe ingredient is unavailable.');
    const position=stockPosition(ingredient,location);
    return {...part,name:ingredient.name,unit:ingredient.unit,cost:position.qty?Number((BigInt(position.value)*BigInt(part.qty)*2n+BigInt(position.qty))/(BigInt(position.qty)*2n)):0,unpriced:!position.qty||!position.value};
  });
  const material=ingredients.reduce((sum,row)=>sum+row.cost,0),labour=scaled(item.bakeryCost?.labour ?? 0,quantity,yieldUnits),overhead=scaled(item.bakeryCost?.overhead ?? 0,quantity,yieldUnits);
  if(!whole(material+labour+overhead))throw new Error('The scaled recipe cost is too large. Use a smaller batch.');
  return {ingredients,material,labour,overhead,total:material+labour+overhead,unit:Math.round((material+labour+overhead)/quantity),unpriced:ingredients.some(row=>row.unpriced)};
}

export function saveBakeryCost(state,id,{labour,overhead}){
  const item=findStock(state,id);
  if(!item?.recipe?.length||![labour,overhead].every(value=>whole(value)&&value<=999999900))throw new Error('Choose a recipe and enter valid labour and overhead amounts.');
  saveRecipe(state,id,item.recipe,{yield:item.recipeYield ?? 1,instructions:item.instructions,bakeryCost:{labour,overhead}});
}

export function planBake(state,{id,productId,quantity,date,location=mainKitchen,notes=''}){
  const existing=(state.bakePlans ?? []).find(row=>row.id===id);
  if(existing&&existing.status!=='Planned')throw new Error('A completed or cancelled batch cannot be edited.');
  const item=findStock(state,productId);
  if(!item?.recipe?.length||!item.productionOutput||!whole(quantity)||!quantity||quantity>100000||!date||!validExpiry(date)||
    !state.kitchen.locations.some(row=>row.id===location))throw new Error('Choose a prepared-stock recipe, kitchen, date and quantity up to 100,000.');
  if(id&&!existing)throw new Error('This batch is unavailable.');
  const plan=existing ?? {id:crypto.randomUUID(),status:'Planned',createdAt:new Date().toISOString()};
  Object.assign(plan,{productId,name:item.name,quantity,date,location,notes:text(notes).slice(0,300),recipe:structuredClone({id:item.id,recipe:item.recipe,recipeYield:item.recipeYield ?? 1,
    recipeVersion:item.recipeVersion ?? 1,instructions:item.instructions,bakeryCost:item.bakeryCost}),allergens:recipeAllergens(state,item),allergenSources:allergenSources(state,item),estimate:recipeCost(state,item,quantity,location)});
  if(!existing)(state.bakePlans ??= []).push(plan);
  return plan;
}

export function completeBake(state,id,{output,batch,expiry,reason='Batch completed'}){
  const plan=(state.bakePlans ?? []).find(row=>row.id===id);
  if(plan?.status==='Completed')return plan;
  if(!plan||plan.status!=='Planned')throw new Error('Choose an open batch.');
  if(!whole(output)||output>plan.quantity||!text(batch)||!expiry||!validExpiry(expiry)||expiry<plan.date||expiry<dayOf(new Date())||!text(reason))throw new Error('Enter usable output within the plan, batch code, a current/future expiry and a reason.');
  // Work on a clone: a failed stock/expiry check must not leave part of a batch posted.
  const next=structuredClone(state),item=findStock(next,plan.productId);
  if(!item?.productionOutput)throw new Error('The finished product is no longer configured for production.');
  const previous={recipe:item.recipe,recipeYield:item.recipeYield,recipeVersion:item.recipeVersion,instructions:item.instructions,bakeryCost:item.bakeryCost};
  Object.assign(item,structuredClone(plan.recipe));
  next.kitchen={...next.kitchen,mode:'advanced',production:true,batches:true};
  prepareBatch(next,{id:plan.id,outputId:plan.productId,location:plan.location,planned:plan.quantity,output,
    inputs:recipeDemand(plan.recipe,plan.quantity),reason:text(reason),batch:text(batch),expiry});
  Object.assign(item,previous);
  const run=next.kitchen.productionRuns.find(row=>row.id===id);
  run.recipe=structuredClone(plan.recipe);run.allergens=structuredClone(plan.allergens);
  run.labour=plan.estimate.labour;run.overhead=plan.estimate.overhead;run.totalEstimate=run.cost+run.labour+run.overhead;
  const saved=next.bakePlans.find(row=>row.id===id);
  Object.assign(saved,{status:'Completed',completedAt:run.createdAt,output,batch:text(batch),expiry,materialCost:run.cost,totalEstimate:run.totalEstimate});
  // Material cost continues to value inventory; labour/overhead are explicit estimates.
  Object.assign(state,next);
  return state.bakePlans.find(row=>row.id===id);
}

export function cancelBake(state,id){
  const row=state.bakePlans?.find(plan=>plan.id===id);if(!row||row.status!=='Planned')throw new Error('Only a planned batch can be cancelled.');
  row.status='Cancelled';row.cancelledAt=new Date().toISOString();
}

export function weekPlan(state,start=dayOf(new Date())){
  if(!start||!validExpiry(start))throw new Error('Choose a valid starting date.');
  return Array.from({length:7},(_,index)=>{const day=new Date(start+'T12:00:00');day.setDate(day.getDate()+index);const date=dayOf(day);
    return {date,batches:(state.bakePlans ?? []).filter(row=>row.date===date&&row.status!=='Cancelled'),cakes:state.cakeOrders.filter(row=>row.pickupAt.slice(0,10)===date&&!['Collected','Cancelled'].includes(row.status))};});
}

export function calendarOrders(state){
  const records=[...(state.online?.inbox?.orders ?? []),...state.orders.filter(row=>row.external).map(row=>({...row,id:row.external.id,reference:row.external.reference,requestedAt:row.external.requestedAt,
    customerName:state.customers.find(customer=>customer.id===row.customerId)?.name,status:'Accepted'})),
    ...state.receipts.filter(row=>row.external).map(row=>({...row,id:row.external.id,reference:row.external.reference,requestedAt:row.external.requestedAt,status:'Completed'}))];
  const cancelled=new Set((state.online?.results ?? []).filter(row=>['Cancelled','Rejected'].includes(row.status)).map(row=>row.id));
  return [...new Map(records.map(row=>[row.id,row])).values()].filter(row=>!cancelled.has(row.id)&&!['Cancelled','Rejected'].includes(row.status));
}

export function saveFoodLabel(state,id,fields){
  const item=findStock(state,id);if(!item)throw new Error('Choose an item.');
  const values=Object.fromEntries(['netQuantity','ingredients','nutrition','storage','mayContain','contact','declaration'].map(key=>[key,text(fields[key]).slice(0,1500)]));
  if(!whole(fields.mrp))throw new Error('Enter a valid MRP.');
  item.foodLabel={...values,mrp:fields.mrp};return item;
}

export function foodLabelData(state,plan){
  const item=findStock(state,plan.productId),fields=item?.foodLabel ?? {};
  const current=plan.allergenSources?plan.allergenSources.reduce((result,source)=>{
    const row=findStock(state,source.id),own=text(row?.allergens);
    if(!row||source.leaf&&!own)result.unknown.push(source.name);
    result.contains.push(...own.split(/[,;\n]/).map(text).filter(value=>value&&!/^(none|no known allergens)$/i.test(value)));return result;
  },{contains:[],unknown:[]}):recipeAllergens(state,plan.recipe ?? item);
  const allergens={contains:[...new Set([...(plan.allergens?.contains ?? []),...current.contains])].sort(),unknown:current.unknown};
  const missing=[!state.receiptSettings?.name&&'manufacturer name',!state.receiptSettings?.address&&'manufacturer address',!/^\d{14}$/.test(state.gst?.fssai ?? '')&&'FSSAI number',
    !fields.netQuantity&&'net quantity',!fields.ingredients&&'ingredient statement',!fields.nutrition&&'nutrition statement',!fields.contact&&'customer contact',
    !whole(fields.mrp)&&'MRP',!fields.declaration&&'veg / non-veg declaration',!plan.batch&&'batch code',!plan.expiry&&'expiry',allergens.unknown.length&&'ingredient allergen declarations'].filter(Boolean);
  return {name:plan.name,business:state.receiptSettings?.name,address:state.receiptSettings?.address,fssai:state.gst?.fssai,...fields,
    batch:plan.batch,packed:plan.completedAt?dayOf(new Date(plan.completedAt)):undefined,expiry:plan.expiry,allergens,missing};
}

export function scheduleDelivery(state,{orderId,at,address,driver='',source='cake'}){
  const order=source==='online'?(state.online?.inbox?.orders.find(row=>row.id===orderId&&!['Cancelled','Rejected'].includes(row.status))||state.receipts.find(row=>row.external?.id===orderId)):
    state.cakeOrders.find(row=>row.id===orderId&&row.status!=='Cancelled'),date=new Date(at);
  if(!order||!Number.isFinite(date.getTime())||date<=new Date()||!text(address))throw new Error('Choose a cake order, future delivery time and address.');
  const existing=(state.deliveries ?? []).find(row=>row.orderId===orderId&&(row.source||'cake')===source&&row.status==='Scheduled');
  const row=existing ?? {id:crypto.randomUUID(),orderId,source,status:'Scheduled'};
  Object.assign(row,{customerName:order.customerName,at:date.toISOString(),address:text(address).slice(0,400),driver:text(driver).slice(0,80)});
  if(!existing)(state.deliveries ??= []).push(row);return row;
}
export function finishDelivery(state,id){
  const row=state.deliveries?.find(row=>row.id===id);if(!row)throw new Error('Delivery unavailable.');
  const paid=row.source==='online'?state.receipts.some(receipt=>receipt.external?.id===row.orderId&&receipt.method!=='Credit'):state.cakeOrders.find(order=>order.id===row.orderId)?.status==='Collected';
  if(!paid)throw new Error('Collect the balance and bill the cake or online order before completing its delivery.');
  row.status='Delivered';row.completedAt=new Date().toISOString();
}
