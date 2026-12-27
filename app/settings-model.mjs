import {checkGstin,checkRate,saveGst,setTaxOn,saveCategoryTax} from './gst.mjs';
import {categoryNames,categoryMatches} from './categories.mjs';
import {indianMobile} from './mobile-number.mjs';
import {validUpiId,checkoutUpiRequest,upiAmountMarkup} from './upi-qr.mjs';

export const settingsLanguages=[['en','English'],['ta','தமிழ்'],['hi','हिन्दी'],['te','తెలుగు'],['kn','ಕನ್ನಡ'],['ml','മലയാളം'],['bn','বাংলা'],['gu','ગુજરાતી']];
export const settingsSections=[['Register',[['General','globe','Register language'],['GST & tax','receipt','Tax configuration'],['Receipt printing','printer','Receipt layout'],['Cashier login','lock','Staff access']]],['System',[['Backup & restore','download','Local data'],['Owner sync','cloud','Connection'],['Desktop app','monitor','Installation']]]];
export const paperSizes=['58 mm','80 mm','A4'];
const clean=(value,max,required=false)=>{if(typeof value!=='string'||value.length>max||required&&!value.trim())throw Error('Enter valid text'+(required?' in every required field.':'.'));return value.trim();};
const rate=value=>{const s=String(value??'').trim();if(s&&!/^\d+(?:\.\d{1,2})?$/.test(s))throw Error('Enter a tax rate from 0 to 100 with up to two decimal places.');return checkRate(s);};

export function settingsSnapshot(state,language='en') {
  const receipt=state.receiptSettings??{},categoryTax=Object.create(null),categories=categoryNames(state);
  for(const category of categories) {
    const products=state.menu.filter(item=>categoryMatches(item.category,category));
    const rates=new Set(products.map(item=>item.taxBasisPoints)),codes=new Set(products.map(item=>item.hsn??''));
    categoryTax[category]={rate:rates.size===1&&[...rates][0]!==undefined?[...rates][0]/100:null,hsn:codes.size===1?[...codes][0]:'',mixed:rates.size>1||codes.size>1};
  }
  return {language:settingsLanguages.some(([code])=>code===state.registerPreferences?.language)?state.registerPreferences.language:language,taxOn:!state.taxOff,rate:state.taxBasisPoints/100,
    gstin:state.gst?.gstin??'',fssai:state.gst?.fssai??'',categoryTax,categories,business:receipt.name??'Eromart POS',
    address:receipt.address??'',footer:receipt.footer??'Thank you! Visit again.',paper:receipt.paper??'80 mm',showHsn:Boolean(receipt.hsn),
    upiId:receipt.upiId??'',showUpiQr:receipt.showUpiQr!==false,mobile:receipt.mobile??'',showMobile:Boolean(receipt.showMobile),
    receiptFssai:receipt.fssai??state.gst?.fssai??'',showFssai:Boolean(receipt.showFssai),
    showPayments:receipt.showPayments??state.subscription?.plan!=='quick-bill',showBillNumber:receipt.showBillNumber!==false,
    manager:state.staff?.find(row=>row.role==='Manager'&&row.active)?.name??'',login:Boolean(state.staff?.length),
    server:state.sync?.server??'',expiry:state.kitchen.expiryAlertDays??3};
}
export function saveRegisterLanguage(state,code) {
  if(!settingsLanguages.some(([value])=>value===code))throw Error('Choose a supported register language.');
  state.registerPreferences={...state.registerPreferences,language:code};return code;
}
export function saveTaxSettings(state,fields) {
  if(typeof fields.taxOn!=='boolean'||rate(fields.rate)===undefined)throw Error('Enter the shop tax rate and tax switch.');
  const gstin=checkGstin(fields.gstin),fssai=String(fields.fssai??'').trim();
  if(fssai&&!/^\d{14}$/.test(fssai))throw Error('FSSAI number must contain 14 digits.');
  saveGst(state,{rate:fields.rate,gstin,fssai});setTaxOn(state,fields.taxOn);
}
export function saveSettingsCategory(state,{category,rate:input,hsn}) {
  if(typeof category!=='string'||!categoryNames(state).some(name=>categoryMatches(name,category)))throw Error('Choose a product category.');
  rate(input);const code=clean(hsn,8);
  if(code&&!/^\d{4,8}$/.test(code))throw Error('Enter a 4–8 digit HSN code.');
  const count=saveCategoryTax(state,category,input,code);
  if(!code)for(const item of state.menu.filter(item=>categoryMatches(item.category,category)))delete item.hsn;
  return count;
}
export function saveReceiptSettings(state,fields) {
  const name=clean(fields.business,100,true),address=clean(fields.address,300),footer=clean(fields.footer,200);
  if(!paperSizes.includes(fields.paper)||typeof fields.showHsn!=='boolean')throw Error('Choose a valid paper size and receipt options.');
  const mobile=indianMobile(clean(fields.mobile??state.receiptSettings?.mobile??'',25),'shop mobile number',state.receiptSettings?.mobile);
  const fssai=clean(fields.receiptFssai??state.receiptSettings?.fssai??state.gst?.fssai??'',14);
  const upiId=clean(fields.upiId??state.receiptSettings?.upiId??'',100);
  if(upiId&&!validUpiId(upiId))throw Error('Enter a valid shop UPI ID, such as shop@bank.');
  const options={};
  for(const key of ['showMobile','showFssai','showPayments','showBillNumber','showUpiQr']){
    const value=fields[key]??state.receiptSettings?.[key]??(key==='showBillNumber'||key==='showUpiQr');
    if(typeof value!=='boolean')throw Error('Choose valid receipt options.');
    options[key]=value;
  }
  if(fssai&&!/^\d{14}$/.test(fssai))throw Error('FSSAI number must contain 14 digits.');
  if(options.showMobile&&!mobile)throw Error('Enter the shop mobile number to print.');
  if(options.showFssai&&!fssai)throw Error('Enter the FSSAI number to print.');
  state.receiptSettings={...state.receiptSettings,name,address,footer,paper:fields.paper,hsn:fields.showHsn,mobile,fssai,upiId,...options};
}
export function saveExpirySettings(state,value) {
  if(String(value).trim()===''||!Number.isSafeInteger(Number(value))||Number(value)<0||Number(value)>365)throw Error('Enter an expiry alert window from 0 to 365 days.');
  state.kitchen.expiryAlertDays=Number(value);
}
export function registerServerOrigin(value,origin) {
  const text=String(value??'').trim();if(!text)return '';
  let url;try{url=new URL(text);}catch{throw Error('Enter a valid server address.');}
  if(!(url.protocol==='https:'||url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname))||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Enter a server origin with HTTPS, or HTTP on localhost.');
  return url.origin===origin?'':url.origin;
}
export function portalAddress(server,kind) {
  const paths={owner:'/owner',accounting:'/back-office',staff:'/staff'};
  if(!Object.hasOwn(paths,kind))throw Error('Choose an available workspace.');
  return registerServerOrigin(server)+paths[kind];
}
export function registerAccessKey(value) {
  if(typeof value!=='string'||!value.trim())throw Error('Enter the register access key in Settings → Owner sync.');
  return value.trim();
}
export function settingsReceiptPreview({business,address,footer,paper,showHsn,mobile,showMobile,receiptFssai,showFssai,showPayments,showBillNumber=true,showUpiQr=true,upiId=''}) {
  const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const qr=showUpiQr&&checkoutUpiRequest({name:business,upiId:upiId.trim()},{UPI:'190'},19000,{id:'SAMPLE'});
  return {paper:paperSizes.includes(paper)?paper:'80 mm',width:paper==='58 mm'?'50mm':paper==='A4'?'180mm':'76mm',
    html:`<h3>${e(business.trim()||'Business name')}</h3><p>${e(address)}</p>${showMobile&&mobile?`<p>Mobile ${e(mobile)}</p>`:''}${showFssai&&receiptFssai?`<p>FSSAI ${e(receiptFssai)}</p>`:''}<hr>${showBillNumber?'<div class="summaryrow"><span>Bill number</span><b>E00001</b></div>':''}<div class="summaryrow"><span>Filter coffee × 2 ${showHsn?'<small style="display:block">HSN / SAC: demo</small>':''}</span><b>₹130.00</b></div><div class="summaryrow"><span>Idli plate × 1</span><b>₹60.00</b></div><hr><div class="summaryrow"><b>Total</b><b>₹190.00</b></div>${showPayments?(qr?'<hr><div class="summaryrow"><span>UPI</span><b>₹190.00</b></div>':'<hr><div class="summaryrow"><span>Cash</span><b>₹100.00</b></div><div class="summaryrow"><span>UPI</span><b>₹90.00</b></div>'):''}${qr?upiAmountMarkup(qr,value=>'₹'+(value/100).toFixed(2),true):''}<hr><p>${e(footer)}</p>`};
}
