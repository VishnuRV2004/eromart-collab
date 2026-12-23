import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {eromartServer} from './server.mjs';
import {entitlement,leaseAccess,subscriptionPeriod,planFields,coreModules,moduleCatalog,day,assertModuleChange} from './app/saas-model.mjs';
import {verifyLease} from './app/saas-client.mjs';

// Synthetic credentials, never production defaults.
const adminEmail='admin@quickbill.test',adminPassword='Admin-test-strong-2026!',tenantPassword='Tenant-test-strong-2026!';
async function platform(t){
  const directory=await mkdtemp(join(tmpdir(),'quickbill-saas-'));let server,base;
  const start=async()=>{server=eromartServer({directory,saasEnabled:true,saasAdminEmail:adminEmail,saasAdminPassword:adminPassword,log:()=>{}});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;};
  await start();t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true});});
  const request=async(path,input,token,extra={})=>{const response=await fetch(base+'/api/saas/'+path,{method:input===undefined?'GET':'POST',headers:{...(input===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{}),...extra},body:input===undefined?undefined:JSON.stringify(input)});return {status:response.status,data:await response.json(),headers:response.headers};};
  const admin=await request('login',{email:adminEmail,password:adminPassword});assert.equal(admin.status,200);
  const signup=async(email='shop@quickbill.test')=>{const deviceId=randomUUID(),response=await request('signup',{email,password:tenantPassword,name:'Owner',business:email.split('@')[0]+' shop',deviceId});assert.equal(response.status,200,JSON.stringify(response.data));return {...response.data,deviceId};};
  return {directory,request,admin:admin.data,signup,restart:async()=>{await new Promise(resolve=>server.close(resolve));await start();},url:()=>base};
}
test('shared login isolates administrator and tenant roles and stores only hashed credentials',async t=>{
  const p=await platform(t),a=await p.signup('alpha@quickbill.test'),b=await p.signup('beta@quickbill.test');
  assert.equal(p.admin.role,'admin');assert.equal(a.role,'tenant');
  assert.equal(a.tenant.devices.length,1);assert.equal(a.tenant.devices[0].platform,'Web');assert.ok(a.tenant.lastSeen);
  assert.equal((await p.request('admin/overview',undefined,a.token)).status,403);
  assert.equal((await p.request('admin/overview')).status,401);
  const own=await p.request('register',undefined,a.token);assert.equal(own.status,200);assert.equal(own.data.state.receiptSettings.name,'alpha shop');
  const query=await fetch(p.url()+'/api/saas/register?tenantId='+b.account.id,{headers:{Authorization:'Bearer '+a.token}}).then(r=>r.json());assert.equal(query.state.receiptSettings.name,'alpha shop');
  assert.equal((await p.request('register',undefined,a.token,{'X-Quickbill-Tenant':b.account.id})).status,409);
  assert.equal((await p.request('me',{deviceId:a.deviceId},a.token,{'X-Quickbill-Tenant':b.account.id})).status,409);
  assert.equal((await p.request('register',undefined,p.admin.token)).status,403);
  const bytes=await readFile(join(p.directory,'saas','control.json'),'utf8');assert.ok(!bytes.includes(adminPassword));assert.ok(!bytes.includes(tenantPassword));assert.ok(!bytes.includes(a.token));
  assert.match(p.admin.token,/^[a-f0-9]{64}$/);assert.match((await p.request('login',{email:adminEmail,password:adminPassword})).headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  assert.equal((await p.request('login',{email:adminEmail,password:'wrong'})).status,401);
  assert.equal((await p.request('me',{deviceId:a.deviceId},a.token,{'Origin':'https://untrusted.example'})).status,403);
  assert.equal((await p.request('me',{deviceId:a.deviceId},a.token,{'Origin':'https://appassets.androidplatform.net'})).status,200);
  await p.restart();assert.equal((await p.request('me',{deviceId:a.deviceId},a.token)).status,200);
});
test('tenant uploads are versioned, retried once, isolated and guarded by server module assignments',async t=>{
  const p=await platform(t),a=await p.signup('alpha@quickbill.test'),b=await p.signup('beta@quickbill.test');
  const first=(await p.request('register',undefined,a.token)).data,operationId=randomUUID();
  first.state.menu.push({id:'bread',name:'Bread',category:'Breads',price:5000,stock:5,active:true});
  const input={version:0,operationId,page:'Menu',state:first.state};
  assert.equal((await p.request('register',input,a.token)).data.version,1);
  assert.equal((await p.request('register',input,a.token)).data.version,1);
  assert.equal((await p.request('register',{...input,operationId:randomUUID()},a.token)).status,409);
  assert.deepEqual((await p.request('register',undefined,b.token)).data.state.menu,[]);
  let row=(await p.request('admin/overview',undefined,p.admin.token)).data.tenants.find(row=>row.id===a.account.id);
  assert.equal(row.summary.products,1);
  const set=await p.request('admin/tenants/'+row.id+'/modules',{version:row.version,inherit:false,modules:[...coreModules,'Register','Menu'],reason:'A smaller product plan'},p.admin.token);assert.equal(set.status,200);
  const stock=structuredClone(first.state);stock.menu[0].stock=20;
  const denied=await p.request('register',{version:1,operationId:randomUUID(),page:'Register',state:stock},a.token);assert.equal(denied.status,403,JSON.stringify(denied.data));
  assert.equal((await p.request('register',undefined,a.token)).data.state.menu[0].stock,5);
  assert.equal((await p.request('admin/tenants/'+a.account.id+'/access',{reason:'Cross-tenant attempt'},b.token)).status,403);
  const view=await p.request('admin/tenants/'+a.account.id+'/access',{reason:'Support requested by account owner'},p.admin.token);assert.equal(view.data.state.menu[0].name,'Bread');assert.ok(!('staff'in view.data.state));
  const audit=(await p.request('admin/overview',undefined,p.admin.token)).data.audit;assert.ok(audit.some(row=>row.action==='tenant.data-viewed'&&row.reason==='Support requested by account owner'));
});
test('holds, termination, expiry, date edits and renewals retain records and reject stale or duplicate changes',async t=>{
  const p=await platform(t),a=await p.signup();let row=a.tenant;
  const change=async(action,input)=>{const result=await p.request('admin/tenants/'+row.id+'/'+action,{version:row.version,reason:'Account owner requested change',...input},p.admin.token);if(result.status===200&&result.data.tenant)row=result.data.tenant;return result;};
  assert.equal((await change('status',{status:'hold'})).status,200);
  assert.equal((await p.request('register',{version:0,operationId:randomUUID(),page:'Settings',state:{}},a.token)).status,403);
  assert.equal((await p.request('register',undefined,a.token)).status,200);
  assert.equal((await change('status',{status:'active'})).status,200);
  assert.equal((await change('subscription',{planId:'quick-bill',startDate:'2020-01-01',endDate:'2020-01-31',resetModules:true})).status,200);
  assert.equal(row.access.status,'expired');assert.equal(row.access.writable,false);
  const renewal={version:row.version,reason:'Bank payment checked',operationId:randomUUID(),planId:'quick-bill',days:30,amount:50000,method:'Bank transfer',reference:'TEST-BANK-001'};
  const paid=await change('renew',renewal);assert.equal(paid.status,200);assert.equal(row.access.status,'active');assert.equal(row.payments.length,1);
  const end=row.subscription.endAt;assert.equal((await change('renew',renewal)).status,200);assert.equal(row.subscription.endAt,end);assert.equal(row.payments.length,1);
  assert.equal((await change('renew',{...renewal,amount:60000})).status,409);
  const previous=row.version;assert.equal((await change('status',{status:'terminated'})).status,200);
  assert.equal((await p.request('admin/tenants/'+row.id+'/profile',{version:previous,reason:'Stale edit',name:'Owner',business:'Changed',email:'shop@quickbill.test',phone:'',notes:''},p.admin.token)).status,409);
  assert.equal((await p.request('register',undefined,a.token)).status,200);assert.equal(row.access.writable,false);
  const before=(await p.request('admin/overview',undefined,p.admin.token)).data.tenants.length;
  const invalid=await p.request('admin/tenants',{business:'Bad period',name:'Owner',email:'invalid-period@quickbill.test',planId:'quick-bill',startDate:'2027-02-30',endDate:'2027-03-01',reason:'Testing'},p.admin.token);assert.equal(invalid.status,400);
  assert.equal((await p.request('admin/overview',undefined,p.admin.token)).data.tenants.length,before);
});
test('activation codes are single-use, password changes revoke sessions, and invalid activation is rejected',async t=>{
  const p=await platform(t),created=await p.request('admin/tenants',{name:'New owner',business:'New business',email:'invite@quickbill.test',phone:'',notes:'',planId:'quick-bill',startDate:'2026-01-01',endDate:'2029-01-01',reason:'Onboarding'},p.admin.token);
  assert.equal(created.status,200);const {activationCode,tenant}=created.data,deviceId=randomUUID();
  assert.equal((await p.request('activate',{email:tenant.email,code:'wrong',password:tenantPassword,deviceId})).status,401);
  const active=await p.request('activate',{email:tenant.email,code:activationCode,password:tenantPassword,deviceId});assert.equal(active.status,200);
  assert.equal((await p.request('activate',{email:tenant.email,code:activationCode,password:tenantPassword,deviceId})).status,401);
  const changed=await p.request('password',{currentPassword:tenantPassword,password:'Changed-test-password-2026!'},active.data.token);assert.equal(changed.status,200);
  assert.equal((await p.request('me',{deviceId},active.data.token)).status,401);assert.equal((await p.request('me',{deviceId},changed.data.token)).status,200);
  const next=(await p.request('admin/overview',undefined,p.admin.token)).data.tenants.find(row=>row.id===tenant.id);
  assert.equal((await p.request('admin/tenants/'+tenant.id+'/activation',{version:next.version,reason:'Owner forgot password'},p.admin.token)).status,200);
  assert.equal((await p.request('login',{email:tenant.email,password:'Changed-test-password-2026!',deviceId})).status,401);
});
test('signed offline leases interoperate with WebCrypto, bind the device and expire without a subscription grace extension',async t=>{
  const p=await platform(t),a=await p.signup(),config=(await p.request('config')).data;
  const claims=await verifyLease(a.lease,config.publicKey,{tenantId:a.account.id,deviceId:a.deviceId});assert.ok(claims);assert.equal(leaseAccess(claims).writable,true);
  assert.equal(await verifyLease(a.lease,config.publicKey,{tenantId:a.account.id,deviceId:randomUUID()}),null);
  assert.equal(await verifyLease({...a.lease,payload:a.lease.payload+'x'},config.publicKey,{tenantId:a.account.id,deviceId:a.deviceId}),null);
  assert.equal(leaseAccess(claims,claims.offlineUntil).writable,false);assert.equal(leaseAccess(claims,claims.checkedAt-600000).writable,false);
  const soon={...a.tenant,subscription:{...a.tenant.subscription,endAt:new Date(Date.now()+1000).toISOString()}};
  const policy=entitlement(soon,{id:'quick-bill',name:'Quick bill',version:1,modules:moduleCatalog.map(([id])=>id)});assert.equal(policy.offlineUntil,Date.parse(soon.subscription.endAt));assert.equal(leaseAccess(policy,policy.offlineUntil).writable,false);
});
test('plans validate their modules, status, prices and dates before any access changes',()=>{
  const input={id:'retail-pro',name:'Retail Pro',description:'Retail',status:'active',price:49900,durationDays:30,trialDays:14,signup:true,modules:[...coreModules,'Register']};
  assert.equal(planFields(input).price,49900);
  for(const change of [{modules:['Register']},{modules:[...coreModules,'Unknown']},{price:-1},{durationDays:0},{status:'deleted'}])assert.throws(()=>planFields({...input,...change}));
  assert.equal(subscriptionPeriod('2028-02-29','2028-02-29').endAt,'2028-03-01T00:00:00.000Z');assert.throws(()=>subscriptionPeriod('2027-02-29','2027-03-01'));
  assert.throws(()=>assertModuleChange({menu:[],customers:[]},{menu:[],customers:[{id:'1'}]},'Register',[...coreModules,'Register']),/Customers/);
});


test('admin creates owner and additional user with separate activation and shared tenant access',async t=>{
  const p=await platform(t),deviceId=randomUUID(),other=await p.signup('other@quickbill.test');
  const fields={business:'Lotus Restaurant',name:'Ravi',email:'ravi@quickbill.test',phone:'+91 90000 12345',notes:'Two users, one business',planId:'quick-bill',startDate:'2020-01-01',endDate:'2029-01-01',reason:'Onboard business and manager',additionalUser:{name:'Kavya',email:'kavya@quickbill.test'}};
  const created=await p.request('admin/tenants',fields,p.admin.token);assert.equal(created.status,200,JSON.stringify(created.data));
  let row=created.data.tenant;const extra=created.data.additionalUser;
  assert.equal((await p.request('login',{email:extra.email,password:tenantPassword,deviceId})).status,401);
  assert.equal(row.users.length,1);assert.equal(row.users[0].status,'pending');assert.notEqual(extra.activationCode,created.data.activationCode);
  const activate=async(email,code)=>p.request('activate',{email,code,password:tenantPassword,deviceId});
  assert.equal((await activate(extra.email,created.data.activationCode)).status,401);
  const member=await activate(extra.email,extra.activationCode);assert.equal(member.status,200,JSON.stringify(member.data));assert.equal(member.data.account.id,row.id);assert.equal(member.data.account.email,extra.email);assert.equal(member.data.account.userId,extra.id);
  const owner=await activate(fields.email,created.data.activationCode);assert.equal(owner.status,200);
  const login=await p.request('login',{email:extra.email,password:tenantPassword,deviceId});assert.equal(login.status,200);assert.equal(login.data.account.id,row.id);assert.equal(login.data.account.email,extra.email);assert.equal(login.data.role,'tenant');
  assert.equal((await activate(extra.email,extra.activationCode)).status,401);
  const me=await p.request('me',{deviceId},member.data.token,{'X-Quickbill-Tenant':row.id});assert.equal(me.data.account.email,extra.email);assert.equal(me.data.tenant.id,row.id);
  assert.equal((await p.request('admin/overview',undefined,member.data.token)).status,403);
  assert.equal((await p.request('register',undefined,member.data.token,{'X-Quickbill-Tenant':other.account.id})).status,409);
  const state=(await p.request('register',undefined,member.data.token)).data.state;state.menu.push({id:'tea',name:'Tea',category:'Drinks',price:2000,active:true});
  assert.equal((await p.request('register',{version:0,operationId:randomUUID(),page:'Menu',state},member.data.token)).status,200);
  assert.equal((await p.request('register',undefined,owner.data.token)).data.state.menu[0].name,'Tea');
  assert.equal((await p.request('register',undefined,other.token)).data.state.menu.length,0);
  const password=await p.request('password',{currentPassword:tenantPassword,password:'Changed-member-password-2026!'},member.data.token);assert.equal(password.status,200);
  assert.equal((await p.request('me',{deviceId},member.data.token)).status,401);
  assert.equal((await p.request('me',{deviceId},owner.data.token)).status,200);
  row=(await p.request('admin/overview',undefined,p.admin.token)).data.tenants.find(value=>value.id===row.id);
  const held=await p.request('admin/tenants/'+row.id+'/status',{version:row.version,status:'hold',reason:'Account review'},p.admin.token);assert.equal(held.status,200);row=held.data.tenant;
  assert.equal((await p.request('me',{deviceId},password.data.token)).data.tenant.access.writable,false);
  assert.equal((await p.request('register',{version:1,operationId:randomUUID(),page:'Menu',state},password.data.token)).status,403);
  const reset=await p.request('admin/tenants/'+row.id+'/users',{version:row.version,userId:extra.id,reason:'Manager password recovery'},p.admin.token);assert.equal(reset.status,200);row=reset.data.tenant;
  assert.equal((await p.request('me',{deviceId},password.data.token)).status,401);
  assert.equal((await p.request('me',{deviceId},owner.data.token)).status,200);
  const reactivated=await activate(extra.email,reset.data.additionalUser.activationCode);assert.equal(reactivated.status,200);assert.equal(reactivated.data.tenant.access.status,'hold');
  await p.restart();assert.equal((await p.request('me',{deviceId},reactivated.data.token)).data.account.email,extra.email);
  const disk=await readFile(join(p.directory,'saas','control.json'),'utf8');assert.ok(!disk.includes(extra.activationCode));assert.ok(!disk.includes(tenantPassword));
  const audit=(await p.request('admin/overview',undefined,p.admin.token)).data.audit;assert.ok(audit.some(value=>value.action==='tenant.user-created'&&value.userEmail===extra.email));assert.ok(audit.some(value=>value.action==='account.login'||value.actor===extra.email));
});

test('additional-user email collisions are rejected before creating a tenant and only admins add users',async t=>{
  const p=await platform(t),existing=await p.signup(),fields={business:'New shop',name:'Owner',email:'new@quickbill.test',planId:'quick-bill',startDate:'2026-01-01',endDate:'2027-01-01',reason:'Create with manager'};
  for(const email of [fields.email,adminEmail,existing.account.email])assert.equal((await p.request('admin/tenants',{...fields,additionalUser:{name:'Manager',email}},p.admin.token)).status,409);
  assert.equal((await p.request('admin/overview',undefined,p.admin.token)).data.tenants.length,1);
  const input={version:existing.tenant.version,name:'Manager',email:'manager@quickbill.test',reason:'Add shop manager'};
  assert.equal((await p.request('admin/tenants/'+existing.account.id+'/users',input,existing.token)).status,403);
  const added=await p.request('admin/tenants/'+existing.account.id+'/users',input,p.admin.token);assert.equal(added.status,200);
  assert.equal((await p.request('signup',{email:input.email,password:tenantPassword,name:'Duplicate',business:'Other',deviceId:randomUUID()})).status,409);
  assert.equal((await p.request('admin/tenants/'+existing.account.id+'/users',input,p.admin.token)).status,409);
  const publicUser=added.data.tenant.users[0];assert.ok(!('password'in publicUser));assert.ok(!('activation'in publicUser));assert.ok(!('salt'in publicUser));
});

test('invalid plan IDs return a validation error without changing the plan list',async t=>{
  const p=await platform(t),before=(await p.request('admin/overview',undefined,p.admin.token)).data;
  const result=await p.request('admin/plans',{...before.plans[0],id:'invalid_plan',reason:'Validation test'},p.admin.token);
  assert.equal(result.status,400);assert.match(result.data.error,/plan ID/i);
  assert.deepEqual((await p.request('admin/overview',undefined,p.admin.token)).data.plans,before.plans);
});

test('date edits retain an existing archived plan while new assignments remain forbidden',async t=>{
  const p=await platform(t),legacy=await p.signup('legacy@quickbill.test'),modern=await p.signup('modern@quickbill.test');
  const initial=(await p.request('admin/overview',undefined,p.admin.token)).data.plans[0];
  assert.equal((await p.request('admin/plans',{...initial,id:'replacement',name:'Replacement plan',reason:'Replacement offering'},p.admin.token)).status,200);
  const modernPlan=await p.request('admin/tenants/'+modern.account.id+'/subscription',{version:modern.tenant.version,planId:'replacement',startDate:'2026-01-01',endDate:'2028-01-01',reason:'Switch plan'},p.admin.token);assert.equal(modernPlan.status,200);
  assert.equal((await p.request('admin/plans',{...initial,status:'archived',reason:'Keep only legacy subscribers'},p.admin.token)).status,200);
  const override=await p.request('admin/tenants/'+legacy.account.id+'/modules',{version:legacy.tenant.version,inherit:false,modules:[...coreModules,'Register'],reason:'Custom legacy access'},p.admin.token);assert.equal(override.status,200);
  const kept=await p.request('admin/tenants/'+legacy.account.id+'/subscription',{version:override.data.tenant.version,planId:initial.id,startDate:'2026-01-01',endDate:'2028-01-01',resetModules:false,reason:'Correct legacy expiry'},p.admin.token);
  assert.equal(kept.status,200,JSON.stringify(kept.data));assert.equal(kept.data.tenant.subscription.planId,initial.id);
  assert.deepEqual(kept.data.tenant.moduleOverride,override.data.tenant.moduleOverride);
  const denied=await p.request('admin/tenants/'+modern.account.id+'/subscription',{version:modernPlan.data.tenant.version,planId:initial.id,startDate:'2026-01-01',endDate:'2028-01-01',reason:'New archived assignment'},p.admin.token);assert.equal(denied.status,400);
  assert.equal((await p.request('admin/tenants',{business:'New business',name:'Owner',email:'new-legacy@quickbill.test',planId:initial.id,startDate:'2026-01-01',endDate:'2028-01-01',reason:'New archived tenant'},p.admin.token)).status,400);
});
