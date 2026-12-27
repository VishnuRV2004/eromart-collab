const cacheName = 'eromart-pos-v123-reports-and-billing';
const files = ["/","/style.css","/app.mjs","/stock-view.mjs","/stock-theme.mjs","/stock-model.mjs","/customers-view.mjs","/customers-theme.mjs","/customers-model.mjs","/reports-model.mjs","/reports-theme.mjs","/reports-chart.mjs","/reports-view.mjs","/pos.mjs","/backup.mjs","/cakes.mjs","/gst.mjs","/staff.mjs","/categories.mjs","/receipt.mjs","/bluetooth-printer.mjs","/kitchen.mjs","/accounts.mjs","/photos.mjs","/locale.mjs","/menu.json","/eromart-logo.png","/manifest.webmanifest","/icons/app-192.png","/icons/app-512.png","/icons/eromart-mark.svg","/images/credits.md","/images/milk-bread.jpg","/images/multigrain-loaf.jpg","/images/butter-bun.jpg","/images/chocolate-cake.jpg","/images/vanilla-cake.jpg","/images/croissant.jpg","/images/vegetable-puff.jpg","/images/chocolate-cookie.jpg","/images/idli.jpg","/images/masala-dosa.jpg","/images/medu-vada.jpg","/images/onion-uttapam.jpg","/images/paneer-rice.jpg","/images/chicken-biryani.jpg","/images/vegetable-meals.jpg","/images/dal-rice.jpg","/images/paneer-sandwich.jpg","/images/masala-fries.jpg","/images/samosa.jpg","/images/filter-coffee.jpg","/images/masala-chai.jpg","/images/mint-lime-soda.jpg","/images/cold-coffee.jpg","/images/gulab-jamun.jpg","/images/vanilla-scoop.jpg","/images/ghee-pongal.jpg","/tables-view.mjs","/tables-theme.mjs","/tables-model.mjs","/dashboard.css","/products-view.mjs","/products-model.mjs","/products.css","/billing-model.mjs","/billing-theme.mjs","/billing-view.mjs"];

files.push('/receipts-view.mjs','/receipts-model.mjs','/receipts.css');
files.push('/images/product-placeholder.svg');
files.push('/sample-retail.json');
files.push('/sample-retail-locale.mjs');
files.push('/reports-pdf.mjs');
files.push('/reports-insights.mjs');
files.push('/upi-qr.mjs','/vendor/qrcode-generator.mjs','/vendor/qrcode-generator.LICENSE.txt');
files.push('/mobile-number.mjs');
files.push('/phone-fields.mjs');
files.push('/closing.mjs','/sharing.mjs','/combos.mjs','/counter-ui.mjs');
files.push('/bakery.mjs','/bakery-ui.mjs','/online.mjs','/online-ui.mjs');
files.push('/purchase-numbers.mjs');
files.push('/ui-icons.mjs','/icons/LUCIDE-LICENSE.txt','/mobile-shell.mjs','/mobile-workspace.mjs','/quickbill-mobile.css','/fonts/Inter-latin.woff2','/fonts/Inter-latin-ext.woff2','/fonts/OFL.txt','/locale-catalog.mjs');
const payrollCacheVersion=cacheName+'-quickbill-locales-v28';
files.push('/entry.mjs','/plans.mjs','/quick-bill-app.mjs','/quick-bill-model.mjs','/quick-bill-store.mjs','/quick-bill-ui.mjs','/quick-bill.css','/quick-bill-register.css','/eromart-official-logo.png');
files.push('/saas-model.mjs','/saas-client.mjs','/saas-account.mjs','/saas-admin.mjs','/saas-admin.css');
files.push('/settings-view.mjs','/settings-model.mjs','/settings.css');
files.push('/payroll-view.mjs','/payroll-model.mjs','/payroll-ledger.mjs','/payroll.css');
self.addEventListener('install', event => {
  event.waitUntil(caches.open(payrollCacheVersion).then(cache => cache.addAll(files)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('eromart-pos-') && key !== payrollCacheVersion).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  const path = new URL(event.request.url).pathname;
  if (!files.includes(path)) return;
  event.respondWith(caches.open(payrollCacheVersion).then(async cache=>{
    const cached=await cache.match(path);
    return cached ?? fetch(event.request);
  }));
});
