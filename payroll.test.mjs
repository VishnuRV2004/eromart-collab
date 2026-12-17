import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {newPayroll,changePayroll,publicPayroll,blankPayrollInput,calculateSalary,payrollMoney,payrollCsv,payrollDay,validMonth,validDay} from './app/payroll-model.mjs';
import {eromartServer} from './server.mjs';
import {initialState} from './app/pos.mjs';
import {accountingJournal,applyRegisterWork,kitchenWorkspaces} from './app/accounts.mjs';

const now=new Date('2026-12-18T10:00:00Z'),month='2026-11';
const employee=(id,basis='Monthly',changes={})=>({id,name:'Sample '+id,cat:'c2',role:'Cashier',type:'Full-time',basis,rate:2400000,allow:300000,ot:15000,join:'2026-06-01',exit:'',phone:'',account:'',mode:'Bank transfer',...changes});
const command=(db,fields)=>({...fields,version:db.version,operationId:crypto.randomUUID()});
function fixture(){let db=newPayroll();const post=fields=>{const outcome=changePayroll(db,command(db,fields),now);db=outcome.payroll;return outcome;};post({action:'employee.save',employee:employee('EMP001')});return {get db(){return db},post};}

test('monthly, daily and hourly salaries use exact paise and manual deductions',()=>{
  const db=newPayroll(),a={...blankPayrollInput(db),present:23.5,leave:1.5,ot:1.25,bonus:101,advance:1,pf:2,esi:3,pt:4,tds:5,other:6};
  const monthly=calculateSalary(employee('m'),a,db);
  assert.equal(monthly.base,2307692);assert.equal(monthly.allowance,288462);assert.equal(monthly.overtime,18750);assert.equal(monthly.net,2614984);
  assert.equal(calculateSalary(employee('d','Daily',{rate:45000,allow:0}),a,db).base,1125000);
  assert.equal(calculateSalary(employee('h','Hourly',{rate:8500,allow:0}),{...a,hours:168.25},db).base,1430125);
  assert.equal(payrollMoney('123.45'),12345);assert.throws(()=>payrollMoney('1.001'));assert.throws(()=>payrollMoney('1e3'));
});

test('employee IDs and category names stay unique and failed input never changes state',()=>{
  const f=fixture(),before=structuredClone(f.db);
  for(const fields of [{action:'employee.save',employee:employee('emp001')},{action:'employee.save',employee:employee('constructor')},
    {action:'employee.save',employee:employee('EMP002','Monthly',{rate:1.1})},{action:'employee.save',id:'EMP001',employee:employee('EMP999')},
    {action:'category.save',name:'cashier',desc:''},{action:'defaults.save',days:NaN,hours:208},
    {action:'monthly.save',month,id:'EMP001',inputs:{...blankPayrollInput(f.db),present:27}}]) {
    assert.throws(()=>f.post(fields));assert.deepEqual(f.db,before);
  }
  const result=f.post({action:'category.save',name:'New role',desc:'Support'});const category=result.payroll.cats.at(-1);
  assert.match(category.id,/^[0-9a-f-]{36}$/);f.post({action:'category.save',id:category.id,name:'Updated role',desc:'Updated'});
  assert.equal(f.db.cats.at(-1).id,category.id);
});

test('daily attendance excludes future and ineligible dates, replaces undated totals and protects tracked counts',()=>{
  const f=fixture();f.post({action:'employee.save',employee:employee('H','Hourly',{rate:8500,allow:0,join:'2026-11-02'})});
  f.post({action:'monthly.save',month,id:'EMP001',inputs:{...blankPayrollInput(f.db),present:26,bonus:100}});
  f.post({action:'daily.save',month,date:'2026-11-01',marks:{EMP001:'Present'}});
  assert.equal(f.db.attendance[month].EMP001.present,1);assert.equal(f.db.attendance[month].EMP001.bonus,100);
  f.post({action:'daily.save',month,date:'2026-11-02',marks:{EMP001:'Absent',H:'Present'}});
  assert.equal(f.db.attendance[month].H.hours,8);
  f.post({action:'daily.save',month,date:'2026-11-02',marks:{EMP001:'Present',H:'Absent'}});
  assert.equal(f.db.attendance[month].EMP001.present,2);assert.equal(f.db.attendance[month].H.hours,0);
  const before=structuredClone(f.db);
  for(const fields of [{action:'daily.save',month:'2026-12',date:'2026-12-19',marks:{EMP001:'Present',H:'Present'}},
    {action:'daily.save',month,date:'2026-11-03',marks:{EMP001:'Present'}},
    {action:'monthly.save',month,id:'EMP001',inputs:{...f.db.attendance[month].EMP001,present:20}},
    {action:'employee.save',id:'EMP001',employee:employee('EMP001','Monthly',{join:'2026-11-04'})}]) {
    assert.throws(()=>f.post(fields));assert.deepEqual(f.db,before);
  }
});

test('approval locks source inputs and historical salaries survive employee and category edits',()=>{
  const f=fixture();f.post({action:'monthly.save',month,id:'EMP001',inputs:{...blankPayrollInput(f.db),present:26,pf:10000}});
  assert.throws(()=>f.post({action:'approve',month}),/Calculate/);
  f.post({action:'calculate',month});const approved=f.post({action:'approve',month});
  assert.equal(approved.commands.length,1);const snapshot=structuredClone(f.db.runs[month].rows);
  assert.throws(()=>f.post({action:'monthly.save',month,id:'EMP001',inputs:{...blankPayrollInput(f.db),present:1}}),/locked/);
  assert.throws(()=>f.post({action:'daily.save',month,date:'2026-11-01',marks:{EMP001:'Present'}}),/locked/);
  f.post({action:'employee.save',id:'EMP001',employee:employee('EMP001','Monthly',{name:'New name',rate:9999999})});
  f.post({action:'category.save',id:'c2',name:'New category name',desc:''});
  assert.deepEqual(f.db.runs[month].rows,snapshot);assert.equal(f.db.runs[month].id,'PR-202611');
});

test('daily recalculation rejects negative salaries atomically and rounds derived hourly time exactly',()=>{
  const f=fixture();f.post({action:'monthly.save',month,id:'EMP001',inputs:{...blankPayrollInput(f.db),present:26,advance:2000000}});
  const before=structuredClone(f.db);
  assert.throws(()=>f.post({action:'daily.save',month,date:'2026-11-01',marks:{EMP001:'Present'}}),/deductions/);assert.deepEqual(f.db,before);
  f.post({action:'monthly.save',month,id:'EMP001',inputs:{...blankPayrollInput(f.db),present:26}});
  f.post({action:'employee.save',employee:employee('H','Hourly',{rate:8500,allow:0})});
  f.post({action:'defaults.save',days:3,hours:1});
  f.post({action:'daily.save',month,date:'2026-11-01',marks:{EMP001:'Present',H:'Present'}});assert.equal(f.db.attendance[month].H.hours,0.33);
  f.post({action:'daily.save',month,date:'2026-11-02',marks:{EMP001:'Present',H:'Present'}});assert.equal(f.db.attendance[month].H.hours,0.67);
});

test('stale versions, repeated operation keys and duplicate payments cannot post twice',()=>{
  const f=fixture(),request=command(f.db,{action:'monthly.save',month,id:'EMP001',inputs:{...blankPayrollInput(f.db),present:26}});
  const first=changePayroll(f.db,request,now);assert.equal(changePayroll(first.payroll,request,now).repeated,true);
  assert.throws(()=>changePayroll(first.payroll,{...request,inputs:{...request.inputs,present:25}},now),/already used/);
  assert.throws(()=>changePayroll(first.payroll,command(f.db,{action:'calculate',month}),now),/another window/);
  assert.equal(publicPayroll(first.payroll).operations,undefined);
  f.post({action:'monthly.save',month,id:'EMP001',inputs:{...blankPayrollInput(f.db),present:26}});f.post({action:'calculate',month});f.post({action:'approve',month});
  const pay=command(f.db,{action:'pay',month,id:'EMP001',mode:'Cash',date:'2026-12-18',ref:'Cash-1'}),posted=changePayroll(f.db,pay,now);
  assert.equal(posted.payroll.runs[month].status,'Paid');assert.equal(posted.commands[0].net,2700000);
  assert.equal(changePayroll(posted.payroll,pay,now).commands.length,0);
  assert.throws(()=>changePayroll(posted.payroll,command(posted.payroll,{action:'pay',month,mode:'Cash',date:'2026-12-18'}),now),/unpaid/);
});

test('partial and bulk payments use employee methods, validate dates, and reconcile accounting once',()=>{
  const f=fixture();f.post({action:'employee.save',employee:employee('EMP002','Daily',{rate:45000,allow:0,mode:'Cash'})});
  for(const id of ['EMP001','EMP002'])f.post({action:'monthly.save',month,id,inputs:{...blankPayrollInput(f.db),present:26,advance:id==='EMP001'?10000:0,pf:id==='EMP001'?50000:0}});
  f.post({action:'calculate',month});const approval=f.post({action:'approve',month});const before=structuredClone(f.db);
  assert.throws(()=>f.post({action:'pay',month,mode:'Cash',date:'2026-12-19'}));assert.deepEqual(f.db,before);
  const first=f.post({action:'pay',month,id:'EMP001',mode:'Bank transfer',date:'2026-12-18',ref:'Bank-123'});assert.equal(f.db.runs[month].status,'Part-paid');
  const last=f.post({action:'pay',month,mode:'Employee preferred method',date:'2026-12-18',ref:''});assert.equal(f.db.runs[month].status,'Paid');assert.equal(last.commands[0].method,'Cash');
  const state=initialState([]),commands=[...approval.commands,...first.commands,...last.commands].map(row=>({...row,kitchen:'main'}));
  for(const row of commands){applyRegisterWork(state,row);applyRegisterWork(state,row);}
  assert.equal(state.kitchen.expenses.length,1);assert.equal(state.payrollPayouts.length,2);
  const journal=accountingJournal(state),balance=account=>journal.flatMap(row=>row.lines).filter(row=>row.account===account).reduce((n,row)=>n+row.debit-row.credit,0);
  assert.equal(balance('Wages expense'),3870000);assert.equal(balance('Wages payable'),0);assert.equal(balance('PF payable'),-50000);
  assert.equal(balance('Staff advances receivable'),-10000);assert.equal(balance('Cash'),-1170000);assert.equal(balance('Bank'),-2640000);
});

test('CSV protects formulas and uses approved snapshots; dates follow the register timezone',()=>{
  const f=fixture();f.post({action:'employee.save',id:'EMP001',employee:employee('EMP001','Monthly',{name:' =SUM(A1)'})});
  f.post({action:'monthly.save',month,id:'EMP001',inputs:{...blankPayrollInput(f.db),present:26}});
  assert.match(payrollCsv(f.db,month),/"'=SUM\(A1\)"/);assert.match(payrollCsv(f.db,month),/"27000.00"/);
  assert.equal(payrollDay('2026-12-17T20:00:00Z'),'2026-12-18');assert.equal(validMonth('2026-13'),false);assert.equal(validDay('2026-02-29'),false);
});

test('authenticated HTTP workflow persists across restart, serializes writes, and delivers payroll work once',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'eromart-payroll-'));let server,origin;
  const start=async()=>{server=eromartServer({directory,ownerKey:'payroll-owner',registerKey:'payroll-register'});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;};
  const stop=()=>new Promise(resolve=>server.close(resolve));await start();t.after(async()=>{await stop();await rm(directory,{recursive:true,force:true});});
  const request=async(path,data,key='payroll-owner')=>{const response=await fetch(origin+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});return {status:response.status,body:await response.json()};};
  const route='/api/back-office/payroll-workspace';assert.equal((await request(route,undefined,'payroll-register')).status,401);
  let db=(await request(route)).body.payroll;assert.equal(db.emps.length,0);
  const create=command(db,{action:'employee.save',employee:employee('EMP001')});const [a,b]=await Promise.all([request(route,create),request(route,create)]);
  assert.equal(a.status,200);assert.equal(b.status,200);db=b.body.payroll;assert.equal(db.emps.length,1);assert.equal(db.operations,undefined);
  const concurrent=await Promise.all(['One','Two'].map(name=>request(route,command(db,{action:'category.save',name,desc:''}))));
  assert.deepEqual(concurrent.map(row=>row.status).sort(),[200,409]);db=(await request(route)).body.payroll;
  const write=async fields=>{const result=await request(route,command(db,fields));assert.equal(result.status,200,JSON.stringify(result.body));db=result.body.payroll;};
  const terminal=crypto.randomUUID(),state=initialState([]);
  const sync=await request('/api/sync',{terminal,revision:1,receipts:[],refunds:[],collections:[],stock:[],creditDue:0,workspaces:kitchenWorkspaces(state)},'payroll-register');assert.equal(sync.status,200);
  await write({action:'monthly.save',month,id:'EMP001',inputs:{...blankPayrollInput(db),present:26}});await write({action:'calculate',month});await write({action:'approve',month});
  await write({action:'pay',month,mode:'UPI',date:payrollDay(),ref:'Fixture-1'});
  await stop();await start();const restored=(await request(route)).body.payroll;assert.equal(restored.runs[month].status,'Paid');assert.equal(restored.version,db.version);
  const queued=await request('/api/register/work',{terminal,results:[]},'payroll-register');assert.equal(queued.body.commands.length,2);
  for(const row of queued.body.commands)applyRegisterWork(state,row);assert.equal(state.payrollPayouts[0].method,'UPI');
  const acknowledged=await request('/api/register/work',{terminal,results:queued.body.commands.map(row=>({id:row.id,status:'Applied'}))},'payroll-register');assert.equal(acknowledged.body.commands.length,0);
});
