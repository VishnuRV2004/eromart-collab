import {createQuickStore} from './quick-bill-store.mjs';
import {createQuickRegister,createSampleRegister,expandSampleCatalog,escapeHtml} from './quick-bill-model.mjs';
import {authScreen,planCards,brand,button,iconButton,field,input,formError} from './quick-bill-ui.mjs';
import {createSaasClient,accountServer} from './saas-client.mjs';
import {attachSaasAccount} from './saas-account.mjs';
import {observeInterface} from './locale.mjs';

const sessionKey='eromart.quick-bill.session';
const store=createQuickStore();
const app=document.querySelector('#app');

export async function quickBillLogin(loadRegister,loadAdmin) {
  document.body.classList.add('quick-app');
  observeInterface();
  document.title='Eromart Quickbill';
  const skip=document.querySelector('.skip');
  skip.className='qb-skip';
  const dialog=document.createElement('dialog');
  dialog.id='qb-dialog';
  dialog.className='wide';
  dialog.setAttribute('aria-labelledby','qb-dialog-title');
  document.body.append(dialog);
  const cloud=createSaasClient(),adminOnly=location.pathname==='/saas'||new URL(location.href).searchParams.get('workspace')==='saas';
  document.body.classList.toggle('saas-login',adminOnly);
  let authMode='signin',busy=false,cloudConfig=cloud.config;
  const events=new AbortController();

  function showLogin(message='') {
    if(adminOnly)authMode='signin';
    app.innerHTML=authScreen(authMode);
    app.querySelector('main').id='main';
    if(cloudConfig?.enabled){
      const form=app.querySelector('#qb-auth-form');
      app.querySelector('.qb-auth-storage').textContent='Verified subscriptions work offline for up to 24 hours. Your business data stays available after expiry.';
      app.querySelector('.qb-auth-tabs').insertAdjacentHTML('beforeend','<button type="button" role="tab" aria-selected="'+(authMode==='activate')+'" data-qb="auth-activate">Activate account</button>');
      for(const tab of app.querySelectorAll('.qb-auth-tabs [role=tab]'))tab.setAttribute('aria-selected',String(tab.dataset.qb===(authMode==='create'?'auth-create':authMode==='activate'?'auth-activate':'auth-signin')));
      if(authMode==='activate'){
        app.querySelector('.qb-auth-form-wrap h2').textContent='Activate your shop.';app.querySelector('.qb-auth-sub').textContent='Use the code shared privately by your administrator.';
        form.dataset.form='activate';form.innerHTML=field('Email address',input('email','','type="email" required autocomplete="email" maxlength="160"'))+field('Activation code',input('code','','required autocomplete="one-time-code" maxlength="80"'))+field('Choose a password',input('password','','type="password" required minlength="12" maxlength="128" autocomplete="new-password"'))+field('Repeat your password',input('repeat','','type="password" required minlength="12" maxlength="128" autocomplete="new-password"'))+formError+'<button class="qb-btn primary qb-auth-submit" type="submit">Activate account</button>';
      }else if(authMode==='create'){
        const password=form.querySelector('[name=password]');password.minLength=12;
        form.querySelector('.qb-note').textContent='Create an online tenant account with a password of at least 12 characters. Your administrator manages subscriptions and renewals.';
        form.insertAdjacentHTML('afterbegin',field('Plan','<select name="planId">'+cloudConfig.plans.filter(plan=>plan.trialDays>0).map(plan=>'<option value="'+escapeHtml(plan.id)+'">'+escapeHtml(plan.name)+' · '+plan.trialDays+' day trial</option>').join('')+'</select>'));
        if(!cloudConfig.plans.some(plan=>plan.trialDays>0)){form.querySelector('button[type=submit]').disabled=true;form.querySelector('.qb-note').textContent='Ask your administrator to create your tenant and share an activation code.';}
      }else if(authMode==='link'){
        form.dataset.form='link';app.querySelector('.qb-auth-form-wrap h2').textContent='Link your device account.';app.querySelector('.qb-auth-sub').textContent='Verify your existing device login to create its online tenant. Existing local records are preserved.';
      }
      if(!adminOnly)app.querySelector('.qb-auth-storage').insertAdjacentHTML('afterend','<p class="qb-note" style="text-align:center;margin-top:12px"><button type="button" class="qb-btn text" data-qb="auth-link">Link an existing device account</button><br><a href="/saas">SaaS administrator sign in</a></p>');
      if(adminOnly){app.querySelector('.qb-auth-form-wrap h2').textContent='Platform administrator.';app.querySelector('.qb-auth-sub').textContent='Use your separate SaaS administrator credentials.';app.querySelector('.qb-auth-storage').textContent='Administrator sessions last 8 hours. Tenant data access is recorded in the audit log.';for(const element of app.querySelectorAll('.qb-auth-plan,.qb-auth-tabs,.qb-auth-or,.qb-demo-btn'))element.hidden=true;}
    }
    if(window.eromartAndroid&&!cloud.embedded){app.querySelector('.qb-auth-storage').insertAdjacentHTML('afterend','<details class="qb-note" style="margin-top:12px"><summary>Connect to an account server</summary><form id="qb-server-form">'+field('Account server',input('server',cloud.server,'type="url" required placeholder="https://accounts.yourcompany.com"'))+'<button class="qb-btn" type="submit">Connect server</button></form></details>');}
    if(!cloudConfig?.enabled&&localStorage.getItem('eromart.pos.v1')) {
      app.querySelector('.qb-auth-storage').insertAdjacentHTML('afterend',
        '<p class="qb-note" style="text-align:center;margin-top:12px"><a href="/?workspace=classic">Open your existing Eromart register</a></p>');
    }
    if(message)showError(message);
  }
  function showError(message) {
    const error=app.querySelector('.qb-form-error');
    if(error){error.hidden=false;error.textContent=message;}
  }
  async function sampleMenu() {
    const responses=await Promise.all(['/menu.json','/sample-retail.json'].map(path=>fetch(path)));
    if(responses.some(response=>!response.ok))throw Error('The product catalogue could not be loaded.');
    const [food,retail]=await Promise.all(responses.map(response=>response.json()));
    return [...food,...retail];
  }
  async function enter(result,remember,demoMenu) {
    const account=result.account;
    const registerKey=`eromart.quick-bill.register.${account.id}`;
    const seed=(result.record??await store.loadRegister(account.id))?.state;
    if(!seed)throw Error('This register could not be opened.');
    if(demoMenu){
      const current=JSON.parse(localStorage.getItem(registerKey)||'null')||seed;
      localStorage.setItem(registerKey,JSON.stringify(expandSampleCatalog(current,demoMenu)));
    }else if(!localStorage.getItem(registerKey))localStorage.setItem(registerKey,JSON.stringify(seed));
    if(remember!==undefined) {
      localStorage.removeItem(sessionKey);
      sessionStorage.removeItem(sessionKey);
      (remember?localStorage:sessionStorage).setItem(sessionKey,JSON.stringify({token:result.token}));
    }
    await loadRegister({account,registerKey,signOut:async()=>{
      await store.signOut(result.token);
      localStorage.removeItem(sessionKey);
      sessionStorage.removeItem(sessionKey);
      location.replace(location.pathname+location.search);
    },finish:()=>{
      events.abort();dialog.remove();
      document.body.classList.remove('quick-app');
      skip.className='skip';
      document.title='Eromart Quickbill';
    }});
  }
  async function enterCloud(result,migration){
    if(result.role==='admin'){
      await loadAdmin(cloud);events.abort();dialog.remove();return;
    }
    if(adminOnly)throw Error('This account is a tenant. Use your separate SaaS administrator credentials, or open the main login.');
    const context=await cloud.context(result);
    if(migration){localStorage.setItem(context.registerKey,JSON.stringify(migration));context.onPersist(migration,'Settings');}
    attachSaasAccount(context);
    await loadRegister({...context,finish:()=>{context.finish();events.abort();dialog.remove();document.body.classList.remove('quick-app');skip.className='skip';document.title='Eromart Quickbill';}});
  }
  async function run(task,submit) {
    if(busy)return;
    busy=true;
    if(submit)submit.disabled=true;
    try{await task();}catch(error){showError(error.message);}
    finally{busy=false;if(submit)submit.disabled=false;}
  }
  document.addEventListener('click',event=>{
    const control=event.target.closest('[data-qb]');
    if(!control||busy||(!app.contains(control)&&!dialog.contains(control)))return;
    switch(control.dataset.qb){
      case 'auth-signin':authMode='signin';showLogin();break;
      case 'auth-create':authMode='create';showLogin();break;
      case 'auth-activate':authMode='activate';showLogin();break;
      case 'auth-link':authMode='link';showLogin();break;
      case 'password':{
        const password=document.querySelector('#qb-password');
        const shown=password.type==='password';
        password.type=shown?'text':'password';
        control.setAttribute('aria-label',shown?'Hide password':'Show password');
        control.setAttribute('aria-pressed',String(shown));break;
      }
      case 'plans':
        dialog.innerHTML=`<header class="qb-dialog-head"><div><h2 id="qb-dialog-title">A plan for your kind of business.</h2><p>Start simple. Grow at your own pace.</p></div>${iconButton('close','close','Close dialog')}</header><div class="qb-dialog-body">${planCards()}</div><footer class="qb-dialog-foot">${button('Close','close')}</footer>`;
        dialog.showModal();break;
      case 'choose-plan':dialog.close();authMode='create';showLogin();break;
      case 'close':dialog.close();break;
      case 'demo':run(async()=>{const menu=await sampleMenu(),seed=createSampleRegister(menu);await enter(await store.demo(seed),undefined,menu);},control);break;
    }
  },{signal:events.signal});
  app.addEventListener('submit',event=>{
    const form=event.target;
    if(form.id==='qb-server-form'){event.preventDefault();try{localStorage.setItem('quickbill.account.server',accountServer(new FormData(form).get('server')));location.reload();}catch(error){showError(error.message);}return;}
    if(form.id!=='qb-auth-form')return;
    event.preventDefault();
    run(async()=>{
      const data=new FormData(form);
      if(cloudConfig?.enabled){
        const fields=Object.fromEntries(data);
        if(form.dataset.form==='activate'&&fields.password!==fields.repeat)throw Error('The passwords do not match.');
        if(form.dataset.form==='link'){
          const old=await store.signIn(fields.email,fields.password),state=JSON.parse(localStorage.getItem('eromart.quick-bill.register.'+old.account.id)||'null')||(await store.loadRegister(old.account.id))?.state;
          if(!state)throw Error('This device account has no register to link.');
          await enterCloud(await cloud.signUp({...fields,name:old.account.name,business:state.receiptSettings?.name||old.account.business,planId:'quick-bill'}),state);
        }else await enterCloud(form.dataset.form==='signup'?await cloud.signUp(fields):form.dataset.form==='activate'?await cloud.activate(fields):await cloud.signIn({...fields,remember:data.has('remember')}));
      }else if(form.dataset.form==='signup') {
        const fields=Object.fromEntries(data);
        const result=await store.createAccount(fields,createQuickRegister(fields.business));
        await enter(result,true);
      }else{
        const result=await store.signIn(data.get('email'),data.get('password'));
        await enter(result,data.has('remember'));
      }
    },event.submitter);
  },{signal:events.signal});

  app.innerHTML=`<div class="qb-loading">${brand()}<div></div><p>Getting your shop ready…</p></div>`;
  try {
    cloudConfig=await cloud.configuration();
    if(cloudConfig.enabled){const session=await cloud.resume();if(session)await enterCloud(session);else showLogin();}
    else {
    let saved;
    try{saved=JSON.parse(localStorage.getItem(sessionKey)||sessionStorage.getItem(sessionKey)||'null');}catch{}
    const session=await store.resume(saved);
    if(session)await enter(session);
    else showLogin();
    }
  }catch(error){
    if(document.body.classList.contains('quick-app'))showLogin(error.message);
    else app.innerHTML=`<main><h1>Could not open the register</h1><p>${escapeHtml(error.message)}</p><a href="/">Try again</a></main>`;
  }
  if('serviceWorker' in navigator&&!window.eromartAndroid)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{});
}
