import assert from 'node:assert/strict';
import {test} from 'node:test';
import {connectReceiptPrinting,escposJob,packBits,savePrinter,savedPrinter,trimBlankRows} from './app/bluetooth-printer.mjs';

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
  assert.deepEqual([...job.subarray(-3)],[0x1b,0x64,4]);
  assert.equal(job.length,2+3*8+48*300+3);
  const last=2+2*(8+48*128);
  assert.deepEqual([...job.subarray(last,last+8)],[0x1d,0x76,0x30,0,48,0,44,0]);
  assert.deepEqual([...escposJob([picture],{cut:true}).subarray(-4)],[0x1d,0x56,0x42,0]);
});

test('the saved printer survives reloads and damaged settings are ignored',()=>{
  const storage=memory();
  assert.equal(savedPrinter(storage),null);
  savePrinter({address:'00:11:22:33:44:55',name:'POS-58',width:'80 mm',cut:true},storage);
  assert.deepEqual(savedPrinter(storage),{address:'00:11:22:33:44:55',name:'POS-58',width:'80 mm',cut:true});
  storage.setItem('eromart.bluetooth.printer','{"address":"A","width":"toString"}');
  assert.deepEqual(savedPrinter(storage),{address:'A',name:'A',width:'58 mm',cut:false});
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
