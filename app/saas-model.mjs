// Shared policy for the server and the shipped web/Android register.
export const moduleCatalog=Object.freeze([
  ['Overview','Home'],['Register','Billing'],['Receipts','Transactions'],['Reports','Reports'],
  ['Customers','Customers'],['Stock','Stock'],['Purchases','Purchases'],['Menu','Products'],
  ['ReceiptPrinting','Receipt printing'],['Settings','Settings']
]);
export const coreModules=Object.freeze(['Overview','Receipts','Settings']);
export const offlineHours=24;
export const day=86400000;
export const text=(value,max,label,required=true)=>{
  if(typeof value!=='string'||value.length>max||required&&!value.trim())throw Error('Enter '+label+' (up to '+max+' characters).');
  return value.trim();
};
export function validEmail(value){const email=text(value,160,'a valid email').toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email address.');return email;}
export function modules(value){
  if(!Array.isArray(value)||value.some(id=>!moduleCatalog.some(([known])=>known===id))||coreModules.some(id=>!value.includes(id)))throw Error('Choose supported modules and retain Home, Transactions and Settings.');
  return moduleCatalog.map(([id])=>id).filter(id=>value.includes(id));
}
export function integer(value,min,max,label){if(!Number.isSafeInteger(value)||value<min||value>max)throw Error('Enter '+label+' from '+min+' to '+max+'.');return value;}
export function dateOnly(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value+'T00:00:00Z'))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value)throw Error('Choose a valid calendar date.');
  return value;
}
export function subscriptionPeriod(start,end){
  const startAt=Date.parse(dateOnly(start)+'T00:00:00Z'),endAt=Date.parse(dateOnly(end)+'T00:00:00Z')+day;
  if(endAt<=startAt||endAt-startAt>3660*day)throw Error('Choose an end date on or after the start, within ten years.');
  return {startAt:new Date(startAt).toISOString(),endAt:new Date(endAt).toISOString()};
}
export function planFields(input){
  const id=text(input.id,40,'a plan ID').toLowerCase();if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))throw Error('Choose a plan ID using lowercase letters, numbers and hyphens.');
  if(!['active','draft','archived'].includes(input.status))throw Error('Choose a valid plan status.');
  return {id,name:text(input.name,60,'a plan name'),description:text(input.description??'',250,'a description',false),status:input.status,
    price:integer(input.price,0,100000000,'a price in paise'),durationDays:integer(input.durationDays,1,3660,'the plan duration in days'),
    trialDays:integer(input.trialDays,0,90,'trial days'),modules:modules(input.modules),signup:Boolean(input.signup)};
}
export function tenantFields(input){return {name:text(input.name,80,'the owner name'),business:text(input.business,100,'the business name'),email:validEmail(input.email),phone:text(input.phone??'',30,'a phone number',false),notes:text(input.notes??'',1000,'notes',false)};}
export function entitlement(tenant,plan,now=Date.now()){
  const subscription=tenant.subscription;
  let status=tenant.status==='active'?(now<Date.parse(subscription.startAt)?'scheduled':now>=Date.parse(subscription.endAt)?'expired':subscription.kind==='trial'?'trial':'active'):tenant.status;
  if(!plan)status='unassigned';
  const writable=['active','trial'].includes(status);
  const assigned=modules(tenant.moduleOverride??plan?.modules??coreModules);
  return {tenantId:tenant.id,business:tenant.business,planId:plan?.id??'',planName:plan?.name??'Unassigned',status,writable,
    modules:assigned,startAt:subscription.startAt,endAt:subscription.endAt,version:tenant.version,planVersion:plan?.version??0,
    reason:({expired:'Your subscription has expired. Contact your administrator to renew.',hold:'Your account is on hold. Contact your administrator.',terminated:'Access has been terminated. Existing records remain available.',scheduled:'Your subscription has not started yet.',unassigned:'A plan must be assigned by your administrator.'})[status]??'',
    checkedAt:now,offlineUntil:Math.min(now+offlineHours*3600000,writable?Date.parse(subscription.endAt):now+offlineHours*3600000)};
}
export function leaseAccess(claims,now=Date.now()){
  if(!claims||!Number.isFinite(claims.checkedAt)||!Number.isFinite(claims.offlineUntil)||now<claims.checkedAt-300000||now>=claims.offlineUntil)return {writable:false,reason:'Connect to the account server to verify your subscription.'};
  if(now>=Date.parse(claims.endAt))return {writable:false,reason:'Your subscription has expired. Contact your administrator to renew.'};
  return {writable:claims.writable===true,reason:claims.reason||''};
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const productDefinition=rows=>(rows??[]).map(({stock,stockValue,locations,batches,...item})=>item);
// Client page names alone are not authorization: protected data groups are checked too.
export function assertModuleChange(before,after,page,assigned){
  if(!assigned.includes(page))throw Error('This module is not assigned to your subscription.');
  const requireModule=(id,changed)=>{if(changed&&!assigned.includes(id))throw Error('Your plan does not include '+(moduleCatalog.find(([key])=>key===id)?.[1]??id)+'.');};
  requireModule('Menu',!equal(productDefinition(before.menu),productDefinition(after.menu))||!equal(before.categories,after.categories)||!equal(before.combos,after.combos));
  requireModule('Customers',!equal(before.customers,after.customers));
  requireModule('Purchases',!equal(before.purchases,after.purchases)||!equal(before.suppliers,after.suppliers));
  requireModule('ReceiptPrinting',!equal(before.receiptSettings,after.receiptSettings));
  requireModule('Register',!equal(before.orders,after.orders)||!equal(before.receipts,after.receipts));
  // Refund/credit collection adjustments can update inventory through Transactions.
  requireModule('Stock',!equal(before.ingredients,after.ingredients)||!equal(before.kitchen,after.kitchen));
  const stock=rows=>(rows??[]).map(({id,stock,stockValue,locations,batches})=>({id,stock,stockValue,locations,batches}));
  const businessPosting=!equal(before.receipts,after.receipts)||!equal(before.refunds,after.refunds)||!equal(before.purchases,after.purchases);
  requireModule('Stock',!businessPosting&&!equal(stock(before.menu),stock(after.menu))&&equal(productDefinition(before.menu),productDefinition(after.menu)));
}
