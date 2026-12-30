// Meydan: yetkili oda. Tek bir MAC maçını yürütür; istemcilerden yalnız komut alır, onlara anlık görüntü yollar. Saf mantıktır.
//
//   oda = ODA.yeni({ harita, A, secenek, anlikAdim, telafi, geriMs, ... })   seçenekler: aşağıda VARSAYILAN
//   oda.bagla(i, uc)                  i. oyuncuyu bir taşıma ucuna bağlar (tasima.js arayüzü). Yeniden çağrılırsa oyuncu yeni bağlantıyla sürer.
//   uc = oda.yerelBagla(i, gecikme)   odanın kendi sayfasındaki oyuncu. Dönen uç ISTEMCI.yeni'ye verilir. gecikme: tek yön ms, ya da 'oto' = adil gecikme:
//                                     oda, bu oyuncunun etkin gecikmesini ötekininkine eşitler. Sonradan oda.yerelGecikme(i, gecikme) ile değişir.
//   oda.adim()                        bir tik (1/128 sn); saati çağıran yürütür.  oda.ilerlet(dtSaniye) → biriken süre kadar tik atar, attığı tik sayısını döndürür.
//   oda.mac                           yetkili maç (MAC nesnesi).  oda.tik  tik sayacı
//   oda.durum(i)                      { bagli, ac, kayipKomut, birlesen, atilan, bozuk, derinlik, ping, jitter, etkin, gecikme }  ("etkin": ateş edenin gördüğü an ile sunucu anı arası, tik)
//
// Bir tikte oyuncu başına tek hareket adımı atılır; istemci ne kadar komut yollarsa yollasın hızlanamaz. Kuyruk uzarsa (duraklamadan sonra) fazla komutlar
// birleştirilir: hareketleri atlanır, basma anları (ateş, zıplama, silah...) korunur.
//
// Geri alma sınırı: istemcinin bildirdiği görüntü anı (gorT) olduğu gibi kabul edilmez. En çok, odanın o oyuncu için ölçtüğü ping + görüntü ara payı + komutun
// kuyrukta beklediği süre + geriPay kadar geriye gidilir (ayrıca hiçbir zaman geriMs'ten çok değil). Bilinen sınır: ping, istemcinin yolladığı onaylardan ölçülür;
// onaylarını sürekli geciktiren hileli bir istemci kendini uzakta gösterebilir, ama atıştan atışa an seçemez.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('../sim.js'), require('../mac.js'), require('./kodla.js'), require('./tasima.js'));
  else kok.ODA = kur(kok.SIM, kok.MAC, kok.KODLA, kok.TASIMA);
})(typeof self !== 'undefined' ? self : this, function (SIM, MAC, KODLA, TASIMA) {
  'use strict';

  const TIK = SIM.TIK, TIK_MS = TIK * 1000, GN = 256, GB = 6, GZ = 512, DURAK_MS = 250;   // GN: konum geçmişi (2 sn), GB: kayıt başına sayı, GZ: anlık görüntü yollama zamanları
  const VARSAYILAN = {
    anlikAdim: 1,        // kaç tikte bir anlık görüntü: 1 = 128/sn, 2 = 64/sn
    telafi: true,        // gecikme telafisi
    geriMs: 300,         // en çok geri alma (ms). İki arkadaşın maçı için geniş tutuldu: uzak ülkeler arasında gereken pay 250 ms dolayında ölçüldü
    geriPay: 8,          // ölçülen gecikmenin üstüne tanınan geri alma payı (tik; 8 = 62 ms: 30 kare/sn'de bir önceki karede görülene atış da sığar)
    sicrama: 8,          // komut sırası geçen sürenin açıklayamayacağı kadar atlarsa, ancak bu kadar tutarlı paket üst üste gelince kabul edilir
    sessizMs: 1000,      // bu süre hiç paket yollamayan oyuncuya olaylar yeniden yollanmaz (saklanır; ilk paketiyle sürer)
    beklet: true,        // her oyuncunun ilk komutu gelene kadar maç başlamaz
    tampon: 64,          // oyuncu başına en çok bekleyen komut; istemci bundan ilerideyse eskiler atılır
    fazla: 12,           // kuyruk bundan uzunsa birleştirme başlar
    yetisme: 4,          // bir tikte en çok tüketilen komut
    acMaks: 32,          // bu kadar tik üst üste komut gelmezse oyuncu durur (son komut sonsuza kadar tekrarlanmaz)
    bot: null,           // bot koltukları: { sıra numarası: (mac, sıra, öncekiTikinOlayları) => komut }. Botun bağlantısı yoktur; bakışını kendi çevirir, bugünü görür (geri alınmaz)
    olayMaks: 4000,      // onaylanmamış olay bu sayıyı geçerse bağlantı ölü sayılır
    saat: null           // ms saati (performance.now gibi); verilmezse tik sayacından
  };

  function oyuncuYeni(i) {
    return {
      i, uc: null, hat: null, istek: 0,
      kuyruk: new Array(128).fill(null), k: Object.assign(SIM.komut(), { yaw: 0, pitch: 0, aci: null, tur: 0, gorT: -1, varis: 0 }),
      gor: -1, jit: 0.3, pingN: 0, aday: 0, adayN: 0, sonZ: 0,   // gor: bu tikteki atışın geri alınacağı an (sınırlanmış); jit: ping oynaması (tik); aday: kabul edilmeyi bekleyen sıra
      basladi: false, son: 0, enYeni: 0, enYeniZ: 0, ustUste: 0, etkin: 0, etkinN: 0, ping: 0, ackTik: 0, ackOlay: 0, olayTaban: 0,
      ac: 0, kayipKomut: 0, birlesen: 0, atilan: 0, bozuk: 0,
      g: new Float64Array(GN * GB), eski: [0, 0, 0, 0, 0], geriAlindi: false
    };
  }

  function yeni(sec) {
    const S = Object.assign({}, VARSAYILAN, sec), m = MAC.yeni(S.harita, S.A, S.secenek), n = m.o.length;
    const P = m.o.map((_, i) => oyuncuYeni(i)), E = [], olaylar = [], komutlar = P.map(p => p.k), aciEski = P.map(() => null), yolZ = new Float64Array(GZ);
    const oda = { mac: m, tik: 0, bekliyor: true, sec: S };
    const botlar = P.map((_, i) => (S.bot && S.bot[i]) || null);
    let olayNo = 0, birikim = 0, sonAdimZ = 0, olcTik = 0;   // olcTik: oda en son durakladıktan sonraki ilk tik; daha eski onaylar ping ölçmez
    const saat = S.saat || (() => oda.tik * TIK_MS);

    // ---------- komut alma ----------
    function geldi(p, t) {
      const q = KODLA.komutOku(t);
      if (!q || q.ben !== p.i) { p.bozuk++; return; }
      const z = saat();
      if (q.sira > p.enYeni + S.tampon + 1.1 * Math.max(0, z - p.enYeniZ) / TIK_MS) {   // geçen sürede üretilemeyecek bir sıra: tek pakete inanılmaz, yoksa oyuncunun sonraki bütün komutları "eski" sayılırdı
        p.adayN = q.sira > p.aday && q.sira <= p.aday + S.tampon ? p.adayN + 1 : 1; p.aday = q.sira;
        if (p.adayN < S.sicrama) { p.bozuk++; return; }
      }
      p.sonZ = z;
      if (q.sira > p.enYeni) p.adayN = 0;
      if (q.sira > p.son + S.tampon) {   // istemci çok ileride (bağlantı koptu ya da oda durdu): aradakileri bekleme, eskileri at
        const y = q.sira - Math.min(q.komutlar.length, 3); p.atilan += y - p.son; p.son = y;
      }
      for (let j = 0; j < q.komutlar.length; j++) {
        const s = q.sira - j; if (s <= p.son) break;
        const e = p.kuyruk[s & 127]; if (e && e.sira === s) continue;
        const k = q.komutlar[j]; k.sira = s; k.varis = oda.tik - j; p.kuyruk[s & 127] = k;
      }
      if (q.sira > p.enYeni) { p.enYeni = q.sira; p.enYeniZ = z; }
      if (q.ackTik > p.ackTik && q.ackTik <= oda.tik) {
        p.ackTik = q.ackTik;
        if (oda.tik - q.ackTik < GZ && q.ackTik >= olcTik && z - sonAdimZ <= DURAK_MS) {
          const g = Math.max(0, z - yolZ[q.ackTik & (GZ - 1)] - q.ackBekle);
          if (p.pingN++) { p.jit += (Math.min(16, Math.abs(g - p.ping) / TIK_MS) - p.jit) * (p.pingN < 64 ? 0.05 : 0.02); p.ping += (g - p.ping) * 0.05; } else p.ping = g;
        }
      }
      const ack = q.ackOlay + p.olayTaban; if (ack > p.ackOlay && ack <= olayNo) p.ackOlay = ack;
    }

    // Bıçakta ve bombada sağ tık basılı tutulan bir tuştur (dürbünde tek basış): komut gelmeyince bırakılmış sayılmaz, yoksa bomba erken atılırdı.
    const tutmali = p => { const s = SIM.SILAHLAR[m.o[p.i].silah]; return !!(s.yakin || s.atma); };
    // Bunnyhop kuralında zıplama da basılı tutulan bir tuştur: gecikmiş komutun yerine sayılan komut onu bırakmaz, yoksa sekiş bir tik gecikir ve konuğun ekranı düzeltilirdi.
    const kenarsiz = (k, tut) => { k.atesBas = k.doldur = false; if (!(S.A && S.A.otoZipla > 0)) k.zipla = false; if (!tut) k.durbun = false; k.silah = -1; k.aci = null; return k; };

    // k komutunun görüntü anı bu tikten en çok kaç tik geride olabilir (ölçülen gecikmeye göre)
    const enGeri = (p, k) => p.ping / TIK_MS + S.anlikAdim + 2.2 * p.jit + (oda.tik - k.varis) + S.geriPay;
    const gorSinirla = (p, k) => (k.gorT >= 0 ? Math.max(k.gorT, oda.tik - enGeri(p, k)) : -1);

    // Bu tikin komutunu p.k içine koyar.
    function sec1(p) {
      const k = p.k, bekleyen = Math.max(0, p.enYeni - p.son), tut = tutmali(p);
      if (!bekleyen) {
        kenarsiz(k, tut);
        if (!p.basladi) return;
        p.ac++; p.ustUste++;
        if (p.ustUste > S.acMaks) { k.ileri = k.yan = 0; k.zipla = false; if (!m.o[p.i].pim) k.ates = k.durbun = false; }   // bağlantı kesikken pimi çekili bomba elde kalır
        else if (k.gorT >= 0) { k.gorT++; k.varis++; }   // görüntü zamanı da akar
        p.gor = gorSinirla(p, k);
        return;
      }
      p.basladi = true; p.ustUste = 0;
      let adet = bekleyen > S.fazla ? Math.min(S.yetisme, bekleyen - S.fazla + 1) : 1;
      p.birlesen += adet - 1;
      let zipla = false, atesBas = false, doldur = false, durbun = false, silah = -1, aci = null, gor = -1;
      for (; adet > 0; adet--) {
        const s = ++p.son, q = p.kuyruk[s & 127];
        if (q && q.sira === s) { Object.assign(k, q); p.kuyruk[s & 127] = null; }
        else { p.kayipKomut++; kenarsiz(k, tut); if (k.gorT >= 0) { k.gorT++; k.varis++; } }   // bütün kopyaları kaybolmuş: yerine bir önceki komut sayılır, sıra kaymaz
        if (k.atesBas) { atesBas = true; aci = k.aci || [k.yaw, k.pitch]; gor = gorSinirla(p, k); }   // birleştirmede tıklama kendi bakışıyla ve kendi görüntü anıyla kalır
        zipla = zipla || k.zipla; doldur = doldur || k.doldur; durbun = tut ? durbun || k.durbun : durbun !== k.durbun; if (k.silah >= 0) silah = k.silah;   // iki dürbün basışı birbirini götürür; basılı tutulan sağ tık (bıçak, bomba) birleşir
      }
      k.zipla = zipla; k.atesBas = atesBas; k.aci = aci; k.doldur = doldur; k.durbun = durbun; k.silah = silah;
      p.gor = atesBas ? gor : gorSinirla(p, k);
      const fark = Math.min(oda.tik - k.gorT, enGeri(p, k));
      if (k.gorT >= 0 && fark >= 0) { p.etkin += (fark - p.etkin) * (p.etkinN < 32 ? 1 / (p.etkinN + 1) : 1 / 32); p.etkinN++; }
    }

    // ---------- konum geçmişi ve gecikme telafisi ----------
    function kaydet() {
      const b = (oda.tik & (GN - 1)) * GB;
      for (let i = 0; i < n; i++) { const g = P[i].g, q = m.o[i]; g[b] = q.p[0]; g[b + 1] = q.p[1]; g[b + 2] = q.p[2]; g[b + 3] = q.comelT; g[b + 4] = m.tur; g[b + 5] = q.yaw; }
    }
    let kayitTik = -1;
    if (S.telafi) {
      const enCok = S.geriMs / TIK_MS;
      m.geri = i => {   // i ateş etmek üzere: ötekileri onun gördüğü yere al
        const g = P[i].gor;
        if (!(g >= 0)) return;
        if (kayitTik !== oda.tik) { kaydet(); kayitTik = oda.tik; }   // bu tikin konumları (hareket bitti)
        const T = oda.tik, z = Math.max(0, Math.min(T, Math.max(T - enCok, g)));
        // istemci iki anlık görüntü arasını doldurur; burada da aynı iki kare kullanılır
        const a = Math.floor(z / S.anlikAdim) * S.anlikAdim, b = Math.min(T, a + S.anlikAdim), f = b > a ? (z - a) / (b - a) : 0, x = (a & (GN - 1)) * GB, y = (b & (GN - 1)) * GB;
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          const q = m.o[j], G = P[j].g, e = P[j].eski;
          if (T - a >= GN || G[x + 4] !== m.tur || G[y + 4] !== m.tur) continue;   // geçen turdan kalma konum kullanılmaz
          e[0] = q.p[0]; e[1] = q.p[1]; e[2] = q.p[2]; e[3] = q.comelT; e[4] = q.yaw; P[j].geriAlindi = true;
          for (let c = 0; c < 3; c++) q.p[c] = G[x + c] + (G[y + c] - G[x + c]) * f;
          q.comelT = G[x + 3] + (G[y + 3] - G[x + 3]) * f;
          let d = G[y + 5] - G[x + 5]; d -= Math.round(d / 360) * 360; q.yaw = G[x + 5] + d * f;   // sırttan bıçak, ateş edenin gördüğü yöne göre
        }
      };
      m.ileri = () => {
        for (let j = 0; j < n; j++) if (P[j].geriAlindi) { const q = m.o[j], e = P[j].eski; q.p[0] = e[0]; q.p[1] = e[1]; q.p[2] = e[2]; q.comelT = e[3]; q.yaw = e[4]; P[j].geriAlindi = false; }
      };
    }

    // ---------- anlık görüntü ----------
    // Olay, onaylanana dek seyrekleşerek yeniden yollanır: ilk iki pakette, sonra 4 tik ara, sonra her 8 tikte.
    const ARA = [1, 4];
    const pak = { ben: 0, n, bekliyor: true, adim: S.anlikAdim, tik: 0, sonSira: 0, derinlik: 0, bekle: 0, mac: m, oz: null, uzak: [], olaylar: [] };
    function yolla(p) {
      pak.ben = p.i; pak.bekliyor = oda.bekliyor; pak.tik = oda.tik; pak.sonSira = p.son; pak.derinlik = Math.max(0, p.enYeni - p.son); pak.bekle = saat() - p.enYeniZ; pak.oz = m.o[p.i];
      pak.uzak.length = 0; for (let j = 0; j < n; j++) if (j !== p.i) pak.uzak.push({ no: j, o: m.o[j] });
      const L = pak.olaylar; L.length = 0;
      let bek = 0; const sessiz = saat() - p.sonZ > S.sessizMs;   // gizli sekme ya da kopuk ağ: onaylanmayan olaylar her pakette büyüyerek yeniden gitmesin
      for (let j = 0; j < olaylar.length; j++) {
        const e = olaylar[j]; if (e.no <= p.ackOlay) continue;
        bek++;
        if (!sessiz && e.z[p.i] <= oda.tik) L.push({ no: e.no - p.olayTaban, tik: e.tik, sira: e.e.kim === p.i ? e.sira : -1, e: e.e, ham: e });
      }
      const t = KODLA.anlikYaz(pak), g = KODLA.sigan();
      for (let j = 0; j < g; j++) { const e = L[j].ham, c = e.kac[p.i]++; e.z[p.i] = oda.tik + (c < ARA.length ? ARA[c] : 8); }
      p.uc.gonder(t);
      if (bek > S.olayMaks) p.uc.kapat();
    }

    // ---------- adil gecikme ----------
    function adilAyar() {
      if (oda.tik % 64) return;
      for (const p of P) {
        if (!p.hat || p.istek !== 'oto') continue;
        let en = -1; for (const q of P) if (q !== p && !q.hat && q.uc && q.etkinN > 64) en = Math.max(en, q.etkin);
        if (en < 0 || p.etkinN < 64) continue;
        const f = en - p.etkin; if (Math.abs(f) < 0.75) continue;
        hatAyarla(p, p.toplam + Math.max(-6, Math.min(12, Math.round(f * 0.7) || Math.sign(f))));
      }
    }
    function hatAyarla(p, toplam) { p.toplam = Math.max(0, Math.min(64, toplam)); p.hat.gecikme[0] = 1 + (p.toplam >> 1); p.hat.gecikme[1] = p.toplam - (p.toplam >> 1); }

    // ---------- tik ----------
    oda.adim = function () {
      oda.tik++;
      const z = saat(); if (z - sonAdimZ > DURAK_MS) olcTik = oda.tik; sonAdimZ = z;
      for (const p of P) if (p.hat) p.hat.islet(0);
      for (const p of P) if (!botlar[p.i]) sec1(p);
      if (oda.bekliyor && (!S.beklet || P.every(p => p.basladi || botlar[p.i]))) oda.bekliyor = false;
      if (!oda.bekliyor && m.evre !== 'bitti') {
        for (let i = 0; i < n; i++) {
          const k = P[i].k, q = m.o[i]; aciEski[i] = null;
          if (!P[i].basladi || k.tur !== (m.tur & 3)) continue;   // önceki turdan kalan komutun bakışı yeni doğuş yönünü bozmasın
          q.yaw = k.yaw; q.pitch = k.pitch;
          if (k.atesBas && k.aci) { aciEski[i] = k.aci; q.yaw = k.aci[0]; q.pitch = k.aci[1]; }   // tıklandığı andaki bakış (oyun.js tik() ile aynı)
        }
        for (let i = 0; i < n; i++) if (botlar[i]) komutlar[i] = botlar[i](m, i, E);
        E.length = 0;
        MAC.adim(m, komutlar, TIK, E);
        for (let i = 0; i < n; i++) { const a = aciEski[i], q = m.o[i]; if (a && q.yaw === a[0] && q.pitch === a[1]) { q.yaw = P[i].k.yaw; q.pitch = P[i].k.pitch; } }
        for (const e of E) olaylar.push({ no: ++olayNo, tik: oda.tik, sira: e.kim >= 0 ? P[e.kim].son : -1, e, z: P.map(() => 0), kac: P.map(() => 0) });
      }
      kaydet();
      if (oda.tik % S.anlikAdim === 0) {
        yolZ[oda.tik & (GZ - 1)] = saat();
        for (const p of P) if (p.uc) yolla(p);
        let en = olayNo; for (const p of P) if (p.uc) en = Math.min(en, p.ackOlay);
        let c = 0; while (c < olaylar.length && olaylar[c].no <= en) c++;
        if (c) olaylar.splice(0, c);
      }
      for (const p of P) if (p.hat) p.hat.islet(1);
      adilAyar();
    };
    oda.ilerlet = function (dt) {
      birikim += dt / TIK; let a = Math.floor(birikim); birikim -= a;
      a = Math.min(a, 64);   // sayfa yarım saniyeden uzun durduysa kalan süre silinir
      for (let i = 0; i < a; i++) oda.adim();
      return a;
    };

    // ---------- bağlantı ----------
    oda.bagla = function (i, uc) {
      const e = P[i], p = P[i] = oyuncuYeni(i);
      if (e.uc) { const u = e.uc; e.uc = null; u.mesaj = u.kapandi = null; u.kapat(); }
      p.g.set(e.g); komutlar[i] = p.k; p.uc = uc; p.olayTaban = p.ackOlay = olayNo; p.sonZ = p.enYeniZ = saat();
      uc.mesaj = t => geldi(p, t);
      uc.kapandi = () => { p.uc = null; p.hat = null; };
    };
    oda.yerelBagla = function (i, gecikme) {
      const h = TASIMA.gecikmeli(() => oda.tik);
      oda.bagla(i, h.b); P[i].hat = h; oda.yerelGecikme(i, gecikme);
      return h.a;
    };
    oda.yerelGecikme = function (i, gecikme) {
      const p = P[i]; if (!p.hat) return;
      p.istek = gecikme === undefined ? 'oto' : gecikme;
      hatAyarla(p, p.istek === 'oto' ? p.toplam || 0 : Math.round(p.istek * 2 / TIK_MS));
    };
    oda.durum = i => { const p = P[i]; return { bagli: !!p.uc, ac: p.ac, kayipKomut: p.kayipKomut, birlesen: p.birlesen, atilan: p.atilan, bozuk: p.bozuk, sonSira: p.son, derinlik: Math.max(0, p.enYeni - p.son), ping: p.ping, jitter: p.jit * TIK_MS, etkin: p.etkin, gecikme: p.hat ? p.toplam * TIK_MS / 2 : 0, bekleyenOlay: olayNo - p.ackOlay }; };
    oda.kapat = () => { for (const p of P) if (p.uc) p.uc.kapat(); };
    kaydet();
    return oda;
  }

  return { VARSAYILAN, yeni };
});
