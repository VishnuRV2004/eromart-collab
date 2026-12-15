const owner=location.pathname==='/back-office';
const workspace=document.querySelector('#workspace');
const status=document.querySelector('#workspace-status');
const logout=document.querySelector('#sign-out');
const titles={kitchen:'Kitchen staff',stock:'Stock staff',manager:'Kitchen manager'};
const escape=value=>String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(value/100);
const today=()=>new Date().toLocaleDateString('sv-SE');
const localDay=value=>value?.length===10?value:value?new Date(value).toLocaleDateString('sv-SE'):'';
const valueOf=value=>Math.round(Number(value)*100);
let token='', state, tab='Staff', edit='', locked=false;
let journalFilter={location:'',from:'',to:''};
document.querySelector('#workspace-brand').textContent=owner?'Back office':'Staff';

function form(name,type,fields,action,extra='') {
  return '<form class="panel setting" data-action="'+type+'" '+extra+'><h2>'+name+'</h2><div class="operation-fields">'+fields+
    '<button class="primary">'+action+'</button></div></form>';
}
function action(text,name,id='') {
  return '<button type="button" data-click="'+name+'" data-id="'+escape(id)+'">'+text+'</button>';
}
function field(label,name,type='text',options='') {
  return '<label>'+label+'<input name="'+name+'" type="'+type+'" '+options+'></label>';
}
function selected(name,label,choices,active='') {
  return '<label>'+label+'<select name="'+name+'">'+choices.map(([value,text])=>
    '<option value="'+escape(value)+'"'+(active===value?' selected':'')+'>'+escape(text)+'</option>').join('')+'</select></label>';
}
function table(title,columns,rows) {
  return '<section class="panel report-section"><div class="panel-head"><h2>'+title+'</h2></div>'+
    (rows.length?'<div class="table-wrap"><table><thead><tr>'+columns.map(label=>'<th scope="col">'+label+'</th>').join('')+
      '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('')+
      '</tbody></table></div>':'<p class="lane-empty">No records yet.</p>')+'</section>';
}
function signIn() {
  logout.hidden=true;
  workspace.innerHTML='<h1>'+(owner?'Accounting and payroll':'Staff workspace')+'</h1>'+
    form('Sign in','login',(owner?'':field('Staff login','login','text','required autocomplete="username"'))+
      field(owner?'Owner access key':'Password','password','password','required autocomplete="current-password"'),'Sign in');
}
async function api(path,data,credentials=token) {
  const response=await fetch(path,{
    method:data===undefined?'GET':'POST',cache:'no-store',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+credentials,...(data===undefined?{}:{'Content-Type':'application/json'})},
    body:data===undefined?undefined:JSON.stringify(data)
  });
  const result=await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error),{httpStatus:response.status});
  return result;
}
function reset() { token=''; state=undefined; edit=''; signIn(); }
logout.addEventListener('click',()=>{
  const current=token;
  reset(); status.textContent='Signed out.';
  if (!owner&&current) api('/api/staff/logout',{},current).catch(()=>{});
});
async function refresh() {
  const active=token;
  const result=await api(owner?'/api/back-office/state':'/api/staff/workspace');
  if (token!==active) return;
  state=result;
  render();
}
const kitchenName=id=>state.kitchens.find(row=>row.id===id)?.name ?? 'Main kitchen';
function staffAccounts() {
  if (!state.kitchens.length) return '<p>Sync the register to load its kitchens before adding staff.</p>';
  const current=state.staff.find(item=>item.id===edit);
  return form(current?'Edit staff account':'Add staff account','staff',
    field('Staff login','login','text','required value="'+escape(current?.login)+'"')+
    field('Name','name','text','required value="'+escape(current?.name)+'"')+
    selected('role','Role',Object.entries(titles),current?.role)+selected('kitchen','Assigned kitchen',state.kitchens.map(row=>[row.id,row.name]),current?.kitchen)+
    field('Hourly pay (₹)','rate','number','required min="0" step=".01" value="'+((current?.rate ?? 0)/100).toFixed(2)+'"')+
    field(current?'New password (optional)':'Initial password','password','password',(current?'':'required ')+'minlength="12" maxlength="160" autocomplete="new-password"')+
    '<label class="check"><input type="checkbox" name="active" '+(current?.active!==false?'checked':'')+'> Account active</label>',
    'Save staff account','data-id="'+escape(current?.id)+'"')+
    table('Kitchen assignments',['Name','Login','Role','Kitchen','Hourly pay','Status','Actions'],state.staff.map(row=>[
      escape(row.name),escape(row.login),titles[row.role],escape(kitchenName(row.kitchen)),money(row.rate),row.active?'Active':'Inactive',action('Edit account','edit',row.id)
    ]));
}
function payRuns() {
  return (state.kitchens.length?form('New payroll run','payroll-new',selected('kitchen','Kitchen',state.kitchens.map(row=>[row.id,row.name]))+
    field('Period from','from','date','required')+field('Period to','to','date','required'),'Create payroll run'):'')+
    table('Submitted time',['Staff','Kitchen','Work date','Minutes','Status'],state.time.map(row=>[
      escape(state.staff.find(staff=>staff.id===row.staffId)?.name),escape(kitchenName(row.kitchen)),row.date,row.minutes,row.run?'In payroll':'Submitted'
    ]))+
    table('Payroll runs',['Kitchen','Period','Status','Gross wages','Actions'],state.payroll.map(row=>[
      escape(kitchenName(row.kitchen)),row.from+' to '+row.to,row.status,money(row.gross ?? 0),
      row.status==='Draft'?action('Process','process',row.id):row.status==='Processed'?action('Finalize','finalize',row.id):
        row.status==='Finalized'?action('Record payout','payout',row.id):escape(row.reference)
    ]))+
    state.payroll.filter(row=>row.lines.length).map(row=>table(escape(kitchenName(row.kitchen)+' · '+row.from),['Employee','Minutes','Rate','Gross'],
      row.lines.map(line=>[escape(line.staff),line.minutes,money(line.rate),money(line.gross)]))).join('');
}
function journalItems() {
  return state.journal.filter(entry=>{
    const date=localDay(entry.date);
    return (!journalFilter.location||entry.kitchen===journalFilter.location)&&(!journalFilter.from||date>=journalFilter.from)&&(!journalFilter.to||date<=journalFilter.to);
  }).flatMap(entry=>entry.lines.map(line=>({...line,id:entry.id,date:localDay(entry.date),kitchen:kitchenName(entry.kitchen),summary:entry.summary})));
}
function journal() {
  const rows=journalItems();
  const accounts=new Map();
  for (const line of rows) {
    const balance=accounts.get(line.account) ?? {debit:0,credit:0};
    balance.debit+=line.debit;
    balance.credit+=line.credit;
    accounts.set(line.account,balance);
  }
  return form('Journal filters','filter',selected('location','Kitchen',[['','All kitchens'],...state.kitchens.map(row=>[row.id,row.name])],journalFilter.location)+
    field('From','from','date','value="'+journalFilter.from+'"')+field('To','to','date','value="'+journalFilter.to+'"'),'Apply filters')+
    '<div class="controls">'+action('Export journal CSV','export')+'</div>'+
    table('Journal totals',['Account','Debits','Credits'],[...accounts].map(([name,amounts])=>[
      escape(name),money(amounts.debit),money(amounts.credit)
    ]))+
    table('Journal entries',['Date','Source','Kitchen','Account','Debit','Credit'],rows.map(row=>[
      row.date,escape(row.id+' · '+row.summary),escape(row.kitchen),escape(row.account),money(row.debit),money(row.credit)
    ]));
}
function staffWorkspace() {
  const {kitchen,name,role,stock,tickets,time,requests}=state;
  const pending=table('My stock and kitchen requests',['Action','Status','Result'],requests.map(row=>[
    row.kind==='count'?'Stock count':'Kitchen ticket',row.status,escape(row.message)
  ]));
  return '<h1>'+escape(kitchen.name)+'</h1><p>'+escape(name)+' · '+titles[role]+'</p><div class="controls">'+action('Refresh','refresh')+'</div>'+
    form('My time entry','time',field('Work date','date','date','required value="'+today()+'"')+
      field('Minutes worked','minutes','number','required min="1" max="1440" step="1"'),'Submit time')+
    table('My work log',['Work date','Minutes','Status'],time.map(row=>[row.date,row.minutes,row.locked?'In payroll':'Submitted']))+
    (role!=='stock'?table('Kitchen tickets',['Ticket','Order / table','Items','Status','Actions'],tickets.map(row=>[
      escape(row.id)+(row.dueAt?'<br><small>Pickup '+escape(new Date(row.dueAt).toLocaleString('en-IN'))+'</small>':''),
      escape(row.table ?? row.mode ?? '—'),row.items.map(item=>escape(item.qty+' × '+item.name)+
        (item.modifier?'<br><small>'+escape(item.modifier)+'</small>':'')).join('<br>')+(row.note?'<p>'+escape(row.note)+'</p>':''),escape(row.status),
      action(row.kind==='Cancellation'?'Acknowledge cancellation':({New:'Mark preparing',Preparing:'Mark ready',Ready:'Mark served'}[row.status] ?? 'Advance'),'ticket',row.id)
    ])):'')+
    (role!=='kitchen'?table('Stock counts',['Item','On hand','Actions'],stock.map(row=>[
      escape(row.name),row.quantity+' '+escape(row.unit),action('Count stock','count',row.id)
    ])):'')+pending;
}
function render() {
  logout.hidden=false;
  workspace.innerHTML=owner?'<h1>Accounting and payroll</h1><div class="controls operation-tabs">'+
    ['Staff','Payroll','Accounting'].map(label=>'<button type="button" data-click="tab" data-id="'+label+'" aria-pressed="'+(label===tab)+'">'+label+'</button>').join('')+
    action('Refresh','refresh')+'</div>'+({Staff:staffAccounts,Payroll:payRuns,Accounting:journal}[tab])():staffWorkspace();
}
async function run(fn,message) {
  if (locked) return;
  locked=true;
  try { await fn(); status.textContent=message ?? ''; }
  catch(error) {
    if (error.httpStatus===401&&state) reset();
    status.textContent=error.message;
  } finally { locked=false; }
}
workspace.addEventListener('submit',event=>{
  event.preventDefault();
  const selection=event.target;
  const data=Object.fromEntries(new FormData(selection));
  const type=selection.dataset.action;
  const id=selection.dataset.id;
  run(async()=>{
    switch(type) {
      case 'login':
        token=owner?data.password.trim():(await api('/api/staff/login',data,'')).token;
        selection.reset();
        break;
      case 'staff':
        await api('/api/back-office/staff',{...data,id:id||undefined,rate:valueOf(data.rate),active:data.active==='on'});
        edit='';
        break;
      case 'payroll-new': await api('/api/back-office/payroll',{...data,action:'create'}); break;
      case 'payout': await api('/api/back-office/payroll',{...data,id,action:'pay'}); break;
      case 'time': await api('/api/staff/time',{...data,kitchen:state.kitchen.id,minutes:Number(data.minutes)}); break;
      case 'count': await api('/api/staff/actions',{...data,kitchen:state.kitchen.id,kind:'count',target:id,quantity:Number(data.quantity)}); break;
      case 'filter':
        if (data.from&&data.to&&data.from>data.to) throw new Error('Choose a valid date range.');
        journalFilter=data;
        render();
        return;
    }
    await refresh();
  },type==='login'?'Signed in.':type==='count'?'Count queued for the register.':'Saved.');
});
workspace.addEventListener('click',event=>{
  const button=event.target.closest('button[data-click]');
  if (!button) return;
  const {click,id}=button.dataset;
  if (locked) return;
  if (click==='tab'){
    tab=id; edit='';
    if (tab==='Accounting') run(refresh);
    else render();
    return;
  }
  if (click==='edit'){edit=id;render();return;}
  if (click==='payout'){
    workspace.querySelector('[data-action="payout"]')?.remove();
    button.closest('section').after(document.createRange().createContextualFragment(form('Record payout','payout',
      field('Payout reference','reference','text','required maxlength="80"'),'Confirm paid','data-id="'+escape(id)+'"')));
    return;
  }
  if (click==='count'){
    workspace.querySelector('[data-action="count"]')?.remove();
    button.closest('section').after(document.createRange().createContextualFragment(form('Physical count','count',
      field('Counted quantity','quantity','number','required min="0" step="1"')+field('Reason','reason','text','required maxlength="120"'),
      'Submit count','data-id="'+escape(id)+'"')));
    return;
  }
  if (click==='export'){downloadJournal();return;}
  run(async()=>{
    if (click==='process'||click==='finalize') await api('/api/back-office/payroll',{id,action:click});
    if (click==='ticket') await api('/api/staff/actions',{kitchen:state.kitchen.id,kind:'ticket',target:id,
      expected:state.tickets.find(ticket=>ticket.id===id)?.status});
    await refresh();
  },click==='ticket'?'Ticket update queued for the register.':'');
});
function downloadJournal() {
  const cells=[['Date','Reference','Kitchen','Description','Account','Debit INR','Credit INR'],...journalItems().map(row=>[
    row.date,row.id,row.kitchen,row.summary,row.account,(row.debit/100).toFixed(2),(row.credit/100).toFixed(2)
  ])];
  const csv=cells.map(row=>row.map(value=>{
    const text=String(value ?? '');
    const safe=/^[\s]*[=+@-]/.test(text)?"'"+text:text;
    return '"'+safe.replaceAll('"','""')+'"';
  }).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download='eromart-journal-'+today()+'.csv';
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
signIn();
