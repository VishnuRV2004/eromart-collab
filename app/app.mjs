import { initialState, createOrder, modes, tables, tenders, amount, addLine, makeTicket, settle } from './pos.mjs';

const app = document.querySelector('#app');
const modal = document.querySelector('#modal');
const notice = document.querySelector('#notice');
const storageKey = 'eromart.pos.v1';
const defaultMenu = await fetch('/menu.json').then(response => response.json());
let state;
try {
  state = JSON.parse(localStorage.getItem(storageKey)) || initialState(defaultMenu);
  if (!Array.isArray(state.menu) || !Array.isArray(state.orders) || !Array.isArray(state.receipts) || !Array.isArray(state.tickets)) {
    throw new Error('Invalid local data.');
  }
} catch {
  app.innerHTML = '<main><h1>Eromart could not open the local register</h1><p>Existing browser data has been preserved. Open the app in a separate browser profile to start a new demo.</p></main>';
  throw new Error('Invalid register data');
}

const pages = ['Overview', 'Register', 'Floor', 'Kitchen', 'Receipts', 'Reports', 'Menu', 'Settings'];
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
  'M10 17a7 7 0 1 1 5-2l5 5'
];
function icon(index) {
  return '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[index] + '"/></svg>';
}
const money = value => new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'}).format(value / 100);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const localDay = (date = new Date()) => [date.getFullYear(), date.getMonth()+1, date.getDate()].map(n => String(n).padStart(2,'0')).join('-');
const dayAgo = days => { const date = new Date(); date.setDate(date.getDate() - days); return date; };
const time = iso => new Date(iso).toLocaleString('en-IN', {dateStyle:'medium',timeStyle:'short'});
const sum = (rows, field = 'total') => rows.reduce((acc, row) => acc + row[field], 0);
let page = 'Overview', selectedId = null, category = 'All', mode = 'Quick bill', search = '', receiptSearch = '';
let from = localDay(), to = localDay(), period = 'Today', toastTimer;
let installEvent;

function status(message) {
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { notice.hidden = true; }, 4500);
}

function save(change) {
  const next = structuredClone(state);
  const result = change(next);
  try { localStorage.setItem(storageKey, JSON.stringify(next)); }
  catch { throw new Error('This device could not save the change. Check available browser storage and retry.'); }
  state = next;
  return result;
}
const activeOrder = (source = state) => source.orders.find(order => order.id === selectedId);
const filterReceipts = () => state.receipts.filter(receipt => {
  const day = localDay(new Date(receipt.createdAt));
  return day >= from && day <= to;
});
const countItems = order => order.lines.reduce((n, line) => n + line.qty, 0);
const modeLabel = order => escape(order.table ? order.mode + ' · ' + order.table : order.mode);
const btn = (label, action, primary = false) => '<button class="' + (primary ? 'primary' : '') + '" data-action="' + action + '">' + label + '</button>';
function header(title, subtitle, right = '') {
  return '<section class="page-heading"><div><h1>' + title + '</h1><p>' + subtitle + '</p></div><div class="controls">' + right + '</div></section>';
}

function dates() {
  return ['Today','7 days'].map(label => '<button data-period="' + label + '" aria-pressed="' + (period === label) + '">' + label + '</button>').join('') +
    '<label>From<input type="date" name="from" value="' + from + '"></label><label>To<input type="date" name="to" value="' + to + '"></label>';
}

function overview() {
  const receipts = filterReceipts();
  const pending = state.orders.filter(order => order.lines.length);
  const stats = [['Gross sales',money(sum(receipts)),receipts.length + ' paid receipts',5],
    ['Open orders',String(pending.length),pending.filter(o=>o.table).length + ' active tables',1],
    ['Kitchen queue',String(state.tickets.filter(t => t.status !== 'Served').length),'Tickets awaiting service',3],
    ['Tax collected',money(sum(receipts,'tax')),'Selected date range',4]];
  const days = Array.from({length: 7}, (_, i) => {
    const date = dayAgo(6-i);
    return {name:date.toLocaleDateString('en-IN',{weekday:'short'}), total:sum(state.receipts.filter(r=>localDay(new Date(r.createdAt))===localDay(date)))};
  });
  const highest = Math.max(1, ...days.map(day=>day.total));
  return header('Today at the counter', 'See sales and open orders for this register.', btn(icon(8)+' New order','new',true)) +
    '<div class="filterbar">'+dates()+'</div><section class="metrics" aria-label="Register totals">'+stats.map(([label,value,hint,i])=>
      '<article class="panel metric"><div class="metric-label">'+label+'<span class="icon-tile">'+icon(i)+'</span></div><strong>'+value+'</strong><small>'+hint+'</small></article>'
    ).join('')+'</section><div class="overview-grid"><section class="panel chart"><div class="panel-head"><div><h2>Sales trend</h2><p>Last 7 days · paid receipts</p></div><strong>'+money(sum(days))+'</strong></div>'+
    '<div class="chart-bars">'+days.map(d=>'<div class="chart-day"><span>'+money(d.total)+'</span><div class="bar-track"><div class="bar" style="height:'+Math.max(2,Math.round(d.total/highest*100))+'%"></div></div><small>'+d.name+'</small></div>').join('')+
    '</div></section><section class="panel"><div class="panel-head"><div><h2>Order channels</h2><p>Sales in selected dates</p></div></div><div class="channel-list">'+modes.map((m,i)=>{
      const rows=receipts.filter(r=>r.mode===m);
      return '<div><span class="icon-tile">'+icon([1,2,6,4][i])+'</span><span><b>'+m+'</b><small>'+rows.length+' paid</small></span><strong>'+money(sum(rows))+'</strong></div>';
    }).join('')+'</div></section></div><section class="panel"><div class="panel-head"><div><h2>Recent activity</h2><p>Latest payments on this register</p></div>'+btn('View receipts '+icon(9),'receipts')+'</div>'+receiptTable(state.receipts.slice(0,5))+'</section>';
}

function register() {
  const order = activeOrder();
  const categories = ['All', ...new Set(state.menu.map(product => product.category))];
  return header('Register','Build an order, send it to the kitchen, and record payment.', btn('Active orders','open-orders')) +
    '<div class="register-grid"><section class="panel catalog"><div class="catalog-top"><div class="segments">'+modes.map(m=>
      '<button data-mode="'+m+'" aria-pressed="'+(mode===m)+'">'+m+'</button>').join('')+'</div><label class="search">'+icon(10)+'<input id="product-search" type="search" placeholder="Find an item by name or code" aria-label="Find an item" value="'+escape(search)+'"></label></div>'+
      '<div class="categories">'+categories.map(c=>'<button data-category="'+escape(c)+'" aria-pressed="'+(category===c)+'">'+escape(c)+'</button>').join('')+'</div><div class="product-grid" id="products">'+products()+'</div></section>'+
    '<section class="panel cart"><div class="panel-head"><div><h2>Current order</h2><p>'+ (order ? modeLabel(order) : mode) +'</p></div>'+(order?.table ? '<span class="badge">Table '+order.table+'</span>' : '')+'</div>'+
    (order?.lines.length ? '<ul class="cart-lines">'+order.lines.map(line=>'<li><div><b>'+escape(line.name)+'</b><small>'+ (line.sent ? line.sent + ' sent to kitchen' : money(line.price)+' each') +'</small></div><div class="stepper"><button data-minus="'+line.id+'" aria-label="Remove one '+escape(line.name)+'" '+(line.qty<=line.sent?'disabled':'')+'>−</button><span>'+line.qty+'</span><button data-plus="'+line.id+'" aria-label="Add one '+escape(line.name)+'">+</button></div><strong>'+money(line.qty*line.price)+'</strong></li>').join('')+'</ul>' :
      '<div class="empty">'+icon(1)+'<b>Your order is empty</b><span>Choose an item to start billing.</span></div>')+
    (order?.lines.length ? '<label class="order-note">Kitchen note<input id="order-note" maxlength="180" value="'+escape(order.note)+'" placeholder="Optional"></label>' : '')+
    cartFooter(order)+'</section></div>';
}

function products() {
  const q = search.trim().toLowerCase();
  const visible = state.menu.filter(item => item.active && (category === 'All' || item.category === category) &&
    (item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)));
  return visible.map(item => '<button class="product" data-product="'+item.id+'"><span class="product-top"><span class="diet '+escape(item.diet)+'" aria-label="'+(item.diet==='veg'?'Vegetarian':'Non-vegetarian')+'"></span><small>'+escape(item.id)+'</small></span><b>'+escape(item.name)+'</b><strong>'+money(item.price)+'</strong></button>').join('') ||
    '<div class="empty"><b>No matching items</b><span>Try another name, code, or category.</span></div>';
}

function cartFooter(order) {
  const totals = amount(order ?? {lines:[]},state.taxBasisPoints);
  return '<footer class="cart-footer"><div><span>Subtotal</span><b>'+money(totals.subtotal)+'</b></div><div><span>Tax</span><b>'+money(totals.tax)+'</b></div>'+
    '<div class="total"><span>Total</span><b>'+money(totals.total)+'</b></div><div class="cart-actions"><button data-action="send" '+(!order?.lines.some(line=>line.qty>line.sent)?'disabled':'')+'>Save KOT</button>'+
    '<button class="primary" data-action="payment" '+(!order?.lines.length?'disabled':'')+'>Take payment</button></div></footer>';
}

function floor() {
  const open = state.orders.filter(order => order.table && order.lines.length);
  return header('Dining floor',open.length+' of '+tables.length+' tables in use.') +
    '<div class="floor-grid">'+tables.map((id, i)=>{
      const order = open.find(item=>item.table===id);
      return '<button class="panel table-card '+(order?'occupied':'')+'" data-table="'+id+'"><span>'+icon(2)+'<small>'+ (i<8?'Main dining':'Patio') +'</small></span><b>Table '+id+'</b><span>'+ (order ? countItems(order)+' items · '+money(amount(order,state.taxBasisPoints).total) : 'Available') +'</span></button>';
    }).join('')+'</div>';
}

function kitchen() {
  const statuses = ['New','Preparing','Ready','Served'];
  return header('Kitchen tickets','Track kitchen orders from preparation to service.')+
    '<div class="kitchen-grid">'+statuses.map((s,i)=>{
      const tickets=state.tickets.filter(ticket=>ticket.status===s);
      return '<section class="panel lane"><div class="panel-head"><h2>'+s+'</h2><span class="badge">'+tickets.length+'</span></div>'+
        (tickets.map(t=>'<article class="ticket"><div><b>'+t.id+'</b><small>'+modeLabel(t)+'</small></div><ul>'+t.lines.map(l=>'<li>'+l.qty+' × '+escape(l.name)+'</li>').join('')+'</ul>'+
        (t.note?'<p>'+escape(t.note)+'</p>':'')+'<div class="controls">'+btn('Print','ticket:'+t.id)+(i<3?btn('Mark '+statuses[i+1].toLowerCase(),'status:'+t.id,true):'')+'</div></article>').join('')||
        '<p class="lane-empty">No tickets</p>')+'</section>';
    }).join('')+'</div>';
}

function receiptTable(rows) {
  if (!rows.length) return '<div class="empty">'+icon(4)+'<b>No receipts in this view</b><span>Completed orders will appear here.</span></div>';
  return '<div class="table-wrap"><table><thead><tr><th>Receipt</th><th>Order type</th><th>Date and time</th><th>Payment</th><th class="numeric">Total</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
    rows.map(r=>'<tr><td><b>'+r.id+'</b></td><td>'+modeLabel(r)+'</td><td>'+time(r.createdAt)+'</td><td>'+r.method+'</td><td class="numeric"><b>'+money(r.total)+'</b></td><td>'+btn('View','receipt:'+r.id)+'</td></tr>').join('')+'</tbody></table></div>';
}
function receipts() {
  return header('Receipts','Find and reprint completed orders.')+'<section class="panel"><div class="panel-head"><label class="search">'+icon(10)+'<input id="receipt-search" type="search" aria-label="Search receipts" placeholder="Receipt number, order type or payment" value="'+escape(receiptSearch)+'"></label></div><div id="receipt-list">'+receiptResults()+'</div></section>';
}
function receiptResults() {
  return receiptTable(state.receipts.filter(r=>[r.id,r.method,r.mode,r.table].some(v=>String(v||'').toLowerCase().includes(receiptSearch.trim().toLowerCase()))));
}

function reports() {
  const rows = filterReceipts();
  return header('Sales reports','Review payments and export receipt data for a date range.',
    btn('Draft sales recap','recap') + btn('Export CSV','export',true))+
    '<div class="filterbar">'+dates()+'</div><div class="payments">'+tenders.map(m=>{
      const paid=rows.filter(r=>r.method===m);
      return '<section class="panel metric"><div class="metric-label">'+m+'</div><strong>'+money(sum(paid))+'</strong><small>'+paid.length+' payments</small></section>';
    }).join('')+'</div><section class="panel"><div class="panel-head"><h2>Sales ledger</h2><strong>'+money(sum(rows))+'</strong></div>'+receiptTable(rows)+'</section>';
}
function menu() {
  return header('Menu','Set prices and choose which items appear in the register.',btn('Add item','menu:new',true))+
    '<section class="panel table-wrap"><table><thead><tr><th>Item</th><th>Code</th><th>Category</th><th>Price</th><th>Availability</th><th><span class="sr">Actions</span></th></tr></thead><tbody>'+
    state.menu.map(item=>'<tr><td><b>'+escape(item.name)+'</b></td><td>'+item.id+'</td><td>'+escape(item.category)+'</td><td>'+money(item.price)+'</td><td><span class="badge">'+(item.active?'Active':'Paused')+'</span></td><td>'+btn('Edit','menu:'+item.id)+'</td></tr>').join('')+'</tbody></table></section>';
}
function settings() {
  return header('Register settings','Configure the demo register on this device.')+
    '<section class="panel setting"><h2>Sales tax</h2><form id="tax-form"><label>Tax rate (%)<input name="tax" type="number" min="0" max="100" step=".01" required value="'+state.taxBasisPoints/100+'"></label><button class="primary">Save tax rate</button></form></section>'+
    '<section class="panel setting"><h2>Desktop app</h2><p>Install Eromart as an app using your browser’s install menu.</p>'+(installEvent?btn('Install Eromart','install',true):'')+'</section>';
}

const views = [overview,register,floor,kitchen,receipts,reports,menu,settings];
function render() {
  const date = new Date().toLocaleDateString('en-IN',{weekday:'short', day:'numeric', month:'short',year:'numeric'});
  app.innerHTML = '<aside class="sidebar"><div class="brand"><span class="brand-icon">e.</span><div><strong>Eromart</strong><small>Point of sale</small></div></div>'+
    '<nav aria-label="Workspace">'+pages.map((p,i)=>'<button data-page="'+p+'" '+(p===page?'aria-current="page"':'')+'>'+icon(i)+'<span>'+p+'</span></button>').join('')+
    '</nav><div class="terminal"><span class="status-dot"></span><div><b>Counter 01</b><small>Demo register</small></div></div></aside>'+
    '<div class="workspace"><header class="top"><span>Workspace <span class="crumb">/</span> <b>'+page+'</b></span><span class="top-meta"><span>'+date+'</span><span class="badge"><i class="status-dot"></i> Local register</span></span></header><main id="main">'+views[pages.indexOf(page)]()+'</main></div>';
}
function navigate(destination) {
  page=destination;
  render();
}
function openModal(title, body) {
  modal.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+title+'</h2><button data-action="close" aria-label="Close dialog">×</button></div>'+body;
  if (!modal.open) modal.showModal();
}
function formatReceipt(r) {
  return '<div class="print-body"><h2>Eromart POS</h2><p>'+r.id+' · '+modeLabel(r)+'</p><p>'+time(r.createdAt)+'</p><table><thead><tr><th>Item</th><th>Qty</th><th class="numeric">Amount</th></tr></thead><tbody>'+
    r.lines.map(l=>'<tr><td>'+escape(l.name)+'</td><td>'+l.qty+'</td><td class="numeric">'+money(l.qty*l.price)+'</td></tr>').join('')+
    '</tbody></table><p>Subtotal '+money(r.subtotal)+'</p><p>Tax '+money(r.tax)+'</p><p><strong>Total '+money(r.total)+'</strong></p><p>Payment '+r.method+(r.method==='Cash'?' · Change '+money(r.change):'')+'</p></div>';
}
function print(content) {
  document.querySelector('#printout').innerHTML=content;
  window.print();
}
function viewReceipt(receipt) {
  openModal('Receipt '+receipt.id,formatReceipt(receipt)+'<div class="dialog-actions">'+btn('Print receipt','print:'+receipt.id,true)+'</div>');
}
function payment() {
  const order=activeOrder();
  if (!order?.lines.length) return;
  const total=amount(order,state.taxBasisPoints).total;
  openModal('Take payment','<p class="payment-total">'+money(total)+'</p><form id="payment-form"><label>Payment method<select name="method">'+tenders.map(m=>'<option>'+m+'</option>').join('')+
    '</select></label><label id="cash-label">Cash received (₹)<input name="received" type="number" min="0" step=".01" value="'+(total/100).toFixed(2)+'" required></label>'+
    '<p id="digital-help" hidden>Confirm after payment is approved on your payment terminal or UPI app.</p><p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+btn('Cancel','close')+'<button class="primary" type="submit">Record payment</button></div></form>');
}
function menuEditor(id) {
  const item = state.menu.find(product=>product.id===id);
  openModal(item?'Edit menu item':'Add menu item','<form id="menu-form" data-id="'+(item?.id||'')+'">'+
    '<label>Item name<input name="name" required maxlength="80" value="'+escape(item?.name)+'"></label><label>Category<input name="category" required maxlength="40" value="'+escape(item?.category)+'"></label>'+
    '<label>Price (₹)<input name="price" type="number" min=".01" max="999999" step=".01" required value="'+(item?item.price/100:'')+'"></label><label>Diet<select name="diet"><option value="veg">Vegetarian</option><option value="nonveg" '+(item?.diet==='nonveg'?'selected':'')+'>Non-vegetarian</option></select></label>'+
    '<label class="check"><input type="checkbox" name="active" '+(item?.active!==false?'checked':'')+'> Available in register</label><p class="form-error" role="alert" hidden></p><div class="dialog-actions"><button class="primary">Save item</button></div></form>');
}
function chooseTable(id) {
  selectedId=state.orders.find(o=>o.table===id)?.id ?? save(next=>{
    const order=createOrder('Dine-in',id);
    next.orders.push(order);
    return order.id;
  });
  mode='Dine-in';
  navigate('Register');
}
function addProduct(id) {
  if (mode==='Dine-in' && !activeOrder()) { navigate('Floor'); status('Choose a table before adding items.'); return; }
  selectedId=save(next=>{
    let order=activeOrder(next);
    if (!order) { order=createOrder(mode); next.orders.push(order); }
    addLine(order,next.menu.find(item=>item.id===id));
    return order.id;
  });
  render();
  app.querySelector('[data-product="'+id+'"]')?.focus({preventScroll:true});
}
function changeQuantity(id, delta) {
  save(next=>{
    const order=activeOrder(next);
    const line=order.lines.find(l=>l.id===id);
    if (line.qty+delta<line.sent) return;
    line.qty+=delta;
    if (!line.qty) order.lines=order.lines.filter(l=>l!==line);
  });
  render();
  (app.querySelector('[data-'+(delta>0?'plus':'minus')+'="'+id+'"]:not(:disabled)')||app.querySelector('#product-search'))?.focus({preventScroll:true});
}
function csv() {
  const quote = value => '"'+String(value??'').replaceAll('"','""')+'"';
  const headers=['Receipt','Order type','Table','Date','Payment','Subtotal','Tax','Total'];
  const rows=filterReceipts().map(r=>[r.id,r.mode,r.table,r.createdAt,r.method,(r.subtotal/100).toFixed(2),(r.tax/100).toFixed(2),(r.total/100).toFixed(2)]);
  const url=URL.createObjectURL(new Blob([[headers,...rows].map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download='eromart-sales-'+from+'-'+to+'.csv';
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function draftSalesRecap() {
  const rows = filterReceipts();
  if (!rows.length) {
    openModal('Sales recap','<p>Choose a date range with paid receipts to generate a recap.</p>');
    return;
  }
  const totals = {
    from, to, count: rows.length, gross: sum(rows), tax: sum(rows,'tax'),
    payments: tenders.map(method => sum(rows.filter(receipt => receipt.method === method)))
  };
  openModal('Sales recap','<p>AI draft for '+escape(totals.from)+' to '+escape(totals.to)+'. Verify amounts against the sales ledger.</p>'+
    '<p class="recap-result" role="status">Drafting a recap with your local model…</p>');
  const result = modal.querySelector('.recap-result');
  const controller = new AbortController();
  const abort = () => controller.abort();
  modal.addEventListener('close', abort, { once: true });
  try {
    const response = await fetch('/api/sales-recap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(totals),
      signal: controller.signal
    });
    const { summary, error } = await response.json();
    result.textContent = response.ok ? summary : error;
  } catch {
    if (!controller.signal.aborted) result.textContent = 'Start the Eromart server on this device and try again.';
  } finally {
    modal.removeEventListener('close', abort);
  }
}
function handleAction(action) {
  const [key,id]=action.split(':');
  switch(key) {
    case 'new': mode='Quick bill'; selectedId=null; search=''; category='All'; navigate('Register'); break;
    case 'send': {
      const ticket=save(next=>makeTicket(next,activeOrder(next)));
      render();
      openModal('Kitchen ticket saved','<p>'+ticket.id+' · '+modeLabel(ticket)+'</p><div class="dialog-actions">'+btn('Done','close')+btn('Print KOT','ticket:'+ticket.id,true)+'</div>');
      break;
    }
    case 'open-orders': {
      const orders=state.orders.filter(order=>order.lines.length);
      openModal('Active orders',orders.length ? '<div class="open-orders">'+orders.map(o=>btn(modeLabel(o)+' · '+countItems(o)+' items · '+money(amount(o,state.taxBasisPoints).total),'open:'+o.id)).join('')+'</div>' : '<p>No active orders.</p>');
      break;
    }
    case 'open': selectedId=id; mode=activeOrder().mode; modal.close(); render(); break;
    case 'status': save(next=>{const t=next.tickets.find(item=>item.id===id); t.status={New:'Preparing',Preparing:'Ready',Ready:'Served'}[t.status]||t.status;}); render(); break;
    case 'payment': payment(); break;
    case 'receipts': navigate('Receipts'); break;
    case 'receipt': viewReceipt(state.receipts.find(r=>r.id===id)); break;
    case 'ticket': {
      const t=state.tickets.find(ticket=>ticket.id===id);
      print('<div class="print-body"><h2>Kitchen ticket '+t.id+'</h2><p>'+modeLabel(t)+'</p><p>'+time(t.createdAt)+'</p><ul>'+t.lines.map(l=>'<li>'+l.qty+' × '+escape(l.name)+'</li>').join('')+'</ul><p>'+escape(t.note)+'</p></div>');
      break;
    }
    case 'print': print(formatReceipt(state.receipts.find(r=>r.id===id))); break;
    case 'menu': menuEditor(id); break;
    case 'export': csv(); break;
    case 'recap': draftSalesRecap(); break;
    case 'close': modal.close(); break;
    case 'install': installEvent?.prompt(); break;
  }
}

document.addEventListener('click', event=>{
  const b=event.target.closest('button');
  if (!b) return;
  const d=b.dataset;
  if (d.action) event.preventDefault();
  try {
    if (d.page) navigate(d.page);
    else if (d.action) handleAction(d.action);
    else if (d.product) addProduct(d.product);
    else if (d.plus || d.minus) changeQuantity(d.plus||d.minus,d.plus?1:-1);
    else if (d.table) chooseTable(d.table);
    else if (d.mode) { if (d.mode==='Dine-in') navigate('Floor'); else if (d.mode!==mode) {selectedId=null; mode=d.mode; render();} }
    else if (d.category) {category=d.category; render(); app.querySelector('[aria-pressed="true"][data-category]')?.focus();}
    else if (d.period) {period=d.period; from=localDay(dayAgo(period==='Today'?0:6)); to=localDay(); render();}
  } catch (error) { status(error.message); }
});
document.addEventListener('input', event=>{
  const target=event.target;
  if (target.id==='product-search') {search=target.value; document.querySelector('#products').innerHTML=products();}
  if (target.id==='receipt-search') {receiptSearch=target.value; document.querySelector('#receipt-list').innerHTML=receiptResults();}
});
document.addEventListener('change', event=>{
  const target=event.target;
  try {
    if (['from','to'].includes(target.name)) {
      if (!target.value || (target.name==='from'?target.value>to:target.value<from)) {status('Choose a valid date range.'); render(); return;}
      if (target.name==='from') from=target.value; else to=target.value;
      period='Custom';
      render();
    }
    if (target.id==='order-note' && activeOrder()) save(next=>{activeOrder(next).note=target.value.trim();});
    if (target.form?.id==='payment-form' && target.name==='method') {
      const cash=target.value==='Cash';
      document.querySelector('#cash-label').hidden=!cash;
      target.form.elements.received.required=cash;
      document.querySelector('#digital-help').hidden=cash;
    }
  } catch (error) {status(error.message);}
});
document.addEventListener('submit', event=>{
  const form=event.target;
  const data=new FormData(form);
  event.preventDefault();
  try {
    if (form.id==='payment-form') {
      const receipt=save(next=>settle(next,activeOrder(next),data.get('method'),Math.round(Number(data.get('received'))*100)));
      selectedId=null;
      if (mode==='Dine-in') navigate('Floor'); else render();
      viewReceipt(receipt);
      status('Payment recorded for '+receipt.id);
    } else if (form.id==='menu-form') {
      const name=data.get('name').trim(), itemCategory=data.get('category').trim();
      if (!name || !itemCategory) throw new Error('Enter a name and category.');
      save(next=>{
        const item=next.menu.find(product=>product.id===form.dataset.id);
        const fields={name,category:itemCategory,price:Math.round(Number(data.get('price'))*100),diet:data.get('diet'),active:data.has('active')};
        if (item) Object.assign(item,fields);
        else next.menu.push({id:'M-'+crypto.randomUUID().slice(0,8),...fields});
      });
      modal.close(); render(); status('Menu item saved.');
    } else if (form.id==='tax-form') {
      save(next=>{next.taxBasisPoints=Math.round(Number(data.get('tax'))*100);});
      status('Tax rate saved.');
    }
  } catch (error) {
    const message=form.querySelector('.form-error');
    if (message) {message.textContent=error.message; message.hidden=false;} else status(error.message);
  }
});
window.addEventListener('beforeinstallprompt', event=>{ event.preventDefault(); installEvent=event; if (page==='Settings') render(); });
window.addEventListener('appinstalled', ()=>{ installEvent=null; if (page==='Settings') render(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>status('Offline setup is unavailable in this browser.'));
render();
