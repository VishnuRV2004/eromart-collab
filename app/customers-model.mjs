import {saveCustomer,creditDue,collectCredit,receiptTenders,collectionMethods} from './pos.mjs';
import {checkGstin} from './gst.mjs';
import {indianMobile} from './mobile-number.mjs';

export const customerGroups=['Retail','Regular','Business'];
const sum=(rows,key)=>rows.reduce((n,row)=>n+row[key],0);
export const customerDay=(date=new Date())=>{
  const value=new Date(date);
  return [value.getFullYear(),value.getMonth()+1,value.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
};

function codes(state) {
  const valid=code=>typeof code==='string'&&/^C\d{4,}$/.test(code);
  const used=new Set(state.customers.map(c=>c.code).filter(valid));
  const assigned=new Set(),result=new Map();let next=1;
  for(const customer of state.customers) {
    let code=customer.code;
    if(!valid(code)||assigned.has(code)){while(used.has('C'+String(next).padStart(4,'0')))next++;code='C'+String(next++).padStart(4,'0');used.add(code);}
    assigned.add(code);
    result.set(customer.id,code);
  }
  return result;
}

export function customerDirectory(state) {
  const identifiers=codes(state);
  const receiptIds=new Set(state.receipts.map(row=>row.id));
  return state.customers.map(customer=>{
    const receipts=state.receipts.filter(row=>row.customerId===customer.id);
    const ids=new Set(receipts.map(row=>row.id));
    const payments=state.collections.filter(row=>ids.has(row.receiptId)||(!receiptIds.has(row.receiptId)&&row.customerId===customer.id));
    const refunds=state.refunds.filter(row=>ids.has(row.receiptId));
    const orders=receipts.map(row=>({id:row.id,date:customerDay(row.createdAt),createdAt:row.createdAt,total:row.total,
      credit:sum(receiptTenders(row).filter(tender=>tender.method==='Credit'),'amount'),due:creditDue(state,row),method:row.method,type:row.mode+(row.table?' · '+row.table:'')}));
    const events=[
      ...receipts.filter(row=>receiptTenders(row).some(tender=>tender.method==='Credit')).map(row=>({id:row.id,receiptId:row.id,date:row.createdAt,desc:'Credit sale',debit:sum(receiptTenders(row).filter(tender=>tender.method==='Credit'),'amount'),credit:0,rank:0})),
      ...payments.map(row=>({id:row.id,receiptId:row.receiptId,date:row.createdAt,desc:'Collection · '+row.method+(row.reference?' · '+row.reference:''),debit:0,credit:row.total,rank:1})),
      ...refunds.map(row=>({id:row.id,receiptId:row.receiptId,date:row.createdAt,desc:'Credit return',debit:0,
        credit:sum(receiptTenders(row).filter(tender=>tender.method==='Credit'),'amount'),rank:2})).filter(row=>row.credit)
    ].sort((a,b)=>a.date.localeCompare(b.date)||a.rank-b.rank||a.id.localeCompare(b.id));
    let balance=0;
    const ledger=events.map(row=>({...row,date:customerDay(row.date),balance:balance+=row.debit-row.credit}));
    return {...customer,key:customer.id,id:identifiers.get(customer.id),group:customer.group??(customer.limit?'Regular':'Retail'),
      email:customer.email??'',address:customer.address??'',notes:customer.notes??'',orders,ledger,
      outstanding:sum(orders,'due'),payments:payments.map(row=>({...row,date:customerDay(row.createdAt),amount:row.total}))};
  });
}

export function customerCreditRows(customer) {
  return [
    ['Customer ID','Customer','Date','Receipt','Reference','Transaction','Debit (INR)','Credit (INR)','Balance (INR)'],
    ...customer.ledger.map(row=>[customer.id,customer.name,row.date,row.receiptId,row.id,row.desc,
      row.debit/100,row.credit/100,row.balance/100]),
  ];
}

export function saveCustomerProfile(state,fields,id) {
  const current=id?state.customers.find(c=>c.id===id):undefined;
  if(id&&!current)throw new Error('This customer is unavailable.');
  const text=(key,max)=>{const value=String(fields[key]??'').trim();if(value.length>max)throw new Error(key+' is too long.');return value;};
  const name=text('name',80),phone=indianMobile(text('phone',20),'customer mobile number',current?.phone),email=text('email',100),address=text('address',200),notes=text('notes',500);
  if(!name||!phone)throw new Error('Enter a customer name and 10-digit Indian mobile number.');
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Enter a valid email address.');
  if(!customerGroups.includes(fields.group))throw new Error('Choose a valid customer group.');
  if(fields.limit!==null&&(!Number.isSafeInteger(fields.limit)||fields.limit<0||fields.limit>1000000000))throw new Error('Enter a valid credit limit.');
  const identifiers=codes(state);
  const code=current?identifiers.get(id):'C'+String(Math.max(0,...[...identifiers.values()].map(value=>Number(value.slice(1))||0))+1).padStart(4,'0');
  const saved=saveCustomer(state,{name,phone,limit:fields.limit,gstin:fields.gstin===undefined?current?.gstin??'':checkGstin(fields.gstin)},id);
  Object.assign(saved,{code,email,address,notes,group:fields.group});
  return saved;
}

export function collectCustomerPayment(state,id,{amount,method,reference='',operationId}) {
  if(!state.customers.some(c=>c.id===id))throw new Error('This customer is unavailable.');
  if(!Number.isSafeInteger(amount)||amount<=0||!collectionMethods.includes(method))throw new Error('Enter a valid amount and payment method.');
  if(typeof operationId!=='string'||!operationId||operationId.length>160)throw new Error('This collection needs an operation reference.');
  reference=String(reference).trim();
  if(reference.length>100)throw new Error('The payment reference is too long.');
  const prior=state.collections.filter(row=>row.batchId===operationId).reverse();
  if(prior.length){
    if(prior.some(row=>row.customerId!==id||row.method!==method||row.reference!==reference)||sum(prior,'total')!==amount)throw new Error('This operation reference was already used for a different payment.');
    return prior;
  }
  const bills=state.receipts.filter(row=>row.customerId===id&&creditDue(state,row)>0)
    .sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
  if(amount>bills.reduce((n,row)=>n+creditDue(state,row),0))throw new Error('Enter an amount within the outstanding balance.');
  let remaining=amount;const allocations=[];
  for(const bill of bills){const value=Math.min(remaining,creditDue(state,bill));if(value){allocations.push({bill,value});remaining-=value;}}
  return allocations.map(({bill,value})=>Object.assign(collectCredit(state,bill.id,method,value,operationId+':'+bill.id),{batchId:operationId,reference}));
}
