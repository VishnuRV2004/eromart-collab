const cacheName = 'eromart-pos-v1';
const files = ['/', '/style.css', '/app.mjs', '/pos.mjs', '/menu.json', '/manifest.webmanifest', '/icons/app-192.png', '/icons/app-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('eromart-pos-') && key !== cacheName).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  const path = new URL(event.request.url).pathname;
  if (!files.includes(path)) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(path)));
});
