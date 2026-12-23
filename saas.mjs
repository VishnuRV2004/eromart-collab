import {randomBytes,randomUUID,scrypt,timingSafeEqual,createHash,webcrypto} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdir,open,readFile,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {moduleCatalog,coreModules,day,text,validEmail,integer,modules,planFields,tenantFields,subscriptionPeriod,entitlement,assertModuleChange} from './app/saas-model.mjs';
import {createQuickRegister} from './app/quick-bill-model.mjs';
import {createBackup,readBackup} from './app/backup.mjs';

const derive=promisify(scrypt),hash=value=>createHash('sha256').update(value).digest('hex');
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const iso=stamp=>new Date(stamp).toISOString();
const publicPlan=({id,name,description,status,price,durationDays,trialDays,modules,signup,version})=>({id,name,description,status,price,durationDays,trialDays,modules,signup,version});
const planDefaults=()=>[
  {id:'quick-bill',name:'Quick bill',description:'Everyday billing, customers, stock and reports.',status:'active',price:0,durationDays:30,trialDays:14,modules:moduleCatalog.map(([id])=>id),signup:true,version:1},
  ...['plus','mart'].map(id=>({id,name:id==='plus'?'Plus':'Mart',description:'Configure and publish this plan when ready.',status:'draft',price:0,durationDays:30,trialDays:0,modules:[...coreModules],signup:false,version:1}))
];
async function credentials(password){
  if(typeof password!=='string'||password.length<12||password.length>128)fail(400,'Use a password with 12–128 characters.');
  const salt=randomBytes(16).toString('hex');return {salt,password:(await derive(password,salt,64)).toString('hex')};
}
async function passwordMatches(value,account){
  const supplied=typeof value==='string'&&value.length<=128?value:'';
  const result=await derive(supplied,account?.salt??'quickbill-unknown-account',64);
  return Boolean(account?.password)&&timingSafeEqual(result,Buffer.from(account.password,'hex'));
}
async function jsonBody(req,max=65536){
  if(!String(req.headers['content-type']??'').startsWith('application/json'))fail(415,'Send JSON request data.');
  if(Number(req.headers['content-length'])>max){req.resume();fail(413,'This upload is too large. Export a backup and contact support.');}
  const parts=[];let length=0;
  for await(const chunk of req.iterator({destroyOnReturn:false})){length+=chunk.length;if(length>max){req.resume();fail(413,'This upload is too large.');}parts.push(chunk);}
  try{const value=JSON.parse(Buffer.concat(parts));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}catch{fail(400,'Invalid request data.');}
}
async function atomic(file,data){
  const temp=file+'.'+randomUUID()+'.tmp';
  try{const handle=await open(temp,'wx',0o600);try{await handle.writeFile(JSON.stringify(data));await handle.sync();}finally{await handle.close();}await rename(temp,file);}finally{await rm(temp,{force:true});}
}
function cleanRegister(state){
  let result;try{result=readBackup(createBackup(state)).state;}catch{fail(400,'Register data is incomplete or invalid. Your previous cloud copy is unchanged.');}
  delete result.sync;delete result.online;delete result.staff;delete result.recovery;delete result.subscription;
  return result;
}

export function createSaas({directory,adminEmail,adminPassword,secureCookies=false,allowedOrigins=[],clock=Date.now,log=console.error}={}){
  const root=join(directory,'saas'),file=join(root,'control.json'),keyFile=join(root,'lease-key.json');
  let queue=Promise.resolve(),privateKey,publicKey;
  const failures=new Map();
  // ponytail: one Node process owns this serialized store. Use transactional SQL before running multiple server instances.
  const serialized=task=>{const work=queue.then(task);queue=work.catch(()=>{});return work;};
  const read=async()=>{try{return JSON.parse(await readFile(file,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;return {schema:1,admin:null,plans:planDefaults(),tenants:[],sessions:[],audit:[]};}};
  const audit=(data,actor,action,target,reason='',details={})=>data.audit.push({id:randomUUID(),at:iso(clock()),actor:actor.email??'System',action,target,reason,...details});
  const ready=serialized(async()=>{
    await mkdir(join(root,'registers'),{recursive:true,mode:0o700});
    let key;try{key=JSON.parse(await readFile(keyFile,'utf8'));}catch(error){
      if(error.code!=='ENOENT')throw error;
      const pair=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
      key={private:await webcrypto.subtle.exportKey('jwk',pair.privateKey),public:await webcrypto.subtle.exportKey('jwk',pair.publicKey)};
      await atomic(keyFile,key);
    }
    publicKey=key.public;privateKey=await webcrypto.subtle.importKey('jwk',key.private,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
    const data=await read();
    if((adminEmail||adminPassword)&&!data.admin){data.admin={id:randomUUID(),email:validEmail(adminEmail),name:'SaaS administrator',authVersion:1,...await credentials(adminPassword)};audit(data,data.admin,'admin.bootstrap','platform');}
    await atomic(file,data);
  });
  const snapshotFile=id=>join(root,'registers',id+'.json');
  const register=async id=>JSON.parse(await readFile(snapshotFile(id),'utf8'));
  const planFor=(data,tenant)=>data.plans.find(plan=>plan.id===tenant.subscription.planId);
  const identity=(data,email)=>{
    if(data.admin?.email===email)return {principal:data.admin};
    for(const tenant of data.tenants){
      if(tenant.email===email)return {principal:tenant,tenant};
      const user=tenant.users?.find(row=>row.email===email);if(user)return {principal:user,tenant};
    }
    return {};
  };
  const accountView=(principal,tenant)=>({id:tenant?.id??principal.id,email:principal.email,name:principal.name,...(tenant?{business:tenant.business,userId:principal.id}:{})});
  const tenantSessions=(row,id)=>row.accountId===id||row.tenantId===id;
  const publicTenant=(data,tenant)=>{
    const {id,name,business,email,phone,notes,status,subscription,moduleOverride,version,createdAt,lastSeen,lastSync,summary}=tenant;
    return {id,name,business,email,phone,notes,status,subscription,moduleOverride,version,createdAt,lastSeen,lastSync,summary,users:(tenant.users??[]).map(({id,name,email,createdAt,lastSeen,activation})=>({id,name,email,createdAt,lastSeen,status:activation?'pending':'active'})),access:entitlement(tenant,planFor(data,tenant),clock()),devices:tenant.devices??[],payments:(tenant.payments??[]).map(({requestHash,...payment})=>payment)};
  };
  async function lease(data,tenant,deviceId){
    const claims={...entitlement(tenant,planFor(data,tenant),clock()),deviceId};
    const payload=Buffer.from(JSON.stringify(claims)).toString('base64url');
    const signature=Buffer.from(await webcrypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,Buffer.from(payload))).toString('base64url');
    return {payload,signature};
  }
  const tokenFrom=req=>{
    const bearer=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    return bearer??String(req.headers.cookie??'').match(/(?:^|;\s*)quickbill_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  };
  function actor(data,req,role){
    const token=tokenFrom(req),session=token&&data.sessions.find(row=>row.token===hash(token)&&row.expiresAt>clock());
    const account=session?.role==='admin'?data.admin:data.tenants.find(row=>row.id===(session?.tenantId??session?.accountId));
    const principal=session?.tenantId?account?.users?.find(row=>row.id===session.accountId):account;
    if(!session||!account||!principal||session.authVersion!==principal.authVersion)fail(401,'Sign in to your Quickbill account.');
    if(role&&session.role!==role)fail(403,'This action requires a SaaS administrator.');
    return {account,principal,session};
  }
  function cookie(res,token,expiresAt){res.setHeader('Set-Cookie','quickbill_session='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+Math.max(0,Math.floor((expiresAt-clock())/1000))+(secureCookies?'; Secure':''));}
  function session(data,account,role,res,remember,tenant){
    const token=randomBytes(32).toString('hex'),expiresAt=clock()+(role==='admin'?8*3600000:remember?30*day:day);
    data.sessions=data.sessions.filter(row=>row.expiresAt>clock());
    const previous=data.sessions.filter(row=>row.accountId===account.id);if(previous.length>=20)data.sessions=data.sessions.filter(row=>row!==previous[0]);
    data.sessions.push({token:hash(token),accountId:account.id,...(tenant&&tenant.id!==account.id?{tenantId:tenant.id}:{}),role,authVersion:account.authVersion,expiresAt});cookie(res,token,expiresAt);
    return {token,role,expiresAt};
  }
  function throttle(req,input){
    const stamp=clock();for(const [key,value]of failures)if(value.until<=stamp)failures.delete(key);
    const keys=['ip:'+req.socket.remoteAddress,'email:'+String(input.email??'').trim().toLowerCase()];
    for(const key of keys){const entry=failures.get(key)??{count:0,until:stamp+60000};if(entry.count>=12||failures.size>10000)fail(429,'Too many attempts. Try again in one minute.');entry.count++;failures.set(key,entry);}
  }
  function version(row,input){if(row.version!==input.version)fail(409,'This record changed. Refresh and review the latest version before saving.');}
  function reason(input){return text(input.reason,500,'the reason for this change');}
  function target(data,id){if(!uuid(id))fail(404,'Tenant not found.');const tenant=data.tenants.find(row=>row.id===id);if(!tenant)fail(404,'Tenant not found.');return tenant;}
  function available(data,id,currentId){const plan=data.plans.find(row=>row.id===id&&(row.status==='active'||row.id===currentId));if(!plan)fail(400,'Choose an active plan.');return plan;}
  async function newTenant(data,fields,plan,subscription){
    if(identity(data,fields.email).principal)fail(409,'This email already has an account.');
    const tenant={...fields,id:randomUUID(),status:'active',authVersion:1,version:1,createdAt:iso(clock()),subscription,moduleOverride:null,payments:[],devices:[]};
    const state=cleanRegister(createQuickRegister(fields.business));await atomic(snapshotFile(tenant.id),{version:0,state,at:iso(clock())});data.tenants.push(tenant);return tenant;
  }
  const activation=tenant=>{const code=randomBytes(24).toString('hex');tenant.activation={hash:hash(code),expiresAt:clock()+2*day};return code;};
  function userFields(data,input,ownerEmail){
    const fields={name:text(input.name,80,'the additional user name'),email:validEmail(input.email)};
    if(fields.email===ownerEmail||identity(data,fields.email).principal)fail(409,'This email already has an account.');return fields;
  }
  function addUser(tenant,fields){
    const user={...fields,id:randomUUID(),authVersion:1,createdAt:iso(clock())},code=activation(user);
    (tenant.users??=[]).push(user);return {id:user.id,name:user.name,email:user.email,activationCode:code,activationExpiresAt:iso(user.activation.expiresAt)};
  }
  function touchDevice(tenant,id,platform){tenant.lastSeen=iso(clock());const device=tenant.devices.find(row=>row.id===id);if(device){device.platform=text(platform??device.platform,60,'the device platform');device.lastSeen=tenant.lastSeen;}else if(tenant.devices.length<100)tenant.devices.push({id,platform:text(platform??'Web',60,'the device platform'),lastSeen:tenant.lastSeen});}
  async function handle(req,res,path){
    if(!path.startsWith('/api/saas/'))return false;
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','application/json; charset=utf-8');
    try{
      await ready;
      const origin=req.headers.origin;
      const own=(secureCookies?'https:':'http:')+'//'+req.headers.host;
      if(origin&&origin!==own&&!allowedOrigins.includes(origin))fail(403,'This account server does not allow that app origin.');
      if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Credentials','true');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, X-Quickbill-Tenant');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');}
      if(req.method==='OPTIONS'){res.writeHead(204).end();return true;}
      const input=req.method==='POST'?await jsonBody(req,path==='/api/saas/register'?32*1024*1024:65536):{};
      const result=await serialized(async()=>{
        const data=await read();let changed=false,output;
        if(path==='/api/saas/config'&&req.method==='GET')return {enabled:true,adminConfigured:Boolean(data.admin),publicKey,modules:moduleCatalog,coreModules,plans:data.plans.filter(row=>row.status==='active'&&row.signup).map(publicPlan),offlineHours:24};
        if(['/api/saas/login','/api/saas/signup','/api/saas/activate'].includes(path)&&req.method==='POST'){
          throttle(req,input);const email=validEmail(input.email);
          if(path.endsWith('/login')){
            const found=identity(data,email),account=found.principal;
            if(!await passwordMatches(input.password,account)||account?.activation)fail(401,'Email or password is incorrect.');
            const role=account===data.admin?'admin':'tenant';if(role==='tenant'&&!uuid(input.deviceId))fail(400,'Use a valid device identifier.');if(role==='tenant'){touchDevice(found.tenant,input.deviceId,input.platform);account.lastSeen=iso(clock());}output={...session(data,account,role,res,input.remember,found.tenant),account:accountView(account,found.tenant),...(role==='tenant'?{tenant:publicTenant(data,found.tenant),lease:await lease(data,found.tenant,input.deviceId)}:{})};
            audit(data,account,'account.login',found.tenant?.id??account.id);changed=true;
          }else if(path.endsWith('/signup')){
            if(!uuid(input.deviceId))fail(400,'Use a valid device identifier.');
            const fields=tenantFields(input),plan=available(data,input.planId??'quick-bill');if(!plan.signup||!plan.trialDays)fail(403,'This plan requires activation by your administrator.');
            const secret=await credentials(input.password),tenant=await newTenant(data,fields,plan,{planId:plan.id,startAt:iso(clock()),endAt:iso(clock()+plan.trialDays*day),kind:'trial'});
            Object.assign(tenant,secret);touchDevice(tenant,input.deviceId,input.platform);audit(data,tenant,'tenant.signup',tenant.id);
            output={...session(data,tenant,'tenant',res,true),account:accountView(tenant,tenant),tenant:publicTenant(data,tenant),lease:await lease(data,tenant,input.deviceId)};changed=true;
          }else{
            if(!uuid(input.deviceId))fail(400,'Use a valid device identifier.');
            const {principal,tenant}=identity(data,email);
            if(!tenant||!principal?.activation||principal.activation.expiresAt<=clock()||typeof input.code!=='string'||!timingSafeEqual(Buffer.from(principal.activation.hash,'hex'),Buffer.from(hash(input.code),'hex')))fail(401,'The activation details are incorrect or expired. Ask your administrator for a new code.');
            const secret=await credentials(input.password);Object.assign(principal,secret);delete principal.activation;principal.authVersion++;principal.lastSeen=iso(clock());touchDevice(tenant,input.deviceId,input.platform);audit(data,principal,'account.activated',tenant.id);
            output={...session(data,principal,'tenant',res,true,tenant),account:accountView(principal,tenant),tenant:publicTenant(data,tenant),lease:await lease(data,tenant,input.deviceId)};changed=true;
          }
        }else if(path==='/api/saas/logout'&&req.method==='POST'){
          const token=tokenFrom(req);data.sessions=data.sessions.filter(row=>row.token!==hash(token??''));cookie(res,'',clock());changed=true;output={signedOut:true};
        }else if(path==='/api/saas/me'&&req.method==='POST'){
          const {account,principal,session:active}=actor(data,req);
          if(active.role==='admin')return {role:'admin',account:{id:account.id,email:account.email,name:account.name}};
          if(req.headers['x-quickbill-tenant']&&req.headers['x-quickbill-tenant']!==account.id)fail(409,'The signed-in account changed in another tab. Sign in again before syncing this shop.');
          if(!uuid(input.deviceId))fail(400,'Use a valid device identifier.');
          if(!account.lastSeen||clock()-Date.parse(account.lastSeen)>60000){account.lastSeen=iso(clock());const device=account.devices.find(row=>row.id===input.deviceId);if(device)device.lastSeen=account.lastSeen;else if(account.devices.length<100)account.devices.push({id:input.deviceId,platform:text(input.platform??'Web',60,'the device platform'),lastSeen:account.lastSeen});changed=true;}
          output={role:'tenant',account:accountView(principal,account),tenant:publicTenant(data,account),lease:await lease(data,account,input.deviceId)};
        }else if(path==='/api/saas/password'&&req.method==='POST'){
          const {account,principal,session:active}=actor(data,req);throttle(req,{email:principal.email});
          if(!await passwordMatches(input.currentPassword,principal))fail(401,'Your current password is incorrect.');
          Object.assign(principal,await credentials(input.password));principal.authVersion++;data.sessions=data.sessions.filter(row=>row.accountId!==principal.id);audit(data,principal,'account.password-changed',account.id);output=session(data,principal,active.role,res,false,active.role==='tenant'?account:undefined);changed=true;
        }else if(path==='/api/saas/register'&&['GET','POST'].includes(req.method)){
          const {account:tenant,session:active}=actor(data,req);if(active.role!=='tenant')fail(403,'Use a tenant account to access a register.');
          if(req.headers['x-quickbill-tenant']&&req.headers['x-quickbill-tenant']!==tenant.id)fail(409,'The signed-in account changed in another tab. Sign in again before syncing this shop.');
          const current=await register(tenant.id);
          if(req.method==='GET')return current;
          const access=entitlement(tenant,planFor(data,tenant),clock());if(!access.writable)fail(403,access.reason);
          if(!uuid(input.operationId))fail(400,'Use a valid operation identifier.');
          if(current.operationId===input.operationId){tenant.lastSync=current.at;tenant.summary={receipts:current.state.receipts.length,products:current.state.menu.length,customers:current.state.customers.length,sales:current.state.receipts.filter(row=>!row.deletedAt).reduce((n,row)=>n+row.total,0)};changed=true;output={version:current.version,at:current.at};}
          else{
            if(input.version!==current.version)fail(409,'Another device has newer register data. Keep a local backup, then load the cloud copy before continuing.');
            const state=cleanRegister(input.state);try{assertModuleChange(current.state,state,input.page,access.modules);}catch(error){fail(403,error.message);}
            const next={version:current.version+1,state,at:iso(clock()),operationId:input.operationId};await atomic(snapshotFile(tenant.id),next);
            tenant.lastSync=next.at;tenant.summary={receipts:state.receipts.length,products:state.menu.length,customers:state.customers.length,sales:state.receipts.filter(row=>!row.deletedAt).reduce((n,row)=>n+row.total,0)};
            changed=true;output={version:next.version,at:next.at};
          }
        }else if(path.startsWith('/api/saas/admin/')){
          const {account:admin}=actor(data,req,'admin');
          if(path==='/api/saas/admin/overview'&&req.method==='GET')return {tenants:data.tenants.map(tenant=>publicTenant(data,tenant)),plans:data.plans.map(publicPlan),audit:data.audit.slice(-200).reverse(),now:iso(clock())};
          if(path==='/api/saas/admin/plans'&&req.method==='POST'){
            const fields=planFields(input),existing=data.plans.find(row=>row.id===fields.id),why=reason(input);
            if(existing){version(existing,input);Object.assign(existing,fields,{version:existing.version+1});}else data.plans.push({...fields,version:1});
            audit(data,admin,existing?'plan.updated':'plan.created',fields.id,why);changed=true;output={plan:publicPlan(data.plans.find(row=>row.id===fields.id))};
          }else if(path==='/api/saas/admin/tenants'&&req.method==='POST'){
            const fields=tenantFields(input),plan=available(data,input.planId),period=subscriptionPeriod(input.startDate,input.endDate);
            const why=reason(input),extra=input.additionalUser?userFields(data,input.additionalUser,fields.email):null;
            const tenant=await newTenant(data,fields,plan,{planId:plan.id,...period,kind:'paid'});const code=activation(tenant),additionalUser=extra?addUser(tenant,extra):undefined;
            if(additionalUser)audit(data,admin,'tenant.user-created',tenant.id,why,{userId:additionalUser.id,userEmail:additionalUser.email});
            audit(data,admin,'tenant.created',tenant.id,why);changed=true;output={tenant:publicTenant(data,tenant),additionalUser,activationCode:code,activationExpiresAt:iso(tenant.activation.expiresAt)};
          }else{
            const match=path.match(/^\/api\/saas\/admin\/tenants\/([0-9a-f-]+)\/(profile|subscription|modules|status|renew|activation|access|users)$/);
            if(!match||req.method!=='POST')fail(404,'SaaS action not found.');
            const tenant=target(data,match[1]),action=match[2],why=reason(input);
            if(action==='access'){
              const current=await register(tenant.id);audit(data,admin,input.download?'tenant.data-exported':'tenant.data-viewed',tenant.id,why);await atomic(file,data);
              return {tenant:publicTenant(data,tenant),...current};
            }
            if(action==='renew'){
              if(!uuid(input.operationId))fail(400,'Use a valid renewal identifier.');
              const repeated=tenant.payments.find(row=>row.operationId===input.operationId);
              if(repeated){if(repeated.requestHash!==hash(JSON.stringify({...input,version:undefined})))fail(409,'This renewal identifier was already used for different details.');return {tenant:publicTenant(data,tenant),payment:repeated};}
            }
            version(tenant,input);
            if(action==='profile'){
              const fields=tenantFields(input);if(fields.email!==tenant.email&&identity(data,fields.email).principal)fail(409,'This email already has an account.');
              if(fields.email!==tenant.email){tenant.authVersion++;data.sessions=data.sessions.filter(row=>!tenantSessions(row,tenant.id));}
              Object.assign(tenant,fields);
            }else if(action==='users'){
              if(input.userId){
                const user=tenant.users?.find(row=>row.id===input.userId);if(!user)fail(404,'User not found for this tenant.');
                const code=activation(user);user.authVersion++;data.sessions=data.sessions.filter(row=>row.accountId!==user.id);
                output={additionalUser:{id:user.id,name:user.name,email:user.email,activationCode:code,activationExpiresAt:iso(user.activation.expiresAt)}};
              }else{
                if((tenant.users?.length??0)>=25)fail(400,'This tenant already has 25 additional users.');
                output={additionalUser:addUser(tenant,userFields(data,input,tenant.email))};
              }
            }else if(action==='subscription'){
              const plan=available(data,input.planId,tenant.subscription.planId);tenant.subscription={planId:plan.id,...subscriptionPeriod(input.startDate,input.endDate),kind:input.kind==='trial'?'trial':'paid'};if(input.resetModules)tenant.moduleOverride=null;
            }else if(action==='modules')tenant.moduleOverride=input.inherit?null:modules(input.modules);
            else if(action==='status'){if(!['active','hold','terminated'].includes(input.status))fail(400,'Choose a valid tenant state.');tenant.status=input.status;}
            else if(action==='activation'){
              const code=activation(tenant);tenant.authVersion++;data.sessions=data.sessions.filter(row=>!tenantSessions(row,tenant.id));output={activationCode:code,activationExpiresAt:iso(tenant.activation.expiresAt)};
            }else if(action==='renew'){
              const plan=available(data,input.planId),days=integer(input.days,1,3660,'renewal days'),amount=integer(input.amount,0,100000000,'the payment amount in paise');
              if(!['Bank transfer','UPI','Cash','Complimentary'].includes(input.method))fail(400,'Choose a manual payment method.');
              const reference=text(input.reference??'',120,'a payment reference',amount>0);
              if(amount>0&&tenant.payments.some(payment=>payment.method===input.method&&payment.reference===reference))fail(409,'This payment reference is already recorded for this tenant.');
              const start=Math.max(clock(),Date.parse(tenant.subscription.endAt));
              const payment={id:randomUUID(),operationId:input.operationId,requestHash:hash(JSON.stringify({...input,version:undefined})),at:iso(clock()),amount,method:input.method,reference,planId:plan.id,startAt:iso(start),endAt:iso(start+days*day),days,recordedBy:admin.email,reason:why};
              tenant.payments.push(payment);tenant.subscription={planId:plan.id,startAt:clock()<Date.parse(tenant.subscription.endAt)?tenant.subscription.startAt:payment.startAt,endAt:payment.endAt,kind:'paid'};
              if(input.resume&&tenant.status==='hold')tenant.status='active';output={payment};
            }
            tenant.version++;audit(data,admin,action==='users'?(input.userId?'tenant.user-activation':'tenant.user-created'):'tenant.'+action,tenant.id,why,action==='users'?{userId:output.additionalUser.id,userEmail:output.additionalUser.email}:{});changed=true;output={...output,tenant:publicTenant(data,tenant)};
          }
        }else fail(404,'SaaS action not found.');
        if(changed)await atomic(file,data);
        return output;
      });
      res.writeHead(200).end(JSON.stringify(result));
    }catch(error){const status=error.status??(error.name==='Error'&&error.message.startsWith('Enter ')||error.message.startsWith('Choose ')||error.message.startsWith('Your plan ')||error.message.startsWith('This module ')?400:500);if(status===500)log(error);res.writeHead(status).end(JSON.stringify({error:status===500?'The account service could not complete this request. Please retry.':error.message}));}
    return true;
  }
  return {ready,handle};
}
