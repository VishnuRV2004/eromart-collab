const encoder=new TextEncoder();
const iterations=600000;
const day=24*60*60*1000;
const hex=buffer=>Array.from(new Uint8Array(buffer),n=>n.toString(16).padStart(2,'0')).join('');
const bytes=value=>Uint8Array.from(value.match(/.{2}/g)??[],n=>Number.parseInt(n,16));

export function emailAddress(value) {
  const email=String(value??'').trim().toLowerCase();
  if(email.length>160||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email address.');
  return email;
}
export function accountDetails(fields) {
  const name=String(fields.name??'').trim(),business=String(fields.business??'').trim();
  if(!name||name.length>80)throw Error('Enter your name, up to 80 characters.');
  if(!business||business.length>100)throw Error('Enter your business name, up to 100 characters.');
  if(fields.plan&&fields.plan!=='quick-bill')throw Error('Quick bill is the only available plan right now.');
  return {name,business,email:emailAddress(fields.email),plan:'quick-bill'};
}
export async function passwordCredentials(password) {
  if(typeof password!=='string'||!password.length||password.length>128)throw Error('Enter a password of up to 128 characters.');
  const salt=crypto.getRandomValues(new Uint8Array(16));
  return {algorithm:'PBKDF2-SHA256',iterations,salt:hex(salt),hash:await passwordHash(password,salt,iterations)};
}
async function passwordHash(password,salt,count) {
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:count},key,256));
}
export async function verifyPassword(password,credentials) {
  if(typeof password!=='string'||password.length>128||!credentials||credentials.algorithm!=='PBKDF2-SHA256'||credentials.iterations!==iterations||!/^([a-f0-9]{32})$/.test(credentials.salt)||!/^([a-f0-9]{64})$/.test(credentials.hash))return false;
  const actual=await passwordHash(password,bytes(credentials.salt),credentials.iterations);
  let different=0;for(let i=0;i<actual.length;i++)different|=actual.charCodeAt(i)^credentials.hash.charCodeAt(i);
  return different===0;
}
export function loginAttempt(account,success,now=Date.now()) {
  if((account.lockedUntil??0)>now)throw Error('Too many attempts. Wait a minute, then try again.');
  if(success)return {...account,failedAttempts:0,lockedUntil:0};
  const attempts=(account.lockedUntil&&account.lockedUntil<=now?0:account.failedAttempts??0)+1;
  return {...account,failedAttempts:attempts,lockedUntil:attempts>=5?now+60000:0};
}
const tokenHash=async value=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(value)));

export function createQuickStore(name='eromart-quick-bill-v1') {
  let connection;
  const open=()=>connection??=new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(Error('Device storage is unavailable. Use a supported browser with storage enabled.'));return;}
    const request=indexedDB.open(name,1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      db.createObjectStore('accounts',{keyPath:'id'}).createIndex('email','email',{unique:true});
      db.createObjectStore('registers',{keyPath:'id'});
      db.createObjectStore('sessions',{keyPath:'id'});
    };
    request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();connection=undefined;};resolve(request.result);};
    request.onerror=()=>{connection=undefined;reject(Error('Cannot open device storage. Check available space and try again.'));};
    request.onblocked=()=>{connection=undefined;reject(Error('Close other Eromart tabs and try again.'));};
  });
  async function read(store,key,index) {
    const db=await open();return new Promise((resolve,reject)=>{
      const tx=db.transaction(store,'readonly'),source=tx.objectStore(store);
      const request=(index?source.index(index):source).get(key);
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(Error('Device data could not be read. Try again.'));
    });
  }
  async function write(stores,action) {
    const db=await open();return new Promise((resolve,reject)=>{
      const tx=db.transaction(stores,'readwrite');let result,error;
      try{result=action(tx,value=>{error=value;tx.abort();});}catch(problem){error=problem;tx.abort();}
      tx.oncomplete=()=>resolve(typeof result==='function'?result():result);
      tx.onabort=()=>reject(error??(tx.error?.name==='ConstraintError'?Error('This email already has an account on this device. Sign in instead.'):Error('Could not save. Check device storage and try again. Your previous data is unchanged.')));
    });
  }
  async function session(accountId) {
    const token=hex(crypto.getRandomValues(new Uint8Array(32))),id=await tokenHash(token);
    await write(['sessions'],tx=>tx.objectStore('sessions').put({id,accountId,expiresAt:Date.now()+30*day}));
    return {token,accountId};
  }
  return {
    async createAccount(fields,state) {
      const details=accountDetails(fields),credentials=await passwordCredentials(fields.password);
      const account={...details,id:crypto.randomUUID(),credentials,createdAt:new Date().toISOString()};
      await write(['accounts','registers'],tx=>{
        tx.objectStore('accounts').add(account);
        tx.objectStore('registers').add({id:account.id,state,revision:0});
      });
      return {account,...await session(account.id)};
    },
    async signIn(email,password) {
      const emailKey=emailAddress(email),account=await read('accounts',emailKey,'email');
      if(!account){await passwordCredentials('unmatched-account-password');throw Error('Email or password is incorrect. Accounts are saved on the device where they were created.');}
      loginAttempt(account,true);
      const valid=await verifyPassword(password,account.credentials);
      await write(['accounts'],(tx,abort)=>{
        const store=tx.objectStore('accounts'),request=store.get(account.id);
        request.onsuccess=()=>{try{store.put(loginAttempt(request.result,valid));}catch(problem){abort(problem);}};
      });
      if(!valid)throw Error('Email or password is incorrect.');
      return {account:{...account,failedAttempts:0,lockedUntil:0},...await session(account.id)};
    },
    async resume(saved) {
      if(!saved?.token||typeof saved.token!=='string'||!/^[a-f0-9]{64}$/.test(saved.token))return;
      const entry=await read('sessions',await tokenHash(saved.token));
      if(!entry||entry.expiresAt<Date.now())return;
      const account=await read('accounts',entry.accountId);
      return account?{account,token:saved.token,accountId:account.id}:undefined;
    },
    async signOut(token) {
      if(!token)return;const id=await tokenHash(token);
      await write(['sessions'],tx=>tx.objectStore('sessions').delete(id));
    },
    async demo(state) {
      let record=await read('registers','demo');
      if(!record){await write(['registers'],tx=>tx.objectStore('registers').put({id:'demo',state,revision:0}));record=await read('registers','demo');}
      return {account:{id:'demo',name:'Alex',business:'The Daily Bake',plan:'quick-bill',email:'Demo · on this device'},record};
    },
    loadRegister:id=>read('registers',id),
    async commit(id,expectedRevision,change) {
      let committed;
      await write(['registers'],(tx,abort)=>{
        const store=tx.objectStore('registers'),request=store.get(id);
        request.onsuccess=()=>{
          try {
            const current=request.result;
            if(!current)throw Error('Your register could not be found. Sign in again.');
            if(current.revision!==expectedRevision)throw Object.assign(Error('This register changed in another tab. The latest data has been loaded; review and try again.'),{code:'STALE_REGISTER'});
            const next=structuredClone(current.state),result=change(next);
            if(result&&typeof result.then==='function')throw Error('Register changes must be synchronous.');
            committed={id,state:next,revision:current.revision+1,result};store.put({id,state:next,revision:committed.revision});
          }catch(problem){abort(problem);}
        };
      });
      return committed;
    },
    async replace(id,revision,state) {
      return this.commit(id,revision,next=>{for(const key of Object.keys(next))delete next[key];Object.assign(next,structuredClone(state));});
    },
  };
}
