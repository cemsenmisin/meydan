// Meydan: benzetim çekirdeği. Ekrandan ve tarayıcıdan bağımsızdır; Node'da da çalışır (test/sim.test.js).
// Birimler: uzunluk "birim" (oyuncu 72 birim boyunda, 32 birim eninde), süre saniye, açı derece.
// Eksenler: x doğu, y kuzey, z yukarı. yaw 0 = +x yönü, artınca sola döner. pitch artınca yukarı bakar.
// Oyuncunun konumu (o.p) ayaklarının ortasıdır. Çarpışma kutusu dönmez (eksenlere paralel kalır).
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur();
  else kok.SIM = kur();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TIK = 1 / 128, DER = Math.PI / 180, EPS = 0.03125;

  // Hareket ayarları. Oyun içindeki panel bunların bir kopyasını değiştirir.
  const AYAR = {
    yercekimi: 800,     // birim/sn²
    surtunme: 5.2,      // yerde hız kaybı katsayısı
    durmaHizi: 80,      // bu hızın altında sürtünme sabit kalır; ani duruşu bu sağlar
    ivme: 5.5,          // yerde hızlanma
    havaIvme: 12,       // havada hızlanma
    havaTavan: 30,      // havada tuşla kazanılabilen hızın sınırı; hava kontrolü buradan gelir
    kosu: 250,          // temel koşu hızı; her silah bunun bir payını verir
    yuruCarpan: 0.52,   // sessiz yürüme
    comelCarpan: 0.34,  // çömelerek yürüme
    ziplamaBoyu: 57,    // zıplama hızının karşılığı olan yükseklik (hız = karekök(2 x yerçekimi x bu)). Ayakta zıplamada ilk tikte fazladan
                        // yarım tik yerçekimi uygulandığı için (kaynak motorundaki sıra) ayak 55,8 birim çıkar; çömelikken 57.
    basamak: 18,        // zıplamadan çıkılabilen en yüksek basamak
    bhopSinir: 1.1,     // zıplama anında yatay hız, silah hızının bu katını geçemez; 0 = sınır yok
    // Yorgunluk (CS:GO'daki dayanıklılık, 0..yorgunEn): zıplayınca ve yere inince artar, saniyede yorgunGeri kadar azalır.
    // Yerdeki hız sınırı (1 - yorgun/100) karesiyle, zıplama hızı (1 - yorgun/100) ile çarpılır.
    yorgunEn: 80, yorgunZipla: 0.08, yorgunInis: 0.05, yorgunGeri: 60,   // zıplama bedeli x zıplama hızı; iniş bedeli x düşüş hızı
    ivmeSilah: 1,       // 1: yerdeki ivme eldeki silahın hızıyla ölçülür (ağır silahla hızlanmak daha uzun sürer); 0: kapalı
    havaYukari: 0.25,   // yavaşça yükselirken (dikey hız 0 ile havaYukariHiz arası) hava ivmesinin kalan payı
    havaYukariHiz: 140, // bu dikey hızın üstünde yere basılmaz; altında, ayağın altı doluysa yükselirken de basılır
    boy: 72, comelBoy: 54, goz: 64, comelGoz: 46, en: 32,
    comelHiz: 8,        // çömelme hızı: saniyede bu kadar tam çömelme (8 = 0,125 saniye)
    comelCeza: 2,       // her çömelişte çömelme hızından düşen miktar (art arda çömelme yavaşlar)
    comelGeri: 3,       // çömelme hızının saniyede toparlanması
    comelEnAz: 1.5,     // çömelme hızının inebileceği en düşük değer
    comelArasi: 0.4,    // iki çömeliş arasındaki en kısa süre (saniye)
    havaComel: 9,       // havada çömelince ayağın yükseldiği miktar
    gorusHiz: 150,      // basamakta kameranın toparlanma hızı (birim/saniye, doğrusal)
    sekmeOlcek: 1,      // sekme desenlerinin genel çarpanı
    goruntuPayi: 0.45,  // sekmenin ne kadarı kamerada görünür (mermi nişangâhın gösterdiği yerin üstüne gider)
    darbeSure: 0.5,     // vurulunca gelen yavaşlamanın tamamen geçme süresi
    yerKirp: 1,         // 1: yere inince silah hızını aşan hız anında kırpılır; 0: yalnız sürtünmeyle azalır (vurulunca yine kırpılır)
    duvarKes: 0,        // 1: havada değdiği duvar boyunca yalnız o yöne basılan pay hız katar; hızda sınır yokken duvara yaslanıp fare oynatmadan hızlanmayı önler
    otoZipla: 0         // 1: zıplama tuşu basılı tutulunca yere değer değmez yeniden zıplanır (tuşu yorumlayan girdi katmanıdır)
  };

  // Zıplama kuralı (maç ayarı). klasik: yarışma kuralı; her zıplayışta hız silah hızının 1,1 katına kırpılır, art arda zıplamak yorar.
  // serbest (bunnyhop): sınır ve yorgunluk yoktur. Havada yana basıp fareyi aynı yana çeviren her sekişte hızlanır. Havada ivmenin tavanı (havaTavan)
  // değişmez; havaIvme yükseldiği için fare hızlı çevrilince de tavana ulaşılır. Her isabet hızı havada da kırar (silahın darbe payı kadar).
  const ZIPLA = {
    serbest: { ad: 'Bunnyhop', ek: { bhopSinir: 0, yorgunInis: 0, yorgunZipla: 0, havaIvme: 30, yerKirp: 0, duvarKes: 1, otoZipla: 1 } },
    klasik: { ad: 'Klasik', ek: {} }
  };
  // A: hazır ayar nesnesi (yerinde değişir). Sıra: temel ayarlar, zıplama kuralı, panelden değiştirilenler.
  function ayarKur(A, zipla, panel) { return Object.assign(A, AYAR, (ZIPLA[zipla] || ZIPLA.klasik).ek, panel); }

  // Silahlar. Adlar, görünüş, sesler ve sekme desenleri bu oyuna aittir. Hasar, zırh delme, atış hızı, hız ve isabet sayıları
  // türün bilinen düello dengesine (CS:GO'nun yayımlanmış silah değerlerine) göre seçildi; kaynaklar PLAN.md'de.
  //   sinif: tur başında verilen silah sınıfı.  yuva: tuş (1 ana silah, 2 tabanca, 3 bıçak).
  //   hizPay: bu silah eldeyken koşu hızının payı.  darbe: vurduğu oyuncuyu yavaşlatma oranı (0..1).
  //   hasar: zırhsız göğse verilen hasar; kafa, karin, bacak çarpanlardır; dusus her 500 birimde hasarın kalan payıdır.
  //   zirh: zırh delme oranı (0..2). Zırhlı bölgede cana hasarın zirh / 2 kadarı geçer; kalanın yarısı zırhı yıpratır.
  //   sapma (binde bir: 1 = 1000 birim uzakta 1 birimlik yarıçap; 17,45 = 1 derece):
  //     yay her mermide sabit dağılma, comel/dur duruşun tabanı, kos tam koşuda eklenen,
  //     hava havada zıplama hızıyla yükselirken ya da düşerken eklenen (tepe noktasında havaTepe'ye iner), havaIlk zıpladığı anda cezaya eklenen,
  //     inis yere iniş hızının her birimi için cezaya eklenen (inisAcik: dürbünsüzken), atis her mermide cezaya eklenen,
  //     topComel/topDur cezanın onda birine inme süresi (sn): [ilk mermilerde, uzun seride]; gecis sürenin ilk değerden ikinciye geçtiği mermi aralığı.
  //   sekme: tepe en çok yukarı kayma (derece), hizT yükselme hızı (mermi), us yükselişin biçimi (1: en sert sıçrama ilk mermide;
  //     2: ilk iki üç mermi nişana yakın kalır, sonra hızla tırmanır, 9-10. mermide tepeye varır), yan yana salınım genliği, yanBas salınımın başladığı mermi,
  //     yanPer yarım salınımın mermi sayısı, faz başlangıç açısı, sinir desenin son mermisi.  tekme: her atışta kameranın kısa sarsıntısı (derece, yalnız görüntü).
  //   top: atış kesilince desenin geri sarması: gecikme sn sonra başlar, saniyede (hiz + oran × birikmiş mermi) mermi geri sarar.
  //   durbun (yalnız dürbünlü silahta): fov her kademenin görüş açısı (4:3 karşılığı, derece), hizPay dürbün açıkken hız payı,
  //     acik dürbünsüz atışa eklenen sapma [çömelmiş, ayakta], sure dürbünün oturma süresi, geri atıştan sonra dürbünün kendiliğinden dönme süresi.
  //   yakin (yalnız bıçakta): kes sol tık, sapla sağ tık: menzil (gözden, kalın izle; bkz. bicakla), hasar [ilk savurma, art arda, arkadan], bos ve vur: ıskada ve isabette bekleme (sn);
  //     ilkSure: bu kadar süre savurmayınca sıradaki savurma yine ilk savurma sayılır.
  //   delme: merminin geçebildiği en kalın tahta (birim). Kutunun del değeri (tahta 1; harita.js) ile içeride gidilen yolun çarpımı bundan düşer (bkz. gecis).
  //   atma (yalnız bombalarda): hiz uzağa atış hızı, kalk düz bakarken atışın bakıştan kaç derece yukarı gittiği, kur pimi çekme süresi (sn), sonra atıştan sonraki bekleme.
  //     tur: isik | duman | parca; etkileri ve süreleri bomba.js'tedir.
  const SILAHLAR = [
    { kod: 'balyoz', ad: 'Balyoz', tur: 'Ağır tüfek', sinif: 'tufek', yuva: 1, oto: true, rpm: 600, sarjor: 30, yedek: 90, doldur: 2.43, cek: 1.0,
      delme: 100, hasar: 36, zirh: 1.55, kafa: 4, karin: 1.25, bacak: 0.75, dusus: 0.98, hizPay: 0.86, darbe: 0.5,
      sapma: { yay: 0.6, comel: 4.81, dur: 6.41, kos: 175.06, hava: 140.76, havaIlk: 100.94, havaTepe: 0, inis: 0.242, atis: 7.8, topComel: [0.305, 0.42], topDur: [0.368, 0.506], gecis: [2, 5] },
      sekme: { tepe: 12.5, hizT: 5.2, us: 2, yan: 3.4, yanBas: 8, yanPer: 8, faz: 3.3, sinir: 30 }, tekme: 0.35,
      top: { gecikme: 0.11, hiz: 8, oran: 6 } },
    { kod: 'tokmak', ad: 'Tokmak', tur: 'Ağır tabanca', sinif: 'tabanca', yuva: 2, oto: false, rpm: 266.7, sarjor: 7, yedek: 35, doldur: 2.2, cek: 1.0,
      delme: 95, hasar: 53, zirh: 1.864, kafa: 3.9, karin: 1.25, bacak: 0.75, dusus: 0.85, hizPay: 0.92, darbe: 0.5,
      sapma: { yay: 2, comel: 2.18, dur: 4.2, kos: 48.1, hava: 40.55, havaIlk: 548.82, havaTepe: 331.55, inis: 0.043, atis: 72.23, topComel: [0.45, 0.45], topDur: [0.811, 0.811], gecis: [3, 10] },
      sekme: { tepe: 6, hizT: 1.4, us: 1, yan: 0.8, yanBas: 1, yanPer: 2.2, faz: 1.9, sinir: 7 }, tekme: 2.0,
      top: { gecikme: 0.2, hiz: 3, oran: 3 } },
    { kod: 'kartal', ad: 'Kartal', tur: 'Keskin nişancı', sinif: 'nisanci', yuva: 1, oto: false, rpm: 41.24, sarjor: 5, yedek: 30, doldur: 3.67, cek: 1.25,
      delme: 160, hasar: 115, zirh: 1.95, kafa: 4, karin: 1.25, bacak: 0.75, dusus: 0.99, hizPay: 0.8, darbe: 0.6,
      sapma: { yay: 0.2, comel: 1.5, dur: 2.0, kos: 176.48, hava: 133.83, havaIlk: 172.86, havaTepe: 0, inis: 0.1, inisAcik: 0.307, atis: 53.85, topComel: [0.247, 0.247], topDur: [0.345, 0.345], gecis: [2, 5] },
      sekme: { tepe: 0, hizT: 1, us: 1, yan: 0, yanBas: 0, yanPer: 1, faz: 0, sinir: 1 }, tekme: 2.6,
      top: { gecikme: 0.1, hiz: 10, oran: 0 },
      durbun: { fov: [40, 10], hizPay: 0.4, acik: [59.1, 78.8], sure: 0.15, geri: 0.95 } },
    { kod: 'ari', ad: 'Arı', tur: 'Hafif makineli', sinif: 'hafif', yuva: 1, oto: true, rpm: 857.1, sarjor: 30, yedek: 120, doldur: 2.13, cek: 1.2,
      delme: 50, hasar: 26, zirh: 1.2, kafa: 4, karin: 1.25, bacak: 0.75, dusus: 0.87, hizPay: 0.96, darbe: 0.3,
      sapma: { yay: 0.6, comel: 5.5, dur: 9, kos: 29.04, hava: 18.43, havaIlk: 37.28, havaTepe: 0, inis: 0.056, atis: 3.7, topComel: [0.184, 0.184], topDur: [0.258, 0.258], gecis: [2, 5] },
      sekme: { tepe: 8.5, hizT: 6.5, us: 1.7, yan: 2.4, yanBas: 6, yanPer: 6.5, faz: 2.3, sinir: 30 }, tekme: 0.22,
      top: { gecikme: 0.09, hiz: 8, oran: 6 } },
    { kod: 'mizrak', ad: 'Mızrak', tur: 'Hafif tüfek', sinif: 'tufek', yuva: 1, oto: true, rpm: 666.7, sarjor: 30, yedek: 90, doldur: 3.1, cek: 1.13,
      delme: 95, hasar: 33, zirh: 1.4, kafa: 4, karin: 1.25, bacak: 0.75, dusus: 0.97, hizPay: 0.9, darbe: 0.5,
      sapma: { yay: 0.6, comel: 4.1, dur: 4.9, kos: 137.88, hava: 97.27, havaIlk: 94.41, havaTepe: 0, inis: 0.192, atis: 7, topComel: [0.242, 0.333], topDur: [0.339, 0.466], gecis: [2, 5] },
      sekme: { tepe: 9.5, hizT: 5.4, us: 2, yan: 2.5, yanBas: 8, yanPer: 9, faz: 0.2, sinir: 30 }, tekme: 0.3,
      top: { gecikme: 0.1, hiz: 8, oran: 6 } },
    { kod: 'igne', ad: 'İğne', tur: 'Susturuculu tabanca', sinif: 'tabanca', yuva: 2, oto: false, rpm: 352.9, sarjor: 12, yedek: 24, doldur: 2.17, cek: 1.0,
      delme: 45, hasar: 35, zirh: 1.01, kafa: 4, karin: 1.25, bacak: 0.75, dusus: 0.91, hizPay: 0.96, darbe: 0.4,
      sapma: { yay: 1.5, comel: 3.68, dur: 4.9, kos: 13.87, hava: 94.48, havaIlk: 96.6, havaTepe: 0, inis: 0.191, atis: 52, topComel: [0.291, 0.291], topDur: [0.35, 0.35], gecis: [3, 10] },
      sekme: { tepe: 4, hizT: 1.6, us: 1, yan: 0.5, yanBas: 1, yanPer: 2.6, faz: 0.9, sinir: 12 }, tekme: 0.8,
      top: { gecikme: 0.12, hiz: 4, oran: 4 } },
    { kod: 'bicak', ad: 'Bıçak', tur: 'Bıçak', sinif: 'bicak', yuva: 3, oto: true, rpm: 0, sarjor: 0, yedek: 0, doldur: 0, cek: 1.0,
      hasar: 0, zirh: 1.7, kafa: 1, karin: 1, bacak: 1, dusus: 1, hizPay: 1, darbe: 0.7, tekme: 0,
      yakin: { ilkSure: 0.9, kes: { menzil: 48, hasar: [40, 25, 90], bos: 0.4, vur: 0.5 }, sapla: { menzil: 32, hasar: [65, 65, 180], bos: 1.0, vur: 1.1 } } },
    { kod: 'cakar', ad: 'Çakar', tur: 'Işık bombası', sinif: 'bomba', yuva: 4, oto: true, rpm: 0, sarjor: 1, yedek: 0, doldur: 0, cek: 0.7,
      hasar: 0, zirh: 1, kafa: 1, karin: 1, bacak: 1, dusus: 1, hizPay: 0.98, darbe: 0, tekme: 0, atma: { tur: 'isik', hiz: 675, kalk: 10, kur: 0.1, sonra: 0.45 } },
    { kod: 'duman', ad: 'Duman', tur: 'Sis bombası', sinif: 'bomba', yuva: 4, oto: true, rpm: 0, sarjor: 1, yedek: 0, doldur: 0, cek: 0.7,
      hasar: 0, zirh: 1, kafa: 1, karin: 1, bacak: 1, dusus: 1, hizPay: 0.98, darbe: 0, tekme: 0, atma: { tur: 'duman', hiz: 675, kalk: 10, kur: 0.1, sonra: 0.45 } },
    { kod: 'gulle', ad: 'Gülle', tur: 'El bombası', sinif: 'bomba', yuva: 4, oto: true, rpm: 0, sarjor: 1, yedek: 0, doldur: 0, cek: 0.7,
      hasar: 98, zirh: 1.2, kafa: 1, karin: 1, bacak: 1, dusus: 1, hizPay: 0.98, darbe: 0, tekme: 0, atma: { tur: 'parca', hiz: 675, kalk: 10, kur: 0.1, sonra: 0.45 } }
  ];

  // Vuruş kutuları, hedefin ayak ortasına göre: [bölge, yarı en, z0, z1]. Çömelince üst bölgeler 18 birim iner, bacak kısalır.
  // Kutular dönmez; çizilen gövde de bu kutulardır (görünen yer vurulan yerdir).
  const BOLGE = [['kafa', 4.5, 61, 71], ['govde', 8, 46, 61], ['karin', 8, 34, 46], ['bacak', 7, 0, 34]];
  const COMEL_INIS = 18;
  function vurusKutulari(q) {
    const c = (q.comelT || 0) * COMEL_INIS, x = q.p[0], y = q.p[1], z = q.p[2], cik = [];
    for (let j = 0; j < BOLGE.length; j++) {
      const B = BOLGE[j], alt = B[0] === 'bacak' ? B[2] : B[2] - c, ust = B[3] - c;
      cik.push({ ad: B[0], a: [x - B[1], y - B[1], z + alt], b: [x + B[1], y + B[1], z + ust] });
    }
    return cik;
  }

  // ---------- çarpışma ----------

  const iz = { oran: 1, p: [0, 0, 0], n: [0, 0, 0], icte: false, tam: false };
  const hedef = [0, 0, 0], gecici = [0, 0, 0];
  const DUZ = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];

  // Oyuncu kutusunu bas'tan bit'e süpürür; yarı eni h, boyu b. Sonuç s'ye yazılır:
  // oran (yolun gidilen payı), p (varılan yer), n (çarpılan yüzeyin normali), icte (başlangıç bir kutunun içinde), tam (yol boyunca içeride).
  // Oyuncu yüzeylere EPS kadar uzakta durur; böylece sayısal hata onu duvarın içine sokamaz.
  function supur(K, bas, bit, h, b, s) {
    const sx = bas[0], sy = bas[1], sz = bas[2], ex = bit[0], ey = bit[1], ez = bit[2];
    const x0 = (sx < ex ? sx : ex) - h - 1, x1 = (sx > ex ? sx : ex) + h + 1;
    const y0 = (sy < ey ? sy : ey) - h - 1, y1 = (sy > ey ? sy : ey) + h + 1;
    const z0 = (sz < ez ? sz : ez) - 1, z1 = (sz > ez ? sz : ez) + b + 1;
    let oran = 1, eksen = -1, isaret = 0;
    s.icte = false; s.tam = false;
    for (let i = 0; i < K.length; i++) {
      const a = K[i].a, c = K[i].b;
      if (a[0] > x1 || c[0] < x0 || a[1] > y1 || c[1] < y0 || a[2] > z1 || c[2] < z0) continue;
      let gir = -1, cik = 1, disBas = false, disBit = false, ge = -1, gi = 0, atla = false;
      for (let d = 0; d < 6; d++) {
        let d1, d2;   // başlangıcın ve bitişin bu yüze uzaklığı; artı = dışarıda
        if (d === 0) { d1 = a[0] - h - sx; d2 = a[0] - h - ex; }
        else if (d === 1) { d1 = sx - c[0] - h; d2 = ex - c[0] - h; }
        else if (d === 2) { d1 = a[1] - h - sy; d2 = a[1] - h - ey; }
        else if (d === 3) { d1 = sy - c[1] - h; d2 = ey - c[1] - h; }
        else if (d === 4) { d1 = a[2] - b - sz; d2 = a[2] - b - ez; }
        else { d1 = sz - c[2]; d2 = ez - c[2]; }
        if (d2 > 0) disBit = true;
        if (d1 > 0) disBas = true;
        if (d1 > 0 && (d2 >= EPS || d2 >= d1)) { atla = true; break; }   // bu yüzün hep dışında: kutuya değmez
        if (d1 <= 0 && d2 <= 0) continue;
        if (d1 > d2) { let f = (d1 - EPS) / (d1 - d2); if (f < 0) f = 0; if (f > gir) { gir = f; ge = d >> 1; gi = (d & 1) ? 1 : -1; } }
        else { let f = (d1 + EPS) / (d1 - d2); if (f > 1) f = 1; if (f < cik) cik = f; }
      }
      if (atla) continue;
      if (!disBas) { s.icte = true; if (!disBit) { s.tam = true; oran = 0; eksen = -1; } continue; }
      if (gir < cik && gir > -1 && gir < oran) { oran = gir; eksen = ge; isaret = gi; }
    }
    s.oran = oran;
    s.p[0] = sx + (ex - sx) * oran; s.p[1] = sy + (ey - sy) * oran; s.p[2] = sz + (ez - sz) * oran;
    s.n[0] = s.n[1] = s.n[2] = 0;
    if (eksen >= 0) s.n[eksen] = isaret;
  }

  // Oyuncu kutusu bu konuma sığar mı? Her yüzeyle arada çok küçük ama sıfırdan büyük bir boşluk ister; böylece buradan onaylanan
  // bir konum (örneğin havada ayağa kalkınca inen ayak) hiçbir zaman bir kutunun içinde ya da tam yüzeyinde başlamaz.
  // Pay bilerek küçük: oyuncu yüzeylere EPS uzakta durur, pay büyük olsaydı duvar dibinde ayağa kalkılamayan ince bir şerit oluşurdu.
  function sigar(K, x, y, z, h, b) {
    const t = 0.001;
    for (let i = 0; i < K.length; i++) {
      const a = K[i].a, c = K[i].b;
      if (a[0] < x + h + t && c[0] > x - h - t && a[1] < y + h + t && c[1] > y - h - t && a[2] < z + b + t && c[2] > z - t) return false;
    }
    return true;
  }

  // Işın tek kutuya çarpıyor mu? Çarpıyorsa uzaklık (ışın içeriden başlıyorsa 0), yoksa -1. Çarpılan yüz isinEksen/isinIsaret'e yazılır.
  let isinEksen = -1, isinIsaret = 0;
  function isinKutu(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz) {
    let t0 = -Infinity, t1 = Infinity, e = -1, g = 0, u, w;
    if (dx > 1e-12 || dx < -1e-12) { u = (ax - ox) / dx; w = (bx - ox) / dx; if (u > w) { const q = u; u = w; w = q; } if (u > t0) { t0 = u; e = 0; g = dx > 0 ? -1 : 1; } if (w < t1) t1 = w; }
    else if (ox < ax || ox > bx) return -1;
    if (dy > 1e-12 || dy < -1e-12) { u = (ay - oy) / dy; w = (by - oy) / dy; if (u > w) { const q = u; u = w; w = q; } if (u > t0) { t0 = u; e = 1; g = dy > 0 ? -1 : 1; } if (w < t1) t1 = w; }
    else if (oy < ay || oy > by) return -1;
    if (dz > 1e-12 || dz < -1e-12) { u = (az - oz) / dz; w = (bz - oz) / dz; if (u > w) { const q = u; u = w; w = q; } if (u > t0) { t0 = u; e = 2; g = dz > 0 ? -1 : 1; } if (w < t1) t1 = w; }
    else if (oz < az || oz > bz) return -1;
    if (t0 > t1 || t1 < 0) return -1;
    isinEksen = e; isinIsaret = g;
    return t0 < 0 ? 0 : t0;
  }

  // Işının (g'den d yönünde; d birim vektör) dünyada ilk çarptığı yer. s.t uzaklık (yoksa Infinity), s.n yüzeyin normali, s.i kutunun sırası.
  function isin(K, g, d, s) {
    let t = Infinity, e = -1, q = 0, k = -1;
    for (let i = 0; i < K.length; i++) {
      const a = K[i].a, c = K[i].b, u = isinKutu(g[0], g[1], g[2], d[0], d[1], d[2], a[0], a[1], a[2], c[0], c[1], c[2]);
      if (u >= 0 && u < t) { t = u; e = isinEksen; q = isinIsaret; k = i; }
    }
    s.t = t; s.i = k; s.n[0] = s.n[1] = s.n[2] = 0;
    if (e >= 0) s.n[e] = q;
    return s;
  }

  // Merminin yolu. İnce ya da yumuşak siperden (kutunun del değeri: tahta, saman, sac) geçer, her geçişte gücü azalır; taş ve sıva durdurur.
  // L'ye geçilen kutular yazılır: { gir, cik (ışın boyunca uzaklık), n, m (giriş ve çıkış yüzeyinin normali), pay (çıkınca kalan hasar payı) }.
  // Dönüş: merminin duvarda durduğu uzaklık (yoksa Infinity); durduğu yüzey vur nesnesindedir. Kural özgündür: kalan pay = kalan güç / güç × 0,92 (kutu başına).
  const GECIS_ENCOK = 4, GECIS_KAYIP = 0.92, GECIS_ENAZ = 0.06, gBas = [0, 0, 0];
  function gecis(K, g, d, guc, L) {
    L.length = 0;
    isin(K, g, d, vur);
    let kalan = guc;
    while (vur.t < Infinity && guc > 0 && L.length < GECIS_ENCOK) {
      const k = K[vur.i], m = k.del || 0; if (!(m > 0)) break;
      let c = Infinity, e = 0;
      for (let i = 0; i < 3; i++) if (d[i] > 1e-12 || d[i] < -1e-12) { const w = ((d[i] > 0 ? k.b[i] : k.a[i]) - g[i]) / d[i]; if (w < c) { c = w; e = i; } }
      kalan -= (c - vur.t) * m;
      const pay = kalan / guc * Math.pow(GECIS_KAYIP, L.length + 1); if (!(pay >= GECIS_ENAZ)) break;
      const cn = [0, 0, 0]; cn[e] = d[e] > 0 ? 1 : -1;
      L.push({ gir: vur.t, cik: c, n: [vur.n[0], vur.n[1], vur.n[2]], m: cn, pay });
      const s = c + 0.01; gBas[0] = g[0] + d[0] * s; gBas[1] = g[1] + d[1] * s; gBas[2] = g[2] + d[2] * s;   // çıkış yüzünden sürer
      isin(K, gBas, d, vur); vur.t += s;
    }
    return vur.t;
  }

  // ---------- hareket ----------

  function oyuncu(x, y, z, yaw) {
    return {
      p: [x, y, z], v: [0, 0, 0], yaw: yaw || 0, pitch: 0,
      yerde: false, comelik: false, comelT: 0, comelHiz: 8, comelSon: 1, comelTus: false, gorusKay: 0, yorgun: 0, adimYol: 0,   // yorgun: dayanıklılık kaybı (0..80)
      silah: 0, cephane: SILAHLAR.map(s => ({ sarjor: s.sarjor, yedek: s.yedek })),
      sonraki: 0, doldur: 0, cek: 0, sekme: 0, sonAtes: 99, ceza: 0, atisNo: 0, atesTampon: 0, saplaTampon: 0, tohum: 1,   // ceza: duruş tabanı + atış ve iniş cezası (sapma ölçeği)
      bekle: SILAHLAR.map(() => 0),             // elde olmayan silahların kalan atış arası beklemesi
      can: 100, zirh: 100, kask: true, canli: true, darbe: 0,   // darbe: vurulunca gelen yavaşlama (0..1), kendiliğinden geçer
      yuru: false,                              // sessiz yürüme tuşu basılı (isabet hesabı için)
      durbun: 0, durbunT: 0, durbunGeri: 0, durbunGeriT: 0,   // dürbün kademesi (0 = kapalı), oturma payı, atıştan sonra dönülecek kademe ve süresi
      pim: 0, pimT: 0, kor: 0,                  // pim: bombanın pimi çekili (1 uzağa, 2 yakına, 3 orta) ve ne kadardır çekili; kor: ışık bombasından kalan körlük (sn)
      elde: null                                 // taşınan silahların sıra numaraları; null = hepsi
    };
  }

  // Göz yeri. yumusak = true ise basamak ve çömelme sıçramaları yumuşatılmış (kamera için); atışlar yumuşatılmamış yeri kullanır.
  function goz(o, A, yumusak) {
    return [o.p[0], o.p[1], o.p[2] + A.goz - (A.goz - A.comelGoz) * o.comelT + (yumusak ? o.gorusKay : 0)];
  }

  function surtun(o, dt, A) {
    const v = o.v, hiz = Math.hypot(v[0], v[1]);
    if (hiz < 0.1) return;
    const kontrol = hiz < A.durmaHizi ? A.durmaHizi : hiz;
    let yeni = hiz - kontrol * A.surtunme * dt;
    if (yeni < 0) yeni = 0;
    yeni /= hiz; v[0] *= yeni; v[1] *= yeni;
  }

  // Yerde ivme (CS:GO düzeni). Ölçek, istenen hız küçük olsa da temel koşu hızından (250) başlar; sonra koşarken silahın hız payıyla,
  // sessiz yürürken ve çömelikken o duruşun hız çarpanıyla çarpılır. Sonucu: ağır silahla hızlanmak daha uzun sürer; çömelerek
  // yürümeye durduğu yerden başlamak çok yavaştır (ivme sürtünmenin alt sınırını ancak geçer), koşarken çömelince hız korunur.
  //   yuru, comel: duruş.  pay: silahın hız payı (0..1).  hedef: bu duruşun tam hızı (yürürken son 5 birimde ivme yumuşar).
  function hizlan(o, wx, wy, istek, ivme, dt, A, yuru, comel, pay, hedef) {
    const v = o.v, simdi = v[0] * wx + v[1] * wy, ek = istek - simdi;
    if (ek <= 0) return;
    let olcek = istek > A.kosu ? istek : A.kosu;
    if (!yuru && !comel) { if (A.ivmeSilah && pay < 1) olcek *= pay; }
    else olcek *= comel ? A.comelCarpan : A.yuruCarpan;
    let a = ivme * dt * olcek;
    if (yuru && simdi > hedef - 5) { const f = 1 - (simdi - (hedef - 5)) / 5; a *= f < 0 ? 0 : f > 1 ? 1 : f; }
    if (a > ek) a = ek;
    v[0] += a * wx; v[1] += a * wy;
  }

  // Havada: istenen yöndeki hız bileşeni yalnız küçük bir tavana kadar artırılır. Yana basıp fareyi çevirince hız kazanılması bundandır.
  function havaHizlan(o, wx, wy, istek, ivme, dt, A) {
    const v = o.v, tavan = istek > A.havaTavan ? A.havaTavan : istek, ek = tavan - (v[0] * wx + v[1] * wy);
    if (ek <= 0) return;
    let a = ivme * istek * dt;
    if (a > ek) a = ek;
    v[0] += a * wx; v[1] += a * wy;
  }

  // Hız yönünde ilerle; çarpınca yüzey boyunca kay. En çok dört çarpma.
  function kay(o, dt, K, h, b) {
    const p = o.p, v = o.v, ix = v[0], iy = v[1], iz0 = v[2];
    let ax = ix, ay = iy, az = iz0, kalan = dt, nd = 0;
    for (let tur = 0; tur < 4; tur++) {
      if (v[0] === 0 && v[1] === 0 && v[2] === 0) break;
      hedef[0] = p[0] + v[0] * kalan; hedef[1] = p[1] + v[1] * kalan; hedef[2] = p[2] + v[2] * kalan;
      supur(K, p, hedef, h, b, iz);
      if (iz.tam) { v[0] = v[1] = v[2] = 0; o.sikisti = true; return; }
      if (iz.oran > 0) { p[0] = iz.p[0]; p[1] = iz.p[1]; p[2] = iz.p[2]; ax = v[0]; ay = v[1]; az = v[2]; nd = 0; }
      if (iz.oran === 1) break;
      kalan -= kalan * iz.oran;
      if (nd >= 5) { v[0] = v[1] = v[2] = 0; break; }
      DUZ[nd][0] = iz.n[0]; DUZ[nd][1] = iz.n[1]; DUZ[nd][2] = iz.n[2]; nd++;
      let i = 0;
      for (; i < nd; i++) {   // hızı, öteki yüzeylere girmeyecek biçimde bir yüzeye paralel yap
        const n = DUZ[i], geri = ax * n[0] + ay * n[1] + az * n[2];
        v[0] = ax - n[0] * geri; v[1] = ay - n[1] * geri; v[2] = az - n[2] * geri;
        const art = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
        if (art < 0) { v[0] -= n[0] * art; v[1] -= n[1] * art; v[2] -= n[2] * art; }
        let j = 0;
        for (; j < nd; j++) if (j !== i && v[0] * DUZ[j][0] + v[1] * DUZ[j][1] + v[2] * DUZ[j][2] < 0) break;
        if (j === nd) break;
      }
      if (i === nd) {   // hiçbiri olmadı: iki yüzeyin birleştiği çizgi boyunca git
        if (nd !== 2) { v[0] = v[1] = v[2] = 0; break; }
        const n = DUZ[0], m = DUZ[1];
        const cx = n[1] * m[2] - n[2] * m[1], cy = n[2] * m[0] - n[0] * m[2], cz = n[0] * m[1] - n[1] * m[0], d = cx * ax + cy * ay + cz * az;
        v[0] = cx * d; v[1] = cy * d; v[2] = cz * d;
      }
      if (v[0] * ix + v[1] * iy + v[2] * iz0 <= 0) { v[0] = v[1] = v[2] = 0; break; }   // geri sekme olmaz
    }
  }

  // Yerde yürürken engele çarpınca: hem düz kaymayı hem "bir basamak çık, ilerle, in" yolunu dener; yatayda daha uzağa götüreni seçer.
  function basamakKay(o, dt, K, A, h, b) {
    const p = o.p, v = o.v, px = p[0], py = p[1], pz = p[2], vx = v[0], vy = v[1], vz = v[2];
    kay(o, dt, K, h, b);
    const dx = p[0], dy = p[1], dz = p[2], dvx = v[0], dvy = v[1], dvz = v[2];
    p[0] = px; p[1] = py; p[2] = pz; v[0] = vx; v[1] = vy; v[2] = vz;
    hedef[0] = px; hedef[1] = py; hedef[2] = pz + A.basamak + EPS;
    supur(K, p, hedef, h, b, iz);
    if (!iz.icte) p[2] = iz.p[2];
    kay(o, dt, K, h, b);
    hedef[0] = p[0]; hedef[1] = p[1]; hedef[2] = p[2] - A.basamak - EPS;
    supur(K, p, hedef, h, b, iz);
    if (iz.n[2] < 0.7) { p[0] = dx; p[1] = dy; p[2] = dz; v[0] = dvx; v[1] = dvy; v[2] = dvz; return; }   // altta durulacak yer yok
    if (!iz.icte) { p[0] = iz.p[0]; p[1] = iz.p[1]; p[2] = iz.p[2]; }
    const duz = (dx - px) * (dx - px) + (dy - py) * (dy - py), ust = (p[0] - px) * (p[0] - px) + (p[1] - py) * (p[1] - py);
    if (duz > ust) { p[0] = dx; p[1] = dy; p[2] = dz; v[0] = dvx; v[1] = dvy; v[2] = dvz; }
    else v[2] = dvz;
  }

  // Yerde yürürken zemine yapışık kal: merdivenden inerken havada kalmamak için.
  function yereYapis(o, K, A, h, b) {
    const p = o.p;
    hedef[0] = p[0]; hedef[1] = p[1]; hedef[2] = p[2] + 2;
    supur(K, p, hedef, h, b, iz);
    gecici[0] = p[0]; gecici[1] = p[1]; gecici[2] = iz.p[2];
    hedef[2] = p[2] - A.basamak;
    supur(K, gecici, hedef, h, b, iz);
    if (iz.oran > 0 && iz.oran < 1 && !iz.icte && iz.n[2] >= 0.7 && Math.abs(p[2] - iz.p[2]) > 0.001) p[2] = iz.p[2];
  }

  // Yerde miyiz? Hızla yükselirken (dikey hız havaYukariHiz üstünde) yerde sayılmaz; zıplamanın ilk tikleri böylece geri yapışmaz.
  // Yavaşça yükselirken ayağın 2 birim altı doluysa yere basılır: zıplarken tepeye yakın bir çıkıntıya ayak değince üstünde kalınır.
  const yukariEsik = A => Math.min(A.havaYukariHiz, 0.5 * Math.sqrt(2 * A.yercekimi * A.ziplamaBoyu));   // panelden düşük zıplama seçilse de zıplanabilsin
  function yerBak(o, K, h, b, A) {
    if (o.v[2] > yukariEsik(A)) { o.yerde = false; return; }
    hedef[0] = o.p[0]; hedef[1] = o.p[1]; hedef[2] = o.p[2] - 2;
    supur(K, o.p, hedef, h, b, iz);
    o.yerde = iz.oran < 1 && iz.n[2] >= 0.7;
    if (o.yerde && iz.oran > 0) o.p[2] = iz.p[2];   // zemine 2 birimden yakınsa tam üstüne otur; havada asılı kalmasın
  }

  // Çömelme. Yerde: görüş iner, sonra kutu üstten kısalır. Havada: kutu hemen kısalır ve ayak yükselir (çömelerek zıplama).
  // Art arda çömelme yavaşlar: her çömeliş çömelme hızından comelCeza düşer, hız zamanla toparlanır; iki çömeliş arasında
  // en az comelArasi saniye geçmelidir (tuş basılı kalırsa süre dolunca çömelir).
  function comelGuncelle(o, k, dt, K, A) {
    const h = A.en / 2, p = o.p, gozFark = A.goz - A.comelGoz;
    if (o.comelSon < 1) { o.comelSon += dt; if (o.comelSon > 1) o.comelSon = 1; }   // son çömelişten beri geçen süre (1 saniyede durur)
    let ister = k.comel;
    if (ister && !o.comelTus && o.comelT === 0 && !o.comelik) {   // yeni çömeliş
      if (o.comelSon < A.comelArasi) ister = false;                // erken: süre dolana dek beklenir
      else { o.comelSon = 0; o.comelHiz -= A.comelCeza; if (o.comelHiz < A.comelEnAz) o.comelHiz = A.comelEnAz; o.comelTus = true; }
    }
    if (!k.comel) o.comelTus = false;
    if (o.comelHiz < A.comelHiz) { o.comelHiz += A.comelGeri * dt; if (o.comelHiz > A.comelHiz) o.comelHiz = A.comelHiz; }
    if (ister) {
      if (!o.comelik) {
        if (o.yerde) { o.comelT += dt * o.comelHiz; if (o.comelT >= 1) { o.comelT = 1; o.comelik = true; } }
        else {
          const once = p[2] + A.goz - gozFark * o.comelT;
          p[2] += A.havaComel; o.comelik = true; o.comelT = 1;
          o.gorusKay += once - (p[2] + A.comelGoz);
        }
      }
    } else {
      if (o.comelik) {
        if (o.yerde) { if (sigar(K, p[0], p[1], p[2], h, A.boy)) o.comelik = false; }
        else if (sigar(K, p[0], p[1], p[2] - A.havaComel, h, A.boy)) {
          const once = p[2] + A.comelGoz;
          p[2] -= A.havaComel; o.comelik = false; o.comelT = 0;
          o.gorusKay += once - (p[2] + A.goz);
        } else if (sigar(K, p[0], p[1], p[2], h, A.boy)) o.comelik = false;
      }
      if (!o.comelik && o.comelT > 0) { o.comelT -= dt * o.comelHiz; if (o.comelT < 0) o.comelT = 0; }
    }
  }

  // ---------- silah ----------

  // i. mermide birikmiş sekme (derece): [sağa, yukarı]. İlk mermi (i = 0) tam nişana gider; desen sabittir, öğrenilebilir.
  function desen(s, i) {
    if (!s.sekme) return [0, 0];
    const k = s.sekme, x = i / k.hizT, yukari = k.tepe * (1 - Math.exp(-(k.us === 2 ? x * x : k.us === 1 ? x : Math.pow(x, k.us))));
    const guc = i <= k.yanBas ? 0 : Math.min(1, (i - k.yanBas) / 4);
    return [k.yan * guc * Math.sin((i - k.yanBas) * Math.PI / k.yanPer + k.faz), yukari];
  }

  // Bu silahla o anki en yüksek koşu hızı (dürbün açıksa dürbün payı).
  function tabanHiz(o, s, A) { return A.kosu * (s.durbun && o.durbun > 0 ? s.durbun.hizPay : s.hizPay); }

  // Duruşun sapma tabanı: çömelmişken daha küçük.
  const sapmaTaban = (o, k) => (o.comelT > 0.5 ? k.comel : k.dur);

  // Atış ve iniş cezası her tik duruş tabanına doğru söner: toparlanma süresinde onda birine iner. Süre uzun seride uzar.
  function cezaGuncelle(o, s, dt) {
    const k = s.sapma;
    if (!k) { o.ceza = 0; return; }
    const taban = sapmaTaban(o, k);
    if (o.ceza <= taban) { o.ceza = taban; return; }
    const T = o.comelT > 0.5 ? k.topComel : k.topDur;
    let g = (o.sekme - k.gecis[0]) / (k.gecis[1] - k.gecis[0]);
    g = g < 0 ? 0 : g > 1 ? 1 : g;
    o.ceza = taban + (o.ceza - taban) * Math.exp(-dt * Math.LN10 / (T[0] + (T[1] - T[0]) * g));
  }
  // Duruş tabanının üstünde kalan ceza (son atışlardan, zıplamadan ve inişten).
  function atisCezasi(o, s) { return s.sapma ? Math.max(0, o.ceza - sapmaTaban(o, s.sapma)) : 0; }

  // O anki rastgele sapmanın yarıçapı (binde bir). Parçaları: duruş tabanı ile atış, zıplama ve iniş cezası (o.ceza), hız, havadaki düşey hız,
  // dürbünlü silahta dürbünün kapalı ya da daha oturmamış olması.
  // Hız payı: silah hızının %34'üne kadar sıfır (çömelerek yürümek ve ters tuşla durmak isabetlidir), %95'inde tam.
  // Koşarken pay dördüncü kökle büyür (eşiği biraz aşınca bile mermi dağılır); sessiz yürürken doğrusal büyür.
  function sapma(o, s, A) {
    const k = s.sapma;
    if (!k) return 0;
    const taban = sapmaTaban(o, k), en = tabanHiz(o, s, A);
    let toplam = o.ceza > taban ? o.ceza : taban;
    let f = (Math.hypot(o.v[0], o.v[1]) - en * 0.34) / (en * 0.61);
    if (f > 0) { if (f > 1) f = 1; if (!o.yuru) f = Math.pow(f, 0.25); toplam += k.kos * f; }
    if (!o.yerde) {   // havada: düşey hız büyükken (zıplama anı, hızlı düşüş) çok, tepe noktasında az
      const tam = Math.sqrt(Math.sqrt(2 * A.yercekimi * A.ziplamaBoyu)), kok = Math.sqrt(Math.abs(o.v[2]));
      let h = (kok - tam * 0.25) / (tam * 0.75);
      h = (h < 0 ? 0 : h > 2 ? 2 : h) * k.hava;
      toplam += h > k.havaTepe ? h : k.havaTepe;
    }
    if (s.durbun) toplam += s.durbun.acik[o.comelT > 0.5 ? 0 : 1] * (1 - o.durbunT);
    return toplam;
  }
  const DERECE = 180 / Math.PI / 1000;   // sapma ölçeğinden dereceye (küçük açılarda)

  // Tohum ve atış sırasından iki sayı (0..1). Aynı tohum ve sıra her yerde aynı sonucu verir; ağ oyununda iki taraf aynı sapmayı hesaplar.
  function rastgele(tohum, n) {
    let x = (tohum ^ Math.imul(n + 1, 0x9E3779B1)) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x85EBCA6B); x = Math.imul(x ^ (x >>> 13), 0xC2B2AE35); x ^= x >>> 16;
    const a = (x >>> 0) / 4294967296;
    x = Math.imul(x ^ 0x68E31DA4, 0x27D4EB2F); x ^= x >>> 15; x = Math.imul(x, 0x165667B1); x ^= x >>> 13;
    return [a, (x >>> 0) / 4294967296];
  }

  const vur = { t: 0, i: -1, n: [0, 0, 0] };

  // Hasarı hedefe işler; cana giden hasarı (tam sayı) döndürür. Zırh gövdeyi ve karnı, kask kafayı korur; bacak korunmaz.
  // Zırhlı bölgede hasarın zirhOran / 2 kadarı cana geçer, kalanın yarısı zırhı yıpratır; zırh yetmezse fazlası cana gider.
  function hasarVer(q, ham, zirhOran, bolge) {
    let can = ham;
    if (q.zirh > 0 && (bolge === 'kafa' ? q.kask : bolge !== 'bacak')) {
      can = ham * zirhOran * 0.5;
      let z = (ham - can) * 0.5;
      if (z > q.zirh) { z = q.zirh; can = ham - z * 2; }
      q.zirh -= z;
    }
    can = Math.floor(can);
    if (can < 0) can = 0;
    q.can -= can;
    if (q.can <= 0) { q.can = 0; q.canli = false; }
    return can;
  }

  // Bıçak: bakış yönünde kısa menzilli vuruş. Orta ışın ıskalarsa dört yana 7 derece açılmış ışınlar da denenir (geniş savurma).
  // Arkadan vuruş (vuran, hedefin arkasındaki yaklaşık 120 derecelik dilimdeyse) çok daha ağırdır. Kafa çarpanı yoktur; zırh hasarı azaltır.
  // Bıçak izi: göz çizgisi boyunca süpürülen kalın bir kutu (yarı ölçüsü 16, 16, 18) rakibin gövde kutusuna menzil içinde
  // değiyor mu diye bakılır. Böylece bıçak, nişan tam üstünde olmasa da ve çapraz temasta da tutar: savurma göğüs göğüse
  // duran rakibe 80, saplama 64 birim merkez uzaklığına kadar erişir. Arada duvar varsa (gözden gövdeye çizgi kapalıysa) tutmaz.
  const BICAK_KALIN = [16, 16, 18], vur2 = { t: 0, i: -1, n: [0, 0, 0] }, bYon = [0, 0, 0];
  function bicakla(o, s, sapla, D, A, E) {
    const y = sapla ? s.yakin.sapla : s.yakin.kes, g = goz(o, A, false), H = D.hedefler || [], yarim = A.en / 2;
    const ya = o.yaw * DER, pi = o.pitch * DER, cp = Math.cos(pi), d = [cp * Math.cos(ya), cp * Math.sin(ya), Math.sin(pi)];
    isin(D.kutular, g, d, vur);
    const duvarT = vur.t, duvar = duvarT < y.menzil;
    let enT = Infinity, kim = -1, bit = [g[0] + d[0] * Math.min(duvarT, y.menzil), g[1] + d[1] * Math.min(duvarT, y.menzil), g[2] + d[2] * Math.min(duvarT, y.menzil)];
    for (let i = 0; i < H.length; i++) {
      const q = H[i];
      if (!q.canli || q === o) continue;
      const boy = A.boy - (A.boy - A.comelBoy) * (q.comelT || 0);
      const u = isinKutu(g[0], g[1], g[2], d[0], d[1], d[2], q.p[0] - yarim - BICAK_KALIN[0], q.p[1] - yarim - BICAK_KALIN[1], q.p[2] - BICAK_KALIN[2],
        q.p[0] + yarim + BICAK_KALIN[0], q.p[1] + yarim + BICAK_KALIN[1], q.p[2] + boy + BICAK_KALIN[2]);
      if (!(u >= 0 && u < y.menzil && u < enT)) continue;
      // Bakış aşağı yukarı rakibe dönük olmalı: gövde kutusunun göze en yakın noktası bakış yönünün 70 derece içinde değilse
      // tutmaz (bitişikteki ya da tepedeki rakibe sırtını dönüp, yere bakıp vurulmaz).
      const nx = Math.min(Math.max(g[0], q.p[0] - yarim), q.p[0] + yarim), ny = Math.min(Math.max(g[1], q.p[1] - yarim), q.p[1] + yarim), nz = Math.min(Math.max(g[2], q.p[2]), q.p[2] + boy);
      const vx = nx - g[0], vy = ny - g[1], vz = nz - g[2], vl = Math.hypot(vx, vy, vz);
      if (vl > 0.001 && (vx * d[0] + vy * d[1] + vz * d[2]) / vl < 0.34) continue;
      // Arada duvar var mı: gözden rakibin gövdesine (göz hizasına en yakın yükseklikte; ortasına, sonra iki yanına) giden
      // çizgilerden biri dünyaya takılmadan gövde kutusuna varıyorsa bıçak tutar (köşeden yarısı görünen rakip de vurulur).
      const hz = Math.min(Math.max(g[2], q.p[2] + 8), q.p[2] + boy - 8), mx = q.p[0] - g[0], my = q.p[1] - g[1], ml = Math.hypot(mx, my);
      let acik = false, iz = 0;
      if (ml < 0.001) {   // tam üst üste: çizgi düşeydir (aradaki döşeme bıçağı keser)
        if (vl <= 0.001) acik = true;
        else { bYon[0] = vx / vl; bYon[1] = vy / vl; bYon[2] = vz / vl; isin(D.kutular, g, bYon, vur2); if (vur2.t >= vl) { acik = true; iz = vl; } }
      } else for (let r = 0; r < 3 && !acik; r++) {
        const kay = r === 0 ? 0 : r === 1 ? 11 : -11, ex = mx - my / ml * kay, ey = my + mx / ml * kay, ez = hz - g[2], el = Math.hypot(ex, ey, ez);
        bYon[0] = ex / el; bYon[1] = ey / el; bYon[2] = ez / el;
        const hT = isinKutu(g[0], g[1], g[2], bYon[0], bYon[1], bYon[2], q.p[0] - yarim, q.p[1] - yarim, q.p[2], q.p[0] + yarim, q.p[1] + yarim, q.p[2] + boy), yuzey = hT >= 0 ? hT : el;
        isin(D.kutular, g, bYon, vur2);
        if (vur2.t >= yuzey) { acik = true; iz = Math.min(el, yuzey + 7); }   // kıvılcım gövdenin üstünde çıksın
      }
      if (!acik) continue;
      enT = u; kim = i;
      bit = [g[0] + bYon[0] * iz, g[1] + bYon[1] * iz, g[2] + bYon[2] * iz];
    }
    const bolge = kim >= 0 ? 'govde' : '';
    let hasar = 0, oldu = false, arka = false;
    if (kim >= 0) {
      const q = H[kim];
      if (typeof q.yaw === 'number') {
        const dx = q.p[0] - o.p[0], dy = q.p[1] - o.p[1], dl = Math.hypot(dx, dy);
        arka = dl > 0.001 && (dx * Math.cos(q.yaw * DER) + dy * Math.sin(q.yaw * DER)) / dl > 0.475;
      }
      const ilk = o.sonAtes > s.yakin.ilkSure;   // bir süredir savurmadıysa ilk vuruş ağırdır
      hasar = hasarVer(q, arka ? y.hasar[2] : ilk ? y.hasar[0] : y.hasar[1], s.zirh, 'govde');
      oldu = !q.canli;
      if (q.v) { q.v[0] *= 1 - s.darbe; q.v[1] *= 1 - s.darbe; if (!(q.darbe > s.darbe)) q.darbe = s.darbe; }
    }
    o.sonAtes = 0; o.sonraki = kim >= 0 ? y.vur : y.bos; o.atesTampon = 0; o.saplaTampon = 0;
    if (E) E.push({ t: 'bicak', silah: o.silah, sapla, hedef: kim, bolge, hasar, oldu, arka, duvar: kim < 0 && duvar, bit });
  }

  function atesEt(o, s, c, D, A, E) {
    const g = goz(o, A, false), ds = desen(s, o.sekme), r = rastgele(o.tohum, o.atisNo), r2 = rastgele(o.tohum ^ 0x2545F491, o.atisNo);
    // Rastgele sapma iki parçadır: duruma bağlı olan (yarıçapı düzgün dağılır; mermiler ortaya yakın toplanır) ve silahın sabit dağılması.
    const ic = sapma(o, s, A) * 0.001 * r[0], a0 = 2 * Math.PI * r[1], dis = s.sapma.yay * 0.001 * r2[0], a1 = 2 * Math.PI * r2[1];
    const sag = Math.tan(ds[0] * A.sekmeOlcek * DER) + ic * Math.cos(a0) + dis * Math.cos(a1), yuk = Math.tan(ds[1] * A.sekmeOlcek * DER) + ic * Math.sin(a0) + dis * Math.sin(a1);
    const cy = Math.cos(o.yaw * DER), sy = Math.sin(o.yaw * DER), cp = Math.cos(o.pitch * DER), sp = Math.sin(o.pitch * DER);
    // bakış yönü + sağ vektör × sag + yukarı vektör × yuk
    const d = [cp * cy + sy * sag - cy * sp * yuk, cp * sy - cy * sag - sy * sp * yuk, sp + cp * yuk];
    const dl = Math.hypot(d[0], d[1], d[2]); d[0] /= dl; d[1] /= dl; d[2] /= dl;
    let t = gecis(D.kutular, g, d, s.delme || 0, GEC), kim = -1, bolge = '', hasar = 0, oldu = false;
    const H = D.hedefler || [];
    for (let i = 0; i < H.length; i++) {
      const q = H[i];
      if (!q.canli || q === o) continue;
      const c2 = (q.comelT || 0) * COMEL_INIS;
      for (let j = 0; j < BOLGE.length; j++) {
        const B = BOLGE[j], alt = B[0] === 'bacak' ? B[2] : B[2] - c2;
        const u = isinKutu(g[0], g[1], g[2], d[0], d[1], d[2], q.p[0] - B[1], q.p[1] - B[1], q.p[2] + alt, q.p[0] + B[1], q.p[1] + B[1], q.p[2] + B[3] - c2);
        if (u >= 0 && u < t) { t = u; kim = i; bolge = B[0]; }
      }
    }
    let n = null, del = 0, pay = 1;
    while (del < GEC.length && GEC[del].cik <= t + 1e-6) pay = GEC[del++].pay;   // hedefe varmadan geçilen siperler
    if (kim >= 0) {
      const q = H[kim];
      hasar = hasarVer(q, s.hasar * (bolge === 'kafa' ? s.kafa : bolge === 'karin' ? s.karin : bolge === 'bacak' ? s.bacak : 1) * Math.pow(s.dusus, t / 500) * pay, s.zirh, bolge);
      oldu = !q.canli;
      if (q.v) { q.v[0] *= 1 - s.darbe; q.v[1] *= 1 - s.darbe; if (!(q.darbe > s.darbe)) q.darbe = s.darbe; }   // vurulan yavaşlar
    } else if (t < Infinity) n = [vur.n[0], vur.n[1], vur.n[2]];
    const uz = t < Infinity ? t : 4096;
    c.sarjor--; o.atisNo++; o.sekme = Math.min(o.sekme + 1, s.sekme.sinir); o.sonAtes = 0; o.ceza += s.sapma.atis; o.sonraki += 60 / s.rpm; o.atesTampon = 0;
    if (s.durbun && o.durbun > 0) { o.durbunGeri = o.durbun; o.durbunGeriT = s.durbun.geri; o.durbun = 0; o.durbunT = 0; }   // atışta dürbün kapanır, az sonra kendiliğinden döner
    if (E) E.push({ t: 'ates', silah: o.silah, bas: g, bit: [g[0] + d[0] * uz, g[1] + d[1] * uz, g[2] + d[2] * uz], n, hedef: kim, bolge, hasar, oldu, mesafe: t, del });
  }
  const GEC = [];

  // Bombayı atar: cismi dünyaya koymak maçın (mac.js) ya da poligonun işidir, burada yalnız ilk yeri ve hızı bulunur (bkz. bomba.js).
  // Sol tık uzağa, sağ tık yakına ve alttan, ikisi birden ortaya. Atış bakışın biraz üstüne gider; atanın hızı da eklenir (koşarken daha uzağa).
  // Atışın ilk yeri ve hızı: { bas, hiz }. pim: 1 uzağa, 2 yakına, 3 orta. Bot da atmadan önce bununla dener.
  function atisIlk(o, y, pim, yaw, pitch, K, A) {
    const guc = pim === 1 ? 1 : pim === 2 ? 0 : 0.5, g = goz(o, A, false); g[2] -= 12 * (1 - guc) + 2;   // -2: cismin tabanı
    const e = (pitch + y.kalk * (90 - Math.abs(pitch)) / 90) * DER, ce = Math.cos(e), hiz = y.hiz * (0.3 + 0.7 * guc);
    const d = [ce * Math.cos(yaw * DER), ce * Math.sin(yaw * DER), Math.sin(e)];
    hedef[0] = g[0] + d[0] * 22; hedef[1] = g[1] + d[1] * 22; hedef[2] = g[2] + d[2] * 22;
    supur(K, g, hedef, 2, 4, iz);   // elden çıktığı yer: gözün 16 birim önü, duvara dayanmışsa duvarın önü
    const u = Math.max(0, iz.oran * 22 - 6);
    return { bas: [0, 1, 2].map(i => Math.fround(g[i] + d[i] * u)), hiz: [0, 1, 2].map(i => Math.fround(d[i] * hiz + o.v[i] * 1.25)) };
  }
  function firlat(o, s, c, D, A, E) {
    const y = s.atma, r = atisIlk(o, y, o.pim, o.yaw, o.pitch, D.kutular, A), no = o.atisNo++;
    if (o.elde) c.sarjor--;                  // poligonda (bütün silahlar elde) bomba bitmez
    o.pim = 0; o.pimT = 0; o.sonraki = y.sonra; o.sonAtes = 0; o.atesTampon = 0; o.saplaTampon = 0;
    if (E) E.push({ t: 'firlat', silah: o.silah, bas: r.bas, hiz: r.hiz, no });
  }

  // no numaralı silah alınabilir mi: taşınıyor ve (bombaysa) atılmamış
  function silahVar(o, no) { return (!o.elde || o.elde.indexOf(no) >= 0) && !(SILAHLAR[no].atma && o.cephane[no].sarjor <= 0); }
  function silahDegis(o, no, E) {
    // Bırakılan silahın atış arası beklemesi saklanır, alınanınki geri yüklenir: silahı çabuk değiştirip geri almak atışı hızlandırmaz.
    o.bekle[o.silah] = o.sonraki > 0 ? o.sonraki : 0;
    o.silah = no; o.cek = SILAHLAR[no].cek; o.doldur = 0; o.sekme = 0; o.ceza = 0; o.sonraki = o.bekle[no]; o.bekle[no] = 0; o.atesTampon = 0; o.saplaTampon = 0;
    o.durbun = 0; o.durbunT = 0; o.durbunGeri = 0; o.durbunGeriT = 0; o.pim = 0; o.pimT = 0;   // pimi çekili bomba bırakılınca atılmaz, elde kalır
    if (E) E.push({ t: 'silah', silah: no });
  }

  // Silahın bir tiki: silah değiştirme, dürbün, doldurma, ateş. Hareketten ayrıdır: çok oyunculu oyunda önce herkes hareket eder,
  // sonra herkes ateş eder; böylece aynı tikte iki oyuncu birbirini vurabilir (sıra kimseye üstünlük vermez).
  function silahAdim(o, k, dt, D, A, E) {
    if (o.canli === false) return;
    if (o.kor > 0) { o.kor -= dt; if (o.kor < 0) o.kor = 0; }
    if (k.silah >= 0 && k.silah < SILAHLAR.length && k.silah !== o.silah && silahVar(o, k.silah)) silahDegis(o, k.silah, E);
    const s = SILAHLAR[o.silah], c = o.cephane[o.silah];
    for (let i = 0; i < o.bekle.length; i++) if (o.bekle[i] > 0) o.bekle[i] -= dt;
    if (o.sonraki > 0) o.sonraki -= dt;
    if (o.cek > 0) o.cek -= dt;
    o.sonAtes += dt;
    cezaGuncelle(o, s, dt);
    if (s.yakin) {   // bıçak: sol tık (basılı tutulabilir) savurur, sağ tık saplar
      if (k.atesBas) o.atesTampon = 0.05; else if (o.atesTampon > 0) o.atesTampon -= dt;
      if (k.durbun) o.saplaTampon = 0.05; else if (o.saplaTampon > 0) o.saplaTampon -= dt;   // erken gelen sağ tık da boşa gitmez
      if (o.cek > 0 || o.sonraki > 0) return;
      if (k.ates || o.atesTampon > 0) bicakla(o, s, false, D, A, E);
      else if (o.saplaTampon > 0) bicakla(o, s, true, D, A, E);
      return;
    }
    if (s.atma) {   // bomba: basınca pim çekilir, bırakınca atılır (sol tık uzağa, sağ tık yakına, ikisi birden ortaya)
      if (o.cek > 0 || o.sonraki > 0) return;
      if (c.sarjor <= 0) { silahDegis(o, o.elde ? o.elde[0] : 0, E); return; }   // atıldı: ana silaha dönülür
      const tut = (k.ates || k.atesBas ? 1 : 0) | (k.durbun ? 2 : 0);
      if (tut && !o.pim) { o.pimT = 0; if (E) E.push({ t: 'pim', silah: o.silah }); }
      o.pim |= tut;
      if (o.pim) { o.pimT += dt; if (!tut && o.pimT >= s.atma.kur) firlat(o, s, c, D, A, E); }
      return;
    }
    if (o.sonAtes > s.top.gecikme && o.sekme > 0) { o.sekme -= (s.top.hiz + s.top.oran * o.sekme) * dt; if (o.sekme < 0) o.sekme = 0; }
    // dürbün: sağ tık kademeyi çevirir; atıştan sonra kendiliğinden döner; açıkken yavaş yavaş oturur
    if (s.durbun) {
      if (o.durbunGeriT > 0) { o.durbunGeriT -= dt; if (o.durbunGeriT <= 0) { if (o.durbunGeri > 0 && o.doldur <= 0) o.durbun = o.durbunGeri; o.durbunGeri = 0; o.durbunGeriT = 0; } }
      if (k.durbun && o.doldur <= 0 && o.cek <= 0) {
        o.durbun = (o.durbunGeri > 0 ? o.durbunGeri : o.durbun + 1) % (s.durbun.fov.length + 1); o.durbunGeri = 0; o.durbunGeriT = 0;
        if (o.durbun === 0) o.durbunT = 0;
        if (E) E.push({ t: 'durbun', kademe: o.durbun });
      }
      if (o.durbun > 0) { if (o.durbunT < 1) { o.durbunT += dt / s.durbun.sure; if (o.durbunT > 1) o.durbunT = 1; } } else o.durbunT = 0;
    }
    // Tıklama kısa süre bekletilir: tek atışlı silahta erken gelen tıklama boşa gitmez; otomatik silahta da
    // basılıp aynı tik içinde bırakılan çok kısa tıklama bir mermi atar.
    if (k.atesBas) o.atesTampon = 0.05; else if (o.atesTampon > 0) o.atesTampon -= dt;
    if (o.doldur > 0) {
      o.doldur -= dt;
      if (o.doldur <= 0) { o.doldur = 0; const n = Math.min(s.sarjor - c.sarjor, c.yedek); c.sarjor += n; c.yedek -= n; if (E) E.push({ t: 'doldu' }); }
      return;
    }
    const dolBasla = () => { o.doldur = s.doldur; o.atesTampon = 0; o.durbun = 0; o.durbunT = 0; o.durbunGeri = 0; o.durbunGeriT = 0; if (E) E.push({ t: 'doldur' }); };
    if (k.doldur && c.sarjor < s.sarjor && c.yedek > 0) { dolBasla(); return; }   // silah çekilirken de başlar
    if (o.cek > 0) return;
    const ister = (s.oto && k.ates) || o.atesTampon > 0;
    if (!ister) return;
    if (c.sarjor <= 0) {
      if (c.yedek > 0) dolBasla();
      else if (k.atesBas && E) E.push({ t: 'bos' });
      return;
    }
    if (o.sonraki > 0) return;
    atesEt(o, s, c, D, A, E);
  }

  // ---------- bir tik ----------

  // k (komut): { ileri: -1|0|1, yan: -1|0|1 (sağ artı), zipla, comel, yuru, ates (basılı), atesBas (bu tikte basıldı), doldur,
  //              silah (-1 = değişme), durbun (bu tikte sağ tık: dürbün; bıçakta ve bombada basılı tutulan sağ tık) }
  // D (dünya): { kutular: [{ a: [x0,y0,z0], b: [x1,y1,z1] }], hedefler: [{ p, can, canli, comelT?, v? }] }.  E: olayların eklendiği dizi (olmayabilir).
  // Hareketin bir tiki. Ölü oyuncu kıpırdamaz.
  function hareket(o, k, dt, D, A, E) {
    if (o.canli === false) return;
    const K = D.kutular, s = SILAHLAR[o.silah], h = A.en / 2, v = o.v, p = o.p;
    o.yuru = !!k.yuru;
    if (o.yorgun > 0) { o.yorgun -= A.yorgunGeri * dt; if (o.yorgun < 0) o.yorgun = 0; }
    if (o.darbe > 0) { o.darbe -= dt / A.darbeSure; if (o.darbe < 0) o.darbe = 0; }
    if (o.gorusKay !== 0) { const g = A.gorusHiz * dt; o.gorusKay = o.gorusKay > g ? o.gorusKay - g : o.gorusKay < -g ? o.gorusKay + g : 0; }
    comelGuncelle(o, k, dt, K, A);
    const b = o.comelik ? A.comelBoy : A.boy, taban = tabanHiz(o, s, A);
    const cy = Math.cos(o.yaw * DER), sy = Math.sin(o.yaw * DER);
    let wx = cy * k.ileri + sy * k.yan, wy = sy * k.ileri - cy * k.yan;
    const wl = Math.hypot(wx, wy);
    if (wl > 0) { wx /= wl; wy /= wl; }
    const yerdeydi = o.yerde;
    let dusus = 0;
    if (o.yerde && k.zipla) {
      if (A.bhopSinir > 0) { const sinir = A.bhopSinir * taban, hiz = Math.hypot(v[0], v[1]); if (hiz > sinir) { v[0] *= sinir / hiz; v[1] *= sinir / hiz; } }
      // Zıplama hızı yorgunlukla azalır; sonra zıplama bedeli eklenir. Ayaktayken bu tikte fazladan yarım tik yerçekimi uygulanır
      // (kaynak motorundaki sıra: önce yerçekiminin yarısı, sonra zıplama hızı eklenir; çömelikken hız doğrudan yazılır).
      const zh = Math.sqrt(2 * A.yercekimi * A.ziplamaBoyu);
      v[2] = zh * (1 - o.yorgun / 100) - (o.comelik || o.comelT > 0 ? 0 : A.yercekimi * dt * 0.5);
      o.yorgun += A.yorgunZipla * zh; if (o.yorgun > A.yorgunEn) o.yorgun = A.yorgunEn;
      o.yerde = false;
      if (s.sapma) o.ceza += s.sapma.havaIlk;   // zıplama isabeti bozar; ceza kendi süresiyle söner
      if (E) E.push({ t: 'zipla' });
    }
    if (o.yerde) {
      v[2] = 0;
      surtun(o, dt, A);
      // Duruşun hız payı: ayakta koşu 1, sessiz yürüme yuruCarpan; çömelince comelCarpan'a iner (çömelikken sessiz yürüme tuşu hızı ayrıca düşürmez).
      const yk = 1 - o.yorgun / 100, ayakta = k.yuru ? A.yuruCarpan : 1, durus = ayakta + (A.comelCarpan - ayakta) * o.comelT;
      const tamHiz = taban * durus * yk * yk * (1 - o.darbe);
      // dürbünü açık ağır keskin nişancı tüfeğiyle yürürken ya da çömelikken ivme duruşla değil silahın (dürbünlü) hızıyla ölçülür
      const agir = !!s.durbun && o.durbun > 0 && s.durbun.fov.length > 1 && taban * A.yuruCarpan < 110, comel = o.comelT > 0 || o.comelik;
      hizlan(o, wx, wy, wl > 0 ? tamHiz : 0, A.ivme, dt, A, k.yuru && !comel && !agir, comel && !agir, taban / A.kosu, tamHiz);
      // Yerde hız, silahın o anki en yüksek hızını (yorgunluk ve vurulma yavaşlaması dahil) geçemez: fazlası anında kırpılır.
      // Zıplayıp yere inince hızın bir anda düşmesi ve vurulunca "duvara çarpmış gibi" yavaşlama bundandır.
      let hiz = Math.hypot(v[0], v[1]);
      const tavan = taban * yk * yk * (1 - o.darbe);
      if (hiz > tavan && (A.yerKirp || o.darbe > 0)) { const c = tavan / hiz; v[0] *= c; v[1] *= c; hiz = tavan; }
      if (hiz < 1) { v[0] = v[1] = 0; }
      else {
        const z0 = p[2];
        hedef[0] = p[0] + v[0] * dt; hedef[1] = p[1] + v[1] * dt; hedef[2] = p[2];
        supur(K, p, hedef, h, b, iz);
        if (iz.oran === 1) { p[0] = hedef[0]; p[1] = hedef[1]; } else basamakKay(o, dt, K, A, h, b);
        yereYapis(o, K, A, h, b);
        const dz = p[2] - z0;
        if (dz > 0.01 || dz < -0.01) { o.gorusKay -= dz; const sinir = A.basamak * 2; if (o.gorusKay > sinir) o.gorusKay = sinir; else if (o.gorusKay < -sinir) o.gorusKay = -sinir; }
        if (hiz > A.kosu * s.hizPay * 0.6) { o.adimYol += hiz * dt; if (o.adimYol > 92) { o.adimYol = 0; if (E) E.push({ t: 'adim' }); } }   // eşik silahın dürbünsüz hızına göredir: dürbünle yavaş yürüyüş de sessizdir
      }
    } else {
      // Havada: yavaşça yükselirken ivmenin yalnız bir payı işler; çömelikken istenen hız çömelme çarpanıyla küçülür.
      const hy = v[2] > 0 && v[2] <= yukariEsik(A) ? A.havaYukari : 1;
      v[2] -= A.yercekimi * dt * 0.5;
      const istek = wl > 0 ? taban * (k.yuru ? A.yuruCarpan : 1) * (o.comelik ? A.comelCarpan : 1) : 0, vx = v[0], vy = v[1], hi = A.havaIvme * hy;
      havaHizlan(o, wx, wy, istek, hi, dt, A);
      if (A.duvarKes && wx && wy && (v[0] !== vx || v[1] !== vy)) {
        // Duvar, ona doğru olan hızı her adımda sıfırlar; itme de her adımda yeniden, duvar boyunca pay katarak hız eklerdi. Duvara doğru itme kalır (sandığın üstüne
        // zıplarken gerekir), duvar boyunca hız ise yalnız o yöne basılan pay kadar artar. Köşede (iki duvar) yapılacak bir şey yoktur.
        const kx = !sigar(K, p[0] + (wx > 0 ? 0.1 : -0.1), p[1], p[2], h, b), ky = !sigar(K, p[0], p[1] + (wy > 0 ? 0.1 : -0.1), p[2], h, b);
        if (kx && !ky) { v[1] = vy; const sx = v[0]; havaHizlan(o, 0, wy > 0 ? 1 : -1, istek * Math.abs(wy), hi, dt, A); v[0] = sx; }
        else if (ky && !kx) { v[0] = vx; const sy = v[1]; havaHizlan(o, wx > 0 ? 1 : -1, 0, istek * Math.abs(wx), hi, dt, A); v[1] = sy; }
      }
      dusus = -v[2];
      kay(o, dt, K, h, b);
      v[2] -= A.yercekimi * dt * 0.5;
    }
    yerBak(o, K, h, b, A);
    if (o.yerde) {
      if (!yerdeydi) {
        o.yorgun += A.yorgunInis * Math.max(0, dusus); if (o.yorgun > A.yorgunEn) o.yorgun = A.yorgunEn;
        if (s.sapma) o.ceza += (s.sapma.inisAcik !== undefined && !(o.durbun > 0) ? s.sapma.inisAcik : s.sapma.inis) * Math.max(0, dusus);   // iniş isabeti bozar; ceza kendi süresiyle söner
        o.adimYol = 0;
        if (E) E.push({ t: 'inis', hiz: dusus });
      }
      v[2] = 0;
    }
    if (o.sikisti) {   // olmaması gerekir; olursa oyuncuyu yukarı doğru ilk boş yere çıkar
      o.sikisti = false;
      for (let i = 1; i <= 48; i++) if (sigar(K, p[0], p[1], p[2] + i, h, b)) { p[2] += i; break; }
    }
  }

  // Tek oyunculu kullanım: hareket ve silah aynı çağrıda.
  function adim(o, k, dt, D, A, E) {
    hareket(o, k, dt, D, A, E);
    silahAdim(o, k, dt, D, A, E);
  }

  function komut() { return { ileri: 0, yan: 0, zipla: false, comel: false, yuru: false, ates: false, atesBas: false, doldur: false, silah: -1, durbun: false }; }

  return { TIK, EPS, AYAR, ZIPLA, ayarKur, SILAHLAR, BOLGE, DERECE, oyuncu, komut, adim, hareket, silah: silahAdim, goz, desen, sapma, atisCezasi, hasarVer, tabanHiz, vurusKutulari, rastgele, supur, sigar, isin, isinKutu, gecis, silahVar, silahDegis, atisIlk };
});
