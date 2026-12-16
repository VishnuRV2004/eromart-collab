import {amount} from './app/pos.mjs';
import {recipeDemand} from './app/kitchen.mjs';

export const validId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(value);
export const whole=value=>Number.isSafeInteger(value)&&value>=0;
export const clean=(value,max=200)=>String(value ?? '').trim().slice(0,max);
export function demand(catalog,lines){
  const needs=new Map();
  for(const line of lines){
    const item=catalog.items.find(row=>row.id===line.id);if(!item)continue;
    const parts=item.recipe?recipeDemand(item.recipe,line.qty):item.tracked?[{id:item.id,qty:line.qty}]:[];
    for(const part of parts)needs.set(part.id,(needs.get(part.id) ?? 0)+part.qty);
  }
  return needs;
}
export function quoteOnline(data,branch,input,now=new Date()){
  const catalog=branch.catalog;
  if(!branch.active||!branch.accepting||!catalog||now-new Date(branch.publishedAt)>15*60000)throw new Error('This branch is not accepting new orders right now.');
  if(!['Pickup','Delivery'].includes(input.mode))throw new Error('Choose pickup or delivery.');
  if(!Array.isArray(input.items)||!input.items.length||input.items.length>50||new Set(input.items.map(row=>row.id)).size!==input.items.length)throw new Error('Choose one or more menu items.');
  const lines=input.items.map(row=>{
    const item=catalog.items.find(item=>item.id===row.id);
    if(!item||!whole(row.qty)||!row.qty||row.qty>99)throw new Error('An item or quantity is unavailable.');
    return {id:item.id,name:item.name,category:item.category,hsn:item.hsn,price:item.price,qty:row.qty,taxBasisPoints:item.taxBasisPoints};
  });
  const held=data.orders.filter(row=>row.branchId===branch.id&&!['Rejected','Cancelled','Completed'].includes(row.status));
  const all=[...held.flatMap(row=>catalog.reservations?.find(local=>local.id===row.id)?.lines ?? row.quote.lines),...lines];
  for(const item of catalog.items){const qty=all.filter(row=>row.id===item.id).reduce((sum,row)=>sum+row.qty,0);if(item.stock!==null&&qty>item.stock)throw new Error(item.name+' is no longer available in that quantity.');}
  for(const [id,qty] of demand(catalog,all))if(qty>(catalog.resources.find(row=>row.id===id)?.qty ?? 0))throw new Error('Ingredients for this order have sold out. Choose another item.');
  const subtotal=lines.reduce((sum,row)=>sum+row.price*row.qty,0);let delivery=0;
  if(input.mode==='Delivery'){
    if(!/^\d{6}$/.test(input.postcode ?? ''))throw new Error('Enter a six-digit delivery PIN code.');
    const zone=branch.zones.find(row=>row.postcodes.includes(input.postcode));
    if(!zone)throw new Error('Delivery is not available to this PIN code.');
    if(subtotal<zone.minimum)throw new Error('Delivery needs a food order of at least ₹'+(zone.minimum/100).toFixed(2)+'.');
    delivery=zone.fee;
    if(delivery)lines.push({id:'__delivery__',name:'Delivery charge',category:'Delivery',price:delivery,qty:1,taxBasisPoints:catalog.taxBasisPoints,service:true});
  }
  let discount=0,coupon;
  if(clean(input.coupon)){
    coupon=branch.coupons.find(row=>row.code===clean(input.coupon).toUpperCase());
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(now);
    const used=data.orders.filter(row=>row.branchId===branch.id&&row.coupon===coupon?.code&&!['Rejected','Cancelled'].includes(row.status)).length;
    if(!coupon||!coupon.active||coupon.from&&today<coupon.from||coupon.to&&today>coupon.to||subtotal<coupon.minimum||coupon.limit&&used>=coupon.limit)throw new Error('This coupon is unavailable for the order.');
    discount=coupon.type==='percent'?Math.round((subtotal+delivery)*coupon.value/10000):coupon.value;
    discount=Math.min(discount,subtotal+delivery,coupon.maximum || Number.MAX_SAFE_INTEGER);
  }
  const order={lines,discount,taxBasisPoints:catalog.taxBasisPoints,untaxed:catalog.untaxed,gst:catalog.gst};
  return {...order,...amount(order,catalog.taxBasisPoints),delivery,coupon:coupon?.code};
}

export function reserveTable(data,branch,{at,guests},now=new Date()){
  const time=new Date(at),start=time.getTime(),end=start+90*60000;
  if(!Number.isFinite(start)||start<now.getTime()+15*60000||start>now.getTime()+90*86400000||!Number.isInteger(guests)||guests<1||guests>40)throw new Error('Choose a time at least 15 minutes ahead, within 90 days, and a party of 1–40.');
  const occupied=data.bookings.filter(row=>row.branchId===branch.id&&!['Rejected','Cancelled','Seated'].includes(row.status)&&new Date(row.at).getTime()<end&&new Date(row.at).getTime()+90*60000>start).map(row=>row.tableId);
  const table=branch.catalog?.tables.filter(row=>row.seats>=guests&&!occupied.includes(row.id)&&(!row.busy||start>now.getTime()+90*60000)).sort((a,b)=>a.seats-b.seats)[0];
  if(!table)throw new Error('No suitable table is available at that time.');
  return table.id;
}
