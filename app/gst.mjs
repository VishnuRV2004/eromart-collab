import {quoteReturn} from './pos.mjs';
import {categoryMatches} from './categories.mjs';

const digits='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Returns the cleaned number, or '' when blank. The last character is a checksum of the first 14.
export function checkGstin(value) {
  const gstin=String(value ?? '').replace(/\s/g,'').toUpperCase();
  if (!gstin) return '';
  const total=[...gstin.slice(0,14)].reduce((sum,char,index)=>{
    const product=digits.indexOf(char)*(index%2+1);
    return sum+Math.floor(product/36)+product%36;
  },0);
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(gstin) || digits[(36-total%36)%36]!==gstin[14]) throw new Error('Check the GSTIN. It does not look valid.');
  return gstin;
}

export function checkRate(value) {
  if (value===null || value===undefined || String(value).trim()==='') return undefined;
  const rate=Math.round(Number(value)*100);
  if (!Number.isSafeInteger(rate) || rate<0 || rate>10000) throw new Error('Enter a tax rate from 0 to 100.');
  return rate;
}

// Open bills follow the switch. Finished bills, booked cakes and bills with a pending online payment keep their tax.
function refreshOpenBills(state) {
  for (const order of state.orders) if (!order.gateway&&!order.external) Object.assign(order,taxFields(state));
}
export const taxFields=state=>({untaxed:Boolean(state.taxOff),gst:!state.taxOff&&Boolean(state.gst?.gstin)});

export function setTaxOn(state,on) {
  state.taxOff=!on;
  refreshOpenBills(state);
}

export function saveGst(state,{rate,gstin,fssai}) {
  const basisPoints=checkRate(rate), license=String(fssai ?? '').replace(/\s/g,'');
  if (basisPoints===undefined) throw new Error('Enter the shop tax rate.');
  if (license && !/^\d{14}$/.test(license)) throw new Error('The FSSAI number has 14 digits.');
  state.taxBasisPoints=basisPoints;
  state.gst={gstin:checkGstin(gstin),fssai:license};
  refreshOpenBills(state);
}

export function saveCategoryTax(state,category,rate,hsn) {
  const items=state.menu.filter(item=>categoryMatches(item.category,category)), code=String(hsn ?? '').trim();
  if (!items.length) throw new Error('Choose a menu category.');
  if (code && !/^\d{4,8}$/.test(code)) throw new Error('Enter an HSN code with 4 to 8 digits.');
  const taxBasisPoints=checkRate(rate);
  for (const item of items) {
    if (taxBasisPoints===undefined) delete item.taxBasisPoints; else item.taxBasisPoints=taxBasisPoints;
    if (code) item.hsn=code;
  }
  return items.length;
}

const documentLines=receipt=>quoteReturn({refunds:[],collections:[]},receipt,new Map(receipt.lines.map(line=>[line.id,line.qty]))).lines;

// Sales and returns in the period. Returns are negative, dated on the day of the return.
export function gstReport(state,receipts,refunds) {
  const sales=new Map(state.receipts.map(receipt=>[receipt.id,receipt]));
  const entries=[...receipts.filter(receipt=>receipt.gstin).map(receipt=>({document:receipt,receipt,sign:1,lines:documentLines(receipt)})),
    ...refunds.filter(refund=>sales.get(refund.receiptId)?.gstin).map(refund=>({document:refund,receipt:sales.get(refund.receiptId),sign:-1,lines:refund.lines}))];
  const group=(rows,key,fields)=>{
    const groups=new Map();
    for (const {line,sign} of rows) {
      const id=key(line), row=groups.get(id) ?? {...fields(line),qty:0,taxable:0,tax:0};
      row.qty+=sign*line.qty; row.taxable+=sign*(line.subtotal-line.discount); row.tax+=sign*line.tax;
      groups.set(id,row);
    }
    return [...groups.values()].sort((a,b)=>a.rate-b.rate);
  };
  const rows=entries.flatMap(entry=>entry.lines.map(line=>({line,sign:entry.sign})));
  return {
    rates:group(rows,line=>line.rate,line=>({rate:line.rate})),
    hsn:group(rows,line=>line.rate+':'+(line.hsn ?? ''),line=>({rate:line.rate,hsn:line.hsn ?? ''})),
    documents:entries.flatMap(({document,receipt,sign,lines})=>group(lines.map(line=>({line,sign})),line=>line.rate,line=>({rate:line.rate}))
      .map(row=>({...row,id:document.id,createdAt:document.createdAt,type:sign>0?'Invoice':'Credit note',original:sign>0?'':receipt.id,
        gstin:receipt.gstin,customerName:receipt.customerName ?? '',customerGstin:receipt.customerGstin ?? ''}))),
    excluded:receipts.filter(receipt=>!receipt.gstin).length
  };
}
