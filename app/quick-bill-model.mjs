import {initialState,amount,saveCustomer,assignCustomer,adjustStock,tenders} from './pos.mjs';
import {newBillingOrder,addBillingItem,payBillingOrder} from './billing-model.mjs';
import {normalizeState} from './backup.mjs';

export const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=(value,max,label,required=false)=>{
  if(typeof value!=='string'||value.length>max||required&&!value.trim())throw Error(`Enter ${label}${required?'':' within '+max+' characters'}.`);
  return value.trim();
};

export function createQuickRegister(business) {
  const state=initialState([]);
  state.kitchen.locations[0].name='Main stock';
  state.subscription={plan:'quick-bill'};
  state.receiptSettings={name:text(business,100,'your business name',true),address:'',footer:'Thank you! See you again.',paper:'80 mm',hsn:false,logo:'',mobile:'',showMobile:false,fssai:'',showFssai:false,showPayments:false};
  return normalizeState(state);
}

export function createSampleRegister(menu,now=new Date()) {
  const state=createQuickRegister('The Daily Bake');
  state.menu=structuredClone(menu);
  state.demoSeeded=true;
  state.sampleCatalogVersion=2;
  state.sampleCreditDefaultsVersion=1;
  for(const product of state.menu)if(!product.id.startsWith('SR')&&Number.isSafeInteger(product.stock))product.stock=Math.max(40,product.stock);
  const customers=[['Arun Kumar','9876500101'],['Meena R','9876500102'],['Priya S','9876500103'],['Rahul N','9876500104']].map(([name,phone])=>saveCustomer(state,{name,phone,limit:null}));
  for(let i=17;i>=0;i--) {
    const order=newBillingOrder(state);
    const products=state.menu.filter(p=>p.active&&(p.stock===undefined||p.stock>2));
    addBillingItem(state,order.id,products[i%products.length].id);
    addBillingItem(state,order.id,products[(i+3)%products.length].id);
    if(i%3===0)assignCustomer(state,order,customers[i%customers.length].id);
    const total=amount(order,state.taxBasisPoints).total;
    const receipt=payBillingOrder(state,order.id,{method:tenders[i%tenders.length],received:(total/100).toFixed(2),expectedTotal:total});
    const date=new Date(now);date.setDate(date.getDate()-Math.floor(i/3));date.setHours(9+i%8,10+i%45,0,0);
    receipt.createdAt=date.toISOString();
  }
  const tracked=state.menu.find(product=>Number.isSafeInteger(product.stock));
  if(tracked)adjustStock(state,tracked.id,'count',4,'Sample stock check');
  return state;
}
export function expandSampleCatalog(state,menu) {
  if(!state.demoSeeded)return state;
  if(!state.sampleCreditDefaultsVersion){
    const samplePhones=new Set(['9876500101','9876500102','9876500103','9876500104']);
    for(const customer of state.customers)if(customer.limit===0&&samplePhones.has(customer.phone))customer.limit=null;
    state.sampleCreditDefaultsVersion=1;
  }
  if(state.kitchen?.locations?.[0]?.name==='Main kitchen')state.kitchen.locations[0].name='Main stock';
  if(state.sampleCatalogVersion>=2)return state;
  const ids=new Set(state.menu.map(product=>product.id));
  for(const product of menu)if(product.id.startsWith('SR')&&!ids.has(product.id))state.menu.push(structuredClone(product));
  state.sampleCatalogVersion=2;
  return state;
}
