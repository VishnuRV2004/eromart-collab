import {addReportDays, reportDay, reportMoney} from './reports-model.mjs';

const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const dateLabel = day => new Date(day+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'});
const percent = new Intl.NumberFormat('en-IN',{style:'percent',maximumFractionDigits:1});
const shortMoney = amount => new Intl.NumberFormat('en-IN',{
  style:'currency',currency:'INR',notation:'compact',maximumFractionDigits:1,
}).format(amount/100);
const palette = ['#385d83','#588876','#839bb5','#987c53','#6e7291','#9ca6ad'];
const dayMs = 86400000;

export function salesSeries(documents,{from,to}) {
  const days = (Date.parse(to)-Date.parse(from))/dayMs+1;
  if (!Number.isSafeInteger(days) || days < 1) return [];
  const step = Math.ceil(days/7);
  const bins = Array.from({length:days===1?6:Math.ceil(days/step)},(_,index)=>{
    if (days===1) {
      const start = String(index*4).padStart(2,'0');
      return {label:start+':00',period:start+':00 to '+String(index*4+3).padStart(2,'0')+':59',net:0,bills:0,refunds:0};
    }
    const start=addReportDays(from,index*step);
    const end=addReportDays(from,Math.min(days-1,(index+1)*step-1));
    return {label:dateLabel(start),period:start===end?dateLabel(start):dateLabel(start)+' to '+dateLabel(end),net:0,bills:0,refunds:0};
  });
  for (const document of documents) {
    if (document.date < from || document.date > to) continue;
    const index = days===1 ? Math.floor(new Date(document.createdAt).getHours()/4)
      : Math.floor((Date.parse(document.date)-Date.parse(from))/dayMs/step);
    const bin = bins[index];
    if (!bin) continue;
    bin.net += document.total;
    if (document.kind==='Refund') bin.refunds++;
    else bin.bills++;
  }
  return bins;
}

export function salesLine(bins) {
  if (!bins.some(bin=>bin.bills||bin.refunds)) return '<p class="muted">No sales or returns in this period.</p>';
  const min=Math.min(0,...bins.map(bin=>bin.net)),max=Math.max(0,...bins.map(bin=>bin.net));
  const span=Math.max(1,max-min);
  const y=amount=>5+90*(max-amount)/span;
  const points=bins.map((bin,index)=>({x:100*(index+.5)/bins.length,y:y(bin.net),...bin}));
  const trace=points.map(p=>`${p.x}% ${p.y}%`);
  const area=[`${points[0].x}% ${y(0)}%`,...trace,`${points.at(-1).x}% ${y(0)}%`].join(',');
  const line=[...points.map(p=>`${p.x}% ${p.y-.8}%`), ...points.toReversed().map(p=>`${p.x}% ${p.y+.8}%`)].join(',');
  return `<div class="insight-line" role="group" aria-label="Net sales line chart">
    <div class="insight-axis" aria-hidden="true">
      <span style="top:5%">${shortMoney(max)}</span>
      ${min!==max?`<span style="top:95%">${shortMoney(min)}</span>`:''}
    </div>
    <div class="insight-line-plot">
      <i class="insight-zero" style="top:${y(0)}%" aria-hidden="true"></i>
      <i class="insight-line-fill" style="clip-path:polygon(${area})" aria-hidden="true"></i>
      <i class="insight-line-stroke" style="clip-path:polygon(${line})" aria-hidden="true"></i>
      ${points.map((p,index)=>`<span tabindex="0" role="img" class="insight-point ${index===0?'first':index===points.length-1?'last':''}"
        style="left:${p.x}%;top:${p.y}%" aria-label="${escape(p.period)} · ${reportMoney(p.net)}"
        data-tip="${escape(p.period)} · ${reportMoney(p.net)}"></span>`).join('')}
    </div>
    <div class="insight-line-labels" style="--columns:${bins.length}">
      ${bins.map(bin=>`<span>${escape(bin.label)}</span>`).join('')}
    </div>
  </div>`;
}

export function activityGrid(receipts) {
  const counts=Array.from({length:7},()=>Array(6).fill(0));
  for (const receipt of receipts) {
    if (receipt.deletedAt || !reportDay(receipt.createdAt)) continue;
    const time=new Date(receipt.createdAt);
    counts[(time.getDay()+6)%7][Math.floor(time.getHours()/4)]++;
  }
  return counts;
}

export function activityHeatmap(counts) {
  const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const times=['00:00','04:00','08:00','12:00','16:00','20:00'];
  const max=Math.max(0,...counts.flat());
  if (!max) return '<p class="muted">No completed bills in this period.</p>';
  return `<table class="insight-heatmap" aria-label="Completed bills by weekday and time">
    <thead><tr><th scope="col">Day</th>${times.map(time=>`<th scope="col">${time}</th>`).join('')}</tr></thead>
    <tbody>${counts.map((row,i)=>`<tr><th scope="row">${days[i]}</th>${row.map((count,j)=>{
      const intensity=count?Math.ceil(4*count/max):0;
      const title=`${days[i]} ${times[j]} · ${count} ${count===1?'bill':'bills'}`;
      return `<td title="${title}" class="intensity-${intensity}">${count||'–'}</td>`;
    }).join('')}</tr>`).join('')}</tbody>
  </table><p class="insight-note">Each column covers four hours in local time.</p>`;
}

export function shareChart(items,{label,ring=false,net=0}={}) {
  if (!items.length) return '<p class="muted">No records in this period.</p>';
  const total=items.reduce((sum,item)=>sum+Math.max(0,item.amount),0);
  let end=0;
  const parts=items.map(({name,amount},index)=>{
    const portion=total?Math.max(0,amount)/total:0;
    const start=end;
    end+=100*portion;
    return {name,amount,portion,start,end,color:palette[index%palette.length]};
  });
  const active=parts.filter(p=>p.portion>0);
  const stops=active.map((part,index)=>`${part.color} ${part.start}% ${index===active.length-1?100:part.end}%`).join(',');
  const shape=ring
    ? `<div class="insight-ring" aria-hidden="true" style="background:${total?`conic-gradient(${stops})`:'#edf1f5'}">
        <div><small>Net collected</small><strong>${shortMoney(net)}</strong></div>
      </div>`
    : total?`<div class="insight-share-strip" aria-hidden="true">${active.map(p=>`<i style="width:${p.portion*100}%;background:${p.color}"></i>`).join('')}</div>`:'';
  return `<div class="insight-share ${ring?'is-ring':''}" role="group" aria-label="${escape(label)}">
    ${shape}<ul>${parts.map(p=>`<li><i style="--slice:${p.color}" aria-hidden="true"></i>
      <span>${escape(p.name)}${p.portion?` <small>${percent.format(p.portion)}</small>`:''}</span>
      <strong>${reportMoney(p.amount)}</strong></li>`).join('')}</ul>
  </div>
  ${parts.some(p=>p.amount<0)?'<p class="insight-note">Refund-heavy methods are listed as negatives. The ring shows positive net collections.</p>':''}`;
}

export function profitBridge({net,foodCost,waste,expenses,profit}) {
  let running=net;
  const steps=[{label:'Net sales',from:0,to:net,value:net}];
  for (const [label,cost] of [['Stock cost',foodCost],['Waste',waste],['Expenses',expenses]]) {
    steps.push({label,from:running,to:running-cost,value:-cost});
    running-=cost;
  }
  steps.push({label:profit<0?'Net loss':'Net profit',from:0,to:profit,value:profit});
  return steps;
}

export function waterfallChart(steps) {
  if (!steps.some(step=>step.value)) return '<p class="muted">No sales or recorded costs in this period.</p>';
  const endpoints=steps.flatMap(s=>[s.from,s.to]);
  const min=Math.min(0,...endpoints),max=Math.max(0,...endpoints);
  const pct=value=>100*(value-min)/Math.max(1,max-min);
  return `<div class="insight-waterfall" role="group" aria-label="Sales to estimated profit">
    <div class="insight-waterfall-plot" style="--columns:${steps.length}">
      <i class="insight-zero" aria-hidden="true" style="bottom:${pct(0)}%"></i>
      ${steps.map((step,i)=>`<div class="insight-waterfall-slot">
        <span class="insight-waterfall-bar ${i===steps.length-1&&step.value>=0?'positive':step.value<0?'negative':''}" tabindex="0" role="img"
          aria-label="${step.label} · ${reportMoney(step.value)}" title="${step.label} · ${reportMoney(step.value)}"
          style="bottom:${pct(Math.min(step.from,step.to))}%;height:${Math.abs(pct(step.from)-pct(step.to))}%"></span>
      </div>`).join('')}
    </div>
    <div class="insight-waterfall-labels" style="--columns:${steps.length}">
      ${steps.map(step=>`<span>${step.label}<strong title="${reportMoney(step.value)}">${shortMoney(step.value)}</strong></span>`).join('')}
    </div>
  </div>`;
}
