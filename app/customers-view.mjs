import {modernIcon} from './ui-icons.mjs';
import theme,{responsiveFixes} from './customers-theme.mjs';
import {customerDirectory,customerDay,saveCustomerProfile,collectCustomerPayment} from './customers-model.mjs';
import {receiptInfo} from './receipts-model.mjs';

export function mountCustomers(host,{getState,commit,getStatus=()=> 'Counter 01 · Local register',onPrint,preferences={}}) {
  const root=host.attachShadow({mode:'open'});
  const icon=n=>modernIcon(n);const $=id=>root.getElementById(id); const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));


  root.innerHTML='<style>'+theme+responsiveFixes+'</style>'+`<div class="content"><header class="rhead"><div class="rtitle"><div><h1>Customers</h1></div></div><div class="rstatus"><span class="regstatus"><i class="dot"></i>${esc(getStatus())}</span><button class="btn primary" data-act="add" data-icon="plus">Add customer</button></div></header><div id="summary" class="rsummary"></div><section class="card rtable"><div class="panelhead"><div><h2>Customer directory</h2><p class="sub">Registered customers and current account balances</p></div></div><details class="filter-disclosure"><summary>Filters</summary><nav class="tabs" aria-label="Customer views" id="tabs"></nav><div class="rtools"><div class="rsearch"><span data-icon="search"></span><input class="search" id="query" placeholder="Search name, phone or customer ID" aria-label="Search customers"></div><select class="datefield" id="group" aria-label="Customer group"><option value="">All groups</option><option>Regular</option><option>Retail</option><option>Business</option></select><select class="datefield" id="credit" aria-label="Credit facility"><option value="">All credit settings</option><option value="enabled">Credit enabled</option><option value="disabled">Credit disabled</option></select><button class="btn ghost reset" data-act="reset">Reset</button></div></details><div class="tablewrap"><table><thead id="thead"></thead><tbody id="rows"></tbody></table></div><div class="tablefooter"><span id="rowcount"></span><div class="inline"><label for="pagesize">Rows</label><select class="datefield" id="pagesize"><option>8</option><option>15</option><option>30</option></select><button class="btn small" data-act="prev" id="prev" aria-label="Previous page">‹</button><span id="pageinfo"></span><button class="btn small" data-act="next" id="next" aria-label="Next page">›</button></div></div></section><div class="rfoot">Eromart POS · Customer accounts · Changes saved on this register.</div></div><dialog class="modal" id="modal" aria-labelledby="modalTitle" aria-describedby="modalSub"><div class="modalhead"><div><h2 id="modalTitle"></h2><p class="sub" id="modalSub"></p></div><button class="iconbtn" data-act="close" data-icon="x" aria-label="Close"></button></div><div class="modalbody" id="modalbody"></div><div class="modalfoot" id="modalfoot"></div><div class="toast" id="modalToast" role="status"></div></dialog><div class="toast" id="toast" role="status"></div>`;
  const money=n=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const dateFmt=d=>d?new Date(d.slice(0,10)+'T12:00:00').toLocaleDateString((globalThis.document?.documentElement?.lang||"en-IN"),{day:'numeric',month:'short',year:'numeric'}):'—';
  const today=customerDay();
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const due=c=>c.outstanding,spent=c=>sum(c.orders.map(o=>o.total));
  const last=c=>c.orders.map(o=>o.date).sort().at(-1)||'';
  const initials=c=>c.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
  const available=c=>c.limit===null?null:Math.max(0,c.limit-due(c));
  const status=c=>c.limit!==null&&due(c)>c.limit?'Over limit':due(c)>0?'Credit due':c.limit===null?'No limit set':c.limit?'Clear':'No credit';
  const badge=c=>`<span class="badge ${c.limit!==null&&due(c)>c.limit?'red':due(c)>0?'amber':c.limit?'green':''}">${status(c)}</span>`;
  let customers=[],tab=preferences.tab??'all',sort=preferences.sort??'name',direction=preferences.direction??1,
    page=preferences.page??1,shown=[],focusBefore=null,toastTimer;
  const get=id=>{const c=customers.find(c=>c.id===id);if(!c)throw new Error('This customer is unavailable.');return c;};
  const row=(label,value)=>`<div class="modalrow"><span>${label}</span><b>${value}</b></div>`;
  const button=(act,label,id='',cls='btn',ic='')=>`<button type="button" class="${cls}" data-act="${act}" ${id?`data-id="${id}"`:''} ${ic?`data-icon="${ic}"`:''}>${label}</button>`;
  const field=(label,html,full=false)=>`<label class="field ${full?'full':''}">${label}${html}</label>`;
  const ledger=c=>c.ledger;
  function decorate(scope=root){scope.querySelectorAll('[data-icon]').forEach(el=>{if(!el.querySelector('svg'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon));});}
  function modal(title,subtitle,body,footer,narrow=false){
    const dialog=$('modal');
    if(!dialog.open)focusBefore=root.activeElement;
    $('modalTitle').textContent=title;$('modalSub').textContent=subtitle;
    $('modalbody').innerHTML=body;$('modalfoot').innerHTML=footer;
    dialog.classList.toggle('narrow',narrow);decorate(dialog);
    if(!dialog.open)dialog.showModal();
    dialog.querySelector('button').focus();$('modalbody').scrollTop=0;
  }
  function close(){if($('modal').open)$('modal').close();(focusBefore?.isConnected?focusBefore:$('query'))?.focus();}
  function notify(message){
    clearTimeout(toastTimer);for(const id of ['toast','modalToast'])$(id).style.display='none';
    const toast=$($('modal').open?'modalToast':'toast');toast.textContent=message;toast.style.display='block';
    toastTimer=setTimeout(()=>{toast.style.display='none';},3000);
  }
  function render(){customers=customerDirectory(getState());let owing=customers.filter(c=>due(c)>0),collected=sum(customers.flatMap(c=>c.payments).filter(p=>p.date===today).map(p=>p.amount));let k=[['Total customers',customers.length,'Registered accounts','users','', 'all'],['Outstanding credit',money(sum(customers.map(due))),owing.length+' customers with dues','wallet','amber','due'],['Credit-enabled accounts',customers.filter(c=>c.limit!==0).length,'Approved credit facility','receipt','purple','enabled'],['Collections today',money(collected),dateFmt(today)+' · credit payments','chart','green','']];$('summary').innerHTML=k.map(([l,v,n,i,col,f])=>`<div class="card kpi" ${f?`data-filter="${f}" role="button" tabindex="0"`:''}><div class="kpitop">${l}<span class="tileicon ${col}">${icon(i)}</span></div><div class="value">${v}</div><div class="kpinote">${n}</div></div>`).join('');$('tabs').innerHTML=[['all','All customers',null],['due','Credit due',owing.length],['clear','No outstanding',customers.length-owing.length],['over','Over limit',customers.filter(c=>c.limit!==null&&due(c)>c.limit).length]].map(([v,l,n])=>`<button class="tab ${tab===v?'active':''}" data-tab="${v}">${l}${n===null?'':` <span>${n}</span>`}</button>`).join('');renderTable()}
  function customerCell(customer) {
    const {id,name,orders} = customer;
    const balance = due(customer);
    return `<div class="customer">
      <span class="initials">${esc(initials(customer))}</span>
      <div><button type="button" data-act="view" data-id="${id}">${esc(name)}</button><small>${id}</small></div>
    </div>
    <div class="customer-links">
      <button type="button" class="btn" data-act="view" data-view="orders" data-id="${id}" aria-label="Purchase history for ${esc(name)}">
        ${icon('clock')}<span>History<span class="customer-link-value">${orders.length} ${orders.length===1?'bill':'bills'}</span></span>
      </button>
      <button type="button" class="btn" data-act="view" data-view="ledger" data-id="${id}" aria-label="Credit details for ${esc(name)}">
        ${icon('wallet')}<span>Credit details<span class="customer-link-value ${balance?'due':''}">${money(balance)} due</span></span>
      </button>
    </div>`;
  }
const columns=[['name','Customer'],['phone','Phone'],['group','Group'],['limit','Credit limit'],['due','Outstanding'],['last','Last purchase'],['status','Status']];function renderTable(){let q=$('query').value.trim().toLowerCase(),g=$('group').value,cr=$('credit').value;shown=customers.filter(c=>(tab==='all'||tab==='due'&&due(c)>0||tab==='clear'&&!due(c)||tab==='over'&&c.limit!==null&&due(c)>c.limit)&&(!g||c.group===g)&&(!cr||cr==='enabled'&&c.limit!==0||cr==='disabled'&&c.limit===0)&&(!q||[c.name,c.phone,c.id,c.email].join(' ').toLowerCase().includes(q)));const val=c=>sort==='due'?due(c):sort==='last'?last(c):sort==='status'?status(c):c[sort];shown.sort((a,b)=>direction*(typeof val(a)==='number'?val(a)-val(b):String(val(a)).localeCompare(String(val(b)))));let size=+$('pagesize').value,pages=Math.max(1,Math.ceil(shown.length/size));page=Math.min(page,pages);$('thead').innerHTML='<tr>'+columns.map(([key,label])=>`<th aria-sort="${sort===key?(direction===1?'ascending':'descending'):'none'}" ${['limit','due'].includes(key)?'class="right"':''}><button class="sortbtn" data-sort="${key}">${label} ${sort===key?(direction===1?'↑':'↓'):''}</button></th>`).join('')+'<th class="right">Actions</th></tr>';$('rows').innerHTML=shown.slice((page-1)*size,page*size).map(c=>`<tr><td>${customerCell(c)}</td><td>${esc(c.phone||'—')}</td><td><span class="badge ${c.group==='Business'?'purple':c.group==='Regular'?'blue':''}">${esc(c.group)}</span></td><td class="right"><span class="money">${c.limit?money(c.limit):'—'}</span></td><td class="right"><span class="money ${due(c)?'due':''}">${money(due(c))}</span></td><td>${dateFmt(last(c))}</td><td>${badge(c)}</td><td><div class="actiongroup"><button class="iconbtn" data-act="view" data-id="${c.id}" title="View account" aria-label="View ${esc(c.name)}">${icon('eye')}</button><button class="iconbtn" data-act="edit" data-id="${c.id}" title="Edit customer" aria-label="Edit ${esc(c.name)}">${icon('edit')}</button><button class="btn collect" data-act="collect" data-id="${c.id}" ${due(c)?'':'disabled'} title="Collect outstanding payment">${icon('wallet')} Collect</button></div></td></tr>`).join('')||'<tr><td colspan="8" class="empty">No customers match the selected filters.</td></tr>';$('rowcount').textContent=shown.length?`Showing ${(page-1)*size+1}–${Math.min(page*size,shown.length)} of ${shown.length} customers`:'0 customers';$('pageinfo').textContent=page+' / '+pages;$('prev').disabled=page<=1;$('next').disabled=page>=pages}

  function ledgerTable(c){return `<div class="subtable"><table><thead><tr><th>Date / reference</th><th>Transaction</th><th class="right">Debit</th><th class="right">Credit</th><th class="right">Balance</th></tr></thead><tbody>${ledger(c).map(e=>`<tr><td>${dateFmt(e.date)}<small>${esc(e.receiptId||e.id)}${e.receiptId&&e.receiptId!==e.id?` · ${esc(e.id)}`:''}</small></td><td>${esc(e.desc)}</td><td class="right">${e.debit?money(e.debit):'—'}</td><td class="right">${e.credit?money(e.credit):'—'}</td><td class="right">${money(e.balance)}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">No credit transactions.</td></tr>'}</tbody></table></div>`}
  function purchaseHistory(customer) {
    const state = getState();
    const receipts = new Map(state.receipts.map(receipt => [receipt.id, receipt]));
    const orders = [...customer.orders].sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const rows = orders.map(order => {
      const receipt = receipts.get(order.id);
      const details = receipt ? receiptInfo(state,receipt) : null;
      const items = receipt?.lines?.map(line => `<li>${esc(line.qty)} × ${esc(line.printName || line.name)}</li>`).join('');
      const receiptLabel = items
        ? `<details class="history-items"><summary>${esc(order.id)}</summary><ul>${items}</ul></details>`
        : `<b>${esc(order.id)}</b>`;
      return `<tr><td>${receiptLabel}</td><td>${dateFmt(order.date)}</td><td>${esc(order.type)}</td>
        <td>${esc(details?.payment ?? order.method)}${details?`<small>${esc(details.status)}${details.returned?' · '+money(details.returned)+' returned':''}</small>`:''}</td>
        <td class="right">${money(order.total)}</td><td class="right">${money(order.due)}</td></tr>`;
    }).join('');
    return `<div class="subtable" tabindex="0" role="region" aria-label="Customer purchase history">
      <table><thead><tr><th>Receipt</th><th>Date</th><th>Order type</th><th>Payment</th><th class="right">Total</th><th class="right">Due</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6" class="empty">No purchases recorded.</td></tr>'}</tbody></table></div>`;
  }

  function profile(id,view='overview') {
    const c = get(id);
    const tabs = [['overview','Overview'],['orders','Purchase history'],['ledger','Credit details']];
    let body = `<div class="profilebar"><div class="initials">${esc(initials(c))}</div><div><h3>${esc(c.name)}</h3><p>${c.id} · ${esc(c.group)} · ${esc(c.phone||'No phone')}</p></div><div style="margin-left:auto">${badge(c)}</div></div>
      <div class="profilemetrics"><div><span>Credit limit</span><b>${c.limit===null?'No limit':money(c.limit)}</b></div><div><span>Outstanding</span><b class="${due(c)?'due':''}">${money(due(c))}</b></div><div><span>Available credit</span><b>${available(c)===null?'No limit':money(available(c))}</b></div></div>
      <nav class="tabs" aria-label="Account views">${tabs.map(([v,l])=>`<button type="button" class="tab ${view===v?'active':''}" aria-pressed="${view===v}" data-act="profiletab" data-view="${v}" data-id="${id}">${l}</button>`).join('')}</nav>`;
    if(view==='overview') body += `<div class="detailgrid"><div class="detailblock"><h3>Contact details</h3>${row('Phone',esc(c.phone||'—'))}${row('Email',esc(c.email||'—'))}${row('Address',esc(c.address||'—'))}${row('Group',esc(c.group))}<h3 style="margin-top:14px">Customer notes</h3><div class="note">${esc(c.notes||'No notes added.')}</div></div><div class="detailblock"><h3>Purchase summary</h3>${row('Total purchases',money(spent(c)))}${row('Orders',c.orders.length)}${row('Last purchase',dateFmt(last(c)))}${row('Total credit collections',money(sum(c.payments.map(p=>p.amount))))}<h3 style="margin-top:15px">Credit utilisation</h3><div class="creditmeter" style="width:100%;height:7px"><i class="${c.limit!==null&&due(c)>c.limit?'over':''}" style="width:${c.limit?Math.min(100,due(c)/c.limit*100):due(c)?100:0}%"></i></div><p class="sub" style="margin-top:7px">${money(due(c))} outstanding${c.limit===null?' · no limit set':' of '+money(c.limit)+' used'}</p></div></div>`;
    if(view==='orders') body += purchaseHistory(c);
    if(view==='ledger') body += ledgerTable(c)+row('Payments collected',money(sum(c.payments.map(p=>p.amount))))+row('Closing outstanding balance',money(due(c)));
    modal('Customer account',c.id+' · Account details',body,
      button('print','Print statement',id,'btn','print')+button('edit','Edit customer',id,'btn','edit')+(due(c)?button('collect','Collect payment',id,'btn primary','wallet'):''));
  }
function edit(id){let c=id?get(id):{name:'',phone:'',email:'',address:'',group:'Retail',limit:null,notes:''};let input=(n,v,rest='')=>`<input name="${n}" value="${esc(v)}" ${rest}>`;let body=`<form id="customerForm" data-id="${id||''}"><div class="formgrid">${field('Customer name *',input('name',c.name,'required maxlength="80"'))}${field('Phone number *',input('phone',c.phone,'required type="tel" pattern="[0-9+ \\(\\)\\-]{7,20}" maxlength="20"'))}${field('Email',input('email',c.email,'type="email" maxlength="100"'))}${field('GSTIN (optional)',input('gstin',c.gstin??'','maxlength="20" autocapitalize="characters"'))}${field('Customer group',`<select name="group">${['Retail','Regular','Business'].map(g=>`<option ${g===c.group?'selected':''}>${g}</option>`).join('')}</select>`)}${field('Credit limit (₹)',input('limit',c.limit===null?'':c.limit/100,'type="number" min="0" max="10000000" step="0.01" placeholder="Not set"'))}${field('Address',input('address',c.address,'maxlength="200"'))}${field('Notes',`<textarea name="notes" maxlength="500" placeholder="Preferences or account notes">${esc(c.notes)}</textarea>`,true)}</div><p class="sub" style="margin-top:10px">Leave the limit blank for no cap. Enter 0 to disable new credit purchases.</p><div class="error" id="formError" role="alert"></div></form>`;modal(id?'Edit customer':'Add customer',id?c.id:'Create a customer account',body,button(id?'view':'close','Cancel',id)+`<button class="btn primary" type="submit" form="customerForm">${id?'Save changes':'Add customer'}</button>`,true)}
function collect(id){let c=get(id);if(!due(c))return;let body=`<div class="collectamount"><div><b style="font-size:14px">${esc(c.name)}</b><div class="sub">Current outstanding</div></div><b class="due">${money(due(c))}</b></div><form id="collectForm" data-id="${id}"><div class="formgrid">${field('Amount received (₹) *',`<input name="amount" id="amount" type="number" min="0.01" max="${due(c)/100}" step="0.01" value="${(due(c)/100).toFixed(2)}" required>`)}${field('Payment method *','<select name="method"><option>Cash</option><option>UPI</option><option>Card</option><option>Bank transfer</option></select>')}${field('Payment reference (optional)','<input name="ref" maxlength="100" placeholder="Transaction reference">',true)}</div><div class="modalrow"><span>Remaining balance</span><b id="remaining">₹0.00</b></div><p class="sub" style="margin-top:10px">Payments are allocated to the oldest outstanding bills first. This records a collection on this register.</p><div class="error" id="formError" role="alert"></div></form>`;modal('Collect payment',c.id+' · Customer credit',body,button('view','Cancel',id)+`<button class="btn primary" type="submit" form="collectForm">Record payment</button>`,true);$('amount').addEventListener('input',()=>{$('remaining').textContent=money(Math.max(0,due(c)-Math.round(+$('amount').value*100)))})}

function filter(f){tab=f==='enabled'?'all':f;$('query').value='';$('group').value='';$('credit').value=f==='enabled'?'enabled':'';page=1;render()}


  function persistPreferences(){Object.assign(preferences,{tab,sort,direction,page,query:$('query').value,group:$('group').value,credit:$('credit').value,size:$('pagesize').value});}
  function printStatement(id){
    const c=get(id),name=getState().receiptSettings?.name??'Eromart POS';
    onPrint(`<article class="customer-statement"><h1>${esc(name)} · Customer account statement</h1><p>Credit limit: ${c.limit===null?'Not set':money(c.limit)} | Outstanding: ${money(due(c))}</p>${ledgerTable(c)}<p>Statement date · ${dateFmt(today)}</p></article>`);
  }
  function click(event){
    try{
      const filterCard=event.target.closest('[data-filter]');if(filterCard){filter(filterCard.dataset.filter);persistPreferences();return;}
      const tabButton=event.target.closest('[data-tab]');if(tabButton){tab=tabButton.dataset.tab;page=1;render();persistPreferences();return;}
      const sortButton=event.target.closest('[data-sort]');if(sortButton){direction=sort===sortButton.dataset.sort?-direction:1;sort=sortButton.dataset.sort;page=1;renderTable();persistPreferences();return;}
      const target=event.target.closest('[data-act]');
      if(!target){if(event.target===$('modal')){const r=$('modal').getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();}return;}
      if(target.disabled)return;
      const {act,id,view}=target.dataset;
      switch(act){
        case 'add':edit();break;
        case 'edit':edit(id);break;
        case 'view':profile(id,view);break;
        case 'profiletab':profile(id,view);$('modalbody').querySelector('[aria-pressed="true"]')?.focus();break;
        case 'collect':collect(id);break;
        case 'close':close();break;
        case 'prev':page=Math.max(1,page-1);renderTable();break;
        case 'next':page++;renderTable();break;
        case 'reset':filter('all');break;
        case 'print':printStatement(id);break;
      }
      persistPreferences();
    }catch(error){notify(error.message);}
  }
  function submit(event){
    const form=event.target;if(!['customerForm','collectForm'].includes(form.id))return;
    event.preventDefault();if(!form.reportValidity())return;
    const data=Object.fromEntries(new FormData(form)),id=form.dataset.id;
    try{
      if(form.id==='customerForm'){
        const saved=commit(next=>saveCustomerProfile(next,{...data,limit:data.limit===''?null:Math.round(Number(data.limit)*100)},id?get(id).key:undefined));
        render();const c=customers.find(c=>c.key===saved.id);profile(c.id);notify('Customer account saved');
      }else{
        const c=get(id);form.dataset.operation??=crypto.randomUUID();
        commit(next=>collectCustomerPayment(next,c.key,{amount:Math.round(Number(data.amount)*100),method:data.method,reference:data.ref,operationId:form.dataset.operation}));
        render();profile(id,'ledger');notify('Payment recorded · '+money(Math.round(Number(data.amount)*100)));
      }
    }catch(error){$('formError').textContent=error.message;}
  }
  function input(event){
    const target=event.target;
    if(target.id==='query'){page=1;renderTable();persistPreferences();}
  }
  function change(event){if(['group','credit','pagesize'].includes(event.target.id)){page=1;renderTable();persistPreferences();}}
  function keydown(event){if((event.key==='Enter'||event.key===' ')&&event.target.matches('[data-filter]')){event.preventDefault();filter(event.target.dataset.filter);persistPreferences();}}
  root.addEventListener('click',click);root.addEventListener('submit',submit);root.addEventListener('input',input);root.addEventListener('change',change);root.addEventListener('keydown',keydown);
  $('modal').addEventListener('cancel',event=>{event.preventDefault();close();});
  for(const [id,key] of [['query','query'],['group','group'],['credit','credit'],['pagesize','size']])if(preferences[key])$(id).value=preferences[key];
  decorate();render();
  return ()=>{clearTimeout(toastTimer);if($('modal').open)$('modal').close();root.removeEventListener('click',click);root.removeEventListener('submit',submit);root.removeEventListener('input',input);root.removeEventListener('change',change);root.removeEventListener('keydown',keydown);};
}
