import {modernIcon} from './ui-icons.mjs';
import {receiptLogoMarkup,readReceiptLogo} from './receipt.mjs';
import {paperFeeds,printerWidths,savedPrinter,savePrinter} from './bluetooth-printer.mjs';
import {settingsSnapshot,settingsSections,settingsLanguages,saveRegisterLanguage,saveTaxSettings,saveSettingsCategory,saveReceiptSettings,saveExpirySettings,portalAddress,settingsReceiptPreview} from './settings-model.mjs';
export function createSettingsWorkspace({getState,commit,getLanguage,setLanguage,status,onBackupAction,getBackupInfo,onCheckBackup,getSyncInfo,onConnect,onSync,onLegacyAction,getInstallInfo,onInstall,onAfterSave,onStock,quickBill,getMobileDock,onMobileDockChange}) {
const $=id=>document.getElementById('ss-'+id),E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dialog=document.querySelector('#modal');
if(!document.querySelector('#settings-style')){const link=document.createElement('link');link.id='settings-style';link.rel='stylesheet';link.href='/settings.css';document.head.append(link)}
const I=n=>modernIcon(n),B=(label,act,cls='',id='',ic='')=>`<button type="button" class="${cls}" data-ss-act="${act}" data-id="${E(id)}">${ic?I(ic)+' ':''}${E(label)}</button>`,IB=(ic,act,id,title)=>`<button type="button" class="iconbtn" data-ss-act="${act}" data-id="${E(id)}" title="${E(title)}" aria-label="${E(title)}">${I(ic)}</button>`,tag=(s,c='')=>`<span class="tag ${c}">${E(s)}</span>`;

let S,active='General',selectedCategory='',modalFocus,busy=false;let categories=[];const defs=quickBill?settingsSections.map(([group,rows])=>[group,rows.filter(([name])=>name!=='Receipt printing').concat(group==='System'?[['Navigation','more']]:[])]):settingsSections;
let draftLogo='';
function read(){S=settingsSnapshot(getState(),getLanguage());categories=S.categories;S.lastBackup=getBackupInfo().last?new Date(getBackupInfo().last).toLocaleString('en-IN'):'';}
const opts=(a,v)=>a.map(x=>`<option ${x===v?'selected':''}>${E(x)}</option>`).join('');const field=(label,content,full=false)=>`<label class="formfield ${full?'full':''}"><span>${label}</span>${content}</label>`;const inp=(id,v='',type='text',attrs='')=>`<input id="ss-${id}" type="${type}" value="${E(v)}" ${attrs}>`;const sel=(id,a,v)=>`<select id="ss-${id}">${opts(a,v)}</select>`;const sw=(id,v)=>`<label class="switch"><input type="checkbox" id="ss-${id}" ${v?'checked':''} aria-label="${id==='taxOn'?'Charge tax on bills':'Enable cashier login'}"><i></i></label>`;const check=(id,v,label)=>`<label class="checkline"><input id="ss-${id}" type="checkbox" ${v?'checked':''}>${label}</label>`;const text=(s)=>`<p class="sub">${s}</p>`;const saveBtn=(action,label)=>B(label,action,'primary');
function panel(title,ic,sub,body,foot=''){return `<section class="panel setting-section"><div class="panelhead"><div class="setting-title"><span class="tile">${I(ic)}</span><div><h2>${title}</h2><p class="sub">${sub}</p></div></div></div><div class="panelbody">${body}<div id="ss-err-${ic}" class="inline-error" role="alert"></div></div>${foot?`<div class="panelfoot">${foot}</div>`:''}</section>`}const foot=(id,label)=>`<span class="statusline">Changes apply after saving.</span>${saveBtn(id,label)}`;
function general(){return panel('Register language','globe','Choose the language used by this register.',`<div class="formgrid">${field('Register language',`<select id="ss-language">${settingsLanguages.map(([code,label])=>`<option value="${code}" ${S.language===code?'selected':''}>${label}</option>`).join('')}</select>`)}</div><div class="callout">The language preference is saved on this register.</div>`,foot('saveLanguage','Save language'))}
function navigationSettings(){const {modules,dock}=getMobileDock();return panel('Bottom navigation','more','Choose up to three shortcuts alongside Home.',`<div class="qb-navigation-list"><div class="qb-navigation-row"><span>${I('home')} Home</span><small>Always in bottom bar</small></div>${modules.filter(id=>id!=='Overview').map(id=>`<label class="qb-navigation-row"><span>${I(id)} ${E(({Register:'Billing',Receipts:'Transactions',Menu:'Products',ReceiptPrinting:'Receipt printing'}[id]||id))}</span><span class="qb-navigation-choice"><input type="checkbox" data-mobile-dock="${E(id)}" ${dock.includes(id)?'checked':''}> Bottom bar</span></label>`).join('')}</div><p class="qb-navigation-note">Other modules stay in More. Your choice is saved on this register.</p>`)}
function tax(){let cat=categories.includes(selectedCategory)?selectedCategory:categories[0],c=S.categoryTax[cat]||{};selectedCategory=cat;return panel('GST and tax','receipt','Configure your default billing tax and registration details.',`<div class="switchrow"><div><b>Charge tax on bills</b><small id="ss-taxNote">${S.taxOn?'Enabled for new and open bills.':'Disabled for new and open bills.'} Completed bills are not changed.</small></div>${sw('taxOn',S.taxOn)}</div><div class="formgrid">${field('Shop tax rate (%)',inp('rate',S.rate,'number','min="0" max="100" step="0.01"'))}${field('GSTIN',inp('gstin',S.gstin,'text','maxlength="15" placeholder="15-character GSTIN"'))}${field('FSSAI number',inp('fssai',S.fssai,'text','maxlength="14" inputmode="numeric" placeholder="14-digit number"'))}</div><div class="callout">Use the applicable registration and tax rate. A GSTIN alone does not determine invoice type or tax treatment; composition and other cases require separate configuration.</div>`,foot('saveTax','Save GST details'))+panel('Category tax settings','layers','Set a tax rate or HSN override for an entire product category.',`<div class="formgrid">${field('Product category',sel('category',categories,cat))}${field('Tax rate (%)',inp('catRate',c.rate??'','number','min="0" max="100" step="0.01" placeholder="Use shop rate"'))}${field('HSN (optional)',inp('catHsn',c.hsn??'','text','maxlength="8" inputmode="numeric" placeholder="Enter HSN"'))}</div><div class="callout">Leave the tax rate blank to use the shop rate. Changes apply to existing products in the selected category. Blank HSN clears their HSN override.</div>`,foot('saveCategory','Apply to category'))}
function receiptPrintChoice(id,checked,label){return `<label class="receipt-print-choice"><input type="checkbox" id="ss-${id}" ${checked?'checked':''} aria-label="${E(label)}"><span>Print</span></label>`;}
function receiptOptionalField(label,id,value,type,attrs,toggle,enabled,accessible){return `<div class="formfield"><div class="receipt-field-heading"><label for="ss-${id}">${E(label)}</label>${receiptPrintChoice(toggle,enabled,accessible)}</div>${inp(id,value,type,attrs)}</div>`;}
function receiptFields(){return `<div class="receipt-layout"><div class="formgrid">${quickBill?field('Receipt logo','<input id="ss-logo" type="file" accept="image/png,image/jpeg,image/webp">',true)+B('Remove logo','removeLogo','ghost') : ''}${field('Business name',inp('business',S.business,'text','maxlength="100"'),true)}${receiptOptionalField('Shop UPI ID','upiId',S.upiId,'password','maxlength="100" placeholder="shop@bank" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false"','showUpiQr',S.showUpiQr,'Print UPI QR')}${receiptOptionalField('Shop mobile number','mobile',S.mobile,'tel','maxlength="25" autocomplete="tel"','showMobile',S.showMobile,'Print shop mobile number')}${receiptOptionalField('FSSAI number','receiptFssai',S.receiptFssai,'text','maxlength="14" inputmode="numeric"','showFssai',S.showFssai,'Print FSSAI number')}${field('Address',`<textarea id="ss-address" maxlength="300" placeholder="Shop address">${E(S.address)}</textarea>`,true)}${field('Footer message',`<textarea id="ss-footer" maxlength="200">${E(S.footer)}</textarea>`,true)}${field('Paper size',sel('paper',['58 mm','80 mm','A4'],S.paper),true)}<div class="receipt-inline-print-settings full"><div class="receipt-setting-row"><span>Bill number</span>${receiptPrintChoice('showBillNumber',S.showBillNumber,'Print bill number')}</div><div class="receipt-setting-row"><span>HSN / SAC</span>${receiptPrintChoice('showHsn',S.showHsn,'Show HSN')}</div><div class="receipt-setting-row"><span>Payment breakdown</span>${receiptPrintChoice('showPayments',S.showPayments,'Print payment breakdown')}</div></div></div><div class="paper-preview"><div class="row" style="justify-content:space-between;margin-bottom:10px"><b style="font-size:12px">Live preview</b><span class="tag" id="ss-paperTag">${E(S.paper)}</span></div><div class="paper" id="ss-preview"></div><button data-ss-act="testPrint" style="width:100%;margin-top:12px">${I('printer')} Print sample</button></div></div>`;}

function receipt(){return panel('Receipt printing','printer','Set the details and paper format for customer receipts.',receiptFields(),foot('saveReceipt','Save print settings'))+bluetoothPrinter();}
function receiptPrintingInner(){
 return '<header class="header"><div><h1>Receipt printing</h1></div></header>'+
  panel('Receipt layout','printer','Set your logo, business details and paper size.',receiptFields(),foot('saveReceipt','Save print settings'))+bluetoothPrinter();
}
const phone=()=>getInstallInfo().android?.printer;
function bluetoothPrinter(){
 if(!phone())return '';
 const printer=savedPrinter(),paper=getState().receiptSettings?.paper;
 const body=!printer?`<div class="backup-row"><div><b>No printer connected</b><p>Connect a paired 58 mm or 80 mm Bluetooth receipt printer to print without the Android print screen.</p></div>${B('Connect printer','choosePrinter','primary')}</div>`:
  `<div class="backup-row"><div><b translate="no">${E(printer.name)}</b><p>Receipts and kitchen tickets print here.</p></div><div class="row">${B('Change','choosePrinter')}${B('Remove','removePrinter')}</div></div><div class="formgrid">${field('Printer paper width',sel('printerWidth',Object.keys(printerWidths),printer.width))}${field('Blank paper after receipt',sel('printerFeed',Object.keys(paperFeeds),printer.feed))}</div>${check('printerCut',printer.cut,'Cut paper after each receipt (only for printers with a cutter)')}${paper==='A4'?'<div class="callout">Paper size above is A4, so receipts open the Android print screen. Choose 58 mm or 80 mm and save to use this printer.</div>':''}<div class="linkrow">${B('Print test receipt','testPrinter','primary','','printer')}</div>`;
 return `<div id="ss-printerPanel">${panel('Bluetooth printer','bluetooth','Print receipts directly from this phone.',body)}</div>`;
}
function refreshPrinter(){const current=$('printerPanel');if(current)current.outerHTML=bluetoothPrinter();}
async function choosePrinter(){
 const device=phone(),before=device.state();
 if(!before.supported)throw Error('This device has no Bluetooth.');
 if(!before.allowed&&!await device.allow()){
  modal('Allow Bluetooth','<p class="sub">Eromart needs the Nearby devices permission to reach your printer. Open app settings, choose Permissions and allow Nearby devices.</p>',B('Cancel','close')+B('Open app settings','printerPermissions','primary'));return;
 }
 const {on,devices}=device.state();
 modal('Connect printer',!on?'<p class="sub">Bluetooth is off. Turn it on, then choose Refresh.</p>':
  '<p class="sub">Choose your printer. If it is not listed, switch it on, pair it in Bluetooth settings (the PIN is usually 0000 or 1234), then choose Refresh.</p>'+
  (devices.length?'<div class="printer-list">'+devices.map(row=>`<button type="button" data-ss-act="usePrinter" data-id="${E(row.address)}">${I(row.printer?'printer':'bluetooth')}<span><b translate="no">${E(row.name)}</b><small translate="no">${E(row.address)}</small></span></button>`).join('')+'</div>':'<div class="callout">No paired devices yet.</div>'),
  B('Refresh','choosePrinter')+B('Open Bluetooth settings','openBluetooth',devices.length?'':'primary'));
}
function renderReceiptPrinting(){
 read();draftLogo=getState().receiptSettings?.logo??'';
 queueMicrotask(preview);
 return `<div class="settings-workspace receipt-printing-workspace">${receiptPrintingInner()}</div>`;
}
function login(){const staff=getState().staff||[];return panel('Cashier login','lock','Manage register access and manager approval preferences.',`<div class="switchrow"><div><b>Require cashier login</b><small>${S.login?'Cashier login is enabled.':'Login is off. Configure a manager before enabling.'}</small></div>${sw('login',S.login)}</div><div class="backup-row"><div><b>Manager account</b><p>${S.manager?E(S.manager)+' · Manager':'No manager configured'}</p></div><button data-ss-act="manager" class="${S.manager?'':'primary'}">${S.manager?'Edit manager':'Set up login'}</button></div><div class="callout">Manager PINs protect discounts, refunds and settings. Setting up the first manager enables login and provides a recovery code.</div>${staff.length?`<div class="tablewrap staff-table"><table><thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>${staff.map(member=>`<tr><td>${E(member.name)}</td><td>${E(member.role)}</td><td>${member.active?'Active':'Off'}</td><td>${B('Edit','staff-edit','',member.id)}</td></tr>`).join('')}</tbody></table></div><div class="linkrow">${B('Add staff member','staff-new')}${B('New recovery code','staff-code')}</div>`:''}`,foot('saveLogin','Save access settings'))}
function backup(){const info=getBackupInfo(),folder=info.folder;return panel('Backup and restore','download','Export your register data or restore a previously exported copy.',`<div class="backup-row"><div><b>Manual backup</b><p>${S.lastBackup?'Last backup: '+E(S.lastBackup):'No backup created yet.'}</p></div><button class="primary" data-ss-act="download">${I('download')} Download backup</button></div><div class="backup-row"><div><b>Automatic backup folder</b><p>${info.problem?E(info.problem):folder?'Selected: '+E(folder.name)+' · daily backups and settings saves':'Not configured'}</p></div><div class="row"><button data-ss-act="folder">Choose automatic backup folder</button>${folder?B('Turn off','stopFolder'):''}${folder&&info.problem?B('Resume automatic backup','resumeFolder'):''}</div></div><div class="backup-row"><div style="flex:1;min-width:0"><b>Restore from a backup file</b><p style="margin-bottom:10px">Check an Eromart register backup before replacing current data.</p><input class="input-file" id="ss-backupFile" type="file" accept=".json,application/json"></div><button data-ss-act="checkBackup">Check backup</button></div><div class="callout"><strong>Keep backups private.</strong> Backups include bills, customers, stock, products and photos. Restore checks compatibility and downloads a safety copy first. Staff PINs and this register’s access keys are preserved.</div>`)}
function sync(){if(quickBill?.managed)return quickBill.renderAccount();const info=getSyncInfo();return panel('Owner sync','cloud','Configure the connection to your owner workspace.',`<div class="switchrow"><div><b>Connection status</b><small>${E(info.label)}</small></div>${tag(info.connected&&!info.error?'Connected':'Not connected',info.connected&&!info.error?'green':'gray')}</div><div class="formgrid">${field('Server address (optional)',inp('server',S.server,'url','placeholder="https://your-server.example"'))}${field('Register access key',inp('key','','password','required autocomplete="off" placeholder="Enter access key"'))}</div><div class="linkrow"><button data-ss-act="portal" data-id="owner">Open owner dashboard ${I('arrow')}</button><button data-ss-act="portal" data-id="accounting">Accounting and payroll ${I('arrow')}</button><button data-ss-act="portal" data-id="staff">Staff sign-in ${I('arrow')}</button>${info.connected?B('Sync now','syncNow'):''}</div><div class="callout">Connect using your register access key. The authenticated connection synchronizes register records with the configured owner server.</div>`,`<span class="statusline">Connect to verify the key and synchronize this register.</span>${saveBtn('connect','Connect register')}`)}
function desktop(){const info=getInstallInfo();return panel(info.android?'Android app':quickBill?'App & device':'Desktop app','monitor','Use Eromart in a dedicated application window.',`<div class="backup-row"><div class="setting-title"><span class="tile" style="width:42px;height:42px">${I('monitor')}</span><div><b>${quickBill?'Eromart Quickbill':'Eromart POS'}</b><p>${info.android?'Android version '+E(info.android.version):quickBill?'Use your register as an app on this device.':'Access your register from the desktop.'}</p></div></div>${info.android?tag('Installed','green'):`<button class="primary" data-ss-act="install" ${info.installed?'disabled':''}>${info.installed?'Installed':'Install Eromart'}</button>`}</div><div class="callout">${info.android?'Bills are stored on this device. Keep a backup outside the app before uninstalling or clearing storage.':'Install from a supported browser when the prompt is available. You can also use the browser’s app installation menu.'}</div>`)}
function inner(){return `<header class="header"><div class="row"><div><h1>${quickBill?'Settings':'Register settings'}</h1></div></div><div class="actions">${quickBill?'':`<span class="status"><i class="dot"></i>Counter 01 · ${getSyncInfo().connected?'Connected register':'Local register'}</span>`}${quickBill?B(quickBill.demo?'Exit demo':'Sign out','signOut') : ''}</div></header><div class="settings-grid"><nav class="card settings-nav" id="ss-settingsNav" aria-label="Settings sections">${defs.map(([group,rows])=>`<div class="nav-heading">${group}</div>`+rows.map(([name,ic])=>`<button class="${active===name?'active':''}" data-ss-act="section" data-id="${E(name)}" ${active===name?'aria-current="page"':''}>${I(ic)}<span>${E(quickBill?.managed&&name==='Owner sync'?'Account & subscription':quickBill&&name==='Desktop app'?'App & device':name)}</span><span class="chev">${I('chevron')}</span></button>`).join('')).join('')}</nav><div class="section-detail" id="ss-content">${({'General':general,'GST & tax':tax,'Receipt printing':receipt,'Cashier login':login,'Backup & restore':backup,'Owner sync':sync,'Desktop app':desktop,'Navigation':navigationSettings}[active])()}</div></div><div class="footnote">Eromart POS · Settings saved on this register</div>`}
function markup(){read();queueMicrotask(preview);return `<div class="settings-workspace">${inner()}</div>`}
function render(){
 const root=document.querySelector('.settings-workspace');if(!root)return;
 read();
 const printing=root.classList.contains('receipt-printing-workspace');
 if(printing)draftLogo=getState().receiptSettings?.logo??'';
 root.innerHTML=printing?receiptPrintingInner():inner();preview();
}
function preview(){if(!$('preview'))return;const fields={business:$('business').value,upiId:$('upiId').value,showUpiQr:$('showUpiQr').checked,address:$('address').value,footer:$('footer').value,paper:$('paper').value,showHsn:$('showHsn').checked,mobile:$('mobile').value,receiptFssai:$('receiptFssai').value,showMobile:$('showMobile').checked,showFssai:$('showFssai').checked,showPayments:$('showPayments').checked,showBillNumber:$('showBillNumber').checked},result=settingsReceiptPreview(fields);$('preview').innerHTML=(quickBill?receiptLogoMarkup(draftLogo):'')+result.html;$('paperTag').textContent=result.paper;$('preview').style.maxWidth=quickBill?`min(100%,${result.width})`:fields.paper==='58 mm'?'210px':'100%';$('preview').style.margin='0 auto'}
const toast=message=>status(message);
function error(message,section){const target=section?$('err-'+section):$('content')?.querySelector('.inline-error');if(target)target.textContent=message;else toast(message)}
async function saved(message){await onAfterSave();render();toast(message)}
function modal(title,body,footer){modalFocus=document.activeElement;dialog.innerHTML=`<div class="settings-modal modal"><div class="modalhead"><h2 id="dialog-title">${E(title)}</h2><button class="iconbtn" data-ss-act="close" aria-label="Close settings dialog">${I('close')}</button></div><div class="modalbody" id="ss-modalBody">${body}<p class="inline-error" id="ss-modal-error" role="alert" hidden></p></div><div class="modalfoot" id="ss-modalFoot">${footer||B('Close','close')}</div></div>`;if(!dialog.open)dialog.showModal();dialog.querySelector('button').focus()}
function close(){if(busy)return;dialog.close();modalFocus?.isConnected&&modalFocus.focus()}
function decorateDialog(){
 if(dialog.querySelector('.settings-modal'))return;
 const nodes=[...dialog.childNodes],head=dialog.querySelector('.dialog-head');if(!head)return;
 const outer=document.createElement('div');outer.className='settings-modal modal';head.classList.add('modalhead');head.style.marginBottom='0';const exit=head.querySelector('button');if(exit){exit.className='iconbtn';exit.textContent='✕';}
 const body=document.createElement('div');body.className='modalbody settings-legacy-body';nodes.filter(n=>n!==head).forEach(n=>body.append(n));
 const form=body.querySelector('form');let actions=body.querySelector('.dialog-actions');
 if(form&&!actions){const buttons=[...form.children].filter(node=>node.tagName==='BUTTON');if(buttons.length){actions=document.createElement('div');actions.className='dialog-actions';buttons.forEach(button=>actions.append(button));form.append(actions);}}
 if(actions){actions.classList.add('modalfoot');if(form){const fields=document.createElement('div');fields.className='settings-legacy-fields';[...body.childNodes].filter(n=>n!==form).forEach(n=>fields.append(n));[...form.childNodes].filter(n=>n!==actions).forEach(n=>fields.append(n));form.classList.add('settings-legacy-form');form.replaceChildren(fields,actions);body.replaceChildren(form);}else {actions.remove();outer.append(head,body,actions);dialog.replaceChildren(outer);return;}}
 outer.append(head,body);dialog.replaceChildren(outer);dialog.querySelector('input:not([type="hidden"]),select,button')?.focus();
}
async function act(action,id){
 if(busy)return;
 const messageSection=action==='saveCategory'?'layers':action==='saveTax'?'receipt':action==='saveReceipt'?'printer':/Printer$/.test(action)?'bluetooth':undefined;
 try{
  switch(action){
   case 'section':active=id;render();if(quickBill)window.scrollTo({top:0,behavior:'instant'});else document.querySelector('.settings-workspace h1')?.scrollIntoView({block:'start'});break;
   case 'close':close();break;
   case 'saveLanguage':commit(next=>saveRegisterLanguage(next,$('language').value));setLanguage($('language').value);await saved('Language preference saved');break;
   case 'saveTax':commit(next=>saveTaxSettings(next,{taxOn:$('taxOn').checked,rate:$('rate').value,gstin:$('gstin').value,fssai:$('fssai').value}));await saved('GST details saved');break;
   case 'saveCategory':{const category=$('category').value,count=commit(next=>saveSettingsCategory(next,{category,rate:$('catRate').value,hsn:$('catHsn').value}));await saved('Tax settings saved for '+category+' · '+count+' products');break;}
   case 'saveReceipt':
    commit(next=>{
     saveReceiptSettings(next,{business:$('business').value,upiId:$('upiId').value,showUpiQr:$('showUpiQr').checked,address:$('address').value,footer:$('footer').value,paper:$('paper').value,showHsn:$('showHsn').checked,mobile:$('mobile').value,receiptFssai:$('receiptFssai').value,showMobile:$('showMobile').checked,showFssai:$('showFssai').checked,showPayments:$('showPayments').checked,showBillNumber:$('showBillNumber').checked});
     if(quickBill)next.receiptSettings.logo=draftLogo;
    });
    await saved('Print settings saved');break;
   case 'removeLogo':draftLogo='';$('logo').value='';$('err-printer').textContent='';preview();break;
   case 'signOut':await quickBill.signOut();break;
   case 'testPrint':{preview();const result=settingsReceiptPreview({business:$('business').value,upiId:$('upiId').value,showUpiQr:$('showUpiQr').checked,address:$('address').value,footer:$('footer').value,paper:$('paper').value,showHsn:$('showHsn').checked,mobile:$('mobile').value,receiptFssai:$('receiptFssai').value,showMobile:$('showMobile').checked,showFssai:$('showFssai').checked,showPayments:$('showPayments').checked,showBillNumber:$('showBillNumber').checked});document.querySelector('#printout').dataset.paper=id||result.paper;document.querySelector('#printout').innerHTML=`<div class="settings-print paper" style="max-width:${result.width}">${quickBill?receiptLogoMarkup(draftLogo):''}${result.html}</div>`;const logo=document.querySelector('#printout img.receipt-logo');if(logo)await logo.decode().catch(()=>{});window.print();break;}
   case 'choosePrinter':await choosePrinter();break;
   case 'openBluetooth':phone().openBluetooth();break;
   case 'printerPermissions':close();phone().openPermissions();break;
   case 'usePrinter':{
    const row=phone().state().devices.find(item=>item.address===id);if(!row)throw Error('This printer is no longer paired.');
    const paper=/58/.test(row.name)?'58 mm':/80/.test(row.name)?'80 mm':$('paper')?.value; // Such as POS-5809DD
    savePrinter({address:row.address,name:row.name,width:Object.hasOwn(printerWidths,paper)?paper:'58 mm',cut:false});
    close();refreshPrinter();toast('Printer saved. Print a test receipt to check it.');break;
   }
   case 'removePrinter':savePrinter(null);refreshPrinter();toast('Printer removed.');break;
   case 'testPrinter':await act('testPrint',savedPrinter().width);break;
   case 'manager':{const manager=getState().staff.find(row=>row.role==='Manager'&&row.active);await onLegacyAction(manager?'staff-edit:'+manager.id:'staff-new');break;}
   case 'staff-edit':await onLegacyAction('staff-edit:'+id);break;
   case 'staff-new':await onLegacyAction('staff-new');break;
   case 'staff-code':await onLegacyAction('staff-code');break;
   case 'saveLogin':if($('login').checked&&!getState().staff.length)throw Error('Set up a manager first.');if(!$('login').checked&&getState().staff.length){$('login').checked=true;await onLegacyAction('staff-off');}else toast('Access settings are already saved.');break;
   case 'download':await onBackupAction('backup-download');render();break;
   case 'folder':if(!window.showDirectoryPicker&&!getInstallInfo().android){modal('Automatic backup folder','<p class="sub">This browser does not support choosing a writable backup folder. Use Download backup instead.</p>');break;}await onBackupAction('backup-folder');render();break;
   case 'resumeFolder':await onBackupAction('backup-resume');render();break;
   case 'stopFolder':await onBackupAction('backup-off');render();break;
   case 'checkBackup':{const file=$('backupFile').files[0];if(!file)throw Error('Choose a backup file first.');if(file.size>64*1024*1024)throw Error('Choose a register backup smaller than 64 MB.');await onCheckBackup(file);break;}
   case 'connect':if(!$('server').reportValidity()||!$('key').reportValidity())return;busy=true;try{await onConnect({server:$('server').value,key:$('key').value});}finally{busy=false;}render();break;
   case 'syncNow':busy=true;try{await onSync();}finally{busy=false;}render();break;
   case 'portal':window.open(portalAddress(S.server,id),'_blank','noopener,noreferrer');break;
   case 'install':if(!getInstallInfo().available){modal('Install Eromart','<p class="sub">Open the browser menu and choose Install app or Install Eromart when available. Installation requires a supported browser and the hosted Eromart app.</p>');break;}await onInstall();render();break;
   case 'inventory':modal('Kitchen inventory settings',field('Expiry alert window (days)',inp('expiry',S.expiry,'number','min="0" max="365" step="1"'))+'<p class="sub" style="margin-top:12px">Expiry alerts use this window in Stock management.</p><div class="linkrow">'+B('Open stock module','stock','ghost')+B('Advanced inventory settings','advancedInventory','ghost')+'</div>',B('Cancel','close')+saveBtn('saveInventory','Save settings'));break;
   case 'saveInventory':commit(next=>saveExpirySettings(next,$('expiry').value));close();await saved('Inventory settings saved');break;
   case 'stock':close();onStock();break;
   case 'advancedInventory':await onLegacyAction('kitchen-settings');break;
  }
 }catch(problem){if(dialog.open&&dialog.querySelector('.settings-modal')&&$('modal-error')){$('modal-error').hidden=false;$('modal-error').textContent=problem.message;}else error(problem.message,messageSection);}
}
document.addEventListener('click',event=>{const button=event.target.closest('[data-ss-act]');if(!button||button.disabled)return;event.preventDefault();act(button.dataset.ssAct,button.dataset.id)});
document.addEventListener('input',event=>{if($('preview')&&['ss-showUpiQr','ss-upiId','ss-business','ss-address','ss-footer','ss-paper','ss-showHsn','ss-mobile','ss-receiptFssai','ss-showMobile','ss-showFssai','ss-showPayments','ss-showBillNumber'].includes(event.target.id))preview();if(event.target.id==='ss-taxOn')$('taxNote').textContent=(event.target.checked?'Enabled':'Disabled')+' for new and open bills. Completed bills are not changed.'});
document.addEventListener('change',async event=>{
 if(['ss-printerWidth','ss-printerFeed','ss-printerCut'].includes(event.target.id)){
  savePrinter({...savedPrinter(),width:$('printerWidth').value,feed:$('printerFeed').value,cut:$('printerCut').checked});toast('Printer settings saved.');return;
 }
 if(event.target.matches('[data-mobile-dock]')){
  try{onMobileDockChange(event.target.dataset.mobileDock,event.target.checked);render();}
  catch(problem){event.target.checked=!event.target.checked;toast(problem.message);}
  return;
 }
 if(event.target.id==='ss-logo'){
  const input=event.target,file=input.files[0];if(!file)return;
  const panel=input.closest('.setting-section');
  const save=panel.querySelector('[data-ss-act=saveReceipt]');
  const message=$('err-printer');
  busy=true;
  save.disabled=true;
  message.textContent='';
  try{const logo=await readReceiptLogo(file);if(input.isConnected){draftLogo=logo;preview();}}
  catch(error){if(input.isConnected){input.value='';message.textContent=error.message;}}
  finally{busy=false;save.disabled=false;}
  return;
 }
 if(event.target.id==='ss-category'){selectedCategory=event.target.value;const c=S.categoryTax[selectedCategory]||{};$('catRate').value=c.rate??'';$('catHsn').value=c.hsn??'';}if($('preview')&&event.target.closest('.settings-workspace,.settings-modal'))preview()});
return {render:markup,refresh:render,decorateDialog,renderReceiptPrinting};
}
