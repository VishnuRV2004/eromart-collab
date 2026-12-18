const deductionAccounts={advance:'Staff advances receivable',pf:'PF payable',esi:'ESI payable',pt:'Professional tax payable',tds:'TDS payable',other:'Salary deductions payable'};

export function payrollDeductionLines(deductions) {
  const rows=Object.entries(deductions).filter(([,amount])=>amount);
  return [{account:'Wages payable',debit:rows.reduce((n,[,amount])=>n+amount,0),credit:0},
    ...rows.map(([key,amount])=>({account:deductionAccounts[key],debit:0,credit:amount}))];
}
export const payrollPaymentAccount=method=>method==='Cash'?'Cash':method==='UPI'?'Payment clearing':'Bank';

export function applyPayrollWork(state,command,recordExpense) {
  if((state.payrollPostingIds??=[]).includes(command.id))return;
  if(command.event==='approve') {
    if(command.gross)recordExpense(state,{id:command.id+'-expense',payroll:command.run,category:'Payroll wages',location:command.kitchen,
      from:command.month+'-01',to:new Date(Date.UTC(Number(command.month.slice(0,4)),Number(command.month.slice(5)),0)).toISOString().slice(0,10),value:command.gross});
    (state.payrollWithholdings??=[]).push({id:command.id,run:command.run,kitchen:command.kitchen,createdAt:command.createdAt,deductions:command.deductions});
  } else if(command.event==='pay') {
    (state.payrollPayouts??=[]).push({...command,gross:command.net,reference:command.reference||command.employeeId});
  } else throw new Error('Unknown payroll posting.');
  state.payrollPostingIds.push(command.id);
}
