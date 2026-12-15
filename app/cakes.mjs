import {amount,settle,tenders} from './pos.mjs';
import {mainKitchen} from './kitchen.mjs';
import {taxFields} from './gst.mjs';

const total=rows=>rows.reduce((value,row)=>value+row.total,0);
export const cakeTotal=order=>amount({lines:[{price:order.price,qty:1}],taxBasisPoints:order.taxBasisPoints,untaxed:order.untaxed,gst:order.gst},0).total;
const payments=(state,order)=>state.advances.filter(row=>row.orderId===order.id && row.kind!=='Kept');
export const cakePaid=(state,order)=>total(payments(state,order));
export const cakeDue=(state,order)=>isOpenCake(order)?cakeTotal(order)-cakePaid(state,order):0;
export const isOpenCake=order=>!['Collected','Cancelled'].includes(order.status);
const cakeTicket=(state,order)=>state.tickets.find(ticket=>ticket.id===order.ticketId);

// Kitchen progress comes from the ticket, so the two screens cannot disagree.
export function cakeStatus(state,order) {
  if (!isOpenCake(order)) return order.status;
  const status=cakeTicket(state,order)?.status;
  return {New:'In kitchen',Preparing:'In kitchen',Ready:'Ready',Served:'Ready',Cancelled:'Kitchen cancelled'}[status] ?? 'Booked';
}

function openCake(state,id) {
  const order=state.cakeOrders.find(row=>row.id===id);
  if (!order) throw new Error('This cake order is unavailable.');
  if (!isOpenCake(order)) throw new Error('This cake order is already '+order.status.toLowerCase()+'.');
  return order;
}

function record(state,order,kind,method,value,operationId) {
  const count=state.advances.filter(row=>row.orderId===order.id).reduce((value,row)=>Math.max(value,Number(row.id.split('-').at(-1))||0),0);
  const entry={id:order.number+'-'+(count+1),orderId:order.id,kind,method,total:value,operationId,
    shiftId:state.shifts.find(shift=>!shift.closedAt)?.id,createdAt:new Date().toISOString()};
  state.advances.unshift(entry);
  return entry;
}

function ticketDetails(order) {
  return {dueAt:new Date(order.pickupAt).toISOString(),
    note:['Cake order '+order.number,'Pickup '+order.pickupAt.replace('T',' '),order.message&&'Message: '+order.message,order.notes].filter(Boolean).join(' · '),
    lines:[{name:order.name,qty:1,category:'Cakes',modifier:[order.weight/1000+' kg',order.flavour,order.eggless?'Eggless':'With egg'].filter(Boolean).join(', ')}]};
}

export function saveCakeOrder(state,fields,{id,advance=0,method,operationId}={},now=new Date()) {
  const existing=!id && operationId && state.cakeOrders.find(row=>row.operationId===operationId);
  if (existing) return existing;
  if (!id && operationId && state.advances.some(row=>row.operationId===operationId)) throw new Error('This payment request was already used for a different advance.');
  const nextNumber=state.cakeOrders.reduce((value,row)=>Math.max(value,Number(row.number?.match(/^A(\d+)$/)?.[1])||0),0)+1;
  if (!Number.isSafeInteger(nextNumber)) throw new Error('The cake order numbering is invalid.');
  const order=id?openCake(state,id):{id:crypto.randomUUID(),number:'A'+String(nextNumber).padStart(5,'0'),operationId,
    status:'Open',taxBasisPoints:state.taxBasisPoints,createdAt:now.toISOString(),...taxFields(state)};
  const values={customerName:(fields.customerName ?? '').trim(),phone:(fields.phone ?? '').trim(),pickupAt:fields.pickupAt,name:(fields.name ?? '').trim(),
    flavour:(fields.flavour ?? '').trim(),weight:fields.weight,eggless:Boolean(fields.eggless),message:(fields.message ?? '').trim(),notes:(fields.notes ?? '').trim(),price:fields.price,
    hsn:(fields.hsn ?? order.hsn ?? '').trim(),taxBasisPoints:fields.taxBasisPoints ?? order.taxBasisPoints};
  if (!values.customerName || !/\d{6}/.test(values.phone.replace(/\D/g,''))) throw new Error('Enter the customer name and phone number.');
  if (!values.name) throw new Error('Enter the cake name.');
  const pickup=new Date(values.pickupAt);
  const parts=typeof values.pickupAt==='string'?values.pickupAt.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)?.slice(1).map(Number):undefined;
  if (!parts || Number.isNaN(pickup.getTime()) ||
    [pickup.getFullYear(),pickup.getMonth()+1,pickup.getDate(),pickup.getHours(),pickup.getMinutes()].some((value,index)=>value!==parts[index])) {
    throw new Error('Choose a valid pickup date and time.');
  }
  if (values.pickupAt!==order.pickupAt && new Date(values.pickupAt)<=now) throw new Error('Choose a pickup time in the future.');
  if (!Number.isSafeInteger(values.weight) || values.weight<1 || values.weight>100000) throw new Error('Enter a weight up to 100 kg.');
  if (!Number.isSafeInteger(values.price) || values.price<1 || values.price>999999900) throw new Error('Enter a cake price up to ₹99,99,999.');
  if (values.hsn && !/^\d{4,8}$/.test(values.hsn)) throw new Error('Enter an HSN code with 4 to 8 digits.');
  const quoted=cakeTotal({...order,...values});
  if (!Number.isSafeInteger(quoted) || quoted<1) throw new Error('The cake total is invalid. Check the price and tax rate.');
  if (quoted<(id?cakePaid(state,order):0)) throw new Error('The price cannot be lower than the advance already paid.');
  if (!Number.isSafeInteger(advance) || advance<0 || advance>quoted || (advance&&!tenders.includes(method))) {
    throw new Error('Choose a payment method and enter an advance within the cake total.');
  }
  if (id&&advance) throw new Error('Use Take advance to record another payment.');
  const ticket=cakeTicket(state,order);
  const changed=id && ['name','weight','flavour','eggless','message','notes'].some(key=>order[key]!==values[key]);
  if (ticket && changed && ['Preparing','Ready','Served'].includes(ticket.status)) {
    (ticket.revisions ??= []).push({at:now.toISOString(),status:ticket.status,startedAt:ticket.startedAt,readyAt:ticket.readyAt,servedAt:ticket.servedAt,
      note:ticket.note,lines:structuredClone(ticket.lines)});
    ticket.status='New';
    for (const key of ['startedAt','readyAt','servedAt','handoffAt']) delete ticket[key];
    ticket.lines.forEach(line=>{delete line.done;});
  }
  Object.assign(order,values);
  if (!id) {
    state.cakeOrders.unshift(order);
    if (advance) takeAdvance(state,order.id,method,advance,operationId);
  }
  if (ticket && ['New','Preparing','Ready','Served'].includes(ticket.status)) {
    const details=ticketDetails(order);
    Object.assign(ticket,{dueAt:details.dueAt,note:details.note});
    Object.assign(ticket.lines[0],details.lines[0]);
  }
  return order;
}

export function takeAdvance(state,id,method,value,operationId) {
  const existing=operationId && state.advances.find(row=>row.operationId===operationId);
  if (existing) {
    if (existing.orderId!==id || existing.kind!=='Advance' || existing.method!==method || existing.total!==value) {
      throw new Error('This payment request was already used for a different advance.');
    }
    return existing;
  }
  const order=openCake(state,id);
  if (!tenders.includes(method) || !Number.isSafeInteger(value) || value<1 || value>cakeDue(state,order)) {
    throw new Error('Choose a payment method and enter an amount within the cake total.');
  }
  return record(state,order,'Advance',method,value,operationId);
}

export function sendCake(state,id) {
  const order=openCake(state,id);
  if (!['Booked','Kitchen cancelled'].includes(cakeStatus(state,order))) throw new Error('This cake is already with the kitchen.');
  const ticket={id:'K'+String(state.nextTicket++).padStart(4,'0'),orderId:order.id,mode:'Pickup',table:null,location:mainKitchen,
    ...ticketDetails(order),status:'New',createdAt:new Date().toISOString()};
  state.tickets.unshift(ticket);
  order.ticketId=ticket.id;
  return ticket;
}

export function collectCake(state,id,method,received) {
  const order=openCake(state,id);
  if (cakeTicket(state,order)?.status==='Cancelled') throw new Error('The kitchen ticket was cancelled. Send the cake to the kitchen again before collection.');
  if (cakeDue(state,order) && !tenders.includes(method)) throw new Error('Choose cash, card or UPI for the balance.');
  const advances=tenders.map(name=>({method:name,amount:total(payments(state,order).filter(row=>row.method===name))})).filter(row=>row.amount);
  const receipt=settle(state,{id:order.id,mode:'Pickup',table:null,taxBasisPoints:order.taxBasisPoints,untaxed:order.untaxed,gst:order.gst,advances,
    lines:[{id:'cake-'+order.number,name:order.name+' · '+order.weight/1000+' kg',price:order.price,qty:1,sent:1,category:'Cakes',hsn:order.hsn}]},cakeDue(state,order)?method:'Cash',received);
  Object.assign(receipt,{customerName:order.customerName,customerPhone:order.phone,cakeOrderNumber:order.number,
    cakeDetails:{flavour:order.flavour,eggless:order.eggless,message:order.message}});
  order.status='Collected';
  order.receiptId=receipt.id;
  const ticket=cakeTicket(state,order);
  if (ticket && ['New','Preparing','Ready'].includes(ticket.status)) Object.assign(ticket,{status:'Served',servedAt:receipt.createdAt});
  return receipt;
}

export function cancelCake(state,id,reason,refund,method) {
  const order=openCake(state,id), paid=cakePaid(state,order);
  if (!reason.trim()) throw new Error('Enter a reason for the cancellation.');
  if (!Number.isSafeInteger(refund) || refund<0 || refund>paid || (refund && !tenders.includes(method))) throw new Error('Enter a refund within the advance paid.');
  if (refund) record(state,order,'Refund',method,-refund);
  // Money the shop keeps leaves the advance balance and becomes income.
  if (paid-refund) record(state,order,'Kept','Advance',refund-paid);
  Object.assign(order,{status:'Cancelled',cancelledAt:new Date().toISOString(),cancellationReason:reason.trim()});
  const ticket=cakeTicket(state,order);
  if (ticket && ['New','Preparing','Ready'].includes(ticket.status)) {
    Object.assign(ticket,{status:'Cancelled',cancelledAt:order.cancelledAt,cancellationReason:reason.trim()});
  }
  return order;
}
