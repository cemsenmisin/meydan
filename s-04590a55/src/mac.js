// Meydan: maç mantığı (1v1 ve 2v2). Turlar, skor, doğuş yerleri, silah düzeni. Saf mantıktır: tarayıcıya dokunmaz, Node'da da çalışır.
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
    karisik: { ad: 'Karışık (her tur değişir)', silah: null }
  };
  const SIRA = ['tufek', 'hafif', 'nisanci', 'tabanca'];
  // Sınıf → o sınıftaki silahların sıra numaraları (sim.js'teki sıraya göre)
  const SINIF = {};
  SIM.SILAHLAR.forEach((w, i) => { (SINIF[w.sinif] = SINIF[w.sinif] || []).push(i); });
  // secim: iki oyuncunun silah seçimi, { tufek: no, tabanca: no }; 'rastgele' = her tur rastgele; verilmezse sınıfın ilk silahı.
  // oyuncu: 2 (1v1) ya da 4 (2v2). Takım, sıra numarasının son bitidir: 0 ve 2 bir takım, 1 ve 3 öbür takım. 2v2'de bomba yoktur, takım arkadaşının içinden geçilir, dost ateşi yoktur.
  // bomba: herkes her tur birer ışık, sis ve el bombası alır (silah listesinin sonunda, dördüncü yuva).
  const VARSAYILAN = { hedef: 9, duzen: 'tufek', donSure: 3, turSure: 75, araSure: 3.5, tohum: 1, secim: null, bomba: true, oyuncu: 2 };
  const UZAK = -99999;

  function karistir(x) { x = Math.imul(x ^ (x >>> 16), 0x85EBCA6B); x = Math.imul(x ^ (x >>> 13), 0xC2B2AE35); return (x ^ (x >>> 16)) >>> 0; }

  function kutuGuncelle(m, i) {
    const o = m.o[i], k = m.kutu[i], h = m.A.en / 2;
    if (!o.canli) { k.a[0] = k.a[1] = k.a[2] = UZAK; k.b[0] = k.b[1] = k.b[2] = UZAK + 1; return; }
    k.a[0] = o.p[0] - h; k.a[1] = o.p[1] - h; k.a[2] = o.p[2];
    k.b[0] = o.p[0] + h; k.b[1] = o.p[1] + h; k.b[2] = o.p[2] + (o.comelik ? m.A.comelBoy : m.A.boy);
  }

  const YOK = { canli: false, p: [UZAK, UZAK, UZAK] };   // dört kişilik hedef listesinde takım arkadaşının (ve kendinin) yeri: vurulamaz
  const karsi = (i, j) => ((i ^ j) & 1) === 1;
  // Atış hedefleri. 1v1: tek kişilik liste. 2v2: dört yuva; böylece olaylardaki e.hedef vurulanın sıra numarasıdır.
  const hedefler = (m, i) => (m.n === 2 ? [m.o[1 - i]] : m.o.map((q, j) => (karsi(i, j) ? q : YOK)));
  // Doğuş: 2v2'de ikinci oyuncu, birincinin soluna 72 birim ötede başlar (beş arenada da sığar; test/mac.test.js denetler).
  function dogusYeri(g, yuva) { const a = (g.yaw + 90) * Math.PI / 180, u = yuva * 72; return [g.p[0] + u * Math.cos(a), g.p[1] + u * Math.sin(a), g.p[2]]; }

  function silahSec(m, i, sinif, n) {
    const L = SINIF[sinif], t = m.sc.secim && m.sc.secim[i];
    if (L.length === 1 || !t) return L[0];
    if (t === 'rastgele') return L[karistir(m.sc.tohum * 131 + m.tur * 17 + i * 7919 + n * 31 + 3) % L.length];
    return L.indexOf(t[sinif]) >= 0 ? t[sinif] : L[0];
  }

  function turBasla(m, E) {
    const sc = m.sc;
    m.duzen = sc.duzen === 'karisik' ? SIRA[karistir(sc.tohum * 31 + m.tur * 7 + 5) % SIRA.length] : sc.duzen;
    const siniflar = DUZEN[m.duzen].silah;
    BOMBA.temizle(m.W);
    for (let i = 0; i < m.n; i++) {
      const g = m.harita.dogus[((i & 1) + m.tur) % 2], y = i > 1 ? dogusYeri(g, i >> 1) : g.p;   // her tur taraf değişir
      Object.assign(m.o[i], SIM.oyuncu(y[0], y[1], y[2], g.yaw));
      const silahlar = siniflar.map((ad, n) => silahSec(m, i, ad, n)); if (sc.bomba) silahlar.push(...SINIF.bomba);
      m.o[i].elde = silahlar; m.o[i].silah = silahlar[0];
      m.o[i].tohum = karistir(sc.tohum * 7919 + m.tur * 104729 + i * 15485863 + 1) | 1;
      m.verilen[i] = 0; m.isabet[i] = 0;
      kutuGuncelle(m, i);
    }
    for (let i = 0; i < m.n; i++) m.DA[i].hedefler = hedefler(m, i);
    m.evre = 'don'; m.sure = sc.donSure; m.turKazanan = -1; m.neden = '';
    if (E) E.push({ t: 'tur', kim: -1, n: m.tur + 1, duzen: m.duzen });
  }

  // harita: { kutular, dogus: [iki doğuş] }.  A: hareket ayarları.  secenek: { hedef (kazanmak için tur; 0 = sınırsız), duzen, donSure, turSure, araSure, tohum, bomba }
  function yeni(harita, A, secenek) {
    const sc = Object.assign({}, VARSAYILAN, secenek || {});
    if (!DUZEN[sc.duzen]) sc.duzen = 'tufek';
    const n = sc.oyuncu === 4 ? 4 : 2, her = f => Array.from({ length: n }, (_, i) => f(i)); if (n === 4) sc.bomba = false;
    const K = harita.kutular, kutu = her(() => ({ a: [0, 0, 0], b: [0, 0, 0] }));
    const m = {
      harita, A, sc, n, o: her(() => SIM.oyuncu(0, 0, 0, 0)), kutu,
      skor: her(() => 0), tur: 0, evre: 'don', sure: 0, tik: 0, kazanan: -1, turKazanan: -1, neden: '', duzen: sc.duzen,
      verilen: her(() => 0), isabet: her(() => 0),                      // bu turda verilen hasar ve isabet sayısı
      ist: her(() => ({ atis: 0, isabet: 0, kafa: 0, oldurme: 0, hasar: 0 })),
      DH: her(i => ({ kutular: K.concat(kutu.filter((_, j) => karsi(i, j))), hedefler: [] })),   // hareket dünyası: rakibin gövdesi engeldir
      DA: her(() => ({ kutular: K, hedefler: [] })),                                      // atış dünyası: rakip hedeftir
      e: her(() => []), kb: her(() => SIM.komut()),
      W: BOMBA.dunya(), KB: BOMBA.duvarlar(harita), sek: null,   // uçan bombalar ve sis; uçuşta çarpılan kutular; sek(c, hız): sekme sesi için kanca
      geri: null, ileri: null                                 // ağ oyununda gecikme telafisi kancaları (bkz. adim)
    };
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
      let c = 0; for (let q = 0; q < n; q++) if (karsi(i, q)) c += o[q].can;
      SIM.silah(o[i], kk[i], dt, m.DA[i], m.A, m.e[i]);
      if (n > 2) { for (let q = 0; q < n; q++) if (karsi(i, q)) c -= o[q].can; m.verilen[i] += c; m.ist[i].hasar += c; }
      if (m.ileri) m.ileri(i);
      if (yeniOlu) o[i].canli = false;
    }
    if (n === 2) for (let i = 0; i < 2; i++) { const c = once[1 - i] - o[1 - i].can; m.verilen[i] += c; m.ist[i].hasar += c; }
    const sayilir = m.evre === 'oyna';   // tur bittikten sonraki atışlar (kimse vurulamaz) isabet oranını bozmasın
    for (let i = 0; i < n; i++) {
      const L = m.e[i], S = m.ist[i];
      for (let j = 0; j < L.length; j++) {
        const e = L[j]; e.kim = i;
        if (e.t === 'ates' && sayilir) { S.atis++; if (e.hedef >= 0) { S.isabet++; m.isabet[i]++; if (e.bolge === 'kafa') S.kafa++; if (e.oldu) S.oldurme++; } }
        else if (e.t === 'bicak' && sayilir && e.hedef >= 0) { m.isabet[i]++; if (e.oldu) S.oldurme++; }   // bıçak isabet oranına girmez (mermi değil), turun isabet sayısına girer
        else if (e.t === 'firlat') BOMBA.ekle(m.W, e);
        if (E) E.push(e);
      }
    }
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

  return { DUZEN, SIRA, SINIF, VARSAYILAN, yeni, adim, kisitla, donKomut, karsi, dogusYeri };
});
