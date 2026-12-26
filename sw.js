/* İnternet yokken son inen hali gösterir. Bellekte duran dosyalar da şifrelidir. */
const AD = 'dukkan-1';
const KABUK = ['./', 'giris.js', 'ac.js', 'logo.png', 'manifest.webmanifest', 'ikon-180.png', 'ikon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(AD).then((c) => c.addAll(KABUK)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((a) => Promise.all(a.filter((x) => x !== AD && x.startsWith('dukkan-')).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
const isaretle = async (c) => { const h = new Headers(c.headers); h.set('x-dukkan', 'bellek'); return new Response(await c.blob(), { status: 200, headers: h }); };
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const ic = u.href.startsWith(self.registration.scope) ? u.href.slice(self.registration.scope.length).split('?')[0] : null;
  if (ic === null || (ic.includes('/') && !ic.startsWith('p/'))) return; // aynı adresteki başka sitelere karışma
  const ad = u.origin + u.pathname;
  e.respondWith((async () => {
    const c = await caches.open(AD);
    if (u.pathname.includes('/p/')) {
      const v = await c.match(ad); if (v) return v;
      const y = await fetch(e.request); if (y.ok) c.put(ad, y.clone()); return y;
    }
    const kes = new AbortController(); const s = setTimeout(() => kes.abort(), 6000);
    try {
      const y = await fetch(e.request.url, { cache: 'no-cache', signal: kes.signal });
      clearTimeout(s);
      if (y.ok) { c.put(ad, y.clone()); return y; }
      const v = await c.match(ad); return v ? isaretle(v) : y;
    } catch (h) { clearTimeout(s); const v = await c.match(ad); if (v) return isaretle(v); throw h; }
  })());
});
self.addEventListener('message', (e) => {
  const k = e.data && e.data.kalsin; if (!k) return;
  e.waitUntil(caches.open(AD).then(async (c) => { for (const r of await c.keys()) { const m = /\/p\/([^/.]+)\.bin/.exec(r.url); if (m && !k.includes(m[1])) await c.delete(r); } }));
});
