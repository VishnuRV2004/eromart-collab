import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {initialState} from './app/pos.mjs';
import {reportProfit} from './app/reports-model.mjs';
import {profitWaterfall} from './app/reports-chart.mjs';

const bridge=await readFile(new URL('./android/app/src/main/assets/native/bridge.js',import.meta.url),'utf8');
function nativeReports(){
  const sent=[],window={EromartNative:{version:()=>'1',accountServer:()=>'',printRollHtml:(...args)=>sent.push(['roll',...args]),printHtml:(...args)=>sent.push(['page',...args])}};
  window.top=window;
  runInNewContext(bridge,{window,URL:class{static createObjectURL(){}static revokeObjectURL(){}},
    HTMLAnchorElement:class{click(){}},document:{createElement:()=>({}),addEventListener(){}},MutationObserver:class{}});
  return {window,sent};
}

test('report bridge offers roll markup once to the saved printer and retains explicit system fallback',()=>{
  for(const paper of ['58 mm','80 mm']){
    const {window,sent}=nativeReports();let offered;
    window.eromartAndroid.receiptPrinter=job=>{assert.equal(offered,undefined);offered=job;return true;};
    window.eromartAndroid.printReport({page:'<html>report</html>',title:'Products sold',paper,receiptHtml:'<article>all rows</article>'});
    assert.equal(offered.paper,paper);assert.equal(offered.html(),'<article>all rows</article>');
    assert.deepEqual(sent,[],'direct printing must not also open a system print job');
    offered.system();
    assert.deepEqual(sent,[['roll','<html>report</html>','Products sold',paper]]);
  }
});

test('report fallback retains requested roll size and A4 never enters the Bluetooth receipt path',()=>{
  for(const paper of ['58 mm','80 mm','A4']){
    const {window,sent}=nativeReports();let calls=0;
    window.eromartAndroid.receiptPrinter=()=>{calls++;return false;};
    window.eromartAndroid.printReport({page:'<html>report</html>',title:'Sales report',paper,receiptHtml:paper==='A4'?'':'<article>report</article>'});
    assert.equal(calls,paper==='A4'?0:1);
    assert.deepEqual(sent,paper==='A4'?[['page','<html>report</html>','Sales report']]:[['roll','<html>report</html>','Sales report',paper]]);
  }
});

test('profit report preserves refund posting dates, order filters and legacy zero-tax records',()=>{
  const state=initialState([]);
  state.receipts=[{id:'A',total:10000,mode:'Pickup',createdAt:'2026-12-15T10:00:00Z',lines:[{qty:1}]},
    {id:'B',total:6000,tax:0,mode:'Dine-in',createdAt:'2026-12-15T10:00:00Z',lines:[{qty:1}]}];
  state.refunds=[{receiptId:'A',total:2000,createdAt:'2026-12-16T10:00:00Z'}];
  const options={from:'2026-12-15',to:'2026-12-15',type:'Takeaway'};
  assert.equal(reportProfit(state,options).net,10000);
  assert.equal(reportProfit(state,{...options,to:'2026-12-16'}).net,8000);
  assert.equal(reportProfit(state,{...options,from:'2026-12-16',to:'2026-12-16'}).net,-2000);
  assert.equal(reportProfit(state,{...options,type:'All order types'}).net,16000);
  const invalid=reportProfit(state,{...options,from:''});
  assert.deepEqual(invalid,{net:0,foodCost:0,waste:0,expenses:0,profit:0,units:0});
});

test('profit display handles empty activity and net losses with finite plot coordinates',()=>{
  assert.match(profitWaterfall({net:0,foodCost:0,waste:0,expenses:0,profit:0}),/No sales/);
  const loss=profitWaterfall({net:1000,foodCost:1200,waste:100,expenses:100,profit:-400});
  assert.match(loss,/Net loss/);assert.doesNotMatch(loss,/NaN|Infinity/);
  const zeroCosts=profitWaterfall({net:1000,foodCost:0,waste:0,expenses:0,profit:1000});
  assert.doesNotMatch(zeroCosts,/₹-0\.00|−₹0\.00/);
  assert.match(zeroCosts,/₹0\.00/);
});
