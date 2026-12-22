// Zorgt dat de site en het beheer ook openen zonder internet. Eerst internet, anders de bewaarde kopie.
const CACHE = 'reissite-7';
const SCHIL = ['./', 'index.html', 'beheer.html', 'css/basis.css', 'css/themas.css', 'css/wegwijzers.css', 'css/strakgeel.css', 'css/beheer.css', 'js/config.js', 'js/api.js', 'js/site.js', 'js/beheer.js', 'icoon.svg', 'icoon.png', 'site.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SCHIL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('reissite-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.search || /\/(foto|voorbeeld)\//.test(u.pathname)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, k))); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || Response.error())));
});
