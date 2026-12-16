import {mkdir,readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash,createHmac,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {quoteOnline,reserveTable,clean,whole,validId} from './commerce-model.mjs';

const error=(status,message)=>{throw Object.assign(new Error(message),{status});};
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
const auth=(req,key)=>Boolean(key)&&equal(req.headers.authorization,'Bearer '+key);
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const phone=value=>{const p=clean(value,24),digits=p.replace(/\D/g,'');if(!/^\+?[\d ()-]+$/.test(p)||digits.length<10||digits.length>15)error(400,'Enter a valid customer phone.');return p;};
const customer=input=>{const name=clean(input.customerName,80);if(!name)error(400,'Enter the customer name.');return {customerName:name,phone:phone(input.phone)};};
const requestedTime=value=>{if(!value)return new Date(Date.now()+30*60000).toISOString();const date=new Date(value);if(!Number.isFinite(date.getTime())||date.getTime()<Date.now()+10*60000||date.getTime()>Date.now()+30*86400000)error(400,'Choose a preferred time at least ten minutes ahead and within thirty days.');return date.toISOString();};
const empty=()=>({branches:[],orders:[],bookings:[],reviews:[],secret:randomBytes(32).toString('hex')});
const token=(data,id)=>createHmac('sha256',data.secret).update(id).digest('hex');
const active=row=>!['Rejected','Cancelled','Completed'].includes(row.status);
const publicOrder=row=>({id:row.id,reference:row.reference,kind:row.kind,status:row.status,mode:row.mode,quote:row.quote,at:row.at,guests:row.guests,
  receiptId:row.receiptId,paidTotal:row.paidTotal,refunded:row.refunded,reason:row.reason,requestedAt:row.requestedAt,createdAt:row.createdAt});
const staffOrder=row=>{const {clientId,fingerprint,...rest}=row;return rest;};

function validateCatalog(value){
  if(!uuid(value.terminal)||!whole(value.revision)||!value.revision||!Array.isArray(value.items)||value.items.length>20000||!Array.isArray(value.resources)||!Array.isArray(value.tables)||
    new Set(value.items.map(row=>row.id)).size!==value.items.length||!whole(value.taxBasisPoints)||value.taxBasisPoints>10000)error(400,'Invalid menu publication.');
  if(value.items.some(row=>!validId(row.id)||row.id==='__delivery__'||typeof row.name!=='string'||!whole(row.price)||row.price>999999900||!whole(row.taxBasisPoints)||row.taxBasisPoints>10000||row.stock!==null&&!whole(row.stock)||
    row.recipe&&(!whole(row.recipe.recipeYield)||!row.recipe.recipeYield||!Array.isArray(row.recipe.recipe)||row.recipe.recipe.some(part=>!validId(part.id)||!whole(part.qty)||!part.qty)))||
    value.resources.some(row=>!validId(row.id)||!whole(row.qty))||value.tables.some(row=>!validId(row.id)||!whole(row.seats)||!row.seats||row.seats>40))error(400,'Menu contains invalid prices, quantities, recipes or tables.');
  if(value.performance&&(!/^\d{4}-\d{2}-\d{2}$/.test(value.performance.date)||['net','foodCost','waste','expenses','profit','units'].some(key=>!Number.isSafeInteger(value.performance[key]))))error(400,'Invalid branch reporting.');
  if(value.performance){
    const report=value.performance;
    if(!Array.isArray(report.items)||report.items.some(row=>!validId(row.id)||typeof row.name!=='string'||!['qty','total'].every(key=>whole(row[key]))||['previousQty','weekQty'].some(key=>row[key]!==undefined&&!whole(row[key]))))error(400,'Invalid item trends.');
    if(!Array.isArray(report.trend)||report.trend.length>31||report.trend.some(row=>!/^\d{4}-\d{2}-\d{2}$/.test(row.day)||['net','foodCost','waste','expenses','profit','units'].some(key=>!Number.isSafeInteger(row[key]))))error(400,'Invalid profit trends.');
  }
  if(value.reservations&&(!Array.isArray(value.reservations)||value.reservations.some(row=>!uuid(row.id)||!Array.isArray(row.lines)||row.lines.some(line=>!validId(line.id)||!whole(line.qty)))))error(400,'Invalid local reservations.');
  if((value.acknowledgements ?? []).length>20000||(value.reservations ?? []).length>20000)error(400,'Too many pending order updates.');
}

export function createCommerce({directory,ownerKey,registerKey,marketplaceKey,log=console.error}){
  const file=join(directory,'commerce.json');let queue=Promise.resolve();const limits=new Map();
  const serial=fn=>{const result=queue.then(fn);queue=result.catch(()=>{});return result;};
  async function read(){try{return JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return empty();throw e;}}
  async function commit(data){await mkdir(directory,{recursive:true});const tmp=file+'.'+randomUUID()+'.tmp';try{await writeFile(tmp,JSON.stringify(data),{mode:0o600});await rename(tmp,file);}catch(e){await unlink(tmp).catch(()=>{});throw e;}}
  async function body(req){const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;if(length>4*1024*1024)error(413,'Request is too large.');chunks.push(chunk);}const raw=Buffer.concat(chunks);try{return {input:JSON.parse(raw),raw};}catch{error(400,'Enter valid request data.');}}
  const branchFor=(data,id)=>{const row=data.branches.find(row=>row.id===id);if(!row)error(404,'Branch is unavailable.');return row;};
  const track=(data,input)=>{const row=[...data.orders,...data.bookings].find(row=>row.id===input.id);if(!row||!equal(token(data,row.id),input.token))error(404,'Order or booking is unavailable.');return row;};
  function rateLimit(req){const key=req.socket.remoteAddress;const now=Date.now();const record=limits.get(key);if(!record||now-record.at>60000)limits.set(key,{at:now,count:1});else if(++record.count>180)error(429,'Please wait a moment before trying again.');if(limits.size>10000)for(const [key,row]of limits)if(now-row.at>60000)limits.delete(key);}
  return async(req,res,path)=>{
    res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');
    try{
      const publicRoute=path.startsWith('/api/shop/');if(publicRoute)rateLimit(req);
      const payload=req.method==='POST'?await body(req):{input:{},raw:Buffer.alloc(0)},input=payload.input;
      if(!input||typeof input!=='object'||Array.isArray(input))error(400,'Send a valid request object.');
      const result=await serial(async()=>{
        const data=await read();
        if(path==='/api/shop/branches'&&req.method==='GET')return {branches:data.branches.filter(row=>row.active).map(row=>({id:row.id,name:row.name,address:row.address,slug:row.slug,accepting:row.accepting}))};
        if(path==='/api/shop/menu'&&req.method==='POST'){
          const branch=branchFor(data,input.branchId);if(!branch.active)error(404,'Branch unavailable.');
          const catalog=branch.catalog;
          return {branch:{id:branch.id,name:branch.name,address:branch.address,phone:branch.phone,accepting:branch.accepting&&Boolean(catalog)&&Date.now()-new Date(branch.publishedAt)<900000,
            zones:branch.zones.map(row=>({name:row.name,postcodes:row.postcodes,fee:row.fee,minimum:row.minimum})),fssai:catalog?.fssai,gstin:catalog?.gstin},
            items:(catalog?.items ?? []).map(({id,name,category,price,stock,allergens,image})=>({id,name,category,price,stock,allergens,image})),
            reviews:data.reviews.filter(row=>row.branchId===branch.id&&row.approved).map(({name,rating,comment})=>({name,rating,comment}))};
        }
        if(['/api/shop/quote','/api/shop/order','/api/marketplace/order'].includes(path)&&req.method==='POST'){
          const marketplace=path.startsWith('/api/marketplace/');
          if(marketplace){
            const expected=marketplaceKey&&createHmac('sha256',marketplaceKey).update(payload.raw).digest('hex');
            if(!expected||!equal(req.headers['x-eromart-signature'],expected))error(401,'Invalid marketplace signature.');
            if(!['Swiggy','Zomato'].includes(input.source)||!validId(input.externalId))error(400,'Choose a supported source and external order reference.');
          }
          const branch=branchFor(data,input.branchId);
          if(path==='/api/shop/quote'){requestedTime(input.requestedAt);return {quote:quoteOnline(data,branch,input)};}
          if(!marketplace&&!uuid(input.clientId))error(400,'Refresh the order request and try again.');
          const clientId=marketplace?input.source+':'+branch.id+':'+input.externalId:input.clientId;
          const fingerprint=JSON.stringify({...customer(input),mode:input.mode,items:input.items,postcode:input.postcode ?? '',address:clean(input.address,400),coupon:clean(input.coupon),notes:clean(input.notes,300),requestedAt:input.requestedAt,prepaid:marketplace&&input.prepaid===true,paidTotal:input.paidTotal});
          const existing=data.orders.find(row=>row.clientId===clientId);
          if(existing){if(existing.fingerprint!==fingerprint)error(409,'This request was already used for a different order.');return {order:publicOrder(existing),token:token(data,existing.id)};}
          if(input.mode==='Delivery'&&!clean(input.address))error(400,'Enter the full delivery address.');
          const quote=quoteOnline(data,branch,input),id=randomUUID();
          if(input.expectedTotal!==undefined&&input.expectedTotal!==quote.total)error(409,'The total changed. Review the updated quote before placing the order.');
          if(marketplace&&input.total!==undefined&&input.total!==quote.total)error(409,'Marketplace total differs from the mapped menu. Review the order before importing.');
          if(marketplace&&input.prepaid&&input.paidTotal!==quote.total)error(400,'A prepaid marketplace order must include its verified full payment amount.');
          const row={id,orderId:randomUUID(),clientId,fingerprint,branchId:branch.id,location:branch.catalog.location,kind:'Order',source:marketplace?input.source:'Website',
            reference:'WEB-'+String(data.orders.length+1).padStart(6,'0'),...customer(input),mode:input.mode,address:clean(input.address,400),postcode:clean(input.postcode,6),
            notes:clean(input.notes,300),coupon:quote.coupon,quote,prepaid:marketplace&&input.prepaid===true,requestedAt:requestedTime(input.requestedAt),status:'Pending',createdAt:new Date().toISOString()};
          data.orders.unshift(row);await commit(data);return {order:publicOrder(row),token:token(data,id)};
        }
        if(path==='/api/shop/book'&&req.method==='POST'){
          const branch=branchFor(data,input.branchId);if(!branch.active||!branch.accepting||!branch.catalog||Date.now()-new Date(branch.publishedAt)>900000)error(409,'This branch is not taking bookings right now.');
          if(!uuid(input.clientId))error(400,'Refresh the booking request.');
          const fingerprint=JSON.stringify({...customer(input),at:input.at,guests:input.guests});
          const existing=data.bookings.find(row=>row.clientId===input.clientId);
          if(existing){if(existing.fingerprint!==fingerprint)error(409,'This request was already used for a different booking.');return {booking:publicOrder(existing),token:token(data,existing.id)};}
          const tableId=reserveTable(data,branch,input);
          const row={id:randomUUID(),branchId:branch.id,reference:'BOOK-'+String(data.bookings.length+1).padStart(5,'0'),kind:'Booking',...customer(input),
            at:new Date(input.at).toISOString(),guests:input.guests,tableId,status:'Pending',clientId:input.clientId,fingerprint,createdAt:new Date().toISOString()};
          data.bookings.unshift(row);await commit(data);return {booking:publicOrder(row),token:token(data,row.id)};
        }
        if(path==='/api/shop/status'&&req.method==='POST')return {record:publicOrder(track(data,input))};
        if(path==='/api/shop/recover'&&req.method==='POST'){
          if(!uuid(input.clientId))error(400,'Invalid recovery request.');
          const row=[...data.orders,...data.bookings].find(row=>row.clientId===input.clientId);
          return row?{record:publicOrder(row),token:token(data,row.id)}:{notFound:true};
        }
        if(path==='/api/shop/review'&&req.method==='POST'){
          const order=track(data,input);if(order.kind!=='Order'||order.status!=='Completed'||order.refunded>=order.paidTotal)error(409,'Reviews are available after a completed, paid order.');
          const rating=Number(input.rating),comment=clean(input.comment,500);
          if(!Number.isInteger(rating)||rating<1||rating>5||!comment)error(400,'Choose 1–5 stars and write a short review.');
          const existing=data.reviews.find(row=>row.orderId===order.id);if(existing)return {message:'Your review has already been received.'};
          data.reviews.unshift({id:randomUUID(),orderId:order.id,branchId:order.branchId,name:order.customerName.split(' ')[0],rating,comment,approved:false});await commit(data);return {message:'Thank you. Your verified review is waiting for moderation.'};
        }
        if(path.startsWith('/api/commerce/admin')){
          if(!auth(req,ownerKey))error(401,'Enter the owner access key.');
          if(path==='/api/commerce/admin/state'&&req.method==='GET')return {branches:data.branches.map(({catalog,fingerprint,...row})=>({...row,performance:catalog?.performance,terminal:catalog?.terminal})),
            orders:data.orders.map(staffOrder),bookings:data.bookings.map(staffOrder),reviews:data.reviews,marketplaceReady:Boolean(marketplaceKey)};
          if(path==='/api/commerce/admin/branch'&&req.method==='POST'){
            const name=clean(input.name,80),slug=clean(input.slug,60).toLowerCase();
            if(!name||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||data.branches.some(row=>row.id!==input.id&&row.slug===slug))error(400,'Enter a branch name and a unique simple web address.');
            let branch=input.id?branchFor(data,input.id):{id:randomUUID(),zones:[],coupons:[]};
            Object.assign(branch,{name,slug,address:clean(input.address,300),phone:clean(input.phone,24),active:input.active!==false,accepting:input.accepting!==false});
            if(!input.id)data.branches.push(branch);await commit(data);return {branch:{id:branch.id,name:branch.name,slug:branch.slug}};
          }
          if(path==='/api/commerce/admin/zone'&&req.method==='POST'){
            const branch=branchFor(data,input.branchId),codes=[...new Set(clean(input.postcodes,2000).split(/[,\s]+/).filter(Boolean))];
            if(!clean(input.name)||!codes.length||codes.some(code=>!/^\d{6}$/.test(code))||![input.fee,input.minimum].every(value=>whole(value)&&value<=999999900)||branch.zones.some(row=>row.id!==input.id&&row.postcodes.some(code=>codes.includes(code))))error(400,'Enter a zone name, distinct six-digit PIN codes, minimum and delivery charge.');
            if(input.id&&!branch.zones.some(row=>row.id===input.id))error(404,'Delivery zone unavailable.');
            const zone={id:input.id||randomUUID(),name:clean(input.name,60),postcodes:codes,fee:input.fee,minimum:input.minimum};branch.zones=branch.zones.filter(row=>row.id!==zone.id);branch.zones.push(zone);await commit(data);return {zone};
          }
          if(path==='/api/commerce/admin/coupon'&&req.method==='POST'){
            const branch=branchFor(data,input.branchId),code=clean(input.code,30).toUpperCase();
            if(!/^[A-Z0-9_-]{2,30}$/.test(code)||!['fixed','percent'].includes(input.type)||!whole(input.value)||!input.value||input.type==='percent'&&input.value>10000||
              !whole(input.minimum)||!whole(input.maximum)||!whole(input.limit)||['from','to'].some(key=>input[key]&&!/^\d{4}-\d{2}-\d{2}$/.test(input[key]))||input.from&&input.to&&input.from>input.to)error(400,'Enter a valid coupon, value, dates and limits.');
            const coupon={code,type:input.type,value:input.value,minimum:input.minimum,maximum:input.maximum,limit:input.limit,from:input.from,to:input.to,active:input.active!==false};
            branch.coupons=branch.coupons.filter(row=>row.code!==code);branch.coupons.push(coupon);await commit(data);return {coupon};
          }
          if(path==='/api/commerce/admin/review'&&req.method==='POST'){
            const review=data.reviews.find(row=>row.id===input.id);if(!review)error(404,'Review unavailable.');review.approved=input.approved===true;await commit(data);return {saved:true};
          }
        }
        if(path.startsWith('/api/commerce/register/')){
          if(!auth(req,registerKey))error(401,'Enter the register access key.');
          const branch=branchFor(data,input.branchId);
          if(path==='/api/commerce/register/publish'&&req.method==='POST'){
            validateCatalog(input);if(branch.catalog&&branch.catalog.terminal!==input.terminal)error(409,'This branch is paired to a different register.');
            if(branch.catalog&&input.revision<branch.catalog.revision)error(409,'A newer menu has already been published.');
            if(branch.catalog&&input.revision===branch.catalog.revision){if(!isDeepStrictEqual(input,branch.catalog))error(409,'This publication revision was already used.');return {publishedAt:branch.publishedAt};}
            for(const update of input.acknowledgements ?? []){
              const row=data.orders.find(row=>row.id===update.id&&row.branchId===branch.id);
              if(!row)continue;
              if(!['Accepted','Preparing','Ready','Completed','Cancelled','Rejected'].includes(update.status))error(400,'Invalid order status.');
              const rank={Pending:0,Accepted:1,Preparing:2,Ready:3,Completed:4};
              if(row.status==='Completed'&&update.status!=='Completed'||['Cancelled','Rejected'].includes(row.status)&&update.status!==row.status)error(409,'A closed order cannot be reopened.');
              if(rank[update.status]!==undefined&&rank[row.status]>rank[update.status])continue;
              if(update.status==='Completed'){
                if(!validId(update.receiptId)||!whole(update.total)||!whole(update.refunded)||update.refunded>update.total)error(400,'Invalid completed bill.');
                if(row.receiptId&&(row.receiptId!==update.receiptId||row.paidTotal!==update.total||update.refunded<(row.refunded ?? 0)))error(409,'A completed bill cannot be changed.');
                Object.assign(row,{receiptId:update.receiptId,paidTotal:update.total,refunded:update.refunded});
              }
              row.status=update.status;if(update.reason)row.reason=clean(update.reason,200);
            }
            for(const update of input.bookingAcknowledgements ?? []){
              const booking=data.bookings.find(row=>row.id===update.id&&row.branchId===branch.id);
              if(!booking||update.status!=='Seated'||['Rejected','Cancelled'].includes(booking.status))error(409,'This booking can no longer be seated. Review its status.');
              booking.status='Seated';
            }
            branch.catalog=input;branch.publishedAt=new Date().toISOString();await commit(data);return {publishedAt:branch.publishedAt};
          }
          if(!branch.catalog||input.terminal!==branch.catalog.terminal)error(403,'Publish this branch from its assigned register first.');
          if(path==='/api/commerce/register/inbox'&&req.method==='POST')return {orders:data.orders.filter(row=>row.branchId===branch.id&&active(row)).map(staffOrder),bookings:data.bookings.filter(row=>row.branchId===branch.id&&!['Cancelled','Rejected','Seated'].includes(row.status)).map(staffOrder)};
          if(path==='/api/commerce/register/decision'&&req.method==='POST'){
            const row=[...data.orders,...data.bookings].find(row=>row.branchId===branch.id&&row.id===input.id);if(!row)error(404,'Request unavailable.');
            if(row.kind==='Order'&&!['Rejected'].includes(input.status)||row.kind==='Booking'&&!['Confirmed','Rejected','Seated'].includes(input.status))error(400,'Choose a valid request action.');
            if(['Completed','Cancelled','Rejected','Seated'].includes(row.status)){if(row.status!==input.status)error(409,'This request is already closed.');return {saved:true};}
            if(row.kind==='Order'&&row.status!=='Pending')error(409,'Cancel an accepted order from its bill, so kitchen and stock stay correct.');
            if(input.status==='Rejected'&&!clean(input.reason))error(400,'Enter a reason for the customer.');
            row.status=input.status;row.reason=clean(input.reason,200);await commit(data);return {saved:true};
          }
        }
        error(404,'Unknown online ordering route.');
      });
      res.end(JSON.stringify(result));
    }catch(e){if(e.code){log(e);res.statusCode=500;res.end(JSON.stringify({error:'The ordering service could not save this request. Please retry.'}));}
      else{res.statusCode=e.status ?? 400;res.end(JSON.stringify({error:e.message || 'The request could not be completed.'}));}}
  };
}
