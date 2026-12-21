const numeric=value=>{const match=/^PO-(\d{1,12})$/.exec(String(value??''));return match&&Number(match[1])>0?Number(match[1]):0;};
export const manualPurchaseKey=record=>JSON.stringify([record.reference||record.id,record.location??'main',record.supplierId??'']);

export function purchaseOrderNumbers(state,{persist=false}={}){
 const entries=(state.purchases??[]).map(p=>({type:'order',key:p.id,date:p.createdAt??'',number:p.orderNumber||p.id,records:[p]})),manual=new Map();
 for(const record of state.kitchen?.manualPurchases??[]){
  const key=manualPurchaseKey(record),entry=manual.get(key)??{type:'receipt',key,date:record.createdAt??'',number:'',records:[]};
  entry.records.push(record);if(numeric(record.orderNumber))entry.number=record.orderNumber;manual.set(key,entry);
 }
 entries.push(...manual.values());entries.sort((a,b)=>a.date.localeCompare(b.date)||a.key.localeCompare(b.key));
 let highest=entries.reduce((n,e)=>Math.max(n,numeric(e.number)),0);
 const used=new Set(),orders=new Map(),receipts=new Map();
 for(const entry of entries){
  let value=numeric(entry.number);if(!value||used.has(value))value=++highest;used.add(value);
  const number='PO-'+String(value).padStart(4,'0');
  (entry.type==='order'?orders:receipts).set(entry.key,number);
  if(persist)for(const record of entry.records)record.orderNumber=number;
 }
 return {orders,receipts,next:'PO-'+String(highest+1).padStart(4,'0')};
}
