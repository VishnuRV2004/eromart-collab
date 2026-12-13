import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saleReceipt, collectionReceipt, kitchenReceipt } from './app/receipt.mjs';

test('receipt formatting preserves the saved sale, split cash change, credit balance and Unicode names without allowing markup',()=>{
  const receipt={id:'E00123',createdAt:'2026-12-13T10:00:00Z',mode:'Dine-in',table:'T01',
    customerName:'Anu <img src=x onerror=alert(1)>',customerPhone:'9000012345',
    lines:[{name:'குண்டு உளுந்து',price:14000,qty:2,hsn:'0713'},{name:'മലയാളം & తెలుగు',price:4500,qty:1}],
    subtotal:32500,discount:500,tax:1600,total:33600,method:'Split',change:400,
    tenders:[{method:'Cash',amount:9600},{method:'UPI',amount:24000}]};
  const saved=structuredClone(receipt);
  const html=saleReceipt(receipt,{name:'Bakery & Kitchen',hsn:true},{copy:true,refunded:5000});
  assert.ok(html.includes('குண்டு உளுந்து'));
  assert.ok(html.includes('മലയാളം &amp; తెలుగు'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('HSN 0713'));
  assert.ok(html.includes('2 × ₹140.00'));
  assert.match(html,/Total<\/span><strong>₹336\.00/);
  assert.match(html,/Cash received<\/span><strong>₹100\.00/);
  assert.match(html,/Change<\/span><strong>₹4\.00/);
  assert.ok(html.includes('Refunds recorded ₹50.00'));
  assert.deepEqual(receipt,saved);
  const credit=saleReceipt({...receipt,method:'Credit',tenders:[{method:'Credit',amount:33600}],change:0},{},{due:12300});
  assert.match(credit,/Current outstanding<\/span><strong>₹123\.00/);
  assert.ok(!credit.includes('Cash received'));
  assert.ok(!credit.includes('HSN'));
});

test('credit collection and kitchen documents retain their own references, quantities and escaped notes',()=>{
  const receipt={id:'E00001',customerName:'Customer',customerPhone:'9000012345'};
  const entry={id:'C-00001',createdAt:'2026-12-13T10:00:00Z',method:'Cash',total:2500};
  const html=collectionReceipt(entry,receipt,{footer:''},7500);
  assert.ok(html.includes('Credit payment receipt'));
  assert.ok(html.includes('C-00001'));
  assert.ok(html.includes('E00001'));
  assert.match(html,/Amount received<\/span><strong>₹25\.00/);
  assert.match(html,/Current outstanding<\/span><strong>₹75\.00/);
  assert.ok(!html.includes('Thank you'));
  const ticket=kitchenReceipt({id:'K00001',kind:'Cancellation',mode:'Dine-in',table:'T02',createdAt:entry.createdAt,
    lines:[{name:'Idli',qty:2,cancelled:1}],note:'No onion <script>alert(1)</script>'});
  assert.ok(ticket.includes('Kitchen cancellation'));
  assert.ok(ticket.includes('Ticket</dt>'));
  assert.ok(ticket.includes('1 cancelled'));
  assert.ok(ticket.includes('No onion &lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!ticket.includes('₹'));
});
