import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mobileHome,mobileNavigation,moduleSheet,resolveMobileDock} from './app/mobile-shell.mjs';

const empty={business:'My shop',net:0,collected:0,outstanding:0,receipts:[],pending:[],lowStock:[],payments:[{method:'Cash',total:0},{method:'UPI',total:0},{method:'Card',total:0}],groups:[],from:'2026-12-22',to:'2026-12-22',period:'Today'};

test('a fresh Home has zero balances and no fabricated bills, stock alerts or chart',()=>{
 const html=mobileHome(empty);
 assert.match(html,/<h1>Home<\/h1>/);
 assert.match(html,/Net sales<\/span><strong>₹0.00/);
 assert.match(html,/No bills in this period/);
 assert.doesNotMatch(html,/qb-home-trend|qb-home-alerts|data-action="receipt:/);
 for(const id of ['bill','product','customer','purchase'])assert.ok(html.includes('data-action="home-create:'+id+'"'));
});

test('Home preserves financial values, escapes customer text and does not reorder source bills',()=>{
 const receipts=[{id:'E00001',customerName:'A < B',createdAt:'2026-12-21T09:00:00Z',total:12345,method:'Cash'},{id:'E00002',customerName:'A & B',createdAt:'2026-12-22T09:00:00Z',total:5000,method:'UPI'}];
 const before=structuredClone(receipts);
 const html=mobileHome({...empty,business:'<img src=x>',net:17345,collected:15000,outstanding:2345,receipts});
 assert.match(html,/Net sales<\/span><strong>₹173.45/);
 assert.match(html,/Collected<\/span><strong>₹150.00/);
 assert.match(html,/Credit due · all dates<\/span><strong>₹23.45/);
 assert.ok(html.indexOf('receipt:E00002')<html.indexOf('receipt:E00001'));
 assert.match(html,/A &amp; B/);
 assert.match(html,/A &lt; B/);
 assert.doesNotMatch(html,/<img src=x>/);
 assert.deepEqual(receipts,before);
});

test('Home shortcuts and both navigation menus respect the permitted modules',()=>{
 const modules=['Overview','Register','Receipts'];
 const navigation={Overview:{label:'Home'},Register:{label:'Billing'},Receipts:{label:'Transactions'},Reports:{label:'Reports'},Customers:{label:'Customers'},Menu:{label:'Products'}};
 const home=mobileHome({...empty,modules});
 assert.match(home,/home-create:bill/);
 assert.doesNotMatch(home,/home-create:(product|customer|purchase)|data-page="Reports"/);
 const dock=mobileNavigation({page:'Overview',navigation,modules,business:'My shop'});
 const more=moduleSheet({page:'Overview',navigation,modules,business:'My shop'});
 assert.match(dock,/data-page="Overview"/);
 for(const html of [dock,more]){
  assert.match(html,/quick-logout/);
  assert.doesNotMatch(html,/data-page="(?:Reports|Customers|Menu)"/);
 }
 assert.doesNotMatch(more,/data-page="(?:Overview|Register|Receipts)"/);
});

test('mobile navigation moves permitted modules between dock and More without duplicates',()=>{
 const modules=['Overview','Register','Receipts','Reports','Customers','Stock','Settings'];
 const navigation=Object.fromEntries(modules.map(id=>[id,{label:id}]));
 const saved=['Overview','Customers','Stock','Settings','Reports','Unknown','Customers'];
 const dock=resolveMobileDock(saved,modules);
 assert.deepEqual(dock,['Overview','Customers','Stock','Settings']);
 const nav=mobileNavigation({page:'Customers',navigation,modules,business:'My shop',dock});
 const more=moduleSheet({page:'Customers',navigation,modules,business:'My shop',dock});
 for(const id of dock)assert.match(nav,new RegExp('data-page="'+id+'"'));
 for(const id of ['Register','Receipts','Reports'])assert.match(more,new RegExp('data-page="'+id+'"'));
 for(const id of dock)assert.doesNotMatch(more,new RegExp('data-page="'+id+'"'));
 assert.deepEqual(resolveMobileDock(['Overview','Customers','Stock'],['Overview','Stock']),['Overview','Stock']);
});
