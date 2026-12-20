const classic=new URL(location.href).searchParams.get('workspace')==='classic';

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
  await Promise.all(['/style.css','/products.css','/receipts.css','/dashboard.css'].map(stylesheet));
  if(quickBill) {
    await stylesheet('/quick-bill-register.css');
    window.eromartQuickBill=quickBill;
    quickBill.finish();
  }
  await import('./app.mjs');
}

if(classic)await openRegister();
else {
  const authStyles=await stylesheet('/quick-bill.css');
  const {quickBillLogin}=await import('./quick-bill-app.mjs');
  await quickBillLogin(async context=>{
    authStyles.remove();
    await openRegister(context);
  });
}
