import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readdir,readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {blankPaper,connectReceiptPrinting,escposJob,packBits,printTiming,savePrinter,savedPrinter,trimBlankRows} from './app/bluetooth-printer.mjs';

const pixels=(width,height,black)=>{
  const data=new Uint8ClampedArray(width*height*4).fill(255);
  for(const [x,y] of black)data.fill(0,(y*width+x)*4,(y*width+x)*4+3);
  return {data,width,height};
};
const memory=()=>{const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};};

test('pictures pack left to right with 1 as black, and blank paper around them is dropped',()=>{
  const packed=packBits(pixels(16,4,[[0,1],[9,2]]));
  assert.deepEqual([...packed.bits],[0,0,128,0,0,64,0,0]);
  const trimmed=trimBlankRows(packed);
  assert.equal(trimmed.rows,2);
  assert.deepEqual([...trimmed.bits],[128,0,0,64]);
  assert.equal(trimBlankRows(packBits(pixels(8,3,[]))).rows,0);
  assert.equal(packBits({data:new Uint8ClampedArray(32),width:8,height:1}).bits[0],0,'transparent prints white');
});

test('a grey logo is dithered instead of turning solid',()=>{
  const data=new Uint8ClampedArray(64*64*4).fill(128);for(let i=3;i<data.length;i+=4)data[i]=255;
  const black=packBits({data,width:64,height:64},{dither:true}).bits.reduce((n,byte)=>n+byte.toString(2).replaceAll('0','').length,0);
  assert.ok(black>64*64*.4&&black<64*64*.6,String(black));
});

test('print jobs reset the printer, split long receipts and cut only when asked',()=>{
  const picture={bits:new Uint8Array(48*300).fill(1),stride:48,rows:300};
  const job=escposJob([picture]);
  assert.deepEqual([...job.subarray(0,10)],[0x1b,0x40,0x1d,0x76,0x30,0,48,0,128,0]);
  assert.equal(job.length,2+3*8+48*300);
  const last=2+2*(8+48*128);
  assert.deepEqual([...job.subarray(last,last+8)],[0x1d,0x76,0x30,0,48,0,44,0]);
  assert.deepEqual([...escposJob([picture],{cut:true}).subarray(-4)],[0x1d,0x56,0x42,0]);
});

test('the saved printer survives reloads and damaged settings are ignored',()=>{
  const storage=memory();
  assert.equal(savedPrinter(storage),null);
  savePrinter({address:'00:11:22:33:44:55',name:'POS-58',width:'80 mm',feed:'35 mm',cut:true},storage);
  assert.deepEqual(savedPrinter(storage),{address:'00:11:22:33:44:55',name:'POS-58',width:'80 mm',feed:'35 mm',cut:true});
  storage.setItem('eromart.bluetooth.printer','{"address":"A","width":"toString"}');
  assert.deepEqual(savedPrinter(storage),{address:'A',name:'A',width:'58 mm',feed:'25 mm',cut:false});
  storage.setItem('eromart.bluetooth.printer','{');
  assert.equal(savedPrinter(storage),null);
  savePrinter(null,storage);
  assert.equal(savedPrinter(storage),null);
});

test('without a saved printer, or on A4, printing stays with Android',t=>{
  const storage=memory(),android={printer:{}};
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true});
  t.after(()=>before?Object.defineProperty(globalThis,'localStorage',before):delete globalThis.localStorage);
  connectReceiptPrinting(android,()=>{});
  assert.equal(android.receiptPrinter({paper:'58 mm'}),false);
  savePrinter({address:'A',name:'A',width:'58 mm',cut:false},storage);
  assert.equal(android.receiptPrinter({paper:'A4'}),false);
  assert.equal(android.receiptPrinter({paper:undefined}),false);
  const browser={};connectReceiptPrinting(browser,()=>{});
  assert.equal(browser.receiptPrinter,undefined);
});

test('long receipts keep the printer connected until a slow one can finish',()=>{
  const seconds=(rows,stride)=>{
    const {pauseMs,printMs}=printTiming([{rows:100,stride},{rows:rows-100,stride}]);
    return {sending:Math.ceil(rows*stride/1024)*pauseMs/1000,connected:printMs/1000,paper:rows/8};
  };
  for(const stride of [48,72]){
    const bill=seconds(4223,stride);
    assert.ok(bill.paper/bill.sending<=61,'never sent faster than about 60 mm a second');
    assert.ok(bill.paper/bill.connected<=40.1,'a printer at 40 mm a second finishes in time');
  }
});

const bridge=await readFile(new URL('./android/app/src/main/assets/native/bridge.js',import.meta.url),'utf8');

test('the bridge passes the timing to Android and returns its answer',async()=>{
  const sent=[],window={EromartNative:{version:()=>'1',accountServer:()=>'https://accounts.quickbill.test',printBytes:(...job)=>sent.push(job)}};
  window.top=window;
  runInNewContext(bridge,{window,URL:class{static createObjectURL(){}static revokeObjectURL(){}},
    HTMLAnchorElement:class{click(){}},document:{createElement:()=>({}),addEventListener(){}},MutationObserver:class{}});
  const answer=window.eromartAndroid.printer.print('A','data',{pauseMs:45,printMs:9000});
  assert.equal(window.eromartAndroid.accountServer,'https://accounts.quickbill.test');
  assert.deepEqual(sent,[['1','A','data',45,9000]]);
  window.eromartAndroid.printerDone('1','connect');
  assert.equal(await answer,'connect');
});

test('an unpaid bill can still use the Android print screen after its hidden frame is gone',()=>{
  let offered;const printed=[];
  const top={EromartNative:{printHtml:(...page)=>printed.push(page)},eromartAndroid:{receiptPrinter:job=>{offered=job;return true;}}};
  let removed=false;
  const window={top,frameElement:{dataset:{receiptPaper:'58 mm'}},dispatchEvent(){},
    EromartNative:{printHtml(){assert.ok(!removed,'the removed frame cannot reach Android');}}};
  runInNewContext(bridge,{window,Event,setTimeout:()=>{},
    document:{title:'Unpaid bill',body:{innerHTML:'<p>Bill</p>'},documentElement:{outerHTML:'<html>Bill</html>'}}});
  window.print();removed=true;
  assert.equal(offered.html(),'<p>Bill</p>');
  offered.system();
  assert.deepEqual(printed,[['<!doctype html><html>Bill</html>','Unpaid bill']]);
});

test('every page that fills the printout says which paper it is for',async()=>{
  const app=new URL('./app/',import.meta.url);
  for(const name of (await readdir(app)).filter(file=>file.endsWith('.mjs'))){
    const source=await readFile(new URL(name,app),'utf8');
    for(const [line] of source.matchAll(/^.*#printout'\).*$/gm)){
      if(!/innerHTML=/.test(line))continue;
      assert.match(line,/dataset\.paper=/,name+' prints without setting the paper, so the last receipt decides it');
    }
  }
});

test('unpaid bills print from a loaded page, the only kind of frame Android can reach',async()=>{
  const source=await readFile(new URL('./app/app.mjs',import.meta.url),'utf8');
  const body=source.slice(source.indexOf('function printUnpaidBilling'),source.indexOf('function viewReceipt'));
  assert.match(body,/frame\.srcdoc=/);
  assert.match(body,/frame\.onload=/);
  assert.doesNotMatch(body,/doc\.write/);
});

test('blank paper carries the last line past the tear edge, whatever the printer does with line feeds',()=>{
  const paper=blankPaper(72,'25 mm');
  assert.equal(paper.rows,200);
  assert.equal(paper.bits.length,72*200);
  assert.ok(paper.bits.every(byte=>byte===0));
  assert.equal(blankPaper(48,undefined).rows,200,'printers saved before this setting get the default');
  assert.equal(blankPaper(48,'5 mm').rows,40);
});
