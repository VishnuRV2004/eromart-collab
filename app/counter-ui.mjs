import {closingPreview,closeRegister,pickupPlanner,localDay} from './closing.mjs';
import {cakeConfirmation,whatsappLink} from './sharing.mjs';
import {saveCombo,quoteCombo,addCombo,removeCombo} from './combos.mjs';
import {availableUnits,updateShift} from './pos.mjs';

export function counterTools(ctx) {
  const {escape:e,money:m,btn:b,openModal,modal,status,save,render,navigate,print}=ctx;
  let closingId='',step='review',review,historyLimit=12;
  const row=(label,value)=>'<div class="closing-row"><span>'+e(label)+'</span><strong>'+value+'</strong></div>';
  function closingPage(){
    const state=ctx.getState();
    const saved=(state.closings ?? []).find(record=>record.id===closingId);
    const current=closingPreview(state),data=saved ?? current,s=data.summary;
    const cards=[['Sales today',m(s.netSales),'Completed bills, after sales refunds','mint'],
      ['Cake advances',m(s.netAdvances),'Received today, less advance refunds','sky'],
      ['Refunds today',m(s.salesRefunds+s.advanceRefunded),'Sales refunds and cake advance refunds','rose'],
      ['Unpaid bills',m(data.unpaid.total),'Open bills, credit and future cake balances','oat']];
    const title=saved?'Closing saved':'Daily closing';
    const date=new Date((saved?.day ?? s.day)+'T12:00:00').toLocaleDateString('en-IN',{dateStyle:'medium'});
    const details='<section class="panel closing-details"><h2>Understand today’s totals</h2>'+row('Completed bills',String(s.billCount))+row('Billed sales',m(s.sales))+
      row('Sales refunds',m(s.salesRefunds))+row('Net tax',m(s.netTax))+row('Cake advances received',m(s.advanceReceived))+row('Cake advance refunds',m(s.advanceRefunded))+
      row('Credit collected today',m(s.creditCollections))+row('Cancelled order income',m(s.retainedIncome))+
      '<p>Sales include credit bills. Cake advances are money received, not another sale. Previously paid advances are not collected again at pickup.</p></section>';
    const payments='<section class="panel closing-details"><h2>Money received today</h2>'+s.byMethod.map(payment=>row(payment.method,m(payment.total))).join('')+row('Net received',m(s.collected))+
      '<p>Includes credit collections and cake advances. Refunds reduce the original payment method.</p></section>';
    const unpaid='<section class="panel closing-details"><h2>Bills that stay open</h2>'+[['Restaurant bills',data.unpaid.open],['Customer credit',data.unpaid.credit],['Cake pickup balances',data.unpaid.cakes]].map(([label,rows])=>
      row(label+' · '+rows.length,m(rows.reduce((value,item)=>value+item.total,0)))+
      (rows.length?'<details><summary>View '+e(label.toLowerCase())+'</summary>'+rows.map(item=>row(item.label,m(item.total))).join('')+'</details>':'')).join('')+
      '<p>These are unpaid balances across all dates. Closing keeps the bills and future cake bookings open.</p></section>';
    const drawer='<section class="panel closing-details"><h2>Cash in this drawer</h2><p>Since '+e(new Date(data.drawer.openedAt).toLocaleString('en-IN'))+
      (data.drawer.shiftId?' · current shift':' · no opening float recorded')+'. These drawer totals can cover a different period from today’s sales.</p>'+
      row('Opening float',m(data.drawer.opening))+row('Extra cash in',m(data.drawer.cashIn))+row('Cash out',m(data.drawer.cashOut))+row('Expected cash',m(data.drawer.expected))+'</section>';
    const history=(state.closings ?? []).length?'<section class="panel closing-details"><h2>Previous closings</h2><div class="closing-history">'+state.closings.slice(0,historyLimit).map(record=>
      '<button data-action="closing-view:'+record.id+'"><span>'+e(new Date(record.closedAt).toLocaleString('en-IN'))+'</span><b>Counted '+m(record.counted)+'</b><small>Difference '+m(record.difference)+'</small></button>').join('')+'</div>'+(state.closings.length>historyLimit?b('Show older closings','closing-more'):'')+'</section>':'';
    let action;
    if(saved)action='<section class="panel closing-details closing-success"><h2>Register closed</h2>'+row('Cash counted',m(saved.counted))+row('Difference',m(saved.difference))+
      (saved.notes?'<p>'+e(saved.notes)+'</p>':'')+'<p>Daily figures are a snapshot at closing time. They are not new sales or payments.</p><div class="controls">'+b('Print closing','closing-print:'+saved.id,true)+b('Back to today','closing-new')+'</div></section>';
    else if(step==='count')action='<section class="panel closing-details"><h2>2. Count the cash</h2><form id="closing-form" data-operation="'+crypto.randomUUID()+'">'+
      '<label>Cash counted (₹)<input name="counted" inputmode="decimal" type="number" min="0" step=".01" required autocomplete="off"></label><output id="closing-difference" aria-live="polite">Enter the cash physically in the drawer.</output>'+
      '<label>Note about a difference<input name="notes" maxlength="200" placeholder="Required if counted cash is different"></label>'+
      (current.unpaid.total?'<label class="check"><input name="acknowledged" type="checkbox" required> Keep the unpaid bills and future cake balances open</label>':'')+
      '<p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+b('Back to review','closing-review')+'<button class="primary">Save closing</button></div></form></section>';
    else action='<section class="panel closing-details"><h2>1. Review, then count</h2><p>Check today’s activity and any unpaid bills. Then count the cash in the drawer.</p>'+
      (current.unpaid.pendingPayments?'<p class="form-error">Resolve pending online payments before saving a closing.</p>':'')+'<div class="controls">'+b('Count cash','closing-count',true)+
      (!state.shifts.some(shift=>!shift.closedAt)?b('Record opening float','shift-open'):'')+'</div></section>';
    return ctx.header(title,date)+(saved?'':'<ol class="closing-steps" aria-label="Closing steps"><li'+(step==='review'?' aria-current="step"':'')+'>Review</li><li'+(step==='count'?' aria-current="step"':'')+'>Count cash</li><li>Save and print</li></ol>')+
      '<div class="metrics closing-metrics">'+cards.map(([label,value,detail,tone])=>'<article class="panel metric" data-tone="'+tone+'"><span>'+label+'</span><strong>'+value+'</strong><small>'+detail+'</small></article>').join('')+'</div>'+
      action+'<div class="closing-grid">'+drawer+payments+unpaid+details+'</div>'+history;
  }
  function printClosing(record){
    const s=record.summary;
    const paperRow=(label,value)=>'<div class="receipt-row"><span>'+e(label)+'</span><strong>'+value+'</strong></div>';
    print('<article class="print-body receipt-sheet"><header class="receipt-business"><h2>'+e(ctx.getState().receiptSettings?.name || 'Eromart')+'</h2><p>Daily closing · '+e(record.day)+'</p></header>'+
      '<p>'+e(new Date(record.closedAt).toLocaleString('en-IN'))+'</p>'+(record.staff?'<p>Closed by '+e(record.staff)+'</p>':'')+'<section class="receipt-totals">'+paperRow('Net sales today',m(s.netSales))+paperRow('Cake advances, net',m(s.netAdvances))+
      paperRow('Sales refunds',m(s.salesRefunds))+paperRow('Cake advance refunds',m(s.advanceRefunded))+paperRow('Credit collections',m(s.creditCollections))+
      s.byMethod.map(item=>paperRow(item.method,m(item.total))).join('')+paperRow('Unpaid balances',m(record.unpaid.total))+
      paperRow('Opening float',m(record.drawer.opening))+paperRow('Expected drawer cash',m(record.drawer.expected))+paperRow('Cash counted',m(record.counted))+paperRow('Difference',m(record.difference))+
      '</section>'+(record.notes?'<p>'+e(record.notes)+'</p>':'')+'<p>Day totals at this closing. Drawer totals since '+e(new Date(record.drawer.openedAt).toLocaleString('en-IN'))+'. Unpaid bills stay open.</p></article>');
  }
  function shareCake(id){
    const state=ctx.getState(),order=state.cakeOrders.find(row=>row.id===id);
    if(!order)throw new Error('This cake order is unavailable.');
    openModal('Share cake confirmation','<form id="share-form"><label>Customer phone<input name="phone" type="tel" required value="'+e(order.phone)+'"></label>'+
      '<label>Message<textarea name="message" rows="12" required>'+e(cakeConfirmation(state,order))+'</textarea></label><p>Review the recipient and message. WhatsApp opens with a draft; choose Send there when ready.</p>'+
      '<p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+b('Back','cake:'+id)+'<button class="primary">Continue to WhatsApp</button></div><a data-share-link hidden target="_blank" rel="noopener noreferrer">Open WhatsApp draft</a></form>');
  }
  const checkboxItems=(index,selected=[])=>ctx.getState().menu.map(item=>'<label class="check"><input type="checkbox" name="options-'+index+'" value="'+e(item.id)+'"'+(selected.includes(item.id)?' checked':'')+'> '+e(item.name)+' · '+m(item.price)+(item.active?'':' · paused')+'</label>').join('');
  function groupFields(index,group={}){
    return '<fieldset data-combo-group="'+index+'"><legend>Choice '+(index+1)+'</legend><label>Choice name<input name="label-'+index+'" required maxlength="60" value="'+e(group.label || (index===0?'Main item':index===1?'Drink':'Side'))+'"></label>'+
      '<div class="operation-fields"><label>Quantity<input name="qty-'+index+'" type="number" min="1" max="10" value="'+(group.qty ?? 1)+'" required></label><label>Extra charge (₹)<input name="charge-'+index+'" type="number" min="0" step=".01" value="'+((group.charge ?? 0)/100)+'" required></label></div>'+
      '<label class="check"><input name="optional-'+index+'" type="checkbox"'+(group.optional?' checked':'')+'> Optional, with a No thanks choice</label><details><summary>Select the available items</summary><div class="combo-options">'+checkboxItems(index,group.options)+'</div></details>'+b('Remove choice','combo-group-remove:'+index)+'</fieldset>';
  }
  function comboEditor(id){
    const combo=(ctx.getState().combos ?? []).find(row=>row.id===id);
    openModal(combo?'Edit combo':'Create combo','<form id="combo-form" data-id="'+e(combo?.id || '')+'"><label>Combo name<input name="name" required maxlength="80" value="'+e(combo?.name)+'"></label>'+
      '<label>Combo price before tax (₹)<input name="price" type="number" min=".01" step=".01" max="999999" required value="'+(combo?combo.price/100:'')+'"></label>'+
      '<label class="check"><input name="active" type="checkbox"'+(combo?.active!==false?' checked':'')+'> Available in billing</label><div id="combo-groups">'+(combo?.groups ?? [{},{}]).map((group,index)=>groupFields(index,group)).join('')+'</div>'+
      '<div class="controls">'+b('Add choice','combo-group-add')+'</div><p>Customers choose one item from each choice. Extra charges apply only when that choice is selected. Stock uses the actual chosen items.</p>'+
      '<p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+b('Back','combos')+'<button class="primary">Save combo</button></div></form>');
  }
  function manageCombos(){
    openModal('Meal combos','<p>Create a meal with choices such as a main item, drink and optional side.</p><div class="combo-list">'+(ctx.getState().combos ?? []).map(combo=>
      '<div class="closing-row"><span>'+e(combo.name)+' · '+m(combo.price)+(combo.active?'':' · paused')+'</span>'+b('Edit','combo-edit:'+combo.id)+'</div>').join('')+'</div><div class="dialog-actions">'+b('Create combo','combo-new',true)+'</div>');
  }
  function pickCombo(id){
    const order=ctx.ensureOrder(),state=ctx.getState(),combo=(state.combos ?? []).find(row=>row.id===id&&row.active);
    if(!combo||order.gateway)throw new Error('Choose an available combo on an open bill.');
    openModal(combo.name,'<form id="combo-pick-form" data-id="'+id+'" data-order-id="'+order.id+'"><p>Meal price '+m(combo.price)+' before tax</p>'+combo.groups.map(group=>
      '<fieldset><legend>'+e(group.label)+' · '+group.qty+(group.charge?' · +'+m(group.charge):'')+'</legend>'+
      (group.optional?'<label class="combo-choice"><input type="radio" name="'+group.id+'" value="" checked> No thanks</label>':'')+group.options.map(id=>{
        const item=state.menu.find(row=>row.id===id);if(!item)return '';
        const available=availableUnits(state,item,order.location);const disabled=!item.active || available!==undefined&&available<group.qty;
        return '<label class="combo-choice"><input type="radio" name="'+group.id+'" value="'+e(id)+'"'+(!group.optional?' required':'')+(disabled?' disabled':'')+'> '+e(item.name)+(disabled?' · unavailable':'')+'</label>';
      }).join('')+'</fieldset>').join('')+'<output id="combo-quoted">Choose your items</output><p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+b('Cancel','close')+'<button class="primary">Add meal to bill</button></div></form>');
  }
  function action(key,id){
    switch(key){
      case 'closing-open':closingId='';step='review';navigate('Closing');break;
      case 'closing-count':review=closingPreview(ctx.getState());step='count';closingId='';render();document.querySelector('#closing-form [name=counted]').focus();break;
      case 'closing-more':historyLimit+=12;render();break;
      case 'closing-review':case 'closing-new':closingId='';step='review';render();break;
      case 'closing-view':closingId=id;render();break;
      case 'closing-print':{const record=ctx.getState().closings.find(row=>row.id===id);if(record)printClosing(record);break;}
      case 'shift-open':openModal('Opening cash','<form id="shift-open-form"><label>Opening float (₹)<input name="amount" type="number" min="0" step=".01" required></label><p class="form-error" role="alert" hidden></p><div class="dialog-actions"><button class="primary">Start shift</button></div></form>');break;
      case 'cake-share':shareCake(id);break;
      case 'combos':manageCombos();break;
      case 'combo-new':comboEditor();break;
      case 'combo-edit':comboEditor(id);break;
      case 'combo-group-add':{const holder=document.querySelector('#combo-groups');const indices=[...holder.children].map(row=>Number(row.dataset.comboGroup));if(indices.length>=5)throw new Error('Use up to five choices.');const index=Math.max(-1,...indices)+1;holder.insertAdjacentHTML('beforeend',groupFields(index));break;}
      case 'combo-group-remove':document.querySelector('[data-combo-group="'+id+'"]').remove();break;
      case 'combo-pick':pickCombo(id);break;
      case 'combo-remove':save(next=>removeCombo(ctx.orderIn(next),id));render();break;
      default:return false;
    }
    return true;
  }
  function submit(form,data){
    const paise=value=>Math.round(Number(value)*100);
    switch(form.id){
      case 'closing-form':{
        const record=save(next=>closeRegister(next,{counted:paise(data.get('counted')),notes:data.get('notes'),acknowledged:data.has('acknowledged'),token:review?.token,operationId:form.dataset.operation}));
        closingId=record.id;step='review';render();status('Closing saved. Unpaid bills remain open.');break;
      }
      case 'shift-open-form':save(next=>updateShift(next,'open',paise(data.get('amount'))));modal.close();render();status('Shift opened.');break;
      case 'share-form':{
        const link=whatsappLink(data.get('phone'),data.get('message'));
        const fallback=form.querySelector('[data-share-link]');fallback.href=link;fallback.hidden=false;
        window.open(link,'_blank','noopener,noreferrer');status('Your message draft is ready. Review and send it in WhatsApp.');break;
      }
      case 'combo-form':{
        const groups=[...form.querySelectorAll('[data-combo-group]')].map(row=>{const i=row.dataset.comboGroup;return {label:data.get('label-'+i),qty:Number(data.get('qty-'+i)),charge:paise(data.get('charge-'+i)),optional:data.has('optional-'+i),options:data.getAll('options-'+i)};});
        save(next=>saveCombo(next,{name:data.get('name'),price:paise(data.get('price')),active:data.has('active'),groups},form.dataset.id||undefined));manageCombos();status('Combo saved.');break;
      }
      case 'combo-pick-form':{
        save(next=>{const order=next.orders.find(row=>row.id===form.dataset.orderId);return addCombo(next,order,form.dataset.id,Object.fromEntries(data));});
        modal.close();render();status('Meal added to the bill.');break;
      }
      default:return false;
    }
    return true;
  }
  function input(target){
    if(target.form?.id==='closing-form'&&target.name==='counted'){
      const value=Math.round(Number(target.value)*100),difference=value-(review?.drawer.expected ?? 0);
      document.querySelector('#closing-difference').textContent=target.value===''?'Enter the cash physically in the drawer.':difference===0?'Cash matches the expected amount.':(difference<0?'Cash short by ':'Extra cash ')+m(Math.abs(difference));
      target.form.elements.notes.required=target.value!==''&&difference!==0;
    }
    if(target.form?.id==='combo-pick-form'){
      try{const quote=quoteCombo(ctx.getState(),target.form.dataset.id,Object.fromEntries(new FormData(target.form)));document.querySelector('#combo-quoted').textContent='Meal total '+m(quote.total)+' before tax';}catch{document.querySelector('#combo-quoted').textContent='Choose an item for each required choice';}
    }
  }
  return {closingPage,action,submit,input,pickupPlanner,
    comboCards:()=>'<div class="combo-cards">'+(ctx.getState().combos ?? []).filter(row=>row.active).map(row=>'<button type="button" data-action="combo-pick:'+row.id+'"><b>'+e(row.name)+'</b><span>'+m(row.price)+'</span><small>Choose your meal</small></button>').join('')+'</div>'};
}
