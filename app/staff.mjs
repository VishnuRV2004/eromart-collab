export const staffRoles=['Cashier','Manager'];
const managerPages=['Menu','Settings','Bakery'];
const tries=5, waitMs=60000;

const hex=bytes=>[...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
const clean=value=>String(value ?? '').toUpperCase().replace(/[^0-9A-Z]/g,'');

// Slows guessing from a copy of the data. A short PIN is still no defence against someone who can open the browser's storage.
export async function hashSecret(value,salt=hex(crypto.getRandomValues(new Uint8Array(16)))) {
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(clean(value)),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:210000},key,256);
  return {salt,hash:hex(bits)};
}
export const matches=async (secret,value)=>Boolean(secret) && (await hashSecret(value,secret.salt)).hash===secret.hash;

export async function hashPin(pin) {
  if (!/^\d{4,8}$/.test(pin)) throw new Error('Enter a PIN with 4 to 8 digits.');
  return hashSecret(pin);
}

// Replaces a forgotten manager PIN. Letters and digits that look alike are left out.
export function newRecoveryCode() {
  const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint8Array(12))].map(byte=>letters[byte%32]).join('').replace(/(.{4})(?=.)/g,'$1-');
}

export const isManager=member=>member?.role==='Manager' && member.active;
export const activeStaff=state=>state.staff.filter(member=>member.active);
export const canOpenPage=(state,member,page)=>!state.staff.length || isManager(member) || !managerPages.includes(page);

export function saveStaff(state,{name,role,active=true,secret},id) {
  const member=id?state.staff.find(row=>row.id===id):{id:crypto.randomUUID()};
  name=name.trim();
  if (!member) throw new Error('Choose a staff member.');
  if (!name || name.length>40) throw new Error('Enter a name up to 40 characters.');
  if (!staffRoles.includes(role)) throw new Error('Choose a role.');
  if (state.staff.some(row=>row!==member && row.name.toLowerCase()===name.toLowerCase())) throw new Error('This name is already used.');
  if (!id && !secret) throw new Error('Enter a PIN with 4 to 8 digits.');
  Object.assign(member,{name,role,active});
  if (secret) Object.assign(member,{secret,failed:0,waitUntil:0});
  if (!id) state.staff.push(member);
  if (!state.staff.some(isManager)) throw new Error('Keep at least one active manager.');
  return member;
}

export function assertCanTry(member,now=Date.now()) {
  if (member.waitUntil>now) throw new Error('Too many wrong PINs. Try again in '+Math.ceil((member.waitUntil-now)/1000)+' seconds.');
}
export function recordTry(member,correct,now=Date.now()) {
  const failed=correct?0:(member.failed ?? 0)+1;
  return {...member,failed:failed%tries,waitUntil:failed===tries?now+waitMs:0};
}

const discounts=state=>state.orders.filter(order=>!order.external).reduce((total,order)=>total+(order.discount ?? 0),0);
const added=(before,after)=>{ const ids=new Set(before.map(row=>row.id)); return after.filter(row=>!ids.has(row.id)); };

// Compares the register before and after a change, so every screen and shortcut follows the same rules.
export function sensitiveChanges(before,after) {
  const changes=[];
  const note=(action,reference='',value=0)=>changes.push({action,reference,value});
  const connection=state=>Object.fromEntries(['server','key','branchId','terminal','location'].map(key=>[key,state.online?.[key]]));
  if(JSON.stringify(connection(before))!==JSON.stringify(connection(after)))note('Settings changed','Online branch connection');
  if(JSON.stringify(before.bakePlans)!==JSON.stringify(after.bakePlans)||JSON.stringify(before.deliveries)!==JSON.stringify(after.deliveries))note('Settings changed','Bakery planning');
  // Merging tables moves discounts between bills, so only a higher total is a new discount.
  const discount=discounts(after)-discounts(before);
  if (discount>0) {
    const order=after.orders.find(row=>(row.discount ?? 0)>(before.orders.find(old=>old.id===row.id)?.discount ?? 0));
    note('Discount',order.table ?? 'Bill '+order.number,discount);
  }
  for (const refund of added(before.refunds,after.refunds)) note('Refund',refund.receiptId,refund.total);
  for(const receipt of after.receipts) for(const edit of added(before.receipts.find(row=>row.id===receipt.id)?.edits ?? [],receipt.edits ?? [])) {
    note('Receipt edited',receipt.id+' · '+edit.reason,edit.additionalTotal+edit.refundTotal+(edit.paymentChange?.collected ?? 0));
  }
  const tickets=new Map(before.tickets.map(ticket=>[ticket.id,ticket]));
  for (const ticket of after.tickets) {
    const old=tickets.get(ticket.id);
    if (!old && ticket.kind==='Cancellation') note('Item cancelled',ticket.id+' · '+ticket.lines.map(line=>line.qty+' × '+line.name).join(', '));
    else if (old && old.status!=='Cancelled' && ticket.status==='Cancelled') note('Kitchen ticket cancelled',ticket.id);
  }
  const cakes=new Map(before.cakeOrders.map(order=>[order.id,order]));
  for (const order of after.cakeOrders) if (order.status==='Cancelled' && cakes.get(order.id)?.status!=='Cancelled') note('Cake order cancelled',order.number);
  const menu=new Map(before.menu.map(item=>[item.id,item]));
  for (const item of after.menu) {
    const old=menu.get(item.id);
    if (!old) note('Menu item added',item.name,item.price);
    else if (old.price!==item.price || old.taxBasisPoints!==item.taxBasisPoints) note('Menu price or tax changed',item.name,item.price);
  }
  for(const previous of before.cakeOrders){
    const next=after.cakeOrders.find(row=>row.id===previous.id);
    if(next&&(next.price!==previous.price||next.weight!==previous.weight))note('Cake price or weight changed',next.number,next.price);
  }
  for(const customer of after.customers){
    const previous=before.customers.find(row=>row.id===customer.id);
    if((previous?.limit ?? 0)!==customer.limit)note('Credit limit changed',customer.name,customer.limit);
  }
  for(const previous of before.orders){
    const next=after.orders.find(row=>row.id===previous.id);
    if(next&&(next.taxBasisPoints!==previous.taxBasisPoints||next.untaxed!==previous.untaxed||next.billingTaxOverride!==previous.billingTaxOverride))note('Bill tax changed','Bill '+previous.number,next.taxBasisPoints??0);
    for(const line of previous.lines){const updated=next?.lines.find(row=>row.id===line.id);
      if(updated&&updated.price!==line.price)note('Bill price changed',line.name,updated.price);
    }
  }
  const layout=data=>({sections:data.dining?.sections,tables:data.dining?.tables.map(({id,name,seats,section,x,y,shape})=>({id,name,seats,section,x,y,shape}))});
  if(JSON.stringify(layout(before))!==JSON.stringify(layout(after)))note('Settings changed','Table layout');
  for (const [key,label] of [['combos','Meal combos'],['categories','Menu categories'],['taxOff','Tax switch'],['taxBasisPoints','Tax rate'],['gst','GST details'],['receiptSettings','Receipt settings'],['registerPreferences','Register preferences'],['staff','Staff list'],['recovery','Recovery code']]) {
    if (JSON.stringify(before[key])!==JSON.stringify(after[key])) note('Settings changed',label);
  }
  return changes;
}

// Records who did the work, by name, so history survives later changes to the staff list.
export function recordStaff(before,after,member,approver,changes,now=new Date()) {
  if (!member) return;
  for (const key of ['receipts','refunds','advances','collections','closings']) for (const row of added(before[key] ?? [],after[key] ?? [])) row.staff=member.name;
  for(const receipt of after.receipts) for(const edit of added(before.receipts.find(row=>row.id===receipt.id)?.edits ?? [],receipt.edits ?? [])) edit.staff=member.name;
  const shifts=new Map(before.shifts.map(shift=>[shift.id,shift]));
  for (const shift of after.shifts) {
    const old=shifts.get(shift.id);
    if (!old) shift.openedBy=member.name;
    else if (shift.closedAt && !old.closedAt) shift.closedBy=member.name;
  }
  for (const change of changes) after.approvals.unshift({id:crypto.randomUUID(),...change,staff:member.name,approvedBy:(approver ?? member).name,createdAt:now.toISOString()});
}

export function staffSales(receipts,refunds) {
  const rows=new Map();
  const row=name=>{ if (!rows.has(name)) rows.set(name,{name,bills:0,sales:0,discounts:0,refunds:0}); return rows.get(name); };
  for (const receipt of receipts) {
    const entry=row(receipt.staff ?? '');
    entry.bills++; entry.sales+=receipt.total; entry.discounts+=receipt.discount ?? 0;
  }
  for (const refund of refunds) row(refund.staff ?? '').refunds+=refund.total;
  return [...rows.values()].sort((a,b)=>b.sales-a.sales);
}
