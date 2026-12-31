// Meydan: buluşma. İki sayfanın birbirini bulması için herkese açık MQTT aracıları (WebSocket üstünden) uçtan uca şifreli, kayıplı bir ortak hat gibi kullanılır.
//   kodUret() → 8 karakter     kodDuzelt(metin) → düzgün kod ya da null
//   hat(kod, { adresler, WS, hazir(adres), koptu(adres) }) → Promise<{ yolla(nesne), mesaj = f(nesne), hazirlar(), gorulen, sayac, kimlik, kapat() }>
// Aracı yalnız rastgele görünen bir konu adı ve şifreli bayt görür: konu ve anahtar oda kodundan yavaş bir kökle türetilir (PBKDF2-SHA-256, 600.000 tur; sonra HKDF ile ikiye ayrılır), yük = 12 bayt IV + AES-GCM.
// Aynı ileti bağlı bütün aracılara gider; alan taraf ileti numarasıyla kopyaları atar. Teslim güvencesi yoktur, üst katman yineler.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur();
  else kok.BULUS = kur();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 2026-12-24 ölçümü kaynakca/ag-baglanti.md içinde. Liste değişecekse yalnız burası değişir (iki tarafta en az bir ortak aracı kalmalı).
  // wss://test.mosquitto.org:8081/mqtt çıkarıldı: bağlantının hazır olması 9-18 sn sürdü ya da hiç olmadı.
  const ADRESLER = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const HARF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 32 işaret: I, O, 0, 1 yok
  const CANLI_SN = 120, YOKLA_MS = 30000, EN_BUYUK = 262144;
  const yazi = new TextEncoder(), oku = new TextDecoder();

  // ---- MQTT 3.1.1 çerçeveleri ----
  function uzunluk(n) { const c = []; do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; c.push(b); } while (n > 0); return c; }
  function paket(ilk, ...parcalar) {
    let n = 0; for (const p of parcalar) n += p.length;
    const u = uzunluk(n), c = new Uint8Array(1 + u.length + n); c[0] = ilk; c.set(u, 1);
    let i = 1 + u.length; for (const p of parcalar) { c.set(p, i); i += p.length; }
    return c;
  }
  function metin(s) { const b = yazi.encode(s), c = new Uint8Array(2 + b.length); c[0] = b.length >> 8; c[1] = b.length & 255; c.set(b, 2); return c; }
  const MQTT = {
    uzunluk,
    baglan: (kimlik, canli) => paket(0x10, metin('MQTT'), [4, 2, canli >> 8, canli & 255], metin(kimlik)),   // 2 = temiz oturum
    abone: (no, konu) => paket(0x82, [no >> 8, no & 255], metin(konu), [0]),
    yayin: (konu, yuk) => paket(0x30, metin(konu), yuk),
    yokla: () => paket(0xC0),
    ayril: () => paket(0xE0),
    // Bölünmüş ya da birleşmiş WebSocket çerçevelerinden tam paket çıkarır: ver(bayt) → f({ tur, bayrak, govde })
    cozucu(f) {
      let kalan = new Uint8Array(0);
      return function ver(b) {
        if (kalan.length) { const c = new Uint8Array(kalan.length + b.length); c.set(kalan); c.set(b, kalan.length); kalan = c; } else kalan = b;
        for (;;) {
          let n = 0, carpan = 1, i = 1, bitti = false;
          while (i < kalan.length && i <= 4) { const x = kalan[i++]; n += (x & 127) * carpan; carpan *= 128; if (!(x & 128)) { bitti = true; break; } }
          if (!bitti) { if (i > 4) throw new Error('MQTT: bozuk uzunluk'); return; }
          if (n > EN_BUYUK) throw new Error('MQTT: paket çok büyük');
          if (kalan.length < i + n) return;
          const p = { tur: kalan[0] >> 4, bayrak: kalan[0] & 15, govde: kalan.slice(i, i + n) };
          kalan = kalan.slice(i + n); f(p);
        }
      };
    },
    yayinCoz(p) {
      const g = p.govde; if (g.length < 2) return null;
      const n = g[0] << 8 | g[1], bas = 2 + n + ((p.bayrak >> 1 & 3) ? 2 : 0);
      return g.length < bas ? null : { konu: oku.decode(g.subarray(2, 2 + n)), yuk: g.slice(bas) };
    }
  };

  // ---- Oda kodu ve şifreleme ----
  const rasgeleBayt = n => crypto.getRandomValues(new Uint8Array(n));
  const onalti = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  const kodUret = () => Array.from(rasgeleBayt(8), x => HARF[x & 31]).join('');
  function kodDuzelt(s) { s = String(s === undefined || s === null ? '' : s).replace(/[\s-]/g, '').replace(/[ıi]/g, 'I').toUpperCase(); return s.length === 8 && [...s].every(h => HARF.includes(h)) ? s : null; }
  // Konu adı ve anahtar koddan doğrudan değil, yavaş bir türetmeden (PBKDF2, 600 bin tur) çıkar: aracıdaki konu adını gören biri
  // 40 bitlik kodu deneme yanılmayla bulamaz (tek hızlı özetle dakikalar sürerdi; böyle yıllar sürer). İkisi de aynı kökten türer.
  const TUR = 600000, turetilen = new Map();
  function turet(kod) {
    let p = turetilen.get(kod);
    if (!p) {
      p = (async () => {
        const ham = await crypto.subtle.importKey('raw', yazi.encode(kod), 'PBKDF2', false, ['deriveBits']);
        const kok = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: yazi.encode('meydan-kok-2'), iterations: TUR }, ham, 256);
        const hk = await crypto.subtle.importKey('raw', kok, 'HKDF', false, ['deriveKey', 'deriveBits']);
        const konu = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: yazi.encode('meydan-konu-2'), info: new Uint8Array(0) }, hk, 128));
        const a = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: yazi.encode('meydan-bulus-2'), info: new Uint8Array(0) }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        const b = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: yazi.encode('meydan-aktarma-1'), info: new Uint8Array(0) }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        return { konu: 'm/' + onalti(konu), anahtar: a, aktarma: b };
      })();
      turetilen.set(kod, p); if (turetilen.size > 8) turetilen.delete(turetilen.keys().next().value);
      p.catch(() => turetilen.delete(kod));
    }
    return p;
  }
  const konuAdi = async kod => (await turet(kod)).konu, anahtar = async kod => (await turet(kod)).anahtar;
  const aktarmaAnahtari = async kod => { const t = await turet(kod); return { konu: t.konu, anahtar: t.aktarma }; };   // oyun verisi ayrı anahtarla gider (aktarma.js)
  async function sifrele(a, nesne) {
    const iv = rasgeleBayt(12), s = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, a, yazi.encode(JSON.stringify(nesne)))), c = new Uint8Array(12 + s.length);
    c.set(iv); c.set(s, 12); return c;
  }
  async function coz(a, yuk) {   // çözülemeyen her şey için null
    if (yuk.length < 29) return null;
    try { const n = JSON.parse(oku.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: yuk.subarray(0, 12) }, a, yuk.subarray(12)))); return n && typeof n === 'object' ? n : null; } catch (e) { return null; }
  }

  // ---- Tek aracı: bağlanır, abone olur, koparsa artan aralıkla yeniden dener ----
  function araci(adres, konu, WS, olay) {
    let ws = null, hazir = false, kapali = false, deneme = 0, tekrar = 0, yokla = 0, sinir = 0, cevapsiz = 0;
    const temizle = () => { clearInterval(yokla); clearTimeout(sinir); };
    function dus(s) {
      if (s !== ws) return;
      temizle(); ws = null; const vardi = hazir; hazir = false;
      try { s.close(); } catch (e) { /* zaten kapalı */ }
      if (vardi) olay.koptu(adres);
      if (!kapali) { clearTimeout(tekrar); tekrar = setTimeout(ac, Math.min(30000, 1000 * Math.pow(2, deneme++))); }
    }
    function ac() {
      let s; try { s = new WS(adres, 'mqtt'); } catch (e) { return; }
      ws = s; s.binaryType = 'arraybuffer'; cevapsiz = 0;
      sinir = setTimeout(() => dus(s), 7000);   // takılan bağlanmayı bekleme, yenisini dene
      const ver = MQTT.cozucu(p => {
        if (s !== ws) return;
        if (p.tur === 2) { if (p.govde[1] !== 0) dus(s); else s.send(MQTT.abone(1, konu)); }
        else if (p.tur === 9) {
          if (p.govde[2] === 128) return dus(s);
          clearTimeout(sinir); hazir = true; deneme = 0;
          yokla = setInterval(() => { if (cevapsiz++ > 1) dus(s); else s.send(MQTT.yokla()); }, YOKLA_MS);
          olay.hazir(adres);
        } else if (p.tur === 13) cevapsiz = 0;
        else if (p.tur === 3) { const y = MQTT.yayinCoz(p); if (y && y.konu === konu) olay.yuk(y.yuk, adres); }
      });
      s.onopen = () => { if (s === ws) s.send(MQTT.baglan(onalti(rasgeleBayt(10)), CANLI_SN)); };
      s.onmessage = o => { if (typeof o.data === 'string') return; try { ver(new Uint8Array(o.data)); } catch (e) { dus(s); } };
      s.onclose = s.onerror = () => dus(s);
    }
    ac();
    return {
      adres, hazirMi: () => hazir,
      yolla(b, baskaKonu) { if (hazir && ws.readyState === 1) { ws.send(MQTT.yayin(baskaKonu || konu, b)); return true; } return false; },
      birikme: () => (hazir && ws ? ws.bufferedAmount || 0 : Infinity),   // henüz ağa verilmemiş bayt; bağlantı yoksa sonsuz
      yenile() { deneme = 0; if (ws) dus(ws); },
      kapat() { kapali = true; clearTimeout(tekrar); const s = ws; ws = null; hazir = false; temizle(); if (s) { try { if (s.readyState === 1) s.send(MQTT.ayril()); s.close(); } catch (e) { /* kapalı */ } } }
    };
  }

  async function hat(kod, sec) {
    sec = sec || {};
    const konu = await konuAdi(kod), a = await anahtar(kod), WS = sec.WS || WebSocket, kimlik = onalti(rasgeleBayt(8)), gorulenNo = new Set(), gorulen = new Set();
    let gelenSira = Promise.resolve(), gidenSira = Promise.resolve(), kapali = false;
    const h = {
      kimlik, konu, mesaj: null, gorulen, yenile() { for (const x of aracilar) x.yenile(); },   // bütün aracılara yeniden bağlan
      sayac: { giden: 0, cozulen: 0, cozulemeyen: 0, kopya: 0 },
      hazirlar: () => aracilar.filter(x => x.hazirMi()).map(x => x.adres),
      yolla(nesne) {   // sıra korunur; söz: kaç aracıya yazıldı
        return gidenSira = gidenSira.then(async () => {
          const b = await sifrele(a, Object.assign({}, nesne, { no: onalti(rasgeleBayt(8)), kim: kimlik }));
          let n = 0; for (const x of aracilar) if (x.yolla(b)) n++;
          h.sayac.giden++; return n;
        }).catch(() => 0);
      },
      kapat() { kapali = true; for (const x of aracilar) x.kapat(); }
    };
    function yuk(b, adres) {
      gelenSira = gelenSira.then(async () => {
        const n = await coz(a, b); if (kapali) return;
        if (!n || typeof n.no !== 'string' || typeof n.kim !== 'string') { h.sayac.cozulemeyen++; return; }
        if (n.kim === kimlik) return;   // kendi yankımız
        gorulen.add(adres);
        if (gorulenNo.has(n.no)) { h.sayac.kopya++; return; }
        gorulenNo.add(n.no); if (gorulenNo.size > 1000) gorulenNo.delete(gorulenNo.values().next().value);
        h.sayac.cozulen++; if (h.mesaj) h.mesaj(n);
      }).catch(e => { if (typeof console !== 'undefined') console.error('bulus', e); });
    }
    const olay = { yuk, hazir: x => { if (!kapali && sec.hazir) sec.hazir(x); }, koptu: x => { if (!kapali && sec.koptu) sec.koptu(x); } };
    const aracilar = (sec.adresler || ADRESLER).map(x => araci(x, konu, WS, olay));
    return h;
  }

  return { ADRESLER, MQTT, kodUret, kodDuzelt, konuAdi, anahtar, aktarmaAnahtari, sifrele, coz, hat, araci };
});
