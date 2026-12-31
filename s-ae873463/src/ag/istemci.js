// Meydan: ağ istemcisi. Kendi oyuncusunu tahmin eder, sunucuya göre düzeltir; rakibi geçmişten yumuşatarak gösterir. Saf mantıktır, çizim yapmaz.
//
//   c = ISTEMCI.yeni({ harita, A, ben, tasima, secenek, saat, yedek })
//        secenek: maçın seçenekleri (odayla aynı; yalnız turSure, hedef gibi bilgiler için).  saat: ms saati (performance.now gibi; verilmezse adimSayisi süreleri toplanır).
//        yedek: komut paketinin taşıdığı komut sayısı (3)
//   Her karede:  const L = c.adimSayisi(dtSaniye);  for (L kez) c.komut(k, yaw, pitch, atesAci, gorT);  sonra çizim.
//        adimSayisi  gelen süreye göre atılacak tik sayısı (bağlantı hazır değilken 0). Hızı ±%4 oynatarak sunucudaki komut kuyruğunu hedefte tutar.
//        komut       k: SIM.komut(). atesAci: tıklama anının [yaw, pitch]'i ya da null. gorT: oyuncunun tıklarken ekranda gördüğü karenin c.gorT değeri
//                    (verilmezse şimdiki; -1 = telafi istemiyorum). Bu tikin tahminini yapar ve paketi yollar.
//   c.hazir         ilk anlık görüntü geldi mi
//   c.ben           tahmin edilen kendi durumu (SIM oyuncusu).  c.duzeltme [x, y, z]: kameraya eklenecek, sönen düzeltme payı
//   c.bakisAl()     yeni tur başladıysa bir kez [yaw, pitch] (doğuş yönü; kamera buna çevrilmeli), yoksa null
//   c.rakip(i)      i. oyuncunun c.gorT anındaki durumu { p, v, yaw, pitch, comelT, comelik, yerde, canli, silah, durbun, doldur, cek, can } ya da null (aynı nesne yeniden kullanılır)
//   c.gorT          rakiplerin gösterildiği an (sunucu tiki, kesirli). Veri gelmezse son görüntüden en çok ENCOK_ILERI tik öteye gider ve orada durur;
//                   ev sahibi duraklayıp geri dönerse az geriye oturabilir
//   c.mac           aynalanmış maç: evre, sure, skor, tur, duzen, kazanan, turKazanan, neden, verilen, isabet, ist, o (o[ben] = c.ben, ötekiler son gelen durum)
//   c.mac.W         uçan bombalar ve sis (bkz. bomba.js): kendi attığımız hemen, rakibinki haberi gelince uçar; patlayış her zaman sunucudan gelir. c.mac.sek: sekme kancası
//   c.olaylar()     birikmiş olaylar. Her olayda: tahmin (true = bu istemcinin tahmini, false = sunucudan kesin) ve kesinlerde onceden
//                   (true = aynı olay daha önce tahmin olarak verildi; ses/iz ikinci kez çalınmamalı). Kesin olaylar tam bir kez ve sırayla gelir.
//   Komut yollanmayan sürede (gizli sekme) gelen görüntüler 100 ms'de bir onaylanır: son komut paketi yinelenir, oda komutu yeniden işlemez.
//   c.durum         { ping, jitter, kayip, derinlik, hedef, hiz, ara, bekleyen, duzeltmeSayi, enBuyukDuzeltme, bozuk, sonGelen }  ms: ping, jitter, ara, sonGelen; tik: derinlik, hedef
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('../sim.js'), require('../mac.js'), require('./kodla.js'), require('../bomba.js'));
  else kok.ISTEMCI = kur(kok.SIM, kok.MAC, kok.KODLA, kok.BOMBA);
})(typeof self !== 'undefined' ? self : this, function (SIM, MAC, KODLA, BOMBA) {
  'use strict';

  const TIK = SIM.TIK, TIK_MS = TIK * 1000, HN = 256, RN = 128, UZAK = -99999;
  const SONME = 0.07;         // düzeltme payının sönme süresi (sn)
  const ENCOK_PAY = 96;       // bundan büyük fark yumuşatılmaz (ışınlanma)
  const ENCOK_ILERI = 8;      // veri gelmezse rakip en çok bu kadar tik ileri taşınır (62 ms)
  const EN_HIZ = 0.04;
  const DURAK_MS = 24 * TIK_MS;   // görüntüler bu kadar kesilirse (ev sahibinin sayfası ya da ağ durdu) saat tahmini yeniden kurulur
  const TOPAR_MS = 100;           // duraklamadan sonra ölçüm süresi: birikmiş tikler art arda gelir, en az gecikmiş olan doğru saattir
  const ACK_MS = 100;

  function yeni(sec) {
    const ben = sec.ben, uc = sec.tasima, A = sec.A, yedek = Math.max(1, Math.min(KODLA.ENCOK_KOMUT, sec.yedek || 3));
    const m = MAC.yeni(sec.harita, A, sec.secenek), n = m.o.length, o = m.o[ben], kb = SIM.komut();
    m.DA[ben].hedefler = [];   // tahmin edilen atış kimseye hasar vermez; vuruşa sunucu karar verir
    const c = {
      hazir: false, ben: o, no: ben, duzeltme: [0, 0, 0], gorT: 0, alfa: 0, mac: m, sira: 0, sonTik: 0, ack: 0, kopuk: false,
      durum: { ping: 0, jitter: 0, kayip: 0, derinlik: 0, hedef: 2, hiz: 1, ara: 0, bekleyen: 0, duzeltmeSayi: 0, enBuyukDuzeltme: 0, bozuk: 0, sonGelen: 0, bombaDuzeltme: 0 }
    };
    const D = c.durum;
    let ic = 0; const saat = sec.saat || (() => ic);

    // ---------- komut halkası ----------
    const halka = [];
    for (let i = 0; i < HN; i++) halka.push({ sira: -1, k: Object.assign(SIM.komut(), { yaw: 0, pitch: 0, aci: null, tur: 0, gorT: -1 }), durum: SIM.oyuncu(0, 0, 0, 0), evre: 'don', sure: 0, z: 0, kay: 0, olay: [] });
    let evre = 'don', sure = 0, bekliyor = true;   // tahmin zaman çizgisinde maçın evresi
    const kuyrukO = [], E = [];

    function kutuKur(i) {
      const q = m.o[i], k = m.kutu[i], h = A.en / 2;
      if (!q.canli) { k.a[0] = k.a[1] = k.a[2] = UZAK; k.b[0] = k.b[1] = k.b[2] = UZAK + 1; return; }
      k.a[0] = q.p[0] - h; k.a[1] = q.p[1] - h; k.a[2] = q.p[2]; k.b[0] = q.p[0] + h; k.b[1] = q.p[1] + h; k.b[2] = q.p[2] + (q.comelik ? A.comelBoy : A.boy);
    }

    // Sunucunun bu oyuncu için bir tikte yaptığının aynısı (oda.js adim + mac.js adim)
    function birAdim(h) {
      E.length = 0;
      if (!bekliyor && evre !== 'bitti') {
        const k = h.k, don = evre === 'don'; let aci = null;
        if (k.tur === (m.tur & 3)) { o.yaw = k.yaw; o.pitch = k.pitch; if (k.atesBas && k.aci) { aci = k.aci; o.yaw = aci[0]; o.pitch = aci[1]; } }
        const kk = don ? MAC.donKomut(kb, k, o.silah) : k;
        SIM.hareket(o, kk, TIK, m.DH[ben], A, E);
        SIM.silah(o, kk, TIK, m.DA[ben], A, E);
        if (aci && o.yaw === aci[0] && o.pitch === aci[1]) { o.yaw = k.yaw; o.pitch = k.pitch; }
        if (don) { sure -= TIK; if (sure <= 0) { evre = 'oyna'; sure = m.sc.turSure; } }
      }
      KODLA.durumKopyala(h.durum, o); h.evre = evre; h.sure = sure;
    }

    const paket = { ben, sira: 0, komutlar: [], ackTik: 0, ackBekle: 0, ackOlay: 0 };
    let ackZ = 0, gonderZ = 0;
    function paketYolla(s) {
      paket.sira = s; paket.ackTik = c.sonTik; paket.ackBekle = saat() - ackZ; paket.ackOlay = olayBek - 1; gonderZ = saat();
      uc.gonder(KODLA.komutYaz(paket));
    }
    c.komut = function (k, yaw, pitch, atesAci, gorT) {
      if (!c.hazir) return false;
      const s = ++c.sira, h = halka[s & (HN - 1)], q = h.k;
      Object.assign(q, k); q.yaw = yaw; q.pitch = pitch; q.aci = atesAci || null; q.tur = m.tur; q.gorT = gorT === undefined ? c.gorT : gorT;
      KODLA.komutDuzelt(q);
      h.sira = s; h.z = saat(); h.kay = kayma;
      for (let i = 0; i < n; i++) if (i !== ben) kutuKur(i);
      birAdim(h);
      h.olay.length = 0;
      for (const e of E) { e.kim = ben; e.tahmin = true; e.sira = s; h.olay.push(e.t); kuyrukO.push(e); if (e.t === 'firlat') BOMBA.ekle(m.W, e, { tahmin: true, gec: Math.min(0.3, (D.ping + D.derinlik * TIK_MS + 8) / 1000) }); }
      bombaTik();
      const L = paket.komutlar; L.length = 0;
      for (let j = 0; j < yedek && s - j > 0 && (j === 0 || s - j > c.ack); j++) L.push(halka[(s - j) & (HN - 1)].k);
      paketYolla(s);
      return true;
    };

    // ---------- bombalar ----------
    // Uçuş burada hesaplanır (aynı ilk yer ve hız aynı yolu verir), patlayış sunucudan beklenir. Süresi dolup haberi gelmeyen cisim yerinde durur;
    // sunucunun hiç bilmediği bir atış (tahmin yanlışmış) ya da haberi kaybolan bir cisim bir süre sonra silinir.
    const sekti = (ne, x, hiz) => { if (ne === 'sek' && m.sek) m.sek(x, hiz); };
    function bombaTik() {
      const L = m.W.cisim; if (!L.length && !m.W.duman.length) return;
      BOMBA.adim(m.W, m.KB, TIK, sekti, true);
      for (let i = L.length - 1; i >= 0; i--) if (L[i].bek > 2 || (L[i].tahmin && L[i].t > 1.2)) L.splice(i, 1);
    }
    function bombaOlay(e) {
      const x = BOMBA.bul(m.W, e.kim, e.no);
      if (e.t === 'firlat') { if (!x) BOMBA.ekle(m.W, e); else { x.tahmin = false; if (BOMBA.duzelt(x, e, m.KB)) D.bombaDuzeltme++; } }
      else { if (x) m.W.cisim.splice(m.W.cisim.indexOf(x), 1); if (SIM.SILAHLAR[e.silah].atma.tur === 'duman') BOMBA.sisKoy(m.W, e.p, e.kim).t0 = e.tik; }   // t0: sunucuda açıldığı tik
    }

    // ---------- düzeltme ----------
    function duzelt(s, sicra) {
      const pay = c.duzeltme, gx = o.p[0] + pay[0], gy = o.p[1] + pay[1], gz = o.p[2] + pay[2], ack = Math.min(s.sonSira, c.sira), h = halka[ack & (HN - 1)];
      const ayni = h.sira === ack && s.mac.evre !== 'bitti' && !s.bekliyor && !bekliyor && !sicra && (h.evre === 'don') === (s.mac.evre === 'don') && (s.mac.evre !== 'don' || h.sure === s.mac.sure) && KODLA.durumEsit(h.durum, s.oz);
      c.ack = ack;
      if (ayni) return;
      KODLA.durumKopyala(o, s.oz); evre = s.mac.evre; sure = s.mac.sure; bekliyor = s.bekliyor;
      for (let i = 0; i < n; i++) if (i !== ben) kutuKur(i);
      for (let j = Math.max(ack + 1, c.sira - HN + 1); j <= c.sira; j++) birAdim(halka[j & (HN - 1)]);
      const x = gx - o.p[0], y = gy - o.p[1], z = gz - o.p[2], b = Math.hypot(x, y, z);
      if (sicra || b > ENCOK_PAY || b < 1e-6) { pay[0] = pay[1] = pay[2] = 0; if (sicra) return; }
      else { pay[0] = x; pay[1] = y; pay[2] = z; }
      const f = Math.hypot(h.durum.p[0] - s.oz.p[0], h.durum.p[1] - s.oz.p[1]);
      if (b >= 1e-6 && f > 0) { D.duzeltmeSayi++; if (b > D.enBuyukDuzeltme) D.enBuyukDuzeltme = b; }
    }

    // ---------- olaylar ----------
    let olayBek = 1; const erken = new Map();   // olayBek: sıradaki beklenen olay numarası
    function olayIsle(q) {
      if (q.no < olayBek || erken.has(q.no) || q.no > olayBek + 8192) return;
      erken.set(q.no, q);
      while (erken.has(olayBek)) { const x = erken.get(olayBek); erken.delete(olayBek++); kesin(x); }
    }
    let sayilir = false;   // MAC.adim gibi: yalnız 'oyna' evresindeki atışlar istatistiğe girer
    function kesin(q) {
      const e = q.e; e.tahmin = false; e.tik = q.tik; e.sira = q.sira; e.onceden = false;
      if (q.sira >= 0) { const h = halka[q.sira & (HN - 1)]; e.onceden = h.sira === q.sira && h.olay.indexOf(e.t) >= 0; }
      const S = m.ist[e.kim];
      if (e.t === 'basla') sayilir = true;
      else if (e.t === 'firlat') bombaOlay(e);
      else if (e.t === 'tur') { sayilir = false; BOMBA.temizle(m.W); for (let i = 0; i < n; i++) m.verilen[i] = m.isabet[i] = 0; }
      else if (e.t === 'turBitti') { sayilir = false; for (let i = 0; i < n; i++) { m.verilen[i] = e.verilen[i]; m.isabet[i] = e.isabet[i]; m.ist[i].hasar += e.verilen[i]; } }
      else if (S && sayilir && (e.t === 'ates' || e.t === 'bicak')) {
        if (e.t === 'ates') S.atis++;
        if (e.hedef >= 0) { m.isabet[e.kim]++; if (e.t === 'ates') { S.isabet++; if (e.bolge === 'kafa') S.kafa++; } if (e.oldu) S.oldurme++; }
      } else if (e.t === 'patla') {
        bombaOlay(e); const r = 1 - e.kim; if (S && sayilir && e.hasar[r] > 0) { m.isabet[e.kim]++; if (e.olu[r]) S.oldurme++; }
      }
      kuyrukO.push(e);
    }
    c.olaylar = () => kuyrukO.splice(0, kuyrukO.length);

    // ---------- anlık görüntü ----------
    const uzakH = m.o.map(() => new Array(RN).fill(null));   // rakip durumları, sunucu tikine göre
    let turSon = -1, bakis = null, kayit = 0, kayma = 0, taban = 0, olcum = 0, sap = 0.3, ofs = 0, jit = 0.3, rttSira = 0, gelen = 0, beklenen = 0, araAdim = 1, toparZ = -1;   // toparZ: duraklama sonrası ölçümün bitişi, -1 = yok
    uc.mesaj = function (t) {
      const s = KODLA.anlikOku(t);
      if (!s || s.ben !== ben || s.n !== n) { D.bozuk++; return; }
      const z = saat();
      if (c.hazir && s.tik > c.sonTik + 128 * 600) { D.bozuk++; return; }
      for (const e of s.olaylar) olayIsle(e);
      araAdim = s.adim;
      if (s.tik > c.sonTik - RN) for (const u of s.uzak) { u.tik = s.tik; u.tur = s.mac.tur; const H = uzakH[u.no], g = H[s.tik & (RN - 1)]; if (!g || g.tik < s.tik) { H[s.tik & (RN - 1)] = u; if (c.hazir) gelen += u === s.uzak[0] ? 1 : 0; } }

      // sunucu saati tahmini: gelen tik ile yerel saat arasındaki fark ve oynaması (eski paketler de ölçümdür)
      const f = s.tik - z / TIK_MS;
      if (!c.hazir) { ofs = f; }
      else if (s.tik > c.sonTik && z - ackZ > DURAK_MS) { ofs = f; toparZ = z + TOPAR_MS; kayit = 0; }
      else if (z <= toparZ) { if (f > ofs) ofs = f; }
      else { const d = f - ofs, y = kayit < 64 ? 0.05 : 0.02; if (Math.abs(d) > 64) { ofs = f; } else { ofs += d * y; jit += (Math.min(16, Math.abs(d)) - jit) * y; } kayit++; }
      if (c.hazir && s.tik <= c.sonTik) return;   // sırası bozulmuş eski görüntü: yalnız olayları ve ara kareleri işe yarar
      if (c.hazir) {
        beklenen += (s.tik - c.sonTik) / s.adim;
        if (beklenen >= 128) { const k = Math.max(0, 1 - gelen / beklenen); D.kayip += (k - D.kayip) * 0.3; beklenen = gelen = 0; }
      }

      // gidiş dönüş süresi ve sunucudaki kuyruk
      const en = s.sonSira + s.derinlik, h = halka[en & (HN - 1)];
      if (en > 0 && h.sira === en) {
        if (en > rttSira) { rttSira = en; const g = Math.max(0, z - h.z - s.bekle), ilk = D.ping === 0; D.ping = ilk ? g : D.ping + (g - D.ping) * 0.05; }
        // Kuyruğun, bizim şimdiye dek yaptığımız hız ayarından arındırılmış hali: yoldaki komutların etkisi iki kez sayılmaz, bu yüzden salınım olmaz
        const x = s.derinlik - h.kay, d = x - taban;
        if (!olcum || Math.abs(d) > 10) { taban = x; olcum = Math.max(1, olcum); }
        else { const y = olcum < 24 ? 1 / (olcum + 1) : 0.04; taban += d * y; sap += (Math.abs(d) - sap) * 0.015; olcum++; }
        D.hedef = Math.max(2, Math.min(10, 1.5 + 2.2 * sap));
      }
      D.derinlik = s.derinlik; c.sonTik = s.tik; ackZ = z;
      for (const d of m.W.duman) if (d.t0 >= 0) d.t = Math.max(d.t, (s.tik - d.t0) * TIK);   // sis en az sunucudaki kadar yaşlıdır (sayfa takılıp süre atlarsa bizde uzun kalmasın)

      const q = s.mac, yeniTur = q.tur !== turSon;
      m.evre = q.evre; m.sure = q.sure; m.tur = q.tur; m.duzen = q.duzen; m.kazanan = q.kazanan; m.turKazanan = q.turKazanan; m.neden = q.neden; m.tik = s.tik;
      for (let i = 0; i < n; i++) m.skor[i] = q.skor[i];
      for (const u of s.uzak) {
        const r = m.o[u.no];
        for (let i = 0; i < 3; i++) { r.p[i] = u.p[i]; r.v[i] = u.v[i]; }
        r.yaw = u.yaw; r.pitch = u.pitch; r.comelT = u.comelT; r.comelik = u.comelik; r.yerde = u.yerde; r.canli = u.canli; r.yuru = u.yuru; r.kask = u.kask; r.can = u.can; r.silah = u.silah; r.durbun = u.durbun; r.pim = u.pim; r.doldur = u.doldur; r.cek = u.cek;
      }
      if (yeniTur) { turSon = q.tur; bakis = [s.oz.yaw, s.oz.pitch]; }
      duzelt(s, yeniTur);
      if (!c.hazir) { c.hazir = true; birikim = D.hedef; gorAyar(0, true); gonderZ = z; }
      else if (z - gonderZ > ACK_MS) { paket.komutlar.length = 0; paket.komutlar.push(halka[c.sira & (HN - 1)].k); paketYolla(c.sira); }
    };
    c.bakisAl = () => { const b = bakis; bakis = null; return b; };

    // ---------- tik saati ----------
    let birikim = 0;
    c.adimSayisi = function (dt) {
      ic += dt * 1000;
      const y = Math.exp(-dt / SONME); c.duzeltme[0] *= y; c.duzeltme[1] *= y; c.duzeltme[2] *= y;
      if (!c.hazir) return 0;
      D.sonGelen = saat() - ackZ; c.kopuk = D.sonGelen > 1000;
      gorAyar(dt, false);
      const ham = dt / TIK;
      let ek = 0;
      if (olcum >= 8) {
        const f = D.hedef - (taban + kayma);
        D.hiz = 1 + Math.max(-EN_HIZ, Math.min(EN_HIZ, Math.abs(f) < 0.25 ? 0 : f * 0.015));
        ek = ham * (D.hiz - 1);
        if (Math.abs(f) > 6) ek = Math.max(-16, Math.min(16, f));   // çok uzakta: beklemeden tek seferde
      }
      birikim += ham + ek; kayma += ek;
      let a = Math.max(0, Math.floor(birikim));
      birikim -= a;
      const enCok = Math.max(8, Math.ceil(D.hedef) + 4);
      if (a > enCok) {   // sayfa takıldı: geçen süre atlanır. Sunucudaki kuyruk en çok boşalmış olur, eksiye düşmez.
        const kuy = Math.max(0, taban + kayma); kayma += Math.max(0, kuy - (a - enCok)) - kuy; a = enCok;
      }
      D.bekleyen = c.sira - c.ack; c.alfa = birikim;   // alfa: son tikten bu yana geçen tik kesri (çizimde ara değer için)
      return a;
    };

    // ---------- rakibin gösterildiği an ----------
    function gorAyar(dt, ilk) {
      const ara = araAdim + 0.3 + 2.2 * jit, hedefT = saat() / TIK_MS + ofs - ara;
      D.jitter = jit * TIK_MS; D.ara = ara * TIK_MS;
      const ham = dt / TIK, f = hedefT - c.gorT - ham;
      const topar = toparZ >= 0, bitti = topar && saat() > toparZ;
      if (bitti) toparZ = -1;
      if (ilk || bitti || (!topar && Math.abs(f) > 24)) c.gorT = Math.max(0, hedefT);   // duraklama dışında geriye gitmez, yalnız yavaşlar
      else if (topar) c.gorT = Math.max(c.gorT, hedefT);
      else c.gorT += ham * (1 + Math.max(-0.08, Math.min(0.08, f * 0.02)));
      if (!ilk) c.gorT = Math.min(c.gorT, c.sonTik + ENCOK_ILERI);   // rakip bundan öteye çizilmez; saat akmayı sürdürse gorT sunucunun önüne geçer, telafi kaybolurdu
    }

    const cik = m.o.map(() => ({ p: [0, 0, 0], v: [0, 0, 0], yaw: 0, pitch: 0, comelT: 0, comelik: false, yerde: false, canli: false, yuru: false, silah: 0, durbun: 0, pim: 0, doldur: 0, cek: 0, can: 0 }));
    c.rakip = function (i) {
      const H = uzakH[i], T = c.gorT, son = c.sonTik;
      if (!c.hazir || i === ben) return null;
      let a = null, b = null;
      const t0 = Math.floor(T);
      for (let t = Math.min(t0, son); t > son - RN && t >= 0; t--) { const g = H[t & (RN - 1)]; if (g && g.tik === t) { a = g; break; } }
      for (let t = t0 + 1; t <= son; t++) { const g = H[t & (RN - 1)]; if (g && g.tik === t) { b = g; break; } }
      if (!a) a = b; if (!a) return null;
      if (b && b.tur !== a.tur) b = null;
      const r = cik[i];
      r.yaw = a.yaw; r.pitch = a.pitch; r.comelT = a.comelT; r.comelik = a.comelik; r.yerde = a.yerde; r.canli = a.canli; r.yuru = a.yuru; r.silah = a.silah; r.durbun = a.durbun; r.pim = a.pim; r.doldur = a.doldur; r.cek = a.cek; r.can = a.can;
      if (b && b !== a) {
        const f = Math.max(0, Math.min(1, (T - a.tik) / (b.tik - a.tik)));
        for (let j = 0; j < 3; j++) { r.p[j] = a.p[j] + (b.p[j] - a.p[j]) * f; r.v[j] = a.v[j] + (b.v[j] - a.v[j]) * f; }
        let d = b.yaw - a.yaw; d -= Math.round(d / 360) * 360;
        r.yaw += d * f; r.pitch += (b.pitch - a.pitch) * f; r.comelT += (b.comelT - a.comelT) * f;
      } else {   // yeni veri yok: kısa süre son hızıyla sürer (dikeyde taşınmaz)
        const g = a.canli && a.tur === m.tur && a.tik === son ? Math.max(0, Math.min(ENCOK_ILERI, T - a.tik)) * TIK : 0;
        for (let j = 0; j < 3; j++) { r.v[j] = a.v[j]; r.p[j] = a.p[j] + (j < 2 ? a.v[j] * g : 0); }
      }
      return r;
    };
    c.kapat = () => uc.kapat();
    return c;
  }

  return { yeni };
});
