// Offline support for the Vite build.
// - Pages (navigations): network first, so a new deploy shows up right away; cached copy when offline.
// - Everything else same-origin (hashed JS/CSS, icons, manifest): cache first; hashed names change every deploy.
// - Google Fonts: cache first.
// Bump VERSION only if this file's caching strategy changes.
const VERSION = 'glide-v3';
const FONTS = 'glide-fonts';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(['./', './index.html'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const cacheFirst = (cacheName, req) => caches.open(cacheName).then(c => c.match(req).then(hit =>
  hit || fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; })));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;

  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) { e.respondWith(cacheFirst(FONTS, req)); return; }
  if (url.origin !== location.origin) return; // food APIs + barcode CDN go straight to the network

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req)
      .then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./index.html', copy)); return res; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(cacheFirst(VERSION, req));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list =>
    list.length ? list[0].focus() : self.clients.openWindow('./index.html#' + (e.notification.data?.tab || 'home'))));
});
