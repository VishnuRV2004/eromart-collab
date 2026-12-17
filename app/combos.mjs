import {checkOrderStock} from './pos.mjs';

export function saveCombo(state,fields,id) {
  const existing=(state.combos ?? []).find(row=>row.id===id);
  if(id&&!existing)throw new Error('This combo is unavailable.');
  const name=String(fields.name ?? '').trim();
  if(!name||name.length>80||!Number.isSafeInteger(fields.price)||fields.price<1||fields.price>99999900)throw new Error('Enter a combo name and a valid price.');
  if((state.combos ?? []).some(row=>row.id!==id&&row.name.toLowerCase()===name.toLowerCase()))throw new Error('A combo already uses that name.');
  if(!Array.isArray(fields.groups)||!fields.groups.length||fields.groups.length>5)throw new Error('Add one to five choices to the combo.');
  const groups=fields.groups.map((row,index)=>{
    const label=String(row.label ?? '').trim(),options=[...new Set(row.options ?? [])];
    const charge=row.charge ?? 0;
    if(!label||label.length>60||!Number.isSafeInteger(row.qty)||row.qty<1||row.qty>10||!options.length||
      options.some(id=>!state.menu.some(product=>product.id===id))||!Number.isSafeInteger(charge)||charge<0||charge>99999900) {
      throw new Error('Give each choice a name, quantity, available items and a valid extra charge.');
    }
    return {id:'choice-'+index,label,options,qty:row.qty,optional:Boolean(row.optional),charge};
  });
  const combo=existing ?? {id:crypto.randomUUID()};
  Object.assign(combo,{name,price:fields.price,active:fields.active!==false,groups});
  if(!existing)(state.combos ??= []).push(combo);
  return combo;
}

export function quoteCombo(state,id,choices) {
  const combo=(state.combos ?? []).find(row=>row.id===id&&row.active);
  if(!combo)throw new Error('This combo is not available.');
  let total=combo.price;
  const selected=[];
  for(const group of combo.groups){
    const selectedId=choices[group.id];
    if(!selectedId&&group.optional)continue;
    if(!group.options.includes(selectedId))throw new Error('Choose an item for '+group.label+'.');
    const product=state.menu.find(row=>row.id===selectedId&&row.active);
    if(!product)throw new Error('An item in this combo is paused or unavailable. Choose another item.');
    total+=group.charge;
    for(let count=0;count<group.qty;count++)selected.push(product);
  }
  if(!selected.length||!Number.isSafeInteger(total)||total<1)throw new Error('Select at least one item for the combo.');
  return {combo,total,selected};
}

export function addCombo(state,order,id,choices) {
  if(!order||order.gateway)throw new Error('Choose an open bill without a pending online payment.');
  const {combo,total,selected}=quoteCombo(state,id,choices);
  const groupId=crypto.randomUUID();
  const weight=selected.reduce((sum,product)=>sum+Math.max(product.price,1),0);
  if(!Number.isSafeInteger(weight))throw new Error('The selected item prices are invalid.');
  let position=0;
  const share=position=>Number((BigInt(total)*BigInt(position)*2n+BigInt(weight))/(BigInt(weight)*2n));
  const lines=selected.map((product,index)=>{
    const start=position;position+=Math.max(product.price,1);
    return {id:'CB-'+groupId+'-'+index,productId:product.id,name:product.name,names:product.names,category:product.category,hsn:product.hsn,
      ...(product.printName?{printName:product.printName}:{}),...(product.stockPerSale?{stockPerSale:product.stockPerSale}:{}),
      ...(product.station?{station:product.station}:{}),...(product.station==='No kitchen ticket'?{noKitchen:true}:{}),
      price:share(position)-share(start),qty:1,sent:0,comboGroup:groupId,comboId:combo.id,comboName:combo.name,modifier:'Combo: '+combo.name,
      ...(product.taxBasisPoints===undefined?{}:{taxBasisPoints:product.taxBasisPoints})};
  });
  checkOrderStock(state,{...order,lines:[...order.lines,...lines]});
  order.lines.push(...lines);
  return groupId;
}

export function removeCombo(order,groupId) {
  const lines=order?.lines.filter(row=>row.comboGroup===groupId);
  if(!lines?.length||order.gateway)throw new Error('This combo is unavailable on the current bill.');
  if(lines.some(line=>line.sent||line.prepared?.length))throw new Error('Use Cancel sent item for combo items already sent to the kitchen.');
  order.lines=order.lines.filter(row=>row.comboGroup!==groupId);
}
