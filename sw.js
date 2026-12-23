// Zorgt dat de site en het beheer ook openen zonder internet. Eerst internet, anders de bewaarde kopie.
const CACHE = 'reissite-15';
const SCHIL = ['./', 'index.html', 'beheer.html', 'css/basis.css', 'css/themas.css', 'css/wegwijzers.css', 'css/strakgeel.css', 'css/nacht.css', 'css/beheer.css', 'js/config.js', 'js/stand.js', 'js/api.js', 'js/trek.js', 'js/melding.js', 'js/site.js', 'js/beheer.js', 'icoon.svg', 'icoon.png', 'site.webmanifest'];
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

// ---- Meldingen. De melding komt leeg binnen; de titel halen we op met de inlog van dit apparaat.
async function toonMelding() {
  let m = {};
  try {
    const { api, token } = await (await (await caches.open('melding-reissite')).match('inlog')).json();
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 8000);
    m = await (await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ actie: 'laatste', token }), signal: stop.signal })).json();
    clearTimeout(t);
  } catch { /* geen bereik: dan zonder titel */ }
  const naar = m.reisId ? `./#/reis/${encodeURIComponent(m.reisId)}` : './#/';
  await self.registration.showNotification(m.titel || 'Nieuw verhaal', { body: m.titel ? m.tekst : 'Er staat een nieuw verhaal op de site.', icon: 'icoon.png', tag: 'nieuw-verhaal', renotify: true, data: { naar } });
  (await self.clients.matchAll({ type: 'window' })).forEach(c => c.postMessage({ vers: true }));
}
self.addEventListener('push', e => e.waitUntil(toonMelding()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const naar = new URL(e.notification.data?.naar || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window' })).find(c => !c.url.includes('beheer.html'));
    if (!open) return self.clients.openWindow(naar);
    open.postMessage({ naar });
    return open.focus();
  })());
});
