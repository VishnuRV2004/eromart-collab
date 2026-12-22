import {createQuickStore} from './quick-bill-store.mjs';
import {createQuickRegister,createSampleRegister,expandSampleCatalog,escapeHtml} from './quick-bill-model.mjs';
import {authScreen,planCards,brand,button,iconButton} from './quick-bill-ui.mjs';
import {observeInterface} from './locale.mjs';

const sessionKey='eromart.quick-bill.session';
const store=createQuickStore();
const app=document.querySelector('#app');

export async function quickBillLogin(loadRegister) {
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
  let authMode='signin',busy=false;
  const events=new AbortController();

  function showLogin(message='') {
    app.innerHTML=authScreen(authMode);
    app.querySelector('main').id='main';
    if(localStorage.getItem('eromart.pos.v1')) {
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
    if(form.id!=='qb-auth-form')return;
    event.preventDefault();
    run(async()=>{
      const data=new FormData(form);
      if(form.dataset.form==='signup') {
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
    let saved;
    try{saved=JSON.parse(localStorage.getItem(sessionKey)||sessionStorage.getItem(sessionKey)||'null');}catch{}
    const session=await store.resume(saved);
    if(session)await enter(session);
    else showLogin();
  }catch(error){
    if(document.body.classList.contains('quick-app'))showLogin(error.message);
    else app.innerHTML=`<main><h1>Could not open the register</h1><p>${escapeHtml(error.message)}</p><a href="/">Try again</a></main>`;
  }
  if('serviceWorker' in navigator&&!window.eromartAndroid)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{});
}
