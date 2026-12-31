import {upiQrSvg} from './upi-qr.mjs';
// Prints receipts straight to a paired Bluetooth thermal printer. Only the Android app can reach
// one, through window.eromartAndroid.printer (see android/app/src/main/assets/native/bridge.js).
//
// Receipts are sent as pictures. Low-cost printers have no ₹ sign and no Indian scripts in their
// built-in fonts, so sending text would garble them.

export const printerWidths={'58 mm':384,'80 mm':576}; // Printable dots at 203 dpi.
// Paper to feed after a receipt. The tear edge is 10 to 15 mm past the print head on portable printers,
// so anything shorter tears through the last lines.
export const paperFeeds={'5 mm':5,'15 mm':15,'25 mm':25,'35 mm':35};
const defaultFeed='25 mm',dotsPerMm=8;
const storageKey='eromart.bluetooth.printer';
const scale=2; // Printer dots per CSS pixel, so 12px text prints 3 mm tall.
const bandRows=128;

/** The printer belongs to this phone, so it is not part of register data or its backups. */
export function savedPrinter(storage=globalThis.localStorage) {
  try{
    const saved=JSON.parse(storage.getItem(storageKey));
    if(!saved||typeof saved.address!=='string'||!saved.address)return null;
    return {address:saved.address,name:String(saved.name||saved.address),
      width:Object.hasOwn(printerWidths,saved.width)?saved.width:'58 mm',
      feed:Object.hasOwn(paperFeeds,saved.feed)?saved.feed:defaultFeed,cut:saved.cut===true};
  }catch{return null;}
}
export function savePrinter(printer,storage=globalThis.localStorage) {
  if(printer)storage.setItem(storageKey,JSON.stringify(printer));
  else storage.removeItem(storageKey);
}

/** Packs RGBA pixels into rows of bits, most significant bit first, where 1 prints black. */
export function packBits({data,width,height},{dither=false}={}) {
  const stride=Math.ceil(width/8),bits=new Uint8Array(stride*height),light=new Float32Array(width*height);
  for(let i=0;i<light.length;i++){
    const alpha=data[i*4+3]/255;
    light[i]=255-alpha*(255-(data[i*4]*.299+data[i*4+1]*.587+data[i*4+2]*.114));
  }
  for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
    const black=light[i]<128;
    if(black)bits[y*stride+(x>>3)]|=128>>(x&7);
    if(!dither)continue;
    const error=(light[i]-(black?0:255))/16;
    if(x+1<width)light[i+1]+=error*7;
    if(y+1<height){
      if(x)light[i+width-1]+=error*3;
      light[i+width]+=error*5;
      if(x+1<width)light[i+width+1]+=error;
    }
  }
  return {bits,stride,rows:height};
}

export function trimBlankRows({bits,stride}) {
  let first=0,last=bits.length;
  while(first<last&&!bits[first])first++;
  while(last>first&&!bits[last-1])last--;
  const from=Math.floor(first/stride),to=Math.ceil(last/stride);
  return {bits:bits.slice(from*stride,to*stride),stride,rows:to-from};
}

/** Blank rows that move the receipt past the tear edge. Line-feed commands vary between printers. */
export const blankPaper=(stride,feed)=>{
  const rows=(paperFeeds[feed]??paperFeeds[defaultFeed])*dotsPerMm;
  return {bits:new Uint8Array(stride*rows),stride,rows};
};

/** Builds the ESC/POS bytes for a list of pictures. */
export function escposJob(pictures,{cut=false}={}) {
  const parts=[Uint8Array.of(0x1b,0x40)]; // Reset
  for(const {bits,stride,rows} of pictures){
    for(let y=0;y<rows;y+=bandRows){
      const count=Math.min(bandRows,rows-y);
      parts.push(Uint8Array.of(0x1d,0x76,0x30,0,stride&255,stride>>8,count&255,count>>8),bits.subarray(y*stride,(y+count)*stride));
    }
  }
  if(cut)parts.push(Uint8Array.of(0x1d,0x56,0x42,0));
  const job=new Uint8Array(parts.reduce((size,part)=>size+part.length,0));
  let offset=0;
  for(const part of parts){job.set(part,offset);offset+=part.length;}
  return job;
}

/**
 * How long BluetoothPrinter.kt waits after each kilobyte, and the least time it stays connected.
 * Data goes out at 60 mm of paper a second. Slower printers fall behind, so the connection is held
 * long enough for one that prints 40 mm a second to take the whole receipt.
 */
export function printTiming(pictures) {
  const rows=pictures.reduce((sum,picture)=>sum+picture.rows,0),stride=pictures[0].stride;
  return {pauseMs:Math.ceil(1024/stride/(60*8)*1000),printMs:Math.ceil(rows/(40*8)*1000)};
}

// Thermal paper has no grey, so everything here is solid black. Heat spreads each dot a little, so text is
// spaced out to keep the dot of an i, and the bars of ₹, from filling in.
const styles=`
*{box-sizing:border-box}
.slip{margin:0;padding:0 1px;background:#fff;color:#000;font:500 12px/1.4 Roboto,"Noto Sans","Segoe UI",Arial,sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;text-align:left;letter-spacing:.25px}
.wide{font-size:13px}
.slip>*{max-width:none!important}
.slip button,.slip .no-print{display:none}
b,strong,th,h1,h2,h3,dd{font-weight:700}
small{font-size:11px}
h1,h2{font-size:18px;line-height:1.2;margin:0 0 4px}
h3{font-size:13px;margin:4px 0}
p{margin:4px 0;white-space:pre-line}
hr,.paperrule,.divider{border:0;border-top:1px solid #000;margin:7px 0;height:0}
table{width:100%;border-collapse:collapse;margin:6px 0}
th,td{padding:4px 0;text-align:left;vertical-align:top;border-bottom:1px dashed #000}
th{font-size:11px;border-top:1px solid #000;border-bottom:1px solid #000}
th+th,td+td{padding-left:5px;white-space:nowrap}
th:last-child,td:last-child{text-align:right}
td small{display:block}
/* Estimates have four columns, too many for 58 mm paper, so the item gets a line of its own there. */
.narrow tr:has(>:nth-child(4)){display:grid;grid-template-columns:1fr 2fr 2fr;border-bottom:1px dashed #000;padding:4px 0}
.narrow thead tr:has(>:nth-child(4)){border-top:1px solid #000;border-bottom:1px solid #000}
.narrow tr:has(>:nth-child(4))>*{border:0;padding:0;text-align:right}
.narrow tr:has(>:nth-child(4))>:first-child{grid-column:1/-1;text-align:left}
.narrow tr:has(>:nth-child(4))>:nth-child(2){text-align:left}
.narrow :is(table,thead,tbody):has(tr>:nth-child(4)){display:block}
dl{margin:6px 0}
dl>div,.row,.receipt-row,.receipt-document,.paperline,.summaryrow{display:flex;justify-content:space-between;align-items:baseline;gap:2px 8px;margin:3px 0}
dt{flex:none}
dd{margin:0;text-align:right}
.row>:last-child,.receipt-row>strong,.paperline>:nth-child(2),.summaryrow>:last-child{text-align:right;flex:none;max-width:70%}
.receipt-business,.papercenter,.paperend,.receipt-footer,.slip .paper>h2,.settings-print>h3,.settings-print>p{text-align:center;white-space:pre-line}
.receipt-business{border-bottom:1px solid #000;padding-bottom:5px}
.receipt-item-name,.receipt-item-detail,.receipt-hsn,.receipt-contact,.receipt-refunds>span{display:block}
.receipt-item-detail,.receipt-item-count{font-size:11px}
.receipt-contact,.receipt-hsn{font-weight:500}
.receipt-grand-total,.papertotal,.total{border-top:2px solid #000;border-bottom:2px solid #000;padding:5px 0;margin:6px 0;font-size:17px;font-weight:700}
.receipt-footer,.paperend,.receipt-refunds,.receipt-note{border-top:1px dashed #000;padding-top:6px;margin-top:8px}
.receipt-kitchen td{font-size:15px}
.receipt-kitchen td:last-child{font-size:20px;font-weight:700}
.report-slip-part h2{font-size:14px;border-bottom:1px solid #000;padding:4px 0}
.report-print-row{border-bottom:1px dashed #000;padding:3px 0}
.report-print-row div{display:flex;justify-content:space-between;gap:5px}
.report-print-row div>*{min-width:0}
.report-print-row span{text-align:right}
.report-print-row small{display:block}
`;

const image=source=>new Promise((resolve,reject)=>{
  const picture=new Image();
  picture.onload=()=>resolve(picture);
  picture.onerror=()=>reject(new Error('The receipt could not be prepared for printing.'));
  picture.src=source;
});
function canvas(width,height) {
  const node=document.createElement('canvas');node.width=width;node.height=height;
  const context=node.getContext('2d',{willReadFrequently:true});
  context.fillStyle='#fff';context.fillRect(0,0,width,height);
  return context;
}

async function logoPicture(source,dots) {
  const logo=await image(source);
  const ratio=Math.min(dots*.7/logo.naturalWidth,168/logo.naturalHeight);
  const width=Math.max(1,Math.round(logo.naturalWidth*ratio)),height=Math.max(1,Math.round(logo.naturalHeight*ratio));
  const context=canvas(dots,height+12);
  context.drawImage(logo,Math.round((dots-width)/2),0,width,height);
  return packBits(context.getImageData(0,0,dots,height+12),{dither:true});
}

/** Draws receipt markup at the printer's width and returns the pictures to print. */
export async function receiptPictures(html,dots) {
  const slip=new DOMParser().parseFromString('<div class="slip"></div>','text/html').body.firstChild;
  // XML, which the picture below is made of, allows neither control characters nor broken emoji.
  slip.innerHTML=html.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/\p{Surrogate}/gu,'\ufffd');
  if(dots<=printerWidths['58 mm'])slip.classList.add('narrow');
  else slip.classList.add('wide');
  const pictures=[],logo=slip.querySelector('img.receipt-logo')?.getAttribute('src');
  slip.querySelectorAll('img,script,style,link,iframe,svg').forEach(node=>node.remove());
  // Recreate trusted, local QR paths after removing arbitrary SVG from receipt HTML.
  for(const code of slip.querySelectorAll('[data-upi-qr]'))code.innerHTML=upiQrSvg(code.dataset.upiQr,150);
  if(logo?.startsWith('data:image/png;'))pictures.push(await logoPicture(logo,dots).catch(()=>null));

  const width=dots/scale,host=document.createElement('div'),root=host.attachShadow({mode:'open'});
  host.style.cssText='all:initial;position:fixed;left:-10000px;top:0;visibility:hidden;width:'+width+'px';
  root.innerHTML='<style>'+styles+'</style>';
  root.append(document.importNode(slip,true));
  document.body.append(host);
  // Room to spare: the phone's text-size setting can change this measurement but not the picture.
  const height=Math.ceil(host.getBoundingClientRect().height*1.5)+80;
  host.remove();

  const markup='<svg xmlns="http://www.w3.org/2000/svg" width="'+dots+'" height="'+height*scale+'" viewBox="0 0 '+width+' '+height+'">'+
    '<foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>'+styles.replaceAll('>','&gt;')+'</style>'+
    new XMLSerializer().serializeToString(slip)+'</div></foreignObject></svg>';
  const page=await image('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(markup));
  const slices=[],step=2048;
  for(let y=0;y<height*scale;y+=step){
    const rows=Math.min(step,height*scale-y),context=canvas(dots,rows);
    context.drawImage(page,0,-y);
    slices.push(packBits(context.getImageData(0,0,dots,rows)));
  }
  const stride=slices[0].stride,bits=new Uint8Array(stride*height*scale);
  slices.forEach((slice,index)=>bits.set(slice.bits,index*step*stride));
  const body=trimBlankRows({bits,stride});
  if(!body.rows)throw new Error('The receipt could not be prepared for printing.');
  return [...pictures.filter(Boolean),body];
}

const problems={
  permission:'Allow Nearby devices for Eromart so it can reach the printer.',
  off:'Bluetooth is off. Turn it on and try again.',
  unpaired:'This printer is no longer paired with the phone. Pair it again in Bluetooth settings.',
  connect:'The printer did not answer. Check that it is on, near this phone and not connected to another phone.',
  write:'The connection dropped while printing. Check the paper and printer before printing again.',
};
export const printerProblem=code=>problems[code]??'The receipt could not be printed. Try again.';

function base64(bytes) {
  let text='';
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}

export async function sendReceipt(device,printer,html) {
  const dots=printerWidths[printer.width];
  const report=html.includes('data-report-slip="true"')
    ? new DOMParser().parseFromString(html,'text/html').querySelector('[data-report-slip="true"]')
    : null;
  const parts=report?.children.length ? [...report.children].map(node=>node.outerHTML) : [html];
  const pictures=[];
  for(const part of parts) pictures.push(...await receiptPictures(part,dots));
  pictures.push(blankPaper(pictures[0].stride,printer.feed));
  const problem=await device.print(printer.address,base64(escposJob(pictures,{cut:printer.cut})),printTiming(pictures));
  if(problem)throw new Error(printerProblem(problem));
}

function askAgain(message,{retry,other}) {
  const dialog=document.createElement('dialog');
  dialog.className='printer-problem';
  dialog.setAttribute('aria-labelledby','printer-problem-title');
  dialog.innerHTML='<h2 id="printer-problem-title">Receipt not printed</h2><p role="alert"></p><div class="dialog-actions">'+
    '<button type="button" value="close">Close</button><button type="button" value="other">Other ways to print</button>'+
    '<button type="button" class="primary" value="retry">Try again</button></div>';
  dialog.querySelector('p').textContent=message;
  dialog.addEventListener('close',()=>dialog.remove());
  dialog.addEventListener('click',event=>{
    const choice=event.target.closest('button')?.value;if(!choice)return;
    dialog.close();
    if(choice==='retry')retry();
    if(choice==='other')other();
  });
  document.body.append(dialog);
  dialog.showModal();
}

/**
 * Sends receipts to the saved printer from now on. The bridge offers every print to the handler
 * and opens Android's own print dialog when it returns false: A4 pages, or no saved printer.
 */
export function connectReceiptPrinting(android,status) {
  if(!android?.printer)return;
  const printing=new Set();
  android.receiptPrinter=({html,paper,system})=>{
    if(!Object.hasOwn(printerWidths,paper)||!savedPrinter())return false;
    const start=async markup=>{
      const printer=savedPrinter();
      if(!printer)return system(markup);
      if(printing.has(markup)){status('This receipt is already printing.');return;}
      printing.add(markup);status('Printing…');
      try{await sendReceipt(android.printer,printer,markup);status('Sent to printer.');}
      catch(error){askAgain(error.message,{retry:()=>start(markup),other:()=>system(markup)});}
      finally{printing.delete(markup);}
    };
    // Wait for the interface language to be applied to the receipt before reading it.
    setTimeout(()=>start(html()));
    return true;
  };
}
