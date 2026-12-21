import {initialState} from './pos.mjs';
import {defaultKitchen} from './kitchen.mjs';
import {ensureDining} from './tables-model.mjs';
import {purchaseOrderNumbers} from './purchase-numbers.mjs';

const format='eromart-backup';

export function normalizeState(state) {
  for (const key of ['menu','orders','receipts','tickets']) {
    if (!Array.isArray(state?.[key])) throw new Error('Invalid local data.');
  }
  for (const key of ['stockMovements','shifts','refunds','suppliers','purchases','ingredients','customers','collections','cakeOrders','advances','categories','staff','approvals','closings','combos']) state[key] ??= [];
  state.bakePlans ??= [];
  state.deliveries ??= [];
  state.workResults ??= {};
  state.kitchen ??= defaultKitchen();
  ensureDining(state);
  state.orders.forEach((order,index)=>{ order.number ??= index+1; });
  purchaseOrderNumbers(state,{persist:true});
  return state;
}

// The register access key, staff PINs and recovery code stay on the device. A restored register keeps its own login.
export function createBackup(state,photos={},createdAt=new Date().toISOString()) {
  const copy=structuredClone(state);
  if (copy.sync) delete copy.sync.key;
  if(copy.online)delete copy.online.key;
  delete copy.staff; delete copy.recovery;
  return JSON.stringify({format,version:1,createdAt,state:copy,photos});
}

// Screens print these fields without escaping, so a backup file must not carry markup in them.
function checkCodes(value,key='') {
  if (typeof value==='string') {
    if (/(^id|Id|^number|^status|^method|^mode|^table|At)$/.test(key) && /[<>"'&]/.test(value)) throw new Error('This backup contains invalid records.');
  } else if (value && typeof value==='object') {
    for (const [name,item] of Object.entries(value)) checkCodes(item,Array.isArray(value)?key:name);
  }
}

export function readBackup(text) {
  let data;
  try { data=JSON.parse(text); } catch { throw new Error('This file is not a readable Eromart backup.'); }
  if (data?.format!==format) throw new Error('This file is not an Eromart backup.');
  if (data.version!==1) throw new Error('This backup needs a newer version of Eromart.');
  if (Number.isNaN(Date.parse(data.createdAt))) throw new Error('This backup has no valid date.');
  const defaults=initialState([]);
  for (const [key,value] of Object.entries(defaults)) {
    const saved=data.state?.[key];
    if (saved===undefined && !['menu','orders','receipts','tickets'].includes(key)) continue;
    if (typeof saved!==typeof value || saved===null || Array.isArray(saved)!==Array.isArray(value)) throw new Error('This backup is incomplete or damaged.');
    if (Array.isArray(saved) && saved.some(row=>!row || typeof row!=='object')) throw new Error('This backup is incomplete or damaged.');
  }
  if (data.state.receipts.some(row=>!Number.isSafeInteger(row.total) || !Array.isArray(row.lines)) ||
    [...data.state.orders,...data.state.tickets].some(row=>!Array.isArray(row.lines))) throw new Error('This backup is incomplete or damaged.');
  checkCodes(data.state);
  if(data.state.bakePlans?.some(row=>!Number.isSafeInteger(row.quantity)||row.quantity<1||!['Planned','Completed','Cancelled'].includes(row.status)||
    !row.recipe||!Number.isSafeInteger(row.recipe.recipeVersion)||!Number.isSafeInteger(row.recipe.recipeYield)||row.recipe.recipeYield<1||!Array.isArray(row.recipe.recipe)||
    row.recipe.recipe.some(part=>!Number.isSafeInteger(part.qty)||part.qty<1)||!row.estimate||!Array.isArray(row.estimate.ingredients)||
    row.estimate.ingredients.some(part=>!Number.isSafeInteger(part.qty)||part.qty<0)||row.status==='Completed'&&(!Number.isSafeInteger(row.output)||row.output<0)||
    ['material','labour','overhead','total','unit'].some(key=>!Number.isSafeInteger(row.estimate[key])||row.estimate[key]<0)))throw new Error('This backup has damaged bakery plans.');
  return {createdAt:data.createdAt,state:normalizeState({...defaults,...data.state}),photos:data.photos ?? {}};
}

export function restoredState(current,saved) {
  if (current.orders.some(order=>order.gateway)) throw new Error('Resolve the pending online payment before restoring a backup.');
  const next=structuredClone(saved);
  if (next.sync) delete next.sync.key;
  if(next.online)delete next.online.key;
  if(current.online){
    if(next.online?.branchId&&next.online.branchId!==current.online.branchId)throw new Error('This backup belongs to another online branch.');
    next.online={...next.online,...Object.fromEntries(['key','server','branchId','terminal','location'].map(key=>[key,current.online[key]])),revision:Math.max(current.online.revision ?? 0,next.online?.revision ?? 0)+1};
    delete next.online.pendingPublication;
  }
  next.staff=structuredClone(current.staff ?? []);
  if (current.recovery) next.recovery={...current.recovery}; else delete next.recovery;
  if (current.sync) {
    if (next.sync && next.sync.terminal!==current.sync.terminal) throw new Error('This backup belongs to a different paired register.');
    next.sync={...current.sync,revision:Math.max(current.sync.revision,next.sync?.revision ?? 0)+1};
  }
  return next;
}

// Remembers the chosen backup folder. Browsers only keep folder handles in IndexedDB.
// The Android app (see android/) remembers its own folder instead.
const android=globalThis.eromartAndroid;
function folderStore(mode,action) {
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('eromart-backup',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('settings');
    open.onerror=()=>reject(new Error('Backup settings are unavailable on this device.'));
    open.onsuccess=()=>{
      const transaction=open.result.transaction('settings',mode);
      const request=action(transaction.objectStore('settings'));
      transaction.oncomplete=()=>{open.result.close();resolve(request.result);};
      transaction.onabort=()=>{open.result.close();reject(new Error('The backup folder could not be saved.'));};
    };
  });
}
export const backupFolder=()=>android?android.backupFolder():folderStore('readonly',store=>store.get('folder'));
export const rememberFolder=async folder=>android?undefined:folderStore('readwrite',store=>store.put(folder,'folder'));
export const forgetFolder=()=>android?android.forgetBackupFolder():folderStore('readwrite',store=>store.delete('folder'));

// One file per day. Old files stay until the owner deletes them.
export async function writeBackup(folder,name,text) {
  const file=await folder.getFileHandle(name,{create:true});
  const stream=await file.createWritable();
  try { await stream.write(text); await stream.close(); }
  catch (error) { await stream.abort().catch(()=>{}); throw error; }
}
