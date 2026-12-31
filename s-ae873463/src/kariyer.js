// Meydan: er meydanının kaydı ve cazgırın dili. Rakiplerin yazıları, yıldızlar, boylar, kelebek kaplamalarının açılması, rekorlar, madalyalar, oyuncunun gücü. Saf mantıktır: ekrana dokunmaz, Node'da denenir.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('./sim.js'), require('./rakipler.js'));
  else kok.KARIYER = kur(kok.SIM, kok.RAKIPLER);
})(typeof self !== 'undefined' ? self : this, function (SIM, RAKIPLER) {
  'use strict';

  // Cazgırın dizeleri 11'li hecedir (6+5). ipucu: yenilince gösterilen öğüt. hedefler: üçüncü yıldızın işi.
  const YAZI = {
    cirak: { mani: ['Un serpti yollara, çıktı fırından,', 'Daha dünkü çocuk, gelmez hakkından.'], tanit: 'Ağır ağır üstüne yürür, yana kaçmayı bilmez.', ipucu: 'Dur, nişanını kafa hizasında tut, bırak o gelsin.',
      huner: ['kafa', 1, 'Bir turu kafadan vuruşla bitir'], basla: 'Ustam git dedi, geldim.', vurdu: ['Oldu mu şimdi? Oldu!', 'Ustam görseydi!', 'Pardon, elim kaydı.'], vuruldu: ['Hamur gibi oldum.', 'Bu sayılmasın.', 'Fırında işim vardı zaten.'], yendi: 'Ustaya bir bir anlatırım!', yenildi: 'Ekmek benden, hakkını verdin.' },
    postaci: { mani: ['Mektubu taşırken bir an duramaz,', 'Koşarken sıkar da kolay vuramaz.'], tanit: 'Hiç durmaz, hafif makineliyle koşarak sıkar.', ipucu: 'Uzakta karşıla: koşarken uzağı vuramaz, yanına gelmeden bitir.',
      huner: ['hizli', 1, 'Bir turu dört saniyeden kısa sürede al'], basla: 'Çabuk olalım, sırada üç sokak var.', vurdu: ['Teslim edildi.', 'İmza lütfen.', 'Adres doğruymuş.'], vuruldu: ['Adreste yokum!', 'Gecikmeli teslimat…', 'Yanlış kapı.'], yendi: 'İadeli taahhütlü yenilgi.', yenildi: 'Tebligatı aldım.' },
    bekci: { mani: ['Köşeyi tutar da gözünü kırpmaz,', 'Arkası boş kalır, kimse uğramaz.'], tanit: 'Bir köşeye siner, önünden geçeni bekler. Yavaş döner.', ipucu: 'Önünden geçme. Dolaş, yandan ya da arkadan çık; dönmesi uzun sürer.',
      huner: ['temiz', 1, 'Bir turu hiç hasar almadan al'], basla: 'Kimdir o? Işığa gel.', vurdu: ['Burada gezilmez.', 'Ses duydum, baktım.', 'Gece yasağı.'], vuruldu: ['Arkadan gelinir mi!', 'Düdüğüm nerede…', 'Bir an gözüm daldı.'], yendi: 'Sokak sakin, uyuyabilirsiniz.', yenildi: 'Anahtarlar sende kalsın.' },
    kasap: { mani: ['Satırı bıraktı, aldı bıçağı,', 'Yanına varanın yanar ocağı.'], tanit: 'Yalnız bıçağı var, canı iki kat. Zikzak çizerek üstüne koşar.', ipucu: 'Geri geri yürüyüp kafasına sık; yanına gelirse yana sek.',
      huner: ['bicak', 1, 'Bir turu bıçakla al'], basla: 'Buyur, sıradaki!', vurdu: ['İnce mi olsun?', 'Paket yapalım mı?', 'Kaçma, indirim var.'], vuruldu: ['Bıçak körmüş…', 'Bugün kapalıyız.', 'Bir dilim bile alamadım.'], yendi: 'Başka arzun?', yenildi: 'Dükkân senin.' },
    kartalci: { mani: ['Burcun tepesinden bakar uzağa,', 'Açıkta gezeni çeker tuzağa.'], tanit: 'Keskin nişancı: uzun yolları tutar, tek mermi yeter.', ipucu: 'Uzun yolda düz koşma. Siperden sipere geç, yanına varınca elin üstün.',
      huner: ['tabanca', 1, 'Bir turu tabancayla al'], basla: 'Seni buradan görüyorum.', vurdu: ['Bir mermi yeter.', 'Kıpırdadın.', 'Uzaktan daha küçüktün.'], vuruldu: ['Bu kadar yakına gelinmez!', 'Dürbün buğulandı.', 'Rüzgâr vardı.'], yendi: 'Yüksekten bakınca belliydi.', yenildi: 'Tüyüm düştü…' },
    sisci: { mani: ['Dumana girer de dumandan çıkar,', 'Gözünü açanın önünde çakar.'], tanit: 'Işık, sis ve el bombasıyla başlar; bu maçta bombalar sende de var.', ipucu: 'Işık bombasını görünce arkanı dön. Sisin içine dalma, çıkmasını bekle.',
      huner: ['korken', 1, 'Onu ışık bombasıyla kör edip indir'], basla: 'Göz gözü görmeyecek.', vurdu: ['Buradaydım.', 'Duman dağıldı, sen de.', 'Göremedin, değil mi?'], vuruldu: ['Rüzgâr ters esti.', 'Kendi dumanımda kaldım.', 'Nasıl gördün?'], yendi: 'Puf.', yenildi: 'Hava açtı.' },
    ikizler: { mani: ['Biri sağdan gelir, biri de soldan,', 'İkisi bir olmuş, dönmezler yoldan.'], tanit: 'İki kişiler, sen teksin. İkisi de hafif makineli taşır.', ipucu: 'İkisini aynı anda karşına alma: siper arkasında dur, tek tek çıksınlar.',
      huner: ['ikili', 1, 'İkisini iki saniye içinde indir'], basla: '— Sen sağdan! — Hayır, sen sağdan!', vurdu: ['— Ben vurdum! — Ben vurdum!', 'Yarısı senin, yarısı benim.', 'İkimize bir tane düştü.'], vuruldu: ['— Eğil dedim! — Eğildim!', 'Öteki sorumlu.', 'Biz aslında üç kişiydik.'], yendi: 'Annemiz gurur duyacak.', yenildi: '— Senin yüzünden! — Senin yüzünden!' },
    cambaz: { mani: ['Damdan dama seker, toprağa değmez,', 'Kurşun yağsa bile başını eğmez.'], tanit: 'Çatılarda sekerek gezer, havada hızlanır.', ipucu: 'Havadayken yön değiştiremez: ineceği yere nişan al.',
      huner: ['havada', 1, 'Zıplarken, ayağın yerden kesikken onu indir'], basla: 'Aşağı bakma!', vurdu: ['Hop!', 'Alkış yok mu?', 'Ağsız çalışırım.'], vuruldu: ['İp koptu!', 'Provada böyle değildi.', 'Yer neden bu kadar sert?'], yendi: 'Gösteri bitti, bahşiş kutuya.', yenildi: 'Yere de inilirmiş demek.' },
    ayna: { mani: ['Sende ne hüner var, onda da o var,', 'Kendinden korkana bu meydan pek dar.'], tanit: 'Senin gücünde, senin silahınla. Sen geliştikçe o da gelişir.', ipucu: 'O da senin kadar iyi. Bu tur ona alışık olmadığı bir yol göster.',
      huner: ['kafa', 3, 'Üç turu kafadan vuruşla bitir'], basla: 'Nihayet dişime göre biri.', vurdu: ['Sen olsan sen de böyle yapardın.', 'Kendine kızma.', 'Bunu senden öğrendim.'], vuruldu: ['Bunu ben de yapardım.', 'Çatladım.', 'Güzel vuruş. Yani… bizimki.'], yendi: 'Bugün ben daha sendim.', yenildi: 'Kendini geçtin.' },
    pehlivan: { mani: ['Altın kemerini kimseye vermez,', 'Karşısına çıkan bir daha gelmez.'], tanit: 'Her tur başka silah, hepsinde usta.', ipucu: 'Acele etme. İlk atışı durarak at, kaçırdıysan siperine dön.',
      huner: ['sonBicak', 1, 'Maçın son turunu bıçakla bitir'], basla: 'Hoş geldin. Seni bekliyordum.', vurdu: ['Acele etme.', 'Ayağını yere sağlam bas.', 'Meydan büyüktür.'], vuruldu: ['Helal.', 'Bunu beklemiyordum.', 'Bilek sağlam.'], yendi: 'Bir daha gel. Kapım açık.', yenildi: 'Kemer artık senin. Hak ettin.' }
  };
  const LISTE = RAKIPLER.LISTE.map((r, i) => Object.assign({ no: i }, r, YAZI[r.kod]));
  const UNVAN = ['Aday', 'Deste', 'Küçük Orta', 'Büyük Orta', 'Başaltı', 'Baş', 'Başpehlivan'];

  // ---------- kayıt ----------
  const SAYAC = ['kafa', 'bicak', 'indir', 'mac', 'galibiyet', 'kilPayi', 'seri', 'yaris', 'kapisma'];   // kilPayi: canı 10 ve altındayken alınan tur · seri: Kapışma'da ölmeden en çok
  const yeni = () => ({ s: 1, yildiz: {}, yenik: {}, say: Object.fromEntries(SAYAC.map(k => [k, 0])), temizMac: 0, pes: { en: 0, son: 0 }, yarisSure: 0, kaplama: 'cini', acik: ['cini'], goruldu: ['cini'], guc: 0.8, gucN: 0, son: 'cirak' });
  const tam = (x, ust, yoksa) => (Number.isFinite(x) && x >= 0 ? Math.min(ust, Math.floor(x)) : yoksa || 0);
  function duzelt(h) {   // tarayıcıdan gelen kayıt: yalnız bilinen alanlar, sınırlar içinde
    const k = yeni(); if (!h || typeof h !== 'object') return k;
    for (const r of LISTE) { const y = h.yildiz && tam(h.yildiz[r.kod], 7); if (y) k.yildiz[r.kod] = y; const n = h.yenik && tam(h.yenik[r.kod], 99); if (n) k.yenik[r.kod] = n; }
    for (const a of SAYAC) k.say[a] = tam(h.say && h.say[a], 1e7); k.temizMac = tam(h.temizMac, 1e6); if (h.pes) k.pes = { en: tam(h.pes.en, 9999), son: tam(h.pes.son, 9999) }; k.yarisSure = Number.isFinite(h.yarisSure) && h.yarisSure > 0 ? Math.min(3600, h.yarisSure) : 0;
    const var_ = L => ['cini'].concat((Array.isArray(L) ? L : []).filter((x, i, D) => x !== 'cini' && KAPLAMA.some(q => q.kod === x) && D.indexOf(x) === i)); k.acik = var_(h.acik); k.goruldu = var_(h.goruldu).filter(x => k.acik.includes(x)); if (k.acik.includes(h.kaplama)) k.kaplama = h.kaplama;
    if (Number.isFinite(h.guc)) k.guc = Math.max(0, Math.min(3.2, h.guc)); k.gucN = tam(h.gucN, 1e6); if (LISTE.some(r => r.kod === h.son)) k.son = h.son; if (!acikMi(k, bul(k.son).no)) k.son = siradaki(k).kod; return k;
  }
  const bul = kod => LISTE.find(r => r.kod === kod) || null;
  const yendi = (k, i) => ((k.yildiz[LISTE[i].kod] || 0) & 1) === 1, acikMi = (k, i) => i === 0 || yendi(k, i - 1);
  const siradaki = k => LISTE.find((r, i) => !yendi(k, i)) || LISTE[LISTE.length - 1];
  const yildizSay = y => (y & 1) + ((y >> 1) & 1) + ((y >> 2) & 1), toplam = k => LISTE.reduce((a, r) => a + yildizSay(k.yildiz[r.kod] || 0), 0);
  const kemerli = k => yendi(k, LISTE.length - 1);
  function unvan(k) { if (kemerli(k)) return UNVAN[6]; let e = 0; LISTE.forEach((r, i) => { if (yendi(k, i)) e = Math.max(e, r.boy + 1); }); return UNVAN[e]; }
  const enCokTur = r => Math.floor(r.mac.hedef / 3);   // ikinci yıldız: en çok bu kadar tur vererek
  const yildizYazi = r => ['Maçı kazan', enCokTur(r) === 1 ? 'En çok bir tur ver' : 'En çok iki tur ver', r.huner[2]];

  // ---------- kelebek kaplamaları: her birinin bir işi var ----------
  const yildizli = kod => k => [yendi(k, bul(kod).no) ? 1 : 0, 1];
  const KAPLAMA = [
    { kod: 'cini', ad: 'Çini', el: 'Firuze ve lacivert sır, mercan bilezik', is: 'Baştan senin', say: () => [1, 1] },
    { kod: 'bakir', ad: 'Bakır', el: 'Çekiçle dövülmüş, kenarı kalaylı', is: 'Çırak’ı yen', say: yildizli('cirak') },
    { kod: 'nazar', ad: 'Nazar', el: 'Kobalt cam, mavi beyaz göz boncukları', is: 'Canın 10 ya da daha azken bir tur al', say: k => [Math.min(1, k.say.kilPayi), 1] },
    { kod: 'kilim', ad: 'Kilim', el: 'Kırmızı, lacivert ve krem dokuma', is: 'Bekçi’yi yen', say: yildizli('bekci') },
    { kod: 'ebru', ad: 'Ebru', el: 'Taranmış su ve lale damlaları', is: 'Bir Silah Yarışı kazan', say: k => [Math.min(1, k.say.yaris), 1] },
    { kod: 'kor', ad: 'Kor', el: 'Kömürleşmiş çelik, çatlaklarında ateş', is: 'Kapışma’da ölmeden 5 kişi indir', say: k => [Math.min(5, k.say.seri), 5] },
    { kod: 'sedef', ad: 'Sedef', el: 'Koyu cevize kakılmış sedef', is: 'Beş ayrı gün nişan talimi yap', say: (k, ek) => [Math.min(5, (ek && ek.gun) || 0), 5] },
    { kod: 'gece', ad: 'Gece', el: 'Gece mavisi mine, ay ve yıldızlar', is: 'Peş Peşe’de 10 kişi indir', say: k => [Math.min(10, k.pes.en), 10] },
    { kod: 'oltu', ad: 'Oltu Taşı', el: 'Kara taş, ince gümüş kakma', is: 'Toplam 100 kişiyi kafadan vurarak indir', say: k => [Math.min(100, k.say.kafa), 100] },
    { kod: 'telkari', ad: 'Telkâri', el: 'Gümüş telden dantel', is: 'Kasap’tan sonraki bir rakibi hiç tur vermeden yen', say: k => [Math.min(1, k.temizMac), 1] },
    { kod: 'kemer', ad: 'Altın Kemer', el: 'Kalem işi altın, kırmızı taşlar', is: 'Başpehlivan’ı yen', say: yildizli('pehlivan') }
  ];
  // Koşulu dolan kaplamaları açar; yeni açılanların kodlarını döndürür. ek.gun: talim yapılan gün sayısı.
  function kaplamaAc(k, ek) { const Y = KAPLAMA.filter(q => !k.acik.includes(q.kod) && (([n, h]) => n >= h)(q.say(k, ek))).map(q => q.kod); k.acik.push(...Y); return Y; }

  // ---------- oyuncunun gücü (0 kolay … 3 usta): "Sana göre" düzeyi ve Ayna bunu kullanır ----------
  // Bir düzey fark, turların yaklaşık beşte dördünü almak demektir (bot-bot ölçümü). Beklenenden iyi sonuç gücü yükseltir; ilk maçlarda adım büyüktür ki çabuk otursun.
  function gucGuncelle(k, botGuc, kazandi, pay) {   // pay: bu sonucun ağırlığı (dört kişilik kiplerde yarım)
    const beklenen = 1 / (1 + Math.exp((botGuc - k.guc) * 1.39)), adim = Math.max(0.07, 0.3 / (1 + k.gucN / 8)) * (pay || 1); k.guc = Math.max(0, Math.min(3.2, k.guc + adim * ((kazandi ? 1 : 0) - beklenen))); k.gucN++; return k.guc; }

  // ---------- madalyalar ve maç izi ----------
  const IKILI = ['', '', 'İkiledin!', 'Üçledin!', 'Dörtledin!', 'Beşibiryerde!'], SERI = { 5: 'Durdurana aşk olsun!', 8: 'Önüne gelene!', 12: 'Meydan senin!' };
  // Maç boyunca olanları sayar, o anda söylenecek madalyaları verir. Sayfa çağırır: indir(e), yedim(hasar), turBitti(aldim, sure, can, skor). Dönen: [{ ad, buyuk }], önemlisi önce.
  function izle(kip, kelebek) {
    const z = { kip, kafa: 0, bicak: 0, tabanca: 0, havada: 0, korken: 0, temiz: 0, hizli: 0, ikili: 0, ustUste: 0, sonBicak: 0, kilPayi: 0, indir: 0, enSeri: 0, kafaSay: 0, bicakSay: 0, verilen: 0, enUzak: 0, akin: 0, yenilenAkin: 0, tur: { yedi: 0, son: null, n: 0 }, sonT: -99, zincir: 0 };
    z.indir_ = (e, t) => {
      const s = SIM.SILAHLAR[e.silah], M = [], ekle = (ad, buyuk) => M.push({ ad, buyuk: !!buyuk }), bicakli = !!s.yakin, kafa = !!e.kafa;
      z.indir++; if (kafa) z.kafaSay++; if (bicakli) z.bicakSay++; if (e.havada) z.havada++; if (e.korken) z.korken++; if (e.uzak > z.enUzak) z.enUzak = e.uzak; if (e.seri > z.enSeri) z.enSeri = e.seri;
      z.zincir = t - z.sonT < (kip === 'tur' ? 2 : 4) ? z.zincir + 1 : 1; if (z.zincir === 2 && t - z.sonT < 2) z.ikili++; z.sonT = t; z.tur.son = { bicakli, kafa, tabanca: s.sinif === 'tabanca' }; z.tur.n++;
      if (SERI[e.seri]) ekle(SERI[e.seri], true); if (z.zincir > 1) ekle(IKILI[Math.min(5, z.zincir)], z.zincir > 2);
      if (bicakli) ekle(e.arka ? 'Arkadan selam!' : kelebek ? 'Kelebek kondu!' : 'Bıçak konuştu!', true); else if (kafa) ekle('Alnının ortasından!');
      if (e.siper) ekle('Duvar dinlemedi!'); if (e.havada && !bicakli) ekle('Uçarken vurdun!'); if (e.korken) ekle('Gözü kamaştı!'); if (e.sonMermi) ekle('Son mermiyle!'); if (e.can > 0 && e.can <= 10) ekle('Kıl payı!');
      if (!bicakli && s.sinif !== 'nisanci' && e.uzak > 1150) ekle('Uzaktan selam!'); if (s.durbun && e.durbunsuz) ekle('Dürbüne bakmadan!', true);
      return M;
    };
    z.yedim = h => { z.tur.yedi += h; };
    z.turBitti = (aldim, sure, can, skor, hedef) => {
      const M = [], T = z.tur, ekle = (ad, buyuk) => M.push({ ad, buyuk: !!buyuk }); z.tur = { yedi: 0, son: null, n: 0 };
      if (!aldim) { z.akin = 0; z.yenilenAkin++; z.sonBicak = 0; if (skor[1] === hedef - 1 && skor[0] < hedef) ekle('Maç sayısı onda'); return M; }
      z.akin++; if (z.akin > z.ustUste) z.ustUste = z.akin; z.yenilenAkin = 0;
      const S = T.son || {}; if (S.kafa) z.kafa++; if (S.bicakli) z.bicak++; if (S.tabanca) z.tabanca++; z.sonBicak = S.bicakli ? 1 : 0; if (!T.yedi) z.temiz++; if (T.n && sure < 4) z.hizli++; if (T.n && can <= 10) z.kilPayi++;
      if (T.n && can <= 10) ekle('Kıl payı!', true); if (T.n && sure < 4) ekle('Göz açıp kapayınca!'); if (!T.yedi && T.n) ekle('Burnun bile kanamadı!'); if (z.akin === 3) ekle('Üst üste üç!'); else if (z.akin === 5) ekle('Üst üste beş!', true);
      if (skor[0] === hedef - 1 && skor[1] < hedef) ekle('Maç sayısı sende'); return M;
    };
    return z;
  }

  // ---------- maç sonu ----------
  function sayaclar(k, iz) { k.say.mac++; k.say.kafa += iz.kafaSay; k.say.bicak += iz.bicakSay; k.say.indir += iz.indir; k.say.kilPayi += iz.kilPayi; }
  // Er meydanı maçı bitti. skor: [benim, onun]. Dönen: { yeni: yıldızlar (bit), yildiz: hepsi, unvan: atlandıysa yeni unvan, kaplama: açılanlar, ilk: bu rakip ilk kez yenildi, sirada: açılan rakip }
  function macSonu(k, kod, kazandi, skor, iz, ek) {
    const r = bul(kod), onceki = k.yildiz[kod] || 0, u0 = unvan(k); let y = onceki; sayaclar(k, iz);
    if (kazandi) { k.say.galibiyet++; k.yenik[kod] = 0; y |= 1; if (skor[1] <= enCokTur(r)) y |= 2; if (iz[r.huner[0]] >= r.huner[1]) y |= 4; k.yildiz[kod] = y; if (skor[1] === 0 && r.no >= 4) k.temizMac++; }
    else k.yenik[kod] = Math.min(99, (k.yenik[kod] || 0) + 1);
    const u1 = unvan(k), ilk = !!(y & 1) && !(onceki & 1), s = siradaki(k); if (ilk) k.son = s.kod;
    return { yeni: y & ~onceki, yildiz: y, unvan: u1 !== u0 ? u1 : '', kaplama: kaplamaAc(k, ek), ilk, sirada: ilk && s.kod !== kod ? s : null };
  }
  // Üst üste yenilgi: ikinciden sonra rakip her seferinde biraz yorulur (en çok yarı yarıya kolaylaşır). Kimse aynı rakipte takılıp kalmasın.
  const yorgunluk = (k, kod) => (yendi(k, bul(kod).no) ? 0 : Math.max(0, Math.min(0.5, ((k.yenik[kod] || 0) - 1) * 0.13)));
  function kipSonu(k, kip, kazandi, o, iz, ek) {   // o: { skor, sure }
    const r = { rekor: false, onceki: 0 }; sayaclar(k, iz); if (kazandi) k.say.galibiyet++;
    if (kip === 'kapisma') { if (kazandi) k.say.kapisma++; if (iz.enSeri > k.say.seri) k.say.seri = iz.enSeri; }
    else if (kip === 'yaris') { if (kazandi) { k.say.yaris++; r.onceki = k.yarisSure; if (!k.yarisSure || o.sure < k.yarisSure) { r.rekor = true; k.yarisSure = Math.round(o.sure * 10) / 10; } } }
    else if (kip === 'pes') { r.onceki = k.pes.en; k.pes.son = o.skor; if (o.skor > k.pes.en) { k.pes.en = o.skor; r.rekor = true; } }
    r.kaplama = kaplamaAc(k, ek); return r;
  }
  return { LISTE, UNVAN, BOY: RAKIPLER.BOY, KAPLAMA, yeni, duzelt, bul, yendi, acikMi, siradaki, yildizSay, toplam, kemerli, unvan, enCokTur, yildizYazi, kaplamaAc, gucGuncelle, izle, macSonu, yorgunluk, kipSonu };
});
