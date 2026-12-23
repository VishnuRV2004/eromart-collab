import {leaseAccess,assertModuleChange} from './saas-model.mjs';
const sessionKey='quickbill.cloud.session',configKey='quickbill.cloud.config',deviceKey='quickbill.cloud.device';
const decode=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=(store,key)=>{try{return JSON.parse(store.getItem(key)||'null');}catch{return null;}};
export async function verifyLease(envelope,publicKey,expected,now=Date.now()){
  try{
    if(typeof envelope?.payload!=='string'||envelope.payload.length>12000||typeof envelope.signature!=='string'||envelope.signature.length>200)return null;
    const key=await crypto.subtle.importKey('jwk',publicKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,decode(envelope.signature),new TextEncoder().encode(envelope.payload)))return null;
    const claims=JSON.parse(new TextDecoder().decode(decode(envelope.payload)));
    if(claims.tenantId!==expected.tenantId||claims.deviceId!==expected.deviceId||claims.offlineUntil-claims.checkedAt>24*3600000||now<claims.checkedAt-300000)return null;
    return claims;
  }catch{return null;}
}
export function accountServer(value){
  if(!value)return '';
  let url;try{url=new URL(value);}catch{throw Error('Enter a valid account server origin.');}
  if(!(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Use an HTTPS account server origin. HTTP is allowed only on localhost.');
  return url.origin;
}
export function createSaasClient(){
  const embedded=window.eromartAndroid?.accountServer||'';
  const server=accountServer(embedded||localStorage.getItem('quickbill.account.server')||'');
  let deviceId=localStorage.getItem(deviceKey);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceId??'')){deviceId=crypto.randomUUID();localStorage.setItem(deviceKey,deviceId);}
  let saved=json(localStorage,sessionKey)||json(sessionStorage,sessionKey),config=json(localStorage,configKey);
  if(saved?.server!==server)saved=null;if(config?.server!==server)config=null;
  const native=Boolean(window.eromartAndroid),remote=Boolean(server&&server!==location.origin);
  function remember(value,persistent=true){saved={...value,server};localStorage.removeItem(sessionKey);sessionStorage.removeItem(sessionKey);(persistent?localStorage:sessionStorage).setItem(sessionKey,JSON.stringify(saved));}
  async function request(path,input){
    let response;
    try{response=await fetch(server+'/api/saas/'+path,{method:input===undefined?'GET':'POST',headers:{...(input===undefined?{}:{'Content-Type':'application/json'}),...(['me','register'].includes(path)&&saved?.account?.id?{'X-Quickbill-Tenant':saved.account.id}:{}),...(saved?.token?{Authorization:'Bearer '+saved.token}:{})},body:input===undefined?undefined:JSON.stringify(input),credentials:remote?'omit':'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000)});}catch{throw Object.assign(Error('The account server is unavailable. Check your connection.'),{offline:true});}
    let result;try{result=await response.json();}catch{throw Object.assign(Error('The account server is not configured at this address.'),{status:response.status});}
    if(!response.ok)throw Object.assign(Error(result.error||'The request could not be completed.'),{status:response.status});return result;
  }
  async function configuration(){
    try{const next=await request('config');if((embedded||server)&&!next.enabled)throw Error('SaaS accounts are not enabled on this server.');config={...next,server};localStorage.setItem(configKey,JSON.stringify(config));return config;}catch(error){if(error.offline&&config)return config;throw error;}
  }
  async function accept(result,persistent=true){
    const value={account:result.account,tenant:result.tenant,lease:result.lease,role:result.role,expiresAt:result.expiresAt,remember:persistent,...(native||remote?{token:result.token}:{})};
    if(result.role==='tenant'&&!await verifyLease(result.lease,config.publicKey,{tenantId:result.account.id,deviceId}))throw Error('The account server returned an invalid access verification.');
    remember(value,persistent);return {...result,client:api};
  }
  const api={server,embedded,deviceId,request,configuration,
    get config(){return config;},get saved(){return saved;},
    async signIn(fields){return accept(await request('login',{...fields,deviceId,platform:native?'Android '+window.eromartAndroid.version:'Web'}),fields.remember!==false);},
    async signUp(fields){return accept(await request('signup',{...fields,deviceId,platform:native?'Android '+window.eromartAndroid.version:'Web'}),true);},
    async activate(fields){return accept(await request('activate',{...fields,deviceId,platform:native?'Android '+window.eromartAndroid.version:'Web'}),true);},
    async resume(){
      try{const result=await request('me',{deviceId,platform:native?'Android '+window.eromartAndroid.version:'Web'});return accept({...result,expiresAt:saved?.expiresAt,token:saved?.token},saved?.remember!==false);}
      catch(error){if(error.offline&&saved?.role==='tenant'){const claims=await verifyLease(saved.lease,config?.publicKey,{tenantId:saved.account.id,deviceId});if(claims)return {...saved,client:api,offline:true};}if(error.status===401){saved=null;localStorage.removeItem(sessionKey);sessionStorage.removeItem(sessionKey);return null;}throw error;}
    },
    async signOut(){try{await request('logout',{});}finally{saved=null;localStorage.removeItem(sessionKey);sessionStorage.removeItem(sessionKey);}},
    async changePassword(fields){const result=await request('password',fields);remember({...saved,...(native||remote?{token:result.token}:{}),expiresAt:result.expiresAt},false);return result;},
    async context(result){
      const account=result.account,key='eromart.quick-bill.register.'+account.id,metaKey=key+'.cloud';
      let claims=await verifyLease(result.lease,config.publicKey,{tenantId:account.id,deviceId}),meta=json(localStorage,metaKey)||{version:0,dirty:false},syncing=false,timer,problem='',stopped=false;
      let record;try{record=await request('register');}catch(error){if(!error.offline)throw error;}
      const local=json(localStorage,key);
      if(record&&(!local||!meta.dirty&&record.version>meta.version)){const state=record.state;if(local?.staff)state.staff=local.staff;if(local?.recovery)state.recovery=local.recovery;localStorage.setItem(key,JSON.stringify(state));meta={version:record.version,dirty:false,at:record.at};}
      else if(!local)throw Error('Connect once to download this shop before using it offline.');
      else if(record&&meta.dirty&&record.version!==meta.version)problem='Another device has newer data. Save a backup, then review the cloud copy.';
      const saveMeta=()=>localStorage.setItem(metaKey,JSON.stringify(meta));saveMeta();
      const notify=()=>window.dispatchEvent(new Event('quickbill-access'));
      async function refresh(){
        if(stopped)return;
        try{const next=await api.resume();if(!next||next.role!=='tenant'){claims=null;problem='Your session ended. Sign in again.';}else if(next.account.id!==account.id){claims=null;problem='The signed-in account changed in another tab. Reopen this shop by signing in again.';}else{const verified=await verifyLease(next.lease,config.publicKey,{tenantId:account.id,deviceId});if(verified){claims=verified;result.tenant=next.tenant;if(verified.status==='active'||verified.status==='trial')problem='';}}}
        catch(error){if(!error.offline)problem=error.message;}
        notify();if(meta.dirty)await sync();
      }
      async function sync(){
        if(stopped||syncing||!meta.dirty||!leaseAccess(claims).writable||problem)return;
        syncing=true;const operation=meta.operationId,state=json(localStorage,key);
        try{const response=await request('register',{version:meta.version,operationId:operation,page:meta.page,state});meta.version=response.version;meta.at=response.at;if(meta.operationId===operation)meta.dirty=false;saveMeta();}
        catch(error){if(!error.offline){problem=error.message;if(error.status===403){await refreshAccess();}if(error.status===401)claims=null;}}
        finally{syncing=false;notify();if(meta.dirty&&!problem&&!stopped&&meta.operationId!==operation)timer=setTimeout(sync,300);}
      }
      async function refreshAccess(){try{const next=await api.resume();if(next?.lease)claims=await verifyLease(next.lease,config.publicKey,{tenantId:account.id,deviceId});}catch{}}
      const context={account,registerKey:key,managed:true,client:api,
        get modules(){return claims?.modules??['Overview','Receipts','Settings'];},
        access(){return {...leaseAccess(claims),claims,problem,dirty:meta.dirty,lastSync:meta.at,syncing};},
        assertWrite(page,before,after){const access=leaseAccess(claims);if(!access.writable)throw Error(access.reason);if(problem)throw Error(problem);if(before&&after)assertModuleChange(before,after,page,context.modules);else if(!context.modules.includes(page))throw Error('This module is not assigned to your plan.');},
        onPersist(state,page){meta={...meta,dirty:true,page,operationId:crypto.randomUUID()};try{saveMeta();}catch{problem='Cloud sync could not be queued. Download a local backup and check device storage.';}clearTimeout(timer);timer=setTimeout(sync,1200);},
        async syncNow(){problem='';await refreshAccess();await sync();notify();return context.access();},
        refresh,
        async cloudCopy(){const current=await request('register'),previous=json(localStorage,key);if(previous?.staff)current.state.staff=previous.staff;if(previous?.recovery)current.state.recovery=previous.recovery;localStorage.setItem(key,JSON.stringify(current.state));meta={version:current.version,dirty:false,at:current.at};saveMeta();location.reload();},
        signOut:async()=>{if(meta.dirty&&leaseAccess(claims).writable)await sync();stopped=true;clearTimeout(timer);await api.signOut();location.replace('/');},
        finish(){const tick=setInterval(()=>{if(!stopped)notify();},15000),poll=setInterval(refresh,60000);window.addEventListener('online',refresh);context.dispose=()=>{stopped=true;clearInterval(tick);clearInterval(poll);clearTimeout(timer);window.removeEventListener('online',refresh);};if(meta.dirty)timer=setTimeout(sync,1500);}
      };
      return context;
    }
  };
  return api;
}
