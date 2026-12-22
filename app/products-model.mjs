import {categoryNames,categoryMatches,saveCategory} from './categories.mjs';
import {checkRate} from './gst.mjs';
import {saveRecipe,isTracked} from './pos.mjs';
import {stockPosition,kitchenSettings,countInventory} from './kitchen.mjs';
import {saveCombo} from './combos.mjs';
import {productSearchNames} from './locale.mjs';

export const productUnits=['pcs','portion','plate','cup','kg','g','L','ml','pack','box','bottle'];
export const productDiets=['Not applicable','Vegetarian','Non-vegetarian','Egg','Vegan'];
export const productStations=['Main kitchen','Beverage counter','Bakery counter','No kitchen ticket'];
export const productMode=product=>product.stockMode??(product.productionOutput?'stock':product.recipe?.length?'recipe':isTracked(product)?'stock':'none');
const scale=unit=>['kg','L'].includes(unit)?1000:1;
const baseUnit=unit=>unit==='kg'?'g':unit==='L'?'ml':['g','ml'].includes(unit)?unit:'pcs';
const clean=value=>String(value??'').trim().replace(/\s+/g,' ');
const folded=value=>clean(value).toLocaleLowerCase();
const number=(value,label,min,max)=>{
  const result=typeof value==='number'?value:Number(String(value??'').trim());
  if(String(value??'').trim()===''||!Number.isFinite(result)||result<min||result>max)throw Error('Enter a valid '+label+'.');
  return result;
};
const integer=(value,label)=>{const result=Math.round(value);if(!Number.isSafeInteger(result)||Math.abs(result-value)>1e-7)throw Error('Enter '+label+' in supported whole stock units.');return result;};
export const ingredientUnit=item=>item.unit==='g'?'kg':item.unit==='ml'?'L':item.unit;
export const ingredientScale=item=>['g','ml'].includes(item.unit)?1000:1;
export function ingredientList(state){return state.ingredients.map(item=>{const stock=stockPosition(item);return [item.id,item.name,ingredientUnit(item),stock.qty?stock.value/stock.qty*ingredientScale(item)/100:0];});}
export function nextProductCode(state){let index=1;while(state.menu.some(item=>item.id==='P'+String(index).padStart(4,'0')))index++;return 'P'+String(index).padStart(4,'0');}

export function productsSnapshot(state,photos=new Set()) {
  return {categories:categoryNames(state),products:state.menu.map(item=>{
    const mode=productMode(item),unit=item.saleUnit||'pcs';
    return {id:item.id,name:item.name,print:item.printName||item.name,cat:item.category,price:item.price/100,purchasePrice:item.purchasePrice===undefined?'':item.purchasePrice/100,mrp:item.mrp===undefined?'':item.mrp/100,
      unit,pack:item.quantityPerSale??1,barcode:item.barcode||'',stock:mode==='stock'?(item.stock??0)/scale(unit):null,
      location:kitchenSettings(state).locations.find(row=>row.id===(item.stockLocation||'main'))?.name||'Main kitchen',
      locationId:item.stockLocation||'main',tax:item.taxBasisPoints===undefined?'':item.taxBasisPoints/100,hsn:item.hsn||'',
      diet:item.diet==='nonveg'?'Non-vegetarian':item.diet==='egg'?'Egg':item.diet==='vegan'?'Vegan':item.diet==='na'?'Not applicable':'Vegetarian',
      active:item.active!==false,mode,station:item.station||'Main kitchen',hasPhoto:photos.has(item.id),
      recipe:item.recipe?.length?{yield:item.recipeYield||1,lines:item.recipe.map(part=>({id:part.id,qty:part.qty/ingredientScale(state.ingredients.find(row=>row.id===part.id)||{unit:'pcs'})}))}:null};
  }),combos:(state.combos||[]).map((combo,index)=>({id:combo.id,code:combo.code||(/^C\d+$/.test(combo.id)?combo.id:'C'+String(index+1).padStart(2,'0')),name:combo.name,price:combo.price/100,active:combo.active,
    choices:combo.groups.map(group=>({name:group.label,qty:group.qty,extra:group.charge/100,optional:group.optional,ids:group.options}))})),
    ingredients:ingredientList(state),locations:kitchenSettings(state).locations.map(row=>[row.id,row.name])};
}

export function saveProduct(state,fields,id) {
  const existing=id?state.menu.find(item=>item.id===id):null;
  if(id&&!existing)throw Error('This product is no longer available.');
  const name=clean(fields.name),printName=clean(fields.print)||name,barcode=clean(fields.barcode),unit=fields.unit,mode=fields.mode;
  if(!name||name.length>100||printName.length>100)throw Error('Enter a product name and print name up to 100 characters.');
  if(state.menu.some(item=>item.id!==id&&folded(item.name)===folded(name)))throw Error('A product with this name already exists.');
  if(barcode.length>50||barcode&&state.menu.some(item=>item.id!==id&&folded(item.barcode)===folded(barcode)))throw Error('This barcode is already assigned or exceeds 50 characters.');
  if(!productUnits.includes(unit)||!['stock','recipe','none'].includes(mode)||!productDiets.includes(fields.diet))throw Error('Choose a valid unit, stock tracking mode and diet.');
  if(!categoryNames(state).some(category=>categoryMatches(category,fields.cat)))throw Error('Choose an existing category.');
  const pack=number(fields.pack,'quantity per sale',0.001,1000000),price=integer(number(fields.price,'price',0,999999)*100,'prices in paise');
  const optionalPrice=(value,label,previous)=>value===undefined?previous:String(value).trim()===''?undefined:integer(number(value,label,0,999999)*100,label+' in paise');
  const purchasePrice=optionalPrice(fields.purchasePrice,'purchase price',existing?.purchasePrice),mrp=optionalPrice(fields.mrp,'MRP',existing?.mrp);
  const stockPerSale=mode==='stock'?integer(pack*scale(unit),'a quantity per sale'):undefined;
  const taxBasisPoints=checkRate(fields.tax),hsn=clean(fields.hsn),station=clean(fields.station);
  if(hsn&&!/^\d{4,8}$/.test(hsn))throw Error('Enter a numeric HSN / SAC code of 4–8 digits, or leave blank.');
  if(!station||station.length>60)throw Error('Choose a kitchen station.');
  const previousMode=existing&&productMode(existing),previousUnit=existing?.saleUnit||'pcs';
  const changesStock=existing&&(previousMode!==mode||baseUnit(previousUnit)!==baseUnit(unit)||(existing.quantityPerSale??1)!==pack);
  if((changesStock||existing&&(existing.station||'Main kitchen')!==station)&&state.orders.some(order=>order.lines.some(line=>(line.productId||line.id)===id)))throw Error('Complete open bills containing this product before changing its unit, quantity, stock tracking or kitchen station.');
  if(existing&&(previousMode!==mode||baseUnit(previousUnit)!==baseUnit(unit))&&(
    (existing.stock||0)!==0||Object.values(existing.buckets||{}).some(balance=>balance.qty)||
    state.purchases.some(order=>['Draft','Ordered','Part received'].includes(order.status)&&order.lines.some(line=>line.id===id&&line.received<line.qty))||
    (state.kitchen.transfers||[]).some(row=>row.productId===id&&row.status==='In transit')
  ))throw Error('Clear existing stock and close pending purchases or transfers before changing stock tracking or its unit.');
  const location=existing?.stockLocation||fields.location||'main';
  if(!kitchenSettings(state).locations.some(row=>row.id===location))throw Error('Choose an available stock location.');
  const opening=!existing&&mode==='stock'?integer(number(fields.stock===''||fields.stock==null?0:fields.stock,'opening stock',0,100000000)*scale(unit),'opening stock'):undefined;
  const code=existing?.id||fields.code||nextProductCode(state);
  if(!/^[\w-]{1,60}$/.test(code)||!existing&&state.menu.some(item=>item.id===code))throw Error('This product code is already in use. Reopen the editor.');
  const product=existing||{id:code};
  if(purchasePrice===undefined)delete product.purchasePrice;else product.purchasePrice=purchasePrice;
  if(mrp===undefined)delete product.mrp;else product.mrp=mrp;
  if(fields.purchasePrice!==undefined)product.inventoryDefaultCost=purchasePrice===undefined?0:purchasePrice/(pack*scale(unit));
  Object.assign(product,{name,printName,category:categoryNames(state).find(value=>categoryMatches(value,fields.cat)),price,barcode,
    saleUnit:unit,quantityPerSale:pack,stockMode:mode,stockLocation:location,
    diet:({'Not applicable':'na','Vegetarian':'veg','Non-vegetarian':'nonveg','Egg':'egg','Vegan':'vegan'})[fields.diet],active:Boolean(fields.active),station,hsn});
  if(taxBasisPoints===undefined)delete product.taxBasisPoints;else product.taxBasisPoints=taxBasisPoints;
  if(mode==='stock'){
    product.stockPerSale=stockPerSale;product.stockUnit=baseUnit(unit);
    if(!existing||!isTracked(product))product.stock=0;
    if(!existing&&opening)countInventory(state,product,location,opening,'Product opening stock',{unitCost:product.inventoryDefaultCost??0});
    if(product.recipe?.length)product.productionOutput=true;
  }else{
    delete product.stockPerSale;delete product.stockUnit;delete product.stock;delete product.buckets;delete product.productionOutput;
    if(mode==='none'&&product.recipe?.length){(product.recipeHistory??=[]).push({recipe:structuredClone(product.recipe),yield:product.recipeYield,endedAt:new Date().toISOString()});delete product.recipe;}
  }
  if(!existing)state.menu.push(product);
  return product;
}

export function setProductAvailability(state,id){const product=state.menu.find(item=>item.id===id);if(!product)throw Error('This product is unavailable.');product.active=!product.active;return product;}
export function renameProductCategory(state,oldName,value){
  const name=clean(value);if(!oldName)return saveCategory(state,name);
  if(!categoryNames(state).some(row=>categoryMatches(row,oldName)))throw Error('This category is unavailable.');
  if(!name||name.length>40||folded(name)==='all')throw Error('Enter a category name up to 40 characters; All is reserved.');
  if(categoryNames(state).some(row=>!categoryMatches(row,oldName)&&categoryMatches(row,name)))throw Error('This category already exists.');
  for(const row of state.categories||[])if(categoryMatches(row.name,oldName))row.name=name;
  for(const product of state.menu)if(categoryMatches(product.category,oldName))product.category=name;
  return name;
}

export function saveProductRecipe(state,id,fields){
  const product=state.menu.find(item=>item.id===id);if(!product)throw Error('This product is unavailable.');
  const yieldUnits=number(fields.yield,'recipe yield',1,1000000);if(!Number.isSafeInteger(yieldUnits))throw Error('Enter a whole recipe yield.');
  if(!fields.lines?.length)throw Error('Add at least one ingredient.');
  if(new Set(fields.lines.map(row=>row.id)).size!==fields.lines.length)throw Error('Choose each ingredient once; combine duplicate quantities.');
  const rows=fields.lines.map(row=>{const ingredient=state.ingredients.find(item=>item.id===row.id);if(!ingredient)throw Error('Choose an available ingredient.');return {id:row.id,qty:integer(number(row.qty,'ingredient quantity',0.001,1000000)*ingredientScale(ingredient),'ingredient quantities')};});
  saveRecipe(state,id,rows,{yield:yieldUnits,productionOutput:productMode(product)==='stock'});
  if(productMode(product)!=='stock'){product.stockMode='recipe';delete product.stock;}
  return product;
}

export function saveProductCombo(state,fields,id){return saveCombo(state,{name:fields.name,price:integer(number(fields.price,'combo price',0.01,999999)*100,'prices in paise'),active:fields.active,
  groups:fields.choices.map(group=>({label:group.name,qty:number(group.qty,'choice quantity',1,10),charge:integer(number(group.extra,'extra charge',0,999999)*100,'prices in paise'),optional:group.optional,options:group.ids}))},id);}

export function productRows(snapshot,{query='',cat='',status='',diet='',sort='code',direction=1}={}){
  const term=folded(query);
  return snapshot.products.filter(product=>(!term||productSearchNames(product).some(value=>folded(value).includes(term)))&&(!cat||product.cat===cat)&&(!status||(status==='active'?product.active:!product.active))&&(!diet||product.diet===diet))
    .sort((a,b)=>direction*(sort==='price'?a.price-b.price:(sort==='code'?a.id:a.name).localeCompare(sort==='code'?b.id:b.name,undefined,{numeric:true})));
}
export function productsCsv(snapshot,filters){
  const rows=[['Code','Product','Print name','Category','Unit','Quantity per sale','Price','Barcode','Stock','Stock location','Tax rate','HSN/SAC','Diet','Active'],
    ...productRows(snapshot,filters).map(product=>[product.id,product.name,product.print,product.cat,product.unit,product.pack,product.price.toFixed(2),product.barcode,product.stock??'',product.location,product.tax,product.hsn,product.diet,product.active?'Yes':'No'])];
  return '\ufeff'+rows.map(row=>row.map(value=>'"'+String(value??'').replace(/^(\s*[=+@-])/ ,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n');
}
