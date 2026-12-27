export const mainKitchen='main';
export const defaultKitchen=()=>({mode:'basic',posting:'prepare',locations:[{id:mainKitchen,name:'Main kitchen'}],
  batches:false,production:false,costing:false,expenses:[],transfers:[],productionRuns:[],manualPurchases:[],countApprovals:[]});
export const kitchenSettings=state=>state.kitchen ?? defaultKitchen();
export const findStock=(state,id)=>state.menu.find(item=>item.id===id) ?? (state.ingredients ?? []).find(item=>item.id===id);
export const stockItems=state=>[...state.menu,...(state.ingredients ?? [])];
export const quantityOK=value=>Number.isSafeInteger(value)&&value>=0;
const clock=()=>new Date().toISOString();
const today=()=>new Date().toLocaleDateString('sv-SE');
export const kitchenName=(state,id)=>kitchenSettings(state).locations.find(location=>location.id===id)?.name ?? 'Main kitchen';
export const stockedDish=item=>Boolean(item.unit) || !item.recipe?.length || item.productionOutput;
function assertLocation(state,id) {
  if (!kitchenSettings(state).locations.some(location=>location.id===id)) throw new Error('Choose a stock location.');
}
function requireAdvanced(state,feature) {
  const controls=kitchenSettings(state);
  if (controls.mode!=='advanced' || (feature&&!controls[feature])) throw new Error('Enable this feature in Kitchen Inventory settings.');
}
function proportional(value,qty,total) {
  if (!total) return 0;
  return Number((BigInt(value)*BigInt(qty)*2n+BigInt(total))/(2n*BigInt(total)));
}
function sum(parts,key) { return parts.reduce((total,part)=>total+part[key],0); }
export function stockPosition(item,location=mainKitchen) {
  if (item.buckets) return item.buckets[location] ?? {qty:0,value:0,lots:[]};
  const qty=location===mainKitchen?(item.stock ?? 0):0;
  return {qty,value:0,lots:qty?[{qty,batch:'',expiry:''}]:[]};
}
const expired=lot=>lot.expiry && lot.expiry<today();
export function usableStock(state,item,location=mainKitchen) {
  const position=stockPosition(item,location);
  return kitchenSettings(state).batches ? sum(position.lots.filter(lot=>!expired(lot)),'qty') : position.qty;
}
export function stockAlert(state,item,location) {
  const position=stockPosition(item,location);
  const minimum=item.reorder?.[location]?.minimum;
  const target=item.reorder?.[location]?.target;
  return {
    expired:sum(position.lots.filter(expired),'qty'),
    nearExpiry:position.lots.some(lot=>{
      if (!lot.expiry || expired(lot)) return false;
      return Date.parse(lot.expiry)-Date.parse(today())<=7*86400000;
    }),
    needed:minimum!==undefined&&usableStock(state,item,location)<=minimum?Math.max(0,target-usableStock(state,item,location)):0
  };
}
function storeMovement(state,item,location,position,reason,reference,valueDelta,details={}) {
  const before=stockPosition(item,location).qty;
  item.buckets ??= {[mainKitchen]:stockPosition(item)};
  item.buckets[location]=position;
  item.stock=sum(Object.values(item.buckets),'qty');
  state.stockMovements.unshift({
    id:crypto.randomUUID(),productId:item.id,name:item.name,unit:item.unit,location,before,stock:position.qty,
    quantity:position.qty-before,valueDelta,reason,reference,createdAt:clock(),...details
  });
}
export function validExpiry(expiry) {
  if (!expiry) return true;
  const value=Date.parse(expiry+'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(expiry)&&Number.isFinite(value)&&new Date(value).toISOString().slice(0,10)===expiry;
}
export function receiveStock(state,item,location,qty,value,reason,reference='',lots=[{qty,batch:'',expiry:''}],details={}) {
  assertLocation(state,location);
  const before=stockPosition(item,location);
  if (!quantityOK(qty)||!quantityOK(value)||!quantityOK(before.qty+qty)||!quantityOK(before.value+value)||
    sum(lots,'qty')!==qty||lots.some(lot=>!quantityOK(lot.qty)||!validExpiry(lot.expiry))) throw new Error('Enter a valid stock quantity, cost and expiry.');
  const position={qty:before.qty+qty,value:before.value+value,lots:[...before.lots,...lots.filter(lot=>lot.qty)]};
  storeMovement(state,item,location,position,reason,reference,value,details);
}
export function assertAvailable(state,item,location,qty,includeExpired=false) {
  const available=includeExpired?stockPosition(item,location).qty:usableStock(state,item,location);
  if (!quantityOK(qty)||qty>available) {
    const locationLabel=location===mainKitchen?'':' at '+kitchenName(state,location);
    throw new Error(`${item.name} has only ${available}${item.unit?' '+item.unit:''} in stock${locationLabel}.`);
  }
}
export function issueStock(state,item,location,qty,reason,reference='',includeExpired=false,details={}) {
  assertLocation(state,location);
  assertAvailable(state,item,location,qty,includeExpired);
  const before=stockPosition(item,location);
  const selected=details.selectedLot;
  if(selected){
    const lot=before.lots[selected.index];
    if(!lot||lot.qty!==selected.qty||lot.batch!==selected.batch||lot.expiry!==selected.expiry)throw new Error('This batch changed. Reopen the stock form.');
    if(qty>lot.qty||(!includeExpired&&kitchenSettings(state).batches&&expired(lot)))throw new Error('The selected batch does not have enough usable stock.');
  }
  const lots=structuredClone(before.lots);
  if (kitchenSettings(state).batches&&!selected) lots.sort((a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999'));
  const used=[];
  let remaining=qty;
  for (const [index,lot] of lots.entries()) {
    if(selected&&index!==selected.index)continue;
    if (!includeExpired && kitchenSettings(state).batches && expired(lot)) continue;
    const take=Math.min(remaining,lot.qty);
    if (take) used.push({...lot,qty:take});
    lot.qty-=take;
    remaining-=take;
  }
  const value=proportional(before.value,qty,before.qty);
  storeMovement(state,item,location,{qty:before.qty-qty,value:before.value-value,lots:lots.filter(lot=>lot.qty)},
    reason,reference,-value,{lots:used,...details});
  return {id:item.id,qty,value,location,lots:used,ingredient:Boolean(item.unit)};
}
export function countInventory(state,item,location,actual,reason,options={}) {
  if (!reason.trim()) throw new Error('Enter a reason for the stock count.');
  if (!quantityOK(actual)) throw new Error('Enter a valid stock count.');
  const before=stockPosition(item,location);
  const selected=options.selectedLot,lot=selected&&before.lots[selected.index];
  if(selected&&(!lot||lot.qty!==selected.qty||lot.batch!==selected.batch||lot.expiry!==selected.expiry))throw new Error('This batch changed. Reopen the stock form.');
  const current=selected?lot.qty:before.qty,delta=actual-current;
  if(delta<0)issueStock(state,item,location,-delta,'Stock count',reason,true,{loss:'count',...(selected?{selectedLot:selected}:{})});
  else if(delta>0){
    const value=before.qty?proportional(before.value,delta,before.qty):Math.round(delta*(options.unitCost ?? 0));
    if(selected){const lots=structuredClone(before.lots);lots[selected.index].qty+=delta;storeMovement(state,item,location,{qty:before.qty+delta,value:before.value+value,lots},'Stock count',reason,value,{selectedLot:selected});}
    else receiveStock(state,item,location,delta,value,'Stock count',reason,options.newLot?[{qty:delta,...options.newLot}]:undefined);
  }
}

export function saveKitchenSettings(state, options) {
  const previous=kitchenSettings(state);
  const advanced=options.mode==='advanced';
  state.kitchen={...previous,mode:advanced?'advanced':'basic',posting:options.posting==='sale'?'sale':'prepare',
    batches:advanced&&options.batches,production:advanced&&options.production,costing:advanced&&options.costing,
    countThreshold:advanced&&quantityOK(options.countThreshold)?options.countThreshold:0,
    countApprovals:previous.countApprovals ?? [],
    minimumMargin:Math.max(0,Math.min(99,Number(options.minimumMargin)||0)), language:options.language==='ta'?'ta':'en'};
}
export function requestStockCount(state,{id,productId,location,actual,reason,options={}}) {
  assertLocation(state,location);
  const item=findStock(state,productId);
  if (!item||!stockedDish(item)||!quantityOK(actual)||!reason.trim()) throw new Error('Enter an item, valid count and reason.');
  const settings=kitchenSettings(state);
  const before=stockPosition(item,location).qty;
  const book=options.selectedLot?.qty ?? before;
  if (settings.mode!=='advanced'||!settings.countThreshold||Math.abs(actual-book)<=settings.countThreshold) {
    countInventory(state,item,location,actual,reason,options);
    return false;
  }
  const pending=settings.countApprovals ??= [];
  if (pending.some(item=>item.id===id)) return true;
  pending.unshift({id,productId,location,before,actual:options.selectedLot?before+actual-book:actual,reason,options,lotActual:actual,createdAt:clock(),status:'Pending'});
  return true;
}
export function resolveStockCount(state,id,decision) {
  const request=kitchenSettings(state).countApprovals?.find(item=>item.id===id);
  if (!request||request.status!=='Pending') throw new Error('This stock count is already resolved.');
  if (!['approve','reject'].includes(decision)) throw new Error('Choose an approval decision.');
  if (decision==='approve') {
    const item=findStock(state,request.productId);
    if (stockPosition(item,request.location).qty!==request.before) throw new Error('Stock moved after this count. Reject it and record a new count.');
    countInventory(state,item,request.location,request.options?.selectedLot?request.lotActual:request.actual,request.reason+' · approved '+request.id,request.options);
  }
  request.status=decision==='approve'?'Approved':'Rejected';
  request.resolvedAt=clock();
}
export function addLocation(state,name) {
  requireAdvanced(state);
  const clean=name.trim();
  if (!clean||state.kitchen.locations.some(location=>location.name.toLowerCase()===clean.toLowerCase())) throw new Error('Enter a unique location name.');
  state.kitchen.locations.push({id:crypto.randomUUID(),name:clean});
}
export function setReorderPoint(state,id,location,minimum,target) {
  requireAdvanced(state);
  assertLocation(state,location);
  const item=findStock(state,id);
  if (!item||!quantityOK(minimum)||!quantityOK(target)||target<minimum) throw new Error('Enter a reorder level and a target at least as high.');
  item.reorder ??= {};
  item.reorder[location]={minimum,target};
}
export function quickPurchase(state,id,location,qty,value,reference,operationId) {
  const item=findStock(state,id);
  const kitchen=state.kitchen ??= defaultKitchen();
  if (kitchen.manualPurchases.some(row=>row.id===operationId)) return;
  if (!item || !stockedDish(item) || !quantityOK(qty) || qty===0 || !quantityOK(value)) throw new Error('Choose the item and enter the quantity received and total cost.');
  receiveStock(state,item,location,qty,value,'Purchase receipt',reference||operationId);
  kitchen.manualPurchases.unshift({id:operationId,productId:id,location,qty,value,reference,createdAt:clock()});
}
export function transferInventory(state,{id,productId,from,to,qty}) {
  requireAdvanced(state);
  assertLocation(state,to);
  if (state.kitchen.transfers.some(row=>row.id===id)) return;
  const item=findStock(state,productId);
  if (from===to||!item||!qty||!quantityOK(qty)) throw new Error('Choose two locations, an item and a positive quantity.');
  const issue=issueStock(state,item,from,qty,'Transfer out',id);
  state.kitchen.transfers.unshift({...issue,id,productId,from,to,status:'In transit',createdAt:clock()});
}
export function finishTransfer(state,id,cancel=false) {
  requireAdvanced(state);
  const transfer=state.kitchen.transfers.find(row=>row.id===id);
  if (!transfer||transfer.status!=='In transit') throw new Error('This transfer is already resolved.');
  receiveStock(state,findStock(state,transfer.productId),cancel?transfer.from:transfer.to,transfer.qty,transfer.value,
    cancel?'Transfer returned':'Transfer received',id,transfer.lots);
  transfer.status=cancel?'Returned':'Received';
}
export function recordExpense(state,expense) {
  assertLocation(state,expense.location);
  if (!expense.category.trim()||!quantityOK(expense.value)||!expense.value||!expense.from||!validExpiry(expense.from)||
    !expense.to||!validExpiry(expense.to)||expense.from>expense.to) throw new Error('Enter an expense category, amount and valid period.');
  const list=(state.kitchen ??= defaultKitchen()).expenses;
  if (list.some(row=>row.id===expense.id)) return;
  list.unshift({...expense,category:expense.category.trim(),createdAt:clock()});
}

export function recipeDemand(item,quantity,start=0) {
  const yieldUnits=BigInt(item.recipeYield ?? 1);
  const scaled=(amount,portions)=>((BigInt(amount)*BigInt(portions)+yieldUnits-1n)/yieldUnits);
  return (item.recipe ?? []).map(part=>({
    id:part.id,qty:Number(scaled(part.qty,start+quantity)-scaled(part.qty,start))
  })).filter(part=>part.qty>0);
}
export function estimateRecipe(state,item,location=mainKitchen) {
  return (item.recipe ?? []).reduce((total,part)=>{
    const ingredient=findStock(state,part.id);
    const position=ingredient?stockPosition(ingredient,location):{qty:0,value:0};
    return total+(position.qty?position.value/position.qty*part.qty/(item.recipeYield ?? 1):0);
  },0);
}
export function prepareBatch(state,{id,outputId,location,planned,output,inputs,reason,batch='',expiry=''}) {
  requireAdvanced(state,'production');
  if (state.kitchen.productionRuns.some(row=>row.id===id)) return;
  const item=findStock(state,outputId);
  if (!item||!quantityOK(planned)||!planned||!quantityOK(output)||!reason.trim()||
    !validExpiry(expiry)||!inputs.length||new Set(inputs.map(line=>line.id)).size!==inputs.length) throw new Error('Enter planned output, usable output, inputs and a reason.');
  if (output&&!item.unit&&!item.productionOutput) throw new Error('Use a prepared stock item for batch output.');
  const required=inputs.map(line=>{
    const ingredient=findStock(state,line.id);
    if (!ingredient?.unit||line.id===outputId||!line.qty||!quantityOK(line.qty)) throw new Error('Choose a positive quantity for each input, using a different item for output.');
    assertAvailable(state,ingredient,location,line.qty);
    return {...line,ingredient};
  });
  const consumed=required.map(line=>issueStock(state,line.ingredient,location,line.qty,output?'Production input':'Kitchen consumption',id,false,
    {loss:output?undefined:'production',outputId}));
  const cost=sum(consumed,'value');
  if (output) receiveStock(state,item,location,output,cost,'Production output',id,[{qty:output,batch,expiry}]);
  state.kitchen.productionRuns.unshift({id,outputId,location,planned,output,expected:recipeDemand(item,output || planned),consumed,cost,reason,createdAt:clock()});
}

function expensePortion(expense,from,to) {
  const start=Math.max(Date.parse(from),Date.parse(expense.from));
  const stop=Math.min(Date.parse(to),Date.parse(expense.to));
  if (start>stop) return 0;
  const end=Date.parse(expense.to);
  const initial=Date.parse(expense.from);
  return proportional(expense.value,(stop-initial)/86400000+1,(end-initial)/86400000+1)-
    proportional(expense.value,(start-initial)/86400000,(end-initial)/86400000+1);
}
export function kitchenProfit(state,{from,to,location='',channel=''}) {
  const inPeriod=iso=>{ const day=new Date(iso).toLocaleDateString('sv-SE'); return day>=from&&day<=to; };
  const matches=row=>!location||(row.location??mainKitchen)===location;
  const sales=state.receipts.filter(row=>matches(row)&&inPeriod(row.createdAt)&&(!channel||row.mode===channel));
  const receipts=new Map(state.receipts.map(row=>[row.id,row]));
  const refunds=state.refunds.filter(row=>inPeriod(row.createdAt)&&matches(receipts.get(row.receiptId)??{})&&
    (!channel||receipts.get(row.receiptId)?.mode===channel));
  const net=sales.reduce((total,row)=>total+row.total-(row.tax??0),0)-refunds.reduce((total,row)=>total+row.total-(row.tax??0),0);
  const ledger=state.stockMovements.filter(row=>matches(row)&&inPeriod(row.createdAt)&&(!channel||row.channel===channel));
  const foodCost=ledger.filter(row=>row.consumption).reduce((total,row)=>total-row.valueDelta,0);
  const waste=ledger.filter(row=>row.loss).reduce((total,row)=>total-row.valueDelta,0);
  const expenses=kitchenSettings(state).expenses.filter(row=>matches(row)&&(!channel||row.channel===channel))
    .reduce((total,row)=>total+expensePortion(row,from,to),0);
  return {net,foodCost,waste,expenses,profit:net-foodCost-waste-expenses,units:sales.reduce((total,row)=>total+sum(row.lines.filter(line=>!line.service),'qty'),0)};
}

export function ingredientVariance(state,{from,to,location}) {
  const inPeriod=row=>{
    const day=new Date(row.createdAt).toLocaleDateString('sv-SE');
    return row.location===location&&day>=from&&day<=to;
  };
  const moves=state.stockMovements.filter(inPeriod);
  const runs=kitchenSettings(state).productionRuns.filter(inPeriod);
  return state.ingredients.map(item=>{
    const ledger=moves.filter(row=>row.productId===item.id);
    const direct=-sum(ledger.filter(row=>row.consumption),'quantity');
    const productionExpected=sum(runs.flatMap(row=>row.expected).filter(line=>line.id===item.id),'qty');
    const productionActual=sum(runs.flatMap(row=>row.consumed).filter(line=>line.id===item.id),'qty');
    const waste=-sum(ledger.filter(row=>row.reason==='Waste'),'quantity');
    const countChanges=ledger.filter(row=>row.reason==='Stock count');
    const shortage=-sum(countChanges,'quantity');
    const otherIssues=-sum(ledger.filter(row=>row.reason==='Stock out'),'quantity');
    const expected=direct+productionExpected;
    const actual=direct+productionActual+waste+shortage+otherIssues;
    const position=stockPosition(item,location);
    const unresolved=actual-expected-waste-(productionActual-productionExpected);
    return {item,expected,actual,waste,productionDifference:productionActual-productionExpected,unresolved,
      hasCount:countChanges.length>0,estimatedValue:position.qty?unresolved*position.value/position.qty:0};
  }).filter(row=>row.expected||row.actual||row.hasCount);
}
