import {weekPlan,calendarOrders,planBake,completeBake,cancelBake,recipeCost,saveBakeryCost,foodLabelData,saveFoodLabel,recipeAllergens,dayOf,scheduleDelivery,finishDelivery} from './bakery.mjs';
import {findStock} from './kitchen.mjs';
import {saveRecipe} from './pos.mjs';

export function bakeryTools(ctx){
  const {getState,save,render,openModal,modal,status,print,header,money:m,escape:e,btn:b}=ctx;
  let start=dayOf(new Date()),tab='week';
  const field=(label,name,value='',attrs='')=>'<label>'+label+'<input name="'+name+'" value="'+e(value)+'" '+attrs+'></label>';
  const error='<p class="form-error" role="alert" hidden></p>';
  const options=(rows,valueKey='id',nameKey='name')=>rows.map(row=>'<option value="'+e(row[valueKey])+'">'+e(row[nameKey])+'</option>').join('');
  const recipes=()=>getState().menu.filter(row=>row.recipe?.length);
  function page(){
    const state=getState(),week=weekPlan(state,start);
    const controls=(recipes().some(row=>row.productionOutput)?b('Plan a batch','bake-new',true):b('Set up batch recipes','bake-setup',true))+b('Schedule delivery','bake-delivery-new');
    return header('Bakery planning','Plan the week, prepare a make sheet and close each batch once.',controls)+
      '<div class="controls operation-tabs">'+[['week','Weekly plan'],['recipes','Recipes & costs'],['history','Completed batches']].map(([key,label])=>b(label,'bake-tab:'+key,tab===key)).join('')+'</div>'+
      (tab==='week'?'<div class="filterbar"><label>Week starts<input type="date" id="bake-week" value="'+start+'" required></label></div><div class="bakery-week">'+week.map(day=>
        '<section class="panel bakery-day"><h2>'+e(new Date(day.date+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'}))+'</h2>'+
        (day.batches.length?day.batches.map(plan=>'<article class="batch-row"><b>'+e(plan.name)+'</b><span>'+plan.quantity+' units · recipe v'+plan.recipe.recipeVersion+'</span><small>'+e(plan.status)+'</small><div class="controls">'+b('Make sheet','bake-sheet:'+plan.id)+(plan.status==='Planned'?b('Complete batch','bake-complete:'+plan.id,true)+b('Cancel plan','bake-cancel:'+plan.id):b('Food label','bake-label:'+plan.id))+'</div></article>').join(''):'<p class="muted">No batches planned.</p>')+
        day.cakes.map(cake=>'<div class="pickup-row"><b>Cake pickup · '+e(cake.customerName)+'</b><span>'+e(cake.name)+' · '+e(cake.pickupAt.slice(11))+'</span></div>').join('')+
        (state.deliveries ?? []).filter(row=>dayOf(new Date(row.at))===day.date).map(row=>'<div class="pickup-row"><b>Delivery · '+e(row.customerName||state.cakeOrders.find(order=>order.id===row.orderId)?.customerName)+'</b><span>'+e(new Date(row.at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}))+' · '+e(row.address)+'</span><small>'+e(row.driver||'Driver unassigned')+' · '+row.status+'</small>'+(row.status==='Scheduled'?b('Mark delivered','bake-delivered:'+row.id):'')+'</div>').join('')+
        calendarOrders(state).filter(row=>row.requestedAt&&dayOf(new Date(row.requestedAt))===day.date).map(row=>'<div class="pickup-row"><b>'+e(row.mode)+' · '+e(row.customerName)+'</b><span>'+e(row.reference)+' · '+e(new Date(row.requestedAt).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}))+'</span></div>').join('')+'</section>').join('')+'</div>':tab==='recipes'?'<div class="table-wrap panel"><table><thead><tr><th>Recipe</th><th>Materials</th><th>Labour</th><th>Overhead</th><th>Total / yield</th><th>Allergens</th><th>Actions</th></tr></thead><tbody>'+recipes().map(item=>{
          const cost=recipeCost(state,item),allergens=recipeAllergens(state,item);
          return '<tr><td><b>'+e(item.name)+'</b><br>Version '+e(item.recipeVersion ?? 1)+'</td><td>'+m(cost.material)+(cost.unpriced?'<br><small>Some purchase costs missing</small>':'')+'</td><td>'+m(cost.labour)+'</td><td>'+m(cost.overhead)+'</td><td>'+m(cost.total)+' / '+e(item.recipeYield ?? 1)+'</td><td>'+e(allergens.contains.join(', ')||'No declared allergens')+(allergens.unknown.length?'<br><small>Review '+e(allergens.unknown.join(', '))+'</small>':'')+'</td><td>'+b('Costs & history','bake-cost:'+item.id)+(!item.productionOutput?b('Enable batch stock','bake-enable:'+item.id):'')+b('Label details','bake-label-config:'+item.id)+'</td></tr>';
        }).join('')+'</tbody></table>'+(recipes().length?'':'<p>Add a recipe under Stock → Ingredients first. Choose prepared stock for batch production.</p>')+'</div>':
        '<div class="table-wrap panel"><table><thead><tr><th>Batch</th><th>Product</th><th>Output</th><th>Material cost</th><th>Total estimate</th><th>Expiry</th><th>Actions</th></tr></thead><tbody>'+(state.bakePlans ?? []).filter(row=>row.status==='Completed').slice().reverse().map(row=>'<tr><td>'+e(row.batch)+'</td><td>'+e(row.name)+'</td><td>'+row.output+' / '+row.quantity+'</td><td>'+m(row.materialCost)+'</td><td>'+m(row.totalEstimate)+'</td><td>'+e(row.expiry)+'</td><td>'+b('Make sheet','bake-sheet:'+row.id)+b('Food label','bake-label:'+row.id)+'</td></tr>').join('')+'</tbody></table></div>')+
      '<p class="module-note">Inventory uses actual material cost. Labour and overhead are recipe estimates, kept separate from actual payroll and expenses in profit reports.</p>';
  }
  function sheet(plan){
    return '<article class="print-body make-sheet"><h1>'+e(plan.name)+' · make sheet</h1><p>'+e(plan.date)+' · '+plan.quantity+' units · recipe version '+plan.recipe.recipeVersion+'</p><p>'+e(getState().kitchen.locations.find(row=>row.id===plan.location)?.name)+'</p><table><thead><tr><th>Ingredient</th><th>Quantity</th></tr></thead><tbody>'+plan.estimate.ingredients.map(row=>'<tr><td>'+e(row.name)+'</td><td>'+row.qty+' '+e(row.unit)+'</td></tr>').join('')+'</tbody></table><p>'+e(plan.recipe.instructions||'No preparation instructions recorded.')+'</p><p>Contains: '+e(plan.allergens.contains.join(', ')||'Review ingredient declarations')+'</p><p>'+e(plan.notes)+'</p><p>Materials '+m(plan.status==='Completed'?plan.materialCost:plan.estimate.material)+' · Labour '+m(plan.estimate.labour)+' · Overhead '+m(plan.estimate.overhead)+'</p>'+(plan.status==='Completed'?'<p>Batch '+e(plan.batch)+' · usable output '+plan.output+' · expires '+e(plan.expiry)+'</p>':'<p>Prepared by ____________________ Checked by ____________________</p>')+'</article>';
  }
  function action(key,id){
    const state=getState();
    if(key==='bake-setup'){
      openModal('Set up bakery production','<ol><li>Add ingredients and record their quantities, purchase costs and expiry dates under Stock → Ingredients.</li><li>Choose Set recipe for a finished menu item. Enter ingredients and the number of usable units the recipe makes.</li><li>In Bakery planning → Recipes & costs, choose Enable batch stock. Planned batches then produce finished stock for billing.</li></ol><div class="controls">'+b('Open Ingredients','bake-ingredients',true)+b('Close','close')+'</div>');return true;
    }
    if(key==='bake-ingredients'){modal.close();ctx.openIngredients();return true;}
    if(key==='bake-enable'){
      openModal('Use prepared stock for this recipe','<p>Sales will issue finished stock instead of drawing raw ingredients again. Existing finished quantities are retained. Complete planned batches to replenish this item.</p><form id="bake-enable-form" data-id="'+e(id)+'">'+error+'<button class="primary">Enable batch stock</button></form>');return true;
    }
    if(key==='bake-tab'){tab=id;render();return true;}
    if(key==='bake-new'){
      const products=recipes().filter(item=>item.productionOutput);
      openModal('Plan a production batch','<form id="bake-plan-form"><label>Finished item<select name="productId" required>'+options(products)+'</select></label>'+field('Planned date','date',start,'type="date" required')+field('Usable units planned','quantity',1,'type="number" min="1" max="100000" required')+'<label>Kitchen<select name="location">'+options(state.kitchen.locations)+'</select></label><label>Notes<textarea name="notes" maxlength="300"></textarea></label><p>The recipe, version, costs and allergen declarations are copied into this plan. Enable prepared-stock output on the recipe first.</p>'+error+'<button class="primary">Save plan</button></form>');return true;
    }
    if(key==='bake-complete'){
      const plan=state.bakePlans.find(row=>row.id===id);if(!plan)throw new Error('Batch unavailable.');
      openModal('Complete '+plan.name,'<form id="bake-complete-form" data-id="'+id+'">'+field('Usable units produced','output',plan.quantity,'type="number" min="0" max="'+plan.quantity+'" required')+field('Batch code','batch','','maxlength="60" required')+field('Expiry / use by','expiry','','type="date" required')+field('Production note','reason','Batch completed','maxlength="200" required')+'<p>Completing posts ingredients once, using the earliest usable expiry first. Expired lots cannot be used. Production and batch tracking become active for this kitchen inventory.</p>'+error+'<button class="primary">Complete batch and update stock</button></form>');return true;
    }
    if(key==='bake-sheet'){const plan=state.bakePlans.find(row=>row.id===id);if(plan)print(sheet(plan));return true;}
    if(key==='bake-cancel'){save(next=>cancelBake(next,id));render();status('Plan cancelled. Stock is unchanged.');return true;}
    if(key==='bake-cost'){
      const item=findStock(state,id);openModal(item.name+' · costs & history','<form id="bake-cost-form" data-id="'+e(id)+'">'+field('Labour cost per recipe yield (₹)','labour',(item.bakeryCost?.labour ?? 0)/100,'type="number" min="0" step=".01" required')+field('Overhead cost per recipe yield (₹)','overhead',(item.bakeryCost?.overhead ?? 0)/100,'type="number" min="0" step=".01" required')+'<p>These estimates apply to '+(item.recipeYield ?? 1)+' units. Saving creates a new recipe version; existing plans keep their original copy.</p>'+error+'<button class="primary">Save new cost version</button></form><h3>Previous versions</h3>'+(item.recipeHistory ?? []).slice().reverse().map(row=>'<details><summary>Version '+e(row.version ?? 1)+' · '+e(new Date(row.endedAt).toLocaleString('en-IN'))+'</summary><p>'+e(row.instructions)+'</p><ul>'+row.recipe.map(part=>'<li>'+e(findStock(state,part.id)?.name||part.id)+' · '+part.qty+'</li>').join('')+'</ul><p>Yield '+e(row.yield ?? 1)+' · labour '+m(row.bakeryCost?.labour ?? 0)+' · overhead '+m(row.bakeryCost?.overhead ?? 0)+'</p></details>').join(''));return true;
    }
    if(key==='bake-label-config'){
      const item=findStock(state,id),f=item.foodLabel ?? {};
      openModal('Packaged food label · '+item.name,'<form id="bake-label-form" data-id="'+e(id)+'">'+field('Net quantity with unit','netQuantity',f.netQuantity,'required placeholder="e.g. 400 g"')+field('MRP including taxes (₹)','mrp',(f.mrp ?? 0)/100,'type="number" min="0" step=".01" required')+
        ['ingredients','nutrition','storage','mayContain','contact','declaration'].map(name=>'<label>'+({ingredients:'Ingredient statement (in descending weight order)',nutrition:'Nutrition statement',storage:'Storage instructions',mayContain:'May contain / cross-contact declaration',contact:'Customer care contact',declaration:'Veg / non-veg and other required declarations'})[name]+'<textarea name="'+name+'" maxlength="1500"'+(['ingredients','nutrition','contact','declaration'].includes(name)?' required':'')+'>'+e(f[name])+'</textarea></label>').join('')+'<p>Manufacturer details and FSSAI number come from Settings. Ingredient-level allergens follow the batch recipe. Review the label for the product before printing.</p>'+error+'<button class="primary">Save label details</button></form>');return true;
    }
    if(key==='bake-label'){
      const plan=state.bakePlans.find(row=>row.id===id),data=foodLabelData(state,plan);
      if(data.missing.length){openModal('Complete label details','<p>Before printing, add: '+e(data.missing.join(', '))+'.</p><div class="controls">'+b('Edit product label','bake-label-config:'+plan.productId)+b('Close','close')+'</div>');return true;}
      print('<article class="print-body food-label"><h2>'+e(data.name)+'</h2><p>'+e(data.business)+'<br>'+e(data.address)+'</p><p>FSSAI Lic. No. '+e(data.fssai)+'</p><p>Ingredients: '+e(data.ingredients)+'</p><p>Contains: '+e(data.allergens.contains.join(', ')||'None declared in the recipe')+'</p>'+(data.mayContain?'<p>May contain: '+e(data.mayContain)+'</p>':'')+'<p>'+e(data.nutrition)+'</p><p>Net quantity '+e(data.netQuantity)+' · MRP '+m(data.mrp)+' (inclusive of all taxes)</p><p>Batch '+e(data.batch)+' · Packed '+e(data.packed)+' · Use by '+e(data.expiry)+'</p><p>'+e(data.storage)+'</p><p>Customer care: '+e(data.contact)+'</p><p>'+e(data.declaration)+'</p></article>');return true;
    }
    if(key==='bake-delivery-new'){
      openModal('Schedule customer delivery','<form id="bake-delivery-form"><label>Customer order<select name="orderId" required>'+options([...state.cakeOrders.filter(row=>row.status!=='Cancelled').map(row=>({id:'cake:'+row.id,name:row.number+' · '+row.customerName})),...calendarOrders(state).map(row=>({id:'online:'+row.id,name:row.reference+' · '+row.customerName}))])+'</select></label>'+field('Delivery date and time','at','','type="datetime-local" required')+field('Full delivery address','address','','maxlength="400" required')+field('Driver / person responsible','driver','','maxlength="80"')+error+'<button class="primary">Save delivery schedule</button></form>');return true;
    }
    if(key==='bake-delivered'){save(next=>finishDelivery(next,id));render();status('Delivery completed.');return true;}
    return false;
  }
  function submit(form,data){
    const values=Object.fromEntries(data),paise=value=>Math.round(Number(value)*100);
    if(form.id==='bake-plan-form')save(next=>planBake(next,{...values,quantity:Number(values.quantity)}));
    else if(form.id==='bake-enable-form')save(next=>{const item=findStock(next,form.dataset.id);saveRecipe(next,item.id,item.recipe,{yield:item.recipeYield ?? 1,productionOutput:true});});
    else if(form.id==='bake-complete-form')save(next=>completeBake(next,form.dataset.id,{...values,output:Number(values.output)}));
    else if(form.id==='bake-cost-form')save(next=>saveBakeryCost(next,form.dataset.id,{labour:paise(values.labour),overhead:paise(values.overhead)}));
    else if(form.id==='bake-label-form')save(next=>saveFoodLabel(next,form.dataset.id,{...values,mrp:paise(values.mrp)}));
    else if(form.id==='bake-delivery-form')save(next=>{const [source,orderId]=values.orderId.split(':');return scheduleDelivery(next,{...values,source,orderId});});
    else return false;
    modal.close();render();status('Bakery details saved.');return true;
  }
  return {page,action,submit,change:target=>{if(target.id==='bake-week'){start=target.value;render();return true;}return false;}};
}
