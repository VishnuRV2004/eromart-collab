import {modernIcon} from './ui-icons.mjs';
import {modes,tables,tenders,receiptTenders,returnableLines,quoteReturn,collectCredit} from './pos.mjs';
import {collectionReceipt,kitchenReceipt,receiptLogoMarkup,receiptPrintConfig} from './receipt.mjs';
import {saleUpiQr} from './upi-qr.mjs';
import {receiptDay,shiftReceiptDay,receiptCashier,receiptRegister,receiptCustomer,receiptInfo,receiptRange,receiptRows,recordReceiptReturn,returnReasons,billDeletionReasons,receiptEditVersion,quoteReceiptEdit,editReceipt,voidReceipt} from './receipts-model.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>'₹'+(value/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const date=value=>new Date(value).toLocaleDateString((globalThis.document?.documentElement?.lang||"en-IN"),{day:'numeric',month:'short',year:'numeric'});
const time=value=>new Date(value).toLocaleTimeString((globalThis.document?.documentElement?.lang||"en-IN"),{hour:'numeric',minute:'2-digit',hour12:true});
const stamp=value=>date(value)+', '+time(value);
const icon=name=>modernIcon(name);
const badge=(label,color='')=>`<span class="badge ${color}">${esc(label)}</span>`;
const payColors={Cash:'green',UPI:'blue',Card:'purple',Split:'purple',Credit:'amber',Online:'blue'};
const statusColors={Paid:'green','Credit due':'amber','Partially refunded':'amber',Refunded:'red',Deleted:'red'};
const detail=(label,value)=>`<div class="modalrow"><span>${esc(label)}</span><b>${value}</b></div>`;
const button=(label,action,classes='',symbol='',id='')=>`<button type="button" class="btn ${classes}" data-ract="${action}"${id?` data-rid="${esc(id)}"`:''}>${symbol?icon(symbol):''}${esc(label)}</button>`;
const paperLine=(label,value)=>`<div class="paperline"><span>${esc(label)}</span><b>${value}</b></div>`;
const paperHeader=(config,title)=>`${receiptLogoMarkup(config.logo)}<h2>${esc(config.name||'Eromart POS')}</h2>${config.address?`<div class="papercenter">${esc(config.address)}</div>`:''}${config.showMobile&&config.mobile?`<div class="papercenter">Mobile ${esc(config.mobile)}</div>`:''}${config.showFssai&&config.fssai?`<div class="papercenter">FSSAI ${esc(config.fssai)}</div>`:''}<div class="paperrule"></div><div class="paperline"><b>${title}</b><span>Copy</span></div>`;
export function renderReceiptPaper(state,receipt,isCopy=true) {
  const config=receiptPrintConfig(state),info=receiptInfo(state,receipt),payments=receiptTenders(receipt);
  return `<article class="paper">${paperHeader(config,receipt.gstin?receipt.taxes?.every(g=>!g.rate)?'Bill of supply':receipt.taxes?.some(g=>!g.rate)?'Invoice-cum-bill of supply':'Tax invoice':'Customer receipt').replace('<span>Copy</span>',isCopy?'<span>Copy</span>':'')}${receipt.gstin?paperLine('GSTIN',esc(receipt.gstin)):''}${config.showBillNumber===false?'':paperLine('Bill number',esc(receipt.id))}${receipt.sourceReceiptId?paperLine('Additional order for',esc(receipt.sourceReceiptId)):''}${paperLine('Date',esc(stamp(receipt.createdAt)))}${paperLine('Order type',esc(receipt.mode+(receipt.table?' · '+receipt.table:'')))}${paperLine('Customer',esc(receiptCustomer(receipt)))}${receipt.customerPhone?paperLine('Phone',esc(receipt.customerPhone)):''}${receipt.customerGstin?paperLine('Customer GSTIN',esc(receipt.customerGstin)):''}${paperLine('Cashier',esc(receiptCashier(receipt)))}${receipt.note?paperLine('Notes',esc(receipt.note)):''}<div class="paperrule"></div><table class="paperitems"><thead><tr><th>Item / qty × rate</th><th class="right">Amount (₹)</th></tr></thead><tbody>${receipt.lines.map(line=>`<tr><td><b>${esc(line.printName||line.name)}</b><small>${line.qty} × ${money(line.price)}${config.hsn?`<br>HSN ${esc(line.hsn||'—')}`:''}</small></td><td class="right">${money(line.price*line.qty)}</td></tr>`).join('')}</tbody></table><div class="paperline"><span>${receipt.lines.length} items · ${receipt.lines.reduce((n,line)=>n+line.qty,0)} units</span></div>${paperLine('Subtotal',money(receipt.subtotal))}${receipt.discount?paperLine('Discount','−'+money(receipt.discount)):''}${receipt.gstin?(receipt.taxes||[]).filter(g=>g.rate).map(g=>['CGST','SGST'].map(name=>paperLine(name+' '+g.rate/200+'% on '+money(g.taxable),money(g.tax/2))).join('')).join(''):paperLine('Tax',money(receipt.tax))}<div class="paperline papertotal"><span>Total</span><b>${money(receipt.total)}</b></div>${config.showPayments?`<b>Payment</b>${payments.map(row=>paperLine(row.method==='Credit'?'Charged to account':row.method,money(row.amount))).join('')}${payments.some(row=>row.method==='Cash')?paperLine('Cash received',money(payments.find(row=>row.method==='Cash').amount+(receipt.change||0)))+paperLine('Change',money(receipt.change||0)):''}${info.due>0?paperLine('Collected on account',money(info.received))+paperLine('Credit balance',money(info.due)):''}${receipt.edits?.some(e=>e.paymentChange)?paperLine('Current payment method',esc(info.payment))+paperLine('Payment correction','See edit history'):''}${receipt.gateway?paperLine('Payment reference',esc(receipt.gateway.paymentId)):''}`:''}${saleUpiQr(receipt,config,info.returned)}<div class="paperend">${esc(config.footer??'Thank you for your visit!')}</div></article>`;
}
export function renderReturnPaper(state,receipt,refund) {
  return `<article class="paper">${paperHeader(receiptPrintConfig(state),'Return receipt')}${paperLine('Return reference',esc(refund.id))}${paperLine('Original receipt',esc(receipt.id))}${paperLine('Date',esc(stamp(refund.createdAt)))}${paperLine('Reason',esc(refund.reason))}<div class="paperrule"></div><table class="paperitems"><thead><tr><th>Returned item</th><th class="right">Qty</th></tr></thead><tbody>${(refund.lines||receipt.lines).map(line=>`<tr><td>${esc(line.name)}</td><td class="right">${line.qty}</td></tr>`).join('')}</tbody></table><div class="paperline papertotal"><span>Refund</span><b>${money(refund.total)}</b></div>${receiptTenders(refund).map(row=>paperLine(row.method,money(row.amount))).join('')}${refund.note?paperLine('Notes',esc(refund.note)):''}<div class="paperend">Linked return record · ${esc(receipt.id)}</div></article>`;
}

export function createReceiptWorkspace({getState,save,status,openBill,onBackToBilling,quickBill,ownerAccess=()=>true}) {
  const today=()=>receiptDay(new Date());
  const registerFilters={from:today(),to:today(),period:'today',tab:'all',query:'',type:'',payment:'',cashier:'',sort:'date',direction:-1};
  let filters=registerFilters,history=false;
  let page=1,size=8,selectedId=null,previousFocus=null,paper=['80 mm','58 mm','A4'].includes(getState().receiptSettings?.paper)?getState().receiptSettings.paper:'80 mm';
  try {const value=Number(localStorage.getItem('eromart.receipts.rows'));if([8,15,30].includes(value)) size=value;} catch {}
  let editorVersion='';
  const dialog=document.querySelector('#modal');
  const state=()=>getState();
  const current=()=>state().receipts.find(receipt=>receipt.id===selectedId);
  function allDates() {
    let from=today(),to=from;
    for(const row of [...state().receipts,...state().refunds]) {
      const day=receiptDay(row.createdAt);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
      if(day<from) from=day;
      if(day>to) to=day;
    }
    return {from,to};
  }
  function setRange({from,to,period}) {
    if(!receiptRange(state(),from,to).valid)return false;
    setHistory(false);
    Object.assign(registerFilters,{from,to,period:({'Today':'today','Yesterday':'yesterday','7 days':'week'}[period]||''),tab:'all',query:'',type:'',payment:'',cashier:''});
    filters=registerFilters;page=1;return true;
  }
  function setHistory(enabled) {
    if(!enabled&&!history) return;
    history=enabled;
    filters=enabled?{...registerFilters,...allDates(),period:'all',tab:'all',query:'',type:'',payment:'',cashier:'',sort:'date',direction:-1}:registerFilters;
    page=1;
  }
  const field=(id,label,values,value='')=>`<select class="datefield" id="rr-${id}" aria-label="${label}">${values.map(([key,text])=>`<option value="${esc(key)}" ${key===value?'selected':''}>${esc(text)}</option>`).join('')}</select>`;
  function tabs() {
    const counts=receiptRange(state(),filters.from,filters.to).counts;
    return [['all','All receipts'],['paid','Paid'],['credit','Credit due'],['returns','Returns']].map(([key,label])=>`<button class="tab ${filters.tab===key?'active':''}" data-rtab="${key}" aria-pressed="${filters.tab===key}">${label} <span>${counts[key]}</span></button>`).join('');
  }
  function render() {
    const cashiers=[...new Set(state().receipts.map(receiptCashier))].sort();
    const periods=[['today','Today'],['yesterday','Yesterday'],['week','Last 7 days']];
    if(history) periods.unshift(['all','All dates']);
    return `<div class="receipts-workspace"><header class="rhead"><div class="rtitle"><div><h1>${history?'Billing history':quickBill?'Transactions':'Receipts'}</h1></div></div><div class="rstatus">${history?button('Back to Billing','back-billing'): ''}<div class="rangebar"><div class="filters"><div class="seg" aria-label="Receipt period">${periods.map(([key,label])=>`<button class="${filters.period===key?'active':''}" data-rperiod="${key}" aria-pressed="${filters.period===key}">${label}</button>`).join('')}</div><div class="datepair"><input type="date" class="datefield" id="rr-from" value="${filters.from}" aria-label="From date"><span class="label">to</span><input type="date" class="datefield" id="rr-to" value="${filters.to}" aria-label="To date"></div></div><span class="visually-hidden" id="rr-range" aria-live="polite"></span></div><span class="datecaption">${new Date().toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</span><span class="regstatus"><i class="dot"></i>Counter 01 · Local register</span></div></header><section class="card rtable"><div class="panelhead"><div><h2>${quickBill?'Transaction register':'Receipt register'}</h2><p class="sub">Completed bills and linked returns</p></div></div><details class="filter-disclosure"><summary>Filters</summary><nav class="tabs" aria-label="Receipt views" id="rr-tabs">${tabs()}</nav><div class="rtools"><div class="rsearch"><span>${icon('search')}</span><input id="rr-query" class="search" value="${esc(filters.query)}" placeholder="Search receipt, customer or item" aria-label="Search receipts"></div>${quickBill?'<input type="hidden" id="rr-type" value="">':field('type','Order type',[['','All order types'],...modes.map(x=>[x,x])],filters.type)}${field('payment','Payment method',[['',''],...[...new Set(['Cash','UPI','Card','Split','Credit','Online',...state().receipts.map(r=>receiptInfo(state(),r).payment)])].map(x=>[x,x])],filters.payment)}${quickBill?'<input type="hidden" id="rr-cashier" value="">':field('cashier','Cashier',[['','All cashiers'],...cashiers.map(x=>[x,x])],filters.cashier)}${button('Clear filters','reset','ghost reset')}</div></details><p id="rr-range-error" class="rangeerror" role="alert" hidden></p><div class="tablewrap" id="rr-table" tabindex="0" role="region" aria-label="Receipt register table">${table()}</div><div class="tablefooter"><span id="rr-rowcount">${rowCount()}</span><div class="inline"><label for="rr-pagesize">Rows</label>${field('pagesize','Rows per page',[8,15,30].map(x=>[String(x),String(x)]),String(size))}<button class="btn small" data-ract="prev" aria-label="Previous page" ${page<=1?'disabled':''}>‹</button><span id="rr-pageinfo">${page} / ${pages()}</span><button class="btn small" data-ract="next" aria-label="Next page" ${page>=pages()?'disabled':''}>›</button></div></div></section><div class="rfoot">Eromart POS · Completed receipts and linked returns saved on this register.</div></div>`;
  }
  const rows=()=>receiptRows(state(),filters);
  const pages=()=>Math.max(1,Math.ceil(rows().length/size));
  function rowCount() {const total=rows().length;return total?`Showing ${(page-1)*size+1}–${Math.min(page*size,total)} of ${total} ${filters.tab==='returns'?'returns':'receipts'}`:'0 records';}
  function sortHead(label,key) {return `<button class="sortbtn" data-rsort="${key}" aria-label="Sort by ${label}">${label} ${filters.sort===key?(filters.direction===1?'↑':'↓'):'↕'}</button>`;}
  const sortable=(label,key,classes='')=>`<th class="${classes}" aria-sort="${filters.sort===key?(filters.direction===1?'ascending':'descending'):'none'}">${sortHead(label,key)}</th>`;
  const actionIcon=(label,symbol,action,id)=>`<button class="iconbtn" data-ract="${action}" data-rid="${esc(id)}" title="${label}" aria-label="${label} ${esc(id)}">${icon(symbol)}</button>`;
  function table() {
    const all=rows();page=Math.min(page,Math.max(1,Math.ceil(all.length/size)));
    const returns=filters.tab==='returns';
    if(quickBill){
      const visible=all.slice((page-1)*size,page*size);
      return '<div class="qb-bill-list">'+(visible.map(({receipt:r,refund:returned})=>{
        const info=receiptInfo(state(),r),document=returned||r,id=document.id,action=returned?'return':'receipt';
        return '<article class="qb-bill-entry"><button type="button" class="qb-bill-main" data-ract="'+action+'" data-rid="'+esc(id)+'"><span><b>'+esc(id)+'</b><small>'+esc(receiptCustomer(r))+'</small><small>'+esc(stamp(document.createdAt))+'</small></span><span class="qb-bill-values"><strong>'+money(document.total)+'</strong></span><span class="qb-bill-view-icon">'+icon('eye')+'</span></button><div class="qb-bill-actions"><span>'+badge(returned?'Refund':info.payment,payColors[info.payment])+badge(returned?'Returned':info.status,statusColors[info.status])+'</span><div>'+(returned?button('Print','print-return','','print',id):button('Edit','edit','','edit',id)+button('Print','print','','print',id))+'</div></div></article>';
      }).join('')||'<div class="empty">No bills match these filters.</div>')+'</div>';
    }
    const head=returns?`${sortable('Return no.','id')}<th>Original receipt</th>${sortable('Date & time','date')}<th>Reason</th><th>Refund method</th>${sortable('Refund amount','amount','right')}<th class="right">Actions</th>`:`${sortable('Receipt no.','id')}<th>Customer</th><th>Order type</th>${sortable('Date & time','date')}<th>Payment</th><th>Status</th>${sortable('Total','amount','right')}<th class="right">Actions</th>`;
    const visible=all.slice((page-1)*size,page*size).map(({receipt:r,refund:t})=>{
      const info=receiptInfo(state(),r);
      return t?`<tr><td><button class="receiptid" data-ract="return" data-rid="${esc(t.id)}">${esc(t.id)}</button></td><td><button class="receiptid" data-ract="receipt" data-rid="${esc(r.id)}">${esc(r.id)}</button></td><td>${esc(stamp(t.createdAt))}</td><td>${esc(t.reason)}</td><td>${badge(receiptTenders(t).map(x=>x.method).join(' + '),'blue')}</td><td class="right"><strong>${money(t.total)}</strong></td><td><div class="actiongroup">${actionIcon('View return','eye','return',t.id)}${actionIcon('Print return','print','print-return',t.id)}</div></td></tr>`:`<tr><td><button class="receiptid" data-ract="receipt" data-rid="${esc(r.id)}">${esc(r.id)}</button><small>${esc(receiptRegister(r))}${r.sourceReceiptId?' · Added to '+esc(r.sourceReceiptId):r.edits?.length?' · Edited':''}</small></td><td>${esc(receiptCustomer(r))}</td><td>${esc(r.mode)}${r.table?`<small>Table ${esc(r.table)}</small>`:''}</td><td>${esc(date(r.createdAt))}<small>${esc(time(r.createdAt))} · ${esc(receiptCashier(r))}</small></td><td>${badge(info.payment,payColors[info.payment])}</td><td>${badge(info.status,statusColors[info.status])}${info.due?`<small>${money(info.due)} due</small>`:info.returned?`<small>${money(info.returned)} returned</small>`:''}</td><td class="right"><strong>${money(r.total)}</strong></td><td><div class="actiongroup">${actionIcon('Edit receipt','edit','edit',r.id)}${actionIcon('View receipt','eye','receipt',r.id)}${actionIcon('Print copy','print','print',r.id)}</div></td></tr>`;
    }).join('');
    return `<table><thead><tr>${head}</tr></thead><tbody>${visible||`<tr><td colspan="${returns?7:8}" class="empty">No ${returns?'returns':'receipts'} match the selected filters.</td></tr>`}</tbody></table>`;
  }
  function refresh() {
    if(!document.querySelector('.receipts-workspace')) return;
    const focus=document.activeElement,sort=focus?.dataset.rsort;
    const scroll=document.querySelector('#rr-table').scrollLeft;
    document.querySelector('#rr-tabs').innerHTML=tabs();
    document.querySelector('#rr-table').innerHTML=table();
    document.querySelector('#rr-table').scrollLeft=scroll;
    document.querySelector('#rr-rowcount').textContent=rowCount();
    document.querySelector('#rr-pageinfo').textContent=`${page} / ${pages()}`;
    document.querySelector('[data-ract="prev"]').disabled=page<=1;
    document.querySelector('[data-ract="next"]').disabled=page>=pages();
    const valid=receiptRange(state(),filters.from,filters.to).valid;
    const error=document.querySelector('#rr-range-error');error.hidden=valid;error.textContent=valid?'':'Select a valid date range. The From date must not be after the To date.';
    document.querySelector('#rr-range').textContent=valid?`${date(filters.from+'T12:00:00')} – ${date(filters.to+'T12:00:00')}`:'Select a valid date range';
    if(sort) document.querySelector(`[data-rsort="${sort}"]`)?.focus({preventScroll:true});
    else if(focus?.dataset.rtab) document.querySelector(`[data-rtab="${filters.tab}"]`)?.focus({preventScroll:true});
  }
  function modal(title,subtitle,body,footer) {
    if(!dialog.open) previousFocus=document.activeElement;
    dialog.innerHTML=`<div class="receipts-modal"><header class="modalhead"><div><h2 id="dialog-title">${esc(title)}</h2><div class="sub">${esc(subtitle)}</div></div><button class="iconbtn" type="button" data-ract="close" aria-label="Close receipt dialog">${icon('x')}</button></header><div class="modalbody">${body}</div><footer class="modalfoot">${footer}</footer></div>`;
    if(!dialog.open) dialog.showModal();
    dialog.querySelector('[data-ract="close"]').focus();
  }
  function close() {const id=selectedId;dialog.close();const focus=previousFocus?.isConnected?previousFocus:[...document.querySelectorAll('[data-rid]')].find(el=>el.dataset.rid===id);focus?.focus({preventScroll:true});selectedId=null;}
  const printOptions=()=>{
    if(quickBill&&!dialog.open) paper=state().receiptSettings?.paper??'80 mm';
    return `<span class="printopts"><label class="label" for="rr-printsize">Paper</label>${field('printsize','Paper size',[['80 mm','80 mm'],['A4','A4'],['58 mm','58 mm']],paper)}</span>`;
  };
  function showReceipt(receipt,isCopy=true) {
    if(!receipt) return;selectedId=receipt.id;
    const info=receiptInfo(state(),receipt),canReturn=!receipt.deletedAt&&!info.due&&returnableLines(state(),receipt).some(line=>line.remaining>0);
    const collectionRows=state().collections.filter(row=>row.receiptId===receipt.id);
    const editHistory=receiptEditHistory(receipt);
    const source=receipt.sourceReceiptId?`<div class="detailblock"><h3>Additional order</h3>${detail('Original receipt',button(receipt.sourceReceiptId+' ›','receipt','ghost','',receipt.sourceReceiptId))}</div>`:'';
    const collections=collectionRows.length?`<div class="detailblock"><h3>Credit collections</h3>${collectionRows.map(row=>`<div class="returnevent"><div class="inline"><strong>${esc(row.id)} · ${money(row.total)}</strong>${button('Print collection','print-collection','small','print',row.id)}</div><small>${esc(stamp(row.createdAt))} · ${esc(row.method)}</small></div>`).join('')}</div>`:'';
    const returns=info.refunds.length?`<div class="detailblock"><h3>Return history</h3>${info.refunds.map(row=>`<div class="returnevent"><div class="inline">${button(row.id+' ›','return','ghost','',row.id)}<b>${money(row.total)}</b></div><small>${esc(stamp(row.createdAt))} · ${esc(row.reason)}</small></div>`).join('')}</div>`:'';
    modal('Receipt '+receipt.id,stamp(receipt.createdAt),`<div class="detailgrid"><div><div class="detailblock"><h3>Transaction details</h3>${detail('Status',badge(info.status,statusColors[info.status]))}${detail('Customer',esc(receiptCustomer(receipt)))}${detail('Order type',esc(receipt.mode+(receipt.table?' · '+receipt.table:'')))}${detail('Cashier',esc(receiptCashier(receipt)))}${detail('Register',esc(receiptRegister(receipt)))}</div><div class="detailblock"><h3>Payment summary</h3>${detail('Original total',money(receipt.total))}${receiptTenders(receipt).map(row=>detail(row.method==='Credit'?'Charged to account':row.method,money(row.amount))).join('')}${collectionRows.length?detail('Collected on account',money(info.received)):''}${info.due?detail('Outstanding balance',money(info.due)):''}${info.payment!==receipt.method||receipt.edits?.some(e=>e.paymentChange)?detail('Current payment method',esc(info.payment)):''}${detail('Returned amount',money(info.returned))}${detail('Net payment retained',money(info.retained))}</div>${source}${editHistory}${collections}${returns}</div><div><div class="paperwrap">${renderReceiptPaper(state(),receipt,isCopy)}</div></div></div>`,`<span class="footleft">${info.due?'Settle credit before returning items.':!canReturn?'All items have been refunded.':'Original amounts and linked adjustments are retained.'}</span>${printOptions()}${receipt.deletedAt?'':button('Edit receipt','edit','','edit',receipt.id)}${quickBill?'':button('Reorder as takeaway','reorder','','',receipt.id)}${info.due?button('Collect payment','collect','','',receipt.id):''}<button class="btn danger" type="button" data-ract="start-return" ${canReturn?'':'disabled'}>${icon('undo')}Return items</button>${quickBill&&ownerAccess()&&!receipt.deletedAt?button('Delete bill','void','danger','',receipt.id):''}${button(isCopy?'Print copy':'Print receipt',isCopy?'print':'print-original','primary','print',receipt.id)}`);
  }
  function confirmVoid(receipt) {
    selectedId=receipt.id;
    const remaining=returnableLines(state(),receipt).filter(line=>line.remaining>0);
    modal('Delete bill '+receipt.id,'The owner can review deleted bills in Reports.',
      `<form id="rr-void-form" data-operation="${crypto.randomUUID()}"><label class="field">Reason for deletion<select name="reason" required><option value="">Choose a reason</option>${billDeletionReasons.map(reason=>`<option value="${esc(reason)}">${esc(reason)}</option>`).join('')}</select></label><p class="returnnotice">This records a full reversal of the remaining items and payments. Complete any real-world refund separately before saving.</p><p class="form-error" role="alert" hidden></p></form>`,
      `${button('Cancel','receipt','','',receipt.id)}<button type="submit" form="rr-void-form" class="btn danger">Delete bill${remaining.length?' and record refund':''}</button>`);
  }
  function showReturn(refund) {
    const receipt=state().receipts.find(row=>row.id===refund?.receiptId);if(!receipt) return;selectedId=receipt.id;
    modal('Return '+refund.id,stamp(refund.createdAt),`<div class="detailgrid"><div><div class="detailblock"><h3>Return details</h3>${detail('Original receipt',button(receipt.id+' ›','receipt','ghost','',receipt.id))}${detail('Reason',esc(refund.reason))}${detail('Processed by',esc(refund.processedBy||receiptRegister(receipt)))}${detail('Refund amount',money(refund.total))}${receiptTenders(refund).map(row=>detail(row.method,money(row.amount))).join('')}${refund.note?detail('Notes',esc(refund.note)):''}</div><div class="returnnotice">Linked to the original bill. This record does not send a payment. Stock restoration is reviewed separately.</div></div><div class="paperwrap">${renderReturnPaper(state(),receipt,refund)}</div></div>`,`<span class="footleft">Linked to original receipt ${esc(receipt.id)}</span>${printOptions()}${button('Original receipt','receipt','','',receipt.id)}${button('Print return','print-return','primary','print',refund.id)}`);
  }
  function receiptEditHistory(receipt) {
    const edits=receipt.edits||[];
    if(!edits.length) return '';
    return `<div class="detailblock"><h3>Edit history & additional orders</h3>${edits.map(edit=>{
      const pending=state().orders.find(row=>row.id===edit.orderId);
      const extra=state().receipts.find(row=>row.id===edit.additionalReceiptId||row.orderId===edit.orderId);
      const changedCustomer=edit.before.customerName!==edit.after.customerName;
      const added=edit.added||pending?.lines||extra?.lines||[];
      return `<div class="returnevent"><strong>${esc(edit.reason)}</strong><small>${esc(stamp(edit.createdAt))}${edit.staff?' · '+esc(edit.staff):''}${changedCustomer?' · '+esc(edit.before.customerName||'Walk-in customer')+' → '+esc(edit.after.customerName||'Walk-in customer'):''}</small>${edit.paymentChange?`<small>Payment changed to ${esc(edit.paymentChange.method)} · ${edit.paymentChange.returned.map(p=>esc(p.method)+' '+money(p.amount)).join(' + ')} reversed · ${edit.paymentChange.tenders?.map(p=>esc(p.method)+' '+money(p.amount)).join(' + ')||money(edit.paymentChange.collected)} collected on original receipt</small>`:''}${edit.removed.length?`<small>Removed: ${edit.removed.map(line=>esc(line.qty+' × '+line.name)).join(', ')}</small>`:''}${added.length?`<small>Added: ${added.map(line=>esc(line.qty+' × '+line.name)).join(', ')} · ${edit.additionalMode==='Pickup'?'Takeaway':esc(edit.additionalMode)}</small>`:''}<div class="inline edit-links">${(edit.refundIds?.length?edit.refundIds:edit.refundId?[edit.refundId]:[]).map(id=>button('Return '+id,'return','ghost','',id)).join('')}${pending?button('Open bill '+pending.number+' · '+(pending.mode==='Pickup'?'Takeaway':pending.mode),'open-bill','small','',pending.id):''}${extra?button('Additional receipt '+extra.id,'receipt','ghost','',extra.id):''}${edit.ticketId?button('Print kitchen ticket','print-kot','small','print',edit.ticketId):''}</div></div>`;
    }).join('')}</div>`;
  }
  const channelOptions=(value)=>modes.map(mode=>`<option value="${mode}" ${mode===value?'selected':''}>${mode==='Pickup'?'Takeaway / pickup':mode}</option>`).join('');
  const tableOptions=value=>{const available=state().dining?.tables ?? tables.map(id=>({id,name:id}));
    return '<option value="">Choose a table</option>'+[...available,...(value&&!available.some(row=>row.id===value)?[{id:value,name:value+' (previous table)'}]:[])].map(table=>`<option value="${esc(table.id)}" ${table.id===value?'selected':''}>${esc(table.name)}</option>`).join('');};
  function additionRow(id='',qty=1,previousName='') {
    const key=crypto.randomUUID();
    return `<tr data-add-row="${key}"><td colspan="4"><div class="edit-add-row"><select name="add-item" aria-label="Additional menu item" required><option value="">${previousName?'Choose a replacement for '+esc(previousName):'Choose an item'}</option>${state().menu.filter(item=>item.active).map(item=>`<option value="${esc(item.id)}" ${item.id===id?'selected':''}>${esc(item.name)} · ${money(item.price)}</option>`).join('')}</select><div class="edit-qty"><button type="button" class="qty-step" data-ract="edit-add-minus" data-rid="${key}" aria-label="Decrease additional quantity" ${qty<=1?'disabled':''}>−</button><input class="qtyinput" name="add-qty" type="number" min="1" max="100" step="1" value="${qty}" aria-label="Additional quantity" required><button type="button" class="qty-step" data-ract="edit-add-plus" data-rid="${key}" aria-label="Increase additional quantity" ${qty>=100?'disabled':''}>+</button></div><label class="edit-add-rate">Rate (₹)<input name="add-rate" type="number" min="0.01" step="0.01" inputmode="decimal" value="${id?(state().menu.find(item=>item.id===id)?.price/100).toFixed(2):''}" aria-label="Additional item rate" required></label><span class="edit-add-amount" data-add-amount>${money(0)}</span><button class="iconbtn" type="button" data-ract="edit-remove-line" data-rid="${key}" title="Remove item" aria-label="Remove item">${icon('x')}</button></div></td></tr>`;
  }
  function editDialog(receipt,reorder=false) {
    selectedId=receipt.id;editorVersion=receiptEditVersion(state(),receipt.id);
    const remaining=returnableLines(state(),receipt);
    const customer=receipt.customerId&&state().customers.some(row=>row.id===receipt.customerId)?receipt.customerId:receipt.customerName?'__custom':'';
    const account=state().customers.find(row=>row.id===customer);
    const customerField=`<label class="field">Customer<select name="editCustomer" aria-label="Receipt customer"><option value="" ${!customer?'selected':''}>Walk-in customer</option><option value="__custom" ${customer==='__custom'?'selected':''}>Custom customer</option>${state().customers.map(row=>`<option value="${esc(row.id)}" ${row.id===customer?'selected':''}>${esc(row.name)}${row.phone?' · '+esc(row.phone):''}</option>`).join('')}</select></label>`;
    const existingPayment=receiptInfo(state(),receipt).payment;
    const canChangePayment=!receipt.gateway&&!receipt.advances?.length&&[...tenders,'Split'].includes(receipt.method);
    const paymentOptions=canChangePayment?tenders.filter(method=>method!==existingPayment):[];
    if(quickBill&&canChangePayment) paymentOptions.push('Split');
    const splitFields=quickBill&&canChangePayment
      ? `<fieldset id="rr-payment-split" class="formgrid" hidden disabled><legend>Split the original bill</legend>${tenders.map(method=>`<label class="field">${method} (₹)<input name="payment-${method}" type="number" min="0" step="0.01" inputmode="decimal" value="0"></label>`).join('')}</fieldset>`
      : '';
    modal(reorder?'Reorder as takeaway':'Edit receipt',receipt.id+' · '+receiptCustomer(receipt),`<form id="rr-edit-form" class="editform" data-operation="${crypto.randomUUID()}" data-reorder="${reorder}">${quickBill?customerField:''}<section class="edit-items"><div class="inline edit-section-heading"><h3>Items</h3>${button('Add item','edit-add-line','small','plus')}</div><div class="returntable"><table><thead><tr><th>Item</th><th>Qty</th><th class="right">Amount</th><th aria-label="Remove"></th></tr></thead><tbody>${remaining.map(line=>`<tr><td><strong>${esc(line.name)}</strong><label class="edit-existing-rate">Rate (₹)<input data-edit-rate="${esc(line.id)}" type="number" min="0.01" step="0.01" inputmode="decimal" value="${(line.price/100).toFixed(2)}" aria-label="Rate for ${esc(line.name)}" required></label></td><td><div class="edit-qty"><button type="button" class="qty-step" data-ract="edit-minus" data-rid="${esc(line.id)}" aria-label="Decrease ${esc(line.name)}">−</button><input class="qtyinput" data-keep="${esc(line.id)}" data-product="${esc(line.productId??line.id)}" data-original="${line.remaining}" type="number" min="0" max="${line.remaining+(state().menu.some(i=>i.id===(line.productId??line.id)&&i.active)?100:0)}" step="1" value="${line.remaining}" aria-label="Revised quantity for ${esc(line.name)}" required><button type="button" class="qty-step" data-ract="edit-plus" data-rid="${esc(line.id)}" aria-label="Increase ${esc(line.name)}" ${state().menu.some(i=>i.id===(line.productId??line.id)&&i.active)?'':'disabled'}>+</button></div></td><td class="right" data-edit-amount="${esc(line.id)}">${money(line.price*line.remaining)}</td><td class="right"><button class="iconbtn" type="button" data-ract="edit-remove-original" data-rid="${esc(line.id)}" title="Remove item" aria-label="Remove item">${icon('x')}</button></td></tr>`).join('')}</tbody><tbody id="rr-additions"></tbody></table></div><small class="edit-hint">Set quantity to 0 to remove an item. Amounts before tax and discount.</small></section><section class="edit-settlement"><div class="formgrid"><label class="field">Payment method<select name="paymentMethod"><option value="keep">${esc(existingPayment)}</option>${paymentOptions.map(method=>`<option value="${method}">${method==='Split'?'Split payment':method}</option>`).join('')}</select></label><label class="field" id="rr-add-payment-field" hidden>Payment for extra items<select name="additionPayment">${tenders.map(method=>`<option ${quickBill&&existingPayment===method?'selected':''}>${method}</option>`).join('')}<option value="open">Keep as open bill</option><option>Credit</option></select></label></div>${splitFields}<div id="rr-edit-totals" aria-live="polite"></div><input name="refundConfirmed" type="checkbox" hidden><input name="paymentConfirmed" type="checkbox" hidden><label class="edit-confirm" id="rr-edit-confirm" hidden><input name="settlementConfirmed" type="checkbox"><span>I have completed the payment / refund shown above.</span></label><p class="form-error" role="alert" hidden></p></section><details class="edit-more" ${quickBill&&customer==='__custom'?'open':''}><summary>${quickBill?'Contact details, note &amp; reason':'Customer, order details &amp; reason'}</summary><div class="formgrid">${quickBill?'':customerField}${quickBill?`<input type="hidden" name="editMode" value="${esc(receipt.mode)}">`:`<label class="field">Order type<select name="editMode" aria-label="Receipt order type">${channelOptions(receipt.mode)}</select></label>`}<label class="field">Customer name<input name="editName" value="${esc(receipt.customerName??account?.name)}" maxlength="120" placeholder="Walk-in customer" ${customer?'required':''}></label><label class="field">Customer phone<input name="editPhone" value="${esc(receipt.customerPhone??account?.phone)}" maxlength="60" type="tel" placeholder="Optional phone number"></label><label class="field">Table<select name="editTable" aria-label="Receipt table" ${receipt.mode==='Dine-in'?'required':'disabled'}>${tableOptions(receipt.table)}</select></label><label class="field">Receipt note<input name="editNote" value="${esc(receipt.note)}" maxlength="180" placeholder="Optional instructions"></label><label class="field">Reason for change<input name="editReason" maxlength="180" value="${reorder?'Takeaway reorder':'Customer request'}" required></label></div></details></form>`,`${button('Cancel','receipt','','',receipt.id)}<button type="submit" form="rr-edit-form" class="btn primary" id="rr-save-edit">Save changes</button>`);
    if(reorder) reorderItems();else updateEdit();
  }
  function reorderItems() {
    const receipt=current(),form=document.querySelector('#rr-edit-form');if(!receipt||!form) return;
    const rows=receipt.lines.map(line=>{const item=state().menu.find(item=>item.id===(line.productId??line.id)&&item.active);return additionRow(item?.id||'',line.qty,item?'':line.name);});
    document.querySelector('#rr-additions').insertAdjacentHTML('beforeend',rows.join(''));
    form.dataset.reorder='true';updateEdit();
  }
  function editInputValues(form) {
    const customer=form.elements.editCustomer.value;
    const original=[...form.querySelectorAll('[data-keep]')];
    const additions=[...form.querySelectorAll('[data-add-row]')].map(row=>({id:row.querySelector('[name="add-item"]').value,qty:Number(row.querySelector('[name="add-qty"]').value),price:row.querySelector('[name="add-rate"]').value}));
    original.forEach(input=>{const qty=Number(input.value)-Number(input.dataset.original);if(qty>0)additions.push({id:input.dataset.product,qty,price:input.closest('tr').querySelector('[data-edit-rate]').value});});
    const paymentMethod=form.elements.paymentMethod.value, existing=receiptInfo(state(),current()).payment;
    const additionPayment=quickBill?form.elements.additionPayment.value:paymentMethod!=='keep'?paymentMethod:tenders.includes(existing)?existing:form.elements.additionPayment.value;
    const mode=form.elements.editMode.value,table=form.elements.editTable.value;
    return {version:editorVersion,operationId:form.dataset.operation,customerId:customer&&customer!=='__custom'?customer:'',
      customerName:form.elements.editName.value,customerPhone:form.elements.editPhone.value,
      mode,table,note:form.elements.editNote.value,
      kept:new Map(original.map(input=>[input.dataset.keep,Math.min(Number(input.dataset.original),Number(input.value))])),
      repriced:new Map(original.map(input=>[input.dataset.keep,input.closest('tr').querySelector('[data-edit-rate]').value])),
      additions,quickBill,additionMode:quickBill?'Quick bill':form.dataset.reorder==='true'?'Pickup':mode,additionTable:table,additionPayment,paymentMethod,
      paymentSplit:paymentMethod==='Split'?Object.fromEntries(tenders.map(method=>[method,form.elements['payment-'+method].value])):undefined,
      additionNote:form.elements.editNote.value,reason:form.elements.editReason.value,
      refundConfirmed:form.elements.refundConfirmed.checked,paymentConfirmed:form.elements.paymentConfirmed.checked};
  }
  function editInput(target) {
    const form=target.form;
    if(target.name==='editCustomer') {
      const value=target.value,account=state().customers.find(row=>row.id===value);
      if(account){form.elements.editName.value=account.name;form.elements.editPhone.value=account.phone||'';}
      else if(!value){form.elements.editName.value='';form.elements.editPhone.value='';}
      form.elements.editName.required=Boolean(value);
      if(quickBill&&value==='__custom') form.querySelector('.edit-more').open=true;
    }
    if(['editName','editPhone'].includes(target.name)&&!state().customers.some(row=>row.id===form.elements.editCustomer.value)) {
      const custom=Boolean(form.elements.editName.value.trim()||form.elements.editPhone.value.trim());
      form.elements.editCustomer.value=custom?'__custom':'';
      form.elements.editName.required=custom;
    }
    if(target.name==='add-item'){const item=state().menu.find(row=>row.id===target.value);target.closest('[data-add-row]').querySelector('[name=add-rate]').value=item?(item.price/100).toFixed(2):'';}
    if(target.name!=='settlementConfirmed') resetEditConfirm();else {form.elements.refundConfirmed.checked=target.checked;form.elements.paymentConfirmed.checked=target.checked;}
    updateEdit();
  }
  function resetEditConfirm(){const f=document.querySelector('#rr-edit-form');if(f){f.elements.settlementConfirmed.checked=false;f.elements.refundConfirmed.checked=false;f.elements.paymentConfirmed.checked=false;}}
  function updateEdit() {
    const form=document.querySelector('#rr-edit-form');if(!form||!current()) return;
    const values=editInputValues(form),hasAdditions=values.additions.length>0;
    form.elements.editTable.disabled=values.mode!=='Dine-in';form.elements.editTable.required=values.mode==='Dine-in';
    const extraField=form.querySelector('#rr-add-payment-field');extraField.hidden=!(hasAdditions&&(quickBill||values.paymentMethod==='keep'&&!tenders.includes(receiptInfo(state(),current()).payment)));
    const splitFields=form.querySelector('#rr-payment-split');
    if(splitFields) {
      splitFields.hidden=values.paymentMethod!=='Split';
      splitFields.disabled=splitFields.hidden;
    }
    form.querySelectorAll('[data-add-row]').forEach(row=>{const item=state().menu.find(item=>item.id===row.querySelector('[name="add-item"]').value),qty=Number(row.querySelector('[name="add-qty"]').value||0);row.querySelector('[data-add-amount]').textContent=money(item?Math.round(Number(row.querySelector('[name=add-rate]').value||0)*100)*qty:0);row.querySelector('[data-ract="edit-add-minus"]').disabled=qty<=1;row.querySelector('[data-ract="edit-add-plus"]').disabled=qty>=100;});
    form.querySelectorAll('[data-keep]').forEach(input=>{const original=current().lines.find(l=>l.id===input.dataset.keep),n=Number(input.value),base=Number(input.dataset.original),menu=state().menu.find(i=>i.id===(original.productId??original.id));const row=input.closest('tr'),cell=[...form.querySelectorAll('[data-edit-amount]')].find(c=>c.dataset.editAmount===original.id);cell.textContent=money(Math.max(0,n)*Math.round(Number(row.querySelector('[data-edit-rate]').value||0)*100));row.querySelector('[data-ract="edit-minus"]').disabled=n<=0;row.querySelector('[data-ract="edit-plus"]').disabled=!menu?.active||n>=Number(input.max);const remove=row.querySelector('[data-ract="edit-remove-original"]');remove.disabled=!n&&!base;remove.title=n?'Remove item':'Restore item';remove.setAttribute('aria-label',remove.title);});
    let quote,error='';try{if([...form.querySelectorAll('[data-keep], [name="add-qty"], [data-edit-rate], [name="add-rate"]')].some(el=>!el.validity.valid))throw Error('Enter valid quantities and rates.');quote=quoteReceiptEdit(state(),selectedId,values);}catch(problem){error=problem.message;}
    const totals=form.querySelector('#rr-edit-totals');
    const diff=quote?quote.revisedTotal-quote.beforeTotal:0;
    const flows=quote?.cashFlows||[];
    const adjustments=quote?[...flows.map(p=>`<div class="settle-line ${p.amount<0?'refund':'collect'}"><span>${p.amount<0?'Return':'Collect'} ${esc(p.method)}</span><b>${money(Math.abs(p.amount))}</b></div>`),quote.creditReduction?detail('Credit reduced',money(quote.creditReduction)):'',quote.sourceDue?detail('Credit due',money(quote.sourceDue)):'',hasAdditions&&['open','Credit'].includes(values.additionPayment)?detail('Additional balance due',money(quote.extra.total)):''].filter(Boolean):[];
    totals.innerHTML=quote?`<div class="edit-total-row"><span>Original total <b>${money(quote.beforeTotal)}</b></span><span>New total <b>${money(quote.revisedTotal)}</b></span></div><div class="edit-net"><span>Balance difference</span><b>${diff<0?'−':diff>0?'+':''}${money(Math.abs(diff))}</b></div>${adjustments.join('')||'<p class="edit-nochange">No payment adjustment needed</p>'}`:`<p class="edit-error">${esc(error)}</p>`;
    const refundRequired=Boolean(quote?.toReturn),paymentRequired=Boolean(quote?.toCollect);
    const confirm=form.querySelector('#rr-edit-confirm');confirm.hidden=!(refundRequired||paymentRequired);form.elements.settlementConfirmed.disabled=confirm.hidden;
    const saveButton=document.querySelector('#rr-save-edit');saveButton.textContent='Save changes';
    saveButton.disabled=!quote||refundRequired&&!values.refundConfirmed||paymentRequired&&!values.paymentConfirmed;
  }
  function startReturn() {
    const receipt=current();if(!receipt||receiptInfo(state(),receipt).due) return;
    const lines=returnableLines(state(),receipt);
    modal('Return items',receipt.id+' · Select quantities to refund',`<form id="rr-return-form" class="returnform" data-operation="${crypto.randomUUID()}"><div class="returnnotice">Returned food is not automatically added back to saleable stock. Review it separately for wastage.</div><div class="inline return-heading"><strong>Items from original receipt</strong>${button('Select all available','select-all','small')}</div><div class="returntable"><table><thead><tr><th>Item</th><th>Purchased</th><th>Available</th><th>Return qty</th><th class="right">Refund</th></tr></thead><tbody>${lines.map(line=>`<tr><td><strong>${esc(line.name)}</strong><small>${money(line.price)} / unit</small><small class="return-line-refund"><span>Refund</span>: <span data-rline="${esc(line.id)}">${money(0)}</span></small></td><td>${line.qty}</td><td>${line.remaining}</td><td><input class="qtyinput" type="number" name="qty:${esc(line.id)}" data-rqty="${esc(line.id)}" min="0" max="${line.remaining}" step="1" value="0" aria-label="Return quantity for ${esc(line.name)}" ${line.remaining?'':'disabled'} required></td><td class="right" data-rline="${esc(line.id)}">${money(0)}</td></tr>`).join('')}</tbody></table></div><label for="rr-reason">Return reason *</label><select id="rr-reason" name="reason" required><option value="">Choose a reason</option>${returnReasons.map(reason=>`<option>${reason}</option>`).join('')}</select><label for="rr-notes">Notes (optional; required for Other)</label><textarea id="rr-notes" name="notes" maxlength="500" placeholder="Add context for the return record"></textarea><div class="returnbar"><span>Refund total</span><b id="rr-return-total">${money(0)}</b></div><div class="detailblock"><h3>Refund allocation · current payment balance</h3><div id="rr-allocation" class="sub">Select items to calculate refund.</div></div><label class="refund-confirm"><input type="checkbox" name="confirmed" required> Refund has been paid outside Eromart</label><p class="sub">Recording a return saves the refund and stock audit locally. It does not transfer money.</p><p class="form-error" role="alert" hidden></p></form>`,`<span class="footleft">Refund quantities cannot exceed purchased quantities.</span>${button('Back','receipt','','',receipt.id)}<button class="btn primary" type="submit" form="rr-return-form" id="rr-confirm-return" disabled>Record refund</button>`);
    updateReturn();
  }
  function quantities(form) {return new Map([...form.querySelectorAll('[data-rqty]')].map(input=>[input.dataset.rqty,input.disabled?0:Number(input.value)]));}
  function updateReturn() {
    const form=document.querySelector('#rr-return-form');if(!form||!current()) return;
    let quote;try{quote=quoteReturn(state(),current(),quantities(form));}catch{}
    form.querySelectorAll('[data-rline]').forEach(cell=>{const line=quote?.lines.find(row=>row.id===cell.dataset.rline);cell.textContent=money(line?line.subtotal-line.discount+line.tax:0);});
    form.querySelector('#rr-return-total').textContent=money(quote?.total||0);
    form.querySelector('#rr-allocation').innerHTML=quote?quote.tenders.map(row=>detail(row.method==='Credit'?'Reduce balance by':row.method,money(row.amount))).join(''):'Select valid quantities to calculate refund.';
    const other=form.elements.reason.value==='Other';form.elements.notes.required=other;
    document.querySelector('#rr-confirm-return').disabled=!quote?.total||!form.elements.reason.value||other&&!form.elements.notes.value.trim()||!form.elements.confirmed.checked;
  }
  function collect(receipt) {
    selectedId=receipt.id;const due=receiptInfo(state(),receipt).due;
    modal('Collect payment',receipt.id+' · '+money(due)+' outstanding',`<form id="rr-collection-form" data-operation="${crypto.randomUUID()}"><div class="formgrid"><label class="field">Payment method<select name="method"><option>Cash</option><option>UPI</option><option>Card</option><option>Bank transfer</option></select></label><label class="field">Amount (₹)<input name="amount" type="number" min="0.01" max="${(due/100).toFixed(2)}" step="0.01" value="${(due/100).toFixed(2)}" required></label></div><label class="refund-confirm"><input name="confirmed" type="checkbox" required> Payment has been received outside Eromart</label><p class="sub">This records an account collection without charging a card or sending a payment.</p><p class="form-error" role="alert" hidden></p></form>`,`${button('Back','receipt','','',receipt.id)}<button class="btn primary" type="submit" form="rr-collection-form">Record collection</button>`);
  }
  function printDoc(content) {
    const output=document.querySelector('#printout'),size=quickBill&&!dialog.open?state().receiptSettings?.paper??paper:paper;
    output.dataset.paper=size;output.innerHTML=`<div class="receipts-print" data-paper="${esc(size)}">${content}</div>`;
    const image=output.querySelector('img.receipt-logo');
    if(image)image.decode().catch(()=>{}).then(()=>window.print());else window.print();
  }
  function action(key,id) {
    const receipt=state().receipts.find(row=>row.id===id),refund=state().refunds.find(row=>row.id===id);
    switch(key) {
      case 'close':close();break;
      case 'back-billing':onBackToBilling?.();break;
      case 'receipt':showReceipt(receipt);break;
      case 'edit':if(receipt) editDialog(receipt);break;
      case 'void':if(!ownerAccess())throw new Error('Only the owner can delete a bill.');if(receipt&&!receipt.deletedAt) confirmVoid(receipt);break;
      case 'reorder':if(receipt&&!quickBill) editDialog(receipt,true);break;
      case 'edit-add-line':document.querySelector('#rr-additions').insertAdjacentHTML('beforeend',additionRow());resetEditConfirm();updateEdit();document.querySelector('#rr-additions tr:last-child select')?.focus();break;
      case 'edit-reorder-all':reorderItems();break;
      case 'edit-minus':case 'edit-plus':{const input=[...document.querySelectorAll('[data-keep]')].find(el=>el.dataset.keep===id);if(input){input.value=Math.max(0,Math.min(Number(input.max),Number(input.value||0)+(key==='edit-plus'?1:-1)));resetEditConfirm();updateEdit();}break;}
      case 'edit-add-minus':case 'edit-add-plus':{const input=[...document.querySelectorAll('[data-add-row]')].find(row=>row.dataset.addRow===id)?.querySelector('[name=add-qty]');if(input){input.value=Math.max(1,Math.min(100,Number(input.value||1)+(key==='edit-add-plus'?1:-1)));resetEditConfirm();updateEdit();}break;}
      case 'edit-remove-line':{document.querySelector(`[data-add-row="${id}"]`)?.remove();resetEditConfirm();updateEdit();break;}
      case 'edit-remove-original':{const input=[...document.querySelectorAll('[data-keep]')].find(el=>el.dataset.keep===id);if(input){input.value=Number(input.value)?0:input.dataset.original;resetEditConfirm();updateEdit();}break;}
      case 'open-bill':close();openBill?.(id);break;
      case 'print-kot':{const ticket=state().tickets.find(row=>row.id===id);if(ticket) printDoc(kitchenReceipt(ticket,state().receiptSettings));break;}
      case 'return':showReturn(refund);break;
      case 'print':if(receipt) printDoc(renderReceiptPaper(state(),receipt));break;
      case 'print-original':if(receipt) printDoc(renderReceiptPaper(state(),receipt,false));break;
      case 'print-collection':{const entry=state().collections.find(row=>row.id===id);if(entry){const original=state().receipts.find(row=>row.id===entry.receiptId);printDoc(collectionReceipt(entry,original,state().receiptSettings,receiptInfo(state(),original).due));}break;}
      case 'print-return':if(refund) printDoc(renderReturnPaper(state(),state().receipts.find(row=>row.id===refund.receiptId),refund));break;
      case 'start-return':startReturn();break;
      case 'collect':if(receipt) collect(receipt);break;
      case 'select-all': {const lines=returnableLines(state(),current());document.querySelectorAll('[data-rqty]').forEach(input=>{input.value=lines.find(line=>line.id===input.dataset.rqty).remaining;});document.querySelector('#rr-return-form').elements.confirmed.checked=false;updateReturn();break;}
      case 'prev':page=Math.max(1,page-1);refresh();break;
      case 'next':page=Math.min(pages(),page+1);refresh();break;
      case 'reset':['query','type','payment','cashier'].forEach(key=>{filters[key]='';document.querySelector('#rr-'+key).value='';});page=1;refresh();break;
    }
  }
  document.addEventListener('click',event=>{
    const target=event.target.closest('button');if(!target) return;
    const d=target.dataset;
    if(!d.ract&&!d.rtab&&!d.rperiod&&!d.rsort) return;
    event.preventDefault();
    try {
      if(d.ract) action(d.ract,d.rid);
      else if(d.rtab){filters.tab=d.rtab;page=1;refresh();}
      else if(d.rsort){filters.direction=filters.sort===d.rsort?-filters.direction:-1;filters.sort=d.rsort;page=1;refresh();}
      else if(d.rperiod){filters.period=d.rperiod;Object.assign(filters,d.rperiod==='all'?allDates():{from:shiftReceiptDay(today(),d.rperiod==='week'?-6:d.rperiod==='yesterday'?-1:0),to:shiftReceiptDay(today(),d.rperiod==='yesterday'?-1:0)});document.querySelector('#rr-from').value=filters.from;document.querySelector('#rr-to').value=filters.to;document.querySelectorAll('[data-rperiod]').forEach(el=>{el.classList.toggle('active',el.dataset.rperiod===d.rperiod);el.setAttribute('aria-pressed',String(el.dataset.rperiod===d.rperiod));});page=1;refresh();}
    } catch(error){status(error.message);}
  });
  function input(event) {
    const target=event.target;
    if(target.closest('#rr-edit-form')){editInput(target);return;}
    if(target.closest('#rr-return-form')){if(target.name!=='confirmed') target.form.elements.confirmed.checked=false;updateReturn();return;}
    const key=target.id?.replace(/^rr-/,'');
    if(['query','type','payment','cashier'].includes(key)){filters[key]=target.value;page=1;refresh();}
    else if(['from','to'].includes(key)){filters[key]=target.value;filters.period='';document.querySelectorAll('[data-rperiod]').forEach(el=>{el.classList.remove('active');el.setAttribute('aria-pressed','false');});page=1;refresh();}
    else if(key==='pagesize'){size=Number(target.value);page=1;try{localStorage.setItem('eromart.receipts.rows',String(size));}catch{}refresh();}
    else if(key==='printsize'){paper=target.value;}
  }
  document.addEventListener('input',event=>{if(event.target.id==='rr-query'||event.target.closest('#rr-return-form')||event.target.closest('#rr-edit-form')) input(event);});
  document.addEventListener('change',event=>{if(event.target.id?.startsWith('rr-')||event.target.closest('#rr-return-form')||event.target.closest('#rr-edit-form')) input(event);});
  document.addEventListener('submit',event=>{
    const form=event.target;if(!['rr-return-form','rr-collection-form','rr-edit-form','rr-void-form'].includes(form.id)) return;event.preventDefault();
    try {
      const invalid=[...form.elements].find(el=>el.willValidate&&!el.validity.valid);if(invalid?.closest('details'))invalid.closest('details').open=true;
      if(!form.reportValidity()) return;
      const data=new FormData(form),receiptId=selectedId;
      if(form.id==='rr-void-form') {
        if(!ownerAccess())throw new Error('Only the owner can delete a bill.');
        save(next=>voidReceipt(next,receiptId,{reason:data.get('reason'),confirmed:true,operationId:form.dataset.operation}));
        close();refresh();status('Bill deleted · Review in Sales reports');
      } else       if(form.id==='rr-edit-form') {
        const edit=save(next=>editReceipt(next,receiptId,editInputValues(form)));
        refresh();showReceipt(state().receipts.find(row=>row.id===receiptId));status(edit.orderId&&!edit.additionalReceiptId?'Receipt updated · Additional bill is ready for payment':'Receipt updated');
      } else if(form.id==='rr-return-form') {
        const refund=save(next=>recordReceiptReturn(next,{receiptId,quantities:quantities(form),reason:data.get('reason'),notes:data.get('notes'),confirmed:data.has('confirmed'),operationId:form.dataset.operation}));
        refresh();showReturn(refund);status('Return recorded: '+refund.id);
      } else {
        if(!data.has('confirmed')) throw new Error('Confirm that payment has been received.');
        save(next=>collectCredit(next,receiptId,data.get('method'),Math.round(Number(data.get('amount'))*100),form.dataset.operation));
        refresh();showReceipt(state().receipts.find(row=>row.id===receiptId));status('Collection recorded');
      }
    }catch(error){const message=form.querySelector('.form-error');message.textContent=error.message;message.hidden=false;}
  });
  dialog.addEventListener('click',event=>{if(event.target===dialog&&dialog.querySelector('.receipts-modal')){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom) close();}});
  return {render,refresh,showReceipt,setHistory,setRange};
}
