// Meydan: maç mantığı. Turlu oyun (1v1, 2v2) ve yeniden doğulan kipler (Kapışma, Silah Yarışı, Peş Peşe). Saf mantıktır: tarayıcıya dokunmaz, Node'da da çalışır.
// Aynı komutlarla hep aynı sonucu verir; ağ oyununda iki taraf ve sunucu aynı maçı yürütebilir.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('./sim.js'), require('./bomba.js'));
  else kok.MAC = kur(kok.SIM, kok.BOMBA);
})(typeof self !== 'undefined' ? self : this, function (SIM, BOMBA) {
  'use strict';

  // Silah düzenleri: tur başında verilen silah sınıfları (ilki elde başlar). Her sınıftan hangi silahın verileceği oyuncunun seçimidir.
  const DUZEN = {
    tufek: { ad: 'Tüfek', silah: ['tufek', 'tabanca', 'bicak'] },
    hafif: { ad: 'Hafif makineli', silah: ['hafif', 'tabanca', 'bicak'] },
    nisanci: { ad: 'Keskin nişancı', silah: ['nisanci', 'tabanca', 'bicak'] },
    tabanca: { ad: 'Tabanca', silah: ['tabanca', 'bicak'] },
    karisik: { ad: 'Karışık (her tur değişir)', silah: null },
    bicak: { ad: 'Yalnız bıçak', silah: ['bicak'] }   // karışık sıraya girmez
  };
  const SIRA = ['tufek', 'hafif', 'nisanci', 'tabanca'];
  // Sınıf → o sınıftaki silahların sıra numaraları (sim.js'teki sıraya göre)
  const SINIF = {};
  SIM.SILAHLAR.forEach((w, i) => { (SINIF[w.sinif] = SINIF[w.sinif] || []).push(i); });
  // secim: iki oyuncunun silah seçimi, { tufek: no, tabanca: no }; 'rastgele' = her tur rastgele; verilmezse sınıfın ilk silahı.
  // oyuncu: 2 (1v1) ya da 4 (2v2). Takım, sıra numarasının son bitidir: 0 ve 2 bir takım, 1 ve 3 öbür takım. 2v2'de bomba yoktur, takım arkadaşının içinden geçilir, dost ateşi yoktur.
  // bomba: herkes her tur birer ışık, sis ve el bombası alır (silah listesinin sonunda, dördüncü yuva).
  const VARSAYILAN = { hedef: 9, duzen: 'tufek', donSure: 3, turSure: 75, araSure: 3.5, tohum: 1, secim: null, bomba: true, oyuncu: 2, dirilSure: 1.5, koruSure: 1, duzenK: null, canK: null, zirhK: null, yok: null };
  const UZAK = -99999;

  // ---------- yeniden doğulan kipler ----------
  // tur: turlu oyun (takım = sıranın son biti). kapisma: herkes herkese, hedef kadar indiren kazanır. yaris: her basamakta başka silah; son basamak bıçaktır, bıçaklanan bir basamak düşer.
  // pes: 0 numara tek canla ötekilerin hepsine karşı; indirdikçe aynı anda gelenler çoğalır.
  // Ortak kurallar: ölen dirilSure sonra düşmandan uzakta, görünmediği bir yerde doğar; ilk anda korunur (ateş edince biter); indiren biraz can ve yedek mermi kazanır (üst üste indirebilmenin sebebi).
  const KIP = {
    tur: { ad: 'Düello' },
    kapisma: { ad: 'Kapışma', hedef: 20, turSure: 300, donSure: 2.5, araSure: 2.6, odulCan: 40 },
    yaris: { ad: 'Silah Yarışı', hedef: 0, turSure: 600, donSure: 2.5, araSure: 2.6, odulCan: 40 },
    pes: { ad: 'Peş Peşe', hedef: 0, turSure: 1800, donSure: 2.5, araSure: 2.2, odulCan: 50 }
  };
  const SIL = kod => SIM.SILAHLAR.findIndex(s => s.kod === kod);
  const BASAMAK = [['ari', 2], ['balyoz', 2], ['mizrak', 2], ['tokmak', 2], ['igne', 2], ['kartal', 2], ['bicak', 1]].map(([kod, adet]) => ({ no: SIL(kod), adet }));
  const PES_ESIK = [6, 14];   // bu kadar indirince aynı anda iki, sonra üç rakip gelir

  function karistir(x) { x = Math.imul(x ^ (x >>> 16), 0x85EBCA6B); x = Math.imul(x ^ (x >>> 13), 0xC2B2AE35); return (x ^ (x >>> 16)) >>> 0; }

  function kutuGuncelle(m, i) {
    const o = m.o[i], k = m.kutu[i], h = m.A.en / 2;
    if (!o.canli) { k.a[0] = k.a[1] = k.a[2] = UZAK; k.b[0] = k.b[1] = k.b[2] = UZAK + 1; return; }
    k.a[0] = o.p[0] - h; k.a[1] = o.p[1] - h; k.a[2] = o.p[2];
    k.b[0] = o.p[0] + h; k.b[1] = o.p[1] + h; k.b[2] = o.p[2] + (o.comelik ? m.A.comelBoy : m.A.boy);
  }

  const YOK = { canli: false, p: [UZAK, UZAK, UZAK] };   // çok kişilik hedef listesinde takım arkadaşının, kendinin ve yeni doğmuş korunanın yeri: vurulamaz
  const karsi = (i, j) => ((i ^ j) & 1) === 1;
  const KARSI = { tur: karsi, kapisma: (i, j) => i !== j, yaris: (i, j) => i !== j, pes: (i, j) => (i === 0) !== (j === 0) };
  // Atış hedefleri. Turlu 1v1: tek kişilik liste. Ötekiler: kişi başına bir yuva; böylece olaylardaki e.hedef vurulanın sıra numarasıdır.
  const hedefler = (m, i) => (m.n === 2 && m.kip === 'tur' ? [m.o[1 - i]] : m.o.map((q, j) => (m.karsi(i, j) && !(m.koru[j] > 0) ? q : YOK)));
  const hedefYaz = m => { for (let i = 0; i < m.n; i++) m.DA[i].hedefler = hedefler(m, i); };
  // Doğuş: 2v2'de ikinci oyuncu, birincinin soluna 72 birim ötede başlar (beş arenada da sığar; test/mac.test.js denetler).
  function dogusYeri(g, yuva) { const a = (g.yaw + 90) * Math.PI / 180, u = yuva * 72; return [g.p[0] + u * Math.cos(a), g.p[1] + u * Math.sin(a), g.p[2]]; }

  function silahSec(m, i, sinif, n) {
    const L = SINIF[sinif], t = m.sc.secim && m.sc.secim[i];
    if (L.length === 1 || !t) return L[0];
    if (t === 'rastgele') return L[karistir(m.sc.tohum * 131 + m.tur * 17 + i * 7919 + n * 31 + 3) % L.length];
    return L.indexOf(t[sinif]) >= 0 ? t[sinif] : L[0];
  }

  const duzenK = (m, i) => { const d = m.sc.duzenK && m.sc.duzenK[i]; return DUZEN[d] && DUZEN[d].silah ? d : m.duzen; };   // koltuğun kendi silah düzeni (rakip başka silahla gelebilir)
  function koltuk(m, i) {   // koltuk ayarları: başka can, zırhsız, boş koltuk (ikiye karşı tek)
    const sc = m.sc, o = m.o[i];
    if (sc.canK && sc.canK[i] > 0) o.can = sc.canK[i];
    if (sc.zirhK && sc.zirhK[i] === false) { o.zirh = 0; o.kask = false; }
    if (sc.yok && sc.yok.includes(i)) { o.canli = false; o.can = 0; o.p = [UZAK, UZAK, UZAK]; }
  }

  // ---------- doğuş noktaları (yeniden doğulan kipler) ----------
  // Arenanın iki doğuş yeri ve botların uğradığı noktalar; her birinde gövde sığmalı. Bakış: uzun ve ortaya dönük açıklık.
  function dogusNoktalari(harita) {
    if (harita.dogusL) return harita.dogusL;
    const K = harita.kutular, L = [], h = SIM.AYAR.en / 2, boy = SIM.AYAR.boy, s = { oran: 1, p: [0, 0, 0], n: [0, 0, 0], icte: false, tam: false }, v = { t: 0, i: -1, n: [0, 0, 0] };
    const ekle = (x, y, z) => { if (SIM.sigar(K, x, y, z, h, boy) && !L.some(q => Math.hypot(q.p[0] - x, q.p[1] - y) < 90 && Math.abs(q.p[2] - z) < 70)) L.push({ p: [x, y, z], yaw: 0 }); };
    for (const g of harita.dogus) ekle(g.p[0], g.p[1], g.p[2]);
    for (const q of harita.noktalar || []) {
      const ust = harita.katli ? (q[2] || 0) + 8 : 200; if (!SIM.sigar(K, q[0], q[1], ust, h, boy)) continue;
      SIM.supur(K, [q[0], q[1], ust], [q[0], q[1], ust - 232], h, boy, s); if (s.oran < 1) ekle(q[0], q[1], s.p[2] + 0.03125);
    }
    if (!harita.katli) {   // tek katlı arena: siper diplerine de yer açılır (göz hizasında, yakınında en az iki yönü kapalı), doğan ortada belirmesin
      const S = harita.sinir;
      for (let x = S[0] + 44; x <= S[2] - 44; x += 68) for (let y = S[1] + 44; y <= S[3] - 44; y += 68) {
        if (!SIM.sigar(K, x, y, 0.03125, h, boy) || SIM.sigar(K, x, y, -2, h, boy)) continue; let kapali = 0;
        for (let a = 0; a < 8; a++) { const r = a * Math.PI / 4; if (SIM.isin(K, [x, y, 46], [Math.cos(r), Math.sin(r), 0], v), v.i >= 0 && v.t < 110) kapali++; } if (kapali >= 2) ekle(x, y, 0.03125);
      }
    }
    for (const g of L) {
      let en = -1; const goz = [g.p[0], g.p[1], g.p[2] + 60], u = Math.hypot(g.p[0], g.p[1]) || 1;
      for (let a = 0; a < 16; a++) { const r = a * Math.PI / 8, d = [Math.cos(r), Math.sin(r), 0]; SIM.isin(K, goz, d, v); const deger = Math.min(900, v.t) + 260 * -(d[0] * g.p[0] + d[1] * g.p[1]) / u; if (deger > en) { en = deger; g.yaw = a * 22.5; } }
    }
    return (harita.dogusL = L);
  }
  // Doğuş yeri seçimi: yaşayan düşmandan uzak ve ona görünmeyen nokta; en son doğduğu yerden de kaçınır. Rastgelelik maçın tohumundan gelir.
  function dogusSec(m, i, bekler) {
    const L = dogusNoktalari(m.harita), K = m.harita.kutular; let en = -Infinity, sec = 0, acikta = false;
    for (let a = 0; a < L.length; a++) {
      const p = L[a].p; let u = 1100, gorur = false, dolu = false;
      for (let j = 0; j < m.n; j++) {
        const q = m.o[j]; if (j === i || !q.canli) continue;
        const d = Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]); if (d < 60) dolu = true; if (!m.karsi(i, j)) continue;
        if (d < u) u = d; if (!gorur && (BOMBA.acik(K, [q.p[0], q.p[1], q.p[2] + 64], [p[0], p[1], p[2] + 60]) || BOMBA.acik(K, [q.p[0], q.p[1], q.p[2] + 64], [p[0], p[1], p[2] + 20]))) gorur = true;
      }
      const deger = Math.min(u, 800) - (gorur ? 1500 : 0) - (dolu ? 5000 : 0) - (u < 260 ? 600 : 0) - (a === m.sonDogus[i] ? 300 : 0) + karistir(m.sc.tohum * 13 + m.tik * 7 + a * 31 + i * 101) % 260;
      if (deger > en) { en = deger; sec = a; acikta = gorur; }
    }
    if (acikta && bekler && m.erte[i] < 5) { m.erte[i]++; return null; }   // her yer göz önünde: çeyrek saniye sonra yine bakılır (en çok beş kez)
    m.erte[i] = 0; m.sonDogus[i] = sec; return L[sec];
  }
  const mermiDoldur = (o, no, tam) => { const c = o.cephane[no], s = SIM.SILAHLAR[no]; c.yedek = s.yedek; if (tam) c.sarjor = s.sarjor; };
  const basamakSilah = m => i => { const b = BASAMAK[Math.min(m.basamak[i], BASAMAK.length - 1)].no, bi = SINIF.bicak[0]; return b === bi ? [bi] : [b, bi]; };
  function dogur(m, i, E) {   // yeni can: tam sıfırlanmış oyuncu, kipin silahları, seçilen doğuş yeri
    const sc = m.sc, g = dogusSec(m, i, m.canNo[i] > 0); if (!g) { m.diril[i] = 0.25; return; } const o = m.o[i], c = ++m.canNo[i];
    Object.assign(o, SIM.oyuncu(g.p[0], g.p[1], g.p[2], g.yaw)); koltuk(m, i);
    let L;
    if (m.kip === 'yaris') L = basamakSilah(m)(i);
    else { let d = duzenK(m, i); if (sc.duzen === 'karisik' && d === m.duzen) d = SIRA[karistir(sc.tohum * 31 + c * 7 + i * 113 + 5) % SIRA.length]; L = DUZEN[d].silah.map((ad, n) => silahSec(m, i, ad, n + c * 5)); }
    o.elde = L; o.silah = L[0]; o.tohum = karistir(sc.tohum * 7919 + c * 104729 + i * 15485863 + 1) | 1;
    m.diril[i] = 0; m.seri[i] = 0; m.koru[i] = c > 1 ? sc.koruSure : 0; kutuGuncelle(m, i); hedefYaz(m);
    if (E && c > 1) E.push({ t: 'diril', kim: i });
  }
  const pesSay = m => Math.min(m.n - 1, m.skor[0] < PES_ESIK[0] ? 1 : m.skor[0] < PES_ESIK[1] ? 2 : 3);
  function serbestBasla(m) {
    const sc = m.sc; m.duzen = sc.duzen === 'karisik' ? SIRA[0] : sc.duzen;
    for (let i = 0; i < m.n; i++) { m.o[i].canli = false; m.o[i].can = 0; m.o[i].p = [UZAK, UZAK, UZAK]; kutuGuncelle(m, i); }
    for (let i = 0; i < m.n; i++) if (m.kip !== 'pes' || i <= pesSay(m)) dogur(m, i, null);
    m.evre = 'don'; m.sure = sc.donSure;
  }
  // Bir indirme: skor, seri, basamak. Olaylar atışın kendi olayından hemen sonra yazılır. Ödülü serbestAdim verir (bu tikte ikisi de ölmüş olabilir).
  function indirme(m, i, e, E, odul) {
    const j = e.hedef, o = m.o[i], q = m.o[j], S = m.ist[i], bi = SINIF.bicak[0];
    m.seri[i]++; if (m.seri[i] > S.enSeri) S.enSeri = m.seri[i]; m.ist[j].olum++;
    if (E) E.push({ t: 'indir', kim: i, kurban: j, silah: e.silah, kafa: e.bolge === 'kafa', seri: m.seri[i], siper: e.del > 0, uzak: Math.hypot(q.p[0] - o.p[0], q.p[1] - o.p[1], q.p[2] - o.p[2]), havada: !o.yerde, arka: !!e.arka, can: o.can });
    m.diril[j] = m.kip === 'pes' ? (j ? 0 : -1) : m.sc.dirilSure; odul.push(i);
    if (m.kip !== 'yaris') { m.skor[i]++; return; }
    const b = BASAMAK[m.basamak[i]]; if (e.silah !== b.no && e.silah !== bi) return;
    if (e.silah === bi && b.no !== bi && m.basamak[j] > 0) { m.basamak[j]--; m.adet[j] = 0; m.skor[j] = m.basamak[j]; if (E) E.push({ t: 'basamak', kim: j, no: m.basamak[j], silah: BASAMAK[m.basamak[j]].no, dustu: true }); }
    if (++m.adet[i] < b.adet) return;
    m.adet[i] = 0; m.basamak[i]++; m.skor[i] = m.basamak[i];
    if (m.basamak[i] < BASAMAK.length) { if (E) E.push({ t: 'basamak', kim: i, no: m.basamak[i], silah: BASAMAK[m.basamak[i]].no, dustu: false }); m.yeniSilah[i] = true; }
  }
  function serbestBitir(m, kazanan, E) { m.evre = 'ara'; m.sure = m.sc.araSure; m.kazanan = kazanan; for (const d of m.DA) d.hedefler = []; if (E) E.push({ t: 'sonVurus', kim: -1, kazanan, skor: m.skor.slice() }); }   // bundan sonra kimse hasar almaz; birkaç saniye sonra maç biter
  function serbestAdim(m, dt, E, odul) {
    const n = m.n, sc = m.sc; m.sure -= dt;
    if (m.evre === 'don') { if (m.sure <= 0) { m.evre = 'oyna'; m.sure = sc.turSure; if (E) E.push({ t: 'basla', kim: -1 }); } return; }
    if (m.evre === 'ara') { if (m.sure <= 0) { m.evre = 'bitti'; m.sure = 0; if (E) E.push({ t: 'macBitti', kim: -1, kazanan: m.kazanan, skor: m.skor.slice() }); } return; }
    for (const i of odul) {
      const o = m.o[i]; if (!o.canli) continue;
      o.can = Math.min(Math.max(100, o.can), o.can + sc.odulCan); mermiDoldur(o, o.silah, false);
      if (m.yeniSilah[i]) { o.elde = basamakSilah(m)(i); o.durbun = o.durbunT = o.durbunGeri = o.durbunGeriT = 0; mermiDoldur(o, o.elde[0], true); if (o.silah !== o.elde[0]) { const L = []; SIM.silahDegis(o, o.elde[0], L); if (E) for (const e of L) { e.kim = i; E.push(e); } } }   // yeni basamağın silahı hemen ele gelir
    }
    for (let i = 0; i < n; i++) { m.yeniSilah[i] = false; if (!m.o[i].canli) m.seri[i] = 0; if (m.koru[i] > 0 && (m.koru[i] -= dt) <= 0) { m.koru[i] = 0; hedefYaz(m); } }
    // bitti mi
    if (m.kip === 'pes') { if (!m.o[0].canli) { serbestBitir(m, 1, E); return; } }
    else if (m.kip === 'yaris') { const k = m.basamak.findIndex(b => b >= BASAMAK.length); if (k >= 0) { serbestBitir(m, k, E); return; } }
    else if (sc.hedef > 0) { const k = m.skor.findIndex(s => s >= sc.hedef); if (k >= 0) { serbestBitir(m, k, E); return; } }
    if (m.sure <= 0) { let k = 0; for (let i = 1; i < n; i++) if (m.skor[i] > m.skor[k] || (m.skor[i] === m.skor[k] && m.ist[i].hasar > m.ist[k].hasar)) k = i; m.sure = 0; serbestBitir(m, m.kip === 'pes' ? 0 : k, E); return; }   // süre doldu: çok indiren, eşitse çok hasar veren
    // dirilenler
    if (m.kip === 'pes') { let var_ = 0; for (let i = 1; i < n; i++) if (m.o[i].canli || m.diril[i] > 0) var_++; for (let i = 1; i < n && var_ < pesSay(m); i++) if (!m.o[i].canli && !(m.diril[i] > 0)) { m.diril[i] = sc.dirilSure + 0.3; var_++; } }
    for (let i = 0; i < n; i++) if (!m.o[i].canli && m.diril[i] > 0 && (m.diril[i] -= dt) <= 0) dogur(m, i, E);
  }

  function turBasla(m, E) {
    const sc = m.sc;
    m.duzen = sc.duzen === 'karisik' ? SIRA[karistir(sc.tohum * 31 + m.tur * 7 + 5) % SIRA.length] : sc.duzen;
    BOMBA.temizle(m.W);
    for (let i = 0; i < m.n; i++) {
      const g = m.harita.dogus[((i & 1) + m.tur) % 2], y = i > 1 ? dogusYeri(g, i >> 1) : g.p;   // her tur taraf değişir
      Object.assign(m.o[i], SIM.oyuncu(y[0], y[1], y[2], g.yaw)); koltuk(m, i);
      const silahlar = DUZEN[duzenK(m, i)].silah.map((ad, n) => silahSec(m, i, ad, n)); if (sc.bomba) silahlar.push(...SINIF.bomba);
      m.o[i].elde = silahlar; m.o[i].silah = silahlar[0];
      m.o[i].tohum = karistir(sc.tohum * 7919 + m.tur * 104729 + i * 15485863 + 1) | 1;
      m.verilen[i] = 0; m.isabet[i] = 0;
      kutuGuncelle(m, i);
    }
    hedefYaz(m);
    m.evre = 'don'; m.sure = sc.donSure; m.turKazanan = -1; m.neden = '';
    if (E) E.push({ t: 'tur', kim: -1, n: m.tur + 1, duzen: m.duzen });
  }

  // harita: { kutular, dogus: [iki doğuş] }.  A: hareket ayarları.  secenek: { hedef (kazanmak için tur; 0 = sınırsız), duzen, donSure, turSure, araSure, tohum, bomba }
  function yeni(harita, A, secenek) {
    const kip = secenek && KIP[secenek.kip] ? secenek.kip : 'tur', serbest = kip !== 'tur', sc = Object.assign({}, VARSAYILAN, serbest ? KIP[kip] : null, secenek || {}, { kip });
    if (!DUZEN[sc.duzen]) sc.duzen = 'tufek';
    const n = serbest ? Math.max(2, Math.min(4, sc.oyuncu | 0)) : sc.oyuncu === 4 ? 4 : 2, her = f => Array.from({ length: n }, (_, i) => f(i)), krs = KARSI[kip]; if (n > 2 || serbest) sc.bomba = false;
    const K = harita.kutular, kutu = her(() => ({ a: [0, 0, 0], b: [0, 0, 0] }));
    const m = {
      harita, A, sc, n, kip, karsi: krs, o: her(() => SIM.oyuncu(0, 0, 0, 0)), kutu,
      diril: her(() => 0), koru: her(() => 0), seri: her(() => 0), basamak: her(() => 0), adet: her(() => 0), canNo: her(() => 0), sonDogus: her(() => -1), erte: her(() => 0), yeniSilah: her(() => false),   // yeniden doğulan kipler: dirilmeye kalan süre, doğuş koruması, ölmeden üst üste, basamak, basamaktaki indirme, kaçıncı can
      skor: her(() => 0), tur: 0, evre: 'don', sure: 0, tik: 0, kazanan: -1, turKazanan: -1, neden: '', duzen: sc.duzen,
      verilen: her(() => 0), isabet: her(() => 0),                      // bu turda verilen hasar ve isabet sayısı
      ist: her(() => ({ atis: 0, isabet: 0, kafa: 0, oldurme: 0, hasar: 0, olum: 0, enSeri: 0 })),
      DH: her(i => ({ kutular: K.concat(kutu.filter((_, j) => krs(i, j))), hedefler: [] })),   // hareket dünyası: rakibin gövdesi engeldir
      DA: her(() => ({ kutular: K, hedefler: [] })),                                      // atış dünyası: rakip hedeftir
      e: her(() => []), kb: her(() => SIM.komut()),
      W: BOMBA.dunya(), KB: BOMBA.duvarlar(harita), sek: null,   // uçan bombalar ve sis; uçuşta çarpılan kutular; sek(c, hız): sekme sesi için kanca
      geri: null, ileri: null                                 // ağ oyununda gecikme telafisi kancaları (bkz. adim)
    };
    if (serbest) { serbestBasla(m); return m; }
    // Kaldığı yerden başlatma (ağ oyununda bağlantı kopunca): skor ve tur sayısı verilebilir. Bitmiş bir skor kabul edilmez.
    if (Array.isArray(sc.skor) && sc.skor.length === 2 && sc.skor.every(x => Number.isInteger(x) && x >= 0 && x < 1000 && (!(sc.hedef > 0) || x < sc.hedef))) {
      for (let i = 0; i < n; i++) m.skor[i] = sc.skor[i & 1];
      m.tur = Number.isInteger(sc.tur) && sc.tur >= 0 && sc.tur < 100000 ? sc.tur : m.skor[0] + m.skor[1];
    }
    turBasla(m, null);
    return m;
  }

  function kisitla(hedefK, k, tam) {   // tam: her şey kapalı; değilse yalnız yürüme, zıplama ve ateş kapalı (tur başı bekleyişi)
    Object.assign(hedefK, k);
    hedefK.ileri = 0; hedefK.yan = 0; hedefK.zipla = false; hedefK.ates = false; hedefK.atesBas = false;
    if (tam) { hedefK.comel = false; hedefK.doldur = false; hedefK.silah = -1; hedefK.durbun = false; }
    return hedefK;
  }

  // Tur başı bekleyişinin komutu. Elde bıçak ya da bomba varsa sağ tık da kapanır (dürbün için açık kalır). Ağ istemcisi de tahminde bunu kullanır.
  function donKomut(hedefK, k, silah) { const s = SIM.SILAHLAR[silah]; kisitla(hedefK, k, false); if (s.yakin || s.atma) hedefK.durbun = false; return hedefK; }

  // Uçan bombalar bir tik ilerler; patlayan, oyuncuları etkiler. Olay: { t: 'patla', silah, p, hasar: [2], kor: [2], olu: [2], no, kim: atan }.
  function bombaAdim(m, dt, E) {
    if (!m.W.cisim.length && !m.W.duman.length) return;
    const isle = m.evre === 'oyna', o = m.o;
    BOMBA.adim(m.W, m.KB, dt, (ne, c, hiz) => {
      if (ne === 'sek') { if (m.sek) m.sek(c, hiz); return; }
      const r = BOMBA.patlat(m.W, c, o, m.A, m.DA[0].kutular, isle), rak = 1 - c.kim;
      m.verilen[c.kim] += r.hasar[rak]; m.ist[c.kim].hasar += r.hasar[rak];   // kendine verdiği hasar sayılmaz
      if (r.hasar[rak] > 0) m.isabet[c.kim]++; if (r.olu[rak]) m.ist[c.kim].oldurme++;
      if (E) E.push({ t: 'patla', silah: c.silah, p: r.p, hasar: r.hasar, kor: r.kor, olu: r.olu, no: c.no, kim: c.kim });
    }, false);
  }

  function turBitir(m, kazanan, neden, E) {
    m.evre = 'ara'; m.sure = m.sc.araSure; m.turKazanan = kazanan; m.neden = neden;
    if (kazanan >= 0) for (let i = kazanan; i < m.n; i += 2) m.skor[i]++;   // kazanan: takım (1v1'de oyuncu). skor[i], i. oyuncunun takımının skorudur
    for (const d of m.DA) d.hedefler = [];   // tur bittikten sonra kimse hasar almaz
    if (E) E.push({ t: 'turBitti', kim: -1, kazanan, neden, skor: m.skor.slice(), verilen: m.verilen.slice(), isabet: m.isabet.slice(), can: m.o.map(q => q.can) });
  }

  // Bir tik. k: iki oyuncunun komutları. E: olayların eklendiği dizi; her olayda kim (0, 1; maç olaylarında -1) bulunur.
  function adim(m, k, dt, E) {
    if (m.evre === 'bitti') return;
    m.tik++;
    const don = m.evre === 'don', o = m.o, n = m.n, kk = [], once = [];
    for (let i = 0; i < n; i++) { kk[i] = don ? donKomut(m.kb[i], k[i], o[i].silah) : k[i]; m.e[i].length = 0; kutuGuncelle(m, i); }
    // Sıra her tikte değişir: önce hareket eden ya da ateş eden tarafın küçük üstünlüğü kimsede kalmaz.
    for (let j = 0; j < n; j++) { const i = (m.tik + j) % n; SIM.hareket(o[i], kk[i], dt, m.DH[i], m.A, m.e[i]); kutuGuncelle(m, i); }
    // Ateş: aynı tikte iki taraf da vurabilir. Bu tikte ölen oyuncunun o tikteki mermisi de sayılır.
    // Ağ oyunu için kanca: m.geri(i) verilmişse i'nin atışından hemen önce, m.ileri(i) hemen sonra çağrılır. Sunucu bununla
    // rakibi, ateş edenin ekranında göründüğü yere (geçmişteki yerine) alır, atıştan sonra geri koyar (gecikme telafisi).
    for (let i = 0; i < n; i++) once[i] = o[i].can;
    for (let j = 0; j < n; j++) {
      const i = (m.tik + j) % n, yeniOlu = !o[i].canli && once[i] > 0;
      if (yeniOlu) o[i].canli = true;
      if (m.geri) m.geri(i, kk[i]);
      let c = 0; for (let q = 0; q < n; q++) if (m.karsi(i, q)) c += o[q].can;
      SIM.silah(o[i], kk[i], dt, m.DA[i], m.A, m.e[i]);
      if (n > 2) { for (let q = 0; q < n; q++) if (m.karsi(i, q)) c -= o[q].can; m.verilen[i] += c; m.ist[i].hasar += c; }
      if (m.ileri) m.ileri(i);
      if (yeniOlu) o[i].canli = false;
    }
    if (n === 2) for (let i = 0; i < 2; i++) { const c = once[1 - i] - o[1 - i].can; m.verilen[i] += c; m.ist[i].hasar += c; }
    const serbest = m.kip !== 'tur', odul = serbest ? [] : null;
    const sayilir = m.evre === 'oyna';   // tur bittikten sonraki atışlar (kimse vurulamaz) isabet oranını bozmasın
    for (let i = 0; i < n; i++) {
      const L = m.e[i], S = m.ist[i];
      for (let j = 0; j < L.length; j++) {
        const e = L[j]; e.kim = i;
        if (e.t === 'ates' && sayilir) { S.atis++; if (e.hedef >= 0) { S.isabet++; m.isabet[i]++; if (e.bolge === 'kafa') S.kafa++; if (e.oldu) S.oldurme++; } }
        else if (e.t === 'bicak' && sayilir && e.hedef >= 0) { m.isabet[i]++; if (e.oldu) S.oldurme++; }   // bıçak isabet oranına girmez (mermi değil), turun isabet sayısına girer
        else if (e.t === 'firlat') BOMBA.ekle(m.W, e);
        if (E) E.push(e);
        if (serbest && (e.t === 'ates' || e.t === 'bicak')) { if (m.koru[i] > 0) { m.koru[i] = 0; hedefYaz(m); } if (sayilir && e.oldu && e.hedef >= 0) indirme(m, i, e, E, odul); }   // ateş eden korumasını yitirir
      }
    }
    if (serbest) { serbestAdim(m, dt, E, odul); return; }
    bombaAdim(m, dt, E);
    if (m.evre === 'don') {
      m.sure -= dt;
      if (m.sure <= 0) { m.evre = 'oyna'; m.sure = m.sc.turSure; if (E) E.push({ t: 'basla', kim: -1 }); }
    } else if (m.evre === 'oyna') {
      m.sure -= dt;
      const say = (f) => { let a = 0, b = 0; for (let i = 0; i < n; i++) if (i & 1) b += f(o[i]); else a += f(o[i]); return [a, b]; }, [a, b] = say(q => (q.canli ? 1 : 0));   // takımların ayakta kalanları
      if (!a || !b) turBitir(m, a ? 0 : b ? 1 : -1, a || b ? 'olum' : 'berabere', E);
      else if (m.sure <= 0) { m.sure = 0; const [x, y] = say(q => (q.canli ? q.can : 0)); turBitir(m, x > y ? 0 : y > x ? 1 : -1, x === y ? 'berabere' : 'sure', E); }
    } else if (m.evre === 'ara') {
      m.sure -= dt;
      if (m.sure <= 0) {
        const h = m.sc.hedef;
        if (h > 0 && (m.skor[0] >= h || m.skor[1] >= h)) {
          m.evre = 'bitti'; m.kazanan = m.skor[0] > m.skor[1] ? 0 : 1; m.sure = 0;
          if (E) E.push({ t: 'macBitti', kim: -1, kazanan: m.kazanan, skor: m.skor.slice() });
        } else { m.tur++; turBasla(m, E); }
      }
    }
  }

  return { DUZEN, SIRA, SINIF, VARSAYILAN, KIP, BASAMAK, yeni, adim, kisitla, donKomut, karsi, dogusYeri, dogusNoktalari };
});
