import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { workforce } from './workforce.mjs';
import {newPayroll,changePayroll,publicPayroll} from './app/payroll-model.mjs';

const isUuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const whole = value => Number.isSafeInteger(value) && value >= 0;
const closed = status => ['cancelled','expired'].includes(status);

function fail(status,message) {
  throw Object.assign(new Error(message),{ status });
}

function authenticated(header,key) {
  if (!key || typeof header !== 'string') return false;
  const digest = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(header),digest('Bearer '+key));
}

async function body(req, max) {
  if (Number(req.headers['content-length'])>max) { req.resume(); fail(413,'Register data is above the upload limit.'); }
  const chunks=[];
  let length=0;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    length+=chunk.length;
    if (length>max) {
      req.resume();
      fail(413,'Register data is above the upload limit.');
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks)); } catch { fail(400,'Invalid request data.'); }
}

function validateSnapshot(snapshot, previous, attempts) {
  if (!snapshot || !isUuid(snapshot.terminal) || !whole(snapshot.revision) || !snapshot.revision) fail(400,'Invalid register revision.');
  for (const key of ['receipts','refunds','collections','stock']) {
    const rows=snapshot[key];
    if (!Array.isArray(rows) || rows.some(row=>!row || typeof row.id!=='string' || row.id.length>80) ||
      new Set(rows.map(row=>row.id)).size!==rows.length) fail(400,'Register data contains invalid or duplicate records.');
  }
  const receipts=new Map(snapshot.receipts.map(row=>[row.orderId,row]));
  if (receipts.size!==snapshot.receipts.length || snapshot.receipts.some(row=>!isUuid(row.orderId)||!whole(row.total))) {
    fail(400,'Register data contains invalid or duplicate bills.');
  }
  for (const key of ['receipts','refunds','collections']) {
    const rows=new Map(snapshot[key].map(row=>[row.id,row]));
    if (previous?.[key].some(row=>!isDeepStrictEqual(rows.get(row.id),row))) {
      fail(409,'This register snapshot would change its previously synced history.');
    }
  }
  for (const sale of snapshot.receipts) if (sale.gateway) {
    const attempt=attempts.find(item=>item.id===sale.gateway.id && item.status==='captured');
    if (!attempt || attempt.terminal!==snapshot.terminal || attempt.orderId!==sale.orderId ||
      attempt.amount!==sale.total || attempt.paymentId!==sale.gateway.paymentId || attempt.method!==sale.method) {
      fail(409,'A bill has an unverified online payment.');
    }
  }
  if (!whole(snapshot.creditDue) || snapshot.stock.some(item=>!whole(item.stock)) ||
    [...snapshot.refunds,...snapshot.collections].some(item=>!whole(item.total))) fail(400,'Invalid register totals.');
  if (snapshot.workspaces!==undefined && (!Array.isArray(snapshot.workspaces)||
    new Set(snapshot.workspaces.map(row=>row?.id)).size!==snapshot.workspaces.length||
    snapshot.workspaces.some(row=>typeof row?.id!=='string'||typeof row.name!=='string'||!Array.isArray(row.tickets)||!Array.isArray(row.stock)))) {
    fail(400,'Invalid kitchen workspace data.');
  }
  if (snapshot.journal!==undefined && (!Array.isArray(snapshot.journal)||snapshot.journal.some(entry=>
    !entry||typeof entry.id!=='string'||!Array.isArray(entry.lines)||entry.lines.some(line=>
      !line||typeof line.account!=='string'||!whole(line.debit)||!whole(line.credit)||Boolean(line.debit)===Boolean(line.credit))||
    entry.lines.reduce((sum,line)=>sum+line.debit-line.credit,0)!==0))) fail(400,'Register journal entries must balance.');
}

export function createCloud({ directory, registerKey, ownerKey, gateway, log = console.error }) {
  if (registerKey && registerKey===ownerKey) throw new Error('Configure separate owner and register keys.');
  const file=join(directory,'register.json');
  const staffService=workforce({fail});
  let queue=Promise.resolve();
  async function read() {
    try { return staffService.tables(JSON.parse(await readFile(file,'utf8'))); } catch (error) {
      if (error.code!=='ENOENT') throw error;
      return staffService.tables({ snapshot:null, attempts:[] });
    }
  }
  async function commit(data) {
    await mkdir(directory,{recursive:true,mode:0o700});
    const temp=file+'.tmp';
    try {
      const handle=await open(temp,'w',0o600);
      try { await handle.writeFile(JSON.stringify(data)); await handle.sync(); } finally { await handle.close(); }
      await rename(temp,file);
    } finally { await rm(temp,{force:true}); }
  }
  function serialized(task) {
    const work=queue.then(task);
    queue=work.catch(()=>{});
    return work;
  }
  function assertTerminal(data,terminal) {
    const bound=data.snapshot?.terminal ?? data.attempts[0]?.terminal;
    if (bound && bound!==terminal) fail(409,'This server is already paired with another register.');
  }
  const publicAttempt = ({id,amount,status,url,method,paymentId}) => ({id,amount,status,url,method,paymentId});
  async function payment(data,input,action) {
    if (!gateway) fail(503,'Online payments are not configured on this server.');
    if (!input || !isUuid(input.terminal) || !isUuid(input.id) || !isUuid(input.orderId) ||
      !whole(input.amount) || input.amount<100) fail(400,'Invalid online payment request.');
    assertTerminal(data,input.terminal);
    let attempt=data.attempts.find(item=>item.id===input.id);
    if (!attempt) {
      if (action==='check') fail(404,'Payment attempt was not created. Retry opening the payment link.');
      if (data.attempts.some(item=>item.orderId===input.orderId&&!closed(item.status))) fail(409,'This bill already has an online payment.');
      attempt={ terminal:input.terminal,id:input.id,orderId:input.orderId,amount:input.amount,status:action==='cancel'?'cancelled':'creating' };
      data.attempts.push(attempt);
      await commit(data);
    }
    if (attempt.orderId!==input.orderId || attempt.amount!==input.amount) fail(409,'The bill changed after the payment attempt began.');
    if (closed(attempt.status)||attempt.status==='captured') return publicAttempt(attempt);
    // Persist the payment link before checking/cancelling it. A lost create response can be recovered by reference.
    if (!attempt.linkId) {
      const link=await gateway.find(attempt.id) ?? await gateway.create(attempt);
      attempt.linkId=link.id;
      attempt.url=link.url;
      attempt.status='pending';
      await commit(data);
    }
    const outcome=await gateway.status(attempt);
    const resolved=action==='cancel' && outcome.status==='pending' ? await gateway.cancel(attempt) : outcome;
    if (resolved.status==='captured' && data.attempts.some(item=>item!==attempt&&item.paymentId===resolved.paymentId)) {
      fail(409,'This provider payment was already used.');
    }
    Object.assign(attempt,resolved);
    await commit(data);
    return publicAttempt(attempt);
  }
  return async function api(req,res,path) {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Type','application/json; charset=utf-8');
    try {
      let result;
      if (path==='/api/owner' && req.method==='GET') {
        if (!authenticated(req.headers.authorization,ownerKey)) fail(401,'Enter the owner access key.');
        const data=await read();
        const {journal,workspaces,...publicSummary}=data.snapshot ?? {};
        result={ snapshot:data.snapshot?publicSummary:null };
      } else if (path.startsWith('/api/back-office/')) {
        if (!authenticated(req.headers.authorization,ownerKey)) fail(401,'Enter the owner access key.');
        if(path==='/api/back-office/payroll-workspace'&&req.method==='GET') {
          const data=await read();result={payroll:publicPayroll(data.payrollWorkspace??newPayroll())};
        } else if(path==='/api/back-office/payroll-workspace'&&req.method==='POST') {
          const input=await body(req,256*1024);
          result=await serialized(async()=>{
            const data=await read(),outcome=changePayroll(data.payrollWorkspace??newPayroll(),input);
            if(!outcome.repeated) {
              data.payrollWorkspace=outcome.payroll;
              const kitchen=data.snapshot?.workspaces?.find(row=>row.id==='main')?.id??data.snapshot?.workspaces?.[0]?.id??'main';
              data.commands.push(...outcome.commands.map(command=>({...command,kitchen,status:'Pending'})));
              await commit(data);
            }
            return {payroll:publicPayroll(outcome.payroll)};
          });
        } else if (path==='/api/back-office/state'&&req.method==='GET') {
          const data=await read();
          result={ kitchens:staffService.kitchenRows(data).map(({id,name})=>({id,name})),
            staff:data.staff.map(staffService.publicStaff),time:data.time,payroll:data.payroll,journal:data.snapshot?.journal ?? [],
            syncedAt:data.snapshot?.syncedAt };
        } else if (req.method==='POST'&&['/api/back-office/staff','/api/back-office/payroll'].includes(path)) {
          const input=await body(req,8192);
          if (!input||typeof input!=='object') fail(400,'Enter valid back-office data.');
          result=await serialized(async()=>{
            const data=await read();
            const outcome=path.endsWith('/staff')?await staffService.createStaff(data,input):staffService.payroll(data,input);
            await commit(data);
            return outcome;
          });
        } else fail(404,'Unknown back-office action.');
      } else if (path.startsWith('/api/staff/')) {
        if (path==='/api/staff/login'&&req.method==='POST') {
          const input=await body(req,4096);
          if (!input||typeof input!=='object') fail(400,'Enter login and password.');
          result=await staffService.login(await read(),input,req.socket.remoteAddress);
        } else if (path==='/api/staff/logout'&&req.method==='POST') {
          req.resume();
          result=staffService.logout(req.headers.authorization);
        } else if (path==='/api/staff/workspace'&&req.method==='GET') {
          const data=await read();
          const staff=staffService.account(data,req.headers.authorization);
          result=staffService.workspace(data,staff,new URL(req.url,'http://localhost').searchParams.get('kitchen'));
        } else if (req.method==='POST'&&['/api/staff/actions','/api/staff/time'].includes(path)) {
          const input=await body(req,4096);
          if (!input||typeof input!=='object') fail(400,'Enter valid staff data.');
          result=await serialized(async()=>{
            const data=await read();
            const staff=staffService.account(data,req.headers.authorization);
            const outcome=path.endsWith('/time')?staffService.timeEntry(data,staff,input):staffService.request(data,staff,input);
            await commit(data);
            return outcome;
          });
        } else fail(404,'Unknown staff action.');
      } else {
        if (!authenticated(req.headers.authorization,registerKey)) fail(401,'Pair this register using its access key.');
        if (path==='/api/register' && req.method==='GET') result={ onlinePayments:gateway?.mode ?? null };
        else if (path==='/api/register/work'&&req.method==='POST') {
          const input=await body(req,32768);
          if (!isUuid(input?.terminal)||!Array.isArray(input.results)||input.results.length>100) fail(400,'Invalid register task response.');
          result=await serialized(async()=>{
            const data=await read();
            if (!data.snapshot) return {commands:[],received:[]};
            assertTerminal(data,input.terminal);
            let changed=false;
            const received=[];
            for (const status of input.results) {
              const item=data.commands.find(row=>row.id===status.id);
              if (!item||!['Applied','Rejected'].includes(status.status)) continue;
              if (item.status==='Pending') {
                item.status=status.status;
                item.message=typeof status.message==='string'?status.message.slice(0,150):'';
                item.finishedAt=new Date().toISOString();
                changed=true;
              }
              received.push(item.id);
            }
            const count=data.commands.filter(row=>row.status==='Pending').length;
            const pending=staffService.pending(data);
            if (changed||count!==pending.length) await commit(data);
            return {commands:pending.slice(0,25),received};
          });
        }
        else if (path==='/api/sync' && req.method==='POST') {
          const snapshot=await body(req,12*1024*1024);
          result=await serialized(async ()=>{
            const data=await read();
            const previous=data.snapshot;
            assertTerminal(data,snapshot?.terminal);
            if (!whole(snapshot?.revision) || !isUuid(snapshot?.terminal)) fail(400,'Invalid register revision.');
            if (previous && snapshot.revision<=previous.revision) {
              if (snapshot.revision===previous.revision) {
                const { syncedAt,...stored }=previous;
                if (!isDeepStrictEqual(snapshot,stored)) fail(409,'Another register change already used this revision.');
              }
              return { revision:snapshot.revision, latestRevision:previous.revision, syncedAt:previous.syncedAt };
            }
            validateSnapshot(snapshot,previous,data.attempts);
            data.snapshot={...snapshot,syncedAt:new Date().toISOString()};
            await commit(data);
            return { revision:snapshot.revision,syncedAt:data.snapshot.syncedAt };
          });
        } else if (req.method==='POST' && ['/api/payment/start','/api/payment/check','/api/payment/cancel'].includes(path)) {
          const input=await body(req,4096);
          result=await serialized(async ()=>payment(await read(),input,path.split('/').at(-1)));
        } else fail(404,'Unknown API route.');
      }
      res.end(JSON.stringify(result));
    } catch (error) {
      if (!error.status) log(error);
      res.statusCode=error.status ?? 500;
      res.end(JSON.stringify({error:error.status?error.message:'Register service could not complete the request.'}));
    }
  };
}
