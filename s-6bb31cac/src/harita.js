// Meydan: haritalar. Poligon (antrenman alanı), Çarşı ve Harman (1v1 düello arenaları). Hepsi eksenlere paralel kutulardan oluşur.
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
  const DEL = { sandik: 1, saman: 0.8, fici: 1.2 }, SERT = [R.duvar, R.bolme, R.koyu, R.gri];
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

  return { R, poligon, carsi, harman };
});
