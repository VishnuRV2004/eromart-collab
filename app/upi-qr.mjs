import {qrcode} from './vendor/qrcode-generator.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function validUpiId(value) {
  return typeof value === 'string' && value.length <= 100 &&
    /^[a-z0-9][a-z0-9._+-]*@[a-z0-9][a-z0-9.-]*$/i.test(value);
}

export function upiPaymentUri({upiId, name, paise, reference, note = ''}) {
  if (!validUpiId(upiId) || !Number.isSafeInteger(paise) || paise <= 0 ||
      !/^[a-z0-9]{1,35}$/i.test(reference ?? '')) return '';
  const fields = {
    pa:upiId, pn:(String(name ?? '').trim() || 'Eromart').slice(0,60), tr:reference,
    tn:String(note).slice(0,60), am:`${Math.floor(paise / 100)}.${String(paise % 100).padStart(2,'0')}`, cu:'INR'
  };
  return 'upi://pay?' + Object.entries(fields).map(([key,value]) =>
    key + '=' + encodeURIComponent(value.replace(/\p{Surrogate}/gu,'\ufffd'))).join('&');
}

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
  if (!paise || Object.values(values).reduce((sum,value) => sum + value,0) > total) return null;
  const reference = String(order.id).replace(/[^a-z0-9]/gi,'').slice(-23) + 'U' + paise.toString(36);
  const uri = upiPaymentUri({upiId:config?.upiId, name:config?.name, paise, reference, note:'Eromart UPI payment'});
  return uri ? {uri, paise, reference} : null;
}

export function upiAmountMarkup(config, request, money, printing = false) {
  return `<section class="upi-payment-qr" style="text-align:center;color:#000;background:#fff;break-inside:avoid;overflow-wrap:anywhere">
    <p><strong>UPI</strong>: <strong>${escape(money(request.paise))}</strong></p>
    <div data-upi-qr="${escape(request.uri)}">${upiQrSvg(request.uri,printing ? 150 : 216)}</div>
    <p translate="no">${escape(config.upiId)}</p>
    ${printing ? '' : '<small>Confirm payment in your UPI app before saving.</small>'}
  </section>`;
}
