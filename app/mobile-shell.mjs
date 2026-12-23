import {modernIcon} from './ui-icons.mjs';
const E=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const appName='Eromart Quickbill';
export const defaultMobileDock=Object.freeze(['Overview','Register','Receipts','Reports']);
export function resolveMobileDock(saved,modules) {
 const available=new Set(modules);
 const choices=Array.isArray(saved)?saved:defaultMobileDock;
 return ['Overview',...choices.filter(id=>id!=='Overview'&&available.has(id))].filter((id,index,all)=>available.has(id)&&all.indexOf(id)===index).slice(0,4);
}
export function mobileNavigation({page,navigation,modules,business,dock}) {
 const nav=(id,dock=false)=>'<button type="button" data-page="'+id+'" aria-label="'+E(navigation[id].label)+'"'+(page===id?' aria-current="page"':'')+'>'+modernIcon(id)+'<span>'+E(dock?({Overview:'Home',Receipts:'Transactions'}[id]||navigation[id].label):navigation[id].label)+'</span></button>';
 const primary=resolveMobileDock(dock,modules);
 return '<aside class="qb-side sidebar"><button type="button" class="qb-side-brand" data-page="Overview" aria-label="Eromart Quickbill home"><img src="/eromart-official-logo.png" alt="Eromart"><strong>Quickbill</strong></button><div class="qb-shop-name">'+E(business)+'</div><nav aria-label="Workspace" id="sidebar-modules">'+modules.map(id=>nav(id)).join('')+'<button type="button" class="qb-logout" data-action="quick-logout">'+modernIcon('logout')+'<span>Log out</span></button></nav></aside><nav class="qb-dock" aria-label="Primary navigation" style="--qb-dock-count:'+(primary.length+1)+'">'+primary.map(id=>nav(id,true)).join('')+'<button type="button" data-action="mobile-modules" aria-label="More modules"'+(!primary.includes(page)?' aria-current="page"':'')+'>'+modernIcon('more')+'<span>More</span></button></nav>';
}
export function moduleSheet({page,navigation,modules,business,dock}) {
 const primary=new Set(resolveMobileDock(dock,modules));
 return '<header class="qb-module-heading"><div><span class="qb-overline">EROMART QUICKBILL</span><h2 id="dialog-title">More modules</h2><p>'+E(business)+'</p></div><button type="button" class="qb-sheet-close" data-action="close" aria-label="Close modules">'+modernIcon('close')+'</button></header><nav class="qb-module-list" aria-label="More modules">'+modules.filter(id=>!primary.has(id)).map(id=>'<button type="button" data-page="'+id+'"'+(id===page?' aria-current="page"':'')+'>'+modernIcon(id)+'<span>'+E(navigation[id].label)+'</span><span aria-hidden="true">›</span></button>').join('')+'<button type="button" class="qb-logout" data-action="quick-logout">'+modernIcon('logout')+'<span>Log out</span><span aria-hidden="true">›</span></button></nav>';
}
const money=value=>'₹'+(value/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
export const homeActions=Object.freeze([
 Object.freeze({id:'bill',label:'New bill',page:'Register',icon:'receipt-plus'}),
 Object.freeze({id:'product',label:'Add product',page:'Menu',host:'#products-workspace',trigger:'[data-act="product"][data-id=""]',icon:'package-plus'}),
 Object.freeze({id:'customer',label:'Add customer',page:'Customers',host:'#customers-workspace',trigger:'[data-act="add"]',icon:'user-round-plus'}),
 Object.freeze({id:'purchase',label:'Add purchase',page:'Purchases',host:'#stock-workspace',trigger:'[data-act="simplePurchase"]',icon:'shopping-bag'})
]);
export function mobileHome({business,net,collected,outstanding,receipts,pending,lowStock,payments,groups,from,to,period,modules}) {
 receipts=receipts.filter(row=>!row.deletedAt);
 groups=groups.map(group=>({...group,rows:group.rows.filter(row=>!row.deletedAt)}));
 const allowed=id=>!modules||modules.includes(id);
 const step=Math.max(1,Math.ceil(groups.length/7)),chartGroups=[];
 for(let i=0;i<groups.length;i+=step)chartGroups.push({name:groups[i].name,rows:groups.slice(i,i+step).flatMap(group=>group.rows)});
 const max=Math.max(1,...chartGroups.map(g=>g.rows.reduce((n,r)=>n+r.total,0)));
 const chart=chartGroups.map(g=>{
  const total=g.rows.reduce((n,r)=>n+r.total,0);
  return '<div><span class="qb-bar-value">'+(total?'₹'+Intl.NumberFormat('en-IN',{notation:total>=100000?'compact':'standard',maximumFractionDigits:total>=100000?1:0}).format(total/100):'')+'</span><i style="height:'+Math.max(2,total/max*70)+'px;background:'+(total===max?'#18365f':'#3b8b76')+'" title="'+E(g.name)+': '+money(total)+'"></i><small>'+E(g.name)+'</small></div>';
 }).join('');
 const recent=receipts.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,4);
 const dateLabel=value=>new Date(value+'T12:00:00').toLocaleDateString((globalThis.document?.documentElement?.lang||"en-IN"),{day:'numeric',month:'short'});
 const rangeLabel=dateLabel(from)+(from===to?'':' – '+dateLabel(to));
 const shortcuts=homeActions.filter(action=>allowed(action.page)).map(action=>'<button type="button" data-action="home-create:'+action.id+'"'+(action.id==='bill'?' class="qb-home-primary"':'')+'><span class="qb-shortcut-icon">'+modernIcon(action.icon)+'</span><span>'+action.label+'</span></button>').join('');
 const recentRows=recent.map(r=>'<button type="button" data-action="receipt:'+E(r.id)+'"><span class="qb-home-receipt-icon">'+modernIcon('receipt')+'</span><span class="qb-home-bill-person"><b>'+E(r.customerName||'Walk-in customer')+'</b><small>'+E(r.id)+' · '+new Date(r.createdAt).toLocaleDateString((globalThis.document?.documentElement?.lang||"en-IN"),{day:'numeric',month:'short'})+'</small></span><span class="qb-home-bill-amount"><strong>'+money(r.total)+'</strong><small>'+E(r.method)+'</small></span></button>').join('');
 return '<div class="qb-home">'+
  '<header class="qb-home-top"><div class="qb-home-brand"><img src="/eromart-official-logo.png" alt="Eromart"><span class="qb-home-divider"></span><span class="qb-home-name">Quickbill<span>Simple billing. Every day.</span></span></div>'+(allowed('Settings')?'<button type="button" data-page="Settings" aria-label="Shop settings">'+modernIcon('settings')+'</button>':'')+'</header>'+
  '<div class="qb-home-title"><div><h1>Home</h1><p>'+E(business)+'</p></div><span class="qb-home-local"><i></i> Local register</span></div>'+
  '<section class="qb-home-shortcuts" aria-labelledby="qb-shortcuts-title"><h2 id="qb-shortcuts-title">Quick actions</h2><div>'+shortcuts+'</div></section>'+
  '<section class="qb-home-summary" aria-labelledby="qb-summary-title"><div class="qb-home-section-title"><h2 id="qb-summary-title">Sales overview</h2>'+(allowed('Reports')?'<button type="button" data-page="Reports">Reports '+modernIcon('chevron')+'</button>':'')+'</div>'+
  '<div class="qb-periods" role="group" aria-label="Sales period">'+['Today','Yesterday','7 days'].map(value=>'<button type="button" data-period="'+value+'" aria-pressed="'+(value===period)+'">'+value+'</button>').join('')+'</div>'+
  '<details class="qb-custom-dates"><summary><span>'+E(rangeLabel)+'</span><span>Change dates</span></summary><div><label>From<input type="date" name="from" value="'+E(from)+'" aria-label="From date"></label><label>To<input type="date" name="to" value="'+E(to)+'" aria-label="To date"></label></div></details>'+
  '<div class="qb-home-net"><span>Net sales</span><strong>'+money(net)+'</strong></div><div class="qb-home-numbers"><div><span>Bills</span><strong>'+receipts.length+'</strong></div><div><span>Collected</span><strong>'+money(collected)+'</strong></div><div><span title="Outstanding balance across all dates">Credit due · all dates</span><strong>'+money(outstanding)+'</strong></div></div>'+
  '<details class="qb-home-payment-detail"><summary>Payment breakdown '+modernIcon('chevron')+'</summary><div>'+payments.filter(p=>p.total||['Cash','UPI','Card'].includes(p.method)).map(p=>'<div><span>'+E(p.method)+'</span><b>'+money(p.total)+'</b></div>').join('')+'</div></details></section>'+
  (pending.length||lowStock.length?'<div class="qb-home-alerts">'+(pending.length&&allowed('Register')?'<button type="button" data-page="Register">'+modernIcon('clock')+'<span>'+pending.length+' open '+(pending.length===1?'bill':'bills')+'</span><span aria-hidden="true">›</span></button>':'')+(lowStock.length&&allowed('Stock')?'<button type="button" data-action="home-low-stock">'+modernIcon('alert')+'<span>'+lowStock.length+' low-stock '+(lowStock.length===1?'item':'items')+'</span><span aria-hidden="true">›</span></button>':'')+'</div>':'')+
  '<div class="qb-home-lower"><section class="qb-home-recent"><div class="qb-home-section-title"><h2>Recent bills</h2>'+(allowed('Receipts')?'<button type="button" data-action="home-bills">View all '+modernIcon('chevron')+'</button>':'')+'</div><div>'+ (recentRows||'<div class="qb-home-empty">'+modernIcon('receipt')+'<p>No bills in this period</p><span>Your completed bills will appear here.</span></div>')+'</div></section>'+
  (receipts.length?'<section class="qb-home-trend"><div class="qb-home-section-title"><h2>Sales trend</h2><span>'+E(rangeLabel)+'</span></div><div class="qb-sales-bars" role="img" aria-label="Billed sales by time period">'+chart+'</div></section>':'')+'</div></div>';
}
