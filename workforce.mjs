import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const derive=promisify(scrypt);
const digest=value=>createHash('sha256').update(value).digest('hex');
const roles={kitchen:['ticket'],stock:['count'],manager:['ticket','count']};
const dateOK=value=>{
  if (typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value;
};
const now=()=>new Date().toISOString();
const day=()=>new Date().toLocaleDateString('sv-SE');
const publicStaff=({id,login,name,role,kitchen,active,rate})=>({id,login,name,role,kitchen,active,rate});
const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
const whole=value=>Number.isSafeInteger(value)&&value>=0;

export function workforce({ fail }) {
  const sessions=new Map();
  const failures=new Map();
  const tables=data=>{
    data.staff ??= [];
    data.time ??= [];
    data.payroll ??= [];
    data.commands ??= [];
    return data;
  };
  const kitchenRows=data=>data.snapshot?.workspaces ?? [];
  const checkKitchen=(data,id)=>{
    const workspace=kitchenRows(data).find(item=>item.id===id);
    if (!workspace) fail(400,'Choose a synced kitchen.');
    return workspace;
  };
  function account(data,authorization) {
    const token=typeof authorization==='string'?authorization.match(/^Bearer ([0-9a-f]{64})$/)?.[1]:undefined;
    const session=token?sessions.get(digest(token)):undefined;
    const staff=session&&data.staff.find(item=>item.id===session.id&&item.active&&item.revision===session.revision);
    if (!staff||session.expires<=Date.now()) fail(401,'Sign in again with your staff account.');
    return staff;
  }
  async function createStaff(data,input) {
    const login=clean(input.login,40).toLowerCase();
    const name=clean(input.name,80);
    const supplied=typeof input.password==='string'?input.password:'';
    const existing=data.staff.find(item=>item.id===input.id);
    if (!/^[a-z0-9_.-]{3,40}$/.test(login)||!name||!Object.hasOwn(roles,input.role)||!whole(input.rate)||input.rate>100000000||
      (input.id&&!existing)||(!existing&&!supplied)||(supplied&&(supplied.length<12||supplied.length>160))) fail(400,'Enter a unique login, name, role, hourly rate and a password with at least 12 characters.');
    checkKitchen(data,input.kitchen);
    if (data.staff.some(item=>item!==existing&&item.login===login)) fail(409,'This login is already in use.');
    const row=existing ?? {id:randomUUID(),revision:0};
    Object.assign(row,{login,name,role:input.role,kitchen:input.kitchen,rate:input.rate,active:input.active!==false,revision:row.revision+1});
    if (supplied) {
      row.salt=randomBytes(16).toString('hex');
      row.password=(await derive(supplied,row.salt,64)).toString('hex');
    }
    if (!existing) data.staff.push(row);
    return publicStaff(row);
  }
  async function login(data,input,address) {
    const stamp=Date.now();
    for (const [key,record] of failures) if (stamp-record.since>60000) failures.delete(key);
    for (const [key,session] of sessions) if (session.expires<=stamp) sessions.delete(key);
    const tracker=failures.get(address) ?? {since:stamp,count:0};
    if (tracker.count>=12) fail(429,'Try signing in again in one minute.');
    tracker.count++;
    failures.set(address,tracker);
    const staff=data.staff.find(item=>item.active&&item.login===clean(input.login,40).toLowerCase());
    const password=typeof input.password==='string'?input.password.slice(0,160):'';
    const result=await derive(password,staff?.salt ?? 'eromart-inactive-account',64);
    if (!staff||!timingSafeEqual(result,Buffer.from(staff.password,'hex'))) fail(401,'Staff login or password is incorrect.');
    failures.delete(address);
    const token=randomBytes(32).toString('hex');
    sessions.set(digest(token),{id:staff.id,revision:staff.revision,expires:stamp+8*3600000});
    return {token};
  }
  function logout(authorization) {
    if (typeof authorization==='string'&&/^Bearer [0-9a-f]{64}$/.test(authorization)) sessions.delete(digest(authorization.slice(7)));
    return {signedOut:true};
  }
  function workspace(data,staff,location) {
    if (location&&location!==staff.kitchen) fail(403,'This kitchen is outside your assignment.');
    const scope=kitchenRows(data).find(row=>row.id===staff.kitchen);
    if (!scope) fail(403,'Your kitchen is temporarily unavailable.');
    const kinds=roles[staff.role];
    return {kitchen:{id:scope.id,name:scope.name},name:staff.name,role:staff.role,
      tickets:kinds.includes('ticket')?scope.tickets:[],stock:kinds.includes('count')?scope.stock:[],
      time:data.time.filter(row=>row.staffId===staff.id&&row.kitchen===staff.kitchen).map(({date,minutes,run})=>({date,minutes,locked:Boolean(run)})),
      requests:data.commands.filter(row=>row.staffId===staff.id&&row.kitchen===staff.kitchen)
        .map(({kind,status,createdAt,message})=>({kind,status,createdAt,message})).slice(-15).reverse()};
  }
  function timeEntry(data,staff,input) {
    workspace(data,staff,input.kitchen);
    if (!dateOK(input.date)||input.date>day()||!whole(input.minutes)||input.minutes<1||input.minutes>1440) {
      fail(400,'Enter a work date and up to 1,440 worked minutes.');
    }
    const sameDay=data.time.filter(row=>row.staffId===staff.id&&row.date===input.date);
    const existing=sameDay.find(row=>row.kitchen===staff.kitchen);
    if (existing?.run) fail(409,'This time entry is locked by payroll.');
    if (input.minutes+sameDay.filter(row=>row!==existing).reduce((total,row)=>total+row.minutes,0)>1440) fail(400,'Worked minutes exceed one day.');
    if (existing) existing.minutes=input.minutes;
    else data.time.push({id:randomUUID(),staffId:staff.id,kitchen:staff.kitchen,date:input.date,minutes:input.minutes});
    return {saved:true};
  }
  function request(data,staff,input) {
    const scope=workspace(data,staff,input.kitchen);
    if (!roles[staff.role].includes(input.kind)) fail(403,'Your role cannot perform this action.');
    const status=input.kind==='ticket'?scope.tickets.find(row=>row.id===input.target)?.status:'';
    const stock=input.kind==='count'?scope.stock.find(row=>row.id===input.target):undefined;
    if ((input.kind==='ticket'&&(!status||status==='Served'))||(input.kind==='count'&&!stock)) fail(403,'This record is outside your assigned kitchen or unavailable.');
    const reason=clean(input.reason,120);
    if (input.kind==='count'&&(!reason||!whole(input.quantity))) fail(400,'Enter a valid physical count and reason.');
    if (input.kind==='ticket'&&input.expected!==status) fail(409,'Refresh the kitchen before updating this ticket.');
    if (data.commands.some(row=>row.status==='Pending'&&row.kind===input.kind&&row.kitchen===staff.kitchen&&row.target===input.target)) {
      fail(409,'This record already has a pending change.');
    }
    const row={id:randomUUID(),kind:input.kind,target:input.target,expected:stock?stock.quantity:status,kitchen:staff.kitchen,
      staffId:staff.id,staffRevision:staff.revision,actor:staff.name,quantity:input.quantity,reason,createdAt:now(),status:'Pending'};
    data.commands.push(row);
    return {id:row.id,status:row.status};
  }
  function payroll(data,input) {
    if (input.action==='create') {
      checkKitchen(data,input.kitchen);
      if (!dateOK(input.from)||!dateOK(input.to)||input.from>input.to||input.to>day()) fail(400,'Choose a completed payroll period.');
      if (data.payroll.some(row=>row.kitchen===input.kitchen&&row.from<=input.to&&row.to>=input.from)) fail(409,'An existing run overlaps this kitchen and period.');
      const row={id:randomUUID(),kitchen:input.kitchen,from:input.from,to:input.to,status:'Draft',lines:[]};
      data.payroll.push(row);
      return row;
    }
    const row=data.payroll.find(item=>item.id===input.id);
    if (!row) fail(404,'Payroll run unavailable.');
    if (row.status==='Draft'&&input.action==='process') {
      const entries=data.time.filter(item=>!item.run&&item.kitchen===row.kitchen&&item.date>=row.from&&item.date<=row.to);
      if (!entries.length) fail(400,'No unprocessed time entries in this period.');
      const byStaff=new Map();
      for (const entry of entries.sort((a,b)=>a.date.localeCompare(b.date))) {
        const staff=data.staff.find(item=>item.id===entry.staffId);
        if (!staff||!staff.rate) fail(400,'Set an hourly rate for every employee in this run.');
        const current=byStaff.get(staff.id) ?? {staff:staff.name,minutes:0,rate:staff.rate,gross:0,days:[]};
        current.minutes+=entry.minutes;
        const next=Number((BigInt(current.minutes)*BigInt(staff.rate)+30n)/60n);
        current.days.push({date:entry.date,amount:next-current.gross});
        current.gross=next;
        byStaff.set(staff.id,current);
      }
      row.lines=[...byStaff.values()];
      row.gross=row.lines.reduce((sum,item)=>sum+item.gross,0);
      row.status='Processed';
      for (const entry of entries) entry.run=row.id;
    } else if (row.status==='Processed'&&input.action==='finalize') {
      row.status='Finalized';
      row.finalizedAt=now();
      const expenses=new Map();
      for (const line of row.lines) for (const entry of line.days) expenses.set(entry.date,(expenses.get(entry.date)??0)+entry.amount);
      data.commands.push({id:row.id+'-finalize',kind:'payroll',status:'Pending',kitchen:row.kitchen,
        createdAt:row.finalizedAt,run:row.id,gross:row.gross,expenses:[...expenses].map(([date,amount])=>({date,amount}))});
    } else if (row.status==='Finalized'&&input.action==='pay') {
      const reference=clean(input.reference,80);
      if (!reference) fail(400,'Enter the payout reference.');
      row.status='Paid';
      row.paidAt=now();
      row.reference=reference;
      data.commands.push({id:row.id+'-paid',kind:'payroll-paid',status:'Pending',kitchen:row.kitchen,
        createdAt:row.paidAt,run:row.id,gross:row.gross,reference});
    } else fail(409,'The payroll run has already changed state.');
    return row;
  }
  function pending(data) {
    return data.commands.filter(row=>row.status==='Pending').filter(row=>{
      if (!row.staffId) return true;
      const staff=data.staff.find(item=>item.id===row.staffId);
      if (staff?.active&&staff.revision===row.staffRevision&&staff.kitchen===row.kitchen&&roles[staff.role].includes(row.kind)) return true;
      row.status='Rejected';
      row.message='Staff role or kitchen assignment changed.';
      return false;
    });
  }
  return {tables,account,createStaff,login,logout,workspace,timeEntry,request,payroll,pending,publicStaff,kitchenRows};
}
