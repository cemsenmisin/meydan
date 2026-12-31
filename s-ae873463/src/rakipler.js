// Meydan: er meydanının on rakibi. Saf veri: her birinin arenası, maç ayarı ve bot huyları. Yazıları (cazgırın dizeleri, sözleri, yıldızları) kariyer.js'tedir.
// Güç, "Orta" bir oyuncunun o rakibe karşı tur kazanma payıyla ayarlandı (test/rakip.test.js): ilk rakip kolay, son rakip zor; her biri başka bir şey ister.
//   mac: MAC.yeni seçenekleri (0. koltuk oyuncu).  sv: bot ayarı; ikiz varsa koltuk başına dizi; işlevse oyuncunun gücünü alır.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('./bot.js'));
  else kok.RAKIPLER = kur(kok.BOT);
})(typeof self !== 'undefined' ? self : this, function (BOT) {
  'use strict';
  const G = BOT.guc;
  const LISTE = [
    { kod: 'cirak', ad: 'Çırak', boy: 0, arena: 'harman', mac: { hedef: 3, duzen: 'tufek', zirhK: [true, false] },
      sv: G(0, { tepki: 0.5, sabir: 0, inat: 1.6, kacamak: 0, comel: 0 }) },
    { kod: 'postaci', ad: 'Postacı', boy: 0, arena: 'carsi', mac: { hedef: 4, duzen: 'tufek', duzenK: [null, 'hafif'] },
      sv: G(0.5, { sabir: 0, inat: 0.7, kos: 2.4, kacamak: 0.6, tara: 20 }) },
    { kod: 'bekci', ad: 'Bekçi', boy: 1, arena: 'carsi', mac: { hedef: 4, duzen: 'tufek' },
      sv: G(0.8, { sabir: 1, tut: [9, 9], donus: 5, enHiz: 260, tara: 10 }) },
    { kod: 'kasap', ad: 'Kasap', boy: 1, arena: 'han', mac: { hedef: 4, duzen: 'tabanca', duzenK: [null, 'bicak'], canK: [100, 200] },
      sv: G(2, { sabir: 0, zikzak: 0.85, sessiz: 0 }) },
    { kod: 'kartalci', ad: 'Kartalcı', boy: 2, arena: 'burc', mac: { hedef: 5, duzen: 'tufek', duzenK: [null, 'nisanci'] },
      sv: G(1.2, { sabir: 0.9, tut: [6, 8], kacamak: 0.9 }) },
    { kod: 'sisci', ad: 'Sisçi', boy: 2, arena: 'carsi', mac: { hedef: 5, duzen: 'tufek', bomba: true },
      sv: G(1.15, { bomba: 1, sakin: 1, sabir: 0, acilis: true }) },
    { kod: 'ikizler', ad: 'İkizler', boy: 3, arena: 'harman', mac: { hedef: 5, duzen: 'tufek', oyuncu: 4, yok: [2], duzenK: [null, 'hafif', null, 'hafif'] },
      sv: [G(0.45, { sabir: 0, kos: 1.6 }), null, G(0.45, { sabir: 0, kos: 1.6 })] },
    { kod: 'cambaz', ad: 'Cambaz', boy: 3, arena: 'dam', mac: { hedef: 5, duzen: 'tufek', duzenK: [null, 'hafif'] },
      sv: G(2, { sabir: 0.05, sek: 1, kos: 1.8, inat: 1.2 }) },
    { kod: 'ayna', ad: 'Ayna', boy: 4, arena: 'han', mac: { hedef: 5, duzen: 'tufek', ayni: true },
      sv: guc => G(Math.max(0.6, guc)) },
    { kod: 'pehlivan', ad: 'Başpehlivan', boy: 4, arena: 'burc', mac: { hedef: 7, duzen: 'karisik' },
      sv: G(2.6, { sabir: 0.4 }) }
  ];
  // Oyuncunun gücü bu sayıyla karşılaştırılır (0 kolay … 3 usta): ölçülen tur payından geri hesaplandı. Ayna'nınki oyuncunun kendi gücüdür.
  const ETKIN = { cirak: -0.4, postaci: 0.35, bekci: 0.55, kasap: 0.85, kartalci: 1, sisci: 1.3, ikizler: 1.25, cambaz: 1.7, ayna: null, pehlivan: 2.15 };
  // Serbest kiplerde aynı kişiler gelir; silah ve güç kipten, küçük huyları buradan (her silahla oynanabilen huylar).
  const HUY = { cirak: { kacamak: 0.4 }, postaci: { sabir: 0, kos: 1.8 }, bekci: { sabir: 0.8 }, kasap: { sabir: 0, zikzak: 0.7 }, kartalci: { sabir: 0.6 }, sisci: {}, cambaz: { sabir: 0.05, sek: 1, kos: 1.3 }, pehlivan: { sabir: 0.3 } };
  const BOY = ['Deste', 'Küçük Orta', 'Büyük Orta', 'Başaltı', 'Baş'];
  const ayar = (r, guc) => { const s = typeof r.sv === 'function' ? r.sv(guc) : r.sv; return Array.isArray(s) ? s : [s]; };   // koltuk 1, 2, 3 için bot ayarları (null: koltuk boş)
  return { LISTE, BOY, HUY, etkin: (r, guc) => (ETKIN[r.kod] === null ? Math.max(0.6, guc) : ETKIN[r.kod]), ayar, bul: kod => LISTE.find(r => r.kod === kod) };
});
