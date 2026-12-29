// Meydan: taşıma. Ağ katmanının gerisi yalnız şu üç şeyi bilir (gerçek WebRTC / WebSocket sarmalayıcısı da bunu sağlamalı):
//   uc.gonder(tampon)      ArrayBuffer yollar (kaybolabilir, sırası değişebilir)
//   uc.mesaj = f(tampon)   gelen paket
//   uc.kapat(); uc.kapandi = f()
//
//   benzet({ tohum, ab, ba })  → { a, b, ilerle(ms), saat(), sayac }: iki uç arasında benzetilmiş ağ. Kendi saati vardır, gerçek zamanlayıcı kullanmaz.
//        ab, ba (yön başına): { gecikme, titreme (±, ms), kayip, kopya, karisik (0..1 olasılık), sirali (true = WebSocket gibi sıra bozulmaz) }
//   gecikmeli(tikAl)           → { a, b, islet(), gecikme: [ab, ba] }: kayıpsız, sıralı, tik sayısıyla gecikmeli hat (odanın kendi sayfasındaki oyuncu için)
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur();
  else kok.TASIMA = kur();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function rasgele(tohum) {   // mulberry32
    let s = tohum >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const HAT = { gecikme: 0, titreme: 0, kayip: 0, kopya: 0, karisik: 0, sirali: false };

  function uclar(yolla) {
    const uc = [0, 1].map(i => ({ acik: true, mesaj: null, kapandi: null, gonder(t) { if (uc[0].acik && uc[1].acik) yolla(i, t); }, kapat() { for (const u of uc) if (u.acik) { u.acik = false; if (u.kapandi) u.kapandi(); } } }));
    return uc;
  }

  function benzet(sec) {
    sec = sec || {};
    const r = rasgele(sec.tohum === undefined ? 1 : sec.tohum), hat = [Object.assign({}, HAT, sec.ab), Object.assign({}, HAT, sec.ba)], kuyruk = [], enSon = [0, 0];
    const sayac = { giden: [0, 0], kaybolan: [0, 0], bayt: [0, 0] };
    let simdi = 0, no = 0;
    function koy(yon, t, z) {   // varış zamanına göre sıralı; eşitlikte gönderim sırası
      let i = kuyruk.length; const q = { z, no: no++, yon, t };
      while (i > 0 && kuyruk[i - 1].z > z) i--;
      kuyruk.splice(i, 0, q);
    }
    const [a, b] = uclar((yon, t) => {
      const h = hat[yon], x = r(), g = r(), y = r(), k = r();   // her pakette aynı sayıda çekiliş: bir ayar değişince ötekiler kaymasın
      sayac.giden[yon]++; sayac.bayt[yon] += t.byteLength;
      if (x < h.kayip) { sayac.kaybolan[yon]++; return; }
      let z = simdi + Math.max(0, h.gecikme + h.titreme * (2 * g - 1) + (k < h.karisik ? 10 + h.titreme : 0));
      if (h.sirali) { z = Math.max(z, enSon[yon]); enSon[yon] = z; }
      koy(yon, t.slice(0), z);
      if (y < h.kopya) koy(yon, t.slice(0), z + 3 + 10 * k);
    });
    return {
      a, b, hat, sayac, saat: () => simdi,
      ilerle(ms) {
        const bitis = simdi + ms;
        while (kuyruk.length && kuyruk[0].z <= bitis) { const q = kuyruk.shift(), u = q.yon === 0 ? b : a; simdi = Math.max(simdi, q.z); if (u.acik && u.mesaj) u.mesaj(q.t); }
        simdi = bitis;
      }
    };
  }

  function gecikmeli(tikAl) {
    const kuyruk = [[], []], gecikme = [0, 0];
    const [a, b] = uclar((yon, t) => { kuyruk[yon].push({ z: tikAl(), t }); });
    return {
      a, b, gecikme,
      islet(yon) {
        const K = kuyruk[yon], u = yon === 0 ? b : a, simdi = tikAl();
        while (K.length && K[0].z + gecikme[yon] <= simdi) { const q = K.shift(); if (u.acik && u.mesaj) u.mesaj(q.t); }
      }
    };
  }

  return { benzet, gecikmeli, rasgele };
});
