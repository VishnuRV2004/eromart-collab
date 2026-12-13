const form=document.querySelector('#owner-access');
const notice=document.querySelector('#owner-status');
const dashboard=document.querySelector('#owner-dashboard');
const actions=document.querySelector('#owner-actions');
const currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const money=value=>currency.format(value/100);
const date=value=>new Date(value).toLocaleString('en-IN');
const total=rows=>rows.reduce((sum,row)=>sum+row.total,0);
let accessKey='';
let loading=false;

function node(tag,text,className) {
  const element=document.createElement(tag);
  if (text!==undefined) element.textContent=text;
  if (className) element.className=className;
  return element;
}

function table(title,columns,rows) {
  const panel=node('section',undefined,'panel report-section');
  const heading=node('div',undefined,'panel-head');
  heading.append(node('h2',title));
  panel.append(heading);
  if (!rows.length) {
    panel.append(node('p','No records yet.','lane-empty'));
    return panel;
  }
  const wrap=node('div',undefined,'table-wrap');
  const grid=node('table');
  const headers=grid.createTHead().insertRow();
  for (const column of columns) {
    const label=node('th',column);
    label.scope='col';
    headers.append(label);
  }
  const body=grid.createTBody();
  for (const row of rows) {
    const line=body.insertRow();
    for (const value of row) line.insertCell().textContent=value;
  }
  wrap.append(grid);
  panel.append(wrap);
  return panel;
}

function render(snapshot) {
  if (!snapshot) {
    dashboard.replaceChildren(node('p','Waiting for the paired register to sync.'));
    return;
  }
  notice.textContent='Last synced '+date(snapshot.syncedAt);
  const cards=node('div',undefined,'metrics');
  for (const [label,value,tone] of [
    ['Bills',snapshot.receipts.length,'sky'],
    ['Net sales',money(total(snapshot.receipts)-total(snapshot.refunds)),'mint'],
    ['Refunds',money(total(snapshot.refunds)),'rose'],
    ['Credit outstanding',money(snapshot.creditDue),'oat']
  ]) {
    const card=node('section',undefined,'panel metric');
    card.dataset.tone=tone;
    card.append(node('span',label,'metric-label'),node('strong',String(value)));
    cards.append(card);
  }
  dashboard.replaceChildren(cards,
    table('Recent bills',['Bill','Time','Payment','Total'],snapshot.receipts.slice(0,50)
      .map(row=>[row.id,date(row.createdAt),row.method,money(row.total)])),
    table('Stock on hand',['Item','Available'],snapshot.stock.map(row=>[row.name,row.stock+' '+row.unit])));
}

async function refresh() {
  if (!accessKey || loading) return;
  loading=true;
  const requestedKey=accessKey;
  try {
    const response=await fetch('/api/owner',{headers:{Authorization:'Bearer '+requestedKey},cache:'no-store',signal:AbortSignal.timeout(12000)});
    const data=await response.json();
    if (accessKey!==requestedKey) return;
    if (!response.ok) {
      if (response.status===401) {
        signOut();
        notice.textContent=data.error;
        return;
      }
      throw new Error(data.error);
    }
    notice.textContent='';
    dashboard.hidden=false;
    form.hidden=true;
    actions.hidden=false;
    render(data.snapshot);
  } catch (error) {
    if (accessKey===requestedKey) notice.textContent=error.message;
  } finally {
    loading=false;
    if (accessKey&&accessKey!==requestedKey) refresh();
  }
}
form.addEventListener('submit',event=>{
  event.preventDefault();
  accessKey=form.elements.key.value.trim();
  form.reset();
  refresh();
});
function signOut() {
  accessKey='';
  dashboard.replaceChildren();
  dashboard.hidden=true;
  notice.textContent='';
  actions.hidden=true;
  form.hidden=false;
}
document.querySelector('#owner-refresh').addEventListener('click',refresh);
document.querySelector('#owner-signout').addEventListener('click',signOut);
window.addEventListener('online',refresh);
setInterval(refresh,12000);
