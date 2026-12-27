import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createCloud } from './cloud.mjs';
import { razorpayGateway } from './razorpay.mjs';
import {createCommerce} from './commerce.mjs';
import {createSaas} from './saas.mjs';

const types = {
  '/upi-qr.mjs':'text/javascript; charset=utf-8',
  '/vendor/qrcode-generator.mjs':'text/javascript; charset=utf-8',
  '/vendor/qrcode-generator.LICENSE.txt':'text/plain; charset=utf-8',
  '/receipts-view.mjs': 'text/javascript; charset=utf-8',
  '/receipts-model.mjs': 'text/javascript; charset=utf-8',
  '/receipts.css': 'text/css; charset=utf-8',
  '/products-view.mjs': 'text/javascript; charset=utf-8',
  '/products-model.mjs': 'text/javascript; charset=utf-8',
  '/products.css': 'text/css; charset=utf-8',
  '/': 'text/html; charset=utf-8',
  '/style.css': 'text/css',
  '/dashboard.css': 'text/css',
  '/app.mjs': 'text/javascript',
  '/billing-model.mjs': 'text/javascript',
  '/billing-theme.mjs': 'text/javascript',
  '/billing-view.mjs': 'text/javascript',
  '/stock-view.mjs': 'text/javascript',
  '/stock-theme.mjs': 'text/javascript',
  '/stock-model.mjs': 'text/javascript',
  '/ui-icons.mjs': 'text/javascript',
  '/icons/LUCIDE-LICENSE.txt': 'text/plain; charset=utf-8',
  '/mobile-shell.mjs': 'text/javascript',
  '/mobile-workspace.mjs': 'text/javascript',
  '/quickbill-mobile.css': 'text/css; charset=utf-8',
  '/fonts/Inter-latin.woff2': 'font/woff2',
  '/fonts/Inter-latin-ext.woff2': 'font/woff2',
  '/fonts/OFL.txt': 'text/plain; charset=utf-8',
  '/purchase-numbers.mjs': 'text/javascript',
  '/customers-view.mjs': 'text/javascript',
  '/customers-theme.mjs': 'text/javascript',
  '/customers-model.mjs': 'text/javascript',
  '/reports-model.mjs': 'text/javascript',
  '/reports-theme.mjs': 'text/javascript',
  '/reports-chart.mjs': 'text/javascript',
  '/reports-insights.mjs': 'text/javascript',
  '/reports-view.mjs': 'text/javascript',
  '/reports-pdf.mjs': 'text/javascript',
  '/mobile-number.mjs': 'text/javascript',
  '/phone-fields.mjs': 'text/javascript',
  '/tables-view.mjs': 'text/javascript',
  '/tables-theme.mjs': 'text/javascript',
  '/tables-model.mjs': 'text/javascript',
  '/pos.mjs': 'text/javascript',
  '/backup.mjs': 'text/javascript',
  '/cakes.mjs': 'text/javascript',
  '/gst.mjs': 'text/javascript',
  '/staff.mjs': 'text/javascript',
  '/categories.mjs': 'text/javascript',
  '/closing.mjs': 'text/javascript',
  '/sharing.mjs': 'text/javascript',
  '/combos.mjs': 'text/javascript',
  '/counter-ui.mjs': 'text/javascript',
  '/bakery.mjs': 'text/javascript',
  '/bakery-ui.mjs': 'text/javascript',
  '/online.mjs': 'text/javascript',
  '/online-ui.mjs': 'text/javascript',
  '/shop.mjs': 'text/javascript',
  '/shop': 'text/html; charset=utf-8',
  '/online-admin': 'text/html; charset=utf-8',
  '/receipt.mjs': 'text/javascript',
  '/bluetooth-printer.mjs': 'text/javascript',
  '/accounts.mjs': 'text/javascript',
  '/photos.mjs': 'text/javascript',
  '/locale.mjs': 'text/javascript',
  '/sample-retail-locale.mjs': 'text/javascript',
  '/locale-catalog.mjs': 'text/javascript; charset=utf-8',
  '/kitchen.mjs': 'text/javascript',
  '/menu.json': 'application/json',
  '/sample-retail.json': 'application/json',
  '/eromart-logo.png': 'image/png',
  '/manifest.webmanifest': 'application/manifest+json',
  '/icons/app-192.png': 'image/png',
  '/icons/app-512.png': 'image/png',
  '/icons/eromart-mark.svg': 'image/svg+xml',
  '/images/product-placeholder.svg': 'image/svg+xml',
  '/images/milk-bread.jpg': 'image/jpeg',
  '/images/multigrain-loaf.jpg': 'image/jpeg',
  '/images/butter-bun.jpg': 'image/jpeg',
  '/images/chocolate-cake.jpg': 'image/jpeg',
  '/images/vanilla-cake.jpg': 'image/jpeg',
  '/images/croissant.jpg': 'image/jpeg',
  '/images/vegetable-puff.jpg': 'image/jpeg',
  '/images/chocolate-cookie.jpg': 'image/jpeg',
  '/images/idli.jpg': 'image/jpeg',
  '/images/masala-dosa.jpg': 'image/jpeg',
  '/images/medu-vada.jpg': 'image/jpeg',
  '/images/onion-uttapam.jpg': 'image/jpeg',
  '/images/paneer-rice.jpg': 'image/jpeg',
  '/images/chicken-biryani.jpg': 'image/jpeg',
  '/images/vegetable-meals.jpg': 'image/jpeg',
  '/images/dal-rice.jpg': 'image/jpeg',
  '/images/paneer-sandwich.jpg': 'image/jpeg',
  '/images/masala-fries.jpg': 'image/jpeg',
  '/images/samosa.jpg': 'image/jpeg',
  '/images/filter-coffee.jpg': 'image/jpeg',
  '/images/masala-chai.jpg': 'image/jpeg',
  '/images/mint-lime-soda.jpg': 'image/jpeg',
  '/images/cold-coffee.jpg': 'image/jpeg',
  '/images/gulab-jamun.jpg': 'image/jpeg',
  '/images/vanilla-scoop.jpg': 'image/jpeg',
  '/images/ghee-pongal.jpg': 'image/jpeg',
  '/images/credits.md': 'text/plain; charset=utf-8',
  '/sw.js': 'text/javascript',
  '/owner': 'text/html; charset=utf-8',
  '/owner.mjs': 'text/javascript',
  '/staff': 'text/html; charset=utf-8',
  '/back-office': 'text/html; charset=utf-8',
  '/operations.mjs': 'text/javascript'
};
Object.assign(types,{'/payroll-view.mjs':'text/javascript; charset=utf-8','/payroll-model.mjs':'text/javascript; charset=utf-8','/payroll-ledger.mjs':'text/javascript; charset=utf-8','/payroll.css':'text/css; charset=utf-8'});

Object.assign(types,{'/settings-view.mjs':'text/javascript; charset=utf-8','/settings-model.mjs':'text/javascript; charset=utf-8','/settings.css':'text/css; charset=utf-8'});
for(const module of ['entry','plans','quick-bill-app','quick-bill-model','quick-bill-store','quick-bill-ui'])types['/'+module+'.mjs']='text/javascript; charset=utf-8';
types['/quick-bill.css']=types['/quick-bill-register.css']='text/css; charset=utf-8';
types['/eromart-official-logo.png']='image/png';
for(const module of ['saas-client','saas-model','saas-admin','saas-account'])types['/'+module+'.mjs']='text/javascript; charset=utf-8';
types['/saas-admin.css']='text/css; charset=utf-8';types['/saas']='text/html; charset=utf-8';

export function eromartServer({ gateway, registerOrigin=process.env.EROMART_REGISTER_ORIGIN, ...config } = {}) {
  const saasEnabled=config.saasEnabled??(process.env.QUICKBILL_SAAS==='1'||Boolean(process.env.QUICKBILL_ADMIN_EMAIL));
  const saas=saasEnabled?createSaas({directory:resolve(config.directory||process.env.EROMART_DATA_DIR||'.eromart-data'),
    adminEmail:config.saasAdminEmail??process.env.QUICKBILL_ADMIN_EMAIL,adminPassword:config.saasAdminPassword??process.env.QUICKBILL_ADMIN_PASSWORD,
    secureCookies:config.saasSecureCookies??process.env.QUICKBILL_COOKIE_SECURE==='1',allowedOrigins:config.saasOrigins??['https://appassets.androidplatform.net',...(process.env.QUICKBILL_ALLOWED_ORIGINS||'').split(',').filter(Boolean)],log:config.log}):undefined;
  const registerOrigins=(Array.isArray(registerOrigin)?registerOrigin:String(registerOrigin||'').split(',')).map(value=>value.trim()).filter(Boolean);
  const commerce=createCommerce({directory:resolve(config.directory || process.env.EROMART_DATA_DIR || '.eromart-data'),
    registerKey:config.registerKey ?? process.env.EROMART_REGISTER_KEY,ownerKey:config.ownerKey ?? process.env.EROMART_OWNER_KEY,
    marketplaceKey:config.marketplaceKey ?? process.env.EROMART_MARKETPLACE_KEY,log:config.log});
  const api=createCloud({
    directory:resolve(process.env.EROMART_DATA_DIR || '.eromart-data'),
    registerKey:process.env.EROMART_REGISTER_KEY,ownerKey:process.env.EROMART_OWNER_KEY,...config,
    gateway:gateway ?? razorpayGateway({key:process.env.RAZORPAY_KEY_ID,secret:process.env.RAZORPAY_KEY_SECRET,
      mode:process.env.EROMART_PAYMENT_MODE || 'test'})
  });
  return createServer(async (req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path.startsWith('/api/')) {
    if(path.startsWith('/api/saas/')){
      if(saas)await saas.handle(req,res,path);
      else res.writeHead(path==='/api/saas/config'?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(path==='/api/saas/config'?{enabled:false}:{error:'The account server is not enabled.'}));
      return;
    }
    if (registerOrigins.includes(req.headers.origin)) {
      res.setHeader('Access-Control-Allow-Origin',req.headers.origin);
      res.setHeader('Vary','Origin');
      res.setHeader('Access-Control-Allow-Methods','GET, POST');
      res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
      if (req.method==='OPTIONS') { res.writeHead(204).end(); return; }
    }
    if(path.startsWith('/api/shop/')||path.startsWith('/api/commerce/')||path.startsWith('/api/marketplace/'))await commerce(req,res,path);
    else await api(req,res,path);
    return;
  }
  if (!Object.hasOwn(types, path)) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const html={'/saas':'/index.html','/':'/index.html','/owner':'/owner.html','/staff':'/operations.html','/back-office':'/operations.html','/shop':'/shop.html','/online-admin':'/shop.html'};
    const content = await readFile(new URL('./app' + (html[path] ?? path), import.meta.url));
    res.writeHead(200, { 'Content-Type': types[path], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }).end(content);
  } catch {
    res.writeHead(500).end('Could not read the application file');
  }
  });
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const port=Number(process.env.EROMART_PORT || 4173);
  eromartServer().listen(port,'127.0.0.1',()=>console.log('Eromart POS · http://127.0.0.1:'+port));
}
