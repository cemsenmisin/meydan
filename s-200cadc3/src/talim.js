// Meydan: nişan talimi. Dersler, hedeflerin davranışı, ölçüler, puan, seviye, öğüt ve kayıt. Saf mantıktır: tarayıcıya dokunmaz, Node'da da çalışır.
//   t = TALIM.yeni(kod, seviye, { tufek, tabanca }, A, rnd)      kod: DERS anahtarı; A: hareket ayarları; rnd: 0..1 rastgele
//   TALIM.adim(t, o, k, dt, E, kutular)   her tikte SIM.adim'dan SONRA; E: o tikin olayları.   t.evre: 'say' → 'kos' → 'bitti'
//   t.h: hedefler (SIM'in hedef listesidir; gizli olan ne çizilir ne vurulur)    TALIM.sonuc(t) → kart    TALIM.kayitEkle(kayit, sonuc, gun)
// Dersler Poligon'da, oyunun gerçek silahı, sapması, sekmesi ve hareketiyle yapılır; böylece öğrenilen maça geçer.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('./sim.js'));
  else kok.TALIM = kur(kok.SIM);
})(typeof self !== 'undefined' ? self : this, function (SIM) {
  'use strict';

  const DER = Math.PI / 180, SURE = 45, SAY = 2.6, KAFA = 66, ILK_SEVIYE = 3, EN_AZ = 8;   // KAFA: ayakta duran hedefin kafa ortası; EN_AZ: öğüt için gereken örnek sayısı
  const DERS = {
    ilk: { ad: 'İlk Mermi', konu: 'tepki ve ilk atış', anlat: 'Hedef kısa süre görünür. Yalnız ilk mermin sayılır; kafa iki kat değerlidir.', yer: () => [-560, -580, 0] },
    donus: { ad: 'Dönüş', konu: 'hızlı dönüp hedefte durma', anlat: 'Sıradaki hedef yanında ya da arkanda çıkar. Dön, hedefte dur, vur.', yer: () => [-940, 0, 0] },
    durvur: { ad: 'Dur-Vur', konu: 'koşarken durup ateş', anlat: 'A ve D ile yana koş; hedef sen koşunca çıkar. Ters tuşla dur, sonra ateş et.', yer: () => [-584, -580, 0], yan: true },
    puskurt: { ad: 'Püskürt', konu: 'tepmeyi toplama', anlat: 'On mermilik seri at, fareyi aşağı çekerek gövdede tut. Hedef kaybolunca tuşu bırak.', yer: () => [-560, -580, 0] },
    takip: { ad: 'Takip', konu: 'yürüyen hedefte kalma', anlat: 'Ateşi basılı tut, yön değiştiren hedefin üstünde kal.', yer: () => [-560, -580, 0], silah: 'hafif' },
    kose: { ad: 'Köşe', konu: 'nişanı doğru yerde bekletme', anlat: 'Hedef aynı kenardan birkaç kez çıkar, sonra kenar değiştirir. Nişanı o kenarın yanında, kafa hizasında beklet.', yer: s => [60 - 18 * s, 0, 0] },
    gecis: { ad: 'Geçiş', konu: 'hedeften hedefe geçme', anlat: 'İki hedef birden çıkar. Birini indir, hemen öbürüne geç.', yer: () => [-560, -580, 0] }
  };
  const SIRA = Object.keys(DERS), ANA = SIRA.slice(0, 6);
  const sinifNo = ad => SIM.SILAHLAR.findIndex(s => s.sinif === ad);
  const fark = a => { a %= 360; return a > 180 ? a - 360 : a < -180 ? a + 360 : a; };
  const kis = (x, a, b) => (x < a ? a : x > b ? b : x);
  const orta = L => { if (!L.length) return NaN; const s = L.slice().sort((a, b) => a - b), n = s.length >> 1; return s.length & 1 ? s[n] : (s[n - 1] + s[n]) / 2; };
  const pay = (L, f) => (L.length ? L.filter(f).length / L.length : 0);
  const hedefYeni = () => ({ p: [0, 0, 0], v: [0, 0, 0], yaw: 180, pitch: 0, comelik: false, comelT: 0, kor: 0, can: 1, zirh: 0, kask: true, canli: false, gizli: true, sonra: 0, vurus: -9, olum: -9, once: [0, 0] });

  function yeni(kod, sv, silah, A, rnd) {
    const d = DERS[kod], S = kis(sv, 1, 10), tufek = silah && silah.tufek >= 0 ? silah.tufek : sinifNo('tufek'), tabanca = silah && silah.tabanca >= 0 ? silah.tabanca : sinifNo('tabanca');
    return {
      kod, S, A, rnd, yer: d.yer(S), yanSerbest: !!d.yan, silah: d.silah ? sinifNo(d.silah) : kod === 'ilk' && S < 4 ? tabanca : tufek,
      evre: 'say', kalan: SAY, z: 0, h: [hedefYeni(), hedefYeni(), hedefYeni(), hedefYeni()], sonraki: 0, ol: null, ol2: null,
      iz: new Array(8).fill(null), izN: 0, w: 0,   // bakışın son 8 tiki ve dönüş hızı (derece/sn)
      N: 0, pay: 0, atis: 0, isabet: 0, kafa: 0, kirli: 0, gec: 0,
      L: { ilk: [], tepki: [], dusey: [], hiz: [], hata: [], hataDer: [], duzelt: [], bekle: [], temiz: [], oran: [], basla: [], ileri: [], kenar: [], aralik: [], ikinci: [] },
      kosu: 0, seri: null, tik: 0, ust: 0, dTik: 0, dUst: 0, donT: -9, yon: 1, donKalan: 0, durKalan: 0, kos: null
    };
  }

  // ---------- geometri ----------
  const yon = (g, q, z) => { const x = q.p[0] - g[0], y = q.p[1] - g[1]; return [Math.atan2(y, x) / DER, Math.atan2(q.p[2] + z - g[2], Math.hypot(x, y)) / DER]; };
  // Bakışın hedefin düzleminde nereye düştüğü: [yana (birim, + sol), yükseklik (hedefin ayağından)]
  function dusen(g, yaw, pitch, q) { const x = q.p[0] - g[0], y = q.p[1] - g[1], d = Math.hypot(x, y), a = fark(yaw - Math.atan2(y, x) / DER); return Math.abs(a) > 80 ? [9999, 0] : [d * Math.tan(a * DER), g[2] + d / Math.cos(a * DER) * Math.tan(pitch * DER) - q.p[2]]; }
  const ustunde = b => (b[1] >= 61 && b[1] <= 71 ? (Math.abs(b[0]) <= 4.5 ? 2 : 0) : b[1] >= 0 && b[1] < 61 && Math.abs(b[0]) <= 8 ? 1 : 0);   // 2 kafa, 1 gövde, 0 dışarıda (SIM.BOLGE ile aynı ölçüler)
  function gorur(K, g, q, z) {   // gözden hedefin z yüksekliğindeki yerine açık görüş var mı
    const x = q.p[0] - g[0], y = q.p[1] - g[1], w = q.p[2] + z - g[2], u = Math.hypot(x, y, w);
    for (const k of K) { const t = SIM.isinKutu(g[0], g[1], g[2], x / u, y / u, w / u, k.a[0], k.a[1], k.a[2], k.b[0], k.b[1], k.b[2]); if (t >= 0 && t < u) return false; }
    return true;
  }

  // ---------- çıkan hedef: doğuşu, izlenmesi, ilk atışı ----------
  const bosHedef = t => t.h.find(q => q.gizli) || t.h.reduce((a, b) => (a.sonra < b.sonra ? a : b));
  function cikar(t, q, x, y, g, o, omur) {
    q.p[0] = x; q.p[1] = y; q.p[2] = 0; q.v[0] = q.v[1] = 0; q.can = 1; q.zirh = 0; q.canli = true; q.gizli = false; q.sonra = Infinity; q.yaw = Math.atan2(g[1] - y, g[0] - x) / DER;
    return olay(t, q, g, o, omur);
  }
  function olay(t, q, g, o, omur) {
    const a = yon(g, q, KAFA), dy = fark(a[0] - o.yaw), dp = a[1] - o.pitch;
    return { q, t0: t.z, bit: t.z + omur, dy, dp, A0: Math.max(0.01, Math.hypot(dy, dp)), sakin: t.w < 25, tepe: 0, tepki: -1, dur: NaN, durT: -1, ustT: -1, n: 0, temizT: -1 };
  }
  const ilerleme = (ol, o, g) => { const a = yon(g, ol.q, KAFA); return 1 - (fark(a[0] - o.yaw) * ol.dy + (a[1] - o.pitch) * ol.dp) / (ol.A0 * ol.A0); };   // 0 başlangıç, 1 tam hedefte, 1'den çok: geçti
  function izle(t, ol, o, g) {
    const gecen = t.z - ol.t0;
    if (ol.tepki < 0 && gecen > 0.05 && t.w > 25) ol.tepki = gecen;
    if (t.w > ol.tepe) ol.tepe = t.w;
    if (ol.durT < 0 && ol.tepe > 100 && t.w < Math.max(20, ol.tepe * 0.12)) { ol.durT = t.z; ol.dur = ilerleme(ol, o, g); }
    if (ol.ustT < 0 && ustunde(dusen(g, o.yaw, o.pitch, ol.q))) ol.ustT = t.z;
  }
  function ilkAtis(t, ol, o, g) {
    const L = t.L, b = dusen(g, o.yaw, o.pitch, ol.q);
    L.ilk.push((t.z - ol.t0) * 1000); if (Math.abs(b[0]) < 60) L.dusey.push(b[1] - KAFA);
    if (ol.sakin && ol.tepki > 0) L.tepki.push(ol.tepki * 1000);
    if (ol.A0 > 6 && ol.tepe > 100) { if (ol.durT < 0) { ol.durT = t.z; ol.dur = ilerleme(ol, o, g); } L.hata.push((ol.dur - 1) * 100); L.hataDer.push(Math.abs(ol.dur - 1) * ol.A0); L.duzelt.push((t.z - ol.durT) * 1000); }
    if (ol.ustT >= 0) L.bekle.push((t.z - ol.ustT) * 1000);
  }
  function kapat(t, ol, p) { t.N++; t.pay += p; const q = ol.q; if (q.canli) { q.canli = false; q.gizli = true; } else q.sonra = t.z + 0.45; }   // vurulan yarım saniye yere düşerken görünür, kaçan hemen kaybolur
  const atislar = E => E.filter(e => e.t === 'ates');

  // ---------- dersler: her tikte bir kez, yalnız 'kos' evresinde ----------
  const ISLE = {
    ilk(t, o, k, g, E) {
      const S = t.S, r = t.rnd;
      if (!t.ol) { if (t.z >= t.sonraki) t.ol = cikar(t, bosHedef(t), t.yer[0] + (350 + 95 * S) * (0.92 + 0.16 * r()), kis(t.yer[1] + (100 + 15 * S) * (2 * r() - 1), -850, -312), g, o, 1.6 - 0.11 * S); return; }
      const ol = t.ol, a = atislar(E)[0]; izle(t, ol, o, g);
      if (a) { ilkAtis(t, ol, o, g); kapat(t, ol, a.hedef < 0 ? 0 : a.bolge === 'kafa' ? 3 : 1.5); }
      else if (t.z > ol.bit) { t.gec++; kapat(t, ol, 0); } else return;
      t.ol = null; t.sonraki = t.z + 0.35 + 0.55 * r();
    },
    donus(t, o, k, g, E) {
      const S = t.S, r = t.rnd;
      if (!t.ol) { if (t.z >= t.sonraki) { const a = (o.yaw + (r() < 0.5 ? -1 : 1) * (20 + 14 * S * r())) * DER; t.ol = cikar(t, bosHedef(t), t.yer[0] + 300 * Math.cos(a), t.yer[1] + 300 * Math.sin(a), g, o, 2 - 0.1 * S); } return; }
      if (tekHedef(t, o, g, E, a => (a.bolge === 'kafa' ? 3 : 2))) t.sonraki = t.z + 0.2 + 0.25 * r();
    },
    durvur(t, o, k, g, E) {
      const S = t.S, r = t.rnd, s = SIM.SILAHLAR[o.silah], hiz = Math.hypot(o.v[0], o.v[1]), temiz = o.yerde && hiz <= 0.34 * t.A.kosu * s.hizPay + 2;   // bu hızın altında ilk mermi nişana gider
      t.kosu = hiz >= 150 ? t.kosu + SIM.TIK : 0;
      if (!t.ol) { if (t.z >= t.sonraki && t.kosu >= 0.25) { const u = 450 + 60 * S; t.ol = cikar(t, bosHedef(t), t.yer[0] + u, kis(o.p[1] + u * Math.tan(8 * DER) * (2 * r() - 1), -850, -312), g, o, 1.35 - 0.07 * S); } return; }
      const ol = t.ol; if (temiz && ol.temizT < 0) { ol.temizT = t.z; t.L.temiz.push((t.z - ol.t0) * 1000); }
      for (const a of atislar(E)) { t.L.hiz.push(hiz); if (!temiz) t.kirli++; }
      if (tekHedef(t, o, g, E, a => (!temiz ? 0.5 : a.bolge === 'kafa' ? 3 : 2))) t.sonraki = t.z + 0.15;
    },
    puskurt(t, o, k, g, E) {
      const S = t.S, s = SIM.SILAHLAR[o.silah], q = t.h[0], A = t.A;
      if (q.gizli) {   // iki seri arası: sekme ve ceza sıfırlanır, hedef tuş bırakılınca çıkar
        o.sekme = 0; o.ceza = 0;
        if (t.z >= t.sonraki && !k.ates) { q.p[0] = t.yer[0] + 300 + 70 * S; q.p[1] = kis(t.yer[1] + 120 * (2 * t.rnd() - 1), -850, -312); q.p[2] = 0; q.gizli = false; q.canli = true; q.yaw = 180; t.yon = t.rnd() < 0.5 ? -1 : 1; t.seri = null; }
        return;
      }
      q.can = 1e6; q.v[1] = S >= 6 ? t.yon * (60 + 15 * (S - 6)) : 0; q.p[1] += q.v[1] * SIM.TIK; if (q.p[1] < -840 || q.p[1] > -320) t.yon = -t.yon;
      for (const a of atislar(E)) {
        const r = t.seri = t.seri || { n: 0, pay: 0, p0: o.pitch, cek: [], son: 0 }; if (r.n >= 10) continue;
        r.cek.push(r.p0 - o.pitch); r.n++; r.son = t.z; if (a.hedef >= 0) r.pay += a.bolge === 'kafa' ? 1.5 : 1;
      }
      const r = t.seri; if (!r || (r.n < 10 && t.z - r.son < 0.5)) return;
      t.N++; t.pay += Math.min(10, r.pay);
      if (r.n >= 6) { const son = r.n - 1, ger = SIM.desen(s, son)[1] * A.sekmeOlcek, ilk = r.cek.findIndex(c => c >= 0.2 * ger); let ideal = 0; while (ideal < son && SIM.desen(s, ideal)[1] * A.sekmeOlcek < 0.2 * ger) ideal++; if (ger > 0.5) { t.L.oran.push(r.cek[son] / ger); t.L.basla.push((ilk < 0 ? r.n : ilk) - ideal); } }   // başlama: tepmenin beşte biri toplanana dek geçen mermi, desenin kendisine göre gecikme
      q.gizli = true; q.canli = false; t.seri = null; t.sonraki = t.z + 0.9;
    },
    takip(t, o, k, g, E) {
      const S = t.S, s = SIM.SILAHLAR[o.silah], q = t.h[0], r = t.rnd, dt = SIM.TIK;
      if (q.gizli) { q.p[0] = t.yer[0] + 450; q.p[1] = t.yer[1]; q.gizli = false; q.canli = true; q.yaw = 180; t.donKalan = 0.8; }
      q.can = 1e6;
      if (t.durKalan > 0) { t.durKalan -= dt; q.v[1] = 0; if (t.durKalan <= 0) t.donT = t.z; }
      else {
        q.v[1] = t.yon * (90 + 16 * S); q.p[1] += q.v[1] * dt; t.donKalan -= dt;
        if (t.donKalan <= 0 || (q.p[1] < -850 && t.yon < 0) || (q.p[1] > -312 && t.yon > 0)) { t.yon = -t.yon; t.donKalan = (1.3 - 0.08 * S) * (0.6 + 0.8 * r()); if (r() < 0.3) t.durKalan = 0.15 + 0.2 * r(); t.donT = t.z; }
      }
      const ds = SIM.desen(s, o.sekme), b = dusen(g, o.yaw - ds[0] * t.A.sekmeOlcek, o.pitch + ds[1] * t.A.sekmeOlcek, q), u = ustunde(b);   // mermilerin gittiği yer (sekmeyle birlikte)
      t.tik++; if (u) t.ust++; if (t.z - t.donT < 0.3) { t.dTik++; if (u) t.dUst++; } else if (q.v[1] && Math.abs(b[0]) < 120) t.L.ileri.push(b[0] * Math.sign(q.v[1]) / 16);   // sapma açısı +y'ye doğru artar: + hedefin önünde, - arkasında (gövde eni)
    },
    kose(t, o, k, g, E, K) {
      const S = t.S, r = t.rnd, dt = SIM.TIK, c = t.kos = t.kos || { ev: 0, q: null, taraf: r() < 0.5 ? -1 : 1, kez: 3 };
      if (c.ev === 0) { if (t.z < t.sonraki) return; c.q = bosHedef(t); if (c.kez-- <= 0) { c.taraf = -c.taraf; c.kez = 1 + ((3 * r()) | 0); } const q = c.q; q.p[0] = 470; q.p[1] = 0; q.p[2] = 0; q.can = 1; q.zirh = 0; q.canli = true; q.gizli = false; q.sonra = Infinity; q.yaw = 180; c.ev = 1; }
      const q = c.q; if (q.canli) { q.v[1] = Math.abs(q.p[1]) < 170 ? c.taraf * 250 : 0; q.p[1] += q.v[1] * dt; }
      if (c.ev === 1) {
        if (!gorur(K, g, q, KAFA)) return;
        t.ol = olay(t, q, g, o, 1.1 - 0.07 * S); c.ev = 2; const b = dusen(g, o.yaw, o.pitch, q); t.L.kenar.push(Math.abs(fark(yon(g, q, KAFA)[0] - o.yaw))); t.L.yuk = (t.L.yuk || []); t.L.yuk.push(kis(b[1] - KAFA, -80, 80));
        return;
      }
      if (tekHedef(t, o, g, E, a => (a.bolge === 'kafa' ? 3 : 2))) { c.ev = 0; t.sonraki = t.z + 0.6 + 1.1 * r(); }
    },
    gecis(t, o, k, g, E) {
      const S = t.S, r = t.rnd;
      if (!t.ol) {
        if (t.z < t.sonraki) return;
        const ara = 12 + 4 * S, d1 = 400 + 180 * r(), d2 = 400 + 180 * r(), sin = Math.min(Math.asin(262 / d1), Math.asin(262 / d2)) / DER, bos = Math.max(0, sin - ara / 2), m = bos * (2 * r() - 1), omur = 2.5 - 0.1 * S, yer = (u, a) => [t.yer[0] + u * Math.cos(a * DER), t.yer[1] + u * Math.sin(a * DER)];
        const p = yer(d1, m - ara / 2), q = yer(d2, m + ara / 2); t.ol = cikar(t, bosHedef(t), p[0], p[1], g, o, omur); t.ol2 = cikar(t, bosHedef(t), q[0], q[1], g, o, omur); t.vur = []; t.bakIlk = false; return;
      }
      const A2 = atislar(E); if (!t.bakIlk) { const y = Math.abs(fark(yon(g, t.ol.q, KAFA)[0] - o.yaw)) < Math.abs(fark(yon(g, t.ol2.q, KAFA)[0] - o.yaw)) ? t.ol : t.ol2; izle(t, t.ol, o, g); izle(t, t.ol2, o, g); if (A2.length) { t.bakIlk = true; ilkAtis(t, y, o, g); } }
      for (const a of A2) { if (t.vur.length === 1 && !t.ikinciVar) { t.L.ikinci.push(a.hedef >= 0 ? 1 : 0); t.ikinciVar = true; } if (a.hedef >= 0) { t.vur.push({ z: t.z, kafa: a.bolge === 'kafa' }); t.h[a.hedef].sonra = t.z + 0.45; } }
      if (t.vur.length < 2 && t.z <= t.ol.bit) return;
      if (t.vur.length >= 2) t.L.aralik.push((t.vur[1].z - t.vur[0].z) * 1000); else t.gec++;
      t.N++; t.pay += t.vur.length >= 2 ? (t.vur[0].kafa && t.vur[1].kafa ? 3 : 2.5) : t.vur.length ? 1 : 0;
      for (const x of [t.ol, t.ol2]) if (x.q.canli) { x.q.canli = false; x.q.gizli = true; }
      t.ol = t.ol2 = null; t.ikinciVar = false; t.sonraki = t.z + 0.35 + 0.4 * r();
    }
  };
  function tekHedef(t, o, g, E, deger) {   // tek hedefli derslerin ortak akışı: ilk mermi tam, sonrakiler bir puan; süre dolunca kaçar. Hedef bittiyse true.
    const ol = t.ol; izle(t, ol, o, g);
    for (const a of atislar(E)) {
      if (!ol.n++) ilkAtis(t, ol, o, g);
      if (a.hedef < 0) continue;
      const p = deger(a); kapat(t, ol, ol.n === 1 ? p : Math.min(1, p)); t.ol = null; return true;
    }
    if (t.z <= ol.bit) return false;
    t.gec++; kapat(t, ol, 0); t.ol = null; return true;
  }

  function adim(t, o, k, dt, E, K) {
    if (t.evre === 'bitti') return;
    const s = SIM.SILAHLAR[o.silah], g = SIM.goz(o, t.A, false), h = t.iz[(t.izN - 5) & 7];
    t.z += dt; t.kalan -= dt; o.cephane[o.silah].sarjor = s.sarjor;   // derste mermi bitmez
    t.w = h ? Math.hypot(fark(o.yaw - h[0]), o.pitch - h[1]) / (5 * dt) : 0; t.iz[t.izN++ & 7] = [o.yaw, o.pitch];
    for (const q of t.h) { if (!q.canli && !q.gizli && t.z > q.sonra) q.gizli = true; q.once[0] = q.p[0]; q.once[1] = q.p[1]; }
    if (t.evre === 'say') { if (t.kalan <= 0) { t.evre = 'kos'; t.kalan = SURE; t.sonraki = t.z; } return; }
    for (const e of E) if (e.t === 'ates') { t.atis++; if (e.hedef >= 0) { t.isabet++; if (e.bolge === 'kafa') t.kafa++; } }
    ISLE[t.kod](t, o, k, g, E, K);
    if (t.kalan <= 0) { t.evre = 'bitti'; t.kalan = 0; for (const q of t.h) { q.canli = false; q.gizli = true; } }
  }

  // ---------- puan, seviye, öğüt ----------
  function puan(t) {   // 0..100
    if (t.kod === 'takip') return t.tik ? Math.round(60 * Math.min(1, t.ust / t.tik / 0.75) + (t.atis >= 20 ? 40 * Math.min(1, t.isabet / t.atis / 0.6) : 0)) : 0;
    return t.N ? Math.round(Math.min(100, 100 * t.pay / (t.N * (t.kod === 'puskurt' ? 10 : 3)))) : 0;
  }
  const sonraSeviye = (S, p) => kis(S + (p >= 85 ? 1 : p >= 70 ? 0.5 : p <= 40 ? -0.5 : 0), 1, 10);
  const beceri = (p, S) => p * (0.5 + 0.1 * S);   // dersin becerisi: aynı puan üst seviyede daha değerlidir (0..150)
  const yz = x => Math.round(100 * x), ms = x => Math.round(x) + ' ms';

  // İlk tutan kural söylenir; her kural en az sekiz örnek ister, yoksa susar.
  function ogut(t, p) {
    const L = t.L, yet = X => X.length >= EN_AZ, kafaPay = t.isabet ? t.kafa / t.isabet : 0;
    if (t.kod === 'durvur' && t.atis >= EN_AZ && t.kirli / t.atis >= 0.25) return 'Atışlarının %' + yz(t.kirli / t.atis) + '’i hareket halinde: önce ters tuşla dur, sonra bas.';
    if (t.kod === 'puskurt' && yet(L.oran)) {
      const o = orta(L.oran), b = orta(L.basla);
      if (b >= 1.5) return 'Tepmeyi ' + Math.round(b) + ' mermi geç toplamaya başlıyorsun: ikinci mermide çekmeye başla.';
      if (o < 0.7) return 'Az çekiyorsun: tepmenin %' + yz(o) + '’ini topluyorsun. Son mermilerde daha aşağı in.';
      if (o > 1.25) return 'Fazla çekiyorsun (%' + yz(o) + '): mermiler hedefin altına iniyor.';
    }
    if (t.kod === 'takip') {
      const i = orta(L.ileri), d = t.dTik ? t.dUst / t.dTik : 1;
      if (yet(L.ileri) && i < -0.4) return 'Hedefin arkasında kalıyorsun: gövdenin önünü hedefle.';
      if (yet(L.ileri) && i > 0.4) return 'Hedefin önüne geçiyorsun: biraz yavaşla.';
      if (t.dTik > 128 && d < 0.4) return 'Yön değiştirince geç kalıyorsun: dönüşten sonraki anda hedeftekilerin oranı %' + yz(d) + '. Göğsüne bak, silaha değil.';
    }
    if (t.kod === 'kose' && yet(L.kenar)) {
      const y = orta(L.yuk), a = orta(L.kenar);
      if (Math.abs(y) > 9) return 'Beklerken nişanın kafadan ' + Math.round(Math.abs(y)) + ' birim ' + (y < 0 ? 'alçakta' : 'yüksekte') + ': kafa hizasında tut.';
      if (a > 9) return 'Nişanın çıkış yerinden ' + a.toFixed(0) + '° uzakta: hedefin son çıktığı kenarın yanında beklet.';
    }
    if (yet(L.hata) && orta(L.hataDer) >= 0.6) {
      if (pay(L.hata, x => x > 5) >= 0.6) return 'Hedefi ' + orta(L.hataDer).toFixed(1).replace('.', ',') + '° geçiyorsun: dönüşü biraz erken kes. Hep böyleyse hassasiyeti az düşür.';
      if (pay(L.hata, x => x < -5) >= 0.6) return 'Hedefe varmadan duruyorsun, düzeltme ' + ms(orta(L.duzelt)) + ' yiyor: tek harekette var. Hep böyleyse hassasiyeti az artır.';
    }
    if (yet(L.dusey) && kafaPay < 0.25 && Math.abs(orta(L.dusey)) > 8) { const y = orta(L.dusey); return 'Atarken nişanın kafadan ' + Math.round(Math.abs(y)) + ' birim ' + (y < 0 ? 'alçakta' : 'yüksekte') + ': kafa hizasında gez.'; }
    if (yet(L.dusey) && t.isabet >= EN_AZ && t.isabet / t.atis > 0.6 && kafaPay < 0.15) return 'İsabetin iyi ama hep gövdeye: nişanı biraz yukarıda, kafa hizasında gezdir.';
    if (yet(L.bekle) && orta(L.bekle) > 180) return 'Nişan hedefe geldikten sonra ' + ms(orta(L.bekle)) + ' bekliyorsun: gelir gelmez bas.';
    if (yet(L.tepki) && orta(L.tepki) > 290) return 'Tepkin ' + ms(orta(L.tepki)) + ': gözün ekranın ortasında olsun, elin gevşek dursun.';
    if (t.kod === 'gecis' && yet(L.aralik) && orta(L.aralik) > 700) return 'İki hedef arası ' + ms(orta(L.aralik)) + ': ilkini vururken ikincisinin yerini aklında tut.';
    if (t.N >= EN_AZ && t.gec / t.N > 0.35) return 'Hedeflerin %' + yz(t.gec / t.N) + '’ini kaçırdın: önce doğru, sonra hızlı.';
    return p >= 85 ? 'Tertemiz. Sıradaki seviye daha zor.' : p >= 70 ? 'İyi gidiyor: belirgin bir kusur yok.' : 'Belirgin tek bir kusur yok: aynı dersi birkaç kez üst üste çalış.';
  }
  function sonuc(t) {
    const L = t.L, p = puan(t), yeter = X => (X.length >= 5 ? orta(X) : NaN), m = [], ekle = (ad, v, b) => { if (Number.isFinite(v)) m.push([ad, b === ' ms' || b === ' birim/sn' ? Math.round(v) + b : b === '%' ? '%' + Math.round(v) : v.toFixed(1).replace('.', ',') + b]); };
    if (t.kod === 'takip') { ekle('hedefin üstünde', t.tik ? 100 * t.ust / t.tik : NaN, '%'); ekle('dönüşten sonra', t.dTik ? 100 * t.dUst / t.dTik : NaN, '%'); }
    else if (t.kod === 'puskurt') { ekle('toplanan tepme', 100 * yeter(L.oran), '%'); ekle('çekme gecikmesi', Math.max(0, yeter(L.basla)), ' mermi'); }
    else {
      ekle('ilk atış', yeter(L.ilk), ' ms');
      if (t.kod === 'ilk') ekle('tepki', yeter(L.tepki), ' ms'); else if (t.kod === 'durvur') ekle('atış anında hız', yeter(L.hiz), ' birim/sn'); else if (t.kod === 'gecis') ekle('iki hedef arası', yeter(L.aralik), ' ms'); else if (t.kod === 'kose') ekle('beklerken uzaklık', yeter(L.kenar), '°'); else ekle('dönüş hatası', yeter(L.hataDer), '°');
    }
    const y = sonraSeviye(t.S, p);
    return { kod: t.kod, ad: DERS[t.kod].ad, S: t.S, yeniS: y, puan: p, beceri: Math.round(beceri(p, t.S)), isabet: t.atis ? yz(t.isabet / t.atis) : 0, kafa: t.isabet ? yz(t.kafa / t.isabet) : 0, atis: t.atis, hedef: t.N, m, ogut: ogut(t, p) };
  }

  // ---------- kayıt: { v, sv: { ders: seviye }, kos: { ders: [[gün, seviye, puan], ...] }, gun: [[gün, nişan puanı], ...] } ----------
  const sayi = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b;
  function kayitDuzelt(h) {   // saklanandan yalnız anlamlı değerler alınır
    const r = { v: 1, sv: {}, kos: {}, gun: [] }; if (!h || typeof h !== 'object') return r;
    for (const k of SIRA) {
      if (h.sv && sayi(h.sv[k], 1, 10)) r.sv[k] = Math.round(h.sv[k] * 2) / 2;
      if (h.kos && Array.isArray(h.kos[k])) r.kos[k] = h.kos[k].filter(x => Array.isArray(x) && sayi(x[0], 0, 1e6) && sayi(x[1], 1, 10) && sayi(x[2], 0, 100)).map(x => [x[0], x[1], x[2]]).slice(-60);
    }
    if (Array.isArray(h.gun)) r.gun = h.gun.filter(x => Array.isArray(x) && sayi(x[0], 0, 1e6) && sayi(x[1], 0, 900)).map(x => [x[0], x[1]]).slice(-180);
    return r;
  }
  const sonBeceri = (kayit, k) => { const L = kayit.kos[k]; return L && L.length ? beceri(L[L.length - 1][2], L[L.length - 1][1]) : 0; };
  const nisanPuani = kayit => Math.round(ANA.reduce((a, k) => a + sonBeceri(kayit, k), 0));   // altı ana dersin son becerileri toplamı (0..900)
  function kayitEkle(kayit, r, gun) {
    const L = kayit.kos[r.kod] = kayit.kos[r.kod] || [], onceki = L.length ? Math.max(...L.map(x => beceri(x[2], x[1]))) : -1;
    L.push([gun, r.S, r.puan]); if (L.length > 60) L.shift(); kayit.sv[r.kod] = r.yeniS;
    const n = nisanPuani(kayit), G = kayit.gun, s = G[G.length - 1]; if (s && s[0] === gun) s[1] = n; else G.push([gun, n]); if (G.length > 180) G.shift();
    return beceri(r.puan, r.S) > onceki;   // bu dersin en iyisi mi
  }
  const zayif = kayit => ANA.reduce((a, k) => (sonBeceri(kayit, k) < sonBeceri(kayit, a) ? k : a), ANA[0]);
  function ustUste(kayit, gun) { const G = new Set(kayit.gun.map(x => x[0])); let g = G.has(gun) ? gun : gun - 1, n = 0; while (G.has(g)) { n++; g--; } return n; }   // kaç gündür aralıksız çalışılıyor (bugün henüz çalışılmadıysa dünden sayılır)

  return { DERS, SIRA, ANA, SURE, SAY, ILK_SEVIYE, yeni, adim, puan, sonuc, sonraSeviye, beceri, kayitDuzelt, kayitEkle, sonBeceri, nisanPuani, zayif, ustUste };
});
