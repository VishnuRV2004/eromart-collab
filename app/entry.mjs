const classic=new URL(location.href).searchParams.get('workspace')==='classic';
import {watchPhoneFields} from './phone-fields.mjs';
let mobileStyles;

function stylesheet(href) {
  return new Promise((resolve,reject)=>{
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href=href;
    link.onload=()=>resolve(link);
    link.onerror=()=>reject(Error('Could not load the application styles.'));
    document.head.append(link);
  });
}

async function openRegister(quickBill) {
  const loading=quickBill?document.createElement('div'):null;
  if(loading){
    loading.className='qb-register-loading';
    loading.setAttribute('role','status');
    loading.textContent='Opening your shop…';
    document.body.append(loading);
    document.querySelector('#app').setAttribute('aria-busy','true');
  }
  try{
    await Promise.all(['/style.css','/products.css','/receipts.css','/dashboard.css'].map(stylesheet));
    if(quickBill) {
      await stylesheet('/quick-bill-register.css');
      if(mobileStyles)document.head.append(mobileStyles);
      window.eromartQuickBill=quickBill;
    }
    await import('./app.mjs');
    quickBill?.finish();
  }finally{
    loading?.remove();
    document.querySelector('#app').removeAttribute('aria-busy');
  }
}

let classicAllowed=classic;
if(classic){try{const config=await fetch('/api/saas/config',{cache:'no-store'}).then(response=>response.json());classicAllowed=!config.enabled&&!window.eromartAndroid?.accountServer;}catch{try{classicAllowed=!JSON.parse(localStorage.getItem('quickbill.cloud.config')||'null')?.enabled&&!window.eromartAndroid?.accountServer;}catch{classicAllowed=false;}}}
if(classicAllowed)await openRegister();
else {
  document.documentElement.style.colorScheme='light';
  try{localStorage.removeItem('eromart.quickbill.theme');}catch{}
  watchPhoneFields(document.body);
  const authStyles=await stylesheet('/quick-bill.css');
  mobileStyles=await stylesheet('/quickbill-mobile.css');
  const {quickBillLogin}=await import('./quick-bill-app.mjs');
  await quickBillLogin(async context=>{
    await openRegister(context);
    authStyles.remove();
    history.scrollRestoration='manual';
    const resetScroll=()=>{
      document.activeElement?.blur();
      window.scrollTo({top:0,left:0,behavior:'instant'});
      for(const element of document.querySelectorAll('#app,.workspace,#main'))element.scrollTop=0;
    };
    resetScroll();
    await new Promise(resolve=>requestAnimationFrame(()=>{resetScroll();requestAnimationFrame(()=>{resetScroll();resolve();});}));
  },async client=>{await stylesheet('/saas-admin.css');const {mountSaasAdmin}=await import('./saas-admin.mjs');await mountSaasAdmin(client);authStyles.remove();mobileStyles?.remove();});
}
