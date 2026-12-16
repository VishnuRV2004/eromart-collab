import { initialState, openOrder, modes, tenders, collectionMethods, amount, addLine, makeTicket, settle,
  adjustStock, checkOrderStock, isTracked, isLowStock, receiptTenders, drawerTotal, updateShift, refundBill,
  returnableLines, quoteReturn, saveSupplier, savePurchase, changePurchase, receivePurchase, cancelSentItem,
  ingredientUnits, saveIngredient, saveRecipe, availableUnits, saveCustomer, creditDue, customerDue, collectCredit,
  confirmPreparation, advanceTicket, setTicketItemDone, cancelKitchenTicket, recallKitchenTicket, assignCustomer, changeTable } from './pos.mjs';
import { mainKitchen, kitchenSettings, kitchenName, stockedDish, stockPosition, stockAlert, stockItems,
  saveKitchenSettings, addLocation, setReorderPoint, quickPurchase, transferInventory, finishTransfer, recordExpense,
  estimateRecipe, recipeDemand, prepareBatch, kitchenProfit, requestStockCount, resolveStockCount, ingredientVariance } from './kitchen.mjs';
import { accountingJournal, kitchenWorkspaces, applyRegisterWork } from './accounts.mjs';
import { listPhotoIds, storeProductPhoto, deleteProductPhoto, loadVisiblePhotos, starterPhoto, exportPhotos, decodePhotos, replacePhotos } from './photos.mjs';
import { locales, registerLanguage, translate } from './locale.mjs';
import { saleReceipt, collectionReceipt, kitchenReceipt, cakeReceipt } from './receipt.mjs';
import {checkGstin,checkRate,setTaxOn,saveGst,saveCategoryTax,gstReport} from './gst.mjs';
import {cakeTotal,cakePaid,cakeDue,cakeStatus,isOpenCake,saveCakeOrder,takeAdvance,sendCake,collectCake,cancelCake} from './cakes.mjs';
import {categoryNames,categoryMatches,saveCategory,itemCategory as resolveItemCategory} from './categories.mjs';
import {staffRoles,hashPin,hashSecret,matches,newRecoveryCode,isManager,activeStaff,canOpenPage,saveStaff,assertCanTry,recordTry,sensitiveChanges,recordStaff,staffSales} from './staff.mjs';
import {counterTools} from './counter-ui.mjs';
import {bakeryTools} from './bakery-ui.mjs';
import {onlineTools} from './online-ui.mjs';
import {assertOnlineBills} from './online.mjs';
import {mountTables} from './tables-view.mjs';
import {mountCustomers} from './customers-view.mjs';
import {diningRoom,tableStatus} from './tables-model.mjs';
import {normalizeState,createBackup,readBackup,restoredState,backupFolder,rememberFolder,forgetFolder,writeBackup} from './backup.mjs';

const app = document.querySelector('#app');
const modal = document.querySelector('#modal');
const notice = document.querySelector('#notice');
const staffDialog = document.querySelector('#staff-dialog');
const storageKey = 'eromart.pos.v1';
let language=registerLanguage();
const t=value=>translate(value,language);
let photoIds=new Set();
const photoPreferenceKey='eromart.register.photo-grid';
const usePhotoGrid=()=>localStorage.getItem(photoPreferenceKey)==='show'||
  (localStorage.getItem(photoPreferenceKey)===null&&([...photoIds].some(id=>!id.startsWith('cake:'))||state.menu.some(starterPhoto)));
if (navigator.locks) {
  const active=await new Promise(resolve=>{
    navigator.locks.request(storageKey,{ifAvailable:true},lock=>{
      resolve(Boolean(lock));
      if (lock) return new Promise(()=>{});
    }).catch(()=>resolve(false));
  });
  if (!active) {
    app.innerHTML='<main><h1>Register already open</h1><p>Close the other register window and reload this page.</p><a href="/owner">Open owner dashboard</a></main>';
    throw new Error('Register already open');
  }
}
const defaultMenu = await fetch('/menu.json').then(response => response.json());
let state;
try {
  state = JSON.parse(localStorage.getItem(storageKey)) || initialState(defaultMenu);
  normalizeState(state);
  if (state.sync && state.sync.officeSchema!==1) {
    state.sync.officeSchema=1;
    state.sync.revision++;
    localStorage.setItem(storageKey,JSON.stringify(state));
  }
} catch {
  app.innerHTML = '<main><h1>Eromart could not open the local register</h1><p>Existing browser data has been preserved. Open the app in a separate browser profile to start a new demo.</p></main>';
  throw new Error('Invalid register data');
}

const pages = ['Overview', 'Register', 'Floor', 'Kitchen', 'Cakes', 'Receipts', 'Reports', 'Customers', 'Stock', 'Menu', 'Settings', 'Closing','Bakery','Online'];
const sidebarGroups = [
  { label: 'Sales', pages: pages.filter(page=>!['Stock','Menu','Settings'].includes(page)) },
  { label: 'Stock & setup', pages: ['Stock','Menu','Settings'] }
];
const sidebarKey = 'eromart.register.sidebar';
let sidebarPreferences = readSidebarPreferences();

function readSidebarPreferences() {
  let saved;
  try { saved=JSON.parse(localStorage.getItem(sidebarKey)); }
  catch { return {order:pages, hidden:[], collapsed:false}; }
  const knownPages=values=>Array.isArray(values)?values.filter(value=>pages.includes(value)):[];
  const hidden=new Set(knownPages(saved?.hidden));
  return {
    order:[...new Set([...knownPages(saved?.order),...pages])],
    hidden:hidden.size===pages.length?[]:[...hidden],
    collapsed:saved?.collapsed===true
  };
}

function saveSidebarPreferences(next) {
  localStorage.setItem(sidebarKey,JSON.stringify(next));
  sidebarPreferences=next;
}
const navigation = {
  Overview: { label: 'Home', path: 'M12 2.8 1.8 11h3.4v9h5v-5.8h3.6V20h5v-9h3.4z' },
  Register: { label: 'Billing', path: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm1 3v4h10V6zm0 7v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zm-8 4v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2z' },
  Floor: { label: 'Tables', path: 'M5 5h14l3 7v2h-2v6h-3v-6H7v6H4v-6H2v-2z' },
  Kitchen: { label: 'Kitchen', path: 'M6 18v-4.8a4.5 4.5 0 1 1 2-8.2 4.5 4.5 0 0 1 8 0 4.5 4.5 0 1 1 2 8.2V18zm0 1.5h12V22H6z' },
  Cakes: { label: 'Cake orders', path: 'M11 2h2v4h-2zM6 7h12a2 2 0 0 1 2 2v3H4V9a2 2 0 0 1 2-2zM3 13.5h18V21H3z' },
  Receipts: { label: 'Receipts', path: 'M5 2.5 7.3 4 9.7 2.5 12 4l2.3-1.5L16.7 4 19 2.5v19L16.7 20l-2.4 1.5L12 20l-2.3 1.5L7.3 20 5 21.5zm3 5v2h8v-2zm0 4v2h8v-2zm0 4v2h5v-2z' },
  Reports: { label: 'Reports', path: 'M3 13h4v7H3zm7-5h4v12h-4zm7-5h4v17h-4z' },
  Closing: { label: 'Daily closing', path: 'M5 2h14v20l-3-2-4 2-4-2-3 2zm3 4v2h8V6zm0 5v2h8v-2zm0 5v2h5v-2z' },
  Bakery: {label:'Bakery planning',path:'M3 9a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v11H3zm4-1v5h2V8zm5 0v5h2V8z'},
  Online: {label:'Customer orders',path:'M4 3h16v18H4zm3 4v2h10V7zm0 5v2h7v-2zm0 5v2h5v-2z'},
  Customers: { label: 'Customers', path: 'M12 3a4.3 4.3 0 1 0 0 8.6A4.3 4.3 0 0 0 12 3zm0 10c-4.6 0-8 2.4-8 5.3V21h16v-2.7c0-2.9-3.4-5.3-8-5.3z' },
  Stock: { label: 'Stock', path: 'M3 4h18v4H3zm1 5.5h16V20H4zm5 2.5v2h6v-2z' },
  Menu: { label: 'Menu', path: 'M2 4.5c3.4-1 6.6-.5 9.2 1.2v14c-2.6-1.7-5.8-2.1-9.2-1.2zm10.8 1.2c2.6-1.7 5.8-2.2 9.2-1.2v14c-3.4-.9-6.6-.5-9.2 1.2zM5 8v1.6l4 1V9zm10 1v1.6l4-1V8z' },
  Settings: { label: 'Settings', path: 'M10 3h4l.5 2.6 1.8 1 2.5-.8 2 3.4-2 1.8v2l2 1.8-2 3.4-2.5-.8-1.8 1L14 21h-4l-.5-2.6-1.8-1-2.5.8-2-3.4 2-1.8v-2l-2-1.8 2-3.4 2.5.8 1.8-1z M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0z' }
};
const paths = [
  'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'M4 10h16l1 10H3z M7 10V4h10v6 M8 15h1m3 0h1m3 0h1',
  'M4 7h16v10H4z M8 3v4m8-4v4M8 17v4m8-4v4',
  'M6 19h12 M5 16h14 M6 14a6 6 0 0 1 12 0 M12 6V4',
  'M6 3l2 2 2-2 2 2 2-2 2 2 2-2v18l-2-2-2 2-2-2-2 2-2-2-2 2z M9 9h6m-6 4h6',
  'M4 4v16h16 M8 16v-4m5 4V7m5 9V4',
  'M5 4h14v16H5z M9 8h6m-6 4h6m-6 4h4',
  'M4 7h16M4 17h16M8 4v6m8 4v6',
  'M5 12h14m-7-7v14',
  'M10 18l6-6-6-6',
  'M10 17a7 7 0 1 1 5-2l5 5',
  'M3 8l9-5 9 5v8l-9 5-9-5z M3 8l9 5 9-5m-9 5v8M7.5 5.5l9 5'
];
function svgIcon(path, size, strokeWidth) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
}
function icon(index) {
  return svgIcon(paths[index], 21, 1.65);
}
function sidebarIcon(path) {
  return `<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="${path}"/></svg>`;
}
const money = value => new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'}).format(value / 100);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const localDay = (date = new Date()) => [date.getFullYear(), date.getMonth()+1, date.getDate()].map(n => String(n).padStart(2,'0')).join('-');
const dayAgo = days => { const date = new Date(); date.setDate(date.getDate() - days); return date; };
const time = iso => new Date(iso).toLocaleString('en-IN', {dateStyle:'medium',timeStyle:'short'});
const sum = (rows, field = 'total') => rows.reduce((acc, row) => acc + row[field], 0);
let page = location.hash==='#bakery'?'Bakery':location.hash==='#online'?'Online':location.hash==='#closing'?'Closing':location.hash==='#kitchen'?'Kitchen':location.hash==='#tables'?'Floor':'Overview', selectedId = null, category = 'All', mode = 'Quick bill', search = '', receiptSearch = '';
let stockSearch = '';
let stockView = 'on-hand';
let stockLocation = mainKitchen;
let saleLocation = mainKitchen;
let reportChannel='';
let from = localDay(), to = localDay(), period = 'Today', toastTimer;
let kitchenView='board', kitchenFocus='', kitchenQuery='', kitchenType='', kitchenStation='', kitchenSort='priority';
let kitchenLateSignature='', kitchenExpanded=false;
let disposeTables;
const tablePreferences={};
const staffSessionKey='eromart.register.staff';
let staffId=sessionStorage.getItem(staffSessionKey), approval, lastEvent, lastActivity=Date.now();
let dashboardMetric='gross', dashboardSearch='', dashboardPayment='', dashboardPage=1;
let installEvent;
let cakeView='open';
const counter=counterTools({getState:()=>state,save,header,btn:(...args)=>btn(...args),money,escape,openModal,modal,status,render,navigate,print,
  orderIn:next=>activeOrder(next),ensureOrder:()=>{
    if(mode==='Dine-in'&&!activeOrder())throw new Error('Choose a table before selecting a meal.');
    if(!activeOrder())selectedId=save(next=>openOrder(next,mode,undefined,saleLocation).id);
    render();return activeOrder();
  }});
const bakery=bakeryTools({getState:()=>state,save,header,btn:(...args)=>btn(...args),money,escape,openModal,modal,status,render,print,
  openIngredients:()=>{stockView='ingredients';navigate('Stock');}});
const online=onlineTools({getState:()=>state,save,header,btn:(...args)=>btn(...args),money,escape,openModal,modal,status,render,
  currentPage:()=>page,openReceipt:receipt=>viewReceipt(receipt,false),openOrder:id=>{selectedId=id;mode=activeOrder()?.mode||'Quick bill';navigate('Register');}});
const lastBackupKey='eromart.register.last-backup';
let backupDirectory, backupProblem='', backupBusy=false, pendingRestore;
let syncTimer, syncing=false, syncError='', paymentBusy=false, workBusy=false;

function status(message) {
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { notice.hidden = true; }, 4500);
}

function persist(next) {
  try { localStorage.setItem(storageKey, JSON.stringify(next)); }
  catch { throw new Error('This device could not save the change. Check available browser storage and retry.'); }
  state = next;
}
function save(change, resolving) {
  const next = structuredClone(state);
  const result = change(next);
  assertOnlineBills(state,next);
  for (const pending of state.orders.filter(order=>order.gateway && order.id!==resolving)) {
    const updated=next.orders.find(order=>order.id===pending.id);
    if (JSON.stringify(updated)!==JSON.stringify(pending)) throw new Error('Resolve the online payment before changing this bill.');
  }
  const reserved=next.orders.filter(order=>order.gateway||order.external).flatMap(order=>order.lines.map(line=>({...line,location:order.location,reservationKey:order.id})));
  if (reserved.length) checkOrderStock(next,{lines:reserved});
  if (state.staff.length) {
    const member=currentStaff(), changes=sensitiveChanges(state,next), request=JSON.stringify(changes);
    const approver=approval?.request===request?approval.member:undefined;
    if (changes.length && !isManager(member) && !approver) {
      askApproval(changes,request);
      throw new Error('A manager must approve this.');
    }
    recordStaff(state,next,member,approver,changes);
  }
  if (next.sync) next.sync.revision++;
  persist(next);
  scheduleSync();
  return result;
}

const currentStaff=()=>state.staff.find(member=>member.id===staffId && member.active);
const isLocked=()=>state.staff.length>0 && !currentStaff();

function pinForm(id,members,button,recovery=false) {
  return '<form id="'+id+'"'+(recovery?' data-recovery="true"':'')+'><label>Name<select name="member">'+members.map(member=>'<option value="'+escape(member.id)+'">'+escape(member.name)+'</option>').join('')+'</select></label>'+
    (recovery?'<label>Recovery code<input name="pin" type="text" maxlength="20" required autocomplete="off" autocapitalize="characters"></label>':
      '<label>PIN<input name="pin" type="password" inputmode="numeric" maxlength="8" required autocomplete="off"></label>')+formError+
    '<div class="dialog-actions">'+button+'</div></form>';
}
function showStaffDialog(title,body,locked) {
  staffDialog.className=locked?'locked':'';
  staffDialog.innerHTML='<div class="dialog-head"><h2 id="staff-dialog-title">'+title+'</h2></div>'+body;
  if (!staffDialog.open) staffDialog.showModal();
  staffDialog.querySelector('input')?.focus();
}
function showLock(recovery=false) {
  const members=recovery?state.staff.filter(isManager):activeStaff(state);
  showStaffDialog(recovery?'Use recovery code':'Sign in',pinForm('staff-login-form',members,
    btn(recovery?'Use PIN':'Forgot manager PIN',recovery?'staff-lock':'staff-recovery')+'<button class="primary">Sign in</button>',recovery),true);
}
function lockRegister() {
  staffId=null;
  sessionStorage.removeItem(staffSessionKey);
  render();
  showLock();
}
function askApproval(changes,request) {
  if (isLocked()) return;
  const event=lastEvent;
  approval=undefined;
  showStaffDialog('Manager approval','<ul>'+changes.map(change=>'<li>'+escape(change.action)+(change.value?' '+money(change.value):'')+(change.reference?' · '+escape(change.reference):'')+'</li>').join('')+'</ul>'+
    pinForm('staff-approval-form',state.staff.filter(isManager),btn('Cancel','staff-cancel')+'<button class="primary">Approve</button>'),false);
  staffDialog.querySelector('form').approve=member=>{
    staffDialog.close();
    if (!event?.target.isConnected) { status('The screen changed. Try the action again.'); return; }
    // Repeats the action that was stopped. It fails again if the result is not exactly what was approved.
    approval={member,request};
    try { if (event.type==='submit') event.target.requestSubmit(event.submitter); else event.target.click(); }
    finally { approval=undefined; }
  };
}
async function checkStaffPin(form,data) {
  const button=form.querySelector('.primary');
  if (button.disabled) return;
  button.disabled=true;
  try {
    const id=data.get('member'), member=state.staff.find(row=>row.id===id && row.active);
    if (!member || (form.id==='staff-approval-form' && !isManager(member))) throw new Error('Choose a name.');
    assertCanTry(member);
    const correct=await matches(form.dataset.recovery?state.recovery:member.secret,data.get('pin')) && (!form.dataset.recovery || isManager(member));
    // Saved at once, so reloading the page does not reset the count.
    if (!correct || member.failed) persist({...state,staff:state.staff.map(row=>row.id===id?recordTry(row,correct):row)});
    if (!correct) { form.elements.pin.value=''; form.elements.pin.focus(); throw new Error(form.dataset.recovery?'Wrong recovery code.':'Wrong PIN.'); }
    if (form.id==='staff-approval-form') { form.approve(member); return; }
    const changed=lastStaffId!==id;
    staffId=lastStaffId=id;
    sessionStorage.setItem(staffSessionKey,id);
    lastActivity=Date.now();
    staffDialog.close();
    if (changed) modal.close();
    if (!canOpenPage(state,member,page)) page='Overview';
    if (form.dataset.recovery) page='Settings';
    render();
    status(form.dataset.recovery?'Signed in. Set a new PIN under Cashier login.':'Signed in as '+member.name+'.');
  } finally { button.disabled=false; }
}
let lastStaffId=staffId;
function staffEditor(id) {
  const member=state.staff.find(row=>row.id===id), first=!state.staff.length;
  openModal(member?'Edit staff member':first?'Add the first manager':'Add staff member','<form id="staff-form" data-id="'+escape(id ?? '')+'">'+
    (first?'<p>After this, the register asks for a PIN. Discounts, refunds and cancellations need a manager.</p>':'')+
    '<label>Name<input name="name" maxlength="40" required value="'+escape(member?.name)+'"></label>'+
    (first?'<input type="hidden" name="role" value="Manager">':'<label>Role<select name="role">'+staffRoles.map(role=>'<option'+(role===member?.role?' selected':'')+'>'+role+'</option>').join('')+'</select></label>')+
    '<label>'+(member?'New PIN (leave blank to keep)':'PIN (4 to 8 digits)')+'<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="new-password"'+(member?'':' required')+'></label>'+
    '<label>Repeat PIN<input name="repeat" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"'+(member?'':' required')+'></label>'+
    (member?'<label class="check"><input name="active" type="checkbox"'+(member.active?' checked':'')+'> Can sign in</label>':'')+formError+
    '<div class="dialog-actions">'+btn('Cancel','close')+'<button class="primary">Save</button></div></form>');
}
async function saveStaffForm(form,data) {
  const first=!state.staff.length, pin=data.get('pin');
  if (pin!==data.get('repeat')) throw new Error('The two PINs do not match.');
  const secret=pin?await hashPin(pin):undefined;
  const code=first?newRecoveryCode():undefined, recovery=code?await hashSecret(code):undefined;
  if (!form.isConnected) return;
  const member=save(next=>{
    if (recovery) next.recovery=recovery;
    return saveStaff(next,{name:data.get('name'),role:data.get('role'),active:!form.dataset.id||data.has('active'),secret},form.dataset.id);
  });
  if (first) { staffId=lastStaffId=member.id; sessionStorage.setItem(staffSessionKey,member.id); }
  if (isLocked()) { modal.close(); lockRegister(); return; }
  if (!canOpenPage(state,currentStaff(),page)) page='Overview';
  modal.close(); render();
  if (code) showRecoveryCode(code); else status('Staff saved.');
}
function showRecoveryCode(code) {
  openModal('Recovery code','<p>Write this code down and keep it away from the counter. It lets a manager sign in if the PIN is forgotten. It is shown only once.</p>'+
    '<p class="recovery-code">'+code+'</p><div class="dialog-actions">'+btn('I have saved it','close',true)+'</div>');
}
async function replaceRecoveryCode() {
  const code=newRecoveryCode(), recovery=await hashSecret(code);
  save(next=>{next.recovery=recovery;});
  showRecoveryCode(code);
}
function staffSettings() {
  return '<section class="panel setting"><h2>Cashier login</h2>'+(state.staff.length?
    '<p>Discounts, refunds, cancellations and menu prices need a manager. Cashiers cannot open Menu or Settings. The register locks after 5 idle minutes when a manager is signed in.</p>'+
    '<div class="table-wrap"><table><thead><tr><th>Name</th><th>Role</th><th>Status</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
    state.staff.map(member=>'<tr><td><b>'+escape(member.name)+'</b></td><td>'+escape(member.role)+'</td><td>'+(member.active?'Active':'Off')+'</td><td>'+btn('Edit','staff-edit:'+member.id)+'</td></tr>').join('')+'</tbody></table></div>'+
    '<div class="controls">'+btn('Add staff member','staff-new',true)+btn('New recovery code','staff-code')+btn('Turn off login','staff-off')+'</div>':
    '<p>Login is off. Anyone at the counter can give discounts and refunds. Add a manager to turn it on.</p><div class="controls">'+btn('Set up login','staff-new',true)+'</div>')+'</section>';
}
function staffReport(rows,refunds) {
  const approvals=state.approvals.filter(belongsToRange);
  if (!state.staff.length && !approvals.length && !rows.some(row=>row.staff)) return '';
  return '<section class="panel report-section"><div class="panel-head"><div><h2>Staff activity</h2><p>Bills, discounts and refunds by the person signed in</p></div></div>'+
    '<div class="table-wrap"><table><thead><tr><th>Name</th><th class="numeric">Bills</th><th class="numeric">Sales</th><th class="numeric">Discounts</th><th class="numeric">Refunds</th></tr></thead><tbody>'+
    staffSales(rows,refunds).map(row=>'<tr><td>'+escape(row.name || 'Not recorded')+'</td><td class="numeric">'+row.bills+'</td><td class="numeric">'+money(row.sales)+'</td><td class="numeric">'+money(row.discounts)+'</td><td class="numeric">'+money(row.refunds)+'</td></tr>').join('')+'</tbody></table></div>'+
    '<h3>Manager actions and approvals</h3>'+(approvals.length?'<div class="table-wrap"><table><thead><tr><th>Time</th><th>Action</th><th>Reference</th><th class="numeric">Amount</th><th>Done by</th><th>Approved by</th></tr></thead><tbody>'+
    approvals.map(row=>'<tr><td>'+time(row.createdAt)+'</td><td>'+escape(row.action)+'</td><td>'+escape(row.reference)+'</td><td class="numeric">'+(row.value?money(row.value):'')+'</td><td>'+escape(row.staff)+'</td><td>'+escape(row.approvedBy)+'</td></tr>').join('')+'</tbody></table></div>':'<p>None in these dates.</p>')+'</section>';
}

async function api(path, data, config=state.sync) {
  const response=await fetch((config.server ?? '')+path,{
    method:data===undefined?'GET':'POST',headers:{Authorization:'Bearer '+config.key,...(data===undefined?{}:{'Content-Type':'application/json'})},
    body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',signal:AbortSignal.timeout(20000)
  });
  const result=await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function snapshot() {
  const {terminal,revision}=state.sync;
  return {
    terminal,revision,
    receipts:state.receipts.map(({id,orderId,total,method,createdAt,gateway})=>({id,orderId,total,method,createdAt,gateway})),
    refunds:state.refunds.map(({id,receiptId,total,createdAt})=>({id,receiptId,total,createdAt})),
    collections:state.collections.map(({id,receiptId,total,createdAt})=>({id,receiptId,total,createdAt})),
    creditDue:state.customers.reduce((value,customer)=>value+customerDue(state,customer.id),0),
    journal:accountingJournal(state),
    workspaces:kitchenWorkspaces(state),
    stock:stockItems(state).filter(stockedDish).filter(isTracked)
      .map(({id,name,stock,unit})=>({id,name,stock,unit:unit ?? 'pcs'}))
  };
}
function syncLabel() {
  if (!state.sync) return 'Local register';
  if (syncError) return syncError;
  if (!navigator.onLine || state.sync.revision>state.sync.acked) return 'Changes waiting to sync';
  return 'Synced '+time(state.sync.syncedAt);
}
function updateSyncLabel() {
  for (const label of document.querySelectorAll('[data-sync-status]')) label.textContent=syncLabel();
}
function scheduleSync() {
  if (!state.sync) return;
  clearTimeout(syncTimer);
  syncTimer=setTimeout(syncOwner,500);
}
async function syncOwner() {
  if (!state.sync || !navigator.onLine || syncing || state.sync.revision<=state.sync.acked) { updateSyncLabel(); return; }
  syncing=true;
  const config=state.sync;
  try {
    const current=snapshot();
    const result=await api('/api/sync',current,config);
    if (state.sync.key===config.key && state.sync.server===config.server) {
      if (result.revision!==current.revision || !result.syncedAt) throw new Error('The server returned an unexpected sync acknowledgement.');
      if (result.latestRevision>state.sync.revision) throw new Error('The server has a newer register history. Review this register before syncing.');
      persist({...state,sync:{...state.sync,acked:current.revision,syncedAt:result.syncedAt}});
      syncError='';
      if (state.sync.revision>state.sync.acked) scheduleSync();
    }
  } catch (error) {
    const message=error instanceof TypeError || error.name==='TimeoutError'?'Sync waiting for connection':error.message;
    syncError=message;
  } finally { syncing=false; updateSyncLabel(); }
}
async function syncStaffWork() {
  if (!state.sync||!navigator.onLine||workBusy) return;
  workBusy=true;
  try {
    const results=Object.values(state.workResults).filter(row=>!row.acknowledged).slice(0,100);
    const response=await api('/api/register/work',{terminal:state.sync.terminal,results});
    if (response.received.length) {
      const updated=structuredClone(state);
      for (const id of response.received) if (updated.workResults[id]) updated.workResults[id].acknowledged=true;
      persist(updated);
    }
    let applied=false;
    for (const command of response.commands) {
      if (state.workResults[command.id]) continue;
      try {
        save(next=>{
          const message=applyRegisterWork(next,command);
          next.workResults[command.id]={id:command.id,status:'Applied',message};
        });
        applied=true;
      } catch (error) {
        save(next=>{next.workResults[command.id]={id:command.id,status:'Rejected',message:error.message};});
      }
    }
    if (applied&&(page==='Kitchen'||page==='Stock')&&!modal.open&&!document.activeElement?.matches('input,select,textarea')) render();
  } catch {
    // The durable results are acknowledged on the next connected poll.
  } finally { workBusy=false; }
}
const activeOrder = (source = state) => source.orders.find(order => order.id === selectedId);
function checkAvailable(order) {
  const reserved=state.orders.filter(draft=>(draft.gateway||draft.external)&&draft.id!==order.id)
    .flatMap(draft=>draft.lines.map(line=>({...line,location:draft.location,reservationKey:draft.id})));
  checkOrderStock(state,{location:order.location,lines:[...order.lines,...reserved]});
}
const belongsToRange = record => {
  const day = localDay(new Date(record.createdAt));
  return day >= from && day <= to;
};
const filterReceipts = () => state.receipts.filter(belongsToRange);
const filterRefunds = () => state.refunds.filter(belongsToRange);
const countItems = order => order.lines.reduce((n, line) => n + line.qty, 0);
const modeLabel = order => escape(order.table ? t(order.mode) + ' · ' + order.table : t(order.mode));
const itemName=item=>item.names?.[language] || item.name;
const btn = (label, action, primary = false) => '<button type="button" class="' + (primary ? 'primary' : '') + '" data-action="' + action + '">' + t(label) + '</button>';
const paise = value => Math.round(Number(value) * 100);
function header(title, subtitle, right = '') {
  const date=new Date().toLocaleDateString(language+'-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
  return '<section class="page-heading"><div class="page-heading-copy"><div class="page-title-row"><h1>'+escape(t(title))+'</h1>'+
    (page==='Overview'?'':'<span class="page-location">'+t('Workspace')+' / '+escape(t(navigation[page].label))+'</span>')+'</div>'+
    (subtitle?'<p>'+escape(t(subtitle))+'</p>':'')+'</div>'+
    '<div class="page-heading-actions"><div class="page-status"><span>'+escape(date)+'</span><span class="badge sync-badge" data-sync-status>'+escape(syncLabel())+'</span></div>'+
    (right?'<div class="controls">'+right+'</div>':'')+'</div></section>';
}

function dates() {
  return ['Today','7 days'].map(label => '<button data-period="' + label + '" aria-pressed="' + (period === label) + '">' + t(label) + '</button>').join('') +
    '<label>'+t('From')+'<input type="date" name="from" value="' + from + '"></label><label>'+t('To')+'<input type="date" name="to" value="' + to + '"></label>';
}

const categoryTones=new Map([
  ['Breads','oat'],['Cakes','rose'],['Pastries','peach'],['South Indian','oat'],
  ['Mains','mint'],['Snacks','peach'],['Drinks','sky'],['Desserts','lilac']
]);
const paymentTones={Cash:'mint',UPI:'sky',Card:'lilac',Online:'peach','Bank transfer':'sky'};
const billCount=count=>count+(count===1?' bill':' bills');

const dashboardPaths={home:'<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',bill:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2m4 0h2m-8 4h2m4 0h2"/>',table:'<path d="M3 9h18v5H3zM6 14v6m12-6v6M7 5h10"/>',chef:'<path d="M6 14a4 4 0 1 1 1-7 5 5 0 0 1 10 0 4 4 0 1 1 1 7v6H6zM6 17h12"/>',receipt:'<path d="M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6m-6 4h6"/>',chart:'<path d="M4 4v16h16M8 15v-4m5 4V7m5 8V4"/>',user:'<circle cx="12" cy="7" r="3"/><path d="M5 21v-3a7 7 0 0 1 14 0v3"/>',box:'<path d="m12 3 9 5-9 5-9-5 9-5zm-9 5v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5"/>',settings:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="white"/><circle cx="15" cy="12" r="2" fill="white"/><circle cx="8" cy="18" r="2" fill="white"/>',plus:'<path d="M12 5v14M5 12h14"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',bell:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20h4"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18m-6 4h6v4h-6z"/>',alert:'<path d="M12 3 2 20h20zM12 9v5m0 3h.01"/>',userplus:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3m4-12v6m-3-3h6"/>',menuBook:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'};
function dashboardIcon(name) { return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${dashboardPaths[name]??dashboardPaths.receipt}</svg>`; }
function dashboardButton(label,action,classes="ghost",symbol) { return `<button type="button" class="btn ${classes}" data-action="${action}">${symbol?dashboardIcon(symbol):""}${label}</button>`; }


function dashboardMatching(rows) {
  const query=dashboardSearch.trim().toLowerCase();
  return rows.filter(row=>(!dashboardPayment || row.method===dashboardPayment) &&
    [row.id,row.customerName,row.customerPhone,row.mode,row.method].some(value=>String(value??'').toLowerCase().includes(query)));
}
function dashboardTransactions(rows) {
  const matching=dashboardMatching(rows);
  const pages=Math.max(1,Math.ceil(matching.length/6));
  dashboardPage=Math.min(Math.max(dashboardPage,1),pages);
  const visible=matching.slice((dashboardPage-1)*6,dashboardPage*6);
  const paymentClass={Cash:'green',UPI:'blue',Card:'purple',Credit:'amber',Split:'',Online:'blue'};
  return `<div class="tablewrap"><table><thead><tr><th>Receipt</th><th>Order type</th><th>Date &amp; time</th><th>Payment</th><th class="right">Total</th><th class="right">Action</th></tr></thead><tbody>${visible.map(row=>`<tr><td><strong>${escape(row.id)}</strong>${row.customerName?`<small>${escape(row.customerName)}</small>`:''}</td><td>${modeLabel(row)}</td><td>${time(row.createdAt)}</td><td><span class="badge ${paymentClass[row.method]??''}">${escape(row.method)}</span></td><td class="right"><strong>${money(row.total)}</strong></td><td class="right"><button type="button" class="iconbtn" style="display:inline-grid" data-action="receipt:${escape(row.id)}" title="View receipt" aria-label="View ${escape(row.id)}">${dashboardIcon('eye')}</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">No transactions match the selected filters.</td></tr>'}</tbody></table></div><div class="tablefooter"><span>${matching.length?`Showing ${(dashboardPage-1)*6+1}–${Math.min(dashboardPage*6,matching.length)} of ${matching.length} receipts`:'0 receipts'}</span><div class="inline"><button type="button" class="btn small" data-action="dashboard-previous" ${dashboardPage===1?'disabled':''}>Previous</button><span>${dashboardPage} / ${pages}</span><button type="button" class="btn small" data-action="dashboard-next" ${dashboardPage===pages?'disabled':''}>Next</button></div></div>`;
}

function refreshDashboardTransactions() {
  document.querySelector('#dashboard-transaction-results').innerHTML=dashboardTransactions([...filterReceipts()].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)));
}

function overview() {
  const receipts=filterReceipts();
  const refunds=filterRefunds();
  const collections=state.collections.filter(belongsToRange);
  const advances=state.advances.filter(row=>row.kind!=='Kept'&&belongsToRange(row));
  const gross=sum(receipts), returned=sum(refunds), net=gross-returned;
  const tenderRows=receipts.flatMap(receiptTenders);
  const refundTenders=refunds.flatMap(receiptTenders);
  const methods=[...tenders,'Online',...(state.collections.some(row=>row.method==='Bank transfer')?['Bank transfer']:[])];
  const payments=methods.map(method=>({method,total:sum(tenderRows.filter(row=>row.method===method),'amount')+
    sum([...collections,...advances].filter(row=>row.method===method))-sum(refundTenders.filter(row=>row.method===method),'amount')}));
  const collected=sum(payments);
  const outstanding=state.receipts.reduce((total,row)=>total+creditDue(state,row),0);
  const month=localDay().slice(0,7);
  const monthReceipts=state.receipts.filter(row=>localDay(new Date(row.createdAt)).startsWith(month));
  const monthRefunds=state.refunds.filter(row=>localDay(new Date(row.createdAt)).startsWith(month));
  const monthCollections=[...state.collections,...state.advances.filter(row=>row.kind!=='Kept')].filter(row=>localDay(new Date(row.createdAt)).startsWith(month));
  const monthPaid=monthReceipts.flatMap(receiptTenders), monthRefundPaid=monthRefunds.flatMap(receiptTenders);
  const monthCollected=sum(monthPaid.filter(row=>methods.includes(row.method)),'amount')+sum(monthCollections)-
    sum(monthRefundPaid.filter(row=>methods.includes(row.method)),'amount');
  const monthCredit=monthReceipts.reduce((total,row)=>total+creditDue(state,row),0);
  const lowStock=state.menu.filter(isLowStock).sort((a,b)=>a.stock-b.stock);
  const pending=state.orders.filter(order=>order.lines.length);
  const ready=state.tickets.filter(ticket=>ticket.status==='Ready').length;
  const operations=[
    ['Open bills',pending.length,money(pending.reduce((total,order)=>total+amount(order,order.taxBasisPoints??state.taxBasisPoints).total,0))+' awaiting payment','Register','clock',''],
    ['Kitchen queue',state.tickets.filter(ticket=>['New','Preparing','Ready'].includes(ticket.status)).length,ready+' ready to serve','Kitchen','chef','amber'],
    ['Tables in use',new Set(pending.filter(order=>order.table).map(order=>order.table)).size+' / '+diningRoom(state).tables.length,'Dining room occupancy','Floor','table','purple'],
    ['Low stock',lowStock.length,lowStock.filter(item=>item.stock===0).length+' sold out','Stock','alert','amber']
  ];
  const topItems=new Map();
  for(const receipt of receipts) for(const line of receipt.lines) {
    const productId=line.productId ?? line.id;
    const item=topItems.get(productId)??{name:line.name,qty:0,total:0};
    item.qty+=line.qty; item.total+=line.price*line.qty; topItems.set(productId,item);
  }
  const bestsellers=[...topItems.values()].sort((a,b)=>b.total-a.total).slice(0,5);
  const start=new Date(from+'T00:00:00'), end=new Date(to+'T00:00:00');
  const calendarDay=date=>Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
  const count=calendarDay(end)-calendarDay(start)+1, hourly=count===1, step=hourly?4:Math.max(1,Math.ceil(count/14));
  const groups=Array.from({length:hourly?6:Math.ceil(count/step)},(_,index)=>{
    const date=new Date(start); date.setDate(date.getDate()+index*step);
    return {name:hourly?String(index*4).padStart(2,'0')+':00':date.toLocaleDateString('en-IN',{day:'numeric',month:'short'}),rows:[]};
  });
  for(const receipt of receipts) {
    const date=new Date(receipt.createdAt);
    const index=hourly?Math.floor(date.getHours()/4):Math.floor((calendarDay(date)-calendarDay(start))/step);
    if(groups[index]) groups[index].rows.push(receipt);
  }
  const values=groups.map(group=>dashboardMetric==='count'?group.rows.length:sum(group.rows));
  const highest=Math.max(0,...values), axisStep=dashboardMetric==='count'?Math.max(1,Math.ceil(highest/4)):Math.max(5000,Math.ceil(highest/4/5000)*5000);
  const axisMax=axisStep*4, chartValue=value=>dashboardMetric==='count'?String(value):'₹'+(value/100).toLocaleString('en-IN');
  const dateText=new Date(from+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})+
    (from===to?'':' – '+new Date(to+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}));
  const kpis=[
    ['Net sales',money(net),money(sum(monthReceipts)-sum(monthRefunds)),'chart','green'],
    ['Bills completed',String(receipts.length),String(monthReceipts.length),'bill',''],
    ['Net collections',money(collected),money(monthCollected),'wallet','purple'],
    ['Outstanding credit',money(outstanding),money(monthCredit),'receipt','amber']
  ];
  const quickActions=[['New bill','Create a sale','new','plus','blue'],['Tables','Manage dining','dashboard-page:Floor','table','purple'],
    ['Kitchen','Track orders','dashboard-page:Kitchen','chef','peach'],['Purchase order','Order stock','dashboard-purchases','box','amber'],
    ['Add customer','Create account','customer:new','userplus','green'],['Menu','Items & prices','dashboard-page:Menu','menuBook','rose']];
  const donutColors=['#45917a','#547fb8','#9278b5','#d9a560','#6d829b'];
  const positiveCollected=sum(payments.filter(row=>row.total>0));
  let angle=0;
  const slices=payments.map((row,index)=>({row,index})).filter(({row})=>row.total>0).map(({row,index})=>{const next=angle+row.total/positiveCollected*100;
    const part=`${donutColors[index]} ${angle}% ${next}%`; angle=next; return part;});
  return `<div class="dashboard-reference content">
    <header class="dashboardhead">
      <div class="dashboardtitle"><div class="dashboardintro"><h1>Dashboard</h1><p class="welcome">Welcome back! Here’s your business at a glance.</p></div></div>
      <div class="dashboardfilters"><div class="filters"><div class="seg" id="period" aria-label="Sales period">${[['Today','Today'],['Yesterday','Yesterday'],['Last 7 days','7 days']].map(([label,value])=>`<button type="button" class="${period===value?'active':''}" data-period="${value}" aria-pressed="${period===value}">${label}</button>`).join('')}</div><input type="date" class="datefield" name="from" value="${from}" aria-label="From date"><span class="label">to</span><input type="date" class="datefield" name="to" value="${to}" aria-label="To date"></div><span class="sr-only" role="status">Sales · ${dateText}</span></div>
      <div class="dashboardstatus"><span class="registerstatus" title="${escape(syncLabel())}"><i class="dot"></i><span>Counter 01 <small>· ${state.demoSeeded?'Demo':escape(syncLabel())}</small></span></span><button type="button" class="iconbtn alertbutton" data-action="dashboard-page:Stock" aria-label="Stock alerts: ${lowStock.length}" title="Stock alerts">${dashboardIcon('bell')}${lowStock.length?`<span class="alertcount">${lowStock.length}</span>`:''}</button></div>
    </header>
    <div class="kpis" aria-label="Register totals">${kpis.map(([label,value,monthly,symbol,tone])=>`<div class="card kpi"><div class="kpitop">${label}<span class="tileicon ${tone}">${dashboardIcon(symbol)}</span></div><div class="value">${value}</div><div class="kpinote monthly"><span>This month</span><strong>${monthly}</strong></div></div>`).join('')}</div>
    <div class="sectiontitle"><h2>Current operations</h2><span>All open activity · independent of date filter</span></div>
    <div class="ops" aria-label="Current operations">${operations.map(([label,value,detail,destination,symbol,tone])=>`<button type="button" data-action="dashboard-page:${destination}" class="op"><span class="tileicon ${tone}">${dashboardIcon(symbol)}</span><span class="optext"><b>${label}</b><small>${detail}</small></span><strong class="opvalue ${destination==='Stock'?'warning':''}">${value}</strong></button>`).join('')}</div>
    <div class="analytics">
      <section class="card panel"><div class="panelhead"><div><h2>Sales performance</h2><p class="sub">${dashboardMetric==='count'?'Completed bills':'Billed sales'} ${hourly?'by 4-hour interval':'by selected date range'}</p></div><select id="dashboard-metric" class="datefield" aria-label="Chart metric"><option value="gross" ${dashboardMetric==='gross'?'selected':''}>Billed sales</option><option value="count" ${dashboardMetric==='count'?'selected':''}>Bills completed</option></select></div>
        <div class="charttotal">${dashboardMetric==='count'?receipts.length:money(gross)}</div><div class="legend"><i style="background:#7296c5"></i><span>${dashboardMetric==='count'?'Bills completed':'Billed sales'}</span></div>
        <div class="chart" style="--chart-columns:${groups.length}"><div class="yaxis">${[4,3,2,1,0].map(i=>`<span>${chartValue(i*axisStep)}</span>`).join('')}</div><div class="plot"><div class="gridlines">${'<i></i>'.repeat(5)}</div><div class="bars">${groups.map((group,index)=>`<div class="barcol"><div class="bararea"><button type="button" class="bar ${values[index]===highest&&highest?'peak':''}" style="height:${values[index]/axisMax*100}%" data-tip="${chartValue(values[index])}" title="${group.name}: ${chartValue(values[index])}" aria-label="${group.name}: ${chartValue(values[index])}" data-action="dashboard-chart:${index}"></button></div><span class="xlabel">${group.name}</span></div>`).join('')}</div></div></div>
        <div class="splitline"><div class="sectiontitle" style="margin:0"><h2 style="font-size:12px">Sales by order type</h2><span>Billed sales</span></div><div class="channels">${modes.map((mode,index)=>{const rows=receipts.filter(row=>row.mode===mode);return `<div class="channel"><div class="label"><i class="swatch" style="background:${['#7394c0','#45917a','#d9a560','#9278b5'][index]};margin-right:5px"></i>${mode}</div><strong>${money(sum(rows))}</strong><small>${billCount(rows.length)}</small></div>`;}).join('')}</div></div>
      </section>
      <section class="card panel"><div class="panelhead"><div><h2>Payment breakdown</h2><p class="sub">After credit collections and refunds</p></div>${dashboardButton('Details ›','dashboard-payments')}</div><div class="paymentbody"><div class="donut" style="background:${slices.length?`conic-gradient(${slices.join(',')})`:'#e9edf3'}"><div class="donutcenter"><small>Net collected</small><b>${money(collected)}</b></div></div><div class="paymentlist">${payments.map((row,index)=>`<div class="payrow"><i class="swatch" style="background:${donutColors[index]}"></i><span>${row.method}</span><b>${money(row.total)}</b></div>`).join('')}</div></div><div class="creditline"><span>Collected on credit bills <span class="label">(included)</span></span><b>${money(sum(collections))}</b></div>${advances.length?`<div class="creditline"><span>Cake order advances <span class="label">(included)</span></span><b>${money(sum(advances))}</b></div>`:''}<div class="creditline"><span>Outstanding credit · all dates</span><b>${money(outstanding)}</b></div></section>
    </div>
    <section class="card quickstrip" aria-labelledby="quick-title"><div class="quickhead"><h2 id="quick-title">Quick actions</h2><span>Frequently used tasks</span></div><div class="quickgrid">${quickActions.map(([label,detail,action,symbol,tone])=>`<button type="button" class="quicktask ${tone}" data-action="${action}"><span class="quickicon" aria-hidden="true">${dashboardIcon(symbol)}</span><span class="quicktext"><strong>${label}</strong><small>${detail}</small></span></button>`).join('')}</div></section>
    <div class="lower">
      <section class="card panel"><div class="panelhead"><div><h2>Top-selling items</h2><p class="sub">Ranked by sales before tax, discounts and returns</p></div>${dashboardButton('View items ›','dashboard-page:Reports')}</div><div>${bestsellers.length?bestsellers.map((item,index)=>`<div class="itemrow"><span class="rank">0${index+1}</span><div><div class="itemname"><b>${escape(item.name)}</b><small>${item.qty} sold</small></div><div class="progress"><i style="width:${Math.round(item.total/bestsellers[0].total*100)}%"></i></div></div><b class="amount">${money(item.total)}</b></div>`).join(''):'<div class="empty">No item-level data for this period.</div>'}</div></section>
      <section class="card panel"><div class="panelhead"><div><h2>Stock to watch</h2><p class="sub">Tracked items with 5 units or fewer</p></div>${dashboardButton('View stock ›','dashboard-page:Stock')}</div><div>${lowStock.length?lowStock.slice(0,5).map(item=>`<div class="stockrow"><span class="tileicon amber">${dashboardIcon('box')}</span><div><b>${escape(item.name)}</b><small>SKU ${escape(item.id)}</small></div><span class="badge ${item.stock?'amber':'red'}">${item.stock?item.stock+' left':'Sold out'}</span></div>`).join('')+`<p class="stocknote"><strong>${lowStock.length} item${lowStock.length===1?'':'s'}</strong> require attention. Review stock before the next service.</p>${dashboardButton('Create purchase order','dashboard-purchases','small','plus').replace('class="btn small"','class="btn small" style="margin-top:13px"')}`:'<div class="empty">No low-stock items.</div>'}</div></section>
    </div>
    <section class="card tablecard"><div class="panelhead"><div><h2>Recent transactions</h2><p class="sub">Completed bills within the selected period</p></div><div class="tabletools"><input type="search" class="search" id="dashboard-search" aria-label="Search receipts" placeholder="Search receipt or customer" value="${escape(dashboardSearch)}"><select class="datefield" id="dashboard-payment-filter" aria-label="Filter payment"><option value="">All payments</option>${[...tenders,'Credit','Split','Online'].map(method=>`<option ${dashboardPayment===method?'selected':''}>${method}</option>`).join('')}</select>${dashboardButton('Export','dashboard-export','small','download')}${dashboardButton('View all ›','receipts','small')}</div></div><div id="dashboard-transaction-results">${dashboardTransactions([...receipts].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)))}</div></section>
    <div class="footnote"><span>Eromart POS</span><span>Currency: INR (₹)</span></div>
  </div>`;
}


function register() {
  const order = activeOrder();
  const customer=state.customers.find(item=>item.id===order?.customerId);
  const categories = ['All', ...categoryNames(state)];
  const drafts = [...state.orders].sort((a,b) => a.number - b.number);
  return header('Billing','Build a bill, send a kitchen ticket and take payment', btn('New bill','new',true)) +
    (state.kitchen.locations.length>1?'<div class="controls stock-tabs">'+locationField('Kitchen',order?.location ?? saleLocation,'sale-location',Boolean(order?.lines.length||order?.gateway))+'</div>':'')+
    '<div class="bill-tabs" aria-label="Open bills">'+drafts.map(draft=>
      `<button type="button" data-action="open:${draft.id}" aria-pressed="${draft.id===selectedId}">Bill ${draft.number} · ${modeLabel(draft)}</button>`).join('')+'</div>'+
    '<div class="register-grid"><section class="panel catalog"><div class="catalog-top"><div class="segments">'+modes.map(m=>
      '<button data-mode="'+m+'" aria-pressed="'+(mode===m)+'">'+t(m)+'</button>').join('')+'</div><div class="catalog-tools"><label class="search">'+
      icon(10)+'<input id="product-search" type="search" placeholder="'+t('Name, code or barcode')+'" aria-label="'+t('Find an item')+'" value="'+escape(search)+'"></label>'+
      '<button type="button" data-action="toggle-photos" aria-pressed="'+usePhotoGrid()+'">'+t('Photo grid')+'</button></div></div>'+
      '<div class="categories" aria-label="Menu categories">'+categories.map(c=>'<button data-category="'+escape(c)+'" data-tone="'+(categoryTones.get(c) ?? 'sky')+'" aria-pressed="'+(category===c)+'">'+escape(t(c))+'</button>').join('')+'</div>'+
      (order?.external?'':counter.comboCards())+'<div class="product-grid'+(usePhotoGrid()?' has-photos':'')+'" id="products">'+products()+'</div>'+
      (usePhotoGrid()?'<p class="menu-photo-credits"><a href="/images/credits.md" target="_blank" rel="noopener">'+t('Photo credits')+'</a></p>':'')+'</section>'+
    '<section class="panel cart"><div class="panel-head"><div><h2>'+t('Current order')+'</h2><p>'+ (order ? modeLabel(order) : t(mode)) +'</p></div>'+(order?.external?'<span class="badge">'+escape(order.external.reference)+'</span>':order?.table ? '<span class="badge">Table '+order.table+'</span>' : '')+'</div>'+
    '<div class="bill-customer"><div><b>'+escape(customer?.name ?? t('Walk-in customer'))+'</b>'+
    (customer?.phone?'<small>'+escape(customer.phone)+'</small>':'')+'</div><div class="controls">'+
    (order?.gateway?'':btn(customer?'Change customer':'Add customer','bill-customer')+
      (order?.table?btn('Change table','change-table'):''))+'</div></div>'+
    (order?.lines.length ? '<ul class="cart-lines">'+order.lines.map(line=>'<li><div><b>'+escape(itemName(line))+'</b>'+(line.comboName?'<small>'+escape(line.comboName)+'</small>':'')+'<small>'+ (line.sent ? line.sent + ' sent to kitchen' : money(line.price)+' each') +'</small>'+
      (line.sent&&!order.external?btn('Cancel sent item','cancel-ticket:'+line.id):line.comboGroup&&order.lines.find(row=>row.comboGroup===line.comboGroup)===line?btn('Remove meal','combo-remove:'+line.comboGroup):'')+'</div>'+
      (line.comboGroup||order.external?'<span>Qty '+line.qty+'</span>':'<div class="stepper"><button data-minus="'+line.id+'" aria-label="Remove one '+escape(line.name)+'" '+(line.qty<=line.sent?'disabled':'')+'>−</button><span>'+line.qty+'</span><button data-plus="'+line.id+'" aria-label="Add one '+escape(line.name)+'">+</button></div>')+'<strong>'+money(line.qty*line.price)+'</strong></li>').join('')+'</ul>' :
      '<div class="empty"><b>'+t('Your order is empty')+'</b><span>'+t('Add an item from the menu to begin.')+'</span></div>')+
    (order?.lines.length ? '<label class="order-note">'+t('Kitchen note')+'<input id="order-note" maxlength="180" value="'+escape(order.note)+'" placeholder="Optional"></label>' : '')+
    cartFooter(order)+'</section></div>';
}

function products() {
  const q = search.trim().toLowerCase();
  const visible = state.menu.filter(item => item.active && (category === 'All' || categoryMatches(item.category,category)) &&
    [item.name,item.id,item.barcode,...Object.values(item.names ?? {})].some(value=>value?.toLowerCase().includes(q)));
  const photos=usePhotoGrid();
  const location=activeOrder()?.location ?? saleLocation;
  return visible.map(item => {
    const available=availableUnits(state,item,location);
    const tone=categoryTones.get(item.category) ?? 'sky';
    const photo=photos?'<span class="product-visual">'+(photoIds.has(item.id)?
      '<img data-item-photo="'+escape(item.id)+'" alt="" decoding="async">':starterPhoto(item)?
      '<img src="'+starterPhoto(item)+'" alt="" loading="lazy" decoding="async">':icon(3))+'</span>':'';
    return '<button class="product" data-tone="'+tone+'" data-product="'+escape(item.id)+'" '+(available===0||activeOrder()?.external?'disabled':'')+'>'+photo+'<span class="product-top"><span class="diet '+escape(item.diet)+
    '" aria-label="'+(item.diet==='veg'?'Vegetarian':'Non-vegetarian')+'"></span><small class="product-code" data-tone="'+tone+'">'+escape(item.id)+'</small></span><b>'+escape(itemName(item))+
    '</b>'+(item.optionType?'<small>'+escape(item.optionType+' for '+(state.menu.find(parent=>parent.id===item.parentId)?.name ?? 'menu item'))+'</small>':'')+
    '<strong>'+money(item.price)+'</strong>'+(available===undefined?'':'<small>'+(available===0?t('Sold out'):available+(!stockedDish(item)?' can be made':' in stock'))+'</small>')+'</button>';
  }).join('') ||
    '<div class="empty"><b>'+t('No matching items')+'</b><span>'+t('Try another name, code, barcode, or category.')+'</span></div>';
}

function cartFooter(order) {
  const totals = amount(order ?? {lines:[]},state.taxBasisPoints);
  return '<footer class="cart-footer"><div><span>'+t('Subtotal')+'</span><b>'+money(totals.subtotal)+'</b></div>'+
    (totals.discount ? '<div><span>'+t('Discount')+'</span><b>−'+money(totals.discount)+'</b></div>' : '')+'<div><span>'+t('Tax')+((order?.untaxed ?? state.taxOff)?' (off)':'')+'</span><b>'+money(totals.tax)+'</b></div>'+
    (order&&!order.gateway ? '<div class="controls bill-tools">'+(order.lines.length&&!order.external?btn('Discount','discount'):'')+
      (state.kitchen.posting==='prepare'&&order.lines.some(line=>line.qty>(line.prepared ?? []).reduce((total,entry)=>total+entry.qty,0)&&state.menu.some(item=>item.id===(line.productId ?? line.id)&&!stockedDish(item)))?
        btn('Confirm preparation','prepare-order'):'')+(order.lines.some(line=>line.sent)||order.external?'':btn('Clear bill','clear-bill'))+'</div>' : '')+
    '<div class="total"><span>'+t('Total')+'</span><b>'+money(totals.total)+'</b></div>'+
    (order?.gateway?'<p>Online payment pending. The ingredients and stock for this bill are reserved.</p>':'')+
    '<div class="cart-actions"><button data-action="send" '+(!order?.lines.some(line=>line.qty>line.sent)||order.gateway?'disabled':'')+'>'+t('Save KOT')+'</button>'+
    '<button data-action="send-print" '+(!order?.lines.some(line=>line.qty>line.sent)||order.gateway?'disabled':'')+'>'+t('Save & print KOT')+'</button>'+
    '<button class="primary" data-action="payment" '+(!order?.lines.length?'disabled':'')+'>'+t(order?.gateway?'Resume payment':'Take payment')+'</button></div></footer>';
}

function floor() {
  return '<div id="tables-workspace"></div>';
}

function kitchen() {
  const select=(id,label,values,value)=>`<select class="datefield" id="kt-${id}" aria-label="${label}">${values.map(([v,l])=>`<option value="${escape(v)}" ${v===value?'selected':''}>${escape(l)}</option>`).join('')}</select>`;
  return `<div class="kitchen-display ${kitchenExpanded?'expanded':''}"><header class="khead"><div class="ktitle"><div><h1>Kitchen orders</h1><p>Manage preparation, readiness and order fulfilment.</p></div></div><div class="kstatus"><span class="datecaption">${new Date().toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</span><span class="registerstatus"><i class="dot"></i>Counter 01 <small>· Demo</small></span><button class="iconbtn" data-kact="full" title="${kitchenExpanded?'Exit expanded display':'Expand kitchen display'}" aria-label="${kitchenExpanded?'Exit expanded display':'Expand kitchen display'}">${ktIcon(kitchenExpanded?'shrink':'expand')}</button>${ktButton('Demo order','add','primary','plus')}</div></header><div id="kt-summary" class="ksummary">${ktSummary()}</div><div class="workbar"><nav class="tabs" aria-label="Kitchen views">${ktTabs()}</nav><div class="tools"><input class="search" id="kt-query" value="${escape(kitchenQuery)}" placeholder="Search KOT, table, item" aria-label="Search kitchen orders">${select('type','Order type',[['','All order types'],...modes.map(x=>[x,x])],kitchenType)}${select('station','Preparation station',[['','All stations'],...ktStations().map(x=>[x,x])],kitchenStation)}${select('sort','Sort',[['priority','Priority first'],['oldest','Oldest first'],['newest','Newest first']],kitchenSort)}</div></div><div id="kt-meta" class="boardmeta">${ktMeta()}</div><div id="kt-workspace">${ktWorkspace()}</div><div class="bottomnote">Eromart POS · Kitchen display · Local register data</div></div>`;
}

// Kitchen display styling and controls follow the supplied Kitchen Orders reference.
const ktPaths={
  bill:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2m4 0h2m-8 4h2m4 0h2"/>',
  chef:'<path d="M6 14a4 4 0 1 1 1-7 5 5 0 0 1 10 0 4 4 0 1 1 1 7v6H6zM6 17h12"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  alert:'<path d="M12 3 2 20h20zM12 9v5m0 3h.01"/>',
  receipt:'<path d="M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6m-6 4h6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  print:'<path d="M6 9V3h12v6M6 17H3v-7h18v7h-3M6 14h12v7H6z"/>',
  dots:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  expand:'<path d="M8 3H3v5m13-5h5v5m0 8v5h-5M3 16v5h5"/>',
  shrink:'<path d="M3 8h5V3m13 5h-5V3m0 18v-5h5M8 21v-5H3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  x:'<path d="m6 6 12 12M18 6 6 18"/>',
  flag:'<path d="M5 21V3m0 1h13l-3 4 3 4H5"/>',
  undo:'<path d="M9 5 4 10l5 5M4 10h11a5 5 0 0 1 0 10"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>'
};
const ktIcon=name=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ktPaths[name] ?? ktPaths.receipt}</svg>`;
const ktButton=(label,action,classes='',ic='',id='')=>`<button type="button" class="btn ${classes}" data-kact="${action}"${id?` data-kid="${escape(id)}"`:''}>${ic?ktIcon(ic):''}${escape(label)}</button>`;
const ktActive=ticket=>['New','Preparing','Ready'].includes(ticket.status);
const ktTarget=()=>state.kitchen.displayTarget ?? 20;
const ktLate=ticket=>['New','Preparing'].includes(ticket.status)&&(ticket.dueAt?Date.now()>=Date.parse(ticket.dueAt):Date.now()-Date.parse(ticket.createdAt)>=ktTarget()*60000);
const ktQty=line=>Math.max(0,line.qty-(line.cancelled ?? 0));
const ktDone=(ticket,line)=>Boolean(line.done||['Ready','Served'].includes(ticket.status)||!ktQty(line));
const ktDuration=(start,end=Date.now())=>{
  if (!start||!Number.isFinite(new Date(start).getTime())) return '—';
  const seconds=Math.max(0,Math.floor((new Date(end)-new Date(start))/1000));
  return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
};
const ktTime=value=>value?new Date(value).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:true}):'—';
function ktStation(line) {
  const product=state.menu.find(item=>line.id?item.id===(line.productId ?? line.id):item.name===line.name);
  if (line.station||product?.station) return line.station||product.station;
  if (/beverage|drink|coffee|tea/i.test(line.category||product?.category||'')) return 'Beverages';
  return /^B\d/.test(line.id||product?.id||'')||/bread|cake|pastr|baker/i.test(line.category||product?.category||'')?'Bakery':'Kitchen';
}
const ktStations=()=>[...new Set(['Kitchen','Bakery','Beverages',...state.tickets.flatMap(ticket=>ticket.lines.map(ktStation))])];
function ktFiltered(history=kitchenView==='history') {
  const query=kitchenQuery.trim().toLowerCase();
  return state.tickets.filter(ticket=>history?!ktActive(ticket):ktActive(ticket)).filter(ticket=>
    (!kitchenType||ticket.mode===kitchenType)&&(!kitchenStation||ticket.lines.some(line=>ktStation(line)===kitchenStation))&&
    (!query||[ticket.id,ticket.table,ticket.mode,ticket.note,ticket.cancellationReason,...ticket.lines.flatMap(line=>[line.name,line.modifier])].join(' ').toLowerCase().includes(query))&&
    (history||!kitchenFocus||(kitchenFocus==='delayed'?ktLate(ticket):ticket.status===kitchenFocus)))
    .sort((a,b)=>kitchenSort==='newest'?Date.parse(b.createdAt)-Date.parse(a.createdAt):kitchenSort==='oldest'?Date.parse(a.createdAt)-Date.parse(b.createdAt):Number(Boolean(b.rush))-Number(Boolean(a.rush))||Date.parse(a.createdAt)-Date.parse(b.createdAt));
}
function ktSummary() {
  const active=state.tickets.filter(ktActive);
  const cards=[['New orders',active.filter(x=>x.status==='New').length,'bill','','New'],['Preparing',active.filter(x=>x.status==='Preparing').length,'chef','amber','Preparing'],['Ready to serve',active.filter(x=>x.status==='Ready').length,'check','green','Ready'],['Delayed',active.filter(ktLate).length,'alert','red','delayed'],['Served today',state.tickets.filter(x=>x.status==='Served'&&x.servedAt&&localDay(new Date(x.servedAt))===localDay()).length,'receipt','purple','history']];
  return cards.map(([label,value,ic,color,action])=>`<button class="card ${kitchenView==='history'?action==='history'?'selected':'':kitchenFocus===action?'selected':''}" data-kact="summary" data-kid="${action}" aria-pressed="${kitchenView==='history'?action==='history':kitchenFocus===action}"><span class="tileicon ${color}">${ktIcon(ic)}</span><span><span class="slabel">${label}</span><span class="svalue">${value}</span></span></button>`).join('');
}
function ktTabs() {
  return [['board','Live orders',state.tickets.filter(ktActive).length],['items','Item summary',null],['history','History',state.tickets.filter(x=>!ktActive(x)).length]].map(([view,label,n])=>`<button class="tab ${view===kitchenView?'active':''}" data-kact="view" data-kid="${view}" aria-pressed="${view===kitchenView}">${label}${n===null?'':` <span class="num">${n}</span>`}</button>`).join('');
}
function ktMeta() {
  const list=ktFiltered();
  const units=list.filter(ticket=>!ticket.kind&&['New','Preparing'].includes(ticket.status)).reduce((sum,ticket)=>sum+ticket.lines.filter(line=>!ktDone(ticket,line)&&(!kitchenStation||ktStation(line)===kitchenStation)).reduce((n,line)=>n+ktQty(line),0),0);
  return `<span>${kitchenView==='history'?`${list.length} completed or cancelled tickets`:kitchenView==='items'?`${units} units awaiting preparation`:`${list.length} active ticket${list.length===1?'':'s'}`}${kitchenFocus&&kitchenView!=='history'?` · ${ktButton('Clear status filter','clear','ghost')}`:''}</span>${kitchenView==='history'?'':`<div class="legend"><span><i style="background:#b34d51"></i> Delayed</span><span><i style="background:#bd8a37"></i> Priority</span><button class="targetlabel" data-kact="settings" title="Kitchen display settings">Target: ${ktTarget()} min</button></div>`}`;
}
function ktCard(ticket) {
  const count=ticket.lines.filter(line=>ktDone(ticket,line)).length;
  const late=ktLate(ticket), ready=ticket.status==='Ready';
  const start=ready?(ticket.handoffAt||ticket.readyAt||ticket.createdAt):ticket.createdAt;
  const ic=(name,act,label)=>`<button class="iconbtn" data-kact="${act}" data-kid="${escape(ticket.id)}" title="${label}" aria-label="${label} ${escape(ticket.id)}">${ktIcon(name)}</button>`;
  return `<article class="ticket ${late?'late':''} ${ticket.rush?'rush':''}" data-kticket="${escape(ticket.id)}"><div class="tickethead"><div><button class="ticketid" data-kact="detail" data-kid="${escape(ticket.id)}">${escape(ticket.id)}</button><div class="ticketref">Received ${ktTime(ticket.createdAt)}${ticket.table?' · Table '+escape(ticket.table):''}</div></div><div class="timer ${late?'late':''}" title="${ready&&(ticket.readyAt||ticket.handoffAt)?'Time waiting for handoff':'Time since order received'}">${ktIcon('clock')}<span data-ktimer="${escape(ticket.id)}">${ktDuration(start)}</span></div></div><div class="ticketmeta"><span class="badge ${{'Dine-in':'purple',Pickup:'amber',Delivery:'blue'}[ticket.mode]||''}">${escape(ticket.mode)}</span>${ticket.kind?'<span class="badge red">Cancellation</span>':''}${ticket.rush?'<span class="badge amber">Priority</span>':''}${late?'<span class="badge red">Delayed</span>':''}${ready?'<span class="badge green">Ready for handoff</span>':''}</div><div class="itemlist">${ticket.lines.map((line,index)=>`<label class="kitem ${ktDone(ticket,line)?'done':''}"><input type="checkbox" data-kitem="${index}" data-kid="${escape(ticket.id)}" ${ktDone(ticket,line)?'checked':''} ${ticket.status!=='Preparing'||ticket.kind||!ktQty(line)?'disabled':''} aria-label="${escape(line.name)} prepared"><span class="qty">${ktQty(line)} ×</span><span class="iname">${escape(line.name)}<small>${escape(ktStation(line))}${line.modifier?' · '+escape(line.modifier):''}${line.cancelled?' · '+line.cancelled+' cancelled':''}</small></span></label>`).join('')}</div>${ticket.note?`<div class="note">${ktIcon('receipt')}<span>${escape(ticket.note)}</span></div>`:''}<div class="ticketprogress"><span>${count} of ${ticket.lines.length} lines prepared</span><div class="progress"><i style="width:${ticket.lines.length?count/ticket.lines.length*100:0}%;background:#45917a"></i></div></div><div class="ticketfoot">${ic('print','print','Print')}${ic('dots','detail','Options for')}${ktButton(ticket.kind?'Acknowledge cancellation':{New:'Start preparing',Preparing:'Mark ready',Ready:'Mark served'}[ticket.status],'advance','primary','',ticket.id)}</div></article>`;
}
function ktWorkspace() {
  const list=ktFiltered();
  if (kitchenView==='board') return `<div class="board">${[['New','#426c9b','#e9f0fa'],['Preparing','#95631e','#fff1db'],['Ready','#237558','#e7f4ed']].map(([stage,color,tint])=>{const rows=list.filter(ticket=>ticket.status===stage);return `<section class="lane" style="--stage:${color};--tint:${tint}"><div class="lanehead"><h2><i class="stage-dot"></i>${stage}</h2><span class="badge">${rows.length}</span></div><div class="lanebody">${rows.length?rows.map(ktCard).join(''):`<div class="laneempty"><div>${ktIcon('check')}No ${stage.toLowerCase()} orders</div></div>`}</div></section>`;}).join('')}</div>`;
  if (kitchenView==='items') {
    const groups=new Map();
    list.filter(ticket=>!ticket.kind&&['New','Preparing'].includes(ticket.status)).forEach(ticket=>ticket.lines.filter(line=>!ktDone(ticket,line)&&(!kitchenStation||ktStation(line)===kitchenStation)).forEach(line=>{
      const station=ktStation(line),key=JSON.stringify([station,line.name,line.modifier||'']);
      const row=groups.get(key)||{station,name:line.name,modifier:line.modifier,qty:0,tickets:new Set()};
      row.qty+=ktQty(line); row.tickets.add(ticket.id); groups.set(key,row);
    }));
    return `<section class="card summarypanel"><h2>Items to prepare</h2><p class="sub">Combined quantities across new and preparing tickets, grouped by station and instructions.</p><div class="summarygrid">${ktStations().filter(station=>!kitchenStation||station===kitchenStation).map(station=>`<section class="station"><h3>${escape(station)}</h3>${[...groups.values()].filter(row=>row.station===station).sort((a,b)=>b.qty-a.qty).map(row=>`<div class="stationline"><span>${escape(row.name)}<small>${escape(row.modifier||'Standard')} · ${row.tickets.size} ticket(s)</small></span><b>${row.qty}</b></div>`).join('')||'<div class="empty">Nothing pending</div>'}</section>`).join('')}</div></section>`;
  }
  return `<section class="card history"><div class="panelhead"><div><h2>Order history</h2><p class="sub">Review served and cancelled tickets or recall a served ticket.</p></div>${ktButton('Export','export','small','download')}</div><div class="tablewrap" tabindex="0" role="region" aria-label="Kitchen order history"><table><thead><tr><th>KOT</th><th>Order type</th><th>Received</th><th>Finished</th><th>Prep time</th><th>Status</th><th class="right">Actions</th></tr></thead><tbody>${list.map(ticket=>`<tr><td><button class="ticketid" data-kact="detail" data-kid="${escape(ticket.id)}">${escape(ticket.id)}</button><small>${ticket.lines.reduce((n,line)=>n+ktQty(line),0)} items${ticket.kind?' · Cancellation':''}</small></td><td>${escape(ticket.mode)} ${escape(ticket.table)}</td><td>${time(ticket.createdAt)}</td><td>${ticket.servedAt||ticket.cancelledAt?time(ticket.servedAt||ticket.cancelledAt):'—'}</td><td>${ticket.readyAt?ktDuration(ticket.createdAt,ticket.readyAt):'—'}</td><td><span class="badge ${ticket.status==='Served'?'green':'red'}">${escape(ticket.status)}</span></td><td class="right"><button class="btn small" data-kact="print" data-kid="${escape(ticket.id)}" aria-label="Print ${escape(ticket.id)}">${ktIcon('print')}</button> ${ticket.status==='Served'&&!ticket.kind?ktButton('Recall','recall','small','undo',ticket.id):''}</td></tr>`).join('')||'<tr><td colspan="7" class="empty">No matching tickets.</td></tr>'}</tbody></table></div></section>`;
}
function refreshKitchen() {
  if (page!=='Kitchen') return;
  const focused=document.activeElement;
  const act=focused?.dataset.kact, id=focused?.dataset.kid, item=focused?.dataset.kitem;
  document.querySelector('#kt-summary').innerHTML=ktSummary();
  document.querySelector('.kitchen-display .tabs').innerHTML=ktTabs();
  document.querySelector('#kt-meta').innerHTML=ktMeta();
  document.querySelector('#kt-workspace').innerHTML=ktWorkspace();
  if (!focused?.isConnected) {
    const candidates=[...document.querySelectorAll('.kitchen-display button,.kitchen-display [data-kitem]')];
    const replacement=candidates.find(el=>item!==undefined?el.dataset.kitem===item&&el.dataset.kid===id:el.dataset.kact===act&&el.dataset.kid===id);
    (replacement||document.querySelector('.kitchen-display .tab.active'))?.focus({preventScroll:true});
  }
}
function ktModal(title,body) {openModal(title,`<div class="kitchen-modal">${body}</div>`);}
const ktFooter=label=>`<div class="modalactions">${ktButton('Cancel','close')}<button class="btn primary" type="submit">${label}</button></div>`;
function ktDetail(ticket) {
  const row=(label,value)=>`<div class="modalrow"><span>${escape(label)}</span><b>${escape(value)}</b></div>`;
  ktModal('Ticket '+ticket.id,row('Status',ticket.status)+row('Order type',ticket.mode+(ticket.table?' · '+ticket.table:''))+row('Received',time(ticket.createdAt))+row('Preparation started',ktTime(ticket.startedAt))+row('Ready',ktTime(ticket.readyAt))+row('Served',ktTime(ticket.servedAt))+row('Priority',ticket.rush?'Priority':'Normal')+(ticket.note?row('Instructions',ticket.note):'')+(ticket.cancellationReason?row('Cancellation reason',ticket.cancellationReason):'')+'<div class="itemsheading">Order items</div>'+ticket.lines.map(line=>row(ktQty(line)+' × '+line.name+(line.modifier?' · '+line.modifier:''),ktDone(ticket,line)?'Prepared':'Pending')).join('')+`<div class="modalactions">${ktButton('Print','print','','print',ticket.id)}${ktActive(ticket)&&!ticket.kind?ktButton(ticket.rush?'Remove priority':'Set priority','rush','','flag',ticket.id)+ktButton('Cancel ticket','cancel','danger','',ticket.id):ticket.status==='Served'&&!ticket.kind?ktButton('Recall','recall','','undo',ticket.id):''}${ktButton('Done','close','primary')}</div>`);
}
function ktOrderLine() {
  return `<div class="orderline"><select name="item" aria-label="Menu item">${state.menu.filter(item=>item.active).map(item=>`<option value="${escape(item.id)}">${escape(item.name)}</option>`).join('')}</select><input name="qty" type="number" min="1" max="100" value="1" required aria-label="Quantity"><button type="button" class="iconbtn" data-kact="removeLine" title="Remove item" aria-label="Remove item">${ktIcon('x')}</button></div>`;
}
async function ktAction(action,id,button) {
  const ticket=state.tickets.find(item=>item.id===id);
  switch(action) {
    case 'view': kitchenView=id; kitchenFocus=''; refreshKitchen(); break;
    case 'summary': if(id==='history'){kitchenView='history';kitchenFocus='';}else{kitchenView='board';kitchenFocus=kitchenFocus===id?'':id;} refreshKitchen(); break;
    case 'clear': kitchenFocus=''; refreshKitchen(); break;
    case 'close': modal.close(); break;
    case 'detail': if(ticket) ktDetail(ticket); break;
    case 'print': if(ticket) print(kitchenReceipt(ticket,state.receiptSettings)); break;
    case 'rush': save(next=>{const row=next.tickets.find(x=>x.id===id);row.rush=!row.rush;}); refreshKitchen(); ktDetail(state.tickets.find(x=>x.id===id)); status('Priority updated'); break;
    case 'advance':
      if(!ticket||!ktActive(ticket)) return;
      if(ticket.status==='Preparing'&&!ticket.kind&&ticket.lines.some(line=>!ktDone(ticket,line))) {
        ktModal('Mark '+id+' ready?',`<p>Some item lines are still unchecked. Confirm that all items are prepared before moving this ticket to Ready.</p><div class="modalactions">${ktButton('Back','close')}${ktButton('Confirm ready','forceReady','primary','',id)}</div>`); break;
      }
      // fall through: the existing POS transition posts inventory exactly once.
    case 'forceReady':
      if(action==='forceReady'&&ticket?.status!=='Preparing') return;
      save(next=>advanceTicket(next,id)); refreshKitchen(); modal.close(); status(id+' · '+state.tickets.find(x=>x.id===id).status); break;
    case 'cancel': ktModal('Cancel '+id+'?',`<p>This cancels the kitchen ticket only. Billing, refunds and stock adjustments must be handled separately in the POS.</p><form id="kt-cancel-form" data-id="${escape(id)}"><label class="field">Reason<input name="reason" required maxlength="180" placeholder="Reason for cancellation"></label>${formError}${ktFooter('Cancel ticket')}</form>`); break;
    case 'recall': ktModal('Recall '+id+'?',`<p>Move this served ticket back to Ready for handoff. Prepared items will remain checked.</p><div class="modalactions">${ktButton('Back','close')}${ktButton('Recall ticket','confirmRecall','primary','',id)}</div>`); break;
    case 'confirmRecall': save(next=>recallKitchenTicket(next,id)); kitchenView='board'; kitchenFocus=kitchenQuery=kitchenType=kitchenStation=''; render(); modal.close(); status(id+' recalled'); break;
    case 'full': {
      kitchenExpanded=!kitchenExpanded;
      const display=document.querySelector('.kitchen-display');
      display.classList.toggle('expanded',kitchenExpanded);
      button.innerHTML=ktIcon(kitchenExpanded?'shrink':'expand');
      button.title=button.ariaLabel=kitchenExpanded?'Exit expanded display':'Expand kitchen display';
      break;
    }
    case 'settings': ktModal('Kitchen display settings',`<form id="kt-settings-form"><label class="field">Preparation delay target (minutes)<input type="number" min="1" max="120" name="target" value="${ktTarget()}" required></label><p>Applies to New and Preparing tickets. Ready tickets show time waiting for handoff.</p>${formError}${ktFooter('Save settings')}</form>`); break;
    case 'add': ktModal('Add demo kitchen order',`<p>Simulate a new KOT received from billing. This creates an open demo bill in the register.</p><form id="kt-order-form"><div class="formgrid"><label class="field">Order type<select name="type" id="kt-newtype">${modes.map(mode=>`<option>${mode}</option>`).join('')}</select></label><label class="field">Table (dine-in only)<select name="table" id="kt-newtable" disabled><option value="">Choose a table</option>${diningRoom(state).tables.map(table=>`<option value="${escape(table.id)}" ${tableStatus(state,table)==='available'?'':'disabled'}>${escape(table.name)}</option>`).join('')}</select></label><label class="field formwide">Instructions<textarea name="note" maxlength="180" placeholder="Preparation or packing instructions"></textarea></label></div><b>Items</b><div id="kt-orderlines">${ktOrderLine()}</div>${ktButton('Add item','addLine','small','plus')}<label class="check"><input type="checkbox" name="rush"> Priority order</label>${formError}${ktFooter('Send to kitchen')}</form>`); break;
    case 'addLine': document.querySelector('#kt-orderlines').insertAdjacentHTML('beforeend',ktOrderLine()); break;
    case 'removeLine': {const lines=document.querySelector('#kt-orderlines');if(lines.children.length>1){button.closest('.orderline').remove();modal.querySelector('[data-kact="addLine"]').focus();}else status('Keep at least one item on the order.');break;}
    case 'export': {
      const rows=[['KOT','Type','Table','Status','Received','Ready','Served','Cancelled','Note','Cancellation reason'],...ktFiltered(true).map(row=>[row.id,row.mode,row.table,row.status,row.createdAt,row.readyAt,row.servedAt,row.cancelledAt,row.note,row.cancellationReason])];
      const quote=value=>'"'+String(value??'').replace(/^[=+@\-]/,"'$&").replaceAll('"','""')+'"';
      const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
      const anchor=document.createElement('a');anchor.href=url;anchor.download='Eromart_Kitchen_History.csv';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('History exported');break;
    }
  }
}
function ktSubmit(form,data) {
  if (form.id==='kt-settings-form') {
    const target=Number(data.get('target'));
    if(!Number.isInteger(target)||target<1||target>120) throw new Error('Enter a preparation target from 1 to 120 minutes.');
    save(next=>{next.kitchen.displayTarget=target;}); refreshKitchen(); status('Settings saved');
  } else if (form.id==='kt-cancel-form') {
    save(next=>cancelKitchenTicket(next,form.dataset.id,data.get('reason'))); refreshKitchen(); status('Ticket cancelled');
  } else if (form.id==='kt-order-form') {
    const ticket=save(next=>{
      const type=data.get('type'),table=data.get('table');
      if(type==='Dine-in'&&next.orders.some(order=>order.table===table)) throw new Error('This table already has an open bill.');
      const order=openOrder(next,type,table);
      order.note=data.get('note').trim(); order.demoKitchen=true;
      data.getAll('item').forEach((id,index)=>{
        const product=next.menu.find(item=>item.id===id), qty=Number(data.getAll('qty')[index]);
        if(!product||!Number.isSafeInteger(qty)||qty<1||qty>100) throw new Error('Choose a menu item and quantity from 1 to 100.');
        for(let i=0;i<qty;i++) addLine(order,product);
      });
      checkOrderStock(next,order);
      const ticket=makeTicket(next,order);ticket.rush=data.has('rush');ticket.demoKitchen=true;return ticket;
    });
    kitchenView='board'; kitchenFocus=kitchenQuery=kitchenType=kitchenStation=''; render(); status(ticket.id+' sent to kitchen');
  }
  modal.close();
}
function updateKitchenClock() {
  if(page!=='Kitchen') return;
  const signature=state.tickets.filter(ktLate).map(ticket=>ticket.id).join(',');
  if(signature!==kitchenLateSignature&&!modal.open&&!document.activeElement?.matches('.kitchen-display input,.kitchen-display select')) {kitchenLateSignature=signature;refreshKitchen();}
  document.querySelectorAll('[data-ktimer]').forEach(el=>{
    const ticket=state.tickets.find(ticket=>ticket.id===el.dataset.ktimer);
    if(ticket) el.textContent=ktDuration(ticket.status==='Ready'?(ticket.handoffAt||ticket.readyAt||ticket.createdAt):ticket.createdAt);
  });
}

function receiptTable(rows) {
  if (!rows.length) return '<div class="empty">'+icon(4)+'<b>No receipts in this view</b><span>Completed orders will appear here.</span></div>';
  return '<div class="table-wrap"><table><thead><tr><th>Receipt</th><th>Order type</th><th>Date and time</th><th>Payment</th><th class="numeric">Total</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
    rows.map(r=>'<tr><td><b>'+r.id+'</b>'+(r.customerName?'<small class="item-code">'+escape(r.customerName)+'</small>':'')+'</td><td>'+modeLabel(r)+
      '</td><td>'+time(r.createdAt)+'</td><td>'+r.method+'</td><td class="numeric"><b>'+money(r.total)+'</b></td><td>'+btn('View','receipt:'+r.id)+'</td></tr>').join('')+'</tbody></table></div>';
}
function receipts() {
  return header('Receipts','Find and reprint completed orders.')+'<div class="filterbar">'+dates()+'</div><section class="panel"><div class="panel-head"><label class="search">'+icon(10)+'<input id="receipt-search" type="search" aria-label="Search receipts" placeholder="Receipt number, customer or payment" value="'+escape(receiptSearch)+'"></label></div><div id="receipt-list">'+receiptResults()+'</div></section>';
}
function receiptResults() {
  return receiptTable(filterReceipts().filter(r=>[r.id,r.method,r.mode,r.table,r.customerName,r.customerPhone].some(v=>String(v||'').toLowerCase().includes(receiptSearch.trim().toLowerCase()))));
}

const cakePhoto=order=>'cake:'+order.id;
const pickupTime=order=>time(order.pickupAt);
function cakeBadge(order) {
  const label=cakeStatus(state,order);
  const late=isOpenCake(order)&&new Date(order.pickupAt)<new Date();
  return '<span class="badge" data-tone="'+(late?'rose':{Booked:'sky','In kitchen':'oat',Ready:'mint',Collected:'mint',Cancelled:'rose','Kitchen cancelled':'rose'}[label])+'">'+label+(late?' · late':'')+'</span>';
}
function cakes() {
  const planner=counter.pickupPlanner(state);
  const open=planner.open;
  const today=open.filter(order=>order.pickupAt.slice(0,10)===localDay());
  const rows=planner[cakeView] ?? planner.open;
  return header('Cake orders',today.length+' to collect today · '+open.length+' open · '+money(open.reduce((value,order)=>value+cakePaid(state,order),0))+' advance held',btn('New cake order','cake-new',true))+
    '<div class="filterbar"><div class="controls" aria-label="Pickup planner">'+[['today','Today'],['tomorrow','Tomorrow'],['overdue','Overdue'],['open','Open orders'],['done','Collected and cancelled']].map(([key,label])=>
      '<button type="button" data-action="cake-view:'+key+'" aria-pressed="'+(cakeView===key)+'"'+(cakeView===key?' class="primary"':'')+'>'+label+' · '+planner[key].length+'</button>').join('')+'</div></div>'+
    (rows.length?'<section class="panel table-wrap"><table><thead><tr><th>Order</th><th>Pickup</th><th>Customer</th><th>Cake</th><th>Status</th><th>Balance</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
      rows.map(order=>'<tr><td>'+order.number+'</td><td>'+pickupTime(order)+'</td><td>'+escape(order.customerName)+'<br><small>'+escape(order.phone)+'</small></td><td>'+escape(order.name)+' · '+order.weight/1000+' kg</td><td>'+
        cakeBadge(order)+'</td><td>'+(isOpenCake(order)?money(cakeDue(state,order)):'—')+'</td><td>'+btn('View order','cake:'+order.id)+'</td></tr>').join('')+'</tbody></table></section>':
      '<section class="panel empty"><b>'+(cakeView==='open'?'No open cake orders':'No completed cake orders')+'</b><span>Book a cake with its pickup time, message and advance.</span></section>');
}
const tenderChoice=label=>'<label>'+label+'<select name="method">'+tenders.map(method=>'<option>'+method+'</option>').join('')+'</select></label>';
function cakeEditor(id) {
  const order=state.cakeOrders.find(row=>row.id===id);
  const previous=state.cakeOrders[0];
  const field=(label,name,value,attributes='')=>'<label>'+label+'<input name="'+name+'" value="'+escape(value)+'" '+attributes+'></label>';
  openModal(order?'Edit cake order':'New cake order','<form id="cake-form" data-id="'+(order?.id ?? '')+'" data-operation="'+crypto.randomUUID()+'"><div class="operation-fields">'+
    field('Customer name','customerName',order?.customerName,'maxlength="80" required')+
    field('Phone','phone',order?.phone,'type="tel" maxlength="24" required')+
    field('Pickup date and time','pickupAt',order?.pickupAt,'type="datetime-local" required')+
    field('Cake','name',order?.name,'maxlength="80" required placeholder="Birthday cake"')+
    field('Flavour','flavour',order?.flavour,'maxlength="60" placeholder="Black forest"')+
    field('Weight (kg)','weight',order?order.weight/1000:'','type="number" min=".1" max="100" step=".001" required')+
    field('Price before tax (₹)','price',order?(order.price/100).toFixed(2):'','type="number" min=".01" max="9999999" step=".01" required')+
    field('Tax rate (%)','tax-rate',(order ?? previous)?((order ?? previous).taxBasisPoints/100):state.taxBasisPoints/100,'type="number" min="0" max="100" step=".01" required')+
    field('HSN (optional)','hsn',(order ?? previous)?.hsn,'inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8"')+'</div>'+
    '<label class="check"><input name="eggless" type="checkbox"'+(order?.eggless?' checked':'')+'> Eggless</label>'+
    field('Message on cake','message',order?.message,'maxlength="80"')+
    '<label>Notes<textarea name="notes" maxlength="300" rows="2">'+escape(order?.notes)+'</textarea></label>'+
    '<label>Design photo (optional)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>'+
    (order?'':'<div class="operation-fields">'+field('Advance paid (₹)','advance','','type="number" min="0" step=".01" placeholder="0.00"')+tenderChoice('Advance method')+'</div>')+
    '<p>'+((order?order.untaxed:state.taxOff)?'Tax is off for this order.':'Tax is added to the price.')+'</p>'+
    (order?.ticketId?'<p>Changing the cake or instructions restarts kitchen preparation. Price and customer details do not.</p>':'')+formError+
    '<div class="dialog-actions">'+btn('Cancel','close')+'<button class="primary">'+(order?'Save changes':'Book cake')+'</button></div></form>');
}
function viewCake(id) {
  const order=state.cakeOrders.find(row=>row.id===id);
  if (!order) return;
  const open=isOpenCake(order), due=cakeDue(state,order);
  const row=(label,value)=>'<div class="dashboard-modal-row"><span>'+label+'</span><strong>'+value+'</strong></div>';
  const entries=state.advances.filter(entry=>entry.orderId===id);
  openModal('Cake order '+order.number,'<p>'+cakeBadge(order)+'</p>'+
    (photoIds.has(cakePhoto(order))?'<div class="photo-preview"><img data-item-photo="'+cakePhoto(order)+'" alt="Cake design" decoding="async"></div>':'')+
    row('Pickup',pickupTime(order))+row('Customer',escape(order.customerName)+' · '+escape(order.phone))+
    row('Cake',escape(order.name)+' · '+order.weight/1000+' kg')+(order.flavour?row('Flavour',escape(order.flavour)):'')+row('Type',order.eggless?'Eggless':'With egg')+
    (order.message?row('Message',escape(order.message)):'')+(order.notes?row('Notes',escape(order.notes)):'')+
    row('Total with tax',money(cakeTotal(order)))+entries.slice().reverse().map(entry=>row(entry.kind==='Kept'?'Kept after cancellation':entry.kind+' · '+entry.method+' · '+time(entry.createdAt),money(Math.abs(entry.total)))).join('')+
    (open?row('Balance at pickup',money(due)):'')+(order.cancellationReason?row('Cancelled',escape(order.cancellationReason)):'')+
    '<div class="dialog-actions">'+btn('Print order','cake-print:'+id)+btn('Share confirmation','cake-share:'+id)+(order.receiptId?btn('View bill','receipt:'+order.receiptId):'')+
    (open?btn('Cancel order','cake-cancel:'+id)+btn('Edit','cake-edit:'+id)+(due?btn('Take advance','cake-advance:'+id):'')+
      (['Booked','Kitchen cancelled'].includes(cakeStatus(state,order))?btn('Send to kitchen','cake-send:'+id):'')+btn('Collect and bill','cake-collect:'+id,true):'')+'</div>');
  loadVisiblePhotos(modal);
}
function cakePayment(id,collect) {
  const order=state.cakeOrders.find(row=>row.id===id), due=cakeDue(state,order);
  openModal(collect?'Collect '+order.number:'Take advance','<p>Total '+money(cakeTotal(order))+' · Advance paid '+money(cakePaid(state,order))+'</p><p class="payment-total">'+money(due)+'</p>'+
    '<form id="'+(collect?'cake-collect-form':'cake-advance-form')+'" data-id="'+id+'" data-operation="'+crypto.randomUUID()+'">'+
    (due?tenderChoice('Payment method')+'<label id="cake-amount">'+(collect?'Cash received (₹)':'Advance amount (₹)')+'<input name="amount" type="number" min=".01" step=".01" required value="'+(due/100).toFixed(2)+'"'+(collect?'':' max="'+due/100+'"')+'></label>':'<p>Paid in full. No balance to collect.</p>')+
    (collect&&due?'<p>For a split payment, take one part with Take advance, then collect the balance.</p>':'')+
    formError+'<div class="dialog-actions">'+btn('Back','cake:'+id)+'<button class="primary">'+(collect?'Hand over and bill':'Record advance')+'</button></div></form>');
}
function cakeCancellation(id) {
  const order=state.cakeOrders.find(row=>row.id===id), paid=cakePaid(state,order);
  openModal('Cancel '+order.number,'<form id="cake-cancel-form" data-id="'+id+'"><label>Reason<input name="reason" maxlength="120" required></label>'+
    (paid?'<p>Advance paid '+money(paid)+'. Any amount you do not refund is recorded as income.</p><div class="operation-fields"><label>Refund (₹)<input name="refund" type="number" min="0" step=".01" max="'+paid/100+'" required value="'+(paid/100).toFixed(2)+'"></label>'+tenderChoice('Refund method')+'</div>':'')+
    formError+'<div class="dialog-actions">'+btn('Back','cake:'+id)+'<button class="primary">Cancel order</button></div></form>');
}
function customers() { return '<div id="customers-workspace"></div>'; }
function customerEditor(id, orderId='') {
  const customer=state.customers.find(item=>item.id===id);
  openModal(customer?'Edit customer':'Add customer','<form id="customer-form" data-id="'+(customer?.id ?? '')+'" data-order-id="'+escape(orderId)+'">'+
    '<label>Customer name<input name="name" maxlength="80" required value="'+escape(customer?.name)+'"></label>'+
    '<label>Phone<input name="phone" type="tel" maxlength="24" value="'+escape(customer?.phone)+'"></label>'+
    '<label>GSTIN (optional)<input name="gstin" maxlength="20" autocapitalize="characters" value="'+escape(customer?.gstin)+'"></label>'+
    '<label>Credit limit (₹)<input name="limit" type="number" min="0" max="99999999" step=".01" required value="'+((customer?.limit ?? 0)/100).toFixed(2)+'"></label>'+
    '<p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+
    (orderId?btn('Back','bill-customer:'+orderId):'')+'<button class="primary">'+t('Save customer')+'</button></div></form>');
}
function billingCustomerPicker(orderId) {
  let order=orderId?state.orders.find(item=>item.id===orderId):activeOrder();
  if (orderId&&!order) throw new Error('This bill is no longer open.');
  if (!order) {
    if (mode==='Dine-in') { navigate('Floor'); status('Choose a table first.'); return; }
    selectedId=save(next=>openOrder(next,mode,undefined,saleLocation).id);
    render();
    order=activeOrder();
  }
  if (order.gateway) throw new Error('Resolve the online payment before changing the customer.');
  openModal('Customer','<form id="bill-customer-form" data-order-id="'+order.id+'"><label>'+t('Customer')+
    '<select name="customer"><option value="">'+t('Walk-in customer')+'</option>'+
    state.customers.map(customer=>'<option value="'+customer.id+'"'+(customer.id===order.customerId?' selected':'')+'>'+
      escape(customer.name+(customer.phone?' · '+customer.phone:''))+'</option>').join('')+'</select></label>'+
    formError+'<div class="dialog-actions">'+btn('Add new customer','bill-customer-new:'+order.id)+
    '<button class="primary">'+t('Use customer')+'</button></div></form>');
}
function tableChangeEditor() {
  const order=activeOrder();
  if (!order?.table || order.gateway) throw new Error('Choose an open dine-in bill without a pending online payment.');
  openModal('Change table','<form id="change-table-form" data-order-id="'+order.id+'"><label>'+t('Table')+'<select name="table">'+
    diningRoom(state).tables.map(table=>{
      const occupied=state.orders.some(other=>other.id!==order.id&&other.table===table.id)||Boolean(table.reservation)||['cleaning','disabled'].includes(table.status);
      return '<option value="'+table.id+'"'+(table.id===order.table?' selected':'')+(occupied?' disabled':'')+'>'+
        escape(table.name)+(occupied?' · '+t('In use'):'')+'</option>';
    }).join('')+'</select></label><p>'+t('Open kitchen tickets will follow the new table.')+'</p>'+formError+
    '<div class="dialog-actions"><button class="primary">'+t('Change table')+'</button></div></form>');
}
function viewCustomer(customer) {
  const receipts=state.receipts.filter(receipt=>receipt.customerId===customer.id);
  openModal(escape(customer.name),'<p>Outstanding <b>'+money(customerDue(state,customer.id))+'</b> · Limit '+money(customer.limit)+'</p>'+
    (receipts.length?'<div class="table-wrap"><table><thead><tr><th>Bill</th><th>Outstanding</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
      receipts.map(receipt=>'<tr><td>'+receipt.id+'</td><td>'+money(creditDue(state,receipt))+'</td><td>'+btn('View bill','receipt:'+receipt.id)+'</td></tr>').join('')+
      '</tbody></table></div>':'<p>No bills yet.</p>'));
}
function collectionEditor(receipt) {
  const due=creditDue(state,receipt);
  openModal('Collect '+receipt.id,'<form id="collection-form" data-id="'+receipt.id+'" data-operation="'+crypto.randomUUID()+'">'+
    '<p>Outstanding '+money(due)+'</p><label>Amount received (₹)<input name="amount" type="number" min=".01" max="'+due/100+'" step=".01" required value="'+(due/100).toFixed(2)+'"></label>'+
    '<label>Collection method<select name="method">'+collectionMethods.map(method=>'<option>'+method+'</option>').join('')+'</select></label>'+
    '<label class="check"><input type="checkbox" required> Payment has been received</label>'+
    '<p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+btn('Back','receipt:'+receipt.id)+'<button class="primary">Record collection</button></div></form>');
}

function productSales(rows) {
  const totals = new Map();
  for (const receipt of rows) for (const line of receipt.lines) {
    const key = JSON.stringify([line.productId ?? line.id,line.name,line.category,line.hsn]);
    const item = totals.get(key) ?? { ...line, id:line.productId ?? line.id, qty:0, total:0 };
    item.qty += line.qty;
    item.total += line.price * line.qty;
    totals.set(key,item);
  }
  if (!totals.size) return '<p class="lane-empty">No items sold in this date range.</p>';
  return '<div class="table-wrap"><table><thead><tr><th>Item</th><th>Code</th><th>Category</th><th>HSN</th><th class="numeric">Qty</th><th class="numeric">Before discount and tax</th></tr></thead><tbody>'+
    [...totals.values()].map(item=>`<tr><td>${escape(item.name)}</td><td>${escape(item.id)}</td><td>${escape(item.category ?? '—')}</td><td>${escape(item.hsn || '—')}</td><td class="numeric">${item.qty}</td><td class="numeric">${money(item.total)}</td></tr>`).join('')+'</tbody></table></div>';
}
function categorySales(rows) {
  const categories = new Map();
  for (const receipt of rows) for (const line of receipt.lines) {
    const name=line.category || 'Uncategorized';
    const category=categories.get(name) ?? { qty:0, total:0 };
    category.qty+=line.qty;
    category.total+=line.price*line.qty;
    categories.set(name,category);
  }
  if (!categories.size) return '';
  return '<section class="panel report-section"><div class="panel-head"><div><h2>Category sales</h2><p>Before discounts, tax and refunds</p></div></div>'+
    '<div class="table-wrap"><table><thead><tr><th>Category</th><th class="numeric">Qty</th><th class="numeric">Sales</th></tr></thead><tbody>'+
    [...categories].sort(([a],[b])=>a.localeCompare(b)).map(([name,category])=>
      '<tr><td>'+escape(name)+'</td><td class="numeric">'+category.qty+'</td><td class="numeric">'+money(category.total)+'</td></tr>').join('')+
    '</tbody></table></div></section>';
}

function gstSection(rows,refunds) {
  if (!state.gst?.gstin && !rows.some(row=>row.gstin)) return '';
  const report=gstReport(state,rows,refunds);
  const table=(heads,lines)=>'<div class="table-wrap"><table><thead><tr>'+heads.map(([label,number])=>'<th'+(number?' class="numeric"':'')+'>'+label+'</th>').join('')+'</tr></thead><tbody>'+lines.join('')+'</tbody></table></div>';
  const amounts=row=>[row.taxable,row.tax/2,row.tax/2,row.tax].map(value=>'<td class="numeric">'+money(value)+'</td>').join('');
  const heads=[['Taxable value',1],['CGST',1],['SGST',1],['Total GST',1]];
  return '<section class="panel report-section"><div class="panel-head"><div><h2>GST report</h2><p>GST bills less returns in the selected dates</p></div>'+btn('Export GST CSV','gst-export')+'</div>'+
    (report.excluded?'<p>'+report.excluded+(report.excluded===1?' bill has':' bills have')+' no GST details and '+(report.excluded===1?'is':'are')+' not included.</p>':'')+
    (report.rates.length?table([['GST rate'],...heads],report.rates.map(row=>'<tr><td>'+row.rate/100+'%</td>'+amounts(row)+'</tr>'))+
      '<h3>By HSN</h3>'+table([['HSN'],['GST rate'],['Qty',1],...heads],report.hsn.map(row=>'<tr><td>'+escape(row.hsn || 'Not set')+'</td><td>'+row.rate/100+'%</td><td class="numeric">'+row.qty+'</td>'+amounts(row)+'</tr>')):
      '<p>No GST bills in these dates.</p>')+'</section>';
}
function gstCsv() {
  const decimal=value=>(value/100).toFixed(2);
  // A leading apostrophe stops spreadsheets from running typed names as formulas.
  const quote=value=>'"'+String(value ?? '').replace(/^(?=[=+@\t]|-\D)/,"'").replaceAll('"','""')+'"';
  const rows=gstReport(state,filterReceipts(),filterRefunds()).documents.map(row=>[localDay(new Date(row.createdAt)),row.type,row.id,row.original,row.gstin,row.customerName,row.customerGstin,
    row.rate/100,decimal(row.taxable),decimal(row.tax/2),decimal(row.tax/2),decimal(row.tax),decimal(row.taxable+row.tax)]);
  const headers=['Date','Document type','Document number','Original invoice','Seller GSTIN','Customer','Customer GSTIN','GST rate %','Taxable value','CGST','SGST','Total GST','Total'];
  const url=URL.createObjectURL(new Blob(['\ufeff'+[headers,...rows].map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download='eromart-gst-'+from+'-'+to+'.csv';
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function reports() {
  const rows = filterReceipts();
  const refunds = filterRefunds();
  const shift = state.shifts.find(item=>!item.closedAt);
  const paymentRows = rows.flatMap(receiptTenders);
  const refundPayments = refunds.flatMap(receiptTenders);
  return header('Sales reports','Review payments and export receipt data for a date range.',btn('Print summary','print-summary')+btn('Export CSV','export',true))+
    '<div class="filterbar">'+dates()+'</div><div class="payments">'+[...tenders,...(paymentRows.some(row=>row.method==='Online')||refundPayments.some(row=>row.method==='Online')?['Online']:[]),...(state.collections.some(row=>row.method==='Bank transfer')?['Bank transfer']:[])].map(m=>{
      const paid=paymentRows.filter(r=>r.method===m);
      const collected=state.collections.filter(r=>r.method===m && belongsToRange(r));
      const advances=state.advances.filter(r=>r.method===m && belongsToRange(r));
      const refunded=sum(refundPayments.filter(r=>r.method===m),'amount');
      return '<section class="panel metric" data-tone="'+paymentTones[m]+'"><div class="metric-label">'+m+'</div><strong>'+money(sum(paid,'amount')+sum(collected)+sum(advances)-refunded)+'</strong><small>'+paid.length+' payments'+
        (collected.length?' · '+money(sum(collected))+' collected on credit':'')+(advances.length?' · '+money(sum(advances))+' cake advances':'')+(refunded?' · '+money(refunded)+' refunded':'')+'</small></section>';
    }).join('')+'</div><section class="panel"><div class="panel-head"><div><h2>Sales ledger</h2><p>Sales '+money(sum(rows))+' · Refunds '+money(sum(refunds))+'</p></div><strong>Net '+money(sum(rows)-sum(refunds))+'</strong></div>'+receiptTable(rows)+'</section>'+gstSection(rows,refunds)+staffReport(rows,refunds)+
    (state.customers.length?'<section class="panel report-section"><div class="panel-head"><div><h2>Customer credit</h2><p>Current outstanding '+money(state.customers.reduce((total,customer)=>total+customerDue(state,customer.id),0))+'</p></div>'+
      '<strong>'+money(sum(state.collections.filter(belongsToRange)))+' collected</strong></div></section>':'')+
    '<section class="panel report-section"><div class="panel-head"><div><h2>Product sales</h2><p>Items sold before refunds</p></div></div>'+productSales(rows)+'</section>'+categorySales(rows)+
    (refunds.length?'<section class="panel report-section"><div class="panel-head"><h2>Refunds</h2></div><div class="table-wrap"><table><thead><tr><th>Refund</th><th>Bill</th><th>Time</th><th>Reason</th><th>Amount</th></tr></thead><tbody>'+
      refunds.map(r=>`<tr><td>${r.id}</td><td>${r.receiptId}</td><td>${time(r.createdAt)}</td><td>${escape(r.reason)}</td><td>${money(r.total)}</td></tr>`).join('')+'</tbody></table></div></section>':'')+
    '<section class="panel report-section"><div class="panel-head"><div><h2>Cash drawer shifts</h2><p>'+(shift?'Expected cash '+money(drawerTotal(state,shift)):'No shift open')+'</p></div><div class="controls">'+
    (shift?btn('Cash in','shift:in')+btn('Cash out','shift:out')+btn('Daily closing','closing-open',true):btn('Open shift','shift:open',true))+'</div></div>'+
    (shift?.movements.length?'<ul class="drawer-movements">'+shift.movements.map(m=>`<li>${time(m.createdAt)} · ${escape(m.reason)} · <b>${money(m.amount)}</b></li>`).join('')+'</ul>':'')+
    (state.shifts.some(s=>s.closedAt)?'<div class="table-wrap"><table><thead><tr><th>Opened</th><th>Closed</th><th>Expected</th><th>Counted</th><th>Difference</th></tr></thead><tbody>'+
    state.shifts.filter(s=>s.closedAt).map(s=>`<tr><td>${time(s.openedAt)}</td><td>${time(s.closedAt)}${s.closedBy?' · '+escape(s.closedBy):''}</td><td>${money(s.expected)}</td><td>${money(s.counted)}</td><td>${money(s.counted-s.expected)}</td></tr>`).join('')+'</tbody></table></div>':'')+'</section>';
}
function menu() {
  return header('Menu','Set prices and choose which items appear in the register.',btn('Meal combos','combos')+btn('Create category','category-new')+btn('Add item','menu:new',true))+
    '<section class="panel setting"><h2>Categories</h2><p>Create a category, then choose it when adding or editing an item.</p><div class="categories">'+
    categoryNames(state).map(name=>'<span class="badge">'+escape(name)+'</span>').join('')+'</div></section>'+
    '<section class="panel table-wrap"><table><thead><tr><th>Item</th><th>Code</th><th>Category</th><th>Price</th><th>Availability</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
    state.menu.map(item=>'<tr><td><b>'+escape(itemName(item))+'</b></td><td>'+escape(item.id)+'</td><td>'+escape(item.category)+'</td><td>'+money(item.price)+'</td><td><span class="badge">'+(item.active?'Active':'Paused')+'</span></td><td>'+btn('Edit','menu:'+item.id)+
      btn('Item photo','item-photo:'+item.id)+btn(item.recipe?.length?'Edit recipe':'Set recipe','recipe:'+item.id)+'</td></tr>').join('')+'</tbody></table></section>';
}
function categoryEditor() {
  openModal('Create category','<form id="category-form"><label>Category name<input name="name" maxlength="40" required></label>'+formError+
    '<div class="dialog-actions">'+btn('Cancel','close')+'<button class="primary">Create category</button></div></form>');
}
function locationField(label,value=stockLocation,name='location',disabled=false) {
  return '<label>'+label+'<select name="'+name+'"'+(disabled?' disabled':'')+'>'+
    state.kitchen.locations.map(location=>'<option value="'+location.id+'"'+(value===location.id?' selected':'')+'>'+escape(location.name)+'</option>').join('')+'</select></label>';
}
function stockOptions() {
  return '<option value="">Choose stock item</option>'+stockItems(state).filter(stockedDish).map(item=>
    '<option value="'+escape(item.id)+'">'+escape(item.name+' · '+(item.unit ?? 'pcs'))+'</option>').join('');
}
function kitchenTable(title,columns,rows) {
  return '<section class="panel report-section"><div class="panel-head"><h2>'+title+'</h2></div>'+
    (rows.length?'<div class="table-wrap"><table><thead><tr>'+columns.map(column=>'<th>'+column+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':
    '<p class="lane-empty">No records in this view.</p>')+'</section>';
}
function stockRows() {
  const q = stockSearch.trim().toLowerCase();
  const items = state.menu.filter(item => [item.name,item.category,item.id].some(value=>value.toLowerCase().includes(q)));
  if (!items.length) return '<div class="empty"><b>No matching items</b><span>Try another name, category or code.</span></div>';
  return '<div class="table-wrap"><table><thead><tr><th>Item</th><th>Category</th><th class="numeric">On hand</th><th>Value</th><th>Status</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
    items.map(item=>{
      const available=availableUnits(state,item,stockLocation);
      const recipe=!stockedDish(item);
    const label = available===undefined ? 'Untracked' : available===0 ? 'Sold out' : recipe?'Made to order':available<=5?'Low stock':'In stock';
      return '<tr><td><b>'+escape(item.name)+'</b><small class="item-code">'+escape(item.id)+'</small></td><td>'+escape(item.category)+
        '</td><td class="numeric"><strong>'+(available??'—')+'</strong>'+(recipe?' can be made':'')+'</td><td>'+
        (recipe||!isTracked(item)?'—':money(stockPosition(item,stockLocation).value))+'</td><td><span class="badge" data-tone="'+
        (available===0?'rose':label==='Low stock'?'oat':recipe?'lilac':available===undefined?'sky':'mint')+'">'+label+
        '</span></td><td>'+(recipe?btn('Edit recipe','recipe:'+item.id):btn(isTracked(item)?'Adjust stock':'Count stock','stock:'+item.id))+'</td></tr>';
    }).join('')+'</tbody></table></div>';
}
function stock() {
  const {mode,production,language}=state.kitchen;
  const advanced=mode==='advanced';
  const labels=[
    ['overview','Overview','கண்ணோட்டம்'],['purchases','Purchases','கொள்முதல்'],['on-hand','Stock on hand','இருப்பு'],
    ['ingredients','Ingredients','மூலப்பொருட்கள்'],['recipes','Recipes','செய்முறைகள்'],['waste','Wastage','வீணாக்கம்'],
    ['expenses','Expenses','செலவுகள்'],['profit','Profit & reports','லாபம் மற்றும் அறிக்கைகள்'],
    ...(advanced?[['transfers','Transfers','இடமாற்றங்கள்'],...(production?[['production','Production','உற்பத்தி']]:[])]:[])
  ];
  const tabs = '<div class="segments stock-tabs" aria-label="Stock views">'+labels.map(([value,label,tamil]) =>
      '<button type="button" data-stock-view="'+value+'" aria-pressed="'+(stockView===value)+'">'+(language==='ta'?tamil:label)+'</button>').join('')+'</div>'+
    (state.kitchen.locations.length>1?'<div class="controls stock-tabs">'+locationField('Stock location',stockLocation,'stock-location')+'</div>':'');
  if (stockView==='overview') {
    const value=stockItems(state).reduce((total,item)=>total+stockPosition(item,stockLocation).value,0);
    const alerts=stockItems(state).map(item=>({item,...stockAlert(state,item,stockLocation)}))
      .filter(row=>row.expired||row.nearExpiry||row.needed);
    return header('Kitchen inventory','Stock and costs for '+kitchenName(state,stockLocation)+'.',btn('Inventory settings','kitchen-settings'))+tabs+
      '<section class="panel metric" data-tone="sky"><div class="metric-label">Stock value</div><strong>'+money(value)+'</strong><small>Weighted-average value</small></section>'+
      kitchenTable('Stock alerts',['Item','Expired','Near expiry','Suggested reorder'],alerts.map(row=>
        [escape(row.item.name),row.expired,row.nearExpiry?'Within 7 days':'—',row.needed || '—']));
  }
  if (stockView === 'purchases') return header('Purchase orders','Order stock and record supplier deliveries.',
    btn('Add purchase','quick-purchase',true)+(state.suppliers.length ? btn('New purchase order','purchase:new') : btn('Add supplier','supplier:new')))+
    tabs+purchases()+suppliers()+kitchenTable('Direct purchases',['Date','Item','Location','Quantity','Cost'],
      state.kitchen.manualPurchases.filter(row=>row.location===stockLocation).map(row=>[
        time(row.createdAt),escape(stockItems(state).find(item=>item.id===row.productId)?.name),escape(kitchenName(state,row.location)),row.qty,money(row.value)
      ]));
  if (stockView === 'ingredients') return header('Ingredients','Count ingredients in their recipe units.',btn('Add ingredient','ingredient:new',true))+tabs+ingredients();
  if (stockView==='recipes') return header('Recipes','Costs are estimated using current ingredient stock values.')+tabs+recipeCosts();
  if (stockView==='waste') return header('Wastage','Record ingredients or finished stock that cannot be used.',btn('Record waste','waste',true))+tabs+
    kitchenTable('Loss history',['Date','Item','Reason','Value'],
      state.stockMovements.filter(row=>row.loss&&(row.location ?? mainKitchen)===stockLocation)
        .map(row=>[time(row.createdAt),escape(row.name),escape(row.detail || row.reference || row.reason),money(-row.valueDelta)]));
  if (stockView==='expenses') return header('Expenses','Enter actual operating costs for a day or a period.',btn('Add expense','expense',true))+tabs+
    kitchenTable('Expense entries',['Category','From','To','Amount'],state.kitchen.expenses.filter(row=>row.location===stockLocation)
      .map(row=>[escape(row.category)+(row.channel?' · '+escape(row.channel):''),row.from,row.to,money(row.value)]));
  if (stockView==='profit') return kitchenReport(tabs);
  if (stockView==='transfers'&&advanced) return header('Transfers','Dispatch stock and confirm receipt at the destination.',btn('New transfer','transfer',true))+tabs+
    kitchenTable('Stock transfers',['From','To','Item','Qty','Value','Status','Actions'],state.kitchen.transfers.map(row=>[
      escape(kitchenName(state,row.from)),escape(kitchenName(state,row.to)),escape(stockItems(state).find(item=>item.id===row.productId)?.name),
      row.qty,money(row.value),row.status,row.status==='In transit'?btn('Receive transfer','transfer-receive:'+row.id)+btn('Return to origin','transfer-cancel:'+row.id):'—'
    ]));
  if (stockView==='production'&&production) return header('Production','Post actual ingredients and usable output for a batch.',btn('New production batch','production',true))+tabs+
    kitchenTable('Production history',['Date','Output item','Planned','Usable output','Batch cost','Input variance','Reason'],state.kitchen.productionRuns
      .filter(row=>row.location===stockLocation).map(row=>[time(row.createdAt),escape(stockItems(state).find(item=>item.id===row.outputId)?.name),
        row.planned,row.output,money(row.cost),escape(productionVariance(row)),escape(row.reason)]));
  const tracked = state.menu.filter(item=>isTracked(item)&&!item.recipe?.length);
  const movements = state.stockMovements.slice(0,12);
  return header('Stock','Count finished items, receive stock and record waste.',btn('Manage menu','menu-page'))+tabs+
    '<div class="payments"><section class="panel metric" data-tone="sky"><div class="metric-label">Tracked items</div><strong>'+tracked.length+
    '</strong><small>Menu items with stock counts</small></section><section class="panel metric" data-tone="oat"><div class="metric-label">Low stock</div><strong>'+
    state.menu.filter(isLowStock).filter(item=>item.stock>0).length+'</strong><small>1–5 units remaining</small></section>'+
    '<section class="panel metric" data-tone="rose"><div class="metric-label">Sold out</div><strong>'+tracked.filter(item=>item.active && item.stock===0).length+
    '</strong><small>Active items with zero stock</small></section></div>'+
    '<section class="panel"><div class="panel-head"><h2>Stock on hand</h2><label class="search">'+icon(10)+
    '<input id="stock-search" type="search" aria-label="Search stock" placeholder="Find an item" value="'+escape(stockSearch)+'"></label></div>'+
    '<div id="stock-rows">'+stockRows()+'</div></section><section class="panel stock-history"><div class="panel-head"><h2>Recent movements</h2></div>'+
    (movements.length ? '<div class="table-wrap"><table><thead><tr><th>Item</th><th>Movement</th><th class="numeric">Balance</th><th>Date and time</th></tr></thead><tbody>'+
     movements.map(m=>'<tr><td>'+escape(m.name)+'</td><td>'+escape([m.reason,m.reference].filter(Boolean).join(' · '))+'</td><td class="numeric">'+
       (m.stock===undefined?'—':(m.before??'—')+' → <b>'+m.stock+'</b> '+escape(m.unit))+'</td><td>'+time(m.createdAt)+'</td></tr>').join('')+'</tbody></table></div>' :
     '<p class="lane-empty">Stock movements will appear as you count, receive, sell or record waste.</p>')+'</section>';
}
function ingredients() {
  return state.ingredients.length?'<section class="panel table-wrap"><table><thead><tr><th>Ingredient</th><th>On hand</th><th>Value</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
    state.ingredients.map(item=>{const position=stockPosition(item,stockLocation);
      const alerts=stockAlert(state,item,stockLocation);
      return '<tr><td>'+escape(item.name)+'</td><td><b>'+position.qty+' '+item.unit+'</b>'+
      (state.kitchen.batches&&alerts.expired?'<small class="item-code">'+alerts.expired+' expired</small>':'')+
      '</td><td>'+money(position.value)+'</td><td>'+btn('Adjust stock','stock:'+item.id)+btn('Edit ingredient','ingredient:'+item.id)+
      (state.kitchen.production?btn(item.recipe?.length?'Edit sub-recipe':'Set sub-recipe','recipe:'+item.id):'')+
      (state.kitchen.mode==='advanced'?btn('Reorder level','reorder:'+item.id):'')+'</td></tr>';}).join('')+'</tbody></table></section>':
    '<section class="panel empty"><b>No ingredients yet</b><span>Add ingredients before setting a recipe on a menu item.</span></section>';
}
function recipeCosts() {
  const production=state.kitchen.production;
  return kitchenTable('Recipes',['Dish or component','Yield','Ingredients','Ingredient cost per portion', 'Actions'],
    stockItems(state).filter(item=>!item.unit||production||item.recipe?.length).map(item=>[
      escape(item.name),item.recipe?.length?(item.recipeYield ?? 1):'—',
      escape((item.recipe ?? []).map(part=>{
        const ingredient=stockItems(state).find(row=>row.id===part.id);
        return ingredient?ingredient.name+' '+part.qty+' '+ingredient.unit:'';
      }).join(', ')),
      item.recipe?.length?money(estimateRecipe(state,item,stockLocation)):'—',btn(item.recipe?.length?'Edit recipe':'Set recipe','recipe:'+item.id)
    ]));
}
function productionVariance(row) {
  const items=new Map(stockItems(state).map(item=>[item.id,item]));
  const expected=new Map(row.expected.map(item=>[item.id,item.qty]));
  const actual=new Map(row.consumed.map(item=>[item.id,item.qty]));
  return [...new Set([...expected.keys(),...actual.keys()])].map(id=>{
    const delta=(actual.get(id)??0)-(expected.get(id)??0);
    return delta?items.get(id)?.name+' '+(delta>0?'+':'')+delta+' '+items.get(id)?.unit:'';
  }).filter(Boolean).join(', ')||'—';
}
function kitchenReport(tabs) {
  const totals=kitchenProfit(state,{from,to,location:stockLocation,channel:reportChannel});
  const baseline=kitchenProfit(state,{from,to,location:stockLocation});
  const allocated=baseline.units?baseline.expenses/baseline.units:0;
  const costing=state.kitchen.costing;
  const target=state.kitchen.minimumMargin ?? 0;
  const sales=state.receipts.filter(row=>belongsToRange(row)&&(row.location ?? mainKitchen)===stockLocation&&(!reportChannel||row.mode===reportChannel));
  const dishUnits=new Map();
  for (const sale of sales) for (const line of sale.lines) dishUnits.set(line.id,(dishUnits.get(line.id)??0)+line.qty);
  const rows=state.menu.filter(item=>item.recipe?.length).map(item=>{
    const ingredient=estimateRecipe(state,item,stockLocation);
    const total=ingredient+allocated;
    const margin=item.price?100*(item.price-total)/item.price:0;
    return [escape(item.name),dishUnits.get(item.id)??0,money(ingredient),money(allocated),money(item.price-total),margin.toFixed(1)+'%'+
      (costing&&margin<target?' · Below target':''),...(costing?[money(total/(1-target/100))]:[])];
  }).sort((a,b)=>b[1]-a[1]);
  return header('Kitchen profit','Actual period results and estimated dish margins for '+kitchenName(state,stockLocation)+'.')+tabs+
    '<div class="filterbar">'+dates()+(costing?'<label>Sales channel<select name="profit-channel"><option value="">All channels</option>'+
      modes.map(channel=>'<option'+(channel===reportChannel?' selected':'')+'>'+channel+'</option>').join('')+'</select></label>':'')+'</div>'+
    '<section class="metrics">'+[['Net sales',totals.net],['Consumed stock',totals.foodCost],['Stock losses',totals.waste],
      [reportChannel?'Channel contribution':'Period profit',totals.profit],[reportChannel?'Channel expenses':'Actual expenses',totals.expenses]].map(([label,value])=>
        '<article class="panel metric"><span>'+label+'</span><strong>'+money(value)+'</strong></article>').join('')+'</section>'+
    '<p>Estimated dish margins use current ingredient cost and spread entered expenses across portions sold in the selected period.</p>'+
    kitchenTable('Estimated dish margin',['Dish','Qty sold','Ingredients','Allocated expenses','Estimated profit','Margin',...(costing?['Target net price']:[])],rows)+
    (state.kitchen.mode==='advanced'&&!reportChannel?kitchenTable('Ingredient usage variance',
      ['Ingredient','Expected','Accounted usage','Recorded waste','Production difference','Other or count variance','Estimated variance value'],
      ingredientVariance(state,{from,to,location:stockLocation}).map(row=>[
        escape(row.item.name)+' ('+row.item.unit+')',row.expected,row.actual,row.waste,row.productionDifference,row.unresolved,
        money(row.estimatedValue)+(row.hasCount?'':' · Book movements')
      ])):'')+countVariance();
}
function countVariance() {
  const changes=state.stockMovements.filter(row=>row.reason==='Stock count'&&row.location===stockLocation&&belongsToRange(row));
  const approvals=(state.kitchen.countApprovals ?? []).filter(row=>row.location===stockLocation);
  return kitchenTable('Physical count variance',['Date','Item','Book qty','Counted qty','Variance','Value change','Reason'],
    changes.map(row=>[time(row.createdAt),escape(row.name),row.before,row.stock,row.quantity,money(row.valueDelta),escape(row.reference)]))+
    (approvals.length?kitchenTable('Count approvals',['Item','Book qty','Counted qty','Reason','Status','Actions'],approvals.map(row=>[
      escape(stockItems(state).find(item=>item.id===row.productId)?.name),row.before,row.actual,escape(row.reason),row.status,
      row.status==='Pending'?btn('Review count','count-approval:'+row.id):'—'
    ])):'');
}
const formError='<p class="form-error" role="alert" hidden></p>';
function kitchenEditor(title,id,fields,buttonLabel='Save') {
  openModal(title,'<form id="'+id+'" data-operation="'+crypto.randomUUID()+'">'+fields+formError+'<div class="dialog-actions"><button class="primary">'+buttonLabel+'</button></div></form>');
}
const quantityField=(label,name='quantity',minimum=0,value='')=>'<label>'+label+'<input name="'+name+'" type="number" min="'+minimum+'" step="1" value="'+value+'" required></label>';
const costField=(label,name='value')=>'<label>'+label+'<input name="'+name+'" type="number" min="0" step=".01" required></label>';
function productionEditor() {
  const prepared=stockItems(state).filter(item=>item.unit||item.productionOutput);
  kitchenEditor('New production batch','production-form',locationField('Kitchen')+
    '<label>Output item<select name="output" required><option value="">Choose output</option>'+prepared.map(item=>
      '<option value="'+item.id+'">'+escape(item.name+' · '+(item.unit ?? 'pcs'))+'</option>').join('')+'</select></label>'+
    quantityField('Planned output','planned',1)+quantityField('Actual usable output','usable')+
    '<div class="controls">'+btn('Use planned recipe','production-plan')+btn('Add input','production-line')+'</div><div id="production-inputs"></div>'+
    (state.kitchen.batches?'<label>Output batch<input name="batch" maxlength="60"></label><label>Expiry date<input name="expiry" type="date"></label>':'')+
    '<label>Reason or yield notes<input name="reason" maxlength="120" required></label>','Post production');
}
function productionRow(part={}) {
  return '<fieldset class="purchase-row production-row"><label>Input ingredient<select name="input" required><option value="">Choose ingredient</option>'+
    state.ingredients.map(item=>'<option value="'+item.id+'"'+(part.id===item.id?' selected':'')+'>'+escape(item.name+' · '+item.unit)+'</option>').join('')+
    '</select></label>'+quantityField('Actual quantity','input-qty',1,part.qty ?? '')+
    '<button type="button" data-remove-production-line>Remove input</button></fieldset>';
}
function ingredientEditor(id) {
  const item=state.ingredients.find(ingredient=>ingredient.id===id);
  openModal(item?'Edit ingredient':'Add ingredient','<form id="ingredient-form" data-id="'+(item?.id ?? '')+'">'+
    '<label>Ingredient name<input name="name" maxlength="80" required value="'+escape(item?.name)+'"></label>'+
    (item?'<p>Stock unit '+item.unit+'</p>':'<label>Stock unit<select name="unit">'+ingredientUnits.map(unit=>'<option>'+unit+'</option>').join('')+'</select></label>')+
    '<label>Alternate purchase unit (optional)<input name="supply-unit" maxlength="35" value="'+escape(item?.supplyUnit)+'" placeholder="e.g. kg or whole tomato"></label>'+
    '<label>Stock units in one purchase unit<input name="conversion" type="number" min="0" step="1" value="'+(item?.conversion || '')+'"></label>'+
    (state.kitchen.mode==='advanced'?'<label>Allergens<input name="allergens" maxlength="120" value="'+escape(item?.allergens)+'"></label>':'')+
    '<p class="form-error" role="alert" hidden></p><div class="dialog-actions"><button class="primary">Save ingredient</button></div></form>');
}
function recipeRow(part = {}) {
  return '<fieldset class="purchase-row recipe-row"><label>Ingredient<select name="ingredient" required><option value="">Choose ingredient</option>'+
    state.ingredients.map(item=>'<option value="'+item.id+'"'+(part.id===item.id?' selected':'')+'>'+escape(item.name+' · '+item.unit+
      (state.kitchen.mode==='advanced'&&item.allergens?' · Allergens '+item.allergens:''))+'</option>').join('')+
    '</select></label><label>Quantity per serving<input name="quantity" type="number" min="1" step="1" required value="'+(part.qty ?? '')+'"></label>'+
    '<button type="button" data-remove-recipe-line>Remove ingredient</button></fieldset>';
}
function recipeEditor(id) {
  const item=stockItems(state).find(product=>product.id===id);
  const rows=item.recipe?.length?item.recipe:state.ingredients.length?[{}]:[];
  openModal('Recipe · '+escape(item.name),'<form id="recipe-form" data-id="'+id+'"><p>Enter the total ingredient quantities for the recipe yield.</p>'+
    quantityField('Recipe yield','yield',1,item.recipeYield ?? 1)+
    (state.kitchen.production&&!item.unit?'<label class="check"><input name="production" type="checkbox" '+(item.productionOutput?'checked':'')+'> Sell prepared stock from production</label>':'')+
    (state.kitchen.mode==='advanced'?'<label>Instructions or allergen notes<textarea name="instructions" maxlength="400">'+escape(item.instructions)+'</textarea></label>':'')+
    '<div id="recipe-lines">'+rows.map(recipeRow).join('')+'</div>'+
    '<div class="controls">'+(state.ingredients.length?btn('Add ingredient row','recipe-line'):'<p>Add ingredients from Stock first.</p>')+'</div>'+
    '<p class="form-error" role="alert" hidden></p><div class="dialog-actions"><button class="primary">Save recipe</button></div></form>');
}
function suppliers() {
  return state.suppliers.length ?
    '<section class="panel table-wrap"><table><thead><tr><th>Supplier</th><th>Contact</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
    state.suppliers.map(supplier => '<tr><td><b>'+escape(supplier.name)+'</b></td><td>'+escape(supplier.contact || '—')+'</td><td>'+
      btn('Edit supplier','supplier:'+supplier.id)+'</td></tr>').join('')+'</tbody></table></section>' :
    '<section class="panel empty"><b>No suppliers yet</b><span>Add a supplier before creating a purchase order.</span></section>';
}
function purchases() {
  return state.purchases.length ?
    '<section class="panel table-wrap"><table><thead><tr><th>Order</th><th>Supplier</th><th>Status</th><th>Received</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
    state.purchases.map(order => '<tr><td><b>'+order.id+'</b></td><td>'+escape(order.supplierName)+'</td><td><span class="badge">'+order.status+
      '</span></td><td>'+sum(order.lines,'received')+' of '+sum(order.lines,'qty')+'</td><td>'+btn('View order','purchase-view:'+order.id)+'</td></tr>').join('')+
    '</tbody></table></section>' : '<section class="panel empty"><b>No purchase orders yet</b><span>Start with a supplier and the items you want to buy.</span></section>';
}
function supplierEditor(id) {
  const supplier = state.suppliers.find(item => item.id === id);
  openModal(supplier?'Edit supplier':'Add supplier','<form id="supplier-form" data-id="'+(supplier?.id ?? '')+'">'+
    '<label>Supplier name<input name="name" maxlength="80" required value="'+escape(supplier?.name)+'"></label>'+
    '<label>Contact<input name="contact" maxlength="100" value="'+escape(supplier?.contact)+'"></label>'+
    '<p class="form-error" role="alert" hidden></p><div class="dialog-actions"><button class="primary">Save supplier</button></div></form>');
}
function purchaseRow(line = {}) {
  return '<fieldset class="purchase-row"><label>Item<select name="item" required><option value="">Choose item</option>'+
    state.menu.filter(stockedDish).map(item => '<option value="'+escape(item.id)+'"'+(line.id===item.id?' selected':'')+'>'+escape(item.name+' · '+item.id)+'</option>').join('')+
    (state.ingredients.length?'<optgroup label="Ingredients">'+state.ingredients.map(item=>'<option value="'+item.id+'"'+(line.id===item.id?' selected':'')+'>'+escape(item.name+' · '+item.unit)+'</option>').join('')+'</optgroup>':'')+
    '</select></label><label>Quantity<input name="quantity" type="number" min="1" step="1" required value="'+(line.qty ?? 1)+'"></label>'+
    '<label>Unit cost (₹)<input name="cost" type="number" min="0" step=".01" required value="'+(line.cost===undefined?'':(line.cost/100).toFixed(2))+'"></label>'+
    '<button type="button" data-remove-purchase-line>Remove line</button></fieldset>';
}
function purchaseEditor(id) {
  const order = state.purchases.find(item => item.id === id);
  openModal(order?'Edit '+order.id:'New purchase order','<form id="purchase-form" data-id="'+(order?.id ?? '')+'">'+
    (state.kitchen.locations.length>1?locationField('Receive at',order?.location ?? stockLocation):'')+
    '<label>Supplier<select name="supplier" required><option value="">Choose supplier</option>'+
    state.suppliers.map(supplier => '<option value="'+supplier.id+'"'+(order?.supplierId===supplier.id?' selected':'')+'>'+escape(supplier.name)+'</option>').join('')+
    '</select></label><div id="purchase-lines">'+(order?.lines ?? [{}]).map(purchaseRow).join('')+'</div>'+
    '<div class="controls">'+btn('Add line','purchase-line')+'</div><p class="form-error" role="alert" hidden></p>'+
    '<div class="dialog-actions"><button class="primary">Save draft</button></div></form>');
}
function viewPurchase(order) {
  const draft = order.status === 'Draft';
  const canReceive = ['Ordered','Part received'].includes(order.status);
  const rows = order.lines.map(line => '<tr><td>'+escape(line.name)+'</td><td>'+line.qty+' '+escape(line.unit)+'</td><td>'+line.received+' '+escape(line.unit)+'</td><td>'+money(line.cost)+'</td></tr>').join('');
  openModal(order.id,'<p>'+escape(order.supplierName)+' · '+order.status+'</p><p>'+escape(kitchenName(state,order.location ?? mainKitchen))+'</p><div class="table-wrap"><table><thead>'+
    '<tr><th>Item</th><th>Ordered</th><th>Received</th><th>Unit cost</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    (order.deliveries.length ? '<h3>Deliveries</h3><ul>'+order.deliveries.map(delivery => '<li><b>'+escape(delivery.reference)+'</b> · '+time(delivery.createdAt)+
      '<ul>'+delivery.lines.map(line => '<li>'+escape(line.name)+' × '+line.qty+' '+escape(order.lines.find(item=>item.id===line.id)?.unit)+
        (line.batch?' · Batch '+escape(line.batch):'')+(line.expiry?' · Expires '+escape(line.expiry):'')+
        (line.rejected?' · '+line.rejected+' rejected':'')+(line.quality?' · '+escape(line.quality):'')+'</li>').join('')+'</ul></li>').join('')+'</ul>' : '')+
    '<div class="dialog-actions">'+(draft ? btn('Edit draft','purchase:'+order.id)+btn('Approve order','purchase-approve:'+order.id,true) : '')+
    (canReceive ? btn('Receive stock','purchase-receive:'+order.id,true) : '')+
    (draft||canReceive ? btn('Cancel remaining','purchase-cancel:'+order.id) : '')+'</div>');
}
function receiveEditor(order) {
  const rows = order.lines.filter(line => line.received < line.qty).map(line =>
    '<fieldset class="purchase-row"><label>'+escape(line.name)+' · '+(line.qty-line.received)+(line.unit?' '+line.unit:'')+' outstanding<input name="qty:'+escape(line.id)+
      '" type="number" min="0" max="'+(line.qty-line.received)+'" step="1" value="0" required></label>'+
      (state.kitchen.mode==='advanced'?quantityField('Rejected quantity','rejected:'+line.id,0,0)+
        '<label>Quality notes<input name="quality:'+escape(line.id)+'" maxlength="100"></label>':'')+
      (state.kitchen.batches?'<label>Batch<input name="batch:'+escape(line.id)+'" maxlength="60"></label>'+
      '<label>Expiry date<input name="expiry:'+escape(line.id)+'" type="date"></label>':'')+'</fieldset>').join('');
  openModal('Receive '+order.id,'<form id="purchase-receive-form" data-id="'+order.id+'"><label>Delivery reference<input name="reference" maxlength="80" required></label>'+
    rows+'<p>Enter only the units in this delivery. First receipt starts tracking an item without a stock count.</p>'+
    '<p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+btn('Back','purchase-view:'+order.id)+'<button class="primary">Post delivery</button></div></form>');
}
function backupLabel() {
  const last=localStorage.getItem(lastBackupKey);
  return (last?'Last backup '+time(last)+'. ':'No backup yet. ')+
    (backupProblem || (backupDirectory?'Automatic daily backup is on in the folder “'+backupDirectory.name+'”.':'Automatic backup is off.'));
}
function backupSettings() {
  return '<section class="panel setting"><h2>Backup and restore</h2><p data-backup-status>'+escape(backupLabel())+'</p>'+
    '<p>Backups include bills, customers, stock, menu and photos. Customer phone numbers are readable in the file, so keep it private. A copy outside this computer protects you if the computer fails.</p>'+
    '<div class="controls">'+btn('Download backup','backup-download',true)+
    (window.showDirectoryPicker?btn(backupDirectory?'Change backup folder':'Choose automatic backup folder','backup-folder'):'')+
    (backupDirectory&&backupProblem?btn('Resume automatic backup','backup-resume'):'')+
    (backupDirectory?btn('Turn off automatic backup','backup-off'):'')+'</div>'+
    '<form id="restore-form"><label>Restore from a backup file<input name="backup" type="file" accept=".json,application/json" required></label>'+
    '<button>Check backup</button>'+formError+'</form></section>';
}
async function backupText() {
  return createBackup(state,await exportPhotos());
}
function backupDone() {
  localStorage.setItem(lastBackupKey,new Date().toISOString());
}
function refreshBackup() {
  if (page==='Settings' && !modal.open && !document.activeElement?.matches('input,select,textarea')) render();
  else for (const label of document.querySelectorAll('[data-backup-status]')) label.textContent=backupLabel();
}
async function downloadBackup(prefix='eromart-backup-') {
  const url=URL.createObjectURL(new Blob([await backupText()],{type:'application/json'}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download=prefix+localDay()+'.json';
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
async function autoBackup(ask=false) {
  if (!backupDirectory || backupBusy) return;
  backupBusy=true;
  try {
    const access={mode:'readwrite'};
    let permission=await backupDirectory.queryPermission(access);
    if (permission!=='granted' && ask) permission=await backupDirectory.requestPermission(access);
    if (permission!=='granted') throw new Error('Automatic backup is paused. Open Settings and choose Resume automatic backup.');
    await writeBackup(backupDirectory,'eromart-backup-'+localDay()+'.json',await backupText());
    backupDone();
    backupProblem='';
  } catch (error) {
    const message=error.message.startsWith('Automatic backup')?error.message:'Automatic backup failed. Check the backup folder in Settings.';
    if (message!==backupProblem) status(message);
    backupProblem=message;
  } finally { backupBusy=false; }
  refreshBackup();
}
async function backupAction(key) {
  try {
    if (key==='backup-download') { await downloadBackup(); backupDone(); refreshBackup(); status('Backup downloaded.'); }
    else if (key==='backup-folder') {
      const folder=await window.showDirectoryPicker({id:'eromart-backup',mode:'readwrite',startIn:'documents'});
      await rememberFolder(folder);
      backupDirectory=folder; backupProblem='';
      await autoBackup(true);
      if (!backupProblem) status('Automatic backup is on.');
    } else if (key==='backup-resume') await autoBackup(true);
    else if (key==='backup-off') { await forgetFolder(); backupDirectory=undefined; backupProblem=''; refreshBackup(); status('Automatic backup is off.'); }
  } catch (error) { if (error.name!=='AbortError') status(error.message); }
}
async function checkRestore(file) {
  const backup=readBackup(await file.text());
  pendingRestore={state:backup.state,photos:decodePhotos(backup.photos)};
  restoredState(state,backup.state);
  const row=(label,value,current)=>'<tr><td>'+label+'</td><td>'+value+'</td><td>'+current+'</td></tr>';
  openModal('Restore this backup?','<p>Backup from <b>'+time(backup.createdAt)+'</b>. Restoring replaces everything on this register, including bills made after that time.</p>'+
    '<div class="table-wrap"><table><thead><tr><th></th><th>Backup</th><th>Now</th></tr></thead><tbody>'+
    [['Receipts','receipts'],['Open bills','orders'],['Customers','customers'],['Menu items','menu']].map(([label,key])=>row(label,backup.state[key].length,state[key].length)).join('')+
    row('Photos',pendingRestore.photos.length,photoIds.size)+'</tbody></table></div>'+
    '<p>Your current data is downloaded first as a safety copy.</p><form id="restore-confirm-form">'+formError+
    '<div class="dialog-actions">'+btn('Cancel','close')+'<button class="primary">Replace register data</button></div></form>');
}
async function restoreBackup(form) {
  const submit=form.querySelector('.primary');
  if (submit.disabled) return;
  submit.disabled=true;
  try {
    await downloadBackup('eromart-before-restore-');
    const previous=state;
    persist(restoredState(previous,pendingRestore.state));
    try { await replacePhotos(pendingRestore.photos); }
    catch (error) { persist(previous); throw error; }
    openModal('Backup restored','<p>Reloading the register…</p>');
    // The delay lets the browser start saving the safety copy before the page goes away.
    setTimeout(()=>location.reload(),1500);
  } finally { submit.disabled=false; }
}
function settings() {
  const receipt = state.receiptSettings ?? {};
  return header('Register settings','Configure the demo register on this device.',btn('Kitchen Inventory','kitchen-settings'))+
    '<section class="panel setting"><h2>'+t('Register language')+'</h2><form id="language-form"><label>'+t('Register language')+
    '<select name="language">'+[...locales].map(([code,label])=>'<option value="'+code+'"'+(code===language?' selected':'')+'>'+label+'</option>').join('')+
    '</select></label><button class="primary">'+t('Save language')+'</button></form></section>'+
    '<section class="panel setting"><h2>GST and tax</h2><label class="check"><input name="tax-on" type="checkbox" role="switch"'+(state.taxOff?'':' checked')+'> Charge tax on bills</label>'+
    '<p>'+(state.taxOff?'Tax is off. New and open bills have no tax, and the saved rates are kept.':'Tax is on. Switching it off removes tax from new and open bills.')+' Finished bills and booked cakes do not change.</p>'+
    '<form id="tax-form"><label>Shop tax rate (%)<input name="tax" type="number" min="0" max="100" step=".01" required value="'+state.taxBasisPoints/100+'"></label>'+
    '<label>GSTIN<input name="gstin" maxlength="20" autocapitalize="characters" value="'+escape(state.gst?.gstin)+'"></label>'+
    '<label>FSSAI number<input name="fssai" inputmode="numeric" maxlength="20" value="'+escape(state.gst?.fssai)+'"></label>'+
    '<button class="primary">Save GST details</button>'+formError+'</form><p>With a GSTIN, bills print as tax invoices with CGST and SGST. This suits regular GST registration, not the composition scheme.</p>'+
    '<form id="category-tax-form"><label>Menu category<select name="category">'+categoryNames(state).filter(name=>state.menu.some(item=>categoryMatches(item.category,name))).map(name=>'<option value="'+escape(name)+'">'+escape(name)+'</option>').join('')+'</select></label>'+
    '<label>Tax rate (%)<input name="rate" type="number" min="0" max="100" step=".01" placeholder="Shop rate"></label><label>HSN (optional)<input name="hsn" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8"></label>'+
    '<button>Apply to category</button>'+formError+'</form></section>'+
    `<section class="panel setting"><h2>Receipt printing</h2><form id="receipt-settings">
      <label>Business name<input name="name" maxlength="80" value="${escape(receipt.name ?? 'Eromart POS')}" required></label>
      <label>Address or contact<textarea name="address" maxlength="140" rows="2">${escape(receipt.address)}</textarea></label>
      <label>Footer message<textarea name="footer" maxlength="120" rows="2">${escape(receipt.footer)}</textarea></label>
      <label>Paper size<select name="paper">${['58 mm','80 mm','A4'].map(size=>`<option${size===(receipt.paper ?? '80 mm')?' selected':''}>${size}</option>`).join('')}</select></label>
      <label class="check"><input name="hsn" type="checkbox" ${receipt.hsn?'checked':''}> Show HSN</label>
      <button class="primary">Save print settings</button></form></section>`+
    staffSettings()+backupSettings()+
    '<section class="panel setting"><h2>Owner sync</h2><p data-sync-status>'+escape(syncLabel())+'</p>'+
    (state.sync?.paymentMode?'<p>Razorpay '+escape(state.sync.paymentMode)+' mode available.</p>':'')+
    '<form id="sync-form"><label>Server address (optional)<input name="server" type="url" placeholder="Use this server" value="'+escape(state.sync?.server)+'"></label>'+
    '<label>Register access key<input name="key" type="password" required autocomplete="off"></label>'+
    '<button class="primary">Connect register</button><p class="form-error" role="alert" hidden></p></form>'+
    '<div class="controls"><a href="'+escape((state.sync?.server ?? '')+'/owner')+'" target="_blank" rel="noopener">Open owner dashboard</a>'+
    '<a href="'+escape((state.sync?.server ?? '')+'/back-office')+'" target="_blank" rel="noopener">Accounting and payroll</a>'+
    '<a href="'+escape((state.sync?.server ?? '')+'/staff')+'" target="_blank" rel="noopener">Staff sign-in</a>'+
    (state.sync?btn('Sync now','owner-sync'):'')+'</div></section>'+
    '<section class="panel setting"><h2>Desktop app</h2><p>Install Eromart as an app using your browser’s install menu.</p>'+(installEvent?btn('Install Eromart','install',true):'')+'</section>';
}

const views = [overview,register,floor,kitchen,cakes,receipts,reports,customers,stock,menu,settings,()=>counter.closingPage(),()=>bakery.page(),()=>online.page()];
function sidebar() {
  const {order,hidden,collapsed}=sidebarPreferences;
  const toggle=t(collapsed?'Expand sidebar':'Retract sidebar');
  const nav = p => {
    const { label, path } = navigation[p];
    return `<button type="button" data-page="${p}" aria-label="${t(label)}" title="${t(label)}"${p === page ? ' aria-current="page"' : ''}><span class="nav-icon">${sidebarIcon(path)}</span><span class="nav-text">${t(label)}</span></button>`;
  };
  const groups=sidebarGroups.map(group=>{
    const visible=order.filter(p=>group.pages.includes(p)&&!hidden.includes(p)&&canOpenPage(state,currentStaff(),p));
    return visible.length?'<div class="nav-label">'+escape(t(group.label))+'</div>'+visible.map(nav).join(''):'';
  }).join('');
  return '<aside class="sidebar"><div class="brand">'+(collapsed?'':'<img src="/eromart-logo.png" width="403" height="162" alt="Eromart">')+
    '<button class="sidebar-toggle" type="button" data-action="toggle-sidebar" aria-label="'+toggle+'" title="'+toggle+'" aria-expanded="'+!collapsed+'" aria-controls="sidebar-modules">'+
    (collapsed?'<img src="/icons/eromart-mark.svg" width="56" height="56" alt="">':sidebarIcon('M13 5 6 12l7 7 1.8-1.8L9.6 12l5.2-5.2z'))+'</button>'+
    '<small>Bakery &amp; restaurant</small></div><nav id="sidebar-modules" aria-label="'+t('Workspace')+'">'+groups+'</nav>'+
    '<div class="sidebar-tools"><button class="sidebar-customize" type="button" data-action="customize-sidebar" aria-label="'+t('Customize sidebar')+'" title="'+t('Customize sidebar')+'">'+
    sidebarIcon('M4 5h5V3h4v2h7v3h-7v2H9V8H4zm0 11h8v-2h4v2h4v3h-4v2h-4v-2H4z')+'<span class="nav-text">'+t('Customize')+'</span></button>'+
    (state.staff.length?'<button class="sidebar-customize" type="button" data-action="staff-lock" aria-label="Lock or switch user" title="Lock or switch user">'+
      sidebarIcon('M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10zm2.2 0h5.6V7a2.8 2.8 0 0 0-5.6 0z')+'<span class="nav-text">Lock</span></button>':'')+'</div>'+
    '<div class="terminal"><span class="status-dot"></span><div><b>Counter 01</b><small>'+escape(currentStaff()?.name ?? 'Demo register')+'</small></div></div></aside>';
}
function refreshSidebar(action) {
  const old=app.querySelector('.sidebar');
  const scroll=old.querySelector('nav').scrollTop;
  old.outerHTML=sidebar();
  app.classList.toggle('sidebar-retracted',sidebarPreferences.collapsed);
  app.querySelector('.sidebar nav').scrollTop=scroll;
  app.querySelector('[data-action="'+action+'"]').focus({preventScroll:true});
}
let disposeCustomers;
const customerPreferences={};
function render() {
  disposeCustomers?.(); disposeCustomers=undefined;
  disposeTables?.();
  if(!canOpenPage(state,currentStaff(),page))page='Register';
  document.documentElement.lang=language+'-IN';
  app.classList.toggle('sidebar-retracted',sidebarPreferences.collapsed);
  app.innerHTML = sidebar()+
    '<div class="workspace"><main id="main">'+views[pages.indexOf(page)]()+'</main></div>';
  if (page==='Floor') disposeTables=mountTables(document.querySelector('#tables-workspace'),{
    getState:()=>state,commit:change=>save(change),preferences:tablePreferences,
    onBilling:orderId=>{selectedId=orderId;mode='Dine-in';navigate('Register');},
    onReceipt:receipt=>status('Payment recorded for '+receipt.id)
  });
  if(page==='Customers')disposeCustomers=mountCustomers(document.querySelector('#customers-workspace'),{
    getState:()=>state,commit:change=>save(change),preferences:customerPreferences,
    getStatus:()=>state.demoSeeded?'Counter 01 · Demo':'Counter 01 · '+syncLabel(),
    onPrint:content=>{const output=document.querySelector('#printout');output.dataset.paper='A4';output.innerHTML=content;window.print();}
  });
  loadVisiblePhotos(app);
}
function navigate(destination) {
  if (!canOpenPage(state,currentStaff(),destination)) { status('Only a manager can open this page.'); return; }
  page=destination;
  render();
}
function openModal(title, body) {
  modal.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+t(title)+'</h2><button data-action="close" aria-label="'+t('Close dialog')+'">×</button></div>'+body;
  if (!modal.open) modal.showModal();
}
function editSidebar(order=sidebarPreferences.order, hidden=sidebarPreferences.hidden) {
  const groups=sidebarGroups.map((group,index)=>{
    const rows=order.filter(p=>group.pages.includes(p)).map((id,i,items)=>{
      const label=t(navigation[id].label);
      const move=(direction,disabled,path)=>'<button type="button" data-action="sidebar-'+direction+':'+id+'" aria-label="'+
        t(direction==='up'?'Move up':'Move down')+' · '+label+'" '+(disabled?'disabled':'')+'>'+sidebarIcon(path)+'</button>';
      return '<li data-sidebar-row="'+id+'"><label class="check"><input type="checkbox" name="visible" value="'+id+'" '+(!hidden.includes(id)?'checked':'')+'>'+label+'</label>'+
        '<span class="sidebar-row-controls">'+move('up',i===0,'m5 14 7-7 7 7-1.8 1.8L12 10.6l-5.2 5.2z')+move('down',i===items.length-1,'m5 10 7 7 7-7-1.8-1.8L12 13.4 6.8 8.2z')+'</span></li>';
    }).join('');
    return '<section aria-labelledby="sidebar-group-'+index+'"><h3 id="sidebar-group-'+index+'">'+escape(t(group.label))+'</h3><ul>'+rows+'</ul></section>';
  }).join('');
  openModal('Customize sidebar','<form id="sidebar-form"><p>'+t('Choose which modules to show and reorder them within each section.')+'</p>'+
    '<div class="sidebar-editor">'+groups+'</div>'+formError+'<div class="dialog-actions">'+
    btn('Reset sidebar','reset-sidebar')+btn('Cancel','close')+'<button class="primary">'+t('Save sidebar')+'</button></div></form>');
}
function moveSidebarItem(id,direction) {
  const row=modal.querySelector('[data-sidebar-row="'+id+'"]');
  const neighbor=direction==='up'?row?.previousElementSibling:row?.nextElementSibling;
  if (!neighbor) return;
  if (direction==='up') neighbor.before(row);
  else neighbor.after(row);
  for (const item of row.parentElement.children) {
    item.querySelector('[data-action^="sidebar-up"]').disabled=!item.previousElementSibling;
    item.querySelector('[data-action^="sidebar-down"]').disabled=!item.nextElementSibling;
  }
  const button=row.querySelector('[data-action^="sidebar-'+direction+'"]');
  (button.disabled?row.querySelector('button:not(:disabled)'):button).focus();
}
function formatReceipt(r, isCopy = false) {
  const refunds = state.refunds.filter(record=>record.receiptId===r.id);
  return saleReceipt(r,{...state.receiptSettings,...state.gst},{copy:isCopy,due:creditDue(state,r),refunded:sum(refunds)});
}
function print(content) {
  const printout = document.querySelector('#printout');
  printout.dataset.paper = state.receiptSettings?.paper ?? '80 mm';
  printout.innerHTML=content;
  window.print();
}
function viewReceipt(receipt, isCopy = true) {
  const refunds = state.refunds.filter(record=>record.receiptId===receipt.id);
  const collections=state.collections.filter(record=>record.receiptId===receipt.id);
  openModal('Receipt '+receipt.id,'<div class="receipt-preview" data-paper="'+escape(state.receiptSettings?.paper ?? '80 mm')+'">'+formatReceipt(receipt,isCopy)+'</div>'+refunds.map(refund=>
    '<p><b>'+refund.id+'</b> · '+money(refund.total)+' · '+escape(refund.reason)+'</p>').join('')+
    collections.map(entry=>'<div class="controls"><span>'+entry.id+' · '+entry.method+' '+money(entry.total)+'</span>'+
      btn('Print collection','collection-print:'+entry.id)+'</div>').join('')+
    '<div class="dialog-actions">'+(isCopy&&returnableLines(state,receipt).some(line=>line.remaining>0)?btn('Return items','refund:'+receipt.id):'')+
    (creditDue(state,receipt)>0?btn('Collect payment','collect:'+receipt.id):'')+
    btn(isCopy?'Print copy':'Print receipt',(isCopy?'reprint:':'print:')+receipt.id,true)+'</div>');
}
function quantitiesFrom(data) {
  return new Map([...data.entries()].filter(([name]) => name.startsWith('qty:')).map(([name,value]) => [name.slice(4),Number(value)]));
}
function returnEditor(receipt) {
  const eligible=returnableLines(state,receipt).filter(line=>line.remaining>0);
  const parts=line=>line.inventoryUses?.flatMap(entry=>entry.parts.map(part=>({...part,cooked:entry.cooked}))) ?? line.stockUsed;
  const rows = eligible.map(line =>
    '<label>'+escape(line.name)+' · '+line.remaining+' returnable<input name="qty:'+escape(line.id)+
      '" type="number" min="0" max="'+line.remaining+'" step="1" value="0" required></label>').join('');
  openModal('Return items from '+receipt.id,'<form id="refund-form" data-id="'+receipt.id+'" data-operation="'+crypto.randomUUID()+'">'+
    rows+'<output id="refund-quote" aria-live="polite">Choose quantities to calculate the refund.</output>'+
    '<label>Reason<input name="reason" maxlength="100" required></label>'+
    (eligible.some(line=>!parts(line) || parts(line).some(part=>!part.ingredient))?
      '<label class="check"><input type="checkbox" name="restock"> Return items to stock</label>':'')+
    (eligible.some(line=>parts(line)?.some(part=>part.ingredient&&!part.cooked))?
      '<label class="check"><input type="checkbox" name="ingredients"> Restore unused recipe ingredients</label>':'')+
    '<label class="check"><input type="checkbox" name="confirmed" required> '+(receipt.method==='Credit'?'Credit adjustment reviewed and any refund paid':'Refund has been paid')+'</label>'+
    '<p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+btn('Back','receipt:'+receipt.id)+
    '<button class="primary" disabled>Record refund</button></div></form>');
}
function updateReturnQuote(form) {
  const receipt = state.receipts.find(item=>item.id===form.dataset.id);
  const total = form.querySelector('#refund-quote');
  const submit = form.querySelector('.primary');
  form.elements.confirmed.checked = false;
  form.querySelector('.form-error').hidden = true;
  try {
    const quote = quoteReturn(state,receipt,quantitiesFrom(new FormData(form)));
    const payments = quote.tenders.map(p=>(p.method==='Credit'?'Reduce balance by':p.method)+' '+money(p.amount)).join(' · ');
    total.textContent = 'Refund '+money(quote.total)+(payments?' · '+payments:'');
    submit.disabled = false;
  } catch (error) {
    total.textContent = error.message;
    submit.disabled = true;
  }
}
function payment() {
  const order=activeOrder();
  if (!order?.lines.length) return;
  if (order.gateway) { runOnline(order,'start'); return; }
  checkAvailable(order);
  const total=amount(order,state.taxBasisPoints).total;
  if(order.external?.prepaid){
    openModal('Record marketplace settlement','<form id="marketplace-payment-form"><p>'+escape(order.external.source)+' has already collected '+money(total)+'. This records marketplace clearing and does not collect money from the customer again.</p>'+formError+'<div class="dialog-actions">'+btn('Cancel','close')+'<button class="primary">Record paid order</button></div></form>');return;
  }
  openModal('Take payment','<p class="payment-total">'+money(total)+'</p><form id="payment-form"><label>'+t('Payment method')+'<select name="method">'+[...tenders,'Split',...(state.customers.length&&!order.external?['Credit']:[])].map(m=>'<option value="'+m+'">'+t(m)+'</option>').join('')+
    '</select></label><label id="cash-label">'+t('Cash received (₹)')+'<input name="received" type="number" min="0" step=".01" value="'+(total/100).toFixed(2)+'" required></label>'+
    '<div id="split-fields" class="split-fields" hidden>'+tenders.map(m=>`<label>${m} (₹)<input name="split-${m}" type="number" min="0" step=".01" placeholder="0.00"></label>`).join('')+'</div>'+
    '<label id="credit-label" hidden>Customer account<select name="customer" disabled required><option value="">Choose customer</option>'+
    state.customers.map(customer=>'<option value="'+customer.id+'"'+(customer.id===order.customerId?' selected':'')+'>'+escape(customer.name+' · '+money(Math.max(0,customer.limit-customerDue(state,customer.id)))+' available')+'</option>').join('')+
    '</select></label>'+
    '<p id="digital-help" hidden>Record the bill after each card or UPI payment has been approved.</p><p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+btn('Cancel','close')+
    (state.sync?.paymentMode&&total>=100?btn('Online payment link','payment-start'):'')+'<button type="submit">'+t('Record payment')+'</button><button class="primary" type="submit" data-print-bill="true">'+t('Save & print bill')+'</button></div></form>');
}
async function connectRegister(form, data) {
  const key=data.get('key').trim();
  let server='';
  if (data.get('server').trim()) {
    const url=new URL(data.get('server').trim());
    const local=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
    if (!(url.protocol==='https:' || (local&&url.protocol==='http:')) || url.username || url.password ||
      url.pathname!=='/' || url.search || url.hash) throw new Error('Enter a server origin with HTTPS.');
    if (url.origin!==location.origin) server=url.origin;
  }
  if (state.sync && state.sync.server!==server && (state.sync.acked || state.orders.some(order=>order.gateway) ||
    state.receipts.some(receipt=>receipt.gateway))) throw new Error('This register already has history on its paired server.');
  const submit=form.querySelector('button[type="submit"], button.primary');
  submit.disabled=true;
  try {
    const {onlinePayments}=await api('/api/register',undefined,{server,key});
    save(next=>{
      next.sync={terminal:next.sync?.terminal ?? crypto.randomUUID(),revision:next.sync?.revision ?? 0,
        acked:next.sync?.server===server?next.sync.acked:0, syncedAt:next.sync?.syncedAt,server,key,paymentMode:onlinePayments,officeSchema:1};
    });
    syncError='';
    render();
    await syncOwner();
  } finally { submit.disabled=false; }
}
async function runOnline(order, action, interactive=true) {
  if (!order || paymentBusy) return;
  paymentBusy=true;
  try {
    if (!navigator.onLine) throw new Error('Connect to the internet to check this payment.');
    const orderId=order.id;
    if (!order.gateway) {
      if (!(await api('/api/register')).onlinePayments) throw new Error('Online payments are not configured on this server.');
      order=save(next=>{
        const draft=next.orders.find(item=>item.id===orderId);
        if (!draft || !draft.lines.length) throw new Error('This bill has no items.');
        const total=amount(draft,next.taxBasisPoints).total;
        if (total<100) throw new Error('Online payment links require at least ₹1.');
        draft.gateway={id:crypto.randomUUID(),amount:total};
        return draft;
      });
      if (interactive && selectedId===orderId) render();
    }
    const {id,amount:total}=order.gateway;
    const result=await api('/api/payment/'+action,{terminal:state.sync.terminal,id,orderId,amount:total});
    if (result.id!==id || result.amount!==total) throw new Error('Unexpected payment response. Check this bill again.');
    if (result.status==='captured') {
      const receipt=save(next=>settle(next,next.orders.find(item=>item.id===orderId),result.method,0,[],undefined,result),orderId);
      if (selectedId===orderId) {
        selectedId=null;
        if (mode==='Dine-in') navigate('Floor'); else render();
      }
      const paymentDialog=modal.querySelector('[data-payment-order="'+orderId+'"]');
      if (interactive || paymentDialog) viewReceipt(receipt,false);
      status('Online payment confirmed · '+receipt.id);
    } else if (result.status==='cancelled' || result.status==='expired') {
      save(next=>{delete next.orders.find(item=>item.id===orderId).gateway;},orderId);
      if (selectedId===orderId) render();
      if (interactive || modal.querySelector('[data-payment-order="'+orderId+'"]')) modal.close();
      status('Payment link '+result.status+'. The bill is open.');
    } else if (interactive) {
      openModal('Online payment','<div data-payment-order="'+orderId+'"><p class="payment-total">'+money(total)+'</p><p>Waiting for Razorpay confirmation.</p>'+
        (result.url?'<p><a target="_blank" rel="noopener noreferrer" href="'+escape(result.url)+'">Open Razorpay payment link</a></p>':'')+
        '<div class="dialog-actions">'+btn('Cancel link','payment-cancel:'+orderId)+btn('Check payment','payment-check:'+orderId,true)+'</div></div>');
    }
  } catch (error) {
    if (interactive) {
      const pending=state.orders.find(item=>item.id===order.id)?.gateway;
      if (pending && !modal.querySelector('[data-payment-order="'+order.id+'"]')) modal.close();
      status(error instanceof TypeError || error.name==='TimeoutError'?'Payment status is unavailable. Resume the same bill when connected.':error.message);
    }
  } finally { paymentBusy=false; }
}
function onlineTick() {
  syncOwner();
  syncStaffWork();
  const order=state.orders.find(item=>item.gateway);
  if (order&&navigator.onLine) runOnline(order,'check',false);
}
function stockEditor(id) {
  const item=state.menu.find(product=>product.id===id) ?? state.ingredients.find(ingredient=>ingredient.id===id);
  if (!item) return;
  const position=stockPosition(item,stockLocation);
  openModal('Stock · '+escape(item.name),'<form id="stock-form" data-id="'+escape(item.id)+'" data-operation="'+crypto.randomUUID()+'" data-location="'+stockLocation+'" data-on-hand="'+position.qty+'">'+
    '<p>'+(isTracked(item)?position.qty+(item.unit?' '+item.unit:'')+' on hand · '+money(position.value):'Enter a count to start tracking this item.')+'</p>'+
    '<p>'+escape(kitchenName(state,stockLocation))+'</p>'+
    '<label>Movement<select name="movement"><option value="count">Stock count</option>'+
    (isTracked(item)?'<option value="receive">Receive stock</option><option value="out">Stock out</option><option value="waste">Record waste</option>'+
    (state.kitchen.mode==='advanced'?'<option value="supplier-return">Supplier return</option>':''):'')+
    '</select></label><label>Quantity ('+(item.unit || 'units')+')<input name="quantity" type="number" min="0" step="1" required></label>'+
    '<output id="count-difference"></output><div id="stock-cost" hidden><label>Total purchase cost (₹)<input name="value" type="number" min="0" step=".01" disabled required></label></div>'+
    '<label>Reason or supplier reference<input name="reference" maxlength="100" required></label>'+
    '<p class="form-error" role="alert" hidden></p><div class="dialog-actions"><button class="primary">Save stock</button></div></form>');
}
function menuEditor(id) {
  const item = state.menu.find(product=>product.id===id);
  openModal(item?'Edit menu item':'Add menu item','<form id="menu-form" data-id="'+(item?.id||'')+'">'+
    '<label>Item name<input name="name" required maxlength="80" value="'+escape(item?.name)+'"></label><label>Category<input name="category" list="menu-category-options" required maxlength="40" value="'+escape(item?.category)+'"></label>'+
    '<datalist id="menu-category-options">'+categoryNames(state).map(name=>'<option value="'+escape(name)+'"></option>').join('')+'</datalist>'+
    '<details class="regional-fields"><summary>'+t('Regional item names')+'</summary><div>'+[...locales].slice(1).map(([code,label])=>
      '<label lang="'+code+'">'+label+'<input name="name-'+code+'" lang="'+code+'" maxlength="80" value="'+escape(item?.names?.[code])+'"></label>').join('')+
    '</div></details><label>Barcode<input name="barcode" maxlength="40" value="'+escape(item?.barcode)+'"></label><label>HSN<input name="hsn" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" value="'+escape(item?.hsn)+'"></label>'+
    '<label>Tax rate (%)<input name="tax-rate" type="number" min="0" max="100" step=".01" placeholder="Shop rate ('+state.taxBasisPoints/100+')" value="'+(item?.taxBasisPoints===undefined?'':item.taxBasisPoints/100)+'"></label>'+
    '<label>Price (₹)<input name="price" type="number" min=".01" max="999999" step=".01" required value="'+(item?item.price/100:'')+'"></label><label>Diet<select name="diet"><option value="veg">Vegetarian</option><option value="nonveg" '+(item?.diet==='nonveg'?'selected':'')+'>Non-vegetarian</option></select></label>'+
    (state.kitchen.mode==='advanced'?'<label>POS item type<select name="option-type"><option value="">Regular item</option>'+
      ['Variant','Add-on'].map(value=>'<option'+(item?.optionType===value?' selected':'')+'>'+value+'</option>').join('')+
      '</select></label><label>Parent menu item<select name="parent"><option value="">Choose item</option>'+
      state.menu.filter(parent=>parent.id!==id&&!parent.optionType).map(parent=>'<option value="'+escape(parent.id)+'"'+(parent.id===item?.parentId?' selected':'')+'>'+
        escape(parent.name)+'</option>').join('')+'</select></label>':'')+
    '<label class="check"><input type="checkbox" name="active" '+(item?.active!==false?'checked':'')+'> Available in register</label><p class="form-error" role="alert" hidden></p><div class="dialog-actions"><button class="primary">Save item</button></div></form>');
}

function photoEditor(id) {
  const item=state.menu.find(product=>product.id===id);
  if (!item) return;
  openModal(t('Item photo')+' · '+escape(itemName(item)),'<form id="item-photo-form" data-id="'+escape(id)+'">'+
    (photoIds.has(id)?'<div class="photo-preview"><img data-item-photo="'+escape(id)+'" alt="" decoding="async"></div>':
      starterPhoto(item)?'<div class="photo-preview"><img src="'+starterPhoto(item)+'" alt="" decoding="async"></div>':'')+
    '<label>'+t('Choose photo')+'<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required></label>'+
    '<p>JPG, PNG or WebP, up to 12 MB</p>'+formError+'<div class="dialog-actions">'+
    (photoIds.has(id)?btn('Remove photo','remove-photo:'+id):'')+'<button class="primary">'+t('Save photo')+'</button></div></form>');
  loadVisiblePhotos(modal);
}

async function removePhoto(id) {
  const form=modal.querySelector('#item-photo-form');
  if (!form || form.dataset.id!==id || form.dataset.busy) return;
  form.dataset.busy='true';
  try {
    await deleteProductPhoto(id);
    photoIds.delete(id);
    if (form.isConnected) photoEditor(id);
    status('Photo removed.');
  } catch (error) {
    const field=form.querySelector('.form-error');
    field.hidden=false;
    field.textContent=error.message;
  } finally { delete form.dataset.busy; }
}
function chooseTable(id) {
  selectedId=state.orders.find(o=>o.table===id)?.id ?? save(next=>openOrder(next,'Dine-in',id,saleLocation).id);
  mode='Dine-in';
  navigate('Register');
}
function addProduct(id, fromSearch = false) {
  if(activeOrder()?.external)throw new Error('This customer order keeps its confirmed items. Start a new bill to add other products.');
  if (mode==='Dine-in' && !activeOrder()) { navigate('Floor'); status('Choose a table before adding items.'); return; }
  selectedId=save(next=>{
    const order=activeOrder(next) ?? openOrder(next,mode,undefined,saleLocation);
    addLine(order,next.menu.find(item=>item.id===id));
    checkOrderStock(next,order);
    return order.id;
  });
  if (fromSearch) search='';
  render();
  (fromSearch?app.querySelector('#product-search'):app.querySelector('[data-product="'+id+'"]'))?.focus({preventScroll:true});
}
function changeQuantity(id, delta) {
  save(next=>{
    const order=activeOrder(next);
    const line=order.lines.find(l=>l.id===id);
    if (delta>0) {
      addLine(order,next.menu.find(item=>item.id===id));
      checkOrderStock(next,order);
      return;
    }
    if (line.qty+delta<line.sent) return;
    line.qty+=delta;
    if (!line.qty) order.lines=order.lines.filter(l=>l!==line);
  });
  render();
  (app.querySelector('[data-'+(delta>0?'plus':'minus')+'="'+id+'"]:not(:disabled)')||app.querySelector('#product-search'))?.focus({preventScroll:true});
}
function csv() {
  const quote = value => '"'+String(value??'').replaceAll('"','""')+'"';
  const decimal = value => (value/100).toFixed(2);
  const headers=['Receipt','Order type','Table','Date','Payment','Cash','UPI','Card','Subtotal','Discount','Tax','Total','Record type','Original receipt','Credit','Other online','Cake advance used','Bank transfer'];
  const rows=filterReceipts().map(r=>[r.id,r.mode,r.table,r.createdAt,r.method,
    ...tenders.map(method=>decimal(receiptTenders(r).find(p=>p.method===method)?.amount ?? 0)),
    decimal(r.subtotal),decimal(r.discount ?? 0),decimal(r.tax),decimal(r.total),'Sale','',decimal(r.method==='Credit'?r.total:0),decimal(r.method==='Online'?r.total:0),
    decimal(receiptTenders(r).find(p=>p.method==='Advance')?.amount ?? 0),'0.00']);
  const refunds=filterRefunds().map(r=>[r.id,'','',r.createdAt,r.tenders.map(p=>p.method).join(' + '),
    ...tenders.map(method=>decimal(-(r.tenders.find(p=>p.method===method)?.amount ?? 0))),
    r.subtotal===undefined?'':decimal(-r.subtotal),r.discount===undefined?'':decimal(-r.discount),
    decimal(-r.tax),decimal(-r.total),'Refund',r.receiptId,decimal(-(r.tenders.find(p=>p.method==='Credit')?.amount ?? 0)),
    decimal(-(r.tenders.find(p=>p.method==='Online')?.amount ?? 0)),'0.00',decimal(-(r.tenders.find(p=>p.method==='Bank transfer')?.amount ?? 0))]);
  const collections=state.collections.filter(belongsToRange).map(entry=>[entry.id,'','',entry.createdAt,entry.method,
    ...tenders.map(method=>decimal(method===entry.method?entry.total:0)),'','','','','Collection',entry.receiptId,decimal(-entry.total),'0.00','0.00',decimal(entry.method==='Bank transfer'?entry.total:0)]);
  const advances=state.advances.filter(row=>row.kind!=='Kept'&&belongsToRange(row)).map(entry=>[entry.id,'Pickup','',entry.createdAt,entry.method,
    ...tenders.map(method=>decimal(method===entry.method?entry.total:0)),'','','','',entry.kind==='Refund'?'Cake advance refund':'Cake advance','','0.00','0.00','0.00','0.00']);
  const url=URL.createObjectURL(new Blob([[headers,...rows,...refunds,...collections,...advances].map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download='eromart-sales-'+from+'-'+to+'.csv';
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function dashboardCsv() {
  const matching=dashboardMatching([...filterReceipts()].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)));
  const rows=matching.slice((dashboardPage-1)*6,dashboardPage*6);
  const headers=['Receipt','Order type','Date','Payment','Billed amount','Refund','Customer'];
  const values=rows.map(row=>[row.id,row.mode+(row.table?' · '+row.table:''),row.createdAt,row.method,
    (row.total/100).toFixed(2),(sum(state.refunds.filter(refund=>refund.receiptId===row.id))/100).toFixed(2),row.customerName??'']);
  const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
  const data='\ufeff'+[headers,...values].map(row=>row.map(quote).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');
  anchor.href=url; anchor.download='eromart-dashboard-'+from+'-'+to+'.csv'; anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  status('Visible transactions exported.');
}
async function handleAction(action) {
  const [key,id]=action.split(':');
  if(counter.action(key,id))return;
  if(bakery.action(key,id)||online.action(key,id))return;
  switch(key) {
    case 'dashboard-previous': dashboardPage=Math.max(1,dashboardPage-1); refreshDashboardTransactions(); break;
    case 'dashboard-next': dashboardPage++; refreshDashboardTransactions(); break;
    case 'dashboard-export': dashboardCsv(); break;
    case 'dashboard-payments': {
      const rows=filterReceipts().flatMap(receiptTenders);
      const refunds=filterRefunds().flatMap(receiptTenders);
      const collections=[...state.collections,...state.advances].filter(belongsToRange);
      const methods=[...tenders,'Online',...(state.collections.some(row=>row.method==='Bank transfer')?['Bank transfer']:[])];
      openModal('Payment breakdown','<p>Net collected for the selected dates, including credit collections, cake advances and refunds.</p>'+
        methods.map(method=>'<div class="dashboard-modal-row"><span>'+method+'</span><strong>'+money(sum(rows.filter(row=>row.method===method),'amount')+sum(collections.filter(row=>row.method===method))-sum(refunds.filter(row=>row.method===method),'amount'))+'</strong></div>').join('')+
        '<div class="dialog-actions">'+btn('View reports','dashboard-page:Reports')+'</div>');
      break;
    }
    case 'dashboard-chart': {
      const start=new Date(from+'T00:00:00');
      const end=new Date(to+'T00:00:00');
      const dayNumber=date=>Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
      const days=dayNumber(end)-dayNumber(start)+1;
      const hourly=days===1, step=hourly?4:Math.max(1,Math.ceil(days/14));
      const index=Number(id);
      const rows=filterReceipts().filter(receipt=>{
        const date=new Date(receipt.createdAt);
        return (hourly?Math.floor(date.getHours()/4):Math.floor((dayNumber(date)-dayNumber(start))/step))===index;
      });
      openModal('Sales interval','<p>'+rows.length+' completed '+(rows.length===1?'bill':'bills')+' · '+money(sum(rows))+' billed</p>'+
        (rows.length?'<div class="dashboard-modal-receipts">'+rows.map(row=>'<div class="dashboard-modal-row"><span>'+escape(row.id)+' · '+time(row.createdAt)+'</span>'+btn('View','receipt:'+row.id)+'</div>').join('')+'</div>':'<p>No bills in this interval.</p>'));
      break;
    }
    case 'dashboard-page': if(pages.includes(id)) { if(modal.open) modal.close(); if(id==='Stock') stockView='on-hand'; navigate(id); } break;
    case 'dashboard-purchases':
      stockView='purchases'; navigate('Stock');
      if (state.suppliers.length) purchaseEditor('new');
      else { supplierEditor('new'); status('Add a supplier first, then create a purchase order.'); }
      break;
    case 'new': {
      mode='Quick bill';
      selectedId=save(next=>openOrder(next,mode,undefined,saleLocation).id);
      search=''; category='All';
      navigate('Register');
      app.querySelector('#product-search').focus();
      break;
    }
    case 'send-print':
    case 'send': {
      const ticket=save(next=>makeTicket(next,activeOrder(next)));
      render();
      openModal('Kitchen ticket saved','<p>'+ticket.id+' · '+modeLabel(ticket)+'</p><div class="dialog-actions">'+btn('Done','close')+btn('Print KOT','ticket:'+ticket.id,true)+'</div>');
      if(key==='send-print') await handleAction('ticket:'+ticket.id);
      break;
    }
    case 'prepare-order': {
      openModal('Confirm preparation','<form id="prepare-order-form"><p>Post ingredients for the unprepared items on this bill.</p>'+
        formError+'<div class="dialog-actions"><button class="primary">Post preparation</button></div></form>');
      break;
    }
    case 'open': selectedId=id; mode=activeOrder().mode; render(); app.querySelector('#product-search').focus(); break;
    case 'clear-bill': {
      save(next=>{next.orders=next.orders.filter(order=>order.id!==selectedId || order.lines.some(line=>line.sent));});
      if (!activeOrder()) selectedId=null;
      render(); app.querySelector('#product-search').focus();
      break;
    }
    case 'discount': {
      const order=activeOrder();
      const totals=amount(order,state.taxBasisPoints);
      openModal('Bill discount',`<form id="discount-form"><label>Discount (₹)<input name="discount" type="number" min="0" max="${totals.subtotal/100}" step=".01" value="${(totals.discount ?? 0)/100}" required></label><div class="dialog-actions"><button class="primary">Apply discount</button></div></form>`);
      break;
    }
    case 'shift': {
      const labels={open:'Opening float',close:'Counted cash',in:'Cash received',out:'Cash paid out'};
      openModal(labels[id],`<form id="shift-form" data-action="${id}"><label>${labels[id]} (₹)<input name="amount" type="number" min="0" step=".01" required></label>${id==='in'||id==='out'?'<label>Reason<input name="reason" maxlength="100" required></label>':''}<p class="form-error" role="alert" hidden></p><div class="dialog-actions"><button class="primary">Save</button></div></form>`);
      break;
    }
    case 'status': save(next=>advanceTicket(next,id)); render(); break;
    case 'payment': payment(); break;
    case 'payment-start': runOnline(activeOrder(),'start'); break;
    case 'payment-check': runOnline(state.orders.find(order=>order.id===id),'check'); break;
    case 'payment-cancel': runOnline(state.orders.find(order=>order.id===id),'cancel'); break;
    case 'owner-sync': onlineTick(); break;
    case 'cake': viewCake(id); break;
    case 'cake-new': cakeEditor(); break;
    case 'gst-export': gstCsv(); break;
    case 'staff-new': staffEditor(); break;
    case 'staff-edit': staffEditor(id); break;
    case 'staff-lock': lockRegister(); break;
    case 'staff-recovery': showLock(true); break;
    case 'staff-cancel': staffDialog.close(); break;
    case 'staff-code': replaceRecoveryCode().catch(error=>status(error.message)); break;
    case 'staff-off': openModal('Turn off login?','<p>Everyone at the counter will be able to give discounts and refunds and change settings. The staff list and PINs are removed. Past records keep their names.</p><form id="staff-off-form">'+formError+
      '<div class="dialog-actions">'+btn('Cancel','close')+'<button class="primary">Turn off login</button></div></form>'); break;
    case 'cake-edit': cakeEditor(id); break;
    case 'cake-view': cakeView=id; render(); break;
    case 'cake-advance': cakePayment(id,false); break;
    case 'cake-collect': cakePayment(id,true); break;
    case 'cake-cancel': cakeCancellation(id); break;
    case 'cake-send': save(next=>sendCake(next,id)); render(); viewCake(id); status('Sent to kitchen.'); break;
    case 'cake-print': {
      const order=state.cakeOrders.find(row=>row.id===id);
      print(cakeReceipt(order,{total:cakeTotal(order),paid:cakePaid(state,order),
        payments:state.advances.filter(row=>row.orderId===id&&row.kind!=='Kept').reverse()},{...state.receiptSettings,...state.gst}));
      break;
    }
    case 'backup-download': case 'backup-folder': case 'backup-resume': case 'backup-off': backupAction(key); break;
    case 'kitchen-settings': {
      const settings=state.kitchen;
      kitchenEditor('Kitchen Inventory settings','kitchen-settings-form',
        '<label>Mode<select name="kitchen-mode"><option value="basic">Basic</option><option value="advanced"'+(settings.mode==='advanced'?' selected':'')+'>Advanced</option></select></label>'+
        '<label>Ingredient posting<select name="posting"><option value="prepare">On confirmed preparation</option><option value="sale"'+
        (settings.posting==='sale'?' selected':'')+'>At checkout</option></select></label>'+
        '<label>Kitchen navigation language<select name="language"><option value="en">English</option><option value="ta"'+
        (settings.language==='ta'?' selected':'')+'>தமிழ்</option></select></label>'+
        '<div id="advanced-options"'+(settings.mode==='advanced'?'':' hidden')+'>'+
          [['batches','Batch tracking and expiry'],['production','Production batches'],['costing','Advanced cost reports']].map(([name,label])=>
            '<label class="check"><input name="'+name+'" type="checkbox" '+(settings[name]?'checked':'')+'> '+label+'</label>').join('')+
          quantityField('Target margin (%)','minimum-margin',0,settings.minimumMargin ?? 0)+
          quantityField('Count approval threshold (0 disables)','count-threshold',0,settings.countThreshold ?? 0)+
          '<label>Owner key for approval setting changes<input name="approval-key" type="password" autocomplete="off"></label>'+
          '<div class="controls">'+btn('Add location','location')+'</div></div>');
      break;
    }
    case 'location': kitchenEditor('Add stock location','location-form','<label>Location name<input name="name" maxlength="60" required></label>'); break;
    case 'quick-purchase': kitchenEditor('Add purchase','quick-purchase-form',locationField('Location')+
      '<label>Stock item<select name="item" required>'+stockOptions()+'</select></label>'+quantityField('Received quantity','quantity',1)+
      '<label>Purchase unit<select name="purchase-unit"><option value="base">Stock unit</option></select></label>'+
      costField('Total purchase cost (₹)')+'<label>Reference<input name="reference" maxlength="80"></label>','Save purchase'); break;
    case 'waste': kitchenEditor('Record waste','waste-form',locationField('Location')+
      '<label>Stock item<select name="item" required>'+stockOptions()+'</select></label>'+quantityField('Wasted quantity','quantity',1)+
      '<label>Reason<input name="reason" required maxlength="120"></label>'); break;
    case 'expense': kitchenEditor('Add expense','expense-form',locationField('Kitchen')+
      '<label>Category<input name="category" maxlength="60" required placeholder="e.g. labour, gas, packaging"></label>'+
      (state.kitchen.costing?'<label>Sales channel<select name="channel"><option value="">Shared expense</option>'+
        modes.map(channel=>'<option>'+channel+'</option>').join('')+'</select></label>':'')+
      costField('Amount (₹)')+'<label>From<input type="date" name="expense-from" required value="'+localDay()+'"></label>'+
      '<label>To<input type="date" name="expense-to" required value="'+localDay()+'"></label>'); break;
    case 'transfer': kitchenEditor('New transfer','transfer-form',locationField('From',stockLocation,'origin')+
      locationField('To',state.kitchen.locations.find(item=>item.id!==stockLocation)?.id,'destination')+
      '<label>Stock item<select name="item" required>'+stockOptions()+'</select></label>'+quantityField('Quantity','quantity',1),'Dispatch stock'); break;
    case 'transfer-receive':
    case 'transfer-cancel':
      save(next=>finishTransfer(next,id,key==='transfer-cancel')); render(); break;
    case 'reorder': {
      const levels=stockItems(state).find(item=>item.id===id).reorder?.[stockLocation];
      kitchenEditor('Reorder level','reorder-form','<input type="hidden" name="item" value="'+escape(id)+'">'+
        quantityField('Minimum quantity','minimum',0,levels?.minimum ?? 0)+quantityField('Reorder target','target',0,levels?.target ?? 0));
      break;
    }
    case 'count-approval':
      kitchenEditor('Review stock count','count-approval-form','<input type="hidden" name="request" value="'+escape(id)+'">'+
        '<label>Decision<select name="decision"><option value="approve">Approve adjustment</option><option value="reject">Reject adjustment</option></select></label>'+
        '<label>Owner access key<input type="password" name="key" required autocomplete="off"></label>','Confirm decision'); break;
    case 'production': productionEditor(); break;
    case 'production-plan': {
      const form=document.querySelector('#production-form');
      const item=stockItems(state).find(row=>row.id===form.elements.output.value);
      const amount=form.elements.planned.valueAsNumber;
      if (!item?.recipe?.length||!Number.isSafeInteger(amount)||amount<1) throw new Error('Choose an item with a recipe and enter planned output.');
      document.querySelector('#production-inputs').innerHTML=recipeDemand(item,amount).map(productionRow).join('');
      break;
    }
    case 'production-line': document.querySelector('#production-inputs').insertAdjacentHTML('beforeend',productionRow()); break;
    case 'receipts': navigate('Receipts'); break;
    case 'receipt': viewReceipt(state.receipts.find(r=>r.id===id)); break;
    case 'refund': returnEditor(state.receipts.find(r=>r.id===id)); break;
    case 'customer': customerEditor(id); break;
    case 'bill-customer': billingCustomerPicker(id); break;
    case 'bill-customer-new': customerEditor(undefined,id); break;
    case 'change-table': tableChangeEditor(); break;
    case 'customer-view': viewCustomer(state.customers.find(item=>item.id===id)); break;
    case 'collect': collectionEditor(state.receipts.find(item=>item.id===id)); break;
    case 'collection-print': {
      const entry=state.collections.find(item=>item.id===id);
      const receipt=state.receipts.find(item=>item.id===entry.receiptId);
      print(collectionReceipt(entry,receipt,{...state.receiptSettings,...state.gst},creditDue(state,receipt)));
      break;
    }
    case 'ingredient': ingredientEditor(id); break;
    case 'recipe': recipeEditor(id); break;
    case 'recipe-line': {
      const rows=document.querySelector('#recipe-lines');
      rows.insertAdjacentHTML('beforeend',recipeRow());
      rows.lastElementChild.querySelector('select').focus();
      break;
    }
    case 'supplier': supplierEditor(id); break;
    case 'purchase': purchaseEditor(id); break;
    case 'purchase-view': viewPurchase(state.purchases.find(item=>item.id===id)); break;
    case 'purchase-receive': receiveEditor(state.purchases.find(item=>item.id===id)); break;
    case 'purchase-line': {
      const rows = document.querySelector('#purchase-lines');
      rows.insertAdjacentHTML('beforeend',purchaseRow());
      rows.lastElementChild.querySelector('select').focus();
      break;
    }
    case 'purchase-approve':
    case 'purchase-cancel': {
      if (key==='purchase-cancel' && !document.querySelector('#purchase-cancel-confirm')) {
        openModal('Cancel remaining items on '+id,'<div id="purchase-cancel-confirm"><p>Units already received will stay in stock.</p>'+
          '<div class="dialog-actions">'+btn('Back','purchase-view:'+id)+btn('Confirm cancellation','purchase-cancel:'+id,true)+'</div></div>');
        break;
      }
      const order=save(next=>changePurchase(next,id,key==='purchase-approve'?'approve':'cancel'));
      render(); viewPurchase(order);
      break;
    }
    case 'ticket': {
      const t=state.tickets.find(ticket=>ticket.id===id);
      print(kitchenReceipt(t,state.receiptSettings));
      break;
    }
    case 'cancel-ticket': {
      const line=activeOrder().lines.find(item=>item.id===id);
      openModal('Cancel sent item','<form id="cancel-ticket-form" data-id="'+escape(id)+'"><p>'+escape(line.name)+'</p>'+
        '<label>Quantity to cancel<input name="quantity" type="number" min="1" max="'+line.sent+'" value="1" step="1" required></label>'+
        '<label>Reason<input name="reason" maxlength="100" required></label><p class="form-error" role="alert" hidden></p>'+
        '<div class="dialog-actions"><button class="primary">Send cancellation</button></div></form>');
      break;
    }
    case 'print': print(formatReceipt(state.receipts.find(r=>r.id===id))); break;
    case 'reprint': print(formatReceipt(state.receipts.find(r=>r.id===id),true)); break;
    case 'print-summary': {
      const rows = filterReceipts();
      const refunds = filterRefunds();
      const payments = rows.flatMap(receiptTenders);
      const returned = refunds.flatMap(receiptTenders);
      print(`<div class="print-body"><h2>Sales summary</h2><p>${from} to ${to}</p><p>${rows.length} bills</p><p>Sales ${money(sum(rows))}</p><p>Refunds ${money(sum(refunds))}</p><p>Net sales ${money(sum(rows)-sum(refunds))}</p><p>Net tax ${money(sum(rows,'tax')-sum(refunds,'tax'))}</p><p>Discount ${money(rows.reduce((total,r)=>total+(r.discount ?? 0),0))}</p>`+
        [...tenders,'Online',...(state.collections.some(row=>row.method==='Bank transfer')?['Bank transfer']:[])].map(method=>`<p>${method} ${money(sum(payments.filter(p=>p.method===method),'amount')+
          sum([...state.collections,...state.advances].filter(p=>p.method===method&&belongsToRange(p)))-sum(returned.filter(p=>p.method===method),'amount'))}</p>`).join('')+'</div>');
      break;
    }
    case 'menu': menuEditor(id); break;
    case 'category-new': categoryEditor(); break;
    case 'toggle-sidebar':
      saveSidebarPreferences({...sidebarPreferences,collapsed:!sidebarPreferences.collapsed});
      refreshSidebar('toggle-sidebar'); break;
    case 'customize-sidebar': editSidebar(); break;
    case 'sidebar-up': moveSidebarItem(id,'up'); break;
    case 'sidebar-down': moveSidebarItem(id,'down'); break;
    case 'reset-sidebar':
      editSidebar(pages,[]);
      modal.querySelector('[data-action="reset-sidebar"]').focus(); break;
    case 'item-photo': photoEditor(id); break;
    case 'remove-photo': removePhoto(id); break;
    case 'toggle-photos':
      localStorage.setItem(photoPreferenceKey,usePhotoGrid()?'hide':'show');
      render(); app.querySelector('[data-action="toggle-photos"]')?.focus(); break;
    case 'stock': stockEditor(id); break;
    case 'menu-page': navigate('Menu'); break;
    case 'export': csv(); break;
    case 'close': modal.close(); break;
    case 'install': installEvent?.prompt(); break;
  }
}

for (const type of ['click','submit']) document.addEventListener(type,event=>{
  const target=event.composedPath()[0];
  if (!target.closest('#staff-dialog')) lastEvent={type,target:type==='click'?target.closest('button') ?? target:target,submitter:event.submitter};
},true);
for (const type of ['pointerdown','keydown']) document.addEventListener(type,()=>{lastActivity=Date.now();},true);
staffDialog.addEventListener('close',()=>{ if (isLocked()) showLock(); else if (!staffDialog.open) staffDialog.innerHTML=''; });
setInterval(()=>{ if (isManager(currentStaff()) && Date.now()-lastActivity>5*60*1000) lockRegister(); },10000);

document.addEventListener('click', async event=>{
  const b=event.target.closest('button');
  if (!b) return;
  const d=b.dataset;
  if (d.kact) {event.preventDefault();ktAction(d.kact,d.kid,b).catch(error=>status(error.message));return;}
  if (d.action) event.preventDefault();
  try {
    if (d.page) {
      const sidebarScroll = b.closest('nav').scrollTop;
      navigate(d.page);
      const current = app.querySelector('.sidebar [aria-current="page"]');
      current.closest('nav').scrollTop = sidebarScroll;
      current.focus({ preventScroll: true });
    }
    else if (d.action) await handleAction(d.action);
    else if (d.stockView) {
      stockView = d.stockView;
      render();
      app.querySelector('[data-stock-view][aria-pressed="true"]').focus();
    }
    else if (Object.hasOwn(d,'removePurchaseLine')) {
      b.closest('.purchase-row').remove();
      document.querySelector('[data-action="purchase-line"]').focus();
    }
    else if (Object.hasOwn(d,'removeRecipeLine')) {
      b.closest('.recipe-row').remove();
      document.querySelector('[data-action="recipe-line"]').focus();
    }
    else if (Object.hasOwn(d,'removeProductionLine')) b.closest('.production-row').remove();
    else if (d.product) addProduct(d.product);
    else if (d.plus || d.minus) changeQuantity(d.plus||d.minus,d.plus?1:-1);
    else if (d.table) chooseTable(d.table);
    else if (d.mode) {
      if (d.mode==='Dine-in') navigate('Floor');
      else if (d.mode!==mode) {
        const order=activeOrder();
        if (order && !order.table && !order.lines.length) save(next=>{activeOrder(next).mode=d.mode;});
        else selectedId=null;
        mode=d.mode;
        render();
      }
    }
    else if (d.category) {category=d.category; render(); app.querySelector('[aria-pressed="true"][data-category]')?.focus();}
    else if (d.period) {period=d.period; from=localDay(dayAgo(period==='Today'?0:period==='Yesterday'?1:6)); to=localDay(dayAgo(period==='Yesterday'?1:0)); dashboardPage=1; render();}
  } catch (error) { status(error.message); }
});
document.addEventListener('input', event=>{
  const target=event.target;
  if (target.id==='kt-query') {kitchenQuery=target.value;refreshKitchen();return;}
  if (target.form?.id==='stock-form'&&target.name==='quantity') updateCount(target.form);
  if (target.form?.id==='refund-form' && target.name.startsWith('qty:')) updateReturnQuote(target.form);
  if (target.id==='product-search') {
    search=target.value;
    const grid=document.querySelector('#products');
    grid.innerHTML=products();
    loadVisiblePhotos(grid);
  }
  if (target.id==='receipt-search') {receiptSearch=target.value; document.querySelector('#receipt-list').innerHTML=receiptResults();}
  if (target.id==='dashboard-search') { dashboardSearch=target.value; dashboardPage=1; refreshDashboardTransactions(); }
  if (target.id==='stock-search') {
    stockSearch=target.value;
    document.querySelector('#stock-rows').innerHTML=stockRows();
  }
});
function updateCount(form) {
  const difference=form.elements.quantity.valueAsNumber-Number(form.dataset.onHand);
  document.querySelector('#count-difference').textContent=form.elements.movement.value==='count'&&Number.isFinite(difference)?
    'Count difference '+(difference>0?'+':'')+difference:'';
}
document.addEventListener('keydown', event=>{
  if (event.target.id!=='product-search' || event.key!=='Enter' || event.isComposing) return;
  event.preventDefault();
  const code=event.target.value.trim().toLowerCase();
  if (!code) return;
  const item=state.menu.find(p=>p.active && (p.barcode?.toLowerCase()===code || p.id.toLowerCase()===code));
  if (!item) { status('No item matches that code or barcode.'); return; }
  try { addProduct(item.id,true); } catch (error) { status(error.message); }
});
document.addEventListener('change', event=>{
  const target=event.target;
  try {
    counter.input(target);
    if(bakery.change(target))return;
    if (['kt-type','kt-station','kt-sort'].includes(target.id)) {
      if(target.id==='kt-type') kitchenType=target.value;
      else if(target.id==='kt-station') kitchenStation=target.value;
      else kitchenSort=target.value;
      refreshKitchen();return;
    }
    if (target.hasAttribute('data-kitem')) {
      save(next=>setTicketItemDone(next,target.dataset.kid,Number(target.dataset.kitem),target.checked));refreshKitchen();return;
    }
    if (target.id==='kt-newtype') {
      const table=document.querySelector('#kt-newtable');table.disabled=target.value!=='Dine-in';table.required=target.value==='Dine-in';return;
    }
    if (target.id==='dashboard-metric') {dashboardMetric=target.value; render(); return;}
    if (target.id==='dashboard-payment-filter') {dashboardPayment=target.value; dashboardPage=1; refreshDashboardTransactions(); return;}
    if (target.name==='stock-location') {stockLocation=target.value; render(); return;}
    if (target.name==='sale-location') {
      saleLocation=target.value;
      if (activeOrder()&&!activeOrder().lines.length) save(next=>{activeOrder(next).location=saleLocation;});
      render(); return;
    }
    if (target.name==='profit-channel') {reportChannel=target.value; render(); return;}
    if (target.name==='kitchen-mode') {document.querySelector('#advanced-options').hidden=target.value!=='advanced'; return;}
    if (target.form?.id==='quick-purchase-form'&&target.name==='item') {
      const item=stockItems(state).find(row=>row.id===target.value);
      const select=target.form.elements['purchase-unit'];
      select.replaceChildren(new Option(item?.unit ?? 'pcs','base'));
      if (item?.supplyUnit) select.add(new Option(item.supplyUnit+' ('+item.conversion+' '+item.unit+')','alternate'));
      return;
    }
    if (target.form?.id==='stock-form'&&target.name==='movement') {
      const receive=target.value==='receive';
      document.querySelector('#stock-cost').hidden=!receive;
      target.form.elements.value.disabled=!receive;
      updateCount(target.form);
      return;
    }
    if (['from','to'].includes(target.name)) {
      if (!target.value || (target.name==='from'?target.value>to:target.value<from)) {status('Choose a valid date range.'); render(); return;}
      if (target.name==='from') from=target.value; else to=target.value;
      period='Custom';
      dashboardPage=1;
      render();
    }
    if (target.id==='order-note' && activeOrder()) save(next=>{activeOrder(next).note=target.value.trim();});
    if (target.name==='tax-on') {
      try { save(next=>setTaxOn(next,target.checked)); }
      finally { render(); }
      app.querySelector('[name="tax-on"]')?.focus();
      status(state.taxOff?'Tax is off for new and open bills.':'Tax is on for new and open bills.');
      return;
    }
    if (target.form?.id==='cake-collect-form' && target.name==='method') {
      document.querySelector('#cake-amount').hidden=target.value!=='Cash';
      target.form.elements.amount.disabled=target.value!=='Cash';
    }
    if (target.form?.id==='payment-form' && target.name==='method') {
      const cash=target.value==='Cash';
      const split=target.value==='Split';
      const credit=target.value==='Credit';
      document.querySelector('#cash-label').hidden=!cash;
      target.form.elements.received.disabled=!cash;
      const fields=document.querySelector('#split-fields');
      fields.hidden=!split;
      fields.querySelectorAll('input').forEach(input=>{input.disabled=!split;});
      document.querySelector('#credit-label').hidden=!credit;
      target.form.elements.customer.disabled=!credit;
      document.querySelector('#digital-help').hidden=cash||credit;
    }
  } catch (error) {status(error.message);}
});
document.addEventListener('submit', async event=>{
  const form=event.target;
  const data=new FormData(form);
  event.preventDefault();
  try {
    if(counter.submit(form,data))return;
    if(bakery.submit(form,data)||online.submit(form,data))return;
    if(form.id==='marketplace-payment-form'){
      const receipt=save(next=>settle(next,activeOrder(next),'Marketplace'));
      selectedId=null;render();viewReceipt(receipt,false);status('Marketplace settlement recorded. No new payment collected.');online.sync();return;
    }
    if (form.id.startsWith('kt-')) {ktSubmit(form,data);return;}
    if (form.id==='staff-login-form' || form.id==='staff-approval-form') { await checkStaffPin(form,data); return; }
    if (form.id==='staff-form') { await saveStaffForm(form,data); return; }
    if (form.id==='staff-off-form') {
      save(next=>{next.staff=[]; delete next.recovery;});
      modal.close(); render(); status('Login is off.');
      return;
    }
    if (form.id==='sidebar-form') {
      const visible=data.getAll('visible');
      if (!visible.length) throw new Error(t('Keep at least one module visible.'));
      const order=[...form.querySelectorAll('[data-sidebar-row]')].map(row=>row.dataset.sidebarRow);
      saveSidebarPreferences({...sidebarPreferences,order,hidden:pages.filter(p=>!visible.includes(p))});
      modal.close();
      refreshSidebar('customize-sidebar');
      status(t('Sidebar saved.'));
    } else if (form.id==='language-form') {
      const selected=data.get('language');
      if (!locales.has(selected)) throw new Error('Choose a supported language.');
      localStorage.setItem('eromart.register.language',selected);
      language=selected; render(); status(t('Language saved.'));
    } else if (form.id==='item-photo-form') {
      if (form.dataset.busy) return;
      form.dataset.busy='true';
      const submit=form.querySelector('.primary');
      submit.disabled=true;
      try {
        await storeProductPhoto(form.dataset.id,data.get('photo'));
        photoIds.add(form.dataset.id);
        if (form.isConnected) { modal.close(); render(); }
        status('Photo saved.');
      } finally { submit.disabled=false; delete form.dataset.busy; }
    } else if (form.id==='cake-form') {
      const submit=form.querySelector('.primary');
      if (submit.disabled) return;
      submit.disabled=true;
      try {
        const order=save(next=>saveCakeOrder(next,{...Object.fromEntries(['customerName','phone','pickupAt','name','flavour','message','notes','hsn'].map(key=>[key,data.get(key)])),
          taxBasisPoints:checkRate(data.get('tax-rate')),eggless:data.has('eggless'),weight:Math.round(Number(data.get('weight'))*1000),price:paise(data.get('price'))},
          {id:form.dataset.id,advance:paise(data.get('advance') || 0),method:data.get('method'),operationId:form.dataset.operation}));
        const photo=data.get('photo');
        let message=form.dataset.id?'Cake order saved.':'Cake order '+order.number+' booked.';
        if (photo?.size) {
          try { await storeProductPhoto(cakePhoto(order),photo); photoIds.add(cakePhoto(order)); }
          catch (error) { message='Order saved without the photo. '+error.message; }
        }
        if (form.isConnected) { render(); viewCake(order.id); }
        status(message);
      } finally { submit.disabled=false; }
    } else if (form.id==='cake-advance-form') {
      save(next=>takeAdvance(next,form.dataset.id,data.get('method'),paise(data.get('amount')),form.dataset.operation));
      render(); viewCake(form.dataset.id); status('Advance recorded.');
    } else if (form.id==='cake-collect-form') {
      const receipt=save(next=>collectCake(next,form.dataset.id,data.get('method'),paise(data.get('amount'))));
      render(); viewReceipt(receipt,false); status('Cake handed over. Bill '+receipt.id+' saved.');
    } else if (form.id==='cake-cancel-form') {
      save(next=>cancelCake(next,form.dataset.id,data.get('reason'),paise(data.get('refund') || 0),data.get('method')));
      render(); viewCake(form.dataset.id); status('Cake order cancelled.');
    } else if (form.id==='restore-form') {
      await checkRestore(data.get('backup'));
    } else if (form.id==='restore-confirm-form') {
      await restoreBackup(form);
    } else if (form.id==='sync-form') {
      await connectRegister(form,data);
    } else if (form.id==='payment-form') {
      const method=data.get('method');
      const split=tenders.map(method=>({method,amount:paise(data.get('split-'+method))})).filter(p=>p.amount>0);
      const received=method==='Split'?paise(data.get('split-Cash')):paise(data.get('received'));
      const receipt=save(next=>settle(next,activeOrder(next),method,received,split,data.get('customer')));
      selectedId=null;
      if (mode==='Dine-in') navigate('Floor'); else render();
      viewReceipt(receipt,false);
      if(event.submitter?.dataset.printBill==='true') print(formatReceipt(receipt,false));
      status((method==='Credit'?'Credit bill saved ':'Payment recorded for ')+receipt.id);
    } else if (form.id==='category-form') {
      save(next=>saveCategory(next,data.get('name')));
      modal.close(); render(); status('Category created.');
    } else if (form.id==='menu-form') {
      const name=data.get('name').trim(), itemCategory=data.get('category').trim();
      if (!name || !itemCategory) throw new Error('Enter a name and category.');
      save(next=>{
        const item=next.menu.find(product=>product.id===form.dataset.id);
        const barcode=data.get('barcode').trim();
        if (barcode && next.menu.some(p=>p!==item && (p.barcode?.toLowerCase()===barcode.toLowerCase() || p.id.toLowerCase()===barcode.toLowerCase()))) {
          throw new Error('This barcode is already used by another item.');
        }
        const names=Object.fromEntries([...locales].slice(1).map(([code])=>[code,data.get('name-'+code).trim()]).filter(([,value])=>value));
        const fields={name,names,category:resolveItemCategory(next,itemCategory),price:paise(data.get('price')),diet:data.get('diet'),active:data.has('active'),barcode,hsn:data.get('hsn').trim(),taxBasisPoints:checkRate(data.get('tax-rate'))};
        if (form.elements['option-type']) {
          fields.optionType=data.get('option-type');
          fields.parentId=fields.optionType?data.get('parent'):'';
          if (fields.optionType && !next.menu.some(parent=>parent.id===fields.parentId&&parent.id!==item?.id&&!parent.optionType)) {
            throw new Error('Choose a regular parent menu item for this variant or add-on.');
          }
          if (fields.optionType && item && next.menu.some(child=>child.parentId===item.id)) {
            throw new Error('Move this item’s variants and add-ons before changing its type.');
          }
        }
        if (item) Object.assign(item,fields);
        else next.menu.push({id:'M-'+crypto.randomUUID().slice(0,8),...fields});
      });
      modal.close(); render(); status('Menu item saved.');
    } else if (form.id==='stock-form') {
      if (!data.get('reference').trim()) throw new Error('Enter a reason or reference.');
      const pending=save(next=>{
        if (data.get('movement')==='count') return requestStockCount(next,{id:form.dataset.operation,productId:form.dataset.id,
          location:form.dataset.location,actual:Number(data.get('quantity')),reason:data.get('reference').trim()});
        adjustStock(next,form.dataset.id,data.get('movement'),Number(data.get('quantity')),data.get('reference').trim(),
          form.dataset.location,paise(data.get('value')));
        return false;
      });
      modal.close(); render(); status(pending?'Stock count sent for owner approval.':'Stock updated.');
    } else if (form.id==='discount-form') {
      save(next=>{activeOrder(next).discount=paise(data.get('discount'));});
      modal.close(); render();
    } else if (form.id==='shift-form') {
      save(next=>updateShift(next,form.dataset.action,paise(data.get('amount')),data.get('reason') ?? ''));
      modal.close(); render(); status('Shift updated.');
    } else if (form.id==='refund-form') {
      save(next=>refundBill(next,form.dataset.id,data.get('reason'),data.has('restock'),data.has('confirmed'),
        quantitiesFrom(data),form.dataset.operation,data.has('ingredients')));
      render(); viewReceipt(state.receipts.find(r=>r.id===form.dataset.id)); status('Refund recorded.');
    } else if (form.id==='bill-customer-form') {
      save(next=>assignCustomer(next,next.orders.find(order=>order.id===form.dataset.orderId),data.get('customer')));
      modal.close(); render(); status(t('Customer selected.'));
    } else if (form.id==='change-table-form') {
      save(next=>changeTable(next,next.orders.find(order=>order.id===form.dataset.orderId),data.get('table')));
      modal.close(); render(); status(t('Table changed.'));
    } else if (form.id==='customer-form') {
      save(next=>{
        const customer=saveCustomer(next,{name:data.get('name'),phone:data.get('phone'),gstin:checkGstin(data.get('gstin')),limit:paise(data.get('limit'))},form.dataset.id);
        if (form.dataset.orderId) assignCustomer(next,next.orders.find(order=>order.id===form.dataset.orderId),customer.id);
      });
      modal.close(); render(); status('Customer saved.');
    } else if (form.id==='collection-form') {
      save(next=>collectCredit(next,form.dataset.id,data.get('method'),paise(data.get('amount')),form.dataset.operation));
      render(); viewReceipt(state.receipts.find(r=>r.id===form.dataset.id)); status('Collection recorded.');
    } else if (form.id==='ingredient-form') {
      save(next=>saveIngredient(next,data.get('name'),data.get('unit') ?? next.ingredients.find(item=>item.id===form.dataset.id)?.unit,form.dataset.id,{
        supplyUnit:data.get('supply-unit'),conversion:data.get('conversion'),allergens:data.get('allergens') ?? undefined
      }));
      modal.close(); render(); status('Ingredient saved.');
    } else if (form.id==='recipe-form') {
      const choices=data.getAll('ingredient');
      const quantities=data.getAll('quantity');
      save(next=>saveRecipe(next,form.dataset.id,choices.map((id,index)=>({id,qty:Number(quantities[index])})),{
        yield:Number(data.get('yield')),instructions:data.get('instructions') ?? undefined,
        productionOutput:form.elements.production?data.has('production'):undefined
      }));
      modal.close(); render(); status('Recipe saved.');
    } else if (form.id==='supplier-form') {
      save(next=>saveSupplier(next,{name:data.get('name'),contact:data.get('contact')},form.dataset.id));
      stockView='purchases'; modal.close(); render(); status('Supplier saved.');
    } else if (form.id==='purchase-form') {
      const rows=[...form.querySelectorAll('.purchase-row')].map(row=>({
        id:row.querySelector('[name="item"]').value, qty:Number(row.querySelector('[name="quantity"]').value),
        cost:paise(row.querySelector('[name="cost"]').value)
      }));
      const order=save(next=>savePurchase(next,data.get('supplier'),rows,form.dataset.id,data.get('location') ?? stockLocation));
      render(); viewPurchase(order); status('Purchase order saved.');
    } else if (form.id==='purchase-receive-form') {
      const quantities=quantitiesFrom(data);
      const details=new Map([...quantities.keys()].map(id=>[id,{ batch:data.get('batch:'+id) ?? '', expiry:data.get('expiry:'+id) ?? '',
        rejected:Number(data.get('rejected:'+id)),quality:data.get('quality:'+id) ?? '' }]));
      const order=save(next=>receivePurchase(next,form.dataset.id,data.get('reference'),quantities,details));
      render(); viewPurchase(order); status('Delivery posted to stock.');
    } else if (form.id==='cancel-ticket-form') {
      const ticket=save(next=>cancelSentItem(next,activeOrder(next),form.dataset.id,Number(data.get('quantity')),data.get('reason')));
      render();
      openModal('Cancellation sent','<p>'+ticket.id+' · '+modeLabel(ticket)+'</p><div class="dialog-actions">'+
        btn('Done','close')+btn('Print cancellation','ticket:'+ticket.id,true)+'</div>');
    } else if (form.id==='prepare-order-form') {
      save(next=>confirmPreparation(next,activeOrder(next),'P-'+crypto.randomUUID()));
      modal.close(); render(); status('Preparation confirmed.');
    } else if (form.id==='kitchen-settings-form') {
      const countThreshold=data.get('kitchen-mode')==='advanced'?Number(data.get('count-threshold')):0;
      if (countThreshold!==(state.kitchen.countThreshold ?? 0)) {
        await api('/api/owner',undefined,{server:state.sync?.server,key:data.get('approval-key').trim()});
      }
      save(next=>saveKitchenSettings(next,{mode:data.get('kitchen-mode'),posting:data.get('posting'),language:data.get('language'),
        batches:data.has('batches'),production:data.has('production'),costing:data.has('costing'),
        minimumMargin:Number(data.get('minimum-margin')),countThreshold}));
      stockView='overview'; modal.close(); navigate('Stock');
    } else if (form.id==='count-approval-form') {
      await api('/api/owner',undefined,{server:state.sync?.server,key:data.get('key').trim()});
      save(next=>resolveStockCount(next,data.get('request'),data.get('decision')));
      modal.close(); render(); status('Count decision recorded.');
    } else if (form.id==='location-form') {
      save(next=>addLocation(next,data.get('name')));
      modal.close(); render(); status('Location added.');
    } else if (form.id==='quick-purchase-form') {
      const item=stockItems(state).find(row=>row.id===data.get('item'));
      const units=Number(data.get('quantity'))*(data.get('purchase-unit')==='alternate'?item?.conversion:1);
      save(next=>quickPurchase(next,data.get('item'),data.get('location'),units,paise(data.get('value')),data.get('reference').trim(),form.dataset.operation));
      modal.close(); render(); status('Purchase posted to stock.');
    } else if (form.id==='waste-form') {
      if (!data.get('reason').trim()) throw new Error('Enter a reason.');
      save(next=>adjustStock(next,data.get('item'),'waste',Number(data.get('quantity')),data.get('reason').trim(),data.get('location')));
      modal.close(); render(); status('Waste recorded.');
    } else if (form.id==='expense-form') {
      save(next=>recordExpense(next,{id:form.dataset.operation,category:data.get('category'),location:data.get('location'),value:paise(data.get('value')),
        channel:data.get('channel') ?? '',from:data.get('expense-from'),to:data.get('expense-to')}));
      modal.close(); render(); status('Expense recorded.');
    } else if (form.id==='transfer-form') {
      save(next=>transferInventory(next,{id:form.dataset.operation,productId:data.get('item'),from:data.get('origin'),to:data.get('destination'),qty:Number(data.get('quantity'))}));
      modal.close(); render(); status('Stock dispatched.');
    } else if (form.id==='reorder-form') {
      save(next=>setReorderPoint(next,data.get('item'),stockLocation,Number(data.get('minimum')),Number(data.get('target'))));
      modal.close(); render(); status('Reorder level saved.');
    } else if (form.id==='production-form') {
      const quantities=data.getAll('input-qty');
      save(next=>prepareBatch(next,{id:form.dataset.operation,outputId:data.get('output'),location:data.get('location'),planned:Number(data.get('planned')),
        output:Number(data.get('usable')),inputs:data.getAll('input').map((id,index)=>({id,qty:Number(quantities[index])})),reason:data.get('reason'),
        batch:data.get('batch') ?? '',expiry:data.get('expiry') ?? ''}));
      modal.close(); render(); status('Production posted.');
    } else if (form.id==='receipt-settings') {
      const name=data.get('name').trim();
      if (!name) throw new Error('Enter the business name.');
      save(next=>{next.receiptSettings={name,address:data.get('address').trim(),footer:data.get('footer').trim(),paper:data.get('paper'),hsn:data.has('hsn')};});
      status('Receipt settings saved.');
    } else if (form.id==='tax-form') {
      save(next=>saveGst(next,{rate:data.get('tax'),gstin:data.get('gstin'),fssai:data.get('fssai')}));
      render(); status('GST details saved.');
    } else if (form.id==='category-tax-form') {
      const count=save(next=>saveCategoryTax(next,data.get('category'),data.get('rate'),data.get('hsn')));
      form.reset(); status('Tax rate saved for '+count+' items.');
    }
  } catch (error) {
    const message=form.querySelector('.form-error');
    if (message) {message.textContent=error.message; message.hidden=false;} else status(error.message);
  }
});
window.addEventListener('beforeinstallprompt', event=>{ event.preventDefault(); installEvent=event; if (page==='Settings') render(); });
window.addEventListener('appinstalled', ()=>{ installEvent=null; if (page==='Settings') render(); });
if ('serviceWorker' in navigator) {
  const previouslyControlled=Boolean(navigator.serviceWorker.controller);
  let refreshedForUpdate=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if (!previouslyControlled || refreshedForUpdate || page!=='Overview' || modal.open || document.activeElement?.matches('input,select,textarea')) return;
    refreshedForUpdate=true;
    window.location.reload();
  });
  navigator.serviceWorker.register('/sw.js').catch(()=>status('Offline setup is unavailable in this browser.'));
}
window.addEventListener('online',onlineTick);
window.addEventListener('offline',updateSyncLabel);
setInterval(onlineTick,12000);
setInterval(()=>online.tick(),12000);
window.addEventListener('online',()=>online.sync());
setInterval(autoBackup,60*60*1000);
setInterval(updateKitchenClock,1000);
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&kitchenExpanded&&!modal.open) {
    const button=document.querySelector('[data-kact="full"]');
    if(button) ktAction('full',null,button);
  }
});
render();
if (isLocked()) showLock();
document.addEventListener('input',event=>counter.input(event.target));
listPhotoIds().then(ids=>{
  photoIds=new Set([...ids,...photoIds]);
  if (ids.length&&page==='Register'&&!modal.open) render();
}).catch(()=>{});
backupFolder().then(folder=>{ backupDirectory=folder; return autoBackup(); }).catch(()=>{});
onlineTick();
online.sync();
