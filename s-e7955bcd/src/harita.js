// Meydan: haritalar. Poligon (antrenman alanı) ve 1v1 düello arenaları: Harman, Çarşı, Burç, Han, Dam. Hepsi eksenlere paralel kutulardan oluşur.
// kutular: katı (oyuncu ve mermi çarpar; del değeri olanlardan mermi geçer).  sus: yalnız görüntü (zemin çizgileri, nişan çerçevesi); çarpışmaya girmez.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur();
  else kok.HARITA = kur();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const R = {
    zemin: [0.80, 0.78, 0.74], avlu: [0.77, 0.75, 0.71], atis: [0.72, 0.76, 0.81], hareket: [0.73, 0.79, 0.73],
    duvar: [0.91, 0.90, 0.87], bolme: [0.84, 0.83, 0.80], koyu: [0.21, 0.26, 0.34], gri: [0.55, 0.58, 0.62],
    turkuaz: [0.16, 0.68, 0.63], turuncu: [0.93, 0.52, 0.22], sari: [0.94, 0.77, 0.26], kirmizi: [0.86, 0.31, 0.28],
    yesil: [0.33, 0.70, 0.41], beyaz: [0.97, 0.96, 0.94], cizgi: [0.28, 0.33, 0.42]
  };

  // Merminin geçebildiği kutular: çizimde ahşap, saman ya da sac görünenler (g/dunya.js, yiginKur ile aynı ayrım). del: içeride gidilen her birimin
  // kaç birim tahtaya denk olduğu. Taş, sıva ve zemin mermiyi durdurur (del yok).
  const DEL = { sandik: 1, boyali: 1, perde: 1, kalas: 1, saman: 0.8, fici: 1.2 }, SERT = [R.duvar, R.bolme, R.koyu, R.gri];
  function gecirgen(K) { for (const k of K) { if (k.b[2] <= 0.001) continue; const d = k.g ? DEL[k.g] : SERT.indexOf(k.renk) >= 0 ? 0 : 1; if (d) k.del = d; } return K; }

  function poligon() {
    const K = [], sus = [];
    const kutu = (x0, y0, z0, x1, y1, z1, renk) => K.push({ a: [x0, y0, z0], b: [x1, y1, z1], renk });
    const iz = (x0, y0, x1, y1, renk, z) => sus.push({ a: [x0, y0, (z || 0)], b: [x1, y1, (z || 0) + 0.5], renk });

    // zeminler (üstleri z = 0)
    kutu(-1280, -896, -32, -600, 896, 0, R.zemin);     // giriş
    kutu(-600, -248, -32, 1280, 248, 0, R.avlu);       // avlu
    kutu(-600, -896, -32, 1280, -248, 0, R.atis);      // atış alanı
    kutu(-600, 248, -32, 1280, 896, 0, R.hareket);     // hareket alanı
    // dış duvarlar
    kutu(-1312, -928, -32, -1280, 928, 320, R.duvar);
    kutu(1280, -928, -32, 1312, 928, 320, R.duvar);
    kutu(-1280, -928, -32, 1280, -896, 320, R.duvar);
    kutu(-1280, 896, -32, 1280, 928, 320, R.duvar);
    // alanları ayıran bölmeler (batı ucu açık: girişten geçilir)
    kutu(-600, -264, 0, 1280, -248, 144, R.bolme);
    kutu(-600, 248, 0, 1280, 264, 144, R.bolme);

    // ---- atış alanı (güney) ----
    iz(-600, -896, -584, -264, R.turuncu);                              // atış çizgisi (x = -584)
    for (const x of [-84, 416, 916]) iz(x - 4, -896, x + 4, -264, R.cizgi);   // 500, 1000, 1500 birim
    // desen panosu: girişin güney duvarı. Yerdeki işaretler duvara 250 ve 500 birim.
    iz(-1032, -428, -968, -364, R.turuncu); iz(-1032, -678, -968, -614, R.sari);
    for (const [x0, z0, x1, z1] of [[-1012, 74, -988, 76], [-1012, 52, -988, 54], [-1012, 54, -1010, 74], [-990, 54, -988, 74]])
      sus.push({ a: [x0, -896, z0], b: [x1, -895.4, z1], renk: R.kirmizi });   // nişan çerçevesi (göz hizası)

    // ---- hareket alanı (kuzey) ----
    for (let i = 0; i < 6; i++) kutu(-400 + 32 * i, 320, 0, -368 + 32 * i, 448, 16 * (i + 1), i % 2 ? R.gri : R.bolme);   // merdiven
    kutu(-208, 320, 0, 48, 448, 96, R.koyu);            // sahanlık
    kutu(198, 320, 0, 326, 448, 96, R.yesil);           // atlama: boşluk 150
    kutu(511, 320, 0, 639, 448, 96, R.sari);            // boşluk 185
    kutu(854, 320, 0, 982, 448, 96, R.kirmizi);         // boşluk 215
    // yükseklik sandıkları: yeşil ayakta zıplayarak, sarı çömelerek zıplayarak çıkılır, kırmızıya doğrudan çıkılmaz
    [[-400, 32, R.yesil], [-240, 48, R.yesil], [-80, 56, R.yesil], [80, 60, R.sari], [240, 64, R.sari], [400, 72, R.kirmizi]]
      .forEach(([x, yuk, renk]) => kutu(x, 560, 0, x + 96, 656, yuk, renk));
    // çömelme tüneli (boşluk 56: ayakta geçilmez)
    kutu(600, 528, 0, 856, 544, 56, R.gri); kutu(600, 640, 0, 856, 656, 56, R.gri); kutu(600, 528, 56, 856, 656, 96, R.koyu);
    // hız şeridi: kuzey duvarı boyunca, her 256 birimde çizgi
    for (let x = -512; x <= 1280; x += 256) iz(x - 3, 760, x + 3, 896, R.cizgi);

    // ---- avlu (orta): düello düzeninin küçük bir örneği, merkeze göre simetrik ----
    kutu(296, -80, 0, 424, 80, 112, R.koyu);            // orta blok
    kutu(104, 96, 0, 168, 160, 64, R.turuncu); kutu(552, -160, 0, 616, -96, 64, R.turuncu);     // sandıklar
    kutu(168, 96, 0, 216, 160, 32, R.yesil); kutu(504, -160, 0, 552, -96, 32, R.yesil);         // basamak sandıkları
    kutu(136, -208, 0, 152, -48, 40, R.turkuaz); kutu(568, 48, 0, 584, 208, 40, R.turkuaz);     // alçak duvarlar
    kutu(952, -248, 0, 968, 248, 16, R.bolme); kutu(968, -248, 0, 984, 248, 32, R.gri); kutu(984, -248, 0, 1280, 248, 48, R.bolme);   // doğu sekisi

    return {
      ad: 'Poligon', kutular: gecirgen(K), bombaSinir: [-1280, -896, 1280, 896], sus, sis: [0.74, 0.83, 0.91],
      dogus: { p: [-1100, 0, 0.03125], yaw: 0 },
      // kuklalar: sabit durur, gezen iki nokta arasında yürür, cikan siperin arkasından çıkıp geri girer
      kuklalar: [
        { tip: 'sabit', p: [-84, -420, 0] },
        { tip: 'sabit', p: [416, -560, 0] },
        { tip: 'sabit', p: [916, -700, 0] },
        { tip: 'gezen', a: [520, -840, 0], b: [520, -320, 0], hiz: 140 },
        { tip: 'gezen', a: [1000, -840, 0], b: [1000, -320, 0], hiz: 215, kararsiz: true },
        { tip: 'gezen', a: [250, -200, 0], b: [250, 200, 0], hiz: 215, kararsiz: true },
        { tip: 'cikan', p: [470, 0, 0], yan: 140, hiz: 215 },
        { tip: 'sabit', p: [1100, 0, 48] }
      ]
    };
  }

  // Çarşı: 1v1 düello arenası. Merkeze göre simetriktir (180 derece döndürülünce kendisiyle çakışır), iki taraf için de aynıdır.
  // Batı yarısı turkuaz, doğu yarısı turuncu işaretlidir. Üç yol var: kuzey, orta, güney.
  function carsi() {
    const K = [], sus = [];
    const kutu = (x0, y0, z0, x1, y1, z1, renk) => K.push({ a: [x0, y0, z0], b: [x1, y1, z1], renk });
    const cift = (x0, y0, z0, x1, y1, z1, renk, renk2) => { kutu(x0, y0, z0, x1, y1, z1, renk); kutu(-x1, -y1, z0, -x0, -y0, z1, renk2 || renk); };
    const iz = (x0, y0, x1, y1, renk) => sus.push({ a: [x0, y0, 0], b: [x1, y1, 0.5], renk });
    const ciftIz = (x0, y0, x1, y1, renk, renk2) => { iz(x0, y0, x1, y1, renk); iz(-x1, -y1, -x0, -y0, renk2 || renk); };

    kutu(-896, -576, -32, 896, 576, 0, R.avlu);                       // zemin
    kutu(-928, -608, -32, -896, 608, 288, R.duvar); kutu(896, -608, -32, 928, 608, 288, R.duvar);   // dış duvarlar
    kutu(-896, -608, -32, 896, -576, 288, R.duvar); kutu(-896, 576, -32, 896, 608, 288, R.duvar);
    kutu(-72, -72, 0, 72, 72, 168, R.koyu);                           // orta blok: iki doğuş noktası birbirini görmez

    cift(-592, -240, 0, -560, 48, 104, R.bolme);                      // üs duvarı: doğuş noktasının önü
    cift(-448, -448, 0, -384, -384, 144, R.gri);                      // güney yolunun direği
    cift(-304, -336, 0, -144, -312, 56, R.turkuaz, R.turuncu);        // alçak duvar: çömelince tam siper
    cift(-264, -40, 0, -200, 24, 72, R.turkuaz, R.turuncu);           // orta sandık: ayakta tam siper
    cift(-432, 176, 0, -352, 256, 64, R.turkuaz, R.turuncu);          // kafa sandığı: üstünden bakılır, yalnız kafa görünür
    cift(-352, 176, 0, -304, 224, 32, R.yesil);                       // basamak sandığı
    cift(-240, 304, 0, -32, 328, 128, R.bolme);                       // kuzey yolunu ortadan ayıran duvar
    cift(-896, 384, 0, -640, 576, 48, R.gri);                         // köşe sekisi
    cift(-640, 384, 0, -608, 576, 32, R.bolme); cift(-608, 384, 0, -576, 576, 16, R.gri);   // sekinin basamakları
    cift(-768, 416, 48, -712, 472, 88, R.turkuaz, R.turuncu);         // seki üstündeki sandık

    ciftIz(-832, -152, -720, -40, R.turkuaz, R.turuncu);              // doğuş noktalarının yer işareti
    iz(-4, -576, 4, -72, R.cizgi); iz(-4, 72, 4, 576, R.cizgi);       // orta çizgi

    return {
      ad: 'Çarşı', kutular: gecirgen(K), sus, sis: [0.76, 0.82, 0.88],
      sinir: [-896, -576, 896, 576],
      // doğuşta bakış, önündeki siper duvarına değil duvarın ucundaki açıklığa dönüktür
      dogus: [{ p: [-776, -96, 0.03125], yaw: 40 }, { p: [776, 96, 0.03125], yaw: 220 }],
      // botun dolaşırken uğradığı yerler (batı yarısı; doğudakiler simetriğidir)
      noktalar: [[-776, -96], [-480, 112], [-480, -320], [-128, 440], [-160, -120], [-700, 300], [0, -200],
        [776, 96], [480, -112], [480, 320], [128, -440], [160, 120], [700, -300], [0, 200]]
    };
  }

  // Harman: açık 1v1 nişan arenası. Merkeze göre simetriktir. Üsler iki uçtadır (aralarında 1280 birim); her üssün önünde tam boy
  // bir duvar, iki yanında arkasında çömelinen alçak duvarlar durur. Üsten çıkınca karşı üs görünür: düello uzaktan başlar,
  // ortadaki sandıklar yaklaşmak isteyene siper olur.
  // Siper boyları: 56 çömelince tam siper (ayakta göğüs ve kafa açıkta kalır, üstünden ateş edilir, üstüne zıplanır);
  // 88 ve üstü ayakta tam siper.
  function harman() {
    // g: görünüm türü (çizim katmanı bunu okur; çarpışmayı etkilemez)
    const K = [], sus = [];
    const kutu = (x0, y0, z0, x1, y1, z1, renk, g) => { const k = { a: [x0, y0, z0], b: [x1, y1, z1], renk }; if (g) k.g = g; K.push(k); };
    const cift = (x0, y0, z0, x1, y1, z1, renk, renk2, g) => { kutu(x0, y0, z0, x1, y1, z1, renk, g); kutu(-x1, -y1, z0, -x0, -y0, z1, renk2 || renk, g); };
    const iz = (x0, y0, x1, y1, renk) => sus.push({ a: [x0, y0, 0], b: [x1, y1, 0.5], renk });
    const ciftIz = (x0, y0, x1, y1, renk, renk2) => { iz(x0, y0, x1, y1, renk); iz(-x1, -y1, -x0, -y0, renk2 || renk); };

    kutu(-768, -512, -32, 768, 512, 0, R.zemin);                      // zemin
    kutu(-800, -544, -32, -768, 544, 288, R.duvar); kutu(768, -544, -32, 800, 544, 288, R.duvar);   // dış duvarlar
    kutu(-768, -544, -32, 768, -512, 288, R.duvar); kutu(-768, 512, -32, 768, 544, 288, R.duvar);
    kutu(-48, -48, 0, 48, 48, 64, R.koyu, 'kuyu');                    // orta kuyu (kapalı): üstünden yalnız kafa görünür

    cift(-544, -112, 0, -520, 112, 112, R.bolme, null, 'duvar');      // üs duvarı: doğuş noktasının önü, ayakta tam siper
    cift(-544, 208, 0, -520, 400, 56, R.turkuaz, R.turuncu, 'tas');   // üssün kuzey alçak duvarı
    cift(-544, -336, 0, -520, -208, 56, R.turkuaz, R.turuncu, 'tas'); // üssün güney alçak duvarı
    cift(-304, 176, 0, -224, 256, 88, R.gri, null, 'saman');          // ara bölgenin saman balyaları: ayakta tam siper
    cift(-304, 256, 0, -256, 304, 44, R.yesil, null, 'saman');        // balyaların basamağı
    cift(-208, -320, 0, -144, -256, 56, R.turkuaz, R.turuncu, 'sandik');   // ara bölgenin alçak sandığı
    cift(-416, -64, 0, -368, -16, 56, R.turkuaz, R.turuncu, 'sandik');     // üs duvarının önündeki sandık
    cift(-764, 470, 0, -734, 500, 34, R.gri, null, 'fici'); cift(-730, 478, 0, -700, 508, 34, R.gri, null, 'fici');   // köşe fıçıları

    ciftIz(-704, -64, -576, 64, R.turkuaz, R.turuncu);                // doğuş noktalarının yer işareti
    iz(-4, -512, 4, -48, R.cizgi); iz(-4, 48, 4, 512, R.cizgi);       // orta çizgi

    return {
      ad: 'Harman', kutular: gecirgen(K), sus, sis: [0.80, 0.84, 0.88],
      sinir: [-768, -512, 768, 512],
      // doğuşta bakış, üs duvarının kuzey ucundaki açıklığa dönüktür
      dogus: [{ p: [-640, 0, 0.03125], yaw: 55 }, { p: [640, 0, 0.03125], yaw: 235 }],
      noktalar: [[-640, 0], [-600, 300], [-600, -270], [-340, 120], [-150, 380], [-260, -400], [-110, -120],
        [640, 0], [600, -300], [600, 270], [340, -120], [150, -380], [260, 400], [110, 120]]
    };
  }

  // Merkeze göre simetrik arena kurmanın ortak araçları. cift: kutuyu ve 180 derece dönmüş eşini koyar (renk2: eşin rengi).
  // merdiven: x yönünde inen basamaklar; ust yüksekliğindeki kenardan (x0) başlar, yon (+1, -1) yönüne iner; her basamak 16 yüksek, en birim derindir.
  function kurucu() {
    const K = [], sus = [];
    const kutu = (x0, y0, z0, x1, y1, z1, renk, g) => { const k = { a: [x0, y0, z0], b: [x1, y1, z1], renk }; if (g) k.g = g; K.push(k); };
    const cift = (x0, y0, z0, x1, y1, z1, renk, g, renk2) => { kutu(x0, y0, z0, x1, y1, z1, renk, g); kutu(-x1, -y1, z0, -x0, -y0, z1, renk2 || renk, g); };
    const iz = (x0, y0, x1, y1, renk, z) => sus.push({ a: [x0, y0, z || 0], b: [x1, y1, (z || 0) + 0.5], renk });
    const ciftIz = (x0, y0, x1, y1, renk, renk2, z) => { iz(x0, y0, x1, y1, renk, z); iz(-x1, -y1, -x0, -y0, renk2 || renk, z); };
    const duvarlar = (x, y, h) => { kutu(-x - 32, -y - 32, -32, -x, y + 32, h, R.duvar); kutu(x, -y - 32, -32, x + 32, y + 32, h, R.duvar); kutu(-x, -y - 32, -32, x, -y, h, R.duvar); kutu(-x, y, -32, x, y + 32, h, R.duvar); };
    const merdiven = (x0, y0, y1, ust, en, yon) => { for (let i = 1, n = ust / 16 - 1; i <= n; i++) { const a = x0 + yon * en * (i - 1), b = a + yon * en; cift(Math.min(a, b), y0, 0, Math.max(a, b), y1, ust - 16 * i, R.gri, 'basamak'); } };
    const merdivenY = (y0, x0, x1, ust, en, yon) => { for (let i = 1, n = ust / 16 - 1; i <= n; i++) { const a = y0 + yon * en * (i - 1), b = a + yon * en; cift(x0, Math.min(a, b), 0, x1, Math.max(a, b), ust - 16 * i, R.gri, 'basamak'); } };
    return { K, sus, kutu, cift, iz, ciftIz, duvarlar, merdiven, merdivenY };
  }

  // Burç: uzun keskin nişancı arenası. İki uçta 96 birim yüksek surlar, arada hendek; surları ortadan ahşap bir köprü bağlar, köprünün ortasında
  // dar kapılı bir kule durur. Yukarıda mazgalların arkasından uzak atış, aşağıda yıkıntıların arasından yaklaşma. Kuleden yalnız kapı aralığı görünür.
  function burc() {
    const { K, sus, kutu, cift, iz, ciftIz, duvarlar, merdiven } = kurucu();
    kutu(-1024, -448, -32, 1024, 448, 0, R.zemin); duvarlar(1024, 448, 320);
    cift(-1024, -448, 0, -736, 448, 96, R.gri, 'sur');                       // sur
    merdiven(-736, -448, -336, 96, 28, 1);                                   // surdan hendeğe inen merdiven (batıda güneyde, doğuda kuzeyde)
    cift(-852, -76, 96, -828, 76, 200, R.bolme, 'mazgal');                   // doğuş noktasının önündeki siper duvarı
    for (const [y0, y1, h] of [[-328, -264, 96], [-200, -104, 56], [-104, -40, 96], [40, 104, 96], [104, 200, 56], [264, 328, 96], [328, 384, 56]])
      cift(-760, y0, 96, -736, y1, 96 + h, R.bolme, 'mazgal');               // mazgal dişleri: 96 ayakta tam siper, 56 çömelince tam siper
    cift(-736, -40, 80, -72, 40, 96, R.turuncu, 'kalas');                    // ahşap köprü (altından geçilir)
    cift(-424, -28, 0, -376, 28, 80, R.gri, 'ayak');                         // köprü ayağı
    cift(-72, -88, 0, 72, -30, 232, R.koyu, 'kule');                         // kapı kulesinin iki yanı
    kutu(-72, -30, 0, 72, 30, 96, R.koyu, 'kule'); kutu(-72, -30, 184, 72, 30, 232, R.koyu, 'kule');   // kapının eşiği ve üstü
    // hendek: aşağıdakini surdan saklayan yüksek siperler ve alçak sandıklar
    cift(-552, -448, 0, -528, -344, 120, R.gri, 'tas');                      // merdivenin dibini karşı surdan saklar
    cift(-408, -312, 0, -384, -168, 112, R.gri, 'tas');                      // yıkıntı duvarı
    cift(-212, -432, 0, -148, -368, 64, R.turkuaz, 'sandik'); cift(-148, -432, 0, -108, -392, 32, R.yesil, 'sandik');
    cift(-40, -272, 0, 40, -192, 96, R.gri, 'saman');
    cift(176, -416, 0, 240, -352, 56, R.turuncu, 'sandik');
    cift(344, -232, 0, 368, -88, 112, R.gri, 'tas');
    cift(520, -448, 0, 600, -384, 88, R.gri, 'saman');
    cift(680, -440, 0, 736, -384, 44, R.turuncu, 'sandik');                  // zıplayarak sura çıkılan sandık
    ciftIz(-984, -56, -872, 56, R.turkuaz, R.turuncu, 96);
    iz(-4, -448, 4, -88, R.cizgi); iz(-4, 88, 4, 448, R.cizgi);
    return {
      ad: 'Burç', tarz: 'sur', kutular: gecirgen(K), sus, sis: [0.80, 0.84, 0.88], sinir: [-1024, -448, 1024, 448], katli: true, enYuksek: 100,
      dogus: [{ p: [-928, 0, 96.03125], yaw: 55 }, { p: [928, 0, 96.03125], yaw: 235 }],
      noktalar: [[-928, 0, 96], [-790, 232, 96], [-790, -232, 96], [-500, -290, 0], [-460, -390, 0], [-250, -110, 0], [-440, 330, 0], [-150, 200, 0], [-160, 0, 96],
        [928, 0, 96], [790, -232, 96], [790, 232, 96], [500, 290, 0], [460, 390, 0], [250, 110, 0], [440, -330, 0], [150, -200, 0], [160, 0, 96]]
    };
  }

  // Han: dar ve hızlı arena (kervansaray avlusu). Ortada şadırvan, çevresinde çarkıfelek gibi dizilmiş dört duvar: her köşeden iki yana çıkılır, karşı köşe
  // hiç görünmez. Dışta dört sütun, doğulmayan iki köşede alçak birer seki.
  function han() {
    const { K, sus, kutu, cift, iz, ciftIz, duvarlar } = kurucu();
    kutu(-480, -480, -32, 480, 480, 0, R.avlu); duvarlar(480, 480, 288);
    kutu(-72, -72, 0, 72, 72, 40, R.beyaz, 'sadirvan'); kutu(-20, -20, 40, 20, 20, 200, R.beyaz, 'sutun');
    cift(-272, -232, 0, -80, -208, 120, R.bolme, 'hanDuvar'); cift(208, -272, 0, 232, -80, 120, R.bolme, 'hanDuvar');   // çarkıfeleğin kolları
    cift(-360, -20, 0, -320, 20, 200, R.gri, 'sutun'); cift(-20, -360, 0, 20, -320, 200, R.gri, 'sutun');
    cift(-152, -312, 0, -96, -256, 56, R.turkuaz, 'sandik'); cift(256, -152, 0, 312, -96, 56, R.turuncu, 'sandik');     // kolların arkasındaki sandıklar: üstünden kafa görünür
    cift(-480, 336, 0, -336, 480, 48, R.gri, 'tas'); cift(-336, 336, 0, -312, 480, 32, R.gri, 'basamak'); cift(-312, 336, 0, -288, 480, 16, R.gri, 'basamak');
    cift(-480, 100, 0, -424, 156, 44, R.gri, 'saman'); cift(-156, 424, 0, -100, 480, 44, R.gri, 'saman');
    ciftIz(-464, -464, -352, -352, R.turkuaz, R.turuncu);
    return {
      ad: 'Han', tarz: 'han', kutular: gecirgen(K), sus, sis: [0.82, 0.83, 0.84], sinir: [-480, -480, 480, 480],
      dogus: [{ p: [-408, -408, 0.03125], yaw: 45 }, { p: [408, 408, 0.03125], yaw: 225 }],
      noktalar: [[-408, -408], [-400, 60], [-400, 270], [-270, 210], [-120, -150], [60, -400], [-150, 150], [408, 408], [400, -60], [400, -270], [270, -210], [120, 150], [-60, 400], [150, -150]]
    };
  }

  // Dam: çatıdan çatıya. Damlar 112 birim yüksektedir; aralıklar koşup zıplayarak (160) ya da hızlanarak (bunnyhop) geçilir, tahta kalaslar yavaş ama güvenli yoldur.
  // Sokağa düşen merdivenle geri çıkar.
  function dam() {
    const { K, sus, kutu, cift, iz, ciftIz, duvarlar, merdivenY } = kurucu(), H = 112;
    kutu(-800, -512, -32, 800, 512, 0, R.avlu); duvarlar(800, 512, 336);
    cift(-800, -96, 0, -512, 352, H, R.bolme, 'dam', R.bolme);               // doğulan dam
    cift(-352, 208, 0, -64, 512, H, R.bolme, 'dam');                         // ikinci dam
    kutu(-128, -96, 0, 128, 96, H, R.bolme, 'dam');                          // orta dam
    cift(224, 320, 0, 560, 512, H, R.bolme, 'dam');                          // uzak dam: ikinci damdan yalnız hızlanarak atlanır (288), karşı damdan kalasla geçilir
    merdivenY(-96, -800, -704, H, 24, -1);                                   // sokaktan dama merdiven
    cift(-512, 256, H - 8, -352, 304, H, R.turuncu, 'kalas'); cift(-116, 96, H - 8, -76, 208, H, R.turuncu, 'kalas');   // tahta kalaslar
    cift(516, 96, H - 8, 556, 320, H, R.turuncu, 'kalas');
    kutu(-40, -40, H, 40, 40, 232, R.koyu, 'baca');                          // orta damın kulesi
    cift(-568, 40, H, -544, 216, H + 96, R.bolme, 'korkuluk');               // doğuşun önündeki siper
    cift(-672, -88, H, -632, -48, H + 88, R.gri, 'baca');
    cift(-304, 400, H, -240, 464, H + 64, R.gri, 'sandik'); cift(-136, 232, H, -96, 272, H + 88, R.gri, 'baca');
    cift(384, 344, H, 448, 408, H + 56, R.turkuaz, 'sandik');
    // sokak: yaklaşanı saklayan siperler; köşedeki iki sandıktan zıplayarak uzak dama çıkılır
    cift(-360, -232, 0, -296, -168, 64, R.turkuaz, 'sandik'); cift(-520, -320, 0, -440, -264, 88, R.gri, 'saman'); cift(-140, -330, 0, -116, -200, 96, R.gri, 'tas');
    cift(-440, 60, 0, -376, 124, 88, R.gri, 'sandik'); cift(-608, -480, 0, -560, -432, 76, R.turuncu, 'sandik'); cift(-656, -480, 0, -608, -432, 40, R.yesil, 'sandik');
    ciftIz(-776, 72, -664, 184, R.turkuaz, R.turuncu, H);
    return {
      ad: 'Dam', tarz: 'dam', kutular: gecirgen(K), sus, sis: [0.80, 0.84, 0.88], sinir: [-800, -512, 800, 512], katli: true, enYuksek: 116,
      dogus: [{ p: [-720, 128, H + 0.03125], yaw: 40 }, { p: [720, -128, H + 0.03125], yaw: 220 }],
      noktalar: [[-720, 128, H], [-560, 300, H], [-200, 320, H], [-90, 40, H], [-752, -330, 0], [-560, -200, 0], [-430, -40, 0], [-250, 60, 0], [-220, -270, 0], [-400, -446, H],
        [720, -128, H], [560, -300, H], [200, -320, H], [90, -40, H], [752, 330, 0], [560, 200, 0], [430, 40, 0], [250, -60, 0], [220, 270, 0], [400, 446, H]]
    };
  }

  return { R, poligon, carsi, harman, burc, han, dam };
});
