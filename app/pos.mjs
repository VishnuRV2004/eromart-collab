import { mainKitchen, defaultKitchen, kitchenSettings, findStock as stockItem, stockedDish, stockPosition, usableStock,
  assertAvailable, issueStock, receiveStock, countInventory, recipeDemand, validExpiry } from './kitchen.mjs';
import {purchaseOrderNumbers} from './purchase-numbers.mjs';
import {indianMobile} from './mobile-number.mjs';

export const modes = ['Quick bill', 'Dine-in', 'Pickup', 'Delivery'];
export const tenders = ['Cash', 'UPI', 'Card'];
export const collectionMethods = [...tenders, 'Bank transfer'];
export const tables = Array.from({length: 12}, (_, index) => 'T' + String(index + 1).padStart(2, '0'));

export function initialState(menu) {
  return { menu, orders: [], tickets: [], receipts: [], refunds: [], stockMovements: [], shifts: [],
    suppliers: [], purchases: [], ingredients: [], customers: [], collections: [], cakeOrders: [], advances: [], categories: [], staff: [], approvals: [], closings: [], combos: [], bakePlans: [],deliveries: [],
    nextNumber: 1, nextTicket: 1, taxBasisPoints: 0, kitchen:defaultKitchen() };
}

export function openOrder(state, mode, table, location=mainKitchen) {
  const order = createOrder(mode, table, state.dining?.tables.map(row=>row.id));
  if (mode==='Dine-in') {
    if (state.orders.some(row=>row.table===table)) throw new Error('This table already has an open bill.');
    const seating=state.dining?.tables.find(row=>row.id===table);
    if (seating&&(['cleaning','disabled'].includes(seating.status)||seating.reservation)) throw new Error('This table is not ready for seating.');
  }
  const slots = new Set(state.orders.map(draft => draft.number));
  let number = 1;
  while (slots.has(number)) number++;
  order.number = number;
  order.taxBasisPoints = state.taxBasisPoints;
  if (state.taxOff) order.untaxed=true;
  else if (state.gst?.gstin) order.gst=true;
  order.location=location;
  state.orders.push(order);
  return order;
}

export const isTracked = product => Number.isSafeInteger(product?.stock);
export const isLowStock = product => product.active && stockedDish(product) && isTracked(product) && product.stock <= 5;
export const ingredientUnits = ['g','ml','pcs'];

export function availableUnits(state, product, location=mainKitchen) {
  if (stockedDish(product)) return isTracked(product)?Math.floor(usableStock(state,product,location)/(product.stockPerSale??1)):undefined;
  return Math.min(...product.recipe.map(part=>Math.floor(usableStock(state,stockItem(state,part.id),location)*(product.recipeYield ?? 1)/part.qty)));
}

function checkQuantity(product, quantity) {
  if (isTracked(product) && quantity*(product.stockPerSale??1) > product.stock) {
    throw new Error(product.name + ' has only ' + product.stock + ' in stock.');
  }
}

export function adjustStock(state, productId, type, quantity, reference = '', location=mainKitchen, value=0) {
  const product = stockItem(state,productId);
  if (!product) throw new Error('Choose a menu item to update.');
  if (!stockedDish(product)) throw new Error('Adjust the ingredients for items made from a recipe.');
  if (!Number.isSafeInteger(quantity) || quantity < 0 || (type !== 'count' && quantity === 0)) {
    throw new Error('Enter a valid whole quantity.');
  }
  if (!isTracked(product) && type !== 'count') throw new Error('Enter an opening stock count first.');
  if (type==='count') {
    countInventory(state,product,location,quantity,reference || 'Opening count');
  } else if (type==='receive') {
    receiveStock(state,product,location,quantity,value,'Stock received',reference);
  } else if (['waste','out','supplier-return'].includes(type)) {
    if (quantity>stockPosition(product,location).qty) throw new Error('This adjustment would leave an invalid stock balance.');
    issueStock(state,product,location,quantity,{waste:'Waste',out:'Stock out','supplier-return':'Supplier return'}[type],reference,true,
      {loss:type==='waste'?'waste':undefined});
  } else throw new Error('Choose a stock movement.');
}

export function saveIngredient(state, name, unit, id, options={}) {
  const clean = name.trim();
  if (!clean || !ingredientUnits.includes(unit)) throw new Error('Enter an ingredient name and unit.');
  if (state.ingredients.some(item=>item.id!==id && item.name.toLowerCase()===clean.toLowerCase())) {
    throw new Error('An ingredient already uses that name.');
  }
  const existing = state.ingredients.find(item=>item.id===id);
  const supplyUnit=options.supplyUnit?.trim() ?? '';
  const conversion=Number(options.conversion ?? 0);
  if ((supplyUnit && (!Number.isSafeInteger(conversion)||conversion<1))||(!supplyUnit&&conversion)) {
    throw new Error('Enter an alternate purchase unit and the number of stock units it contains.');
  }
  const fields={name:clean,supplyUnit,conversion:supplyUnit?conversion:0,allergens:options.allergens?.trim() ?? existing?.allergens};
  if (id) {
    if (!existing || existing.unit!==unit) throw new Error('An ingredient’s stock unit cannot change.');
    Object.assign(existing,fields);
  } else state.ingredients.push({ id:'I-'+crypto.randomUUID(), unit, stock:0,...fields });
}

export function saveRecipe(state, id, rows, options={}) {
  const product = stockItem(state,id);
  if (!product) throw new Error('Choose an item.');
  if (state.orders.some(order=>order.lines.some(line=>(line.productId ?? line.id)===id&&(order.gateway||line.prepared?.length)))) {
    throw new Error('Finish the open preparation or payment before changing this recipe.');
  }
  if (!product.unit&&!(options.productionOutput ?? product.productionOutput)&&stockedDish(product) && rows.length && (product.stock>0 || state.purchases.some(order =>
    ['Draft','Ordered','Part received'].includes(order.status) && order.lines.some(line=>line.id===id && line.received<line.qty)))) {
    throw new Error('Use or adjust the remaining finished stock and close open purchases before adding a recipe.');
  }
  if (new Set(rows.map(row=>row.id)).size!==rows.length ||
    rows.some(row=>row.id===id || !state.ingredients.some(item=>item.id===row.id) || !Number.isSafeInteger(row.qty) || row.qty<1)) {
    throw new Error('Choose each ingredient once and enter a positive whole quantity.');
  }
  if (product.unit) {
    const visited=new Set();
    const containsOutput=partId=>{
      if (partId===id) return true;
      if (visited.has(partId)) return false;
      visited.add(partId);
      return stockItem(state,partId)?.recipe?.some(part=>containsOutput(part.id)) ?? false;
    };
    if (rows.some(part=>containsOutput(part.id))) throw new Error('A sub-recipe cannot use its own output directly or indirectly.');
  }
  const yieldUnits=options.yield ?? 1;
  if (!Number.isSafeInteger(yieldUnits)||yieldUnits<1) throw new Error('Enter a positive recipe yield.');
  if(options.bakeryCost&&(!Number.isSafeInteger(options.bakeryCost.labour)||options.bakeryCost.labour<0||!Number.isSafeInteger(options.bakeryCost.overhead)||options.bakeryCost.overhead<0))throw new Error('Enter valid recipe labour and overhead costs.');
  const previous=structuredClone({recipe:product.recipe,yield:product.recipeYield,version:product.recipeVersion,instructions:product.instructions,bakeryCost:product.bakeryCost});
  if (previous.recipe?.length) (product.recipeHistory ??= []).push({...previous,endedAt:new Date().toISOString()});
  product.recipe = rows.map(({id,qty})=>({id,qty}));
  product.recipeYield=yieldUnits;
  product.recipeVersion=(product.recipeVersion ?? 0)+1;
  if(options.bakeryCost)product.bakeryCost={...options.bakeryCost};
  if (options.instructions!==undefined) product.instructions=options.instructions.trim();
  if (options.productionOutput!==undefined) {
    product.productionOutput=Boolean(options.productionOutput);
    if (product.productionOutput&&!isTracked(product)) product.stock=0;
  }
}

function preparedUnits(line) {
  return (line.prepared ?? []).reduce((total,row)=>total+row.qty,0);
}
function planStock(state, order, allowed, preparation=false) {
  const usage = new Map();
  const snapshots = new Map();
  // Separate combo price lines still share one recipe yield and rounding boundary.
  const portions = new Map();
  for (const line of order.lines) {
    const key=(line.reservationKey||'')+':'+(line.location ?? order.location ?? mainKitchen)+':'+(line.productId ?? line.id);
    portions.set(key,(portions.get(key) ?? 0)+preparedUnits(line));
  }
  for (const line of order.lines) {
    const location=line.location ?? order.location ?? mainKitchen;
    const product=state.menu.find(item=>item.id===(line.productId ?? line.id));
    if(product?.stockMode==='recipe'&&!product.recipe?.length)throw new Error('Set a recipe for '+product.name+' before adding it to a bill.');
    const cooked=preparedUnits(line);
    const qty=Math.min(allowed?(allowed.get(line.id) ?? 0):line.qty,line.qty-cooked);
    if (!qty||(preparation&&(!product||stockedDish(product)))) continue;
    const portionKey=(line.reservationKey||'')+':'+location+':'+(line.productId ?? line.id);
    const parts = product&&!stockedDish(product)?recipeDemand(product,qty,portions.get(portionKey) ?? 0):
      isTracked(product)?[{ id:product.id, qty:qty*(line.stockPerSale??product.stockPerSale??1) }]:[];
    portions.set(portionKey,(portions.get(portionKey) ?? 0)+qty);
    snapshots.set(line,{qty,parts,location,version:product?.recipeVersion});
    for (const part of parts) {
      const stock=stockItem(state,part.id);
      const key=location+':'+part.id;
      const demand=(usage.get(key) ?? 0)+part.qty;
      if (!isTracked(stock)) throw new Error('An inventory quantity is unavailable.');
      assertAvailable(state,stock,location,demand);
      usage.set(key,demand);
    }
  }
  return snapshots;
}
export function checkOrderStock(state, order) {
  planStock(state,order);
}
function commitUsage(state,plan,reason,reference,channel) {
  return new Map([...plan].map(([line,entry])=>[line,{
    qty:entry.qty,cooked:reason==='Preparation',version:entry.version,parts:entry.parts.map(part=>
      issueStock(state,stockItem(state,part.id),entry.location,part.qty,reason,reference,false,{consumption:true,channel}))
  }]));
}

export function createOrder(mode, table = null, validTables = tables) {
  if (!modes.includes(mode)) throw new Error('Choose an order type.');
  if (mode === 'Dine-in' && !validTables.includes(table)) throw new Error('Choose a table.');
  return { id: crypto.randomUUID(), mode, table: mode === 'Dine-in' ? table : null, lines: [], note: '', createdAt: new Date().toISOString() };
}

export function assignCustomer(state, order, customerId) {
  if (!state.orders.includes(order)) throw new Error('This bill is no longer open.');
  if (order.gateway) throw new Error('Resolve the online payment before changing the customer.');
  if (customerId && !state.customers.some(customer=>customer.id===customerId)) {
    throw new Error('Choose an existing customer.');
  }
  if (customerId) order.customerId=customerId;
  else delete order.customerId;
  delete order.customerName;
  delete order.customerPhone;
}

export function changeTable(state, order, table) {
  if (!state.orders.includes(order) || order.mode!=='Dine-in') throw new Error('Choose an open dine-in bill.');
  if (order.gateway) throw new Error('Resolve the online payment before changing tables.');
  if (!(state.dining?.tables.map(row=>row.id)??tables).includes(table)) throw new Error('Choose a valid table.');
  const seating=state.dining?.tables.find(row=>row.id===table);
  if (seating&&(['cleaning','disabled'].includes(seating.status)||seating.reservation)) throw new Error('This table is not available.');
  if (state.orders.some(other=>other.id!==order.id && other.table===table)) throw new Error('This table already has an open bill.');
  if (seating&&seating.seats<(order.guests??1)) throw new Error('The destination table cannot seat this party.');
  const source=state.dining?.tables.find(row=>row.id===order.table);
  if (source&&order.table!==table) source.status='cleaning';
  order.table=table;
  for (const ticket of state.tickets) {
    if (ticket.orderId===order.id && ['New','Preparing','Ready'].includes(ticket.status)) ticket.table=table;
  }
}

// Splits the bill by tax rate after sharing the discount across lines.
// GST bills round each half, so CGST and SGST are always equal.
export function taxGroups(order, taxBasisPoints) {
  if (order.untaxed) return [];
  const subtotal = order.lines.reduce((total, line) => total + line.price * line.qty, 0);
  const discount = Math.min(subtotal,order.discount || 0);
  const groups = new Map();
  let position = 0;
  for (const line of order.lines) {
    const end = position+line.price*line.qty;
    const rate = line.taxBasisPoints ?? order.taxBasisPoints ?? taxBasisPoints;
    const net = line.price*line.qty-(prorated(discount,end,subtotal)-prorated(discount,position,subtotal));
    groups.set(rate,(groups.get(rate) ?? 0)+net);
    position = end;
  }
  return [...groups].map(([rate,taxable]) => ({rate,taxable,
    tax:order.gst ? 2*Math.round(taxable*rate/20000) : Math.round(taxable*rate/10000)}));
}

export function amount(order, taxBasisPoints) {
  const subtotal = order.lines.reduce((total, line) => total + line.price * line.qty, 0);
  const discount = order.discount || 0;
  if (!Number.isSafeInteger(discount) || discount < 0) throw new Error('Enter a valid discount.');
  const appliedDiscount = Math.min(subtotal, discount);
  const tax = taxGroups(order,taxBasisPoints).reduce((total,group)=>total+group.tax,0);
  return { subtotal, ...(appliedDiscount ? { discount:appliedDiscount } : {}), tax, total: subtotal - appliedDiscount + tax };
}

export function addLine(order, product) {
  if (!product.active) throw new Error('This menu item is paused.');
  const line = order.lines.find(item => item.id === product.id);
  if (stockedDish(product)) checkQuantity(product, (line?.qty || 0) + 1);
  if (line) { line.qty++; return; }
  order.lines.push({ id: product.id, name: product.name, names:product.names, price: product.price, qty: 1, sent: 0, category:product.category, hsn:product.hsn,
    ...(product.printName?{printName:product.printName}:{}),...(product.stockPerSale?{stockPerSale:product.stockPerSale}:{}),
    ...(product.station?{station:product.station}:{}),...(product.station==='No kitchen ticket'?{noKitchen:true}:{}),
    ...(product.taxBasisPoints===undefined?{}:{taxBasisPoints:product.taxBasisPoints}) });
}

export function makeTicket(state, order) {
  const lines = order.lines.filter(line => !line.service&&!line.noKitchen&&line.qty > line.sent).map(line => ({
    id:line.id,productId:line.productId ?? line.id,name: line.name, qty: line.qty - line.sent, category:line.category,
    ...(line.printName?{printName:line.printName}:{}),
    station:line.station??state.menu.find(item=>item.id===(line.productId ?? line.id))?.station, modifier:line.modifier ?? ''
  }));
  if (!lines.length) throw new Error('Add an item before sending another kitchen ticket.');
  const ticket = { id: 'K' + String(state.nextTicket++).padStart(4, '0'), orderId: order.id,
    mode: order.mode, table: order.table, location:order.location ?? mainKitchen, lines, note: order.note, status: 'New', createdAt: new Date().toISOString(),
    ...(order.sourceReceiptId?{sourceReceiptId:order.sourceReceiptId}:{}) };
  order.lines.forEach(line => { if(!line.noKitchen)line.sent = line.qty; });
  state.tickets.unshift(ticket);
  return ticket;
}

export function confirmPreparation(state, order, eventId, allowed) {
  if (!order||order.preparationEvents?.includes(eventId)) return false;
  const plan=planStock(state,order,allowed,true);
  if (!plan.size) return false;
  for (const [line,entry] of commitUsage(state,plan,'Preparation',eventId,order.mode)) (line.prepared ??= []).push(entry);
  (order.preparationEvents ??= []).push(eventId);
  order.lines.forEach(line=>{line.sent=Math.max(line.sent,preparedUnits(line));});
  return true;
}

export function advanceTicket(state,id) {
  const ticket=state.tickets.find(item=>item.id===id);
  if (!ticket) throw new Error('Kitchen ticket unavailable.');
  if (!['New','Preparing','Ready'].includes(ticket.status)) return;
  const timestamp=new Date().toISOString();
  if (ticket.kind==='Cancellation') { ticket.status='Served'; ticket.servedAt=timestamp; return; }
  if (ticket.status==='Preparing'&&kitchenSettings(state).posting==='prepare') {
    const order=state.orders.find(item=>item.id===ticket.orderId);
    if (order) {
      const allowed=new Map(ticket.lines.map(row=>{
        const line=order.lines.find(item=>row.id?item.id===row.id:item.name===row.name);
        return [line?.id,line?Math.min(row.qty-(row.cancelled ?? 0),line.sent-preparedUnits(line)):0];
      }));
      confirmPreparation(state,order,ticket.id,allowed);
    }
  }
  ticket.status={New:'Preparing',Preparing:'Ready',Ready:'Served'}[ticket.status];
  ticket[{Preparing:'startedAt',Ready:'readyAt',Served:'servedAt'}[ticket.status]]=timestamp;
  if (ticket.status==='Ready') ticket.lines.forEach(line=>{line.done=true;});
}

export function setTicketItemDone(state,id,index,done) {
  const ticket=state.tickets.find(item=>item.id===id);
  const line=ticket?.lines[index];
  if (ticket?.status!=='Preparing'||ticket.kind||!line||line.qty<=(line.cancelled ?? 0)) {
    throw new Error('Only pending lines on a preparing ticket can be checked.');
  }
  line.done=Boolean(done);
}

export function cancelKitchenTicket(state,id,reason) {
  const ticket=state.tickets.find(item=>item.id===id);
  if (!ticket||ticket.kind||!['New','Preparing','Ready'].includes(ticket.status)) throw new Error('Choose an active kitchen ticket.');
  if (!reason.trim()) throw new Error('Enter a cancellation reason.');
  // Kitchen cancellation is an audit record; billing, refunds and stock stay in the POS workflow.
  ticket.status='Cancelled';
  ticket.cancelledAt=new Date().toISOString();
  ticket.cancellationReason=reason.trim();
}

export function recallKitchenTicket(state,id) {
  const ticket=state.tickets.find(item=>item.id===id);
  if (!ticket||ticket.kind||ticket.status!=='Served') throw new Error('Only a served order can be recalled.');
  (ticket.handoffs ??= []).push({servedAt:ticket.servedAt ?? null,recalledAt:new Date().toISOString()});
  ticket.status='Ready';
  ticket.handoffAt=new Date().toISOString();
  delete ticket.servedAt;
}

function preparedWaste(state,line,order,reference,detail,cost) {
  const fields={productId:line.productId ?? line.id,name:line.name,location:order.location ?? mainKitchen,reference,detail,quantity:0,
    channel:order.mode,createdAt:new Date().toISOString()};
  state.stockMovements.unshift({ ...fields,id:crypto.randomUUID(),reason:'Preparation cost reclassified',valueDelta:cost,consumption:true });
  state.stockMovements.unshift({ ...fields,id:crypto.randomUUID(),reason:'Prepared waste',valueDelta:-cost,loss:'prepared' });
}
export function cancelSentItem(state, order, productId, qty, reason) {
  const line = order?.lines.find(item=>item.id===productId);
  if (!line || !Number.isSafeInteger(qty) || qty < 1 || qty > line.sent) {
    throw new Error('Enter a quantity within the number of items already sent.');
  }
  if (!reason.trim()) throw new Error('Enter a reason for the kitchen cancellation.');
  const ticket = { id:'K'+String(state.nextTicket++).padStart(4,'0'), orderId:order.id,
    mode:order.mode, table:order.table, location:order.location ?? mainKitchen, lines:[{name:line.name,qty}], note:reason.trim(),
    status:'New', kind:'Cancellation', createdAt:new Date().toISOString() };
  let uncooked=Math.min(qty,line.sent-preparedUnits(line));
  let cooked=qty-uncooked;
  for (const previous of state.tickets) {
    if (!uncooked) break;
    if (previous.kind || previous.orderId!==order.id || !['New','Preparing'].includes(previous.status)) continue;
    const pending=previous.lines.find(item=>item.id?item.id===productId:item.name===line.name);
    if (!pending) continue;
    const released=Math.min(uncooked,pending.qty-(pending.cancelled ?? 0));
    pending.cancelled=(pending.cancelled ?? 0)+released;
    uncooked-=released;
  }
  while (cooked>0) {
    const entry=line.prepared.at(-1);
    const removed=Math.min(cooked,entry.qty);
    const remaining=entry.qty-removed;
    const cost=entry.parts.reduce((total,part)=>total+part.value-prorated(part.value,remaining,entry.qty),0);
    preparedWaste(state,line,order,ticket.id,reason.trim(),cost);
    if (!remaining) line.prepared.pop();
    else {
      entry.parts=entry.parts.map(part=>slicePart(part,0,remaining,entry.qty));
      entry.qty=remaining;
    }
    cooked-=removed;
  }
  line.qty -= qty;
  line.sent -= qty;
  if (!line.qty) order.lines = order.lines.filter(item=>item!==line);
  state.tickets.unshift(ticket);
  return ticket;
}

export const receiptTenders = receipt => receipt.tenders ?? [{ method:receipt.method, amount:receipt.total }];
const correctedTenders = change => change.tenders ?? [{method:change.method,amount:change.collected}];

// Signed payment movements keep the original sale and tax snapshot unchanged.
export function receiptPaymentChanges(state) {
  return state.receipts.flatMap(receipt=>(receipt.edits ?? []).filter(edit=>edit.paymentChange).map(edit=>({
    id:edit.id+':payment',receiptId:receipt.id,createdAt:edit.createdAt,location:receipt.location,
    mode:edit.after?.mode ?? receipt.mode,shiftId:edit.paymentChange.shiftId,total:0,
    tenders:[...edit.paymentChange.returned.map(row=>({...row,amount:-row.amount})),...correctedTenders(edit.paymentChange)]
  })));
}

export function paymentBalances(state,receipt) {
  const balances=new Map(),add=(method,value)=>balances.set(method,(balances.get(method) ?? 0)+value);
  for(const row of receiptTenders(receipt)) {
    if(row.method==='Advance'&&receipt.advances) receipt.advances.forEach(part=>add(part.method,part.amount));
    else add(row.method,row.amount);
  }
  for(const row of state.collections ?? []) if(row.receiptId===receipt.id) {add('Credit',-row.total);add(row.method,row.total);}
  for(const row of state.refunds ?? []) if(row.receiptId===receipt.id) receiptTenders(row).forEach(part=>add(part.method,-part.amount));
  for(const edit of receipt.edits ?? []) if(edit.paymentChange) {
    edit.paymentChange.returned.forEach(row=>add(row.method,-row.amount));
    correctedTenders(edit.paymentChange).forEach(row=>add(row.method,row.amount));
  }
  return [...balances].filter(([,value])=>value>0).map(([method,amount])=>({method,amount}));
}

export function currentPayment(state,receipt) {
  if(receipt.method==='Credit') return 'Credit';
  const methods=paymentBalances(state,receipt).map(row=>row.method);
  if(receipt.advances&&!receipt.edits?.some(row=>row.paymentChange)) return receipt.method;
  return methods.length>1?'Split':methods[0] ?? receipt.edits?.find(row=>row.paymentChange)?.paymentChange.method ?? receipt.method;
}

export function saveCustomer(state, fields, id) {
  const name=fields.name.trim();
  const existing=state.customers.find(item=>item.id===id);
  const phone=indianMobile(fields.phone,'customer mobile number',existing?.phone);
  const gstin=fields.gstin ?? '';
  const digits=phone.replace(/\D/g,'').slice(-10);
  if (!name || (fields.limit!==null&&(!Number.isSafeInteger(fields.limit)||fields.limit<0))) {
    throw new Error('Enter a customer name and valid credit limit.');
  }
  if (digits && state.customers.some(customer=>customer.id!==id && customer.phone.replace(/\D/g,'').slice(-10)===digits)) {
    throw new Error('This phone number is already used by another customer.');
  }
  const customer=state.customers.find(item=>item.id===id);
  if (id && !customer) throw new Error('This customer is unavailable.');
  const values={name,phone,limit:fields.limit};
  const saved=customer ?? {id:crypto.randomUUID()};
  Object.assign(saved,values);
  if (gstin) saved.gstin=gstin; else delete saved.gstin;
  if (!customer) state.customers.push(saved);
  return saved;
}

export function creditDue(state, receipt) {
  const credit=receiptTenders(receipt).filter(item=>item.method==='Credit').reduce((total,item)=>total+item.amount,0);
  if (!credit) return 0;
  const collected=(state.collections ?? []).filter(item=>item.receiptId===receipt.id)
    .reduce((total,item)=>total+item.total,0);
  const credited=state.refunds.filter(item=>item.receiptId===receipt.id).flatMap(receiptTenders)
    .filter(item=>item.method==='Credit').reduce((total,item)=>total+item.amount,0);
  return Math.max(0,credit-collected-credited);
}

export function customerDue(state, customerId) {
  return state.receipts.filter(receipt=>receipt.customerId===customerId)
    .reduce((total,receipt)=>total+creditDue(state,receipt),0);
}

export function collectCredit(state, receiptId, method, value, operationId) {
  const existing=state.collections.find(item=>operationId && item.operationId===operationId);
  if (existing) return existing;
  const receipt=state.receipts.find(item=>item.id===receiptId && creditDue(state,item)>0);
  if (!receipt || !collectionMethods.includes(method) || !Number.isSafeInteger(value) || value<1 || value>creditDue(state,receipt)) {
    throw new Error('Choose a payment method and enter an amount within the outstanding balance.');
  }
  const collection={ id:'C-'+String(state.collections.length+1).padStart(5,'0'), receiptId,
    customerId:receipt.customerId, total:value, method, operationId, shiftId:state.shifts.find(shift=>!shift.closedAt)?.id,
    createdAt:new Date().toISOString() };
  state.collections.unshift(collection);
  return collection;
}

export function settle(state, order, method, received, split = [], customerId, gateway, creditOverride = false) {
  if (!order?.lines.length) throw new Error('Add items before taking payment.');
  const marketplace=method==='Marketplace'&&order.external?.prepaid&&['Swiggy','Zomato'].includes(order.external.source);
  if(order.external&&(method==='Credit'||split.some(row=>row.method==='Credit')))throw new Error('Customer website orders must be paid at collection. Use cash, card, UPI or a verified online payment.');
  if(order.external?.prepaid&&!marketplace)throw new Error('This marketplace order is already prepaid. Record its marketplace settlement without collecting again.');
  if (!tenders.includes(method) && method !== 'Split' && method !== 'Credit' && !(gateway&&method==='Online')&&!marketplace) throw new Error('Choose a payment method.');
  if (state.receipts.some(receipt => receipt.orderId === order.id)) throw new Error('This order has already been paid.');
  const totals = amount(order, state.taxBasisPoints);
  if (order.gateway && (!gateway || gateway.id!==order.gateway.id || gateway.status!=='captured' ||
    gateway.amount!==totals.total || gateway.method!==method || !gateway.paymentId)) {
    throw new Error('Confirm the pending online payment before taking another payment.');
  }
  if (gateway && (!order.gateway || state.receipts.some(receipt=>receipt.gateway?.paymentId===gateway.paymentId))) {
    throw new Error('This online payment cannot be recorded again.');
  }
  const selectedCustomerId=customerId || order.customerId;
  const customer=state.customers?.find(item=>item.id===selectedCustomerId);
  if (selectedCustomerId && !customer) throw new Error('Choose an existing customer.');
  const creditAmount=method==='Credit'?totals.total:split.find(row=>row.method==='Credit')?.amount??0;
  if (creditAmount) {
    if (!customer) throw new Error('Choose a customer for the credit bill.');
    if (totals.total<=0 || (customer.limit!==null && !creditOverride && creditAmount>customer.limit-customerDue(state,customer.id))) {
      throw new Error('The bill exceeds the customer’s available credit or has no balance to charge.');
    }
  }
  const advance = (order.advances ?? []).reduce((total,row)=>total+row.amount,0);
  const due = totals.total-advance;
  if (due<0) throw new Error('The advance is more than the bill total.');
  if (advance && !tenders.includes(method)) throw new Error('Choose cash, card or UPI for the balance.');
  if (advance && !due) method='Advance';
  const payments = method === 'Split' ? split : method === 'Advance' ? [] : [{ method, amount:due }];
  if (method === 'Split' && (payments.length < 2 || new Set(payments.map(p => p.method)).size !== payments.length ||
    payments.some(p => !(tenders.includes(p.method)||p.method==='Credit') || !Number.isSafeInteger(p.amount) || p.amount <= 0) ||
    payments.reduce((sum, p) => sum + p.amount, 0) !== totals.total)) throw new Error('Enter at least two payments that add up to the bill total.');
  const cash = payments.find(p => p.method === 'Cash');
  if (cash && (!Number.isSafeInteger(received) || received < cash.amount)) {
    throw new Error(method === 'Cash' ? 'Cash received must cover the total.' : 'Cash received must cover the cash payment.');
  }
  const plan=planStock(state,order);
  const id='E'+String(state.nextNumber).padStart(5,'0');
  const consumed=commitUsage(state,plan,'Sale',id,order.mode);
  const lines=order.lines.map(({prepared,...line},index)=>({...structuredClone(line),taxBasisPoints:line.taxBasisPoints ?? order.taxBasisPoints ?? state.taxBasisPoints,
    inventoryUses:[...(prepared ?? []),...(consumed.has(order.lines[index])?[consumed.get(order.lines[index])]:[])]}));
  const receipt = { ...totals, id, orderId: order.id, location:order.location ?? mainKitchen,
    mode: order.mode, table: order.table, lines, method, tenders:[...structuredClone(payments),...(advance?[{method:'Advance',amount:advance}]:[])],
    ...(advance?{advances:structuredClone(order.advances)}:{}),...(order.external?{external:structuredClone(order.external)}:{}),
    taxes:taxGroups(order,state.taxBasisPoints), ...(order.gst&&state.gst?.gstin?{gstin:state.gst.gstin,...(customer?.gstin?{customerGstin:customer.gstin}:{})}:{}),
    customerId:customer?.id, customerName:creditAmount?customer.name:order.customerName ?? customer?.name,
    customerPhone:creditAmount?customer.phone:order.customerPhone ?? customer?.phone,
    ...(order.sourceReceiptId?{sourceReceiptId:order.sourceReceiptId,note:order.note}:{}), ...(gateway?{gateway:{id:gateway.id,paymentId:gateway.paymentId}}:{}),
    shiftId:state.shifts?.find(shift => !shift.closedAt)?.id, change: cash ? received - cash.amount : 0,
    createdAt: new Date().toISOString(), status: creditAmount?'Credit':'Paid',
    ...(creditAmount&&creditOverride&&customer.limit!==null&&creditAmount>customer.limit-customerDue(state,customer.id)?{creditLimitOverride:true}:{}) };
  state.nextNumber++;
  state.receipts.unshift(receipt);
  state.orders = state.orders.filter(item => item.id !== order.id);
  const seating=state.dining?.tables.find(row=>row.id===order.table);
  if (seating) {seating.status='cleaning';delete seating.reservation;}
  return receipt;
}

export function returnableLines(state, receipt) {
  const previous = state.refunds.filter(refund => refund.receiptId === receipt.id);
  return receipt.lines.map(line => {
    const returned = previous.reduce((qty, refund) => qty +
      (refund.lines ? refund.lines.find(item => item.id === line.id)?.qty ?? 0 : line.qty), 0);
    return { ...line, returned, remaining:line.qty-returned };
  });
}

function prorated(amount, position, total) {
  if (total === 0) return 0;
  return Number((BigInt(amount)*BigInt(position)*2n + BigInt(total)) / (BigInt(total)*2n));
}
function slicePart(part,start,end,total) {
  const from=prorated(part.qty,start,total);
  const to=prorated(part.qty,end,total);
  let position=0;
  const lots=(part.lots ?? []).map(lot=>{
    const qty=Math.max(0,Math.min(to,position+lot.qty)-Math.max(from,position));
    position+=lot.qty;
    return {...lot,qty};
  }).filter(lot=>lot.qty);
  return {...part,qty:to-from,value:prorated(part.value,end,total)-prorated(part.value,start,total),lots};
}

export function portionInventory(line,start,count) {
  let position=0;
  const result=[];
  for (const entry of line.inventoryUses ?? []) {
    const from=Math.max(0,start-position);
    const to=Math.min(entry.qty,start+count-position);
    if (from<to) result.push(...entry.parts.map(part=>({...slicePart(part,from,to,entry.qty),cooked:entry.cooked})).filter(part=>part.qty));
    position+=entry.qty;
  }
  return result;
}

export function quoteReturn(state, receipt, quantities) {
  let position = 0;
  const lines = [];
  const groups = new Map((receipt.taxes ?? []).map(group=>[group.rate,{...group,position:0}]));
  for (const line of returnableLines(state, receipt)) {
    const group = groups.get(line.taxBasisPoints);
    const net = count => line.price*count-(prorated(receipt.discount ?? 0,position+line.price*count,receipt.subtotal)-prorated(receipt.discount ?? 0,position,receipt.subtotal));
    // Tax follows the line's own rate, in equal CGST and SGST halves on GST bills.
    const taxTo = count => receipt.gstin ? 2*prorated(group.tax/2,group.position+net(count),group.taxable) : prorated(group.tax,group.position+net(count),group.taxable);
    const qty = quantities.get(line.id) ?? 0;
    if (!Number.isSafeInteger(qty) || qty < 0 || qty > line.remaining) {
      throw new Error(`Enter up to ${line.remaining} for ${line.name}.`);
    }
    if (qty) {
      const start = position + line.price*line.returned;
      const end = start + line.price*qty;
      const share = value => prorated(value,end,receipt.subtotal) - prorated(value,start,receipt.subtotal);
      lines.push({ id:line.id, productId:line.productId, name:line.name, qty, stockUsed:line.stockUsed, inventoryParts:line.inventoryUses?portionInventory(line,line.returned,qty):undefined,
        subtotal:line.price*qty, discount:share(receipt.discount ?? 0),
        tax:!receipt.taxes?share(receipt.tax):group?taxTo(line.returned+qty)-taxTo(line.returned):0,
        ...(receipt.taxes?{rate:line.taxBasisPoints,hsn:line.hsn}:{}) });
    }
    if (group) group.position += net(line.qty);
    position += line.price*line.qty;
  }
  if (!lines.length) throw new Error('Choose at least one item to return.');
  const subtotal = lines.reduce((total,line) => total+line.subtotal,0);
  const discount = lines.reduce((total,line) => total+line.discount,0);
  const tax = lines.reduce((total,line) => total+line.tax,0);
  const total = subtotal-discount+tax;
  let unallocated = total;
  const payments = [];
  for (const tender of paymentBalances(state,receipt)) {
    const amount = Math.min(unallocated,tender.amount);
    if (amount > 0) payments.push({ method:tender.method, amount });
    unallocated -= amount;
  }
  if (unallocated !== 0) throw new Error('The refund exceeds the remaining payment.');
  return { lines, subtotal, discount, tax, total, tenders:payments };
}

export function refundBill(state, receiptId, reason, restock, confirmed, quantities, operationId, restoreIngredients = false) {
  const receipt = state.receipts.find(bill => bill.id === receiptId);
  const previous = state.refunds.filter(refund => refund.receiptId === receiptId);
  const existing = previous.find(refund => operationId && refund.operationId === operationId);
  if (existing) return existing;
  if (!receipt || !returnableLines(state,receipt).some(line => line.remaining > 0)) throw new Error('This bill cannot be refunded again.');
  if (!reason.trim() || !confirmed) throw new Error('Enter a reason and confirm the refund has been paid.');
  const selected = quantities ?? new Map(returnableLines(state,receipt).map(line => [line.id,line.remaining]));
  const quote = quoteReturn(state,receipt,selected);
  const refund = {
    ...quote, id:'R-'+receipt.id+(previous.length ? '-'+(previous.length+1) : ''), receiptId, operationId,
    reason:reason.trim(), restock, restoreIngredients, createdAt:new Date().toISOString(), shiftId:state.shifts.find(shift=>!shift.closedAt)?.id
  };
  const stockChanges = [];
  for (const line of refund.lines) for (const part of line.inventoryParts ??
    (line.stockUsed ?? [{id:line.productId ?? line.id,qty:1,ingredient:false}]).map(row=>({...row,qty:row.qty*line.qty,value:0}))) {
    if (part.cooked || (part.ingredient ? !restoreIngredients : !restock)) continue;
    const product = stockItem(state,part.id);
    if (!isTracked(product)) continue;
    if (!stockedDish(product)) throw new Error(`Record the return without restocking ${product.name}. It is now made from a recipe.`);
    stockChanges.push({product,...part});
  }
  for (const part of stockChanges) receiveStock(state,part.product,part.location ?? receipt.location ?? mainKitchen,part.qty,part.value,
    part.ingredient?'Recipe stock restored':'Bill return',refund.id,part.lots,{consumption:true,channel:receipt.mode});
  for (const line of refund.lines) {
    const prepared=line.inventoryParts?.filter(part=>part.cooked);
    if (prepared?.length) preparedWaste(state,line,receipt,refund.id,refund.reason,prepared.reduce((total,part)=>total+part.value,0));
  }
  state.refunds.unshift(refund);
  return refund;
}

export function saveSupplier(state, fields, id) {
  const name = fields.name.trim();
  if (!name) throw new Error('Enter a supplier name.');
  if (state.suppliers.some(supplier => supplier.id !== id && supplier.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('A supplier already uses that name.');
  }
  const supplier = state.suppliers.find(item => item.id === id);
  if (id && !supplier) throw new Error('This supplier is unavailable.');
  if (supplier) Object.assign(supplier,{ name, contact:fields.contact.trim() });
  else state.suppliers.push({ id:crypto.randomUUID(), name, contact:fields.contact.trim() });
}

export function savePurchase(state, supplierId, rows, id, location=mainKitchen) {
  const supplier = state.suppliers.find(item => item.id === supplierId);
  if (!supplier) throw new Error('Choose a supplier.');
  if (!rows.length || new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Add at least one item and use each item once.');
  const lines = rows.map(row => {
    const product = stockItem(state,row.id);
    if (!product || !stockedDish(product) || !Number.isSafeInteger(row.qty) || row.qty <= 0 || !Number.isFinite(row.cost) || row.cost < 0 ||
      !Number.isSafeInteger(Math.round(row.cost*row.qty))) throw new Error('Choose an item and enter a valid quantity and unit cost for every row.');
    return { id:product.id, name:product.name, unit:product.unit, qty:row.qty, cost:row.cost, received:0 };
  });
  const order = state.purchases.find(item => item.id === id);
  if (id && order?.status !== 'Draft') throw new Error('Only draft purchase orders can be edited.');
  const fields = { supplierId, supplierName:supplier.name, lines, location };
  if (order) {
    Object.assign(order,fields);
    return order;
  }
  const orderNumber=purchaseOrderNumbers(state,{persist:true}).next;
  const created = { ...fields, id:orderNumber,orderNumber,status:'Draft',
    createdAt:new Date().toISOString(), deliveries:[] };
  state.purchases.unshift(created);
  return created;
}

export function changePurchase(state, id, action) {
  const order = state.purchases.find(item => item.id === id);
  if (order?.status === 'Draft' && action === 'approve') order.status = 'Ordered';
  else if (['Draft','Ordered','Part received'].includes(order?.status) && action === 'cancel') {
    order.status = order.lines.some(line=>line.received) ? 'Closed with balance' : 'Cancelled';
  } else throw new Error('This purchase order cannot be changed.');
  return order;
}

export function receivePurchase(state, id, reference, quantities, details = new Map()) {
  const order = state.purchases.find(item => item.id === id);
  const deliveryRef = reference.trim();
  if (!deliveryRef) throw new Error('Enter the supplier delivery reference.');
  if (order?.deliveries.some(delivery => delivery.reference.toLowerCase() === deliveryRef.toLowerCase())) {
    throw new Error('This delivery reference is already recorded for the purchase order.');
  }
  if (!['Ordered','Part received'].includes(order?.status)) throw new Error('Approve an open purchase order before receiving stock.');
  const accepted = [];
  for (const line of order.lines) {
    const qty = quantities.get(line.id) ?? 0;
    const { batch = '', expiry = '', rejected = 0, quality = '', cost=line.cost } = details.get(line.id) ?? {};
    if(!Number.isFinite(cost)||cost<0||!Number.isSafeInteger(Math.round(cost*qty)))throw new Error('Enter a valid received unit cost.');
    if (!Number.isSafeInteger(qty) || qty < 0 || !Number.isSafeInteger(rejected) || rejected<0 || qty+rejected > line.qty-line.received) {
      throw new Error(`Enter up to ${line.qty-line.received} for ${line.name}.`);
    }
    if (!qty&&!rejected) continue;
    const product = stockItem(state,line.id);
    if (!product || !stockedDish(product)) throw new Error(`${line.name} is unavailable.`);
    if (!validExpiry(expiry)) {
      throw new Error(`Enter a valid expiry date for ${line.name}.`);
    }
    const stock = stockPosition(product,order.location ?? mainKitchen).qty+qty;
    if (!Number.isSafeInteger(stock)) throw new Error('The receipt would exceed the supported stock balance.');
    accepted.push({ line, qty, product, cost, costRecorded:Object.hasOwn(details.get(line.id)??{},'cost'), batch:batch.trim(), expiry, rejected, quality:quality.trim() });
  }
  if (!accepted.length) throw new Error('Enter at least one received quantity.');
  for (const {line,qty,product,cost,batch,expiry} of accepted) {
    line.received += qty;
    if (qty) receiveStock(state,product,order.location ?? mainKitchen,qty,Math.round(qty*cost),'Purchase receipt',order.id+' · '+deliveryRef,[{qty,batch,expiry}]);
  }
  order.deliveries.unshift({ reference:deliveryRef, createdAt:new Date().toISOString(),
    lines:accepted.map(({line,qty,cost,costRecorded,batch,expiry,rejected,quality}) => ({ id:line.id, name:line.name, qty, ...(costRecorded?{cost}:{}), batch, expiry,
      ...(rejected?{rejected}:{}),...(quality?{quality}:{}) })) });
  order.status = order.lines.every(line => line.received === line.qty) ? 'Received' : order.lines.some(line=>line.received)?'Part received':'Ordered';
  return order;
}

export function drawerTotal(state, shift) {
  const cash = records => records.filter(record=>record.shiftId===shift.id).flatMap(receiptTenders)
    .filter(tender=>tender.method==='Cash').reduce((total, tender)=>total+tender.amount,0);
  return shift.opening + shift.movements.reduce((total, movement)=>total+movement.amount,0) +
    cash(state.receipts) + cash(state.collections ?? []) + cash(state.advances ?? []) - cash(state.refunds ?? []) + cash(receiptPaymentChanges(state));
}

export function updateShift(state, action, amount, reason = '') {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Enter a valid cash amount.');
  const shift = state.shifts.find(item => !item.closedAt);
  const now = new Date().toISOString();
  if (action === 'open') {
    if (shift) throw new Error('Close the current shift first.');
    state.shifts.unshift({ id:crypto.randomUUID(), opening:amount, openedAt:now, movements:[] });
    return;
  }
  if (!shift) throw new Error('Open a shift first.');
  if (action === 'close') {
    if (state.orders.some(order => order.lines.length)) throw new Error('Finish or clear all open bills before closing the shift.');
    shift.expected = drawerTotal(state, shift);
    shift.counted = amount;
    shift.closedAt = now;
    return;
  }
  if ((action !== 'in' && action !== 'out') || amount === 0 || !reason.trim()) throw new Error('Enter a cash movement and reason.');
  shift.movements.unshift({ amount:action === 'out' ? -amount : amount, reason:reason.trim(), createdAt:now });
}
