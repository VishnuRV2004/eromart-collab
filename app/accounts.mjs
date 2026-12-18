import { receiptTenders, receiptPaymentChanges, advanceTicket } from './pos.mjs';
import { mainKitchen, stockPosition, findStock, requestStockCount, recordExpense } from './kitchen.mjs';
import {applyPayrollWork,payrollDeductionLines,payrollPaymentAccount} from './payroll-ledger.mjs';

const settleAccount=method=>method==='Cash'?'Cash':method==='Credit'?'Customer receivables':method==='Advance'?'Customer advances':'Payment clearing';

export function accountingJournal(state) {
  const entries=[];
  const debit=(account,amount)=>({account,debit:amount,credit:0});
  const credit=(account,amount)=>({account,debit:0,credit:amount});
  function post(id,date,kitchen,summary,lines) {
    const posted=lines.filter(row=>row.debit||row.credit);
    if (!posted.length) return;
    if (posted.some(row=>!Number.isSafeInteger(row.debit)||!Number.isSafeInteger(row.credit)||row.debit<0||row.credit<0)||
      posted.reduce((balance,row)=>balance+row.debit-row.credit,0)!==0) throw new Error('Unbalanced journal source '+id+'.');
    entries.push({id,date,kitchen:kitchen ?? mainKitchen,summary,lines:posted});
  }
  const sales=new Map(state.receipts.map(sale=>[sale.id,sale]));
  for(const correction of receiptPaymentChanges(state)) post(correction.id,correction.createdAt,correction.location,'Payment correction '+correction.receiptId,
    correction.tenders.map(row=>row.amount>0?debit(settleAccount(row.method),row.amount):credit(settleAccount(row.method),-row.amount)));
  for (const sale of state.receipts) post(sale.id,sale.createdAt,sale.location,'Sale',[
    ...receiptTenders(sale).map(row=>debit(settleAccount(row.method),row.amount)),
    credit('Sales',sale.total-sale.tax),credit('Sales tax payable',sale.tax)
  ]);
  for (const refund of state.refunds) post(refund.id,refund.createdAt,sales.get(refund.receiptId)?.location,'Refund '+refund.receiptId,[
    debit('Sales returns',refund.total-refund.tax),debit('Sales tax payable',refund.tax),
    ...receiptTenders(refund).map(row=>credit(settleAccount(row.method),row.amount))
  ]);
  for (const collection of state.collections) post(collection.id,collection.createdAt,sales.get(collection.receiptId)?.location,'Credit collection '+collection.receiptId,[
    debit(settleAccount(collection.method),collection.total),credit('Customer receivables',collection.total)
  ]);
  for (const advance of state.advances ?? []) {
    const value=Math.abs(advance.total), account=advance.kind==='Kept'?'Cancelled order income':settleAccount(advance.method);
    post(advance.id,advance.createdAt,mainKitchen,'Cake order '+advance.kind.toLowerCase()+' '+advance.id,advance.total>0?
      [debit(account,value),credit('Customer advances',value)]:[debit('Customer advances',value),credit(account,value)]);
  }
  for (const move of state.stockMovements) {
    if (!move.valueDelta||move.reason==='Preparation cost reclassified') continue;
    const value=Math.abs(move.valueDelta);
    const other=move.reason==='Prepared waste'?'Cost of goods sold':
      move.reason==='Purchase receipt'||move.reason==='Stock received'||move.reason==='Supplier return'?'Supplier payables':
      move.reason.startsWith('Transfer')?'Stock in transit':
      move.reason.startsWith('Production')?'Production work in progress':
      move.consumption?'Cost of goods sold':move.loss?'Inventory loss':'Inventory adjustments';
    const inventory=move.reason==='Prepared waste'?'Inventory loss':'Inventory';
    const accounts=move.reason==='Prepared waste'?[inventory,other]:
      move.valueDelta>0?[inventory,other]:[other,inventory];
    post(move.id,move.createdAt,move.location,move.reason+' · '+move.reference,
      [debit(accounts[0],value),credit(accounts[1],value)]);
  }
  for (const expense of state.kitchen.expenses) post(expense.id,expense.from,expense.location,
    expense.payroll?'Payroll '+expense.payroll:'Expense · '+expense.category,[
      debit(expense.payroll?'Wages expense':'Operating expenses',expense.value),
      credit(expense.payroll?'Wages payable':'Expense payables',expense.value)
    ]);
  for(const row of state.payrollWithholdings??[])post(row.id,row.createdAt,row.kitchen,'Payroll deductions · '+row.run,payrollDeductionLines(row.deductions));
  for (const payout of state.payrollPayouts ?? []) post(payout.id,payout.createdAt,payout.kitchen,'Payroll payout · '+payout.reference,
    [debit('Wages payable',payout.gross),credit(payrollPaymentAccount(payout.method),payout.gross)]);
  return entries;
}

export function kitchenWorkspaces(state) {
  const sales=new Map(state.receipts.map(row=>[row.orderId,row]));
  const orders=new Map(state.orders.map(row=>[row.id,row]));
  return state.kitchen.locations.map(location=>({id:location.id,name:location.name,
    tickets:state.tickets.filter(ticket=>['New','Preparing','Ready'].includes(ticket.status)&&(ticket.location ?? orders.get(ticket.orderId)?.location ??
      sales.get(ticket.orderId)?.location ?? mainKitchen)===location.id).map(({id,status,kind,table,mode,dueAt,note,lines})=>
      ({id,status,kind,table,mode,dueAt,note,items:lines.map(({name,qty,cancelled,modifier})=>({name,qty,cancelled,modifier}))})),
    stock:[...state.ingredients,...state.menu.filter(item=>Number.isSafeInteger(item.stock)&&(!item.recipe?.length||item.productionOutput))]
      .map(item=>({id:item.id,name:item.name,unit:item.unit ?? 'pcs',quantity:stockPosition(item,location.id).qty}))
  }));
}

export function applyRegisterWork(state,command) {
  if (!state.kitchen.locations.some(row=>row.id===command.kitchen)) throw new Error('Kitchen assignment is unavailable on this register.');
  if(command.kind==='payroll-workspace') {applyPayrollWork(state,command,recordExpense);return 'Payroll posted to register.';}
  if (command.kind==='payroll') {
    for (const row of command.expenses) {
      if (!row.amount) continue;
      recordExpense(state,{id:command.run+':'+row.date,payroll:command.run,category:'Payroll wages',
        location:command.kitchen,from:row.date,to:row.date,value:row.amount});
    }
  } else if (command.kind==='payroll-paid') {
    const payouts=state.payrollPayouts ??= [];
    if (!payouts.some(row=>row.id===command.id)) payouts.push(command);
  } else if (command.kind==='ticket') {
    const ticket=state.tickets.find(row=>row.id===command.target);
    const location=ticket?.location ?? state.orders.find(row=>row.id===ticket?.orderId)?.location ??
      state.receipts.find(row=>row.orderId===ticket?.orderId)?.location ?? mainKitchen;
    if (!ticket||location!==command.kitchen||ticket.status!==command.expected) throw new Error('The ticket changed before it could be applied.');
    advanceTicket(state,ticket.id);
    (ticket.audit ??= []).push({actor:command.actor,status:ticket.status,at:new Date().toISOString()});
  } else if (command.kind==='count') {
    const item=findStock(state,command.target);
    if (!item||stockPosition(item,command.kitchen).qty!==command.expected) throw new Error('Stock moved after this count. Refresh and submit a new count.');
    const awaiting=requestStockCount(state,{id:command.id,productId:command.target,location:command.kitchen,actual:command.quantity,
      reason:command.actor+': '+command.reason});
    return awaiting?'Count queued for owner approval.':'Physical count posted.';
  } else throw new Error('Unknown register work item.');
  return 'Posted to register.';
}
