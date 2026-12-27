import {qrcode} from './vendor/qrcode-generator.mjs';
import {receiptTenders} from './pos.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function validUpiId(value) {
  return typeof value === 'string' && value.length <= 100 &&
    /^[a-z0-9][a-z0-9._+-]*@[a-z0-9][a-z0-9.-]*$/i.test(value);
}

export function upiPaymentUri({upiId, name, paise, reference, note = ''}) {
  if (!validUpiId(upiId)) return '';
  const fields = {pa:upiId, pn:(String(name ?? '').trim() || 'Eromart').slice(0,60), cu:'INR'};
  if (paise !== undefined) {
    if (!Number.isSafeInteger(paise) || paise <= 0 || !/^[a-z0-9]{1,35}$/i.test(reference ?? '')) return '';
    Object.assign(fields,{tr:reference,tn:String(note).slice(0,60),am:decimalAmount(paise)});
  }
  return 'upi://pay?' + Object.entries(fields).map(([key,value]) =>
    key + '=' + encodeURIComponent(value.replace(/\p{Surrogate}/gu,'\ufffd'))).join('&');
}

const decimalAmount = paise => `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2,'0')}`;
const money = paise => '₹'+(paise/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});

export function upiQrSvg(uri, maxPixels = 216) {
  if (!uri?.startsWith('upi://pay?') || uri.length > 1700) return '';
  const code = qrcode(0,'M');
  code.addData(uri,'Byte');
  code.make();
  const modules = code.getModuleCount(), size = modules + 8;
  // Four quiet modules on every edge; whole pixels keep thermal QR edges crisp.
  const pixels = size * Math.max(1, Math.floor(maxPixels / size));
  let path = '';
  for (let y = 0; y < modules; y++) for (let x = 0; x < modules; x++) {
    if (code.isDark(y,x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UPI QR" width="${pixels}" height="${pixels}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

/** A local payment request, never a bank confirmation or a completed receipt. */
export function checkoutUpiRequest(config, amounts, total, order) {
  if (!Number.isSafeInteger(total) || total <= 0 || !order?.id) return null;
  const values = {};
  for (const method of ['Cash','UPI','Card','Credit']) {
    const raw = String(amounts?.[method] ?? '').trim();
    if (raw && !/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
    const [whole, fraction = ''] = (raw || '0').split('.');
    const paise = Number(whole) * 100 + Number(fraction.padEnd(2,'0'));
    if (!Number.isSafeInteger(paise)) return null;
    values[method] = paise;
  }
  const paise = values.UPI;
  if (!paise || Object.values(values).reduce((sum,value) => sum + value,0) !== total) return null;
  if (paise !== total) {
    const uri = upiPaymentUri({upiId:config?.upiId,name:config?.name});
    return uri ? {uri,paise,static:true} : null;
  }
  const reference = String(order.id).replace(/[^a-z0-9]/gi,'').slice(-23) + 'U' + paise.toString(36);
  const uri = upiPaymentUri({upiId:config?.upiId, name:config?.name, paise, reference, note:'Eromart UPI payment'});
  return uri ? {uri, paise, reference} : null;
}

export function upiAmountMarkup(request, money, printing = false) {
  const label = request.static ? 'UPI portion ' + money(request.paise) + (printing ? ' recorded' : '')
    : (printing ? 'UPI payment recorded ' : 'Scan to pay ') + money(request.paise);
  return `<section class="upi-payment-qr" style="text-align:center;color:#000;background:#fff;break-inside:avoid;overflow-wrap:anywhere">
    <p><strong>${escape(label)}</strong></p>
    <div data-upi-qr="${escape(request.uri)}">${upiQrSvg(request.uri,printing ? 150 : 216)}</div>
    ${printing ? '' : request.static ? '<small>Scan and enter the UPI portion in your UPI app.</small>'
      : '<small>Confirm payment in your UPI app before saving.</small>'}
  </section>`;
}

export function receiptUpiQr(config, paise, id, {paid=false}={}) {
  if (!Number.isSafeInteger(paise) || paise <= 0) return '';
  const request = checkoutUpiRequest(config,{UPI:decimalAmount(paise)},paise,{id});
  return request ? upiAmountMarkup(request,money,paid) : '';
}

export function staticUpiQr(config, paise, {paid=false}={}) {
  if (!Number.isSafeInteger(paise) || paise <= 0) return '';
  const uri = upiPaymentUri({upiId:config?.upiId,name:config?.name});
  return uri ? upiAmountMarkup({uri,paise,static:true},money,paid) : '';
}

export function saleUpiQr(receipt, config, refunded=0) {
  if (config?.showUpiQr === false || receipt.deletedAt || refunded || receipt.gateway || receipt.external?.prepaid) return '';
  const correction = receipt.edits?.findLast(edit => edit.paymentChange)?.paymentChange;
  const payments = (correction
    ? correction.tenders ?? [{method:correction.method,amount:correction.collected}]
    : receiptTenders(receipt)).filter(payment => payment.amount > 0);
  const upi = payments.filter(payment => payment.method === 'UPI').reduce((sum,payment) => sum+payment.amount,0);
  if (!upi) return '';
  const payee = receipt.upiPayee ?? config;
  if (payments.some(payment => payment.method !== 'UPI')) return staticUpiQr(payee,upi,{paid:true});
  return upi === (correction?.collected ?? receipt.total)
    ? receiptUpiQr(payee,upi,receipt.orderId ?? receipt.id,{paid:true}) : '';
}
