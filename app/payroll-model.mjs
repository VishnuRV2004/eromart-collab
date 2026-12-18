export const payrollTabs=['Overview','Employees','Attendance & inputs','Monthly payroll','Payslips','Categories & settings'];
export const payrollMethods=['Bank transfer','Cash','UPI'];
export const inputFields=['scheduled','present','leave','hours','ot','bonus','advance','pf','esi','pt','tds','other'];
export const moneyFields=['bonus','advance','pf','esi','pt','tds','other'];
export const payrollDay=(value=new Date())=>new Date(value).toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'});
export const monthEnd=month=>month+'-'+String(new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate()).padStart(2,'0');
export const validDay=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(+new Date(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export const validMonth=value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value)&&value>='2000-01'&&value<='2199-12';
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const text=(value,max,required=false)=>{if(typeof value!=='string'||value.trim().length>max||required&&!value.trim())fail('Enter valid text'+(required?' in every required field.':'.'));return value.trim();};
const amount=value=>Number.isSafeInteger(value)&&value>=0&&value<=100000000000;
const quantity=(value,max)=>Number.isFinite(value)&&value>=0&&value<=max&&Math.abs(value*100-Math.round(value*100))<0.000001;
export function payrollMoney(value) {
  const s=String(value??'').trim();if(!/^\d+(?:\.\d{1,2})?$/.test(s))fail('Enter an amount with up to two decimal places.');
  const [whole,decimal='']=s.split('.'),result=Number(whole)*100+Number(decimal.padEnd(2,'0'));
  if(!amount(result))fail('Enter a valid salary amount.');return result;
}
export function newPayroll() {
  const cats=[['c1','Management','Manager, supervisor','#e5ebf5'],['c2','Cashier','Billing and counter staff','#e6f2ea'],['c3','Service','Waiters and captains','#fff0df'],['c4','Kitchen','Chef and kitchen assistants','#e9eff8'],['c5','Bakery','Bakers and production staff','#f6e9ec'],['c6','Housekeeping','Cleaning and support','#eef1f5'],['c7','Delivery','Delivery personnel','#e5f1f1']];
  return {version:0,cats:cats.map(([id,name,desc,color])=>({id,name,desc,color})),emps:[],attendance:{},dailyAttendance:{},runs:{},settings:{days:26,hours:208},audit:[]};
}
export const payrollEligible=(e,month)=>e.join<=monthEnd(month)&&(!e.exit||e.exit>=month+'-01');
export const payrollLocked=(db,month)=>Boolean(db.runs[month]&&db.runs[month].status!=='Draft');
export const blankPayrollInput=db=>({scheduled:db.settings.days,present:0,leave:0,hours:0,ot:0,bonus:0,advance:0,pf:0,esi:0,pt:0,tds:0,other:0});
export const dailyTracked=(db,id,month)=>Object.entries(db.dailyAttendance).some(([d,marks])=>d.startsWith(month+'-')&&Object.hasOwn(marks,id));
export const dailyPresent=(db,id,month)=>Object.entries(db.dailyAttendance).filter(([d,marks])=>d.startsWith(month+'-')&&marks[id]==='Present').length;
export function validPayrollInput(a) {
  return a&&inputFields.every(key=>Object.hasOwn(a,key))&&['scheduled','present','leave'].every(key=>quantity(a[key],31))&&
    a.scheduled>=1&&a.present+a.leave<=a.scheduled+0.000001&&quantity(a.hours,744)&&quantity(a.ot,744)&&moneyFields.every(key=>amount(a[key]));
}
const rounded=(a,b,divisor)=>Number((BigInt(a)*BigInt(b)+BigInt(divisor)/2n)/BigInt(divisor));
export function calculateSalary(e,a,db) {
  if(!validPayrollInput(a))fail('Enter valid scheduled days, payable days, hours and non-negative amounts.');
  const days=Math.round((a.present+a.leave)*100),scheduled=Math.round(a.scheduled*100);
  const base=e.basis==='Monthly'?rounded(e.rate,days,scheduled):rounded(e.rate,e.basis==='Daily'?days:Math.round(a.hours*100),100);
  const allowance=e.basis==='Monthly'?rounded(e.allow,days,scheduled):e.allow;
  const overtime=rounded(e.ot,Math.round(a.ot*100),100),gross=base+allowance+overtime+a.bonus;
  const deductions=moneyFields.filter(key=>key!=='bonus').reduce((n,key)=>n+a[key],0),net=gross-deductions;
  if(![base,allowance,overtime,gross,deductions].every(amount)||!Number.isSafeInteger(net))fail('Salary total is above the supported limit.');
  return {...e,category:db.cats.find(c=>c.id===e.cat)?.name||'Unassigned',a:{...a},base,allowance,overtime,gross,deductions,net,paid:false,payment:null};
}
export const draftPayrollRows=(db,month)=>db.emps.filter(e=>payrollEligible(e,month)&&db.attendance[month]?.[e.id]).map(e=>calculateSalary(e,db.attendance[month][e.id],db));
export const payrollRows=(db,month)=>payrollLocked(db,month)?db.runs[month].rows:draftPayrollRows(db,month);
export const payrollMissing=(db,month)=>db.emps.filter(e=>payrollEligible(e,month)&&!db.attendance[month]?.[e.id]);
export function payrollCsv(db,month) {
  const quote=value=>'"'+String(value??'').replace(/^(\s*[=+\-@])/,"'$1").replaceAll('"','""')+'"';
  const decimal=value=>(value/100).toFixed(2);
  return '\ufeff'+[['Month','Employee ID','Name','Category','Pay basis','Gross','Deductions','Net','Status','Payment mode','Payment date'],
    ...payrollRows(db,month).map(r=>[month,r.id,r.name,r.category,r.basis,decimal(r.gross),decimal(r.deductions),decimal(r.net),r.paid?'Paid':payrollLocked(db,month)?'Approved':'Draft',r.payment?.mode,r.payment?.date])]
    .map(row=>row.map(quote).join(',')).join('\r\n');
}

// All mutations run against a clone. The server persists the clone and accounting work together.
export function changePayroll(current,input,now=new Date()) {
  if(!input||typeof input!=='object'||typeof input.operationId!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.operationId))fail('Use a valid payroll operation key.');
  const fingerprint=JSON.stringify(input),old=current.operations?.find(row=>row.id===input.operationId);
  if(old){if(old.fingerprint!==fingerprint)fail('This operation key was already used for another change.',409);return {payroll:current,commands:[],repeated:true};}
  if(input.version!==current.version)fail('Payroll changed in another window. Refresh and review before saving.',409);
  const db=structuredClone(current),commands=[],month=input.month,stamp=now.toISOString(),today=payrollDay(now);
  const needsMonth=['monthly.save','daily.save','calculate','approve','pay'].includes(input.action);
  if(needsMonth&&!validMonth(month))fail('Choose a valid payroll month.');
  if(['monthly.save','daily.save','calculate','approve'].includes(input.action)&&payrollLocked(db,month))fail('Approved payroll is locked.',409);
  switch(input.action) {
    case 'employee.save': {
      const e=input.employee;if(!e||typeof e!=='object')fail('Enter employee details.');
      const existing=input.id?db.emps.find(row=>row.id===input.id):null;
      if(input.id&&!existing)fail('Employee unavailable.',404);
      const row={id:text(e.id,40,true),name:text(e.name,120,true),role:text(e.role,120,true),cat:e.cat,type:e.type,basis:e.basis,
        rate:e.rate,allow:e.allow,ot:e.ot,join:e.join,exit:e.exit||'',phone:text(e.phone??'',60),mode:e.mode,account:text(e.account??'',100)};
      if(!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(row.id)||Object.getOwnPropertyNames(Object.prototype).some(key=>key.toLowerCase()===row.id.toLowerCase())||existing&&row.id!==existing.id||db.emps.some(r=>r!==existing&&r.id.toLowerCase()===row.id.toLowerCase()))fail('Enter a unique employee ID. Existing IDs cannot change.');
      if(!db.cats.some(c=>c.id===row.cat)||!['Full-time','Part-time','Casual','Contract'].includes(row.type)||!['Monthly','Daily','Hourly'].includes(row.basis)||!payrollMethods.includes(row.mode))fail('Choose valid employee category, employment, pay basis and payment method.');
      if(!validDay(row.join)||row.exit&&(!validDay(row.exit)||row.exit<row.join)||!amount(row.rate)||!row.rate||![row.allow,row.ot].every(amount))fail('Enter valid employment dates and salary amounts.');
      if(Object.entries(db.dailyAttendance).some(([date,marks])=>Object.hasOwn(marks,row.id)&&(date<row.join||row.exit&&date>row.exit)))fail('Employment dates must include this employee’s recorded attendance.');
      if(existing)db.emps[db.emps.indexOf(existing)]=row;else {if(db.emps.length>=1000)fail('Employee limit reached.');db.emps.push(row);}break;
    }
    case 'category.save': {
      const name=text(input.name,80,true),desc=text(input.desc??'',240),existing=input.id?db.cats.find(c=>c.id===input.id):null;
      if(input.id&&!existing)fail('Category unavailable.',404);
      if(db.cats.some(c=>c!==existing&&c.name.toLowerCase()===name.toLowerCase()))fail('Category already exists.');
      if(existing)Object.assign(existing,{name,desc});else {if(db.cats.length>=100)fail('Category limit reached.');db.cats.push({id:crypto.randomUUID(),name,desc,color:'#e5ebf5'});}break;
    }
    case 'defaults.save':
      if(!quantity(input.days,31)||input.days<1||!quantity(input.hours,744))fail('Enter valid scheduled days and payable hours.');
      db.settings={days:input.days,hours:input.hours};break;
    case 'monthly.save': {
      const e=db.emps.find(e=>e.id===input.id),a=input.inputs;
      if(!e||!payrollEligible(e,month))fail('Choose an employee eligible for this month.');
      if(!validPayrollInput(a))fail('Enter valid scheduled days, payable days, hours and non-negative amounts.');
      if(dailyTracked(db,e.id,month)&&a.present!==dailyPresent(db,e.id,month))fail('Present days are calculated from saved daily attendance.');
      const value=Object.fromEntries(inputFields.map(k=>[k,a[k]]));if(calculateSalary(e,value,db).net<0)fail('Deductions exceed earnings.');
      (db.attendance[month]??={})[e.id]=value;break;
    }
    case 'daily.save': {
      const date=input.date,marks=input.marks;
      if(!validDay(date)||!date.startsWith(month+'-')||date>today||!marks||typeof marks!=='object'||Array.isArray(marks))fail('Choose a valid attendance date that is not in the future.');
      const list=db.emps.filter(e=>e.join<=date&&(!e.exit||e.exit>=date));
      if(!list.length||Object.keys(marks).length!==list.length||list.some(e=>!['Present','Absent'].includes(marks[e.id])))fail('Mark every eligible employee Present or Absent.');
      const previous=db.dailyAttendance;db.dailyAttendance={...previous,[date]:{...previous[date],...marks}};
      for(const e of list) {
        const a={...(db.attendance[month]?.[e.id]??blankPayrollInput(db))},old=a.present;a.present=dailyPresent(db,e.id,month);
        if(e.basis==='Hourly'&&(!Object.entries(previous).some(([d,m])=>d.startsWith(month+'-')&&Object.hasOwn(m,e.id))||old!==a.present))a.hours=rounded(Math.round(db.settings.hours*100),a.present*100,Math.round(db.settings.days*100))/100;
        if(!validPayrollInput(a)||calculateSalary(e,a,db).net<0)fail('Review scheduled days, paid leave and deductions for '+e.name+' in Monthly adjustments.');
        (db.attendance[month]??={})[e.id]=a;
      }break;
    }
    case 'calculate':case 'approve': {
      const rows=draftPayrollRows(db,month);
      if(!rows.length||payrollMissing(db,month).length||rows.some(r=>r.net<0))fail('Complete valid attendance inputs for every eligible employee first.');
      if(input.action==='approve'&&db.runs[month]?.status!=='Draft')fail('Calculate and review payroll before approval.',409);
      if(input.action==='calculate')db.runs[month]={id:'PR-'+month.replace('-',''),status:'Draft',rows:[]};
      else {
        const total=key=>rows.reduce((n,r)=>n+r[key],0),deductions=Object.fromEntries(moneyFields.filter(k=>k!=='bonus').map(k=>[k,rows.reduce((n,r)=>n+r.a[k],0)]));
        if(![total('gross'),total('net'),...Object.values(deductions)].every(amount))fail('Payroll total exceeds the supported limit.');
        db.runs[month]={id:'PR-'+month.replace('-',''),status:'Approved',rows,approvedAt:stamp};
        commands.push({id:db.runs[month].id+'-approve',kind:'payroll-workspace',event:'approve',run:db.runs[month].id,month,gross:total('gross'),deductions,createdAt:stamp});
      }break;
    }
    case 'pay': {
      const run=db.runs[month];if(!payrollLocked(db,month)||run.status==='Paid')fail('Choose an approved payroll with unpaid salaries.',409);
      if(!validDay(input.date)||input.date>today||!['Employee preferred method',...payrollMethods].includes(input.mode))fail('Enter a valid payment method and a payment date that is not in the future.');
      const ref=text(input.ref??'',100),list=run.rows.filter(r=>!r.paid&&(!input.id||r.id===input.id));if(!list.length)fail('Salary already paid or employee unavailable.',409);
      for(const row of list) {
        const method=input.mode==='Employee preferred method'?row.mode:input.mode;
        row.paid=true;row.payment={mode:method,date:input.date,ref,recordedAt:stamp};
        commands.push({id:run.id+'-pay-'+row.id,kind:'payroll-workspace',event:'pay',run:run.id,month,employeeId:row.id,employee:row.name,net:row.net,method,date:input.date,reference:ref,createdAt:stamp});
      }
      run.status=run.rows.every(r=>r.paid)?'Paid':'Part-paid';break;
    }
    default:fail('Unknown payroll action.');
  }
  db.version++;
  db.audit.push({id:input.operationId,action:input.action,month:month||undefined,employeeId:input.id,at:stamp});
  (db.operations??=[]).push({id:input.operationId,fingerprint});
  return {payroll:db,commands};
}
export function publicPayroll(db) {const {operations,...result}=db;return result;}
