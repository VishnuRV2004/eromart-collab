import {createBackup} from './backup.mjs';
import {moduleCatalog} from './saas-model.mjs';
import {escapeHtml as E} from './quick-bill-model.mjs';
export function attachSaasAccount(context){
  const date=value=>value?new Date(value).toLocaleString('en-IN'):'Not yet';
  const button=(label,action,kind='')=>`<button type="button" class="${kind}" data-sac="${action}">${E(label)}</button>`;
  const local=()=>JSON.parse(localStorage.getItem(context.registerKey));
  function download(){const content=createBackup(local()),url=URL.createObjectURL(new Blob([content],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='quickbill-local-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
  function modal(title,body,footer){const dialog=document.querySelector('#modal');dialog.innerHTML=`<div class="settings-modal modal"><div class="modalhead"><h2 id="dialog-title">${E(title)}</h2>${button('✕','close')}</div><div class="modalbody">${body}<p class="inline-error" role="alert" id="sac-error" hidden></p></div><div class="modalfoot">${footer}</div></div>`;if(!dialog.open)dialog.showModal();return dialog;}
  function message(value){const notice=document.querySelector('#notice');notice.textContent=value;notice.hidden=false;setTimeout(()=>notice.hidden=true,5000);}
  context.getModules=()=>context.modules;
  context.navigationModules=()=>context.access().writable?context.modules:context.modules.filter(id=>!['Register','Purchases'].includes(id));
  context.renderAccount=()=>{
    const access=context.access(),claims=access.claims;
    return `<section class="panel setting-section" data-saas-account><div class="panelhead"><div><h2>Account & subscription</h2><p class="sub">Your Quickbill plan, verification and cloud copy.</p></div><span class="tag ${access.writable?'green':'gray'}">${access.writable?'Active':'Read-only'}</span></div><div class="panelbody"><dl class="qb-account-facts"><div><dt>Account</dt><dd>${E(context.account.email)}</dd></div><div><dt>Plan</dt><dd>${E(claims?.planName||'Unavailable')}</dd></div><div><dt>Subscription expires</dt><dd>${date(claims?.endAt)}</dd></div><div><dt>Verify online by</dt><dd>${date(claims?.offlineUntil)}</dd></div><div><dt>Cloud copy</dt><dd>${access.problem?E(access.problem):access.dirty?'Changes waiting to sync':access.lastSync?'Saved '+date(access.lastSync):'Not yet synced'}</dd></div></dl>${!access.writable?`<div class="callout"><strong>Read-only access.</strong> ${E(access.reason)} Existing records and local backups are preserved.</div>`:''}<div class="qb-account-modules">${(claims?.modules||[]).map(id=>`<span>${E(moduleCatalog.find(([key])=>key===id)?.[1]||id)}</span>`).join('')}</div><div class="linkrow">${button('Verify & sync now','sync')}${button('Download local backup','backup')}${button('Load cloud copy','cloud')}${button('Change password','password')}</div><div class="callout">Your administrator records payments and renewals. No payment is taken from this app. Holds and module changes apply on the next connection or when the verified offline allowance ends.</div><p class="statusline" style="margin-top:12px">Account server: ${E(context.client.server||location.origin)}</p></div></section>`;
  };
  const style=document.createElement('style');style.textContent='.qb-account-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin:0 0 18px}.qb-account-facts dt{font-size:11px;color:#8795a8}.qb-account-facts dd{font-size:13px;margin:5px 0 0;overflow-wrap:anywhere}.qb-account-modules{display:flex;gap:6px;flex-wrap:wrap;margin-top:16px}.qb-account-modules span{padding:5px 8px;border-radius:5px;font-size:11px;background:#eff3f8;color:#63758e}.qb-subscription-banner{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 20px;background:#fff3e1;border-bottom:1px solid #edd7b8;color:#825d2e;font:12px/1.5 Inter,sans-serif}.qb-subscription-banner span{flex:1;min-width:150px}.qb-subscription-banner button{background:white;border:1px solid #e1c99f;border-radius:6px;padding:6px 10px;font:inherit;cursor:pointer}@media(max-width:440px){.qb-account-facts{grid-template-columns:1fr}}';document.head.append(style);
  let busy=false;
  document.addEventListener('click',async event=>{
    const control=event.target.closest('[data-sac]');if(!control||busy)return;event.preventDefault();
    const action=control.dataset.sac,dialog=document.querySelector('#modal');
    try{
      if(action==='close'){dialog.close();return;}
      if(action==='backup'){download();return;}
      if(action==='sync'){busy=true;control.disabled=true;const access=await context.syncNow();message(access.problem||access.reason||'Account verified and cloud copy saved.');return;}
      if(action==='cloud'){modal('Load the cloud copy','<p class="sub">This replaces the register on this device. Download a local backup first to keep any changes that have not synced. Local cashier PINs are retained.</p><div class="linkrow">'+button('Download local backup','backup')+'</div><label class="checkline" style="margin-top:16px"><input id="sac-replace" type="checkbox"> I have saved a backup and want the cloud copy</label>',button('Cancel','close')+button('Replace this device’s register','replace','primary'));return;}
      if(action==='replace'){if(!document.querySelector('#sac-replace').checked)throw Error('Save a local backup and confirm replacement first.');busy=true;await context.cloudCopy();return;}
      if(action==='password'){const content=`<form id="sac-password-form"><div class="formgrid">${[['Current password','currentPassword','current-password'],['New password','password','new-password'],['Repeat new password','repeat','new-password']].map(([label,name,autocomplete])=>`<label class="formfield full">${label}<input type="password" name="${name}" required ${name!=='currentPassword'?'minlength="12"':''} maxlength="128" autocomplete="${autocomplete}"></label>`).join('')}</div><button class="primary" type="submit">Change password</button></form><p class="sub" style="margin-top:12px">Your other account sessions will be signed out.</p>`;modal('Change account password',content,button('Cancel','close'));return;}
    }catch(error){const target=dialog.open&&document.querySelector('#sac-error');if(target){target.textContent=error.message;target.hidden=false;}else message(error.message);}finally{busy=false;control.disabled=false;}
  });
  document.addEventListener('submit',async event=>{
    if(event.target.id!=='sac-password-form')return;event.preventDefault();if(busy)return;const fields=Object.fromEntries(new FormData(event.target));busy=true;event.submitter.disabled=true;
    try{if(fields.password!==fields.repeat)throw Error('The new passwords do not match.');await context.client.changePassword(fields);document.querySelector('#modal').close();await context.refresh();message('Password updated.');}
    catch(error){const target=document.querySelector('#sac-error');target.hidden=false;target.textContent=error.message;}finally{busy=false;event.submitter.disabled=false;}
  });
  context.paintBanner=()=>{
    const host=document.querySelector('#app .workspace');if(!host)return;
    host.querySelector('.qb-subscription-banner')?.remove();const access=context.access();
    if(access.writable&&!access.problem)return;
    const banner=document.createElement('div');banner.className='qb-subscription-banner';banner.setAttribute('role','status');banner.innerHTML='<span>'+E(access.problem||access.reason||'Read-only account access')+'</span>'+button('Verify account','sync')+button('Save backup','backup');host.prepend(banner);
  };
}
