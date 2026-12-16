import {onlineCatalog,importOnlineOrder,cancelOnlineOrder} from './online.mjs';
import {seatDiningTable} from './tables-model.mjs';
import {mainKitchen} from './kitchen.mjs';

export function onlineTools(ctx){
  const {getState,save,render,openModal,modal,status,header,money:m,escape:e,btn:b}=ctx;
  let syncing=false,problem='',lastSent=0;
  const field=(label,name,value='',attrs='')=>'<label>'+label+'<input name="'+name+'" value="'+e(value)+'" '+attrs+'></label>';
  const error='<p class="form-error" role="alert" hidden></p>';
  const settings=()=>getState().online;
  async function api(path,input){
    const config=settings();if(!config?.key||!config?.branchId)throw new Error('Connect this branch before publishing or receiving orders.');
    const response=await fetch((config.server||'')+path,{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(12000)});
    const result=await response.json();if(!response.ok)throw new Error(result.error||'Online ordering could not complete the request.');return result;
  }
  function page(){
    const state=getState(),config=settings(),inbox=config?.inbox ?? {orders:[],bookings:[]};
    return header('Customer orders','Website, delivery requests and table bookings in one queue.',b('Branch connection','online-connect')+b('Publish & refresh','online-refresh',true))+
      '<div class="online-intro panel"><div><h2>'+(config?.branchId?'This register is connected':'Connect your customer ordering site')+'</h2><p>'+(config?.lastPublished?'Last published '+e(new Date(config.lastPublished).toLocaleString('en-IN')):'Create a branch in owner controls, then pair this register and publish its menu.')+'</p>'+'<p role="status" data-online-problem>'+e(problem)+'</p>'+'</div><div class="controls"><a class="button" href="'+e(config?.server||'')+'/shop" target="_blank" rel="noopener">Customer site</a><a class="button" href="'+e(config?.server||'')+'/online-admin" target="_blank" rel="noopener">Owner branch controls</a></div></div>'+
      '<h2>Orders to prepare</h2><div class="online-order-grid">'+inbox.orders.filter(row=>!state.online?.results?.some(result=>result.id===row.id&&['Cancelled','Rejected'].includes(result.status))&&!state.receipts.some(receipt=>receipt.external?.id===row.id)).map(row=>{
        const local=state.orders.find(order=>order.external?.id===row.id);
        return '<article class="panel online-order"><header><h3>'+e(row.reference)+'</h3><span class="badge">'+e(row.source)+' · '+e(local?'On this register':row.status)+'</span></header><p><b>'+e(row.customerName)+'</b> · '+e(row.phone)+'</p><p>'+e(row.mode)+(row.requestedAt?' · preferred '+e(new Date(row.requestedAt).toLocaleString('en-IN')):'')+'</p>'+(row.address?'<p>'+e(row.address)+'</p>':'')+'<ul>'+row.quote.lines.map(line=>'<li>'+e(line.qty)+' × '+e(line.name)+'</li>').join('')+'</ul><div class="closing-row"><span>'+e(row.prepaid?'Prepaid by marketplace':'Payment due at pickup / delivery')+'</span><strong>'+m(row.quote.total)+'</strong></div>'+(row.notes?'<p>'+e(row.notes)+'</p>':'')+'<div class="controls">'+(local?b('Open bill','online-open:'+local.id,true)+b('Cancel order','online-cancel:'+row.id):b('Accept into billing','online-accept:'+row.id,true)+b('Reject','online-reject:'+row.id))+'</div></article>';
      }).join('')+'</div>'+(inbox.orders.length?'':'<div class="panel"><p>No customer orders waiting. Publishing keeps the site’s availability up to date.</p></div>')+
      '<h2>Table requests</h2><div class="online-order-grid">'+inbox.bookings.filter(row=>!config.bookingResults?.some(result=>result.id===row.id&&result.status==='Seated')).map(row=>'<article class="panel online-order"><h3>'+e(row.reference)+' · '+e(row.status)+'</h3><p>'+e(row.customerName)+' · '+e(row.phone)+'</p><p>'+row.guests+' guests · '+e(new Date(row.at).toLocaleString('en-IN'))+'</p><p>Table '+e(state.dining?.tables.find(table=>table.id===row.tableId)?.name||row.tableId)+'</p><div class="controls">'+(row.status==='Pending'?b('Confirm booking','online-book-confirm:'+row.id,true):b('Seat guests','online-book-seat:'+row.id,true))+b('Reject booking','online-book-reject:'+row.id)+'</div></article>').join('')+'</div><p class="module-note">An accepted order is saved on this device before it is acknowledged to the site. Reconnecting resumes updates. Website orders are unpaid until normal settlement; signed prepaid marketplace orders use marketplace clearing.</p>';
  }
  async function sync({announce=false}={}){
    const config=settings();if(!config?.branchId||!config.key||syncing||!navigator.onLine)return;
    syncing=true;
    const button=document.querySelector('[data-action="online-refresh"]');if(button){button.disabled=true;button.textContent='Updating…';}
    try{
      const state=getState();
      let payload=config.pendingPublication;
      // Preserve the exact publication across a lost reply; never reuse its revision for changed data.
      if(!payload){save(next=>{next.online.revision=(next.online.revision ?? 0)+1;next.online.pendingPublication=onlineCatalog(next,{branchId:next.online.branchId,location:next.online.location,terminal:next.online.terminal,revision:next.online.revision});});payload=settings().pendingPublication;}
      const result=await api('/api/commerce/register/publish',payload);
      if(settings().branchId!==config.branchId)return;
      save(next=>{next.online.lastPublished=result.publishedAt;delete next.online.pendingPublication;});
      const inbox=await api('/api/commerce/register/inbox',{branchId:config.branchId,terminal:config.terminal});
      save(next=>{next.online.inbox=inbox;});problem='';lastSent=Date.now();
      if(announce)status('Menu published and customer requests refreshed.');
      if(ctx.currentPage()==='Online'&&!modal.open&&!document.activeElement?.matches('input,select,textarea'))render();
    }catch(error){problem=error.name==='TypeError'||error.name==='TimeoutError'?'Connection unavailable. Billing stays available; updates will retry.':error.message;const notice=document.querySelector('[data-online-problem]');if(notice)notice.textContent=problem;if(announce)status(problem);}
    finally{syncing=false;const current=document.querySelector('[data-action="online-refresh"]');if(current){current.disabled=false;current.textContent='Publish & refresh';}}
  }
  async function decision(id,decision,reason){const config=settings();await api('/api/commerce/register/decision',{branchId:config.branchId,terminal:config.terminal,id,status:decision,reason});await sync({announce:true});}
  function action(key,id){
    const state=getState(),inbox=settings()?.inbox;
    if(key==='online-connect'){
      const config=settings() ?? {};
      openModal('Connect customer ordering','<form id="online-connect-form">'+field('Online hub address (blank = this server)','server',config.server,'type="url" placeholder="https://orders.example.com"')+field('Branch ID from owner controls','branchId',config.branchId,'required')+field('Register access key','key',config.key||state.sync?.key,'type="password" autocomplete="off" required')+'<label>Kitchen for orders<select name="location">'+state.kitchen.locations.map(row=>'<option value="'+e(row.id)+'"'+(row.id===(config.location||mainKitchen)?' selected':'')+'>'+e(row.name)+'</option>').join('')+'</select></label><p>Each branch is paired to one register. A separate branch can use its own register and stock. Owner keys are never placed on the public site.</p>'+error+'<button class="primary">Save branch connection</button></form>');return true;
    }
    if(key==='online-refresh'){
      if(!navigator.onLine){problem='You are offline. Billing and printing still work; customer updates resume after reconnection.';status(problem);render();}
      else sync({announce:true});return true;
    }
    if(key==='online-open'){ctx.openOrder(id);return true;}
    if(key==='online-accept'){
      const remote=inbox?.orders.find(row=>row.id===id);if(!remote)throw new Error('Refresh to load this order.');
      const result=save(next=>importOnlineOrder(next,remote));
      if(result.receipt){ctx.openReceipt(result.receipt);status('This order has already been billed.');return true;}
      ctx.openOrder(result.order.id);sync();status('Order saved in billing. Send its KOT when preparation should start.');return true;
    }
    if(['online-cancel','online-reject','online-book-reject'].includes(key)){
      openModal('Cancel / reject customer request','<form id="online-reject-form" data-id="'+id+'" data-kind="'+key+'">'+field('Reason shown to customer','reason','','required maxlength="200"')+'<p>Prepared food is recorded as waste. Prepaid marketplace cancellations must be resolved with that provider first.</p>'+error+'<button class="primary">Confirm cancellation / rejection</button></form>');return true;
    }
    if(key==='online-book-confirm'){decision(id,'Confirmed').catch(error=>status(error.message));return true;}
    if(key==='online-book-seat'){
      const booking=inbox?.bookings.find(row=>row.id===id);if(!booking)throw new Error('Booking unavailable.');
      if(Math.abs(new Date(booking.at)-new Date())>90*60000)throw new Error('Seat this booking within 90 minutes of its reservation time.');
      const result=save(next=>{
        const existing=next.orders.find(row=>row.bookingId===booking.id);if(existing)return existing;
        const order=seatDiningTable(next,booking.tableId,booking.guests,'Counter staff');order.bookingId=booking.id;order.note='Booking '+booking.reference+' · '+booking.customerName;
        (next.online.bookingResults ??= []).push({id:booking.id,status:'Seated'});return order;
      });
      sync();ctx.openOrder(result.id);status('Guests seated. The booking update is saved for sync.');return true;
    }
    return false;
  }
  function submit(form,data){
    if(form.id==='online-connect-form'){
      const values=Object.fromEntries(data);let server='';if(values.server.trim()){
        const url=new URL(values.server.trim()),local=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
        if(!(url.protocol==='https:'||local&&url.protocol==='http:')||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Enter an HTTPS server origin, or a local HTTP server.');server=url.origin===location.origin?'':url.origin;
      }
      if(!/^[0-9a-f-]{36}$/i.test(values.branchId))throw new Error('Copy the branch ID from the owner controls.');
      const current=settings();
      if(current?.branchId&&current.branchId!==values.branchId&&(getState().receipts.length||getState().orders.length||getState().stockMovements.length))throw new Error('Use a fresh register profile for another branch so stock and reports stay separate.');
      if(current?.location&&current.location!==values.location&&getState().orders.some(row=>row.external))throw new Error('Finish customer orders before changing their kitchen.');
      save(next=>{next.online={...next.online,server,key:values.key.trim(),branchId:values.branchId,location:values.location,terminal:current?.terminal||crypto.randomUUID(),revision:current?.revision ?? 0,results:current?.results ?? []};delete next.online.pendingPublication;});modal.close();render();sync({announce:true});return true;
    }
    if(form.id==='online-reject-form'){
      const reason=String(data.get('reason')).trim();if(!reason)throw new Error('Enter a reason.');
      if(form.dataset.kind==='online-cancel'){save(next=>cancelOnlineOrder(next,form.dataset.id,reason));modal.close();render();sync({announce:true});}
      else {const button=form.querySelector('.primary');if(button.disabled)return true;button.disabled=true;decision(form.dataset.id,'Rejected',reason).then(()=>{if(form.isConnected)modal.close();render();}).catch(error=>{form.querySelector('.form-error').hidden=false;form.querySelector('.form-error').textContent=error.message;}).finally(()=>button.disabled=false);}
      return true;
    }
    return false;
  }
  return {page,action,submit,sync,tick:()=>{if(Date.now()-lastSent>20000)sync();}};
}
