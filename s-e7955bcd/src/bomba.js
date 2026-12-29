// Meydan: bombalar. Atılan cismin uçuşu ve sekmesi, patlama, ışık bombasının körlüğü, sis bulutu. Saf mantıktır: tarayıcıya dokunmaz, Node'da da çalışır.
//
//   W = BOMBA.dunya()                    { cisim: [uçan bombalar], duman: [sis bulutları] }
//   BOMBA.ekle(W, e, ek)                 'firlat' olayından cisim koyar (e: { silah, bas, hiz, no, kim }); ek: { gec } kendi tahminimizin öne kaçtığı süre (sn)
//   BOMBA.adim(W, K, dt, her, bekle)     bir tik. her('sek', c, hiz) her sekişte, her('patla', c) süresi dolunca çağrılır ve cisim silinir.
//                                        bekle = true ise (ağ istemcisi) süresi dolan cisim silinmez, 'patla' haberi gelene kadar yerinde durur.
//   BOMBA.patlat(W, c, m.o, A, K, isle)  patlamanın oyunculara etkisi; { hasar: [..], kor: [..], olu: [..] }. isle = false ise yalnız sis konur.
//   BOMBA.dumanKapali(W, a, b)           a'dan b'ye bakış sisle kapalı mı
//   BOMBA.duvarlar(harita)               uçuşta çarpılan kutular: harita + dış duvarların üstünde görünmez perde (bomba arenadan çıkmaz)
//
// Uçuş belirlenimlidir: aynı ilk yer ve hız, aynı yolu verir. Ağ oyununda yalnız atılış ve patlayış taşınır, yolu iki taraf kendisi hesaplar.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('./sim.js'));
  else kok.BOMBA = kur(kok.SIM);
})(typeof self !== 'undefined' ? self : this, function (SIM) {
  'use strict';

  const DER = Math.PI / 180;
  const UCUS = { cekim: 320, sekme: 0.45, en: 2, boy: 4, dur: 20 };          // yerçekimi (birim/sn²), her sekişte kalan hız payı, cismin yarı eni ve boyu, yerde durma hızı
  const ISIK = { sure: 1.5, erim: 2400, enCok: 4.4, tam: 1.9 };              // sn; körlük süresi uzaklıkla erimde sıfıra iner; kalan süre "tam"dan uzunken ekran bembeyazdır
  const PARCA = { sure: 1.5, erim: 350 };                                     // hasar = silahın hasarı × exp(-d² / 2σ²), σ = erim / 3
  const SIS = { enAz: 1.2, enCok: 4, yaricap: 144, yuksek: 92, orta: 58, ac: 0.9, omur: 18, dagil: 2.5, sogurma: 0.062, esik: 30 };   // enAz: en erken açılma; ac/dagil: büyüme ve dağılma süresi; sogurma: ekrandaki sisin birim başına sönümü; esik: görüşü kapatan sis kalınlığı (geçirgenlik %16)
  const ELEN = 0.12;                                                          // ağ istemcisi: kendi attığı bomba bu oranda ağır uçar, öne kaçtığı süre erisin

  function dunya() { return { cisim: [], duman: [] }; }
  function temizle(W) { W.cisim.length = 0; W.duman.length = 0; }

  function duvarlar(harita) {
    const s = harita.bombaSinir || harita.sinir; if (!s) return harita.kutular;
    const [x0, y0, x1, y1] = s, k = (ax, ay, bx, by) => ({ a: [ax, ay, 200], b: [bx, by, 6000] });
    return harita.kutular.concat([k(x0 - 64, y0 - 64, x0, y1 + 64), k(x1, y0 - 64, x1 + 64, y1 + 64), k(x0, y0 - 64, x1, y0), k(x0, y1, x1, y1 + 64)]);
  }

  function bul(W, kim, no) { for (const c of W.cisim) if (c.kim === kim && c.no === no) return c; return null; }
  function ekle(W, e, ek) {
    const c = { kim: e.kim, no: e.no, silah: e.silah, tur: SIM.SILAHLAR[e.silah].atma.tur, p: e.bas.slice(), q: e.bas.slice(), v: e.hiz.slice(), b0: e.bas.slice(), b1: e.hiz.slice(), t: 0, durdu: false, bitti: false, gec: (ek && ek.gec) || 0, tahmin: !!(ek && ek.tahmin), sek: 0 };
    W.cisim.push(c); return c;
  }

  // ---------- uçuş ----------
  const iz = { oran: 1, p: [0, 0, 0], n: [0, 0, 0], icte: false, tam: false }, bit = [0, 0, 0];
  function uc(c, K, dt, her) {
    c.q[0] = c.p[0]; c.q[1] = c.p[1]; c.q[2] = c.p[2];   // q: bir önceki tikteki yer (çizimde ara değer için)
    if (c.durdu) return;
    const v = c.v, p = c.p;
    v[2] -= UCUS.cekim * dt * 0.5;
    bit[0] = p[0] + v[0] * dt; bit[1] = p[1] + v[1] * dt; bit[2] = p[2] + v[2] * dt;
    SIM.supur(K, p, bit, UCUS.en, UCUS.boy, iz);
    v[2] -= UCUS.cekim * dt * 0.5;
    if (iz.tam) { c.durdu = true; v[0] = v[1] = v[2] = 0; return; }
    p[0] = iz.p[0]; p[1] = iz.p[1]; p[2] = iz.p[2];
    if (iz.oran < 1) {
      const n = iz.n, yan = v[0] * n[0] + v[1] * n[1] + v[2] * n[2], carp = -yan;
      for (let i = 0; i < 3; i++) v[i] = (v[i] - 2 * yan * n[i]) * UCUS.sekme;
      c.sek++;
      if (her && carp > 40) her('sek', c, carp);
      if (n[2] > 0.7 && Math.hypot(v[0], v[1], v[2]) < UCUS.dur) { c.durdu = true; v[0] = v[1] = v[2] = 0; }
    }
  }
  const doldu = c => (c.tur === 'duman' ? (c.durdu && c.t >= SIS.enAz) || c.t >= SIS.enCok : c.t >= (c.tur === 'isik' ? ISIK.sure : PARCA.sure));

  function adim(W, K, dt, her, bekle) {
    for (let i = W.duman.length - 1; i >= 0; i--) { const s = W.duman[i]; s.t += dt; if (s.t >= SIS.omur) W.duman.splice(i, 1); }
    for (let i = 0; i < W.cisim.length; i++) {
      const c = W.cisim[i];
      if (c.bitti) { c.q[0] = c.p[0]; c.q[1] = c.p[1]; c.q[2] = c.p[2]; c.bek = (c.bek || 0) + dt; continue; }
      let d = dt; if (c.gec > 0) { d = dt * (1 - ELEN); c.gec -= dt * ELEN; }
      c.t += d; uc(c, K, d, her);
      if (doldu(c)) { c.bitti = true; if (!bekle) { W.cisim.splice(i--, 1); if (her) her('patla', c, 0); } }
    }
  }
  // Ağ istemcisi: sunucunun bildirdiği atılış tahminimizden farklıysa cisim doğru yola alınır (aynı süre baştan hesaplanır).
  function duzelt(c, e, K) {
    if (c.b0.every((x, i) => x === e.bas[i]) && c.b1.every((x, i) => x === e.hiz[i])) return false;
    const t = c.t; c.p = e.bas.slice(); c.q = e.bas.slice(); c.v = e.hiz.slice(); c.durdu = false; c.bitti = false; c.t = 0; c.b0 = e.bas.slice(); c.b1 = e.hiz.slice();
    while (c.t < t && !doldu(c)) { c.t += SIM.TIK; uc(c, K, SIM.TIK, null); }
    return true;
  }

  // ---------- etkiler ----------
  const gor = { t: 0, i: -1, n: [0, 0, 0] }, gy = [0, 0, 0];
  function acik(K, a, b) {   // iki nokta arasında duvar yok
    gy[0] = b[0] - a[0]; gy[1] = b[1] - a[1]; gy[2] = b[2] - a[2]; const u = Math.hypot(gy[0], gy[1], gy[2]); if (u < 0.01) return true;
    gy[0] /= u; gy[1] /= u; gy[2] /= u; SIM.isin(K, a, gy, gor);
    return gor.t >= u - 0.05;
  }
  // Işık bombası: ne kadar süre kör eder (sn). Uzaklıkla azalır; ona bakan tam, arkasını dönen az etkilenir; arada duvar varsa hiç.
  function korluk(p, o, A, K) {
    const g = SIM.goz(o, A, false), x = p[0] - g[0], y = p[1] - g[1], z = p[2] - g[2], u = Math.hypot(x, y, z);
    if (u >= ISIK.erim || !acik(K, p, g)) return 0;
    const cp = Math.cos(o.pitch * DER), yon = u < 1 ? 1 : (x * cp * Math.cos(o.yaw * DER) + y * cp * Math.sin(o.yaw * DER) + z * Math.sin(o.pitch * DER)) / u;
    const bak = yon >= 0.6 ? 1 : yon >= -0.2 ? 0.38 + 0.62 * (yon + 0.2) / 0.8 : 0.2 + 0.18 * (yon + 1) / 0.8;
    const s = ISIK.enCok * bak * (1 - u / ISIK.erim);
    return s < 0.2 ? 0 : s;
  }
  // Ekranın beyazlığı (0..1)
  const beyazlik = kor => (kor <= 0 ? 0 : kor >= ISIK.tam ? 1 : Math.pow(kor / ISIK.tam, 1.35));

  // Parça bombası: uzaklık gövdenin eksenine ölçülür; kafa, göğüs ve ayaktan kaçı patlamayı görüyorsa hasarın o kadarı geçer.
  const PAY = [0, 0.6, 0.85, 1];
  function parcaHasar(p, o, A, K, ham) {
    const boy = o.comelik ? A.comelBoy : A.boy, z = Math.max(o.p[2] + 6, Math.min(o.p[2] + boy - 8, p[2])), d = Math.hypot(p[0] - o.p[0], p[1] - o.p[1], p[2] - z);
    if (d >= PARCA.erim) return 0;
    let n = 0; for (const h of [boy - 8, boy * 0.6, 6]) if (acik(K, p, [o.p[0], o.p[1], o.p[2] + h])) n++;
    const s = PARCA.erim / 3; return ham * Math.exp(-d * d / (2 * s * s)) * PAY[n];
  }

  function sisKoy(W, p, kim) { const s = { p: [p[0], p[1], p[2]], t: 0, kim }; W.duman.push(s); return s; }

  // Patlamanın oyunculara etkisi. p: patlama yeri (cismin ortası). isle: hasar ve körlük işlensin mi (tur bittiyse hayır).
  function patlat(W, c, o, A, K, isle) {
    const p = [Math.fround(c.p[0]), Math.fround(c.p[1]), Math.fround(c.p[2] + UCUS.boy / 2)], s = SIM.SILAHLAR[c.silah], r = { p, hasar: o.map(() => 0), kor: o.map(() => 0), olu: o.map(() => 0) };
    if (c.tur === 'duman') sisKoy(W, p, c.kim);
    else if (isle) for (let i = 0; i < o.length; i++) {
      const q = o[i]; if (!q.canli) continue;
      if (c.tur === 'isik') { const k = Math.fround(korluk(p, q, A, K)); if (k > 0) { r.kor[i] = k; if (k > q.kor) q.kor = k; } }
      else { const h = parcaHasar(p, q, A, K, s.hasar); if (h >= 1) { r.hasar[i] = SIM.hasarVer(q, h, s.zirh, 'govde'); r.olu[i] = q.canli ? 0 : 1; } }
    }
    return r;
  }

  // ---------- sis ----------
  // Bulutun o anki boyu (0..1) ve yoğunluğu (0..1); çizim de aynı değerleri kullanır.
  const yumusak = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const sisBoy = s => 0.25 + 0.75 * (1 - Math.pow(1 - Math.min(1, s.t / SIS.ac), 3));
  const sisYogun = s => yumusak(s.t / (SIS.ac * 0.6)) * (1 - yumusak((s.t - (SIS.omur - SIS.dagil)) / SIS.dagil));
  // a-b doğru parçası boyunca bulutun kalınlığı (birim): kabuk seyrek, çekirdek dolu. Yoğunluk eğrisi ekranda çizilen sisin ortalamasıdır (g/bomba.js, yogun; ölçüldü),
  // böylece botun göremediği yer ile oyuncunun göremediği yer aynıdır.
  const KABUK = 1.08;
  function sisIci(s, a, b) {
    const k = sisBoy(s), r = SIS.yaricap * k, h = SIS.yuksek * k, x = (a[0] - s.p[0]) / r, y = (a[1] - s.p[1]) / r, z = (a[2] - s.p[2] - SIS.orta) / h;
    const dx = (b[0] - a[0]) / r, dy = (b[1] - a[1]) / r, dz = (b[2] - a[2]) / h, A = dx * dx + dy * dy + dz * dz; if (A < 1e-12) return 0;
    const B = x * dx + y * dy + z * dz, C = x * x + y * y + z * z - KABUK * KABUK, q = B * B - A * C; if (q <= 0) return 0;
    const w = Math.sqrt(q), t0 = Math.max(0, (-B - w) / A), t1 = Math.min(1, (-B + w) / A);
    if (!(t1 > t0)) return 0;
    let top = 0; const n = 14; for (let i = 0; i < n; i++) { const t = t0 + (t1 - t0) * (i + 0.5) / n; top += yumusak((1.08 - Math.hypot(x + dx * t, y + dy * t, z + dz * t)) / 0.29); }
    return top / n * (t1 - t0) * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  function dumanKapali(W, a, b) { let n = 0; for (const s of W.duman) { const y = sisYogun(s); if (y > 0.05) n += sisIci(s, a, b) * y; } return n > SIS.esik; }

  return { UCUS, ISIK, PARCA, SIS, dunya, temizle, duvarlar, ekle, bul, adim, duzelt, patlat, korluk, beyazlik, parcaHasar, sisKoy, sisBoy, sisYogun, sisIci, dumanKapali, acik, uc, doldu };
});
