/* Bütün içerik şifrelidir. Şifre bu telefondan çıkmaz; yalnız kilidi burada açmak için kullanılır. */
(() => {
  const $ = (s) => document.querySelector(s);
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const yazi = new TextDecoder();
  const bayt = (s) => new TextEncoder().encode(s);
  let anahtar = null; let surum = null; let cevrimdisi = false; let sonBakis = 0;

  // ---- anahtar bu cihazda, dışarı verilemeyen biçimde saklanır ----
  const depo = (is) => new Promise((tamam, olmadi) => {
    const a = indexedDB.open('dukkan', 1);
    a.onupgradeneeded = () => a.result.createObjectStore('k');
    a.onerror = () => olmadi(a.error);
    a.onsuccess = () => { const t = a.result.transaction('k', 'readwrite'); const r = is(t.objectStore('k')); t.oncomplete = () => { a.result.close(); tamam(r && r.result); }; t.onerror = () => olmadi(t.error); };
  });
  const oku = (ad) => depo((s) => s.get(ad)).catch(() => null);
  const yaz = (ad, v) => depo((s) => s.put(v, ad)).catch(() => null);
  const sil = () => depo((s) => s.clear()).catch(() => null);

  const al = async (yol, taze) => {
    const c = await fetch(taze ? yol + '?t=' + Date.now() : yol, taze ? { cache: 'no-store' } : {});
    if (!c.ok) throw new Error('indirilemedi ' + c.status);
    return c;
  };
  async function surumAl() {
    const c = await al('surum.json', true);
    cevrimdisi = c.headers.get('x-dukkan') === 'bellek';
    sonBakis = Date.now();
    return c.json();
  }
  async function coz(ad) {
    const k = surum.d[ad]; if (!k) throw new Error('yok: ' + ad);
    const d = new Uint8Array(await (await al('p/' + k + '.bin')).arrayBuffer());
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12), additionalData: bayt(ad) }, anahtar, d.subarray(12)));
  }
  let acici = null;
  async function ac(d) {
    if (window.DecompressionStream) { try { return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); } catch (e) { /* aşağıdaki yol */ } }
    if (!acici) acici = new Promise((t, o) => { const s = document.createElement('script'); s.src = 'ac.js'; s.onload = t; s.onerror = o; document.head.append(s); });
    await acici; return window.fflate.gunzipSync(d);
  }
  const jsonOku = async (ad) => JSON.parse(yazi.decode(await ac(await coz(ad))));

  async function kilidiAc(kadi, sifre) {
    const k = await (await al('kilit.json', true)).json();
    const ham = await crypto.subtle.importKey('raw', bayt(kadi.trim().toLocaleLowerCase('tr') + '\n' + sifre.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    const kek = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(k.salt), iterations: k.iter }, ham, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let ozel;
    try { ozel = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(k.iv) }, kek, b64(k.sarili)); } catch (e) { throw new Error('YANLIS'); }
    const rsa = await crypto.subtle.importKey('pkcs8', ozel, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
    const dek = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, rsa, b64(k.dek));
    anahtar = await crypto.subtle.importKey('raw', dek, 'AES-GCM', false, ['decrypt']);
    await yaz('anahtar', { a: anahtar, no: surum.kilit, kadi: kadi.trim() });
  }

  // ---- uygulamaya verilen köprü (bilgisayardaki programla aynı arayüz) ----
  const dinleyen = []; let veri = null; let veriNo = null; let kadiSon = '';
  const durumu = () => ({ giris: true, hesap: kadiSon, cevrimdisi, sonEsitleme: sonBakis || null, esitleme: '' });
  const bildir = (ad, v) => dinleyen.forEach((f) => f(ad, v));
  async function bak() {
    const eski = surum; let yeni;
    try { yeni = await surumAl(); } catch (e) { cevrimdisi = true; bildir('durum', durumu()); return durumu(); }
    if (yeni.kilit !== eski.kilit) { await sil(); location.reload(); return durumu(); }
    if (yeni.d.uyg !== eski.d.uyg) { location.reload(); return durumu(); }
    surum = yeni;
    let geldi = false;
    if (yeni.d.veri !== veriNo) {
      try { veri = await jsonOku('veri'); veriNo = yeni.d.veri; geldi = true; bildir('veri'); } catch (e) { surum = eski; cevrimdisi = true; }
    }
    temizle(); bildir('durum', durumu());
    return Object.assign(durumu(), { yeni: geldi });
  }
  const temizle = () => { if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ kalsin: Object.values(surum.d) }); };
  const paket = {}; const adres = {};
  const SITE = {
    veri: async () => { if (!veri) { veri = await jsonOku('veri'); veriNo = surum.d.veri; } return veri; },
    foto: async (k, p) => {
      if (adres[k]) return adres[k];
      if (!p) throw new Error('foto yok');
      if (!paket[p]) paket[p] = coz(p).then((d) => { const n = new DataView(d.buffer, d.byteOffset).getUint32(0, true); const h = JSON.parse(yazi.decode(d.subarray(4, 4 + n))); Object.entries(h).forEach(([a, [b, u]]) => { adres[a] = URL.createObjectURL(new Blob([d.subarray(4 + n + b, 4 + n + b + u)], { type: 'image/jpeg' })); }); }).catch((h) => { delete paket[p]; throw h; });
      await paket[p]; if (!adres[k]) throw new Error('foto yok'); return adres[k];
    },
  };
  window.dukkan = {
    olay: (f) => dinleyen.push(f), durum: async () => durumu(), yenile: bak, hazir: () => {},
    sifirla: async () => { if (window.caches) for (const a of await caches.keys()) if (a.startsWith('dukkan-')) await caches.delete(a); location.reload(); },
    cikisYap: async () => { await sil(); if (window.caches) for (const a of await caches.keys()) if (a.startsWith('dukkan-')) await caches.delete(a); location.reload(); },
    girisYap: async () => durumu(),
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && veri && Date.now() - sonBakis > 45000) bak(); });
  setInterval(() => { if (document.visibilityState === 'visible' && veri) bak(); }, 300000);

  async function uygulamaAc() {
    const u = await jsonOku('uyg');
    window.SITE = SITE;
    const st = document.createElement('style'); st.textContent = u.css; document.head.append(st);
    const eski = $('#kapi-stil');
    const g = document.createElement('template'); g.innerHTML = u.govde;
    document.body.replaceChildren(g.content); if (eski) eski.remove();
    for (const j of u.js) { const s = document.createElement('script'); s.textContent = j; document.body.append(s); }
    window.DH.baslat();
    setTimeout(temizle, 4000);
  }
  function formu(hata) {
    $('#bekle-g').hidden = true; $('#giris-f').hidden = false; $('#not-g').hidden = true;
    const h = $('#hata-g'); h.hidden = !hata; h.textContent = hata || '';
    $('#gir').disabled = false; $('#gir').textContent = 'Giriş';
  }
  $('#goster').addEventListener('click', () => { const i = $('#sifre'); const a = i.type === 'password'; i.type = a ? 'text' : 'password'; $('#goster').textContent = a ? 'Gizle' : 'Göster'; });
  $('#giris-f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = $('#gir'); d.disabled = true; d.textContent = 'Açılıyor…'; $('#hata-g').hidden = true;
    try {
      if (!surum) surum = await surumAl();
      kadiSon = $('#kadi').value.trim();
      await kilidiAc(kadiSon, $('#sifre').value);
      await uygulamaAc();
    } catch (h) { formu(h.message === 'YANLIS' ? 'Kullanıcı adı ya da şifre yanlış.' : 'Açılamadı. İnternet bağlantını kontrol edip yeniden dene.'); }
  });
  (async () => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (!window.crypto || !crypto.subtle) { formu('Bu tarayıcı desteklenmiyor. Telefonun yazılımını güncelle.'); return; }
    try { surum = await surumAl(); } catch (e) { formu('İnternete bağlanılamadı.'); return; }
    const k = await oku('anahtar');
    if (!k || k.no !== surum.kilit) { formu(); return; }
    anahtar = k.a; kadiSon = k.kadi || '';
    try { await uygulamaAc(); } catch (e) { formu(e.name === 'OperationError' ? '' : 'Bilgiler indirilemedi. İnternet bağlantını kontrol edip yeniden dene.'); }
  })();
})();
