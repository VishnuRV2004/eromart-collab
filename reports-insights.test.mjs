import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activityGrid,profitBridge,salesSeries,shareChart} from './app/reports-insights.mjs';

test('sales chart counts sales and returns on their posting dates across both interval types',()=>{
  const documents = [
    {kind:'Sale',total:12500,date:'2026-12-14',createdAt:new Date(2026,11,14,9).toISOString()},
    {kind:'Refund',total:-2500,date:'2026-12-14',createdAt:new Date(2026,11,14,14).toISOString()},
    {kind:'Sale',total:6000,date:'2026-12-15',createdAt:new Date(2026,11,15,14).toISOString()},
  ];
  const hours=salesSeries(documents,{from:'2026-12-14',to:'2026-12-14'});
  assert.equal(hours[2].net,12500);
  assert.equal(hours[3].net,-2500);
  assert.equal(hours.reduce((sum,p)=>sum+p.net,0),10000);
  assert.equal(hours.reduce((sum,p)=>sum+p.bills,0),1);
  assert.equal(hours.reduce((sum,p)=>sum+p.refunds,0),1);
  const days=salesSeries(documents,{from:'2026-12-14',to:'2026-12-15'});
  assert.deepEqual(days.map(day=>day.net),[10000,6000]);
});

test('bill activity omits deleted records and the profit bridge retains losses',()=>{
  const createdAt=new Date(2026,11,14,9).toISOString();
  const grid=activityGrid([{createdAt},{createdAt,deletedAt:createdAt}]);
  assert.equal(grid[0][2],1);
  assert.equal(grid.flat().reduce((sum,count)=>sum+count,0),1);
  const steps=profitBridge({net:10000,foodCost:7000,waste:500,expenses:3000,profit:-500});
  assert.deepEqual(steps.map(step=>step.to),[10000,3000,2500,-500,-500]);
  assert.equal(steps.at(-1).label,'Net loss');
});

test('payment share shows negative amounts separately and escapes labels',()=>{
  const chart=shareChart([{name:'Cash',amount:6000},{name:'UPI',amount:4000},{name:'<Card>',amount:-500}],
    {label:'Payment mix',ring:true,net:9500});
  assert.match(chart,/60%/);
  assert.match(chart,/40%/);
  assert.match(chart,/&lt;Card&gt;/);
  assert.match(chart,/positive net collections/);
});
