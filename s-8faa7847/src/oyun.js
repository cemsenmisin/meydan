// Meydan: oyun ekranı. Girdi, döngü, üç kip (antrenman alanı, bota karşı düello, arkadaşla çevrim içi düello), gösterge ve ayar paneli.
// Benzetim src/sim.js, maç mantığı src/mac.js, bot src/bot.js, çizim src/g/, ağ src/ag/ içindedir; burası onları sürer ve gösterir.
import CIZIM from './g/cizim.js';
(async function () {
  'use strict';
  const $ = id => document.getElementById(id), TEST = !!window.__meydanTest, TIK = SIM.TIK, DER = Math.PI / 180, SURUM = '0.13.1+8faa7847', KOK = window.MEYDAN_KOK || 'varlik/';
  const tuval = $('tuval'), perde = $('perde');
  const POLIGON = HARITA.poligon(), ARENA = { harman: HARITA.harman(), carsi: HARITA.carsi(), burc: HARITA.burc(), han: HARITA.han(), dam: HARITA.dam() }, A = Object.assign({}, SIM.AYAR);
  const ARENA_AD = { harman: ['Harman', 'açık nişan'], carsi: ['Çarşı', 'siperli, yakın'], burc: ['Burç', 'uzun menzil'], han: ['Han', 'dar ve hızlı'], dam: ['Dam', 'çatıdan çatıya'] };
  // yuksek: görüntü işlemeli yol (ışıltı, ek ortam gölgesi). Ötekiler doğrudan çizilir (dört örnekli kenar yumuşatma): en hızlı ve en keskin yol; aralarındaki fark çözünürlük ve gölge dokusudur.
  const GRAFIK = { yuksek: { ad: 'Sinema (ışıltılı)', dogrudan: false, ao: true, isilti: true, golge: 4096, enCokPiksel: 1.5, kenar: 'smaa' }, keskin: { ad: 'Keskin', dogrudan: true, golge: 4096, enCokPiksel: 2 },
    orta: { ad: 'Dengeli', dogrudan: true, golge: 2048, enCokPiksel: 1.5 }, dusuk: { ad: 'Hızlı', dogrudan: true, golge: 2048, enCokPiksel: 1 } };
  const RAKIP_ID = 1, KUKLA_ID = 100;
  let harita = POLIGON, mod = 'poligon', m = null, bot = null, macSonuc = null, ben = 0;   // mod: 'poligon' (antrenman alanı), 'duello' (bota karşı), 'cevrim' (arkadaşla); ben: maçtaki sıram

  // ---------- tercihler (bu tarayıcıda saklanır) ----------
  const VARSAYILAN = { hassas: 2, fov: 90, ses: 0.6, teker: false, oto: false, tam: false, olcek: 1, grafik: 'oto', sars: 1, nisan: { boy: 7, bosluk: 4, kalin: 2, renk: '#39ff88', nokta: false }, ayar: {}, rekor: 0, duello: { seviye: 'orta', duzen: 'tufek', hedef: 9, tufek: 0, tabanca: 1, arena: 'harman', zipla: 'serbest', bomba: false, bicak: 1, kisi: 2, oda: 2, kip: TEST ? 'duello' : 'kapisma' } };   // kisi: bota karşı 2 (1v1) ya da 4 (2v2, üç bot); oda: çevrim içi 2 (1v1) ya da 4 (iki arkadaş iki bota karşı); bicak: eldeki bıçağın görünümü (0 klasik, 1 kelebek); oyunu etkilemez
  const SAKLA_AD = 'meydan2';   // 0.8 ve öncesi 'meydan1'e yazardı: açık kalmış eski bir sekme yeni seçimleri silmesin diye ayrıldı; yeni kayıt yoksa eskisi okunur
  const TERCIH_SURUM = 10;   // saklanan tercihlerin düzeni. 9'dan eski kayıtlarda bombalar kendiliğinden açıktı: seçim sayılmaz
  const HEDEFLER = [5, 9, 13, 16], KIP_AD = { kapisma: 'Kapışma', yaris: 'Silah Yarışı', pes: 'Peş Peşe', duello: 'Düello' };
  // panelde değiştirilebilen hareket ayarları: [anahtar, ad, en az, en çok, adım]
  const AYARLAR = [['kosu', 'Koşu hızı', 150, 400, 1], ['ivme', 'Yerde ivme', 1, 12, 0.1], ['surtunme', 'Sürtünme', 1, 12, 0.1], ['durmaHizi', 'Durma eşiği', 0, 200, 1],
    ['havaIvme', 'Havada ivme', 0, 100, 1], ['ziplamaBoyu', 'Zıplama boyu', 30, 90, 1], ['yercekimi', 'Yerçekimi', 300, 1400, 10], ['bhopSinir', 'Zıplayarak hız sınırı (0: sınırsız)', 0, 3, 0.05],
    ['yorgunInis', 'İniş yorgunluğu', 0, 0.15, 0.005], ['yorgunZipla', 'Zıplama yorgunluğu', 0, 0.2, 0.005], ['ivmeSilah', 'İvme silah hızına bağlı (0/1)', 0, 1, 1], ['sekmeOlcek', 'Sekme ölçeği', 0, 2, 0.05], ['goruntuPayi', 'Sekmenin kamerada görünen payı', 0, 1, 0.05]];
  const sinirla = (v, min, max, yoksa) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : yoksa);
  const varMi = (nesne, anahtar) => typeof anahtar === 'string' && Object.prototype.hasOwnProperty.call(nesne, anahtar);
  function yukle() {
    let h = {};
    for (const ad of [SAKLA_AD, 'meydan1']) try { h = JSON.parse(localStorage.getItem(ad) || 'null'); if (h && typeof h === 'object') break; } catch (e) { /* bozuk kayıt: sıradakine bakılır */ }
    if (!h || typeof h !== 'object') h = {};
    const V = VARSAYILAN, n = h.nisan || {}, d = h.duello || {}, t = {
      hassas: sinirla(h.hassas, 0.05, 20, V.hassas), fov: sinirla(h.fov, 70, 110, V.fov), ses: sinirla(h.ses, 0, 1, V.ses), teker: h.teker === true, oto: h.oto === true, tam: h.tam === true, olcum: h.olcum === true, bombaBildi: h.bombaBildi === true,
      olcek: sinirla(h.olcek, 0.5, 1, V.olcek), grafik: h.grafik === 'oto' || varMi(GRAFIK, h.grafik) ? h.grafik : V.grafik, sars: sinirla(h.sars, 0, 1.5, V.sars), rekor: sinirla(h.rekor, 0, 9999, 0), ayar: {},
      nisan: { boy: sinirla(n.boy, 0, 40, V.nisan.boy), bosluk: sinirla(n.bosluk, 0, 30, V.nisan.bosluk), kalin: sinirla(n.kalin, 1, 8, V.nisan.kalin), renk: /^#[0-9a-f]{6}$/i.test(n.renk || '') ? n.renk : V.nisan.renk, nokta: n.nokta === true },
      duello: { seviye: d.seviye === 'guc' || (varMi(BOT.SEVIYE, d.seviye) && (h.s >= 10 || d.seviye !== 'orta' || TEST)) ? d.seviye : TEST ? V.duello.seviye : 'guc', duzen: varMi(MAC.DUZEN, d.duzen) ? d.duzen : V.duello.duzen, hedef: HEDEFLER.includes(d.hedef) ? d.hedef : V.duello.hedef,
        tufek: MAC.SINIF.tufek.includes(d.tufek) ? d.tufek : V.duello.tufek, tabanca: MAC.SINIF.tabanca.includes(d.tabanca) ? d.tabanca : V.duello.tabanca, arena: varMi(ARENA, d.arena) ? d.arena : V.duello.arena, zipla: varMi(SIM.ZIPLA, d.zipla) ? d.zipla : V.duello.zipla, bomba: h.s >= 9 && d.bomba === true, kip: varMi(KIP_AD, d.kip) ? d.kip : V.duello.kip, bicak: d.bicak === 0 ? 0 : 1, kisi: d.kisi === 4 ? 4 : 2, oda: d.oda === 4 ? 4 : 2 }, s: TERCIH_SURUM
    };
    for (const [k, , min, max] of AYARLAR) if (h.ayar && typeof h.ayar[k] === 'number' && (h.s >= 9 || !(k in SIM.ZIPLA.serbest.ek))) t.ayar[k] = sinirla(h.ayar[k], min, max, SIM.AYAR[k]);
    return t;
  }
  const tercih = yukle();
  // ---------- er meydanı: kayıt, seçili rakip, süren maçın türü (kurallar kariyer.js'te, ekranı meydan_ekran.js'te) ----------
  const KARIYER_AD = 'meydanEr1', EKRAN = window.MEYDAN_EKRAN;
  let kariyer = KARIYER.yeni(), erSonuc = null, oyun = null, vitrin = null, yavasBit = 0, araBas = 0;   // oyun: { tur: 'er' | 'serbest', kip, r, kisi: koltuk başına rakip, guc: koltuk başına güç, iz, katil }
  if (!TEST) try { kariyer = KARIYER.duzelt(JSON.parse(localStorage.getItem(KARIYER_AD) || 'null')); } catch (e) { /* bozuk kayıt: baştan */ }
  let secili = kariyer.son;
  const kariyerSakla = () => { if (!TEST) try { localStorage.setItem(KARIYER_AD, JSON.stringify(kariyer)); } catch (e) { /* saklanamazsa oyun sürsün */ } };
  const kariyerEk = () => ({ gun: talimKayit.gun.length });
  const seviyeNo = s => (s === 'guc' ? kariyer.guc : Math.max(0, BOT.DUZEY.indexOf(s)));
  // ---- görüntü kalitesi ----
  // "Otomatik" seçiliyken (varsayılan) ekranın yenileme aralığı ölçülür ve kademeler yukarıdan aşağı denenir: her kademede birkaç kare çizilir,
  // ekran kartının bitirmesi beklenir; kare süresi yenileme aralığına sığan ilk kademe seçilir. Ölçüm tam ekran boyunda yapılır (en ağır durum).
  const KADEME = [['yuksek', 1], ['keskin', 1], ['orta', 1], ['orta', 0.84], ['dusuk', 1], ['dusuk', 0.8], ['dusuk', 0.65]];   // [ayar, çözünürlük çarpanı]
  const kademeOran = i => Math.min(GRAFIK[KADEME[i][0]].enCokPiksel, window.devicePixelRatio || 1) * KADEME[i][1];
  const kademeUcuz = (j, i) => { const a = GRAFIK[KADEME[j][0]], b = GRAFIK[KADEME[i][0]], x = kademeOran(j), y = kademeOran(i); if (!!a.dogrudan !== !!b.dogrudan) return !!a.dogrudan; return x < y - 0.001 || (x <= y + 0.001 && a.golge < b.golge); };   // j, i'den ucuz mu?
  const kademeImza = i => { const g = GRAFIK[KADEME[i][0]]; return g.dogrudan + '|' + g.golge + '|' + (Math.min(g.enCokPiksel, window.devicePixelRatio || 1) * KADEME[i][1]).toFixed(3); };   // bu ekranda iki kademe aynı şeyi çiziyorsa ikincisi yeniden ölçülmez (ilk ölçüm kullanılır)
  const oto = { sira: 0, T: 0, hedef: 0, olcum: [], boy: '', olcuyor: false, bekliyor: false, kotu: 0, say: 0, sure: 0, indi: 0, koruAra: 0, koruSonra: 0, pay: 0.9, onceMs: 0, onceSira: 0, onceSahne: '', bellek: {}, kalici: {}, bellekImza: '', pOlcum: [], oturum: new Set() };
  const kademe = () => (tercih.grafik === 'oto' ? KADEME[oto.sira] : [tercih.grafik, 1]);
  const grafikAd = () => { const [k, c] = kademe(); return (tercih.grafik === 'oto' ? 'Otomatik, şu an ' : '') + GRAFIK[k].ad + (c < 1 ? ' (çözünürlük %' + Math.round(c * 100) + ')' : ''); };
  // Otomatik kalite sahneye göredir: antrenman alanı (otuz iki kukla, geniş zemin) arenalardan belirgin pahalıdır; tek ölçümle seçilen kademe maçta boşuna düşük kalırdı.
  // Her sahnenin kademesi ayrı tutulur (oto.bellek), bu ekran + bu yapı için tarayıcıda saklanır. Bota karşı maçın başında o arenada gerçek ölçüm yapılır (oturumda bir kez);
  // arkadaşla maçta ölçülemez (odayı durdururdu): saklı değer, yoksa antrenman alanının ölçümünden kestirim kullanılır; yetmezse kaliteKoru indirir.
  // İmzadaki yenileme hızı 5 Hz'lik basamağa yuvarlanır: ölçülen kare aralığı 0,1-0,2 ms oynar (16,6 / 17,0 / 17,2); ince yuvarlama her ölçümde imzayı değiştirip
  // öteki sahnelerin kademesini ve saklı değerleri siliyordu (0.6.1'de yayındaki denetimde görüldü).
  const otoImza = () => ekranImza() + '|' + SURUM + '|' + (Math.round(1000 / oto.hedef / 5) * 5) + 'Hz';
  function otoSakla() { if (TEST) return; try { localStorage.setItem('meydan1oto', JSON.stringify({ imza: oto.bellekImza, k: oto.kalici })); /* yalnız ölçülmüş değerler saklanır; oyun içi korumanın indirdiği kademe oturumla sınırlıdır */ } catch (e) { /* saklanamazsa oyun sürsün */ } }
  function otoOku() { if (TEST) return; try { const h = JSON.parse(localStorage.getItem('meydan1oto') || 'null'); if (h && h.imza === oto.bellekImza && h.k) for (const ad in h.k) if (oto.bellek[ad] === undefined && h.k[ad] >= 0 && h.k[ad] < KADEME.length) oto.bellek[ad] = oto.kalici[ad] = h.k[ad] | 0; } catch (e) { /* bozuk kayıt yok sayılır */ } }
  // Ölçüm yapılamadı (sekme gizli ya da arkadaşla maç başladı) ve henüz hiç ölçüm yok: 60 Hz hedefi ve Dengeli kademeyle başlanır ki oyun içi koruma çalışsın
  // (yoksa bütün maç en ağır kademede, korumasız geçerdi). İlk gerçek ölçüm bunların yerini alır.
  function otoGecici() { if (oto.hedef) return; oto.hedef = oto.T = 1000 / 60; oto.pay = 0.9; oto.sira = Math.max(0, KADEME.findIndex(q => q[0] === 'orta')); if (hazir) kaliteUygula(); }
  function otoSahne() {   // sahne değişti: o sahnenin kademesi
    if (tercih.grafik !== 'oto' || !oto.hedef || oto.olcuyor) return;
    const ad = harita.ad; let s = oto.bellek[ad];
    if (s === undefined) {   // ölçülmemiş arena: antrenman alanının ölçümünden kestirilir (orası arenalardan en az 1,1 kat pahalı; ölçülen oran 1,1-1,4)
      s = oto.sira;
      if (ad !== POLIGON.ad && oto.bellek[POLIGON.ad] !== undefined) { s = oto.bellek[POLIGON.ad]; for (let i = 0; i < oto.pOlcum.length && i < s; i++) if (oto.pOlcum[i][2] / 1.1 <= oto.hedef * oto.pay) { s = i; break; } }
    }
    if (s !== oto.sira) { oto.sira = s; oto.kotu = 0; oto.say = 0; oto.sure = 0; kaliteUygula(); }
    const olculur = () => mod === 'duello' || mod === 'poligon';   // arkadaşla maçta ölçülmez
    if (olculur() && !TEST && !oto.oturum.has(ad)) setTimeout(() => { if (olculur() && tercih.grafik === 'oto' && harita.ad === ad && !oto.oturum.has(ad)) kaliteOlc(); }, 80);
  }
  const kaliteUygula = () => { const [k, c] = kademe(); CIZIM.ayarVer(GRAFIK[k], tercih.olcek * c); };
  const ekranBoyu = () => [Math.max(tuval.clientWidth, screen.width || 0), Math.max(tuval.clientHeight, screen.height || 0)];
  const ekranImza = () => ekranBoyu().join('x') + '@' + (window.devicePixelRatio || 1);
  function yenilemeOlc() {   // ekranın iki karesi arasındaki süre (ms). Ölçülemezse (sekme görünmüyor) 60 Hz varsayılır.
    return new Promise(coz => {
      const z = []; let bitti = false;
      const son = v => { if (!bitti) { bitti = true; coz(v); } };
      const adim = t => {
        if (bitti) return; z.push(t);
        if (z.length < 26) { requestAnimationFrame(adim); return; }
        const f = []; for (let i = 1; i < z.length; i++) f.push(z[i] - z[i - 1]);
        f.sort((a, b) => a - b); son(sinirla(f[Math.floor(f.length / 4)], 1000 / 360, 1000 / 30, 1000 / 60));   // alt çeyrek: geciken kareler ölçüyü bozmaz
      };
      requestAnimationFrame(adim); setTimeout(() => son(1000 / 60), 1500);
    });
  }
  async function kaliteOlc() {
    if (!hazir || kayip || oto.olcuyor) return null;
    if (document.hidden) { oto.bekliyor = true; otoGecici(); return null; }   // sekme görünmüyorken yenileme ölçülemez; görününce yapılır
    if (mod === 'cevrim' && ag.c) { oto.bekliyor = true; otoGecici(); return null; }   // arkadaşla maç sürerken ölçülmez (ev sahibinde odayı bir iki saniye durdururdu); maçtan çıkınca yapılır
    oto.olcuyor = true; oto.bekliyor = false;   // ölçüm sürerken döngü çizmez (yenileme aralığı temiz ölçülsün)
    try {
      const T = await yenilemeOlc(), hedef = Math.max(T, 1000 / 144);   // saniyede 144 kareden fazlası için kaliteden verilmez
      if (document.hidden || (mod === 'cevrim' && ag.c)) { oto.bekliyor = true; otoGecici(); return null; }   // beklerken sekme gizlendi ya da maç başladı: sonraya
      const pay = hedef < 12 ? 0.85 : 0.9;   // pay: ölçüm ile gerçek döngü arasındaki fark ve oyun içi dalgalanma için. Hızlı ekranda (120 Hz) daha geniş: kaçan her kare fareyi "yüzdürür"
      const [ew, eh] = ekranBoyu(); let sec = -1;
      CIZIM.boyZorla(ew, eh); oto.olcum = []; const olculen = new Map();
      for (let i = 0; i < KADEME.length; i++) {
        const imza = kademeImza(i);
        if (olculen.has(imza)) { const ms = olculen.get(imza); oto.olcum.push([KADEME[i][0], KADEME[i][1], Math.round(ms * 10) / 10]); if (ms <= hedef * pay) { sec = i; break; } continue; }
        oto.sira = i; kaliteUygula();
        for (let j = 0; j < 4; j++) { sahne(0); CIZIM.bitir(); }   // ısınma: gölgelendiriciler derlenir, ara hedefler kurulur
        const t0 = performance.now(); let n = 0;
        while (n < 10 && (n < 3 || performance.now() - t0 < 400)) { sahne(0); CIZIM.bitir(); n++; }   // yavaş makinede uzamasın: en az 3 kare, en çok 0,4 sn
        const ms = (performance.now() - t0) / n; olculen.set(imza, ms); oto.olcum.push([KADEME[i][0], KADEME[i][1], Math.round(ms * 10) / 10]);
        if (ms <= hedef * pay) { sec = i; break; }
      }
      // Hiçbir kademe hedefe sığmadıysa en düşüğe inilmez: yük çözünürlükten gelmiyordur (çok üçgen, çok kukla, zayıf işlemci). En ucuz ölçümün
      // yüzde onu içinde kalan en iyi kademe seçilir; boşuna bulanık bir görüntüye razı olunmaz.
      if (sec < 0) { const enAz = Math.min(...oto.olcum.map(q => q[2])); sec = Math.max(0, oto.olcum.findIndex(q => q[2] <= enAz * 1.1)); }
      oto.onceMs = 0; oto.sira = sec; oto.T = T; oto.hedef = hedef; oto.boy = ekranImza(); oto.kotu = 0; oto.say = 0; oto.sure = 0; oto.koruAra = 0; oto.koruSonra = 0; oto.pay = pay;
      { const im = otoImza(); if (oto.bellekImza !== im) { oto.bellek = {}; oto.kalici = {}; oto.bellekImza = im; oto.pOlcum = []; oto.oturum.clear(); otoOku(); } }   // ekran, yapı ya da yenileme hızı değişti: eski kademeler geçersiz
      oto.bellek[harita.ad] = oto.kalici[harita.ad] = sec; oto.oturum.add(harita.ad); if (harita.ad === POLIGON.ad) oto.pOlcum = oto.olcum.slice(); otoSakla();
    } finally { oto.olcuyor = false; CIZIM.boyZorla(0, 0); if (hazir) kaliteUygula(); }
    return oto;
  }
  // Oyun sırasında kare hızı hedefin yüzde 88'inin altında kalırsa (art arda iki beş saniyelik dilim) çizimin yetişip yetişmediğine bakılır:
  // yetişmiyorsa otomatik kalite bir kademe iner; yetişiyorsa neden başkadır (güç tasarrufu kare hızını sınırlıyor, başka bir iş), kalite boşuna düşürülmez
  // ve bir süre yeniden bakılmaz (1, 2, 4… en çok 10 dakika). İnmek kareyi kısaltmıyorsa (yük çözünürlükten gelmiyorsa) iniş geri alınır.
  function kaliteKoru(dt) {
    if (performance.now() < oto.koruSonra) return;
    if (!(dt > 0) || dt > 0.25 || CIZIM.ic.bombalar.dumanVar) { oto.say = 0; oto.sure = 0; return; }   // sekme değişimi, takılma ya da ekranda sis (birkaç saniyelik ek yük): dilim baştan
    oto.say++; oto.sure += dt; if (oto.sure < 5) return;
    const hiz = oto.say / oto.sure; oto.say = 0; oto.sure = 0;
    if (hiz >= 880 / oto.hedef) { oto.kotu = 0; return; }
    if (++oto.kotu < 2) return;
    oto.kotu = 0;
    sahne(0); CIZIM.bitir(); const t0 = performance.now(); for (let j = 0; j < 3; j++) { sahne(0); CIZIM.bitir(); }   // üç karelik kısa ölçüm (bir anlık duraksama)
    const ms = (performance.now() - t0) / 3;
    if (ms <= oto.hedef * 0.9) { oto.koruAra = Math.min(600000, (oto.koruAra || 30000) * 2); oto.koruSonra = performance.now() + oto.koruAra; return; }
    oto.koruAra = 0;
    if (oto.onceMs > 0 && oto.onceSahne === harita.ad && ms > oto.onceMs * 0.93) {   // son iniş kareyi yüzde yedi bile kısaltmadı: yük çözünürlükten gelmiyor, iniş geri alınır ve on dakika bakılmaz
      oto.sira = oto.onceSira; oto.bellek[harita.ad] = oto.sira; oto.onceMs = 0; oto.koruSonra = performance.now() + 600000; kaliteUygula(); return;
    }
    let j = oto.sira + 1; while (j < KADEME.length && !kademeUcuz(j, oto.sira)) j++;   // gerçekten daha ucuz olan ilk kademe (piksel oranı 1 olan ekranda "orta × 0,84"ten "düşük × 1"e geçmek yükü artırırdı)
    if (j < KADEME.length) { oto.onceMs = ms; oto.onceSira = oto.sira; oto.onceSahne = harita.ad; oto.sira = j; oto.indi++; oto.bellek[harita.ad] = j; if (harita.ad === POLIGON.ad) oto.pOlcum = []; kaliteUygula(); }   // antrenmanda inildiyse eski ölçümden arena kestirimi yapılmaz
  }
  function sakla() { if (TEST) return; try { localStorage.setItem(SAKLA_AD, JSON.stringify(tercih)); } catch (e) { /* saklanamazsa oyun sürsün */ } }
  // Zıplama kuralı maç başında belirlenir (macZipla); menüden değiştirilen kural süren düelloda değil, yeni maçta geçer. Panel, kuralın değerlerini "varsayılan" sayar.
  let macZipla = 'serbest', panelKural = '';
  const botKurali = () => (mod === 'duello' ? macZipla : tercih.duello.zipla), temelAyar = k => { const e = SIM.ZIPLA[botKurali()].ek; return k in e ? e[k] : SIM.AYAR[k]; };
  const ZIPLA_YAZI = { serbest: 'bunnyhop', klasik: 'klasik zıplama' };
  function tercihUygula() {
    if (mod !== 'cevrim') SIM.ayarKur(A, botKurali(), tercih.ayar);   // çevrim içi maçta hareket ayarları ev sahibinindir ve maç boyunca değişmez
    SES.ses(tercih.ses);
    if (hazir) kaliteUygula();
    const s = document.documentElement.style, n = tercih.nisan;
    s.setProperty('--nBoy', n.boy + 'px'); s.setProperty('--nBosluk', n.bosluk + 'px'); s.setProperty('--nKalin', n.kalin + 'px'); s.setProperty('--nRenk', n.renk);
    document.querySelector('#nisan .n').hidden = !n.nokta;
    sonucYaz();
  }

  // Paneldeki hareket ayarlarının sonucu: düz zeminde kısa bir benzetim koşar, sayıları panelde gösterir.
  // Ayarlar karakteri yerinden kaldıramayacak kadar uçtaysa (ivme düşük, sürtünme yüksek) uyarır.
  function sonucOlc() {
    const B = SIM.ayarKur({}, botKurali(), tercih.ayar), Dz = { kutular: [{ a: [-99999, -99999, -64], b: [99999, 99999, 0] }], hedefler: [] }, q = SIM.oyuncu(0, 0, SIM.EPS, 0), k = SIM.komut(), taban = B.kosu * SIM.SILAHLAR[0].hizPay;
    const hiz = () => Math.hypot(q.v[0], q.v[1]);
    for (let i = 0; i < 96; i++) SIM.adim(q, k, TIK, Dz, B, null);   // yere otursun, iniş yorgunluğu geçsin
    k.ileri = 1; let t95 = 0, tDur = 0, tepe = 0, onceki = -1;
    for (let i = 0; i < 2560; i++) {   // hız oturana kadar, en çok 20 sn
      SIM.adim(q, k, TIK, Dz, B, null);
      if (!t95 && hiz() >= taban * 0.95) t95 = (i + 1) * TIK;
      if (i % 64 === 63) { if (hiz() - onceki < 0.01) break; onceki = hiz(); }
    }
    const enHiz = hiz();
    k.ileri = 0;
    for (let i = 0; i < 2560 && !tDur; i++) { SIM.adim(q, k, TIK, Dz, B, null); if (hiz() === 0) tDur = (i + 1) * TIK; }
    k.zipla = true; SIM.adim(q, k, TIK, Dz, B, null); k.zipla = false;
    for (let i = 0; i < 2048 && !q.yerde; i++) { SIM.adim(q, k, TIK, Dz, B, null); if (q.p[2] > tepe) tepe = q.p[2]; }
    return { hiz: enHiz, taban, t95, tDur, tepe: Math.max(0, tepe - SIM.EPS) };
  }
  function sonucYaz() {
    const el = $('sonuc');
    if (!el) return;
    const r = sonucOlc(), sn = v => (v ? v.toFixed(2).replace('.', ',') + ' sn' : '20 sn\'den uzun'), eksik = r.hiz < r.taban * 0.95;
    el.textContent = 'Bu ayarlarla Balyoz ile: en yüksek hız ' + Math.round(r.hiz) + ' · tam hıza çıkış ' + (eksik ? 'yok' : sn(r.t95)) + ' · tuşu bırakınca duruş ' + sn(r.tDur) + ' · zıplama ' + Math.round(r.tepe) + ' birim.'
      + (eksik ? ' Dikkat: bu ayarlarla karakter tam hıza (' + Math.round(r.taban) + ') çıkamıyor; ivme düşük ya da sürtünme ve durma eşiği yüksek.' : '');
    el.classList.toggle('dikkat', eksik);
  }

  // nişan talimi: süren ders, kayıt (tarayıcıda, kendi anahtarında) ve son sonuç
  const TALIM_SAKLA = 'meydanTalim1', bugun = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  let talim = null, sonDers = 'ilk', sonSonuc = null, sekme = 'talim', talimKayit = null;
  try { talimKayit = TALIM.kayitDuzelt(TEST ? null : JSON.parse(localStorage.getItem(TALIM_SAKLA))); } catch (e) { talimKayit = TALIM.kayitDuzelt(null); }
  function talimSakla() { if (TEST) return; try { localStorage.setItem(TALIM_SAKLA, JSON.stringify(talimKayit)); } catch (e) { /* saklanamazsa ders sürsün */ } }

  // ---------- dünya, oyuncu, kuklalar ----------
  let rs = 20261223;
  const rnd = TEST ? () => { rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0; return rs / 4294967296; } : Math.random;
  const kuklalar = POLIGON.kuklalar.map(d => ({ d, p: (d.p || d.a).slice(), v: [0, 0, 0], yaw: 180, pitch: 0, comelik: false, comelT: 0, kor: 0, can: 100, zirh: 100, kask: true, canli: true, bekle: 0, vurus: -9, olum: -9, yon: 1, dur: 0, evre: 0, sure: 0.8, taraf: 1 }));
  const D = { kutular: POLIGON.kutular, hedefler: kuklalar };
  const PW = BOMBA.dunya(), PKB = BOMBA.duvarlar(POLIGON);   // antrenman alanının bombaları ve uçuşta çarpılan kutuları (düelloda bunlar maçın içindedir: m.W, m.KB)
  let o = null, oncekiSilah = 1;
  function dogur() {   // antrenman alanında başlangıç noktasına koyar
    const g = POLIGON.dogus, silah = o && mod === 'poligon' ? o.silah : 0;
    o = SIM.oyuncu(g.p[0], g.p[1], g.p[2], g.yaw);
    o.silah = silah;
    o.tohum = TEST ? 4242 : (Math.random() * 0x7fffffff) | 0;
    BOMBA.temizle(PW);
    gorunumSifirla();
  }

  function kuklaAdim(dt) {
    for (const q of kuklalar) {
      const d = q.d, ox = q.p[0], oy = q.p[1];
      q.v[0] = q.v[1] = 0;
      if (!q.canli) {
        // Yeni öldüyse bekleme burada başlar (ölüm olayı bu tikin sonunda işlenir; bekleme orada kurulursa kukla aynı tikte geri kalkardı).
        if (!q.olu) { q.olu = true; q.bekle = 2.6; }
        q.bekle -= dt;
        if (q.bekle <= 0) { q.olu = false; q.canli = true; q.can = 100; q.zirh = 100; if (d.tip === 'cikan') { q.evre = 0; q.sure = 0.5 + rnd() * 1.2; q.p[1] = d.p[1]; } }
        continue;
      }
      if (d.tip === 'gezen') {
        if (q.dur > 0) q.dur -= dt;
        else {
          const h = q.yon > 0 ? d.b : d.a, dx = h[0] - q.p[0], dy = h[1] - q.p[1], u = Math.hypot(dx, dy), yol = d.hiz * dt;
          if (u <= yol) { q.p[0] = h[0]; q.p[1] = h[1]; q.yon = -q.yon; } else { q.p[0] += dx / u * yol; q.p[1] += dy / u * yol; }
        }
        if (d.kararsiz && rnd() < dt * 0.9) { if (rnd() < 0.5) q.yon = -q.yon; else q.dur = 0.15 + rnd() * 0.35; }
      } else if (d.tip === 'cikan') {   // 0: siperde bekle, 1: dışarı çık, 2: açıkta bekle, 3: geri gir
        if (q.evre === 0 || q.evre === 2) {
          q.sure -= dt;
          if (q.sure <= 0) { if (q.evre === 0) q.taraf = rnd() < 0.5 ? -1 : 1; q.evre++; }
        } else {
          const hy = q.evre === 1 ? d.p[1] + q.taraf * d.yan : d.p[1], dy = hy - q.p[1], yol = d.hiz * dt;
          if (Math.abs(dy) <= yol) { q.p[1] = hy; q.sure = q.evre === 1 ? 0.45 + rnd() * 0.7 : 0.5 + rnd() * 1.4; q.evre = (q.evre + 1) % 4; } else q.p[1] += Math.sign(dy) * yol;
        }
      }
      q.v[0] = (q.p[0] - ox) / dt; q.v[1] = (q.p[1] - oy) / dt;
    }
  }

  // Antrenman alanının bombaları: kurallar düellodakiyle aynıdır (mac.js, bombaAdim). Kuklalar hasar alır; oyuncu kör olur ama kendi bombasından can kaybetmez (kaç hasar yiyeceği yazılır).
  function bombaPoligon(dt) {
    for (let i = 0, n = E.length; i < n; i++) if (E[i].t === 'firlat') { E[i].kim = 0; const c = BOMBA.ekle(PW, E[i]); yol = { c, bas: c.p.slice(), L: [], bit: Infinity }; }
    if (!PW.cisim.length && !PW.duman.length) return;
    BOMBA.adim(PW, PKB, dt, (ne, c, hiz) => {
      if (ne === 'sek') { sekSesi(c, hiz); if (yol && c === yol.c && yol.L.length < 156) yol.L.push(c.p.slice()); return; }
      if (yol && c === yol.c) { yol.L.push(c.p.slice()); yol.bit = zaman + 7; }
      const can = o.can, zirh = o.zirh, kask = o.kask, r = BOMBA.patlat(PW, c, [o, ...kuklalar], A, POLIGON.kutular, true);
      o.can = can; o.zirh = zirh; o.kask = kask; o.canli = true; o.darbe = 0;
      if (PW.duman.length > 3) PW.duman.shift();   // bomba bitmediği için arka arkaya çok sis atılabilir: en çok üç bulut kalır
      E.push({ t: 'patla', silah: c.silah, p: r.p, hasar: r.hasar, kor: r.kor, olu: r.olu, no: c.no, kim: 0 });
    }, false);
    if (yol && yol.bit === Infinity) { const p = yol.c.p, n = yol.L.length, s = n ? yol.L[n - 1] : yol.bas; if (n < 150 && Math.hypot(p[0] - s[0], p[1] - s[1], p[2] - s[2]) > (n ? 22 : 70)) yol.L.push(p.slice()); }   // ilk nokta gözün önünü kapatmasın diye 70 birim öteden başlar
  }
  let yol = null;   // antrenmanda son atılan bombanın izlediği yol: noktalarla gösterilir, patladıktan 7 saniye sonra silinir

  // ---------- kip değiştirme ----------
  const E = [];
  let S = { atis: 0, isabet: 0, kafa: 0, oldurme: 0 }, zaman = 0, ilkGiris = 0, dunyaKurulu = null;
  const sv = { sars: 0, dus: 0, nisAci: 0, nisHiz: 0 }, kam = [0, 0];   // sars: atışın kamerayı kısa süre yukarı itmesi (yalnız görüntü); nis*: keskin nişancının yavaş geri tepmesi
  let korSon = 0;   // arkadaşla maçta ışık bombasının ekranda biteceği an (gerçek saat, ms): haber hattın gecikmesi kadar geç gelir, tahmin edilen körlük ise sunucuyla aynı anda biter; ekran yine de tam süre beyaz kalır
  let onceGoz = [0, 0, 0], kizar = 0, hasarYer = null, hasarT = -9, olumT = -9, sonSay = 0, sonOn = false, sonFov = 90;
  const onceK = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];   // her oyuncunun bir önceki tikteki yeri (tikler arasında akıcı çizim)
  let botlar = [], izlenen = -1;   // izlenen: 2v2'de ölünce gözünden bakılan takım arkadaşı
  const dortlu = () => !!m && m.o.length > 2, takimli = () => dortlu() && m.kip === 'tur' && !m.sc.yok, serbest = () => !!m && m.kip !== 'tur', kisiNo = i => (dortlu() ? 10 + i : RAKIP_ID);   // çizicideki kişi numarası

  function gorunumSifirla() { onceGoz = SIM.goz(o, A, true); kam[0] = kam[1] = 0; sv.sars = sv.dus = sv.nisAci = sv.nisHiz = 0; }
  function dunyaSec(h) {
    if (dunyaKurulu !== h) { CIZIM.dunyaKur(h); dunyaKurulu = h; }
    harita = h; CIZIM.temizle(true); E.length = 0; yol = null; otoSahne();
    kizar = 0; hasarYer = null; olumT = -9; korSon = 0; SES.cinDur();
    akisTemizle();
  }
  function kipGoster() {   // göstergenin kipe göre görünen parçaları
    const d = mod !== 'poligon';
    $('skor').hidden = !d; $('can').hidden = !d; $('ipucu').hidden = d; $('bombalar').hidden = d && !!m && !m.sc.bomba; if (d) $('sure').hidden = true;
    $('s-rakip').textContent = mod === 'cevrim' ? 'Arkadaşın' : d ? (serbest() ? '' : rakipAd()) : ''; $('skor').firstElementChild.textContent = 'Sen'; gTakim = '';
    $('sayim').hidden = mod === 'duello'; $('olcum').hidden = mod === 'duello' && !tercih.olcum; $('hud').classList.toggle('mac', mod === 'duello'); $('hud').classList.toggle('olcer', tercih.olcum); if (mod !== 'duello') EKRAN.sifirla();
    $('duyuru').hidden = true;
  }
  function poligonaGec() {
    vitrinKapat(false); mod = 'poligon'; m = null; bot = null; oyun = null; macSonuc = null; ben = 0; poligonGiris = false;   // antrenmana yeniden girilene kadar Enter ve ana düğme düelloyu başlatır
    SIM.ayarKur(A, tercih.duello.zipla, tercih.ayar);
    dunyaSec(POLIGON); o = null; dogur();
    talimKapat(); S = { atis: 0, isabet: 0, kafa: 0, oldurme: 0 };
    for (const q of kuklalar) { q.canli = true; q.olu = false; q.can = 100; q.zirh = 100; q.bekle = 0; }
    kipGoster(); menuGuncelle();
    if (oto.bekliyor && tercih.grafik === 'oto' && !TEST) setTimeout(() => { if (oto.bekliyor && tercih.grafik === 'oto') kaliteOlc(); }, 400);   // maç sırasında ertelenen kalite ölçümü
  }
  // t: { arena, sec: MAC seçenekleri, sv: koltuk başına bot (ad ya da ayar nesnesi; yoksa boş), oyun: { tur, kip, r, kisi, guc }, ilk: ilk turun bekleyişi (sn) }
  function macBaslat(t) {
    const d = tercih.duello, h = ARENA[t.arena] || ARENA.harman, tohum = t.tohum;
    vitrinKapat(false); mod = 'duello'; macSonuc = null; erSonuc = null; ben = 0; yavasBit = 0; macZipla = d.zipla; SIM.ayarKur(A, d.zipla, tercih.ayar); dunyaSec(h);
    BOT.agKur(h);   // yürüme ağı arenanın ilk maçında kurulur (bir kerelik)
    m = MAC.yeni(h, A, Object.assign({ tohum, secim: [{ tufek: d.tufek, tabanca: d.tabanca }, 'rastgele', 'rastgele', 'rastgele'] }, t.sec)); m.sek = sekSesi;   // bot her tur kendi tüfeğini ve tabancasını seçer
    botlar = m.o.map((x, i) => (t.sv[i] ? BOT.yeni(t.sv[i], ((tohum ^ 0x5bd1e995) + (i - 1) * 7919) >>> 0) : null)); bot = botlar[1];
    oyun = Object.assign({ katil: -1, sozT: -9, sozNo: tohum % 3, turBas: 0, taban: 0 }, t.oyun); oyun.iz = KARIYER.izle(m.kip, d.bicak === 1); if (t.ilk && !TEST) m.sure = t.ilk;
    o = m.o[0]; talimKapat(); S = { atis: 0, isabet: 0, kafa: 0, oldurme: 0 };
    CIZIM.el.kaplama = kariyer.kaplama; if (CIZIM.isit) CIZIM.isit();
    EKRAN.sifirla(); turBasiGorunum(); kipGoster(); menuGuncelle();
  }
  const yeniTohum = () => (TEST ? 77 : ((Math.random() * 0x7fffffff) | 0) + 1);
  function kisiSec(n, tohum) { const L = KARIYER.LISTE.filter(r => RAKIPLER.HUY[r.kod]), c = []; let s = tohum >>> 0; while (c.length < n) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; c.push(L.splice((s >>> 8) % L.length, 1)[0]); } return c; }   // serbest kiplerde meydana gelenler: ikizler ve Ayna dışında herkes
  const gucSinir = g => Math.max(0, Math.min(3, g)), PES_BAS = 2.4, PES_ART = 0.16;   // Peş Peşe: ilk gelen oyuncudan bu kadar düzey aşağıda, her indirişte biraz daha güçlü
  function duelloBasla() {   // Serbest: düello ya da yeniden doğulan kipler
    const d = tercih.duello, tohum = yeniTohum(), g = seviyeNo(d.seviye);
    if (d.kip === 'duello') {
      const K = [null, ...kisiSec(d.kisi - 1, tohum)], sv = d.seviye === 'guc' ? BOT.guc(gucSinir(g)) : d.seviye;
      macBaslat({ tohum, arena: d.arena, sec: Object.assign({ hedef: d.hedef, duzen: d.duzen, bomba: d.bomba, oyuncu: d.kisi }, TEST ? null : { donSure: 2.2, araSure: 2.8 }), sv: K.map(r => r && sv), oyun: { tur: 'serbest', kip: 'duello', kisi: K, guc: K.map(() => g) } });
      duyur('Tur 1', MAC.DUZEN[m.duzen].ad + ' · ' + ZIPLA_YAZI[macZipla] + ' · ilk ' + d.hedef + ' turu alan kazanır', m.sc.donSure); return;   // kipGoster duyuruyu gizler; duyuru ondan sonra açılır
    }
    const K = [null, ...kisiSec(3, tohum)], fark = d.kip === 'pes' ? [0, -PES_BAS, -PES_BAS, -PES_BAS] : [0, -0.7, -0.35, 0], G = fark.map(x => (d.kip === 'pes' ? Math.max(-2, g + x) : gucSinir(g + x)));
    macBaslat({ tohum, arena: d.arena, sec: { kip: d.kip, oyuncu: 4, duzen: d.duzen, bomba: false }, sv: K.map((r, i) => r && BOT.guc(G[i], RAKIPLER.HUY[r.kod])), oyun: { tur: 'serbest', kip: d.kip, kisi: K, guc: G, taban: g - PES_BAS } });
    duyur(KIP_AD[d.kip], d.kip === 'kapisma' ? 'Herkes tek. ' + m.sc.hedef + ' kişiyi ilk indiren kazanır; indirdikçe canın dolar.' : d.kip === 'yaris' ? 'Her silahla iki kişi indir, sıradakine geç. Son basamak bıçak.' : 'Tek canın var. Her indirdiğinde canın dolar, gelenler güçlenir.' + (kariyer.pes.en ? ' Rekorun ' + kariyer.pes.en + '.' : ''), m.sc.donSure);
  }
  function erBasla(kod) {   // Er Meydanı: rakibin kendi arenası, silahı ve huyu
    const r = KARIYER.bul(kod), d = tercih.duello; if (!r || !KARIYER.acikMi(kariyer, r.no)) return false;
    const yor = KARIYER.yorgunluk(kariyer, kod), sv = RAKIPLER.ayar(r, kariyer.guc).map(x => x && (yor ? BOT.yumusat(x, yor) : x)), g = RAKIPLER.etkin(r, kariyer.guc) - 2 * yor;
    const K = r.kod === 'ikizler' ? [null, Object.assign({}, r, { ad: 'Büyük İkiz' }), null, Object.assign({}, r, { ad: 'Küçük İkiz' })] : [null, r];
    secili = kariyer.son = kod; macBaslat({ tohum: yeniTohum(), arena: r.arena, sec: Object.assign({ bomba: false, donSure: 2.2, araSure: 2.8 }, r.mac), sv: [null, ...sv], ilk: 4.6, oyun: { tur: 'er', kip: 'tur', r, kisi: K, guc: K.map(() => g) } });
    EKRAN.tanitim(r, KARIYER, r.basla); return true;
  }
  function turBasiGorunum() {
    gorunumSifirla();
    m.o.forEach((q, i) => { for (let j = 0; j < 3; j++) onceK[i][j] = q.p[j]; }); izlenen = -1;
    kizar = 0; hasarYer = null; olumT = -9; korSon = 0; SES.cinDur(); sonSay = Math.ceil(m.sure); sonOn = false;
    oncekiSilah = o.elde && o.elde.length > 1 ? o.elde[1] : o.silah;
    if (oyun) oyun.katil = -1; EKRAN.olum(null);
    CIZIM.temizle(false);
  }
  const macSuruyor = () => mod !== 'poligon' && !!m && m.evre !== 'bitti';
  const rakipAd = () => (mod === 'cevrim' ? (dortlu() ? 'Botlar' : 'Arkadaşın') : oyun.tur === 'er' ? oyun.r.ad : takimli() ? 'Rakip takım' : oyun.kisi[1].ad);
  const kisiAd = i => (i === ben ? 'Sen' : mod === 'duello' && oyun.kisi[i] ? oyun.kisi[i].ad : ((i ^ ben) & 1) === 0 ? (mod === 'cevrim' ? 'Arkadaşın' : 'Takım arkadaşın') : 'Rakip ' + ((i >> 1) + 1));   // 2v2

  // ---------- girdi ----------
  const tus = new Set();
  let kilitli = false, hazir = false, poligonGiris = false, ham = null, fare0 = false, fare2 = false, atesBas = false, atesAci = null, ziplaBas = false, doldurBas = false, durbunBas = false, silahIste = -1, sonTeker = 0, inceleBas = false;
  const incele = { t: 0, sure: 0, no: -1, ses: false, istek: -9 };   // silah inceleme (F): yalnız görüntüdür, oyunu etkilemez; ateş, doldurma, silah değişimi, dürbün ve ölüm keser
  const OYUN_TUSU = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyC', 'ControlLeft', 'ShiftLeft', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'KeyZ', 'KeyX', 'KeyV', 'KeyQ', 'KeyT', 'KeyB', 'Tab', 'Enter']);
  const test = { kos: false, dondur: false, rakipTakim: -1 };   // kos: döngü benzetimi sürsün; dondur: döngü çizmesin (son elle çizilen kare ekranda kalsın)
  const etkin = () => !kayip && (TEST ? test.kos : kilitli);
  const TUM_SILAH = SIM.SILAHLAR.map((w, i) => i);
  const eldeki = () => (o.elde ? o.elde : TUM_SILAH);   // düelloda turun silahları, antrenman alanında hepsi

  const secilir = () => eldeki().filter(i => SIM.silahVar(o, i));   // atılmış bomba sırada yoktur
  const atmaTuru = i => (SIM.SILAHLAR[i].atma ? SIM.SILAHLAR[i].atma.tur : ''), BOMBA_TUSU = { KeyZ: 'isik', KeyX: 'duman', KeyV: 'parca' };
  function tusBas(kod) {
    tus.add(kod);
    if (talim && mod === 'poligon' && talimTus(kod)) return;
    if (kod === 'Space') ziplaBas = true;
    else if (kod === 'KeyR') doldurBas = true;
    else if (kod === 'KeyF') inceleBas = true;
    else if (/^Digit[0-9]$/.test(kod)) {   // düelloda tuş yuvadır (1 ana silah, 2 tabanca, 3 bıçak, 4 sıradaki bomba); antrenman alanında silahın sırası (0: onuncu)
      const L = secilir(), n = +kod[5];
      if (o.elde) { const w = L.filter(i => SIM.SILAHLAR[i].yuva === n); if (w.length) silahIste = w[(w.indexOf(o.silah) + 1) % w.length]; } else if ((n || 10) <= L.length) silahIste = L[(n || 10) - 1];
    }
    else if (BOMBA_TUSU[kod]) { const w = secilir().find(i => atmaTuru(i) === BOMBA_TUSU[kod]); if (w !== undefined) silahIste = w; }
    else if (kod === 'KeyQ') { const L = secilir(); silahIste = L.includes(oncekiSilah) && oncekiSilah !== o.silah ? oncekiSilah : L[(L.indexOf(o.silah) + 1) % L.length]; }
    else if (mod === 'poligon' && kod === 'KeyT') talimBasla(sonDers, null);
    else if (mod === 'poligon' && kod === 'KeyB') { dogur(); yol = null; duyur('Başlangıç noktası', '', 1.2); }
  }
  function fareOynat(dx, dy) {
    if (Math.abs(dx) > 3000 || Math.abs(dy) > 3000) return;   // tarayıcının ara sıra ürettiği sıçramaları at
    const s = SIM.SILAHLAR[o.silah], yakin = s.durbun && o.durbun > 0 && o.canli !== false ? s.durbun.fov[o.durbun - 1] / 90 : 1;   // dürbünde fare, görüş açısı oranında yavaşlar
    const k = tercih.hassas * 0.022 * yakin, B = mod === 'cevrim' ? ag.bakis : null;   // çevrim içi kipte bakış ayrı tutulur: sunucu düzeltmesi fareyi geri almasın
    let yaw = (B ? B[0] : o.yaw) - dx * k, pitch = (B ? B[1] : o.pitch) - dy * k;
    if (yaw > 360) yaw -= 360; else if (yaw < -360) yaw += 360;
    if (pitch > 89) pitch = 89; else if (pitch < -89) pitch = -89;
    o.yaw = yaw; o.pitch = pitch; if (B) { B[0] = yaw; B[1] = pitch; }
  }
  const sagTutulur = () => { const s = SIM.SILAHLAR[o.silah]; return !!(s.yakin || s.atma); };
  function araGec() { if (mod === 'duello' && m.evre === 'ara' && zaman - araBas > 0.35 && performance.now() > yavasBit) m.sure = Math.min(m.sure, TIK / 2); }   // tur bitti: tıklayan beklemez
  function komutAl() {
    const k = SIM.komut();
    k.ileri = (tus.has('KeyW') || tus.has('ArrowUp') ? 1 : 0) - (tus.has('KeyS') || tus.has('ArrowDown') ? 1 : 0);
    k.yan = (tus.has('KeyD') || tus.has('ArrowRight') ? 1 : 0) - (tus.has('KeyA') || tus.has('ArrowLeft') ? 1 : 0);
    k.comel = tus.has('KeyC') || tus.has('ControlLeft'); k.yuru = tus.has('ShiftLeft');
    k.zipla = ziplaBas || ((tercih.oto || A.otoZipla > 0) && tus.has('Space')); ziplaBas = false;
    k.ates = fare0; k.atesBas = atesBas; atesBas = false;
    k.doldur = doldurBas; doldurBas = false; k.silah = silahIste; silahIste = -1;
    k.durbun = durbunBas || (fare2 && sagTutulur()); durbunBas = false;   // bıçakta ve bombada sağ tık basılı tutulabilir
    return k;
  }
  const dugmede = e => /^(INPUT|BUTTON|TEXTAREA|SELECT|A)$/.test(e.target.tagName);
  addEventListener('keydown', e => {
    if (!kilitli && e.code === 'Space' && e.repeat && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); return; }   // maç biterken basılı kalan boşluk menüyü kaydırmasın, odaktaki düğmeye basmasın
    if (!kilitli) { if (hazir && !kayip && e.code === 'Enter' && !e.repeat && !perde.hidden && !dugmede(e)) anaEylem(false); return; }
    if (OYUN_TUSU.has(e.code)) e.preventDefault();
    if (e.repeat) tus.add(e.code); else tusBas(e.code);   // tekrar olayı yalnız "basılı" bilgisini tazeler; zıplama gibi tek seferlik işleri yinelemez
  });
  // macOS, Cmd basılıyken bırakılan tuşları bildirmeyebilir; Cmd bırakılınca basılı tuş kaydı silinir ki tuş takılı kalmasın.
  addEventListener('keyup', e => { if (e.code === 'MetaLeft' || e.code === 'MetaRight') tus.clear(); else tus.delete(e.code); });
  const pimTak = () => { if (mod !== 'cevrim' && o && o.pim) { o.pim = 0; o.pimT = 0; } };   // oyun durdu: çekilmiş pim takılır, dönüşte bomba kendiliğinden atılmasın (arkadaşla maçta oyun sürer, bomba atılır)
  addEventListener('blur', () => { tus.clear(); fare0 = false; fare2 = false; pimTak(); });
  document.addEventListener('mousemove', e => { if (kilitli) fareOynat(e.movementX, e.movementY); });
  // macOS'ta Ctrl + sol tık bazı tarayıcılarda sağ tık olarak gelir; Ctrl çömelme tuşu olduğu için o da ateş sayılır.
  // Dürbünlü silah, bıçak ya da bomba eldeyken sağ tık her zaman dürbün, saplama ya da yakına atıştır (çömelerek dürbün açmak sık yapılır).
  const atesTusu = e => e.button === 0 || (e.button === 2 && e.ctrlKey && !SIM.SILAHLAR[o.silah].durbun && !sagTutulur());
  document.addEventListener('mousedown', e => {
    if (!kilitli) return;
    if (e.button === 0) araGec();
    if (atesTusu(e)) { fare0 = true; atesBas = true; atesAci = [o.yaw, o.pitch]; ag.atesGorT = ag.sonGorT; }
    else if (e.button === 2) { durbunBas = true; fare2 = true; ag.atesGorT = ag.sonGorT; }
  });
  document.addEventListener('mouseup', e => { if ((e.button === 0 || e.button === 2) && !(e.buttons & 1)) fare0 = false; if (!(e.buttons & 2)) fare2 = false; });
  document.addEventListener('contextmenu', e => { if (kilitli) e.preventDefault(); });
  addEventListener('wheel', e => {
    if (!kilitli) return;
    e.preventDefault();
    if (tercih.teker) ziplaBas = true;
    else if (performance.now() - sonTeker > 250) { sonTeker = performance.now(); const L = secilir(); silahIste = L[(L.indexOf(o.silah) + 1) % L.length]; }
  }, { passive: false });
  addEventListener('beforeunload', e => { if (kilitli || (ag.bag && ag.durum === 'acik')) { e.preventDefault(); e.returnValue = ''; } });

  let kilitIstek = false;
  async function kilitle() {
    if (kayip || kilitIstek || document.pointerLockElement === tuval) return;   // görüntü yokken başlama; aynı anda tek istek (ikincisi ilkini bozar)
    kilitIstek = true;
    SES.baslat(); SES.ortam(true);
    $('uyari').hidden = true;
    const sureli = s => Promise.race([s, new Promise((_, ret) => setTimeout(() => ret(new Error('kilit isteği sonuçlanmadı')), 4000))]);   // istek asılı kalırsa düğme ölmesin
    try {
      const s = tuval.requestPointerLock({ unadjustedMovement: true });   // ivmesiz (ham) fare; yalnız Chrome ve Edge'de var
      if (s && typeof s.then === 'function') { await sureli(s); ham = true; } else ham = false;
    } catch (e1) {
      ham = false;
      try { const s2 = tuval.requestPointerLock(); if (s2 && typeof s2.then === 'function') await sureli(s2); }
      catch (e2) { $('uyari').hidden = false; $('uyari').textContent = 'Fare kilitlenemedi. Bir saniye bekleyip yeniden dene.'; }
    } finally { kilitIstek = false; }
  }
  document.addEventListener('pointerlockchange', () => {
    // Görüntü bağlantısı koptuktan sonra gelen kilit (istek kopmadan önce yapılmış olabilir) kabul edilmez: menü ve uyarı görünür kalır.
    if (kayip && document.pointerLockElement === tuval) { document.exitPointerLock(); return; }
    kilitli = document.pointerLockElement === tuval;
    perde.hidden = kilitli;
    if (kilitli) vitrinKapat(true); else sekmeSec(mod === 'poligon' ? 'talim' : mod === 'duello' ? (oyun.tur === 'er' ? 'er' : 'bot') : 'arkadas');
    $('hud').classList.toggle('sakli', !kilitli);
    tus.clear(); fare0 = false; fare2 = false; atesBas = ziplaBas = doldurBas = durbunBas = false; silahIste = -1;
    if (kilitli) { son = performance.now(); birikim = 0; ilkGiris = ilkGiris || zaman + 0.001; if (mod === 'poligon') poligonGiris = true; }
    else {
      pimTak();
      menuGuncelle();
      if (ham === false && !kayip) { $('uyari').hidden = false; $('uyari').textContent = 'Bu tarayıcı ivmesiz (ham) fare vermiyor; nişan hissi farklı olur. Chrome ile aç.'; }
    }
  });
  document.addEventListener('pointerlockerror', () => { $('uyari').hidden = false; $('uyari').textContent = 'Fare kilitlenemedi. Bir saniye bekleyip yeniden dene.'; });
  // Oyuna giriş: fare kilidi, "Tam ekranda oyna" seçiliyse aynı tıklamada tam ekran da istenir (ikisi de tıklama ister). Kilit alınamadıysa ya da
  // tam ekrana geçiş kilidi düşürdüyse geçişten hemen sonra bir kez daha istenir; tarayıcı tam ekrandayken bunun için yeni tıklama aramaz.
  let tamIstendi = 0;
  const tamKilit = () => { if (document.fullscreenElement && document.pointerLockElement !== tuval && performance.now() - tamIstendi < 4000) kilitle(); };
  function gir() {
    const ilk = kilitle();
    if (!tercih.tam || kayip) return;
    tamIstendi = performance.now();
    if (!document.fullscreenElement) {
      try { const s = document.documentElement.requestFullscreen(); if (s && s.then) s.then(() => setTimeout(tamKilit, 150), () => { /* tam ekran verilmezse pencerede oyna */ }); } catch (e) { /* aynı */ }
    }
    if (ilk) ilk.then(() => setTimeout(tamKilit, 150));
  }
  // Ana düğmenin (ve Enter'ın) yaptığı iş duruma göre değişir: arkadaş bağlıysa çevrim içi maç, değilse bota karşı düello.
  function anaEylem(dugme) {   // dugme: ana düğmeye basıldı (Enter değil)
    if (kayip || !hazir) return;
    if (ag.durum === 'acik') {
      if (mod === 'cevrim' && macSuruyor()) { gir(); return; }
      if (ag.rol === 'ev') { if (!ag.karsi || ag.uyumsuz) return; agBasla(); gir(); }
      else if (ag.bekleyen) { const a = ag.bekleyen; ag.bekleyen = null; agMacKur(a); gir(); }
      return;
    }
    if (!dugme && mod === 'poligon' && poligonGiris && !(talim && talim.kart)) { gir(); return; }   // antrenman yarıdaysa Enter oraya döner
    if (!dugme && sekme === 'talim' && !macSuruyor()) { dersAc('gunluk'); return; }
    if (!macSuruyor()) {
      if (!dugme && (sekme === 'dolap' || sekme === 'ayar')) return;
      if (sekme === 'er') { if (erSonuc && erSonuc.kazandi && erSonuc.son.sirada) secili = erSonuc.son.sirada.kod; if (!erBasla(secili)) return; } else duelloBasla();
    }
    gir();
  }
  $('tekrar').addEventListener('click', () => { if (kayip || !hazir || macSuruyor() || ag.durum === 'acik') return; if (erBasla(secili)) gir(); });
  function rakipSec(kod) { erSonuc = null; secili = kod; if (KARIYER.acikMi(kariyer, KARIYER.bul(kod).no)) { kariyer.son = kod; kariyerSakla(); } menuGuncelle(); vitrinBak(); }
  function kaplamaSec(kod, acik) { vitrinKaplama = kod; if (acik) { kariyer.kaplama = kod; if (tercih.duello.bicak !== 1) { tercih.duello.bicak = 1; sakla(); bicakYaz(); } kariyerSakla(); } menuGuncelle(); }
  $('duello').addEventListener('click', () => anaEylem(true));
  $('oyna').addEventListener('click', () => { if (kayip || !hazir) return; if (mod !== 'poligon' || (talim && talim.kart)) poligonaGec(); gir(); });
  $('birak').addEventListener('click', () => {
    if (mod === 'poligon' && talim) { poligonaGec(); return; }   // yarıdaki ders bırakılır
    if (!macSuruyor()) { if (ag.kalan) { kalanYaz(null); menuGuncelle(); } return; }   // "Kalan maçı sil": sonraki maç 0 : 0'dan başlar
    if (mod !== 'cevrim') { poligonaGec(); return; }
    if (ag.rol !== 'ev' || !ag.bag) return;   // arkadaşla maç: ev sahibi bırakır, konuğa haber gider
    try { ag.bag.kontrol.gonder({ t: 'bitir' }); } catch (e) { /* kanal kapanmış */ }
    kalanYaz(null); agMacBitir(); poligonaGec();
  });
  $('tam').addEventListener('change', () => { tercih.tam = $('tam').checked; sakla(); });

  // Üç sekme: nişan talimi, bota karşı, arkadaşınla. Oyundan çıkınca oynanan kipin sekmesi açılır.
  function sekmeSec(ad) { if (sekme === 'dolap' && ad !== 'dolap') { kariyer.goruldu = kariyer.acik.slice(); vitrinKaplama = null; kariyerSakla(); } sekme = ad; $('pano').dataset.sekme = ad; for (const b of $('sekmeler').children) b.setAttribute('aria-pressed', String(b.dataset.ad === ad)); vitrinBak(); }
  for (const b of $('sekmeler').children) b.addEventListener('click', () => { sekmeSec(b.dataset.ad); menuGuncelle(); if (!TEST) try { localStorage.setItem('meydanSekme2', sekme); } catch (e) { /* saklanamazsa sürsün */ } });
  const IPUCU = '<kbd>W A S D</kbd> yürü · <kbd>Boşluk</kbd> zıpla · <kbd>C</kbd> çömel · <kbd>Shift</kbd> sessiz yürü<br>Bunnyhop: <kbd>Boşluk</kbd> basılı, havada <kbd>A</kbd> + fare sola, <kbd>D</kbd> + fare sağa<br><kbd>1</kbd>–<kbd>7</kbd> silah · <kbd>8</kbd> <kbd>9</kbd> <kbd>0</kbd> bomba (basılı tut, bırak) · <kbd>Sağ tık</kbd> dürbün · <kbd>R</kbd> doldur · <kbd>F</kbd> incele · <kbd>T</kbd> nişan dersi · <kbd>Esc</kbd> menü';
  function ipucuYaz() { $('ipucu').innerHTML = !talim ? IPUCU : '<b>' + TALIM.DERS[talim.kod].ad + '</b> · ' + TALIM.DERS[talim.kod].konu + '<br><kbd>T</kbd> yeniden başlat · <kbd>B</kbd> serbest alan · <kbd>Esc</kbd> menü'; }

  // ---------- menü ----------
  let bicakYaz = null;
  function secenekKur(id, liste, al, ver) {   // liste: [[değer, ad, resim, açıklama], ...]; resim verilirse düğme resimli karttır
    const kok = $(id); kok.textContent = '';
    for (const [deger, ad, resim, not] of liste) {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(al() === deger));
      if (resim) { const i = document.createElement('img'), n = document.createElement('b'), s = document.createElement('span'); i.src = resim; i.alt = ''; i.width = 400; i.height = 225; n.textContent = ad; s.textContent = not; b.append(i, n, s); } else if (not) { const n = document.createElement('b'), s = document.createElement('span'); n.textContent = ad; s.textContent = not; b.append(n, s); } else b.textContent = ad;
      b.addEventListener('click', () => { ver(deger); sakla(); for (const c of kok.children) c.setAttribute('aria-pressed', String(c === b)); menuGuncelle(); });
      kok.appendChild(b);
    }
  }
  const yuzde = (a, b) => (b ? Math.round(100 * a / b) : 0);
  function menuGuncelle() {
    { const z = $('sec-seviye'), y = tercih.duello.oda === 4 ? 'bot arkadas' : 'bot'; if (z.dataset.s !== y) z.dataset.s = z.previousElementSibling.dataset.s = y; }   // botların zorluğu, çevrim içi 2v2'de de seçilir
    if (panelKural && panelKural !== botKurali()) panelKur();   // kural değişti: panel yeni kuralın değerlerini göstersin
    const suruyor = macSuruyor(), d = tercih.duello, bagli = ag.durum === 'acik', ev = ag.rol === 'ev', ana = $('duello');
    let yazi = ana.textContent, kapali = !hazir;
    if (hazir && bagli) {
      if (mod === 'cevrim' && suruyor) yazi = 'Maça dön (' + m.skor[ben] + ' : ' + m.skor[ben ^ 1] + ')';
      else if (ev) { yazi = kalanUygun() ? 'Maça kaldığı yerden devam et (' + ag.kalan.skor[0] + ' : ' + ag.kalan.skor[1] + ')' : macSonuc ? 'Yeni maçı başlat' : 'Maçı başlat'; kapali = !ag.karsi || ag.uyumsuz; }
      else if (ag.bekleyen) yazi = 'Maça gir';
      else { yazi = 'Ev sahibinin maçı başlatması bekleniyor'; kapali = true; }
    } else if (hazir) yazi = suruyor ? (serbest() ? KIP_AD[m.kip] + ': devam et' : oyun.tur === 'er' ? 'Maça dön (' + m.skor[0] + ' : ' + m.skor[1] + ')' : 'Düelloya devam et (' + m.skor[0] + ' : ' + m.skor[1] + ')')
      : sekme === 'er' ? (erSonuc ? (erSonuc.kazandi && erSonuc.son.sirada ? 'Sıradaki: ' + erSonuc.son.sirada.ad : 'Rövanş') : 'Meydana çık') : macSonuc ? (d.kip === 'duello' ? 'Yeni maç' : 'Bir daha') : d.kip === 'duello' ? 'Düelloya başla' : 'Başla';
    if (hazir && !bagli && !suruyor && sekme === 'er' && !erSonuc && !KARIYER.acikMi(kariyer, KARIYER.bul(secili).no)) kapali = true;
    $('tekrar').hidden = suruyor || bagli || !(erSonuc && erSonuc.kazandi && erSonuc.son.sirada);
    $('pano').dataset.kip = d.kip; { const u = $('unvan'), n = KARIYER.toplam(kariyer), y = KARIYER.unvan(kariyer) + '|' + n; if (u.dataset.y !== y) { u.dataset.y = y; u.textContent = ''; const b = document.createElement('b'); b.textContent = KARIYER.unvan(kariyer); u.append(b, '★ ' + n + ' / 30'); u.className = KARIYER.kemerli(kariyer) ? 'kemer' : ''; } }
    for (const b of $('sekmeler').children) if (b.dataset.ad === 'dolap') b.classList.toggle('haber', kariyer.acik.some(k => !kariyer.goruldu.includes(k)));
    if (sekme === 'er') { EKRAN.er($('er'), KARIYER, kariyer, { secili: suruyor && oyun.tur === 'er' ? oyun.r.kod : secili, sonuc: suruyor ? null : erSonuc }); EKRAN.sira($('erSira'), KARIYER, kariyer, { secili, sec: rakipSec }); }
    if (sekme === 'dolap') EKRAN.dolap($('dolapKap'), KARIYER, kariyer, kariyerEk(), kaplamaSec);
    ana.textContent = yazi; ana.disabled = kapali;
    const dersVar = mod === 'poligon' && !!talim && !talim.kart && !bagli, egitimde = mod === 'poligon' && poligonGiris && !bagli && !(talim && talim.kart);   // antrenman yarıda: Enter oraya döner, vurgulu düğme de odur
    $('oyna').textContent = egitimde ? (dersVar ? TALIM.DERS[talim.kod].ad + ' dersine dön' : 'Antrenmana devam et') : 'Antrenman alanı'; ana.dataset.s = bagli ? 'er bot arkadas' : 'er bot';
    $('oyna').className = egitimde ? 'ana' : 'dugme buyukce'; ana.className = egitimde ? 'dugme buyukce' : 'ana';
    $('oyna').hidden = suruyor || bagli; $('oyna').disabled = !hazir;   // maç sürerken antrenmana geçmek maçı silerdi; bunun için "Maçı bırak" var
    const kalanVar = !suruyor && ev && kalanUygun();   // yarıda kalan maç saklı: ev sahibi isterse silip 0 : 0'dan başlar
    $('birak').hidden = kalanVar || dersVar ? false : !suruyor || (mod === 'cevrim' && !ev);   // arkadaşla maçı yalnız ev sahibi bırakabilir
    $('birak').textContent = kalanVar ? 'Kalan maçı sil (0 : 0\'dan başla)' : dersVar ? 'Dersi bırak' : 'Maçı bırak';
    TALIM_EKRAN.menu($('talim'), talimKayit, bugun(), !hazir || suruyor || bagli, sonSonuc, dersAc);
    const kart = $('sonucKart');
    kart.hidden = !macSonuc;
    if (macSonuc && macSonuc.serbest) EKRAN.kipSonuc(kart, KARIYER, macSonuc.serbest);
    else if (macSonuc) {
      const r = macSonuc, b = r.ist[r.ben], k = r.ist[1 - r.ben], kazandim = r.kazanan === r.ben;
      EKRAN.kipSonuc(kart, KARIYER, { iyi: kazandim, baslik: (kazandim ? (r.takim ? 'Maçı kazandınız' : 'Maçı kazandın') : r.takim ? 'Maçı rakip takım aldı' : r.cevrim ? 'Maçı arkadaşın aldı' : 'Maçı ' + r.rakipAd + ' aldı') + ' · ' + r.skor[r.ben] + ' : ' + r.skor[1 - r.ben], ist: b, alt: r.rakipAd + ': isabet %' + yuzde(k.isabet, k.atis) + ' · kafadan %' + yuzde(k.kafa, k.isabet) + ' · verdiği hasar ' + Math.round(k.hasar), kaplama: r.kaplama });
    }
    $('aciklama').textContent = bagli
      ? (mod === 'cevrim' && suruyor ? 'Arkadaşınla maç sürüyor: ' + m.harita.ad + ', ' + MAC.DUZEN[m.sc.duzen].ad.toLowerCase() + ', ' + ZIPLA_YAZI[macZipla] + ', ilk ' + m.sc.hedef + ' turu alan kazanır. Menü açıkken maç durmaz.'
        : ev ? 'Arkadaşın bağlı. Arena, silah düzeni, maç uzunluğu, zıplama ve bombaları sen seçersin; tüfek ve tabancasını herkes kendi seçer. Zorluk yalnız bota karşı geçerlidir.'
          : 'Ev sahibine bağlısın. Arena, silah düzeni, maç uzunluğu, zıplama ve bombaları o seçer; tüfek ve tabanca seçimin senindir.')
      : suruyor
        ? 'Maç durdu: ' + (oyun && oyun.tur === 'er' ? oyun.r.ad : KIP_AD[oyun ? oyun.kip : 'duello']) + ', ' + m.harita.ad + ' arenası. Aşağıdaki seçimler yeni maçta geçerli olur.'
        : sekme === 'arkadas' && d.oda === 4 ? 'Çevrim içi 2v2: sen ve arkadaşın bir takım, karşınızda iki bot. Odayı kuran arenayı, silahı ve botların zorluğunu seçer. Bomba yoktur, birbirinizi vuramazsınız; önce sen inersen arkadaşını izlersin.'
        : sekme === 'bot' && d.kisi === 4 ? 'Turlu 2v2: sen ve bir bot, iki bota karşı. Rakip takımın ikisi de inince tur sizindir; önce sen inersen takım arkadaşını izlersin. Bomba yoktur, takım arkadaşın vurulmaz.'
        : sekme === 'bot' && d.kip !== 'duello' ? { kapisma: 'Sen ve üç rakip, herkes tek. İnen hemen yeniden doğar; 20 kişiyi ilk indiren kazanır. Yaklaşık iki dakika.', yaris: 'Herkes aynı silahla başlar. İki kişi indiren sıradaki silaha geçer; yedi basamağı ilk bitiren kazanır. Bıçaklanan bir basamak düşer.', pes: 'Tek can. Rakipler birer birer gelir, sonra ikişer, üçer; indirdikçe canın dolar. Kaç kişi dayanırsın?' + (kariyer.pes.en ? ' Rekorun ' + kariyer.pes.en + '.' : '') }[d.kip]
        : 'Turlu 1v1: rakibini indiren turu alır, ilk ' + d.hedef + ' turu alan maçı kazanır.' + (sekme === 'arkadas' ? ' Aşağıdan oda kurup arkadaşını çağır.' : '');
    cevrimGoster();
  }
  function cevrimGoster() {
    const d = ag.durum, el = $('cv-durum'), ev = ag.rol === 'ev';
    let yazi, sinif = '';
    if (d === 'yok') { yazi = ag.neden || 'Oda kur, çıkan bağlantıyı arkadaşına yolla; o bağlantıyı açınca buluşursunuz.'; if (ag.neden) sinif = 'kotu'; }
    else if (d === 'acik') {
      yazi = ag.uyumsuz ? 'Bağlandınız ama oyun sürümleri farklı (sen ' + SURUM + ', arkadaşın ' + ag.karsi.surum + '). İkiniz de sayfayı yenileyin; oda aynı kodla yeniden açılır.'
        : 'Arkadaşın bağlı' + (ag.bag && ag.bag.aktarma ? ' (aktarma üzerinden)' : '') + (ag.rtt ? ' · gecikme ' + Math.round(ag.rtt) + ' ms' : '') + (ev ? '. Aşağıdaki düğmeyle maçı başlat.' : '. Maçı ev sahibi başlatır.');
      sinif = ag.uyumsuz ? 'kotu' : 'iyi';
    } else if (d === 'baglaniyor') yazi = ag.neden || 'Bağlanılıyor…';   // neden: aktarmaya geçiş bildirimi
    else if (ag.neden) { yazi = ag.neden; sinif = 'kotu'; }   // kopma sonrası: oda yeniden açıldı ya da yeniden bağlanılıyor
    else yazi = ev ? 'Oda açık, arkadaşın bekleniyor. Bağlantıyı ya da kodu ona yolla; sen bu arada antrenman yapabilirsin.' : 'Oda aranıyor…';
    el.textContent = yazi; el.className = sinif;
    // Doğrudan bağlantı olmadığında iki ağın kısa özeti (adres içermez): sorunun hangi tarafta olduğu ekran görüntüsünden anlaşılsın
    const agYazi = q => [q.dis ? q.dis + ' dış adres' + (q.degisken ? ' (kapısı değişken)' : '') : '', q.v6 ? 'IPv6' : ''].filter(Boolean).join(' + ') || (q.yerel ? 'dış adres yok' : 'bilgi gelmedi'), tani = ag.tani && (d === 'acik' ? ag.bag && ag.bag.aktarma : !!ag.neden) ? ag.tani : null;
    $('cv-tani').hidden = !tani; if (tani) $('cv-tani').textContent = 'Ağ bilgisi: sen ' + agYazi(tani.ben) + ' · arkadaşın ' + agYazi(tani.karsi);
    const yok = d === 'yok', tutuyor = yok && !!ag.tut;   // tutuyor: ev sahibinin kopan odası yeniden açılmayı bekliyor; "Odadan ayrıl" bundan vazgeçirir
    $('cv-kur').hidden = !yok || tutuyor; $('cv-kod').hidden = !yok || tutuyor; $('cv-katil').hidden = !yok || tutuyor; $('cv-ayril').hidden = yok && !tutuyor;
    $('cv-kur').disabled = $('cv-katil').disabled = !hazir;
    $('cv-oda').hidden = !(ev && d !== 'yok' && d !== 'acik');
    if (ev && ag.kod) { $('cv-kodGoster').textContent = ag.kod.slice(0, 4) + ' ' + ag.kod.slice(4); $('cv-link').value = odaBaglantisi(); }
  }

  // ---------- çevrim içi (arkadaşla): oda, bağlantı, maç ----------
  // Odayı kuran sayfa yetkili odayı (ODA) kendi içinde yürütür; iki taraf da birer ISTEMCI ile oynar. Buluşma ve bağlantı src/ag/rtc.js içindedir.
  const ag = { bag: null, rol: '', durum: 'yok', neden: '', kod: '', karsi: null, uyumsuz: false, bekleyen: null, oda: null, c: null, uc: null, isci: null, ilerlet: null, odaSon: 0, bakis: [0, 0], sonGorT: 0, atesGorT: null, macNo: 0, rtt: 0, sonOlcum: 0,
    acildi: false, deneme: 0, karsiAyrildi: false, kalan: null, sonAyar: null, birakiyor: false, tut: '', tutZaman: 0, acAn: 0, acikAn: 0, kalanSon: 0, nedenGecici: false };
  // acildi: bu oda en az bir kez bağlandı · deneme: konuğun yeniden katılma sayısı · kalan: yarıda kalan maçın skoru (ev sahibi)
  // tut: ev sahibinin, kullanıcı ayrılana kadar açık tutulacak oda kodu · acAn: son oda açma denemesinin, acikAn: son bağlantının başladığı an
  const ODA_SAKLA = 'meydan-oda';   // ev sahibinin açık oda kodu bu sekmede saklanır: sayfa yenilenirse oda aynı kodla yeniden açılır
  const KALAN_SAKLA = 'meydan-kalan';   // yarıda kalan maçın skoru da saklanır: ev sahibi sayfayı yenilerse skor kaybolmaz
  const kalanYaz = k => { ag.kalan = k; if (!TEST) try { if (k) sessionStorage.setItem(KALAN_SAKLA, JSON.stringify(k)); else sessionStorage.removeItem(KALAN_SAKLA); } catch (e) { /* saklama kapalı: skor yalnız bellekte kalır */ } };
  const kalanOku = () => {
    try {
      const k = JSON.parse(sessionStorage.getItem(KALAN_SAKLA) || 'null'), tam = (x, ust) => Number.isInteger(x) && x >= 0 && x < ust;
      return k && Array.isArray(k.skor) && k.skor.length === 2 && tam(k.skor[0], 100) && tam(k.skor[1], 100) && tam(k.tur, 1000) && typeof k.arena === 'string' && typeof k.duzen === 'string' && tam(k.hedef, 100) && typeof k.an === 'number'
        ? { skor: [k.skor[0], k.skor[1]], tur: k.tur, arena: k.arena, duzen: k.duzen, zipla: varMi(SIM.ZIPLA, k.zipla) ? k.zipla : 'klasik', bomba: k.bomba === true, kisi: k.kisi === 4 ? 4 : 2, hedef: k.hedef, an: k.an } : null;
    } catch (e) { return null; }
  };
  const evMac = () => (ag.rol === 'ev' && ag.oda ? ag.oda.mac : null);   // ev sahibinde yetkili maç: sekme gizliyken de yürür (ekrandaki kopyası kare döngüsüyle güncellenir, geride kalabilir)
  const kalanSimdi = () => { const y = evMac(); return { skor: y.skor.slice(0, 2), kisi: ag.sonAyar.kisi, tur: y.tur + (y.evre === 'ara' ? 1 : 0), arena: ag.sonAyar.arena, duzen: ag.sonAyar.duzen, zipla: ag.sonAyar.zipla, bomba: ag.sonAyar.bomba, hedef: ag.sonAyar.hedef, an: Date.now() }; };
  // Ev sahibi süren maçın skorunu iki saniyede bir saklar (oda saatinden çağrılır: sekme gizliyken de çalışır). Maç bittiyse saklı skor silinir.
  // Maçın sonucu belli mi: bitmiş, ya da son tur kazanılmış (skor hedefe ulaşmış; "bitti" evresi tur arasından 3,5 sn sonra gelir).
  const macKarar = y => y.evre === 'bitti' || (y.sc.hedef > 0 && Math.max(y.skor[0], y.skor[1]) >= y.sc.hedef);
  function kalanGuncelle() {
    const y = evMac(); if (!y || !ag.sonAyar) return;
    if (macKarar(y)) { if (ag.kalan) kalanYaz(null); }
    else if (y.skor[0] + y.skor[1] > 0) kalanYaz(kalanSimdi());
  }
  const secimim = () => ({ tufek: tercih.duello.tufek, tabanca: tercih.duello.tabanca, bicak: tercih.duello.bicak });
  const secimDuzelt = s => ({ tufek: s && MAC.SINIF.tufek.includes(s.tufek) ? s.tufek : MAC.SINIF.tufek[0], tabanca: s && MAC.SINIF.tabanca.includes(s.tabanca) ? s.tabanca : MAC.SINIF.tabanca[0], bicak: s && s.bicak === 1 ? 1 : 0 });
  const odaBaglantisi = () => location.href.split('#')[0] + '#' + ag.kod;
  function ayarDuzelt(a) {   // maç ayarı: karşıdan gelen değerlerden yalnız bilinenler kabul edilir
    if (!a || typeof a !== 'object') return null;
    const r = { arena: varMi(ARENA, a.arena) ? a.arena : 'harman', duzen: varMi(MAC.DUZEN, a.duzen) ? a.duzen : 'tufek', hedef: HEDEFLER.includes(a.hedef) ? a.hedef : 9, tohum: (a.tohum >>> 0) || 1, no: (a.no | 0) & 255, kisi: a.kisi === 4 ? 4 : 2, seviye: varMi(BOT.SEVIYE, a.seviye) ? a.seviye : 'orta', ayar: {}, zipla: varMi(SIM.ZIPLA, a.zipla) ? a.zipla : 'klasik', bomba: a.bomba === true,
      secim: [secimDuzelt(a.secim && a.secim[0]), secimDuzelt(a.secim && a.secim[1])] };
    for (const [k, , min, max] of AYARLAR) if (a.ayar && typeof a.ayar[k] === 'number') r.ayar[k] = sinirla(a.ayar[k], min, max, SIM.AYAR[k]);
    if (Array.isArray(a.skor) && a.skor.length === 2 && a.skor.every(x => Number.isInteger(x) && x >= 0 && x < r.hedef)) {   // kopan maç kaldığı yerden
      r.skor = [a.skor[0], a.skor[1]]; r.tur = Number.isInteger(a.tur) && a.tur >= 0 && a.tur < 1000 ? a.tur : r.skor[0] + r.skor[1];
    }
    return r;
  }
  // Aynı bağlantıda art arda maçlar oynanır: paketin ilk baytı maç numarasıdır, önceki maçtan kalan paketler atılır. kapat() yalnız bu ucu ayırır, bağlantıyı kapatmaz.
  // Deneme için yapay ağ: adreste ?test=1&gecikme=60&titreme=8&kayip=0.02 varsa giden paketler o kadar (ms, tek yön) geciktirilir ve o oranda atılır.
  const yapayAg = (() => { const q = new URLSearchParams(location.search); return TEST && q.has('gecikme') ? { gecikme: +q.get('gecikme') || 0, titreme: +q.get('titreme') || 0, kayip: +q.get('kayip') || 0 } : null; })();
  function kanal(hat, no) {
    const yolla = yapayAg ? buf => { if (Math.random() >= yapayAg.kayip) setTimeout(() => hat.gonder(buf), yapayAg.gecikme + Math.random() * yapayAg.titreme); } : buf => hat.gonder(buf);
    const k = { mesaj: null, kapandi: null, gonder(t) { const g = new Uint8Array(t), a = new Uint8Array(g.length + 1); a[0] = no; a.set(g, 1); yolla(a.buffer); }, kapat() { if (hat.mesaj === al) hat.mesaj = null; k.mesaj = null; if (!ag.birakiyor && ag.uc === k) setTimeout(() => { if (ag.uc === k) koptu('Karşı taraf yanıt vermiyor; bağlantı kapatıldı.'); }, 0); } };
    const al = t => { const a = new Uint8Array(t); if (a.length > 1 && a[0] === no && k.mesaj) k.mesaj(a.buffer.slice(a.byteOffset + 1, a.byteOffset + a.length)); };
    hat.mesaj = al; return k;
  }
  // Bağlantı kullanıcı istemeden bitti: ev sahibi odayı aynı kodla yeniden açar, konuk yeniden katılmayı dener.
  function koptu(neden, kalici) {
    const rol = ag.rol, kod = ag.kod, acikti = ag.acildi, gitti = ag.karsiAyrildi, simdi = performance.now(), sure = simdi - ag.acAn;
    const deneme = acikti && simdi - ag.acikAn > 30000 ? 0 : ag.deneme;   // uzun süren bağlantıdan sonra sayı baştan başlar; açılıp hemen düşen bağlantıda sınır (2) korunur
    const soz = gitti ? (rol === 'ev' ? 'Arkadaşın odadan ayrıldı.' : 'Ev sahibi odayı kapattı.') : neden || 'Bağlantı koptu.';
    agKapat(soz, true); ag.deneme = 0;
    if (rol === 'ev' && kod && !kalici) {
      // Ev sahibinin odası kullanıcı ayrılana kadar aynı kodla açık tutulur: arkadaş aynı bağlantıyla (ya da sayfasını yenileyerek) döner.
      // Oda hiç bağlanmadan düşse de (internet gitti, aracılara ulaşılamadı) kod kaybolmaz; yeniden açma denemesi sürer.
      ag.tut = kod; clearTimeout(ag.tutZaman);
      const ac = () => { if (ag.tut !== kod || ag.bag) return; odaAc('ev', kod); if (ag.bag) { ag.neden = soz + (acikti ? ' Oda aynı kodla açık: arkadaşın aynı bağlantıyla dönebilir.' : ' Oda aynı kodla yeniden açılıyor.'); ag.nedenGecici = !acikti; menuGuncelle(); } };
      if (acikti || sure > 5000) ac(); else { ag.neden = soz + ' Oda birazdan aynı kodla yeniden açılacak.'; ag.tutZaman = setTimeout(ac, 5000); menuGuncelle(); }   // hemen düşen denemeler arasında 5 sn
    } else if (rol === 'ev') {   // kalıcı hata (tarayıcı ya da sayfa buluşmayı desteklemiyor): yeniden denemek boşuna, oda kodu bırakılır
      ag.tut = ''; clearTimeout(ag.tutZaman); if (!TEST) try { sessionStorage.removeItem(ODA_SAKLA); } catch (e) { /* saklama kapalı */ }
      menuGuncelle();
    } else if (rol === 'konuk' && kod && !gitti && (acikti || deneme > 0) && deneme < 2) {   // konuk aynı odaya yeniden katılmayı dener
      odaAc('konuk', kod);
      if (ag.bag) { ag.deneme = deneme + 1; ag.neden = 'Bağlantı koptu. Yeniden bağlanılıyor (' + ag.deneme + '/2)…'; menuGuncelle(); }
    } else if (rol === 'konuk' && deneme > 0 && !gitti) { ag.neden = 'Bağlantı koptu ve oda yeniden bulunamadı. Ev sahibi odayı açık tutuyorsa "Katıl" ile yeniden dene.'; menuGuncelle(); }
  }
  // Buluşma sunucusuna yeniden ulaşıldı: "ulaşılamadı, yeniden açılıyor" yazısı kalkar, oda yeniden açık görünür.
  const araciHazir = b => { if (b === ag.bag && ag.rol === 'ev' && ag.durum === 'bulusuyor' && ag.nedenGecici) { ag.neden = ''; ag.nedenGecici = false; menuGuncelle(); } };
  function agDurum(ad, neden, bag) {
    if (bag !== ag.bag) return;
    if (bag && bag.tani) ag.tani = bag.tani;
    if (ad === 'koptu') { koptu(neden, !!(bag && bag.kalici)); return; }
    if (!(ad === 'bulusuyor' && !neden)) ag.nedenGecici = false;
    ag.durum = ad; ag.neden = ad === 'bulusuyor' && !neden ? ag.neden : neden || '';
    if (ad === 'acik') {
      ag.acildi = true; ag.acikAn = performance.now(); ag.karsiAyrildi = false;
      bag.kontrol.mesaj = kontrolAl; bag.kontrol.gonder({ t: 'selam', surum: SURUM, secim: secimim() });
      SES.say(); if (perde.hidden) duyur('Arkadaşın bağlandı', 'Esc ile menüye dön.', 5);
    }
    menuGuncelle();
  }
  function odaAc(rol, kod) {
    sekmeSec('arkadas');
    if (ag.bag || !hazir) return;
    if (!window.RTC_BAG) { ag.neden = 'Bu tarayıcıda doğrudan bağlantı (WebRTC) yok.'; menuGuncelle(); return; }
    ag.neden = ''; ag.karsi = null; ag.uyumsuz = false; ag.bekleyen = null; ag.rtt = 0; ag.tani = null;
    const yol = TEST && new URLSearchParams(location.search).has('aktarma') ? { politika: 'relay' } : {};   // deneme: doğrudan yol kapalıymış gibi
    try {
      if (rol === 'ev') ag.bag = RTC_BAG.kur({ ...yol, durum: agDurum, araciHazir, kod: kod || ag.tut || undefined });   // ag.tut: kopan odanın kodu (yeniden açma beklenirken "Oda kur" da aynı kodu kullanır)
      else {
        const k = BULUS.kodDuzelt(kod);
        if (!k) { ag.neden = 'Oda kodu 8 karakter olmalı. Bağlantıyı açtıysan kod kendiliğinden gelir.'; menuGuncelle(); return; }
        ag.bag = RTC_BAG.katil(k, { ...yol, durum: agDurum });
      }
    } catch (e) { ag.bag = null; ag.neden = 'Oda açılamadı: ' + (e && e.message || e); menuGuncelle(); return; }
    ag.rol = rol; ag.kod = ag.bag.kod || ''; ag.durum = 'bulusuyor'; ag.acildi = false; ag.karsiAyrildi = false; ag.acAn = performance.now();
    if (rol !== 'ev') { ag.tut = ''; clearTimeout(ag.tutZaman); if (ag.kalan) kalanYaz(null); }
    if (!TEST) try {   // sayfa yenilenirse: ev sahibinin odası saklanan kodla, konuk adresteki kodla geri gelir
      if (rol === 'ev') { sessionStorage.setItem(ODA_SAKLA, ag.kod); if (location.hash) history.replaceState(null, '', location.pathname + location.search); }
      else { sessionStorage.removeItem(ODA_SAKLA); history.replaceState(null, '', location.pathname + location.search + '#' + ag.kod); }
    } catch (e) { /* saklama ya da adres değiştirme kapalı: yalnız yenileme kolaylığı kaybolur */ }
    menuGuncelle();
  }
  function agMacBitir() {   // çevrim içi maçın nesnelerini bırakır; bağlantı açık kalır
    ag.birakiyor = true;
    if (ag.isci) { ag.isci.terminate(); ag.isci = null; }
    ag.ilerlet = null;
    if (ag.c) { try { ag.c.kapat(); } catch (e) { /* zaten kapalı */ } ag.c = null; }
    if (ag.oda) { try { ag.oda.kapat(); } catch (e) { /* zaten kapalı */ } ag.oda = null; }
    if (ag.uc) { ag.uc.kapat(); ag.uc = null; }
    ag.birakiyor = false;
  }
  // Bağlantı bitti. kendiliginden: koptu (kullanıcı ayrılmadı). gec: karşıya son iletinin gitmesi için bağlantı birazdan kapatılır.
  function agKapat(neden, kendiliginden, gec) {
    const bag = ag.bag; ag.bag = null;
    // Maç yarıdayken koptuysa ev sahibi skoru saklar: aynı oda yeniden bağlanınca maç kaldığı yerden sürdürülebilir.
    // Yetkili maça bakılır: sekme gizliyken biten maçın bitiş olayı henüz işlenmemiş olabilir; bitmiş maç "yarıda" diye saklanmaz.
    const y = evMac();
    if (!kendiliginden || (y && macKarar(y))) kalanYaz(null);
    else if (mod === 'cevrim' && y && ag.sonAyar && y.skor[0] + y.skor[1] > 0) kalanYaz(kalanSimdi());
    agMacBitir();
    if (bag) { const kapa = () => { try { bag.kapat(); } catch (e) { /* zaten kapalı */ } }; if (gec) setTimeout(kapa, 250); else kapa(); }
    ag.durum = 'yok'; ag.rol = ''; ag.kod = ''; ag.karsi = null; ag.bekleyen = null; ag.uyumsuz = false; ag.neden = neden || ''; ag.nedenGecici = false; ag.rtt = 0; ag.acildi = false; ag.karsiAyrildi = false;
    if (!kendiliginden) {   // kullanıcı kendisi ayrıldı: oda kodu, yeniden açma ve adresteki kod bırakılır (sayfa yenilenince odaya geri çekilmesin)
      ag.deneme = 0; ag.tut = ''; clearTimeout(ag.tutZaman);
      if (!TEST) try { sessionStorage.removeItem(ODA_SAKLA); if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* saklama ya da adres değiştirme kapalı */ }
    }
    if (mod === 'cevrim') { const r = macSonuc; if (document.pointerLockElement) document.exitPointerLock(); poligonaGec(); macSonuc = r; }
    menuGuncelle();
  }
  function odadanAyril() {   // kullanıcı odadan kendisi ayrılır: karşıya haber verilir ki yeniden bağlanmayı denemesin
    const bag = ag.bag, acik = !!bag && ag.durum === 'acik';
    if (acik) try { bag.kontrol.gonder({ t: 'ayril' }); } catch (e) { /* kanal kapanmış */ }
    agKapat('', false, acik);
  }
  const kalanUygun = () => { const k = ag.kalan, d = tercih.duello, gecen = k ? Date.now() - k.an : 0; return !!k && gecen < 20 * 60000 && gecen > -60000 && k.arena === d.arena && k.duzen === d.duzen && k.zipla === d.zipla && k.bomba === (d.bomba && d.oda !== 4) && (k.kisi || 2) === d.oda && k.hedef === d.hedef && Math.max(k.skor[0], k.skor[1]) < k.hedef; };   // hedefe ulaşmış skor "yarıda" değildir
  function kontrolAl(n) {   // güvenilir kanaldan gelen ileti (karşı taraf yazdı: alanlar tek tek denetlenir)
    if (!n || typeof n !== 'object') return;
    if (n.t === 'ayril') { ag.karsiAyrildi = true; return; }
    if (n.t === 'bitir' && ag.rol === 'konuk') {   // ev sahibi maçı bıraktı
      ag.bekleyen = null;
      if (mod === 'cevrim') { if (document.pointerLockElement) document.exitPointerLock(); agMacBitir(); poligonaGec(); }
      menuGuncelle(); return;
    }
    if (n.t === 'selam') { ag.karsi = { surum: String(n.surum || '').slice(0, 16), secim: secimDuzelt(n.secim) }; ag.uyumsuz = ag.karsi.surum !== SURUM; }
    else if (n.t === 'secim' && ag.karsi) ag.karsi.secim = secimDuzelt(n.secim);
    else if (n.t === 'basla' && ag.rol === 'konuk') {
      const a = ayarDuzelt(n.ayar);
      if (!a) return;
      if (mod === 'cevrim') { const r = macSonuc; if (document.pointerLockElement) document.exitPointerLock(); agMacBitir(); poligonaGec(); macSonuc = r; }
      ag.bekleyen = a; SES.say();
      if (perde.hidden) duyur('Ev sahibi maçı başlattı', 'Esc ile menüye dön ve maça gir.', 8);
    }
    menuGuncelle();
  }
  function agBasla() {   // ev sahibi: yeni maç
    const d = tercih.duello;
    ag.macNo = (ag.macNo + 1) & 255;
    const k = kalanUygun() ? ag.kalan : null;   // yarıda kalan maç varsa (ve seçimler aynıysa) o skordan sürer
    if (!k) kalanYaz(null);   // saklı skor, maç bitene ya da bırakılana kadar silinmez: konuk girmeden bağlantı yine koparsa kaybolmasın
    const a = ayarDuzelt({ arena: d.arena, duzen: d.duzen, hedef: d.hedef, tohum: TEST ? 77 : ((Math.random() * 0x7fffffff) | 0) + 1, no: ag.macNo, zipla: d.zipla, bomba: d.bomba && d.oda !== 4, kisi: d.oda, seviye: d.seviye === 'guc' ? BOT.DUZEY[Math.round(gucSinir(kariyer.guc))] : d.seviye, ayar: tercih.ayar, secim: [secimim(), ag.karsi ? ag.karsi.secim : null], skor: k ? k.skor : undefined, tur: k ? k.tur : undefined });
    agMacBitir();
    ag.bag.kontrol.gonder({ t: 'basla', ayar: a });
    agMacKur(a);
  }
  function agMacKur(a) {
    // 2v2'de koltuklar: 0 ev sahibi, 2 arkadaşı (aynı takım), 1 ve 3 botlar; botları ev sahibinin odası yürütür
    const dort = a.kisi === 4, konukNo = dort ? 2 : 1, botKoltuk = no => { const b = BOT.yeni(a.seviye, ((a.tohum ^ 0x5bd1e995) + no * 7919) >>> 0); return (y, i, E) => BOT.adim(b, y, i, TIK, E); };
    const h = ARENA[a.arena], sec = { hedef: a.hedef, duzen: a.duzen, tohum: a.tohum, bomba: a.bomba && !dort, oyuncu: a.kisi, secim: dort ? [a.secim[0], 'rastgele', a.secim[1], 'rastgele'] : a.secim, skor: a.skor, tur: a.tur }, saat = () => performance.now();
    agMacBitir(); ag.sonAyar = a;
    mod = 'cevrim'; macSonuc = null; macZipla = a.zipla; SIM.ayarKur(A, a.zipla, a.ayar); dunyaSec(h);
    ag.uc = kanal(ag.bag.oyun, a.no);
    if (ag.rol === 'ev') {
      ben = 0;
      if (dort) BOT.agKur(h);
      ag.oda = ODA.yeni({ harita: h, A, secenek: sec, saat, bot: dort ? { 1: botKoltuk(1), 3: botKoltuk(3) } : null });
      ag.oda.bagla(konukNo, ag.uc);
      ag.c = ISTEMCI.yeni({ harita: h, A, ben: 0, tasima: ag.oda.yerelBagla(0, 'oto'), secenek: sec, saat });   // 'oto': ev sahibinin gecikmesi konuğunkine eşitlenir
      ag.odaSon = performance.now();
      ag.kalanSon = performance.now();
      ag.ilerlet = () => { if (!ag.oda) return; const t = performance.now(); ag.oda.ilerlet((t - ag.odaSon) / 1000); ag.odaSon = t; if (t - ag.kalanSon > 2000) { ag.kalanSon = t; kalanGuncelle(); } };
      // Odanın saati ayrı bir işçiden gelir: sekme arka plana düşse de oda yürür (tarayıcı arka plandaki sayfanın kare döngüsünü durdurur).
      try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 4);'], { type: 'text/javascript' }))); w.onmessage = () => { if (ag.ilerlet) ag.ilerlet(); }; w.onerror = () => { if (ag.isci === w) ag.isci = null; };   // işçi engellendiyse (içerik güvenlik kuralı) oda kare döngüsünden yürür
        ag.isci = w; } catch (e) { ag.isci = null; }
    } else { ben = konukNo; ag.c = ISTEMCI.yeni({ harita: h, A, ben, tasima: ag.uc, secenek: sec, saat }); }
    m = ag.c.mac; m.sek = sekSesi; o = ag.c.ben; bot = null; talimKapat(); S = { atis: 0, isabet: 0, kafa: 0, oldurme: 0 };
    ag.bakis[0] = o.yaw; ag.bakis[1] = o.pitch; ag.sonGorT = 0; ag.atesGorT = null;
    turBasiGorunum(); kipGoster(); menuGuncelle();
    duyur('Arkadaşın bekleniyor', (dort ? '2v2: ikiniz iki bota karşı. ' : '') + 'İkiniz de maça girince ilk tur başlar. Zıplama kuralı: ' + ZIPLA_YAZI[macZipla] + '.', 3600);
  }
  $('cv-kur').addEventListener('click', () => odaAc('ev'));
  $('cv-katil').addEventListener('click', () => odaAc('konuk', $('cv-kod').value));
  $('cv-kod').addEventListener('keydown', e => { if (e.code === 'Enter') { e.preventDefault(); odaAc('konuk', $('cv-kod').value); } });
  $('cv-ayril').addEventListener('click', odadanAyril);
  $('cv-kopya').addEventListener('click', () => {
    const el = $('cv-link'); el.select();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(el.value).then(() => { $('cv-kopya').textContent = 'Kopyalandı'; setTimeout(() => { $('cv-kopya').textContent = 'Bağlantıyı kopyala'; }, 1600); }, () => {});
  });

  // ---------- olaylar ----------
  const ATIS_SARS = [1.65, 2.65, 4.29, 1.05, 1.27, 1.27, 0], ILK_SARS = [0.75, 0.81, 0.88, 0.94];   // atış başına görüntü sarsıntısı (derece); otomatiklerde ilk dört mermi daha hafif
  const izVar = (silah, n) => (silah === 1 ? true : silah === 2 || silah === 5 ? false : n % 3 === 0);   // otomatiklerde üç mermide bir, Tokmak'ta her mermi; Kartal ve İğne iz bırakmaz
  const atisSay = [0, 0];
  const kulak = () => SIM.goz(o, A, false);
  const engelli = p => !BOT.gorunur(harita.kutular, kulak(), p[0], p[1], p[2]);
  function rakipNamlu(q, no) {   // rakibin namlu ucunun dünyadaki yeri: mankenin elindeki silahtan, yoksa yaklaşık
    const n = CIZIM.rakipNamlu(no);
    if (n) return n;
    const g = SIM.goz(q, A, false), cy = Math.cos(q.yaw * DER), sy = Math.sin(q.yaw * DER), cp = Math.cos(q.pitch * DER), sp = Math.sin(q.pitch * DER);
    return [g[0] + cp * cy * 30 + sy * 7, g[1] + cp * sy * 30 - cy * 7, g[2] - 12 + sp * 30];
  }
  // Öldürme akışı (sağ üstte): kim kimi hangi silahla indirdi. Satırlar birkaç saniye sonra silinir.
  const akis = [];
  function akisEkle(benim, e, kendi) {   // kendi: kendi bombasıyla öldü
    const el = document.createElement('div'), ad = rakipAd();
    el.className = (takimli() ? ((e.kim ^ ben) & 1) === 0 : benim && !kendi) ? 'benim' : '';   // 2v2'de takım arkadaşının vuruşu da bizim renkte
    el.textContent = (dortlu() || serbest() ? kisiAd(e.kim) + '  ▸  ' + kisiAd(e.hedef) : (benim ? 'Sen' : ad) + '  ▸  ' + (kendi ? (benim ? 'kendi bomban' : 'kendi bombası') : benim ? ad : 'Sen')) + '  ·  ' + SIM.SILAHLAR[e.silah].ad + (e.bolge === 'kafa' ? '  ·  kafadan' : e.arka ? '  ·  arkadan' : '') + (e.del > 0 ? '  ·  siperden' : '');
    $('akis').appendChild(el); akis.push({ el, bit: zaman + 6 });
    while (akis.length > 5) akis.shift().el.remove();
  }
  function akisTemizle() { while (akis.length) akis.shift().el.remove(); }
  // ---- er meydanının dili: madalya, söz, ölüm yazısı, oyuncu gücü ----
  function rakipSozu(i, tur) { const r = oyun.kisi[i]; if (!r || zaman - oyun.sozT < (serbest() ? 9 : 3)) return ''; oyun.sozT = zaman; return r[tur][oyun.sozNo++ % r[tur].length]; }
  function indirdim(j, e, kafa) {   // ben indirdim; e: atış ya da patlama olayı
    const q = m.o[j], s = SIM.SILAHLAR[e.silah], c = o.cephane[e.silah], M = oyun.iz.indir_({ silah: e.silah, kafa: !!kafa, seri: serbest() ? m.seri[ben] : 1, siper: e.del > 0, uzak: Math.hypot(q.p[0] - o.p[0], q.p[1] - o.p[1]), havada: !o.yerde, arka: !!e.arka, can: o.can, korken: q.kor > 0.2, sonMermi: !s.yakin && !s.atma && !!c && c.sarjor === 0, durbunsuz: !!s.durbun && !(o.durbun > 0) }, zaman);
    EKRAN.madalya(M); if (M.length) SES.madalya(M[0].buyuk); if (serbest()) { SES.indirdim(m.seri[ben]); KARIYER.gucGuncelle(kariyer, oyun.guc[j], true, 0.4); }
    const y = rakipSozu(j, 'vuruldu'); if (y) EKRAN.soz(kisiAd(j), y);
  }
  function indirildim(i, silah) {   // beni indiren (kendi bombam değilse): bakış ona döner
    if (i === ben) return; oyun.katil = i; EKRAN.madalya(null); const y = rakipSozu(i, 'vurdu');
    if (serbest()) { KARIYER.gucGuncelle(kariyer, oyun.guc[i], false, 0.4); EKRAN.olum({ ad: kisiAd(i), silah: SIM.SILAHLAR[silah].ad, soz: y }); } else if (y) EKRAN.soz(kisiAd(i), y);
  }
  function kipOlay(e) {   // yeniden doğulan kipler: doğuş, basamak
    if (e.t === 'diril') {
      const q = m.o[e.kim]; for (let j = 0; j < 3; j++) onceK[e.kim][j] = q.p[j];
      if (e.kim === ben) { gorunumSifirla(); oyun.katil = -1; EKRAN.olum(null); olumT = -9; kizar = 0; hasarYer = null; korSon = 0; oncekiSilah = o.elde.length > 1 ? o.elde[1] : o.silah; }
      else if (m.kip === 'pes') { const L = KARIYER.LISTE.filter(r => RAKIPLER.HUY[r.kod] && !oyun.kisi.includes(r)), r = L[(m.skor[ben] * 5 + e.kim) % L.length], g = Math.max(-2, Math.min(3, oyun.taban + PES_ART * m.skor[ben])); oyun.kisi[e.kim] = r; oyun.guc[e.kim] = g; botlar[e.kim] = BOT.yeni(BOT.guc(g, RAKIPLER.HUY[r.kod]), (m.tik * 7919 + e.kim) >>> 0); }   // her gelen başka biri, biraz daha güçlü
    } else if (e.t === 'basamak' && e.kim === ben) { if (e.dustu) duyur('Bıçaklandın', 'Bir basamak düştün: ' + SIM.SILAHLAR[e.silah].ad, 1.8); else { duyur(SIM.SILAHLAR[e.silah].ad, e.no === MAC.BASAMAK.length - 1 ? 'Son basamak: bir bıçak vuruşu' : 'Basamak ' + (e.no + 1) + ' / ' + MAC.BASAMAK.length, 1.5); SES.yildiz(Math.min(2, e.no >> 1)); } }
    else if (e.t === 'basamak' && !e.dustu && e.no === MAC.BASAMAK.length - 1) duyur(kisiAd(e.kim) + ' son basamakta', 'Bıçakla bitirmeye geliyor!', 1.8);
  }
  function yedim(e, q) {   // rakibin mermisi ya da bıçağı bana değdi
    if (mod === 'duello') oyun.iz.yedim(e.hasar);
    SES.aci(e.hasar); kizar = Math.min(1, kizar + 0.3 + e.hasar / 110); hasarYer = [q.p[0], q.p[1]]; hasarT = zaman; sv.dus = Math.min(1, sv.dus + 0.5);
    if (e.oldu) { olumT = zaman; SES.cinDur(); akisEkle(false, e); if (mod === 'duello') indirildim(e.kim, e.silah); }
  }
  function vurdum(e, kafa) {   // benim mermim ya da bıçağım hedefe değdi
    SES.vurus(kafa);
    if (mod === 'poligon') {
      const q = D.hedefler[e.hedef]; q.vurus = zaman; CIZIM.kisiOlay(KUKLA_ID + e.hedef, 'vurul', { bolge: e.bolge });
      if (e.oldu) { S.oldurme++; q.olum = zaman; SES.olum(); CIZIM.kisiOlay(KUKLA_ID + e.hedef, 'ol'); }
    } else {
      CIZIM.kisiOlay(kisiNo(e.hedef), 'vurul', { bolge: e.bolge });
      if (e.oldu) { SES.olum(); CIZIM.kisiOlay(kisiNo(e.hedef), 'ol'); akisEkle(true, e); if (mod === 'duello') indirdim(dortlu() || serbest() ? e.hedef : ben ^ 1, e, kafa); }
    }
  }
  function atisGorsel(e) {   // kendi atışım: ses, eldeki silah, kamera sarsıntısı, iz
    const s = SIM.SILAHLAR[e.silah], sira = Math.max(0, Math.round(o.sekme) - 1);   // serideki kaçıncı mermi (sekme sayacı kesirli söner)
    SES.ates(e.silah); CIZIM.el.ates(e.silah); incele.sure = 0;
    sv.sars = Math.min(6, sv.sars + (ATIS_SARS[e.silah] || 0) * (s.oto && sira < 4 ? ILK_SARS[sira] : 1) * tercih.sars);
    if (e.silah === 2) sv.nisHiz += 58.5 * tercih.sars;
    const nm = CIZIM.namluYeri();
    if (nm) { CIZIM.alev(nm, true); if (izVar(e.silah, atisSay[0]++)) CIZIM.iz(nm, e.bit, 1); }
  }
  function duvarVurus(e) { if (e.n && (e.n[0] || e.n[1] || e.n[2])) { CIZIM.vurus(e.bit, e.n, 'duvar'); SES.yerde('duvar', e.bit); } }
  // Sandık, saman ya da fıçıdan geçen mermi: girdiği ve çıktığı yüzde birer delik (olay yalnız kaç kutudan geçtiğini taşır; yerleri burada hesaplanır).
  const gecisL = [], gecisYon = [0, 0, 0];
  function siperDelik(e) {
    if (!(e.del > 0) || !e.bas) return;
    const x = e.bit[0] - e.bas[0], y = e.bit[1] - e.bas[1], z = e.bit[2] - e.bas[2], u = Math.hypot(x, y, z); if (!(u > 0)) return;
    gecisYon[0] = x / u; gecisYon[1] = y / u; gecisYon[2] = z / u;
    SIM.gecis(harita.kutular, e.bas, gecisYon, SIM.SILAHLAR[e.silah].delme, gecisL);
    for (let i = 0; i < e.del && i < gecisL.length; i++) {
      const g = gecisL[i], yer = t => [e.bas[0] + gecisYon[0] * t, e.bas[1] + gecisYon[1] * t, e.bas[2] + gecisYon[2] * t];
      CIZIM.vurus(yer(g.gir), g.n, 'tahta'); CIZIM.vurus(yer(g.cik), g.m, 'tahta'); if (!i) SES.yerde('duvar', yer(g.gir), { yuzey: 'ahsap' });
    }
  }

  // ---------- bombalar ----------
  function sekSesi(c, hiz) { SES.yerde('sek', c.p, { hiz, engelli: engelli(c.p) }); }
  function patlama(e) {   // 'patla' olayı: kim attıysa atsın, görüntü ve ses herkese aynıdır; hasar ve körlük sıraya göre okunur
    const tur = atmaTuru(e.silah), sira = mod === 'poligon' ? 0 : ben, u = Math.hypot(e.p[0] - o.p[0], e.p[1] - o.p[1], e.p[2] - o.p[2] - 40), h = e.hasar[sira];
    CIZIM.patla(e.p, tur);
    SES.yerde('patla', e.p, { tur, engelli: u > 90 && engelli(e.p) });
    if (e.kor[sira] > 0) { SES.cinla(e.kor[sira]); korSon = Math.max(korSon, performance.now() + e.kor[sira] * 1000); } else if (tur === 'parca' && u < 260 && o.canli !== false) SES.cinla(1.2 * (1 - u / 300));
    if (tur === 'parca' && u < 900) { const k = 1 - u / 900; sv.sars = Math.min(6, sv.sars + 3.2 * k * k * tercih.sars); sv.dus = Math.min(1, sv.dus + k * k); }
    if (mod === 'poligon') {
      let vurulan = 0, inen = 0, en = 0;
      for (let i = 0; i < kuklalar.length; i++) {
        const x = e.hasar[i + 1], q = kuklalar[i]; if (!(x > 0)) continue;
        vurulan++; en = Math.max(en, x); q.vurus = zaman; CIZIM.kisiOlay(KUKLA_ID + i, 'vurul', { bolge: 'govde' });
        if (e.olu[i + 1]) { inen++; S.oldurme++; q.olum = zaman; CIZIM.kisiOlay(KUKLA_ID + i, 'ol'); }
      }
      if (vurulan) { SES.vurus(false); if (inen) SES.olum(); }
      if (h > 0) { kizar = Math.min(1, kizar + 0.2 + h / 110); hasarYer = [e.p[0], e.p[1]]; hasarT = zaman; }
      if (vurulan || h > 0) duyur(SIM.SILAHLAR[e.silah].ad + ': ' + (vurulan ? vurulan + ' kukla, en çok ' + Math.round(en) + ' hasar' + (inen ? ', ' + inen + ' indi' : '') : 'kukla vurulmadı'), h > 0 ? 'Düelloda sana da ' + Math.round(h) + ' hasar verirdi.' : '', 2.4);
      return;
    }
    if (h > 0) {
      SES.aci(h); kizar = Math.min(1, kizar + 0.3 + h / 110); hasarYer = [e.p[0], e.p[1]]; hasarT = zaman;
      if (mod === 'duello') oyun.iz.yedim(h); if (e.olu[sira]) { olumT = zaman; SES.cinDur(); akisEkle(e.kim === ben, e, e.kim === ben); if (mod === 'duello') indirildim(e.kim, e.silah); }
    }
    if (e.hasar[ben ^ 1] > 0) {
      CIZIM.kisiOlay(RAKIP_ID, 'vurul', { bolge: 'govde' }); if (e.kim === ben) SES.vurus(false);
      if (e.olu[ben ^ 1]) { SES.olum(); CIZIM.kisiOlay(RAKIP_ID, 'ol'); akisEkle(e.kim === ben, e, e.kim !== ben); if (mod === 'duello' && e.kim === ben) indirdim(ben ^ 1, e, false); }
    }
  }
  function bombaIpucu(no) {   // ilk bombaya kadar: nasıl atıldığı yazılır
    if (tercih.bombaBildi || !SIM.SILAHLAR[no].atma || (m && m.evre === 'don' && mod !== 'poligon')) return;
    duyur(SIM.SILAHLAR[no].ad + ' · ' + SIM.SILAHLAR[no].tur, 'Sol tık: basılı tut, bırakınca uzağa gider. Sağ tık: yakına. İkisi birden: ortaya.', 4);
  }
  const hedefSonuc = { n: [0, 0, 0] }, hedefYon = [0, 0, 0];
  // Çevrim içi tahmin: mermim, rakibin şu an ekranda göründüğü yerdeki vuruş kutularına değiyor mu? (Hasara sunucu karar verir; bu yalnız anında görüntü içindir.)
  function tahminiIsabet(e) {
    const r = ag.c && ag.c.rakip(ben ^ 1);
    if (!r || !r.canli || !e.bas) return null;
    const dx = e.bit[0] - e.bas[0], dy = e.bit[1] - e.bas[1], dz = e.bit[2] - e.bas[2], u = Math.hypot(dx, dy, dz);
    if (!(u > 0)) return null;
    hedefYon[0] = dx / u; hedefYon[1] = dy / u; hedefYon[2] = dz / u;
    const K = SIM.vurusKutulari(r); SIM.isin(K, e.bas, hedefYon, hedefSonuc);
    if (!(hedefSonuc.t < u)) return null;
    return { p: [e.bas[0] + hedefYon[0] * hedefSonuc.t, e.bas[1] + hedefYon[1] * hedefSonuc.t, e.bas[2] + hedefYon[2] * hedefSonuc.t], kafa: K[hedefSonuc.i].ad === 'kafa' };
  }
  function benimOlay(e) {
    const tahmin = e.tahmin === true, yinele = e.onceden === true;   // yinele: bu olay daha önce tahmin olarak işlendi; ses ve görüntü ikinci kez çalınmaz
    if (e.t === 'ates') {
      if (mod === 'poligon') S.atis++;   // düelloda sayım maç mantığında tutulur (m.ist)
      if (!yinele) { atisGorsel(e); siperDelik(e); }
      if (e.hedef >= 0) {
        const kafa = e.bolge === 'kafa';
        if (mod === 'poligon') { S.isabet++; if (kafa) S.kafa++; }
        if (!yinele) CIZIM.vurus(e.bit, null, kafa ? 'kafa' : 'beden');
        vurdum(e, kafa);
      } else if (!yinele) {
        const t = tahmin ? tahminiIsabet(e) : null;
        if (t) CIZIM.vurus(t.p, null, t.kafa ? 'kafa' : 'beden'); else duvarVurus(e);
      }
    } else if (e.t === 'bicak') {
      if (!yinele) { incele.sure = 0; CIZIM.el.bicakVur(e.sapla); SES.bicak(e.hedef >= 0 ? 1 : e.duvar ? 2 : 0); if (e.hedef < 0 && e.duvar && e.bit) CIZIM.vurus(e.bit, null, 'bicak'); }
      if (e.hedef >= 0) { if (e.bit && !yinele) CIZIM.vurus(e.bit, null, 'beden'); vurdum(e, false); }
    } else if (yinele) return;
    else if (e.t === 'adim') SES.adim();
    else if (e.t === 'zipla') { SES.zipla(); zincirOlay(true); }
    else if (e.t === 'inis') { const sekis = A.otoZipla > 0 && tus.has('Space') ? 0.3 : 1; SES.inis(e.hiz * (0.4 + 0.6 * sekis)); sv.dus = Math.min(1, e.hiz / 320) * sekis; zincirOlay(false); }   // sekerken bakış her inişte sarsılmaz
    else if (e.t === 'bos') { SES.bos(); CIZIM.el.bos(); }
    else if (e.t === 'doldur') SES.doldur();
    else if (e.t === 'doldu') { SES.doldu(); if (mod === 'poligon') o.cephane[o.silah].yedek = SIM.SILAHLAR[o.silah].yedek; }   // antrenman alanında yedek mermi bitmez
    else if (e.t === 'silah') { SES.silah(); bombaIpucu(e.silah); }
    else if (e.t === 'durbun') SES.durbun();
    else if (e.t === 'pim') { incele.sure = 0; SES.pim(); CIZIM.el.pim(); }
    else if (e.t === 'firlat') { SES.firlat(); CIZIM.el.firlat(); if (!tercih.bombaBildi) { tercih.bombaBildi = true; sakla(); } }
  }
  // Art arda zıplama (bunnyhop): kaçıncı sekiş, zincirdeki en yüksek hız. Hız göstergesinde yazar.
  const zincir = { n: 0, tepe: 0, inisT: -9, son: -9 };
  function zincirOlay(zipladi) {
    if (!zipladi) { zincir.inisT = zaman; return; }
    if (zaman - zincir.inisT < 0.12) zincir.n++; else { zincir.n = 1; zincir.tepe = 0; }
    zincir.son = zaman;
  }
  function hizYaz() {
    const hiz = Math.round(Math.hypot(o.v[0], o.v[1])), suruyor = zincir.n > 1 && zaman - zincir.son < 1.1 && zaman - zincir.inisT < 1.1 && (!o.yerde || zaman - zincir.inisT < 0.12);
    if (suruyor && hiz > zincir.tepe) zincir.tepe = hiz;
    return '<b>' + hiz + '</b> birim/sn' + (suruyor ? ' · ' + zincir.n + '. sekiş' : zincir.n > 1 && zaman - zincir.son < 4 ? ' · en hızlı ' + zincir.tepe : '');
  }
  function baskasi(e) {   // 2v2: benden başkası vuruldu
    const no = kisiNo(e.hedef); CIZIM.kisiOlay(no, 'vurul', { bolge: e.bolge }); if (e.bit) CIZIM.vurus(e.bit, null, 'beden');
    if (e.oldu) { CIZIM.kisiOlay(no, 'ol'); akisEkle(false, e); }
  }
  function rakipOlay(e) {
    const q = m.o[e.kim], no = kisiNo(e.kim), bana = !dortlu() || e.hedef === ben;   // 2v2'de takım arkadaşı da ateş eder, rakip onu da vurur
    if (e.t === 'ates') {
      const nm = rakipNamlu(q, no);
      SES.yerde('ates', nm, { silah: e.silah, engelli: engelli(nm) });
      CIZIM.alev(nm, false); CIZIM.kisiOlay(no, 'ates');
      if (izVar(e.silah, atisSay[1]++)) CIZIM.iz(nm, e.bit, 1);
      siperDelik(e);
      if (e.hedef >= 0) { if (bana) yedim(e, q); else baskasi(e); } else duvarVurus(e);
    } else if (e.t === 'bicak') {
      SES.yerde('bicak', q.p, { tur: e.hedef >= 0 ? 1 : e.duvar ? 2 : 0 }); CIZIM.kisiOlay(no, 'bicak');
      if (e.hedef >= 0) { if (bana) yedim(e, q); else baskasi(e); }
    } else if (e.t === 'adim') SES.yerde('adim', q.p, { engelli: engelli([q.p[0], q.p[1], q.p[2] + 40]) });
    else if (e.t === 'inis') { SES.yerde('inis', q.p, { hiz: e.hiz }); CIZIM.kisiOlay(no, 'inis'); }
    else if (e.t === 'zipla') { SES.yerde('zipla', q.p); CIZIM.kisiOlay(no, 'zipla'); }
    else if (e.t === 'doldur') SES.yerde('doldur', [q.p[0], q.p[1], q.p[2] + 50]);
    else if (e.t === 'doldu') SES.yerde('doldu', [q.p[0], q.p[1], q.p[2] + 50]);
    else if (e.t === 'silah') SES.yerde('silah', [q.p[0], q.p[1], q.p[2] + 50]);
    else if (e.t === 'pim') SES.yerde('pim', [q.p[0], q.p[1], q.p[2] + 50], { engelli: engelli([q.p[0], q.p[1], q.p[2] + 50]) });
    else if (e.t === 'firlat') { SES.yerde('firlat', [q.p[0], q.p[1], q.p[2] + 60]); CIZIM.kisiOlay(no, 'firlat'); }
  }
  const agirCekim = () => { if (mod === 'duello' && !TEST) yavasBit = performance.now() + 1250; };   // maçı bitiren vuruş
  function macOlay(e) {
    const er = mod === 'duello' && oyun.tur === 'er';
    if (e.t === 'tur') { turBasiGorunum(); duyur('Tur ' + e.n, MAC.DUZEN[e.duzen].ad + ' · ' + m.skor[ben] + ' : ' + m.skor[ben ^ 1], m.sc.donSure); }
    else if (e.t === 'basla') { SES.basla(); EKRAN.tanitim(null); if (oyun) oyun.turBas = zaman; duyur('Başla', '', 0.7); }
    else if (e.t === 'turBitti') {
      const dort = takimli(), biz = ben & 1, kazandim = e.kazanan === biz, son = Math.max(e.skor[0], e.skor[1]) >= m.sc.hedef && m.sc.hedef > 0; araBas = zaman; if (!son) SES.tur(kazandim);
      const baslik = kazandim ? (dort ? 'Tur sizin' : 'Tur senin') : e.kazanan === 1 - biz ? (dort ? 'Turu rakip takım aldı' : mod === 'cevrim' ? 'Turu arkadaşın aldı' : 'Turu ' + rakipAd() + ' aldı') : 'Berabere';
      duyur(baslik + ' · ' + e.skor[ben] + ' : ' + e.skor[ben ^ 1], (e.neden === 'sure' ? 'Süre doldu, canı çok olan aldı. ' : e.neden === 'berabere' ? 'Kimse puan almadı. ' : '')
        + 'Verdiğin hasar ' + Math.round(e.verilen[ben]) + ' (' + e.isabet[ben] + ' isabet)' + (dort || dortlu() ? '' : ' · aldığın ' + Math.round(e.verilen[ben ^ 1]) + ' (' + e.isabet[ben ^ 1] + ' isabet)'), m.sc.araSure);
      if (mod === 'duello') {
        const M = oyun.iz.turBitti(kazandim, zaman - oyun.turBas, o.can, [e.skor[ben], e.skor[ben ^ 1]], m.sc.hedef); if (M.length) setTimeout(() => EKRAN.madalya(M), 650);
        if (e.kazanan >= 0 && !takimli()) KARIYER.gucGuncelle(kariyer, oyun.guc[1], kazandim); if (son) agirCekim();
      }
    } else if (e.t === 'sonVurus') { araBas = zaman; agirCekim(); EKRAN.olum(null); duyur(e.kazanan === ben || m.kip === 'pes' ? (m.kip === 'pes' ? e.skor[0] + ' kişi indirdin' : 'Meydan senin!') : kisiAd(e.kazanan) + ' kazandı', KIP_AD[m.kip] + ' bitti', m.sc.araSure); }
    else if (e.t === 'macBitti') {
      if (mod === 'cevrim' && ag.rol === 'ev') kalanYaz(null);
      if (mod === 'duello') macBitir(e); else {
        macSonuc = { kazanan: e.kazanan, skor: e.skor.slice(), ist: takimIst(), takim: dortlu(), ben: ben & 1, cevrim: true, rakipAd: rakipAd() }; SES.bitti();
      }
      menuGuncelle();
      if (document.pointerLockElement) document.exitPointerLock();   // menü sonuçla açılır
    }
  }
  const takimIst = () => (dortlu() ? [Object.assign({}, m.ist[ben]), Object.keys(m.ist[1]).reduce((a, k) => { a[k] = m.ist[1][k] + m.ist[3][k]; return a; }, {})] : [Object.assign({}, m.ist[0]), Object.assign({}, m.ist[1])]);
  function macBitir(e) {   // bota karşı maç bitti: yıldızlar, rekorlar, kaplamalar
    const iz = oyun.iz, ek = kariyerEk(), ist = Object.assign({}, m.ist[ben]), kazandi = e.kazanan === ben; let yeni = [];
    if (oyun.tur === 'er') { const son = KARIYER.macSonu(kariyer, oyun.r.kod, kazandi, [e.skor[0], e.skor[1]], iz, ek); erSonuc = { r: oyun.r, kazandi, skor: [e.skor[0], e.skor[1]], son, ist }; yeni = son.kaplama; }
    else {
      const sure = m.kip === 'tur' ? 0 : m.sc.turSure - (oyun.kalan || 0), r = KARIYER.kipSonu(kariyer, m.kip, kazandi, { skor: e.skor[0], sure }, iz, ek); yeni = r.kaplama;
      macSonuc = { kazanan: e.kazanan, skor: e.skor.slice(0, 2), ist: takimIst(), takim: takimli(), ben: 0, cevrim: false, rakipAd: rakipAd(), kaplama: yeni };
      if (m.kip !== 'tur') {
        const L = m.o.map((q, i) => [kisiAd(i), m.skor[i], i === ben]).sort((x, y) => y[1] - x[1]), yer = L.findIndex(x => x[2]) + 1, sn = Math.floor(sure / 60) + ':' + String(Math.floor(sure % 60)).padStart(2, '0');
        macSonuc.serbest = m.kip === 'pes' ? { iyi: r.rekor, baslik: e.skor[0] + ' kişi indirdin' + (r.rekor ? ' · yeni rekor!' : ''), alt: r.rekor ? (r.onceki ? 'Eski rekorun ' + r.onceki + ' idi.' : 'İlk rekorun. Üstüne koy.') : 'Rekorun ' + kariyer.pes.en + (kariyer.pes.en - e.skor[0] <= 3 ? '. Çok yaklaştın!' : '.'), ist, kaplama: yeni }
          : { iyi: kazandi, baslik: kazandi ? KIP_AD[m.kip] + ' senin!' : kisiAd(e.kazanan) + ' kazandı, sen ' + yer + '. oldun', alt: m.kip === 'yaris' ? (r.rekor ? 'En hızlı yarışın: ' + sn : sn + ' sürdü' + (kariyer.yarisSure ? ' · en hızlın ' + Math.floor(kariyer.yarisSure / 60) + ':' + String(Math.floor(kariyer.yarisSure % 60)).padStart(2, '0') : '')) : 'Ölmeden en çok ' + iz.enSeri + ' kişi indirdin.', satir: L, ist, kaplama: yeni };
      }
    }
    kariyerSakla(); SES.mac(kazandi || (m.kip === 'pes' && macSonuc.serbest.iyi)); if (yeni.length) setTimeout(() => SES.odul(), 1900);
  }
  function olaylar(L) {
    for (const e of L) {
      if (e.t === 'patla') { patlama(e); continue; }
      if (e.t === 'diril' || e.t === 'basamak') { kipOlay(e); continue; } if (e.t === 'indir') continue;   // yeniden doğulan kipler; indirme, atış olayında işlendi
      if (e.kim === -1) { if (e.tahmin !== true) macOlay(e); continue; }   // maç olayları çevrim içi kipte yalnız sunucudan gelince işlenir
      if (mod !== 'poligon' && e.kim !== ben) { if (e.tahmin !== true) rakipOlay(e); continue; }
      benimOlay(e);
    }
  }
  let duyuruBit = 0;
  function duyur(baslik, alt, sure) {
    const d = $('duyuru'); d.textContent = '';
    const b = document.createElement('b'); b.textContent = baslik; d.appendChild(b);
    if (alt) d.appendChild(document.createTextNode(alt));
    d.hidden = false; duyuruBit = zaman + (sure || 3);
  }

  // ---------- nişan talimi: dersler talim.js'te, ekranı talim_ekran.js'te; burada başlatılır, sürdürülür, kaydedilir ----------
  const SON_YAZ = 12;   // günlük talimde kart bu kadar saniye sonra kendiliğinden geçer
  function talimKapat() { talim = null; D.hedefler = kuklalar; $('talimKart').hidden = true; $('sure').hidden = true; ipucuYaz(); }   // bomba yazısını kipGoster geri getirir
  function talimBasla(kod, sira) {   // sira: günlük talimin durumu { L: ders kodları, i, r: sonuçlar, once: başlarken nişan puanı } ya da null
    if (mod !== 'poligon') poligonaGec();
    const d = tercih.duello, g = POLIGON.dogus;
    talim = TALIM.yeni(kod, talimKayit.sv[kod] || TALIM.ILK_SEVIYE, { tufek: d.tufek, tabanca: d.tabanca }, A, rnd); talim.sira = sira; talim.kart = null; talim.bekle = 0; sonDers = kod;
    const y = talim.yer, tohum = o ? o.tohum : 4242; o = SIM.oyuncu(y[0], y[1], g.p[2], y[2]); o.elde = [talim.silah]; o.silah = talim.silah; o.tohum = tohum;
    D.hedefler = talim.h; BOMBA.temizle(PW); yol = null; S = { atis: 0, isabet: 0, kafa: 0, oldurme: 0 }; gorunumSifirla(); onceGoz = SIM.goz(o, A, true); sonSay = 9;
    $('talimKart').hidden = true; $('sure').hidden = false; $('bombalar').hidden = true; ipucuYaz(); duyur((sira ? sira.i + 1 + ' / ' + sira.L.length + ' · ' : '') + TALIM.DERS[kod].ad + ' · seviye ' + String(talim.S).replace('.', ','), TALIM.DERS[kod].anlat, TALIM.SAY + 1.2);
  }
  function gunlukBasla() { const s = { L: [...TALIM.ANA, 'gecis', 'zayif'], i: 0, r: [], once: TALIM.nisanPuani(talimKayit) }; talimBasla(s.L[0], s); }
  function dersAc(kod) { if (kayip || !hazir || macSuruyor() || ag.durum === 'acik') return; if (kod === 'gunluk') gunlukBasla(); else talimBasla(kod, null); gir(); }   // menüden
  function talimIzle() {
    const t = talim;
    if (t.evre === 'say') { const n = Math.ceil(t.kalan); if (n !== sonSay && n > 0) { sonSay = n; SES.say(); } }
    else if (t.evre === 'bitti') { if (!t.kart) talimBitti(); else if (t.sira && !t.ozet && (t.bekle -= TIK) <= 0) talimIleri(); }
  }
  function talimBitti() {
    const t = talim, r = TALIM.sonuc(t), bos = t.atis === 0, enIyi = !bos && TALIM.kayitEkle(talimKayit, r, bugun()) && (talimKayit.kos[t.kod].length > 1);   // hiç ateş edilmeyen koşu sayılmaz
    if (!bos) { talimSakla(); sonSonuc = r; if (t.sira) t.sira.r.push(r); }
    t.kart = r; t.bekle = SON_YAZ; SES.bitti(); $('duyuru').hidden = true; $('sure').hidden = true;
    TALIM_EKRAN.kart($('talimKart'), r, { enIyi, L: talimKayit.kos[t.kod], sira: t.sira ? t.sira.i + 1 + ' / ' + t.sira.L.length : null, kayitsiz: bos }); $('talimKart').hidden = false; ipucuYaz();
  }
  function talimIleri() {   // sonuç kartında Enter ya da süre
    const t = talim, s = t.sira;
    if (t.ozet) { if (document.pointerLockElement) document.exitPointerLock(); return; }
    if (!s) { talimBasla(t.kod, null); return; }
    if (++s.i < s.L.length) { const k = s.L[s.i]; talimBasla(k === 'zayif' ? (s.r.length ? s.r.reduce((a, b) => (b.beceri < a.beceri ? b : a)).kod : TALIM.zayif(talimKayit)) : k, s); return; }
    t.ozet = true; TALIM_EKRAN.ozet($('talimKart'), { once: s.once, simdi: TALIM.nisanPuani(talimKayit), r: s.r, us: TALIM.ustUste(talimKayit, bugun()) });
  }
  function talimTus(kod) {   // derste T yeniden başlatır, B serbest alana çıkar; sonuç kartında Enter ilerler, 1-7 başka ders açar
    if (kod === 'KeyT') talimBasla(talim.kod, talim.ozet ? null : talim.sira);
    else if (kod === 'KeyB') { poligonaGec(); poligonGiris = true; }
    else if (kod === 'Enter') { if (talim.kart) talimIleri(); }
    else if (talim.kart && /^Digit[1-7]$/.test(kod)) talimBasla(TALIM.SIRA[+kod[5] - 1], null);
    else return /^Digit|^Key[QZXV]$|^Space$/.test(kod);   // derste silah değişmez, bomba ve zıplama yoktur
    return true;
  }
  function talimYaz() {   // süre ve puan; sonuç kartının alt satırı
    const t = talim, s = t.sira;
    if (!t.kart) { $('sure').textContent = t.evre === 'say' ? 'Hazırlan ' + Math.ceil(t.kalan) : Math.ceil(t.kalan) + ' sn · ' + TALIM.puan(t) + ' puan'; return; }
    const alt = $('talimKart').querySelector('.tk-alt'), yazi = t.ozet ? '<kbd>Enter</kbd> menü' : s ? '<kbd>Enter</kbd> ' + (s.i + 1 < s.L.length ? 'sıradaki ders' : 'özet') + ' · ' + Math.max(0, Math.ceil(t.bekle)) + ' sn&nbsp;&nbsp; <kbd>T</kbd> bir daha&nbsp;&nbsp; <kbd>Esc</kbd> menü' : '<kbd>Enter</kbd> bir daha&nbsp;&nbsp; <kbd>1</kbd>–<kbd>7</kbd> başka ders&nbsp;&nbsp; <kbd>B</kbd> serbest alan&nbsp;&nbsp; <kbd>Esc</kbd> menü';
    if (alt && t.altYazi !== yazi) { t.altYazi = yazi; alt.innerHTML = yazi; }
  }

  // ---------- döngü ----------
  let kayip = false, son = 0, birikim = 0, kare = 0, fps = 0, enYavas = 0, fpsSay = 0, fpsSure = 0, fpsEnYavas = 0;
  function sonSayim() {   // tur başı geri sayımı ve son on saniye uyarısı
    if (m.evre === 'don') { const n = Math.ceil(m.sure); if (n !== sonSay && n > 0) { sonSay = n; SES.say(); } }
    else if (m.evre === 'oyna' && !sonOn && m.sure <= 10 && m.sc.turSure > 20) { sonOn = true; SES.say(); duyur('Son 10 saniye', serbest() ? '' : 'Süre dolarsa canı çok olan turu alır.', 2.5); }
  }
  const bosKomut = SIM.komut();
  function tik() {   // yerel kipler: antrenman alanı ve bota karşı düello
    onceGoz = SIM.goz(o, A, true);
    const k = komutAl(), eskiSilah = o.silah;
    // Tıklandığı tikte atılabilen mermi, tıklamanın yapıldığı andaki bakışla atılır (tik en çok 8 ms sonra gelir; hızlı çevirmede fark eder).
    // Silah hazır olmadığı için bekletilen tıklamada mermi, atıldığı andaki bakışla gider.
    let geri = null;
    const aci = atesAci;
    if (k.atesBas && aci) { geri = [o.yaw, o.pitch]; o.yaw = aci[0]; o.pitch = aci[1]; }
    atesAci = null;
    if (mod === 'duello') {
      const kk = [k];
      for (let i = 1; i < m.o.length; i++) { const q = m.o[i]; for (let j = 0; j < 3; j++) onceK[i][j] = q.p[j]; kk[i] = botlar[i] ? BOT.adim(botlar[i], m, i, TIK, E) : bosKomut; }   // bot bir önceki tikin seslerini duyar
      E.length = 0;
      if (m.evre === 'oyna') oyun.kalan = m.sure;
      MAC.adim(m, kk, TIK, E);
      sonSayim();
    } else {
      E.length = 0;
      if (talim) { k.ileri = 0; if (!talim.yanSerbest || talim.evre !== 'kos') k.yan = 0; k.zipla = false; k.silah = -1; if (talim.kart) k.ates = k.atesBas = false; }   // derste yer sabittir; yalnız Dur-Vur'da yana koşulur
      SIM.adim(o, k, TIK, D, A, E);
      if (talim) { o.p[0] = talim.yer[0]; TALIM.adim(talim, o, k, TIK, E, POLIGON.kutular); } else { kuklaAdim(TIK); bombaPoligon(TIK); }
    }
    if (geri && o.yaw === aci[0] && o.pitch === aci[1]) { o.yaw = geri[0]; o.pitch = geri[1]; }   // bu tikte yeni tur başladıysa bakış doğuş yönüne dönmüştür; üstüne yazılmaz
    if (o.silah !== eskiSilah && SIM.silahVar(o, eskiSilah)) oncekiSilah = eskiSilah;   // atılan bombaya Q ile dönülmez
    zaman += TIK; olaylar(E);
    if (talim) talimIzle();
  }
  function tikAg() {   // çevrim içi kip: komut istemciye verilir; o tahmin eder ve odaya yollar
    const c = ag.c, k = kilitli || (TEST && test.kos) ? komutAl() : SIM.komut(), eskiSilah = o.silah, aci = k.atesBas ? atesAci : null;
    atesAci = null;
    c.komut(k, ag.bakis[0], ag.bakis[1], aci, ag.atesGorT !== null ? ag.atesGorT : ag.sonGorT);   // gorT: tıklarken ekranda görülen an (gecikme telafisi bunu kullanır)
    ag.atesGorT = null;
    const b = c.bakisAl();   // yeni tur: bakış doğuş yönüne döner
    if (b) { ag.bakis[0] = b[0]; ag.bakis[1] = b[1]; }
    o.yaw = ag.bakis[0]; o.pitch = ag.bakis[1];
    if (o.silah !== eskiSilah && SIM.silahVar(o, eskiSilah)) oncekiSilah = eskiSilah;
    zaman += TIK; sonSayim();
    olaylar(c.olaylar());
  }

  const cz = { goz: null, yaw: 0, pitch: 0, dikeyFov: 60, dt: 0, el: null, oyuncular: [], W: null, alfa: 1, yol: null }, elG = { no: 0, pim: 0, takim: 0, cek: 1, doldur: 0, hiz: 0, yerde: true, comel: 0, dusey: 0, durbun: 0, tepme: [0, 0], incele: 0 };
  const kisiHavuz = [];
  function kisiAl(L) { const i = L.length; if (!kisiHavuz[i]) kisiHavuz[i] = { id: 0, p: null, v: null, yaw: 0, pitch: 0, comel: 0, yerde: true, canli: true, silah: 0, doldur: 0, takim: 1, zirh: true, kask: true, pim: 0 }; L.push(kisiHavuz[i]); return kisiHavuz[i]; }
  const kisiP = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], dersP = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  // 2v2: takım arkadaşının başının üstünde, duvar arkasından da görünen küçük işaret
  function dostIsareti(goz) {
    const el = $('dost'), q = mod !== 'poligon' && takimli() && izlenen < 0 ? m.o[ben ^ 2] : null, r = q && mod === 'cevrim' ? ag.c && ag.c.rakip(ben ^ 2) : null, c = mod === 'cevrim' ? r && r.p : kisiP[ben ^ 2]; let gor = false;
    if (q && q.canli && c) {
      const a = cz.yaw * DER, b = cz.pitch * DER, dx = c[0] - goz[0], dy = c[1] - goz[1], dz = c[2] + 82 - q.comelT * 18 - goz[2];
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), ileri = (dx * ca + dy * sa) * cb + dz * sb, G = innerWidth, Y = innerHeight, k = Y / 2 / (ileri * Math.tan(cz.dikeyFov * DER / 2));
      const x = G / 2 + (dx * sa - dy * ca) * k, y = Y / 2 - (dz * cb - (dx * ca + dy * sa) * sb) * k;
      if (ileri > 8 && x > 0 && x < G && y > 0 && y < Y) { gor = true; el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-100%)'; }
    }
    if (el.hidden === gor) el.hidden = !gor;
  }
  // ---- vitrin: menü açıkken arkada duran canlı sahne. Er Meydanı'nda seçili rakip kendi arenasında durur; Dolap'ta seçilen kelebek elde çevrilir. ----
  let vitrinKaplama = null;
  const VITRIN_ID = 900, vitrinYerL = {}, VITRIN_SILAH = { cirak: 0, postaci: 1, bekci: 0, kasap: 6, kartalci: 2, sisci: 4, ikizler: 1, cambaz: 1, ayna: 0, pehlivan: 2 };
  function vitrinYer(h) {   // önü açık, arkası uzak bir köşe: her arena için bir kez aranır
    const ad = h.ad; if (vitrinYerL[ad]) return vitrinYerL[ad]; let en = -1, sec = null; const v = { t: 0, i: -1, n: [0, 0, 0] };
    for (const g of MAC.dogusNoktalari(h)) for (let a = 0; a < 16; a++) {
      const r = a * 22.5 * DER, f = [Math.cos(r), Math.sin(r), 0], yan = [f[1], -f[0], 0], uz = (z, y, dir) => { SIM.isin(h.kutular, [g.p[0] + yan[0] * y, g.p[1] + yan[1] * y, g.p[2] + z], dir, v); return v.t; };
      if (Math.min(uz(24, 0, f), uz(60, 34, f), uz(60, -34, f), uz(44, 0, yan), uz(44, 0, [-yan[0], -yan[1], 0]) + 60) < 190) continue;
      const arka = Math.min(700, uz(60, 0, [-f[0], -f[1], 0])), isik = f[0] * 0.5 + f[1] * -0.5, deger = Math.min(arka, 420) + 130 * isik + (g.p[2] > 20 ? 60 : 0); if (deger > en) { en = deger; sec = { p: g.p.slice(), yaw: a * 22.5 }; }
    }
    return (vitrinYerL[ad] = sec || { p: h.dogus[0].p.slice(), yaw: h.dogus[0].yaw });
  }
  function vitrinKapat(kur) {   // kur: oyuna dönülüyor, eldeki dünya geri kurulsun
    if (!vitrin) return; vitrin = null; incele.sure = 0; CIZIM.temizle(true); if (kur && dunyaKurulu !== harita) { CIZIM.dunyaKur(harita); dunyaKurulu = harita; }
  }
  function vitrinBak() {   // menü açıldı ya da sekme değişti
    perde.classList.toggle('canli', sekme === 'er' || sekme === 'dolap');
    if (!hazir || kayip || perde.hidden || oto.olcuyor || ag.durum === 'acik' || macSuruyor() || (sekme !== 'er' && sekme !== 'dolap')) { vitrinKapat(true); return; }
    if (sekme === 'er') { const h = ARENA[KARIYER.bul(secili).arena]; if (dunyaKurulu !== h) { CIZIM.dunyaKur(h); dunyaKurulu = h; CIZIM.temizle(true); } vitrin = { tur: 'er', yer: vitrinYer(h), t: vitrin ? vitrin.t : 0 }; }
    else vitrin = { tur: 'bicak', yer: vitrinYer(dunyaKurulu === POLIGON ? ARENA.harman : dunyaKurulu), t: 0 }; if (sekme === 'dolap' && dunyaKurulu === POLIGON) { CIZIM.dunyaKur(ARENA.harman); dunyaKurulu = ARENA.harman; CIZIM.temizle(true); }
  }
  function vitrinCiz(dt) {
    const y = vitrin.yer, r = y.yaw * DER, f = [Math.cos(r), Math.sin(r)], L = cz.oyuncular; vitrin.t += dt; L.length = 0; cz.W = PW; cz.yol = null; cz.alfa = 1; cz.dt = dt;
    const t = vitrin.t, sal = Math.sin(t * 0.35) * 5;
    if (vitrin.tur === 'er') {
      const k = KARIYER.bul(secili), iki = k.kod === 'ikizler'; cz.el = null;
      for (let i = 0; i < (iki ? 2 : 1); i++) { const g = kisiAl(L), yan = iki ? (i ? -26 : 26) : 0; g.id = VITRIN_ID + i; g.p = [y.p[0] + f[1] * yan, y.p[1] - f[0] * yan, y.p[2]]; g.v = [0, 0, 0]; g.yaw = y.yaw + 8 + (iki ? (i ? 12 : -14) : 0); g.pitch = 0; g.comel = 0; g.yerde = true; g.canli = true; g.silah = VITRIN_SILAH[k.kod]; g.bicak = 0; g.doldur = 0; g.pim = 0; g.takim = 1; g.zirh = k.kod !== 'cirak'; g.kask = g.zirh; g.gorunus = k.kod; }
      const u = iki ? 168 : 142, c = r + sal * DER, goz = [y.p[0] + Math.cos(c) * u, y.p[1] + Math.sin(c) * u, y.p[2] + 50]; cz.goz = goz; cz.dikeyFov = 42;
      const en = innerWidth / innerHeight, kay = Math.atan(Math.tan(21 * DER) * en * (en > 1.2 ? 0.4 : 0)) / DER; cz.yaw = y.yaw + sal + 180 + kay; cz.pitch = -3.5;   // rakip ekranın sağında, yazılar solda
    } else {
      const s = SIM.SILAHLAR[6]; cz.goz = [y.p[0], y.p[1], y.p[2] + 62]; cz.yaw = y.yaw + sal * 0.6; cz.pitch = -4; cz.dikeyFov = 60; void s;
      CIZIM.el.bicakTuru = 1; CIZIM.el.kaplama = vitrinKaplama || kariyer.kaplama;
      const e = elG; if (!(incele.sure > 0)) { incele.t = 0; incele.sure = CIZIM.el.inceleSure(6); } incele.t += dt; if (incele.t >= incele.sure || (incele.t > dt * 2 && CIZIM.el.kelBitti)) { incele.t = 0; incele.sure = CIZIM.el.inceleSure(6); }
      cz.el = e; e.inceleTut = true; e.incele = Math.max(0.0005, incele.t / incele.sure); e.no = 6; e.pim = 0; e.takim = 0; e.cek = Math.min(1, t * 2); e.doldur = 0; e.hiz = 0; e.yerde = true; e.comel = 0; e.dusey = 0; e.durbun = 0; e.tepme[0] = e.tepme[1] = 0;
    }
    CIZIM.ciz(cz);
  }
  function sahne(dt) {
    const s = SIM.SILAHLAR[o.silah], simdiGoz = SIM.goz(o, A, true), olu = o.canli === false, cevrim = mod === 'cevrim' && !!ag.c, alfa = Math.min(1, birikim / TIK);
    let goz;
    if (cevrim) {   // son tikten bu yana geçen süre kadar geriden çizilir (hızla geri sarılır); sunucu düzeltmesinin sönen payı eklenir
      const g = TIK * (1 - Math.min(1, ag.c.alfa)), pay = ag.c.duzeltme;
      goz = [simdiGoz[0] - o.v[0] * g + pay[0], simdiGoz[1] - o.v[1] * g + pay[1], simdiGoz[2] - (o.yerde ? 0 : o.v[2] * g) + pay[2]];
    } else goz = [onceGoz[0] + (simdiGoz[0] - onceGoz[0]) * alfa, onceGoz[1] + (simdiGoz[1] - onceGoz[1]) * alfa, onceGoz[2] + (simdiGoz[2] - onceGoz[2]) * alfa];
    sv.sars *= Math.exp(-dt * 18); sv.dus *= Math.exp(-dt * 9);
    goz[2] -= sv.dus * 1.4;   // sert iniş ve yenen mermi bakışı kısa süre aşağı çeker
    if (olu) goz[2] -= Math.min(1, (zaman - olumT) / 0.4) * 40;   // vurulunca bakış yere iner
    // 2v2: ölünce kısa süre sonra yaşayan takım arkadaşının gözünden bakılır
    const dost = mod !== 'poligon' && takimli() ? (cevrim ? ag.c.rakip(ben ^ 2) : m.o[ben ^ 2]) : null, iz = olu && dost && dost.canli !== false && m.evre === 'oyna' && zaman - olumT > 1.2 ? ben ^ 2 : -1, izO = iz >= 0 ? dost : null;
    if (iz !== izlenen) { izlenen = iz; if (iz >= 0) duyur(cevrim ? 'Arkadaşını izliyorsun' : 'Takım arkadaşını izliyorsun', 'Tur, bir takım bitince biter.', 2.2); }
    if (izO) { const on = cevrim ? izO.p : onceK[iz], boy = SIM.goz(m.o[iz], A, true)[2] - m.o[iz].p[2]; goz = [on[0] + (izO.p[0] - on[0]) * alfa, on[1] + (izO.p[1] - on[1]) * alfa, on[2] + (izO.p[2] - on[2]) * alfa + boy]; }
    // sekmenin kamerada görünen kısmı, yumuşatılmış
    const ds = SIM.desen(s, o.sekme), yak = 1 - Math.exp(-dt * 38);
    kam[0] += (ds[0] * A.sekmeOlcek * A.goruntuPayi - kam[0]) * yak; kam[1] += (ds[1] * A.sekmeOlcek * A.goruntuPayi - kam[1]) * yak;
    if (sv.nisHiz > 0 || sv.nisAci > 0) {   // keskin nişancının yavaş geri tepmesi: yalnız görüntü, mermiyi etkilemez
      sv.nisAci += sv.nisHiz * dt; sv.nisHiz *= Math.exp(-4.5 * dt); sv.nisAci -= (sv.nisAci * 8 + 18) * dt;
      if (sv.nisAci <= 0) { sv.nisAci = 0; if (sv.nisHiz < 18) sv.nisHiz = 0; }
    }
    // öteki oyuncular: antrenmanda kuklalar, düelloda rakip
    const L = cz.oyuncular; L.length = 0;
    cz.W = mod === 'poligon' ? PW : m.W; cz.alfa = cevrim ? Math.min(1, ag.c.alfa) : alfa; cz.yol = mod === 'poligon' && yol && zaman < yol.bit ? yol.L : null;   // uçan bombalar, sis, son atışın yolu
    if (mod === 'poligon') {
      for (let i = 0; i < D.hedefler.length; i++) { const q = D.hedefler[i]; if (q.gizli) continue; const g = kisiAl(L); g.id = KUKLA_ID + i; g.p = q.p; if (q.once && Math.abs(q.p[0] - q.once[0]) + Math.abs(q.p[1] - q.once[1]) < 12) { const c = dersP[i]; c[0] = q.once[0] + (q.p[0] - q.once[0]) * alfa; c[1] = q.once[1] + (q.p[1] - q.once[1]) * alfa; c[2] = q.p[2]; g.p = c; } /* ders hedefi tikler arasında akıcı çizilir */ g.v = q.v; g.yaw = q.yaw; g.pitch = 0; g.comel = 0; g.yerde = true; g.canli = q.canli; g.silah = 5; g.doldur = 0; g.pim = 0; g.takim = 1; g.zirh = true; g.kask = true; g.gorunus = null; }
    } else {
      for (let i = 0; i < m.o.length; i++) {
        if (i === ben || i === izlenen) continue;
        const q = m.o[i], r = cevrim ? ag.c.rakip(i) : q; if (!r) continue;
        const g = kisiAl(L), sq = SIM.SILAHLAR[r.silah] || SIM.SILAHLAR[0];
        if (cevrim) g.p = r.p; else { const c = kisiP[i], on = onceK[i]; for (let j = 0; j < 3; j++) c[j] = on[j] + (q.p[j] - on[j]) * alfa; g.p = c; }
        g.id = kisiNo(i); g.v = r.v; g.yaw = r.yaw; g.pitch = r.pitch; g.comel = r.comelT; g.yerde = r.yerde; g.canli = r.canli !== false; g.silah = r.silah; g.bicak = cevrim && ag.karsi && ag.karsi.secim && (!dortlu() || i === (ben ^ 2)) ? ag.karsi.secim.bicak : 0; g.pim = r.pim || 0;
        g.doldur = r.doldur > 0 && sq.doldur > 0 ? Math.max(0.001, 1 - r.doldur / sq.doldur) : 0; g.takim = test.rakipTakim >= 0 ? test.rakipTakim : serbest() ? 1 : i & 1; g.gorunus = mod === 'duello' && oyun.kisi[i] && (!takimli() || (i & 1) !== (ben & 1)) ? oyun.kisi[i].kod : null; g.zirh = q.zirh > 0; g.kask = !!q.kask;
      }
    }
    // dürbün: görüş açısı dürbünün oturmasıyla birlikte daralır; oturmaya yakınken eldeki silah çizilmez
    CIZIM.el.bicakTuru = tercih.duello.bicak; CIZIM.el.kaplama = kariyer.kaplama; if (!CIZIM.el.sesOlay) CIZIM.el.sesOlay = ad => { if (!vitrin) SES.kelebek(ad); };
    const durbunda = !!s.durbun && o.durbun > 0 && !olu, fov = durbunda ? tercih.fov + (s.durbun.fov[o.durbun - 1] - tercih.fov) * Math.min(1, o.durbunT * 1.6) : tercih.fov;
    sonFov = fov;
    cz.goz = goz; cz.yaw = o.yaw - kam[0]; cz.pitch = Math.max(-89.5, Math.min(89.5, o.pitch + kam[1] + sv.sars + sv.nisAci * 0.9)); cz.dikeyFov = 2 * Math.atan(Math.tan(fov * DER / 2) * 0.75) / DER; cz.dt = dt;
    if (izO) { cz.yaw = izO.yaw; cz.pitch = Math.max(-89.5, Math.min(89.5, izO.pitch)); }
    else if (olu && mod === 'duello' && oyun.katil >= 0 && m.o[oyun.katil].canli) {   // vurulunca bakış, vurana döner
      const q = kisiP[oyun.katil], x = q[0] - goz[0], y = q[1] - goz[1], u = Math.hypot(x, y) || 1, w = Math.max(0, Math.min(1, (zaman - olumT - 0.25) / 0.55)), y2 = w * w * (3 - 2 * w);
      cz.yaw += aciFark(Math.atan2(y, x) / DER - cz.yaw) * y2; cz.pitch += (Math.atan2(q[2] + 44 - goz[2], u) / DER - cz.pitch) * y2;
    }
    dostIsareti(goz);
    if (olu) { cz.el = null; incele.sure = 0; }
    else {
      if (inceleBas && incele.sure > 0) incele.istek = incele.t;   // kelebek bıçakta bir çevirme daha ister
      if (inceleBas && incele.sure <= 0 && !(o.doldur > 0) && !(o.cek > 0) && !durbunda && !fare0 && !o.pim) { /* sürerken yeniden basmak baştan başlatmaz (duruş sıçramasın) */ incele.t = 0; incele.istek = -9; incele.sure = CIZIM.el.inceleSure(o.silah); incele.no = CIZIM.el.gorunum(o.silah); incele.ses = CIZIM.el.gorunum(o.silah) !== o.silah; /* kelebek bıçağın kendi tıkırtısı var */ SES.incele(); }
      if (incele.sure > 0) { incele.t += dt; if (incele.t >= incele.sure || (incele.t > dt && CIZIM.el.kelBitti) || incele.no !== CIZIM.el.gorunum(o.silah) || o.doldur > 0 || o.cek > 0 || durbunda || fare0) incele.sure = 0; else if (!incele.ses && incele.t > incele.sure * 0.45) { incele.ses = true; SES.incele(); } }
      const e = elG; cz.el = e; e.inceleTut = tus.has('KeyF') || incele.t - incele.istek < 0.4; e.incele = incele.sure > 0 ? Math.max(0.0005, incele.t / incele.sure) : 0; e.no = o.silah; e.pim = o.pim || 0; e.takim = ben; e.cek = s.cek > 0 ? 1 - Math.max(0, Math.min(s.cek, o.cek)) / s.cek : 1; e.doldur = o.doldur > 0 && s.doldur > 0 ? Math.max(0.001, 1 - o.doldur / s.doldur) : 0;
      e.hiz = Math.hypot(o.v[0], o.v[1]); e.yerde = o.yerde; e.comel = o.comelT; e.dusey = o.v[2]; e.durbun = durbunda ? (o.durbunT > 0.45 ? 1 : 0.3) : 0;
      e.tepme[0] = -(ds[0] * A.sekmeOlcek - kam[0]) * 0.55; e.tepme[1] = (ds[1] * A.sekmeOlcek - kam[1]) * 0.55;   // kameranın göstermediği sekme: namlu mermilerin gittiği yere yaklaşır
    }
    inceleBas = false;
    CIZIM.ciz(cz);
    SES.dinleyici(goz, cz.yaw, cz.pitch);
    if (cevrim) ag.sonGorT = ag.c.gorT;
  }

  const BASAMAK_AD = MAC.BASAMAK.map(b => ({ ad: SIM.SILAHLAR[b.no].ad, adet: b.adet }));
  let gTakim = '', gM = '', gY = '', gA = '', gCan = '', gZirh = '', gSkor = '', gSure = '', gKizar = -1, gNisan = null, gDurbun = null;
  const BOMBA_NO = SIM.SILAHLAR.map((s, i) => i).filter(i => SIM.SILAHLAR[i].atma), BOMBA_YAZI = { isik: ['Z', 'Işık'], duman: ['X', 'Sis'], parca: ['V', 'El bombası'] };
  for (const i of BOMBA_NO) { const el = document.createElement('span'), k = document.createElement('kbd'), y = BOMBA_YAZI[atmaTuru(i)]; k.textContent = y[0]; el.append(k, y[1]); $('bombalar').appendChild(el); }
  let gBomba = '', gBeyaz = -1;
  const PIM_YAZI = ['', 'uzağa', 'yakına', 'ortaya'];
  const aciFark = a => { a %= 360; return a > 180 ? a - 360 : a < -180 ? a + 360 : a; };
  function gosterge(dt, hemen) {
    const s = SIM.SILAHLAR[o.silah], c = o.cephane[o.silah], d = mod !== 'poligon', olu = o.canli === false, st = d ? m.ist[ben] : S;
    const mm = s.yakin ? '–' : s.atma && !d ? '∞' : String(c.sarjor), y = s.yakin || s.atma ? '' : d ? '/ ' + c.yedek : '/ ∞', ad = o.pim && !olu ? 'Pim çekildi: bırakınca ' + PIM_YAZI[o.pim] + ' gider' : (s.yakin ? s.ad : s.ad + ' · ' + s.tur) + (o.doldur > 0 ? ' · dolduruluyor' : '');
    if (o.silah + ':' + mm !== gM) { gM = o.silah + ':' + mm; $('m-sarjor').textContent = mm; $('mermi').classList.toggle('az', !s.yakin && !s.atma && c.sarjor <= Math.ceil(s.sarjor * 0.2)); }
    if (y !== gY) { gY = y; $('m-yedek').textContent = y; }
    if (ad !== gA) { gA = ad; $('m-ad').textContent = ad; }
    fpsSay++; fpsSure += dt; if (dt > fpsEnYavas) fpsEnYavas = dt;
    if (fpsSure >= 0.5 || hemen) {
      if (fpsSure > 0) fps = Math.round(fpsSay / fpsSure); enYavas = Math.round(fpsEnYavas * 1000); fpsSay = 0; fpsSure = 0; fpsEnYavas = 0;
      const agYazi = mod === 'cevrim' && ag.c ? '<br>Gecikme <b>' + Math.round(ag.c.durum.ping) + '</b> ms' + (ag.bag && ag.bag.oyun.atilan ? ' · atılan paket ' + ag.bag.oyun.atilan : '') + (ag.c.kopuk ? ' · <b>bağlantı bekleniyor</b>' : '') : '';
      $('olcum').innerHTML = 'Kare hızı <b>' + fps + '</b> · en yavaş kare <b>' + enYavas + '</b> ms<br>Ham fare <b>' + (ham === null ? '?' : ham ? 'açık' : 'kapalı') + '</b>' + agYazi;
      $('sayim').innerHTML = d
        ? 'Tur <b>' + (m.tur + 1) + '</b> · ' + rakipAd() + ' · ' + MAC.DUZEN[m.duzen].ad + '<br>İsabet <b>%' + yuzde(st.isabet, st.atis) + '</b> · kafadan <b>%' + yuzde(st.kafa, st.isabet) + '</b>'
        : 'Atış <b>' + S.atis + '</b> · isabet <b>%' + yuzde(S.isabet, S.atis) + '</b><br>Kafadan <b>%' + yuzde(S.kafa, S.isabet) + '</b> · indirilen <b>' + S.oldurme + '</b>';
    }
    if (hemen || kare % 3 === 0) $('hiz').innerHTML = hizYaz();
    if (talim) talimYaz();
    if (d) {
      const zirh = String(Math.ceil(o.zirh));
      if (zirh !== gZirh) { gZirh = zirh; $('c-zirh').textContent = zirh; }
      const srb = serbest(), pes = srb && m.kip === 'pes', on = !srb ? ben ^ 1 : m.skor.reduce((a, x, i) => (i !== ben && (a < 0 || x > m.skor[a]) ? i : a), -1), onSkor = pes ? kariyer.pes.en : m.skor[on];   // yeniden doğulan kiplerde sağda en öndeki rakip (Peş Peşe'de rekor)
      const can = String(Math.ceil(o.can)), skor = m.skor[ben] + ':' + onSkor + ':' + on, kalan = Math.max(0, Math.ceil(m.sure));
      const bekliyor = mod === 'cevrim' && ag.c && !ag.c.hazir;
      const sure = bekliyor ? 'Bağlanıyor' : m.evre === 'don' ? 'Hazırlan ' + kalan : m.evre === 'oyna' ? Math.floor(kalan / 60) + ':' + String(kalan % 60).padStart(2, '0') : m.evre === 'bitti' || srb ? 'Bitti' : 'Tur bitti';
      if (can !== gCan) { gCan = can; $('c-sayi').textContent = can; $('can').classList.toggle('az', o.can <= 25); }
      if (srb) {
        EKRAN.tablo(pes ? [] : m.o.map((q, i) => ({ ad: kisiAd(i), n: m.skor[i], ben: i === ben, olu: !q.canli, not: m.kip === 'yaris' ? SIM.SILAHLAR[MAC.BASAMAK[Math.min(MAC.BASAMAK.length - 1, m.basamak[i])].no].ad : '' })).sort((a, b) => b.n - a.n));
        EKRAN.basamak(m.kip === 'yaris' ? BASAMAK_AD : null, m.basamak[ben], m.adet[ben]);
      }
      if (takimli()) { const [bz, on] = [0, 1].map(t => m.o.filter((q, i) => (i & 1) === t).map(q => (q.canli ? '●' : '○')).join('')), y = bz + on; if (y !== gTakim) { gTakim = y; $('skor').firstElementChild.textContent = 'Biz ' + bz; $('s-rakip').textContent = on + ' Onlar'; } }   // kaç kişi ayakta
      if (skor !== gSkor) { gSkor = skor; $('s-ben').textContent = m.skor[ben]; $('s-bot').textContent = onSkor; if (srb) $('s-rakip').textContent = pes ? 'Rekor' : kisiAd(on); }
      if (sure !== gSure) { gSure = sure; $('s-sure').textContent = sure; }
    }
    // dürbün perdesi, nişangâh, hasar göstergeleri
    const durbunda = !!s.durbun && o.durbun > 0 && o.durbunT > 0.45 && !olu, nisanGizli = olu || !!s.durbun;   // dürbünlü silahta dürbünsüz nişangâh yoktur
    if (durbunda !== gDurbun) { gDurbun = durbunda; $('durbun').hidden = !durbunda; }
    if (nisanGizli !== gNisan) { gNisan = nisanGizli; $('nisan').hidden = nisanGizli; }
    const bm = BOMBA_NO.map(i => (o.silah === i ? 's' : SIM.silahVar(o, i) ? 'v' : 'b')).join('');
    if (bm !== gBomba) { gBomba = bm; const L = $('bombalar').children; for (let i = 0; i < L.length; i++) L[i].className = bm[i] === 's' ? 'secili' : bm[i] === 'b' ? 'bitti' : ''; }
    const by = olu ? 0 : Math.round(BOMBA.beyazlik(mod === 'cevrim' ? Math.max(o.kor, (korSon - performance.now()) / 1000) : o.kor) * 100) / 100;   // ışık bombası: ekran beyazlar, körlük bittikçe açılır
    if (by !== gBeyaz) { gBeyaz = by; $('beyaz').style.opacity = by; }
    kizar = olu && izlenen < 0 ? Math.max(kizar, serbest() ? 0.45 : 0.75) : kizar * Math.exp(-dt * 2.4);
    const kz = Math.round(Math.min(1, kizar) * 50) / 50;
    if (kz !== gKizar) { gKizar = kz; $('kizar').style.opacity = kz; }
    const yon = $('hasarYon'), yonAcik = d && hasarYer !== null && zaman - hasarT < 1.1;
    if (yonAcik) {
      const aci = aciFark(o.yaw - Math.atan2(hasarYer[1] - o.p[1], hasarYer[0] - o.p[0]) / DER);
      yon.style.transform = 'rotate(' + aci.toFixed(1) + 'deg)'; yon.style.opacity = Math.min(1, (1.1 - (zaman - hasarT)) / 0.5).toFixed(2);
    }
    if (yon.hidden === yonAcik) yon.hidden = !yonAcik;
    if (!$('duyuru').hidden && zaman > duyuruBit) $('duyuru').hidden = true;
    while (akis.length && zaman > akis[0].bit) akis.shift().el.remove();
    const ipucu = $('ipucu');
    if (!ipucu.hidden && ilkGiris && zaman - ilkGiris > 30) ipucu.hidden = true;
  }

  function dongu(t) {
    requestAnimationFrame(dongu);
    const hamDt = (t - son) / 1000; son = t;
    let dt = hamDt;
    if (!(dt > 0)) dt = 0; else if (dt > 0.1) dt = 0.1;
    if (mod === 'cevrim' && ag.c) {   // arkadaşla maç menü açıkken de sürer
      if (ag.ilerlet && !ag.isci) ag.ilerlet();   // işçi kurulamadıysa oda kare döngüsünden yürür
      o.yaw = ag.bakis[0]; o.pitch = ag.bakis[1];
      const n = ag.c.adimSayisi(hamDt > 0 ? Math.min(1, hamDt) : 0);
      for (let i = 0; i < n; i++) tikAg();
      if (!ag.c.hazir) zaman += dt;   // beklerken de duyuruların süresi işlesin
    } else if (etkin()) {
      if (performance.now() < yavasBit) dt *= 0.3;   // ağır çekim: maçı bitiren vuruş
      birikim += dt;
      let n = 0;
      while (birikim >= TIK && n++ < 14) { tik(); birikim -= TIK; }
      if (birikim >= TIK) birikim = 0;   // çok geride kaldıysa yakalamaya çalışma
    }
    if (ag.bag && ag.durum === 'acik' && t - ag.sonOlcum > 2000) {   // menüde gösterilen gecikme
      ag.sonOlcum = t; const bag = ag.bag;
      bag.istatistik().then(s => { if (bag === ag.bag && s && s.rtt) { ag.rtt = s.rtt; if (!perde.hidden) cevrimGoster(); } }, () => {});
    }
    if (kayip || oto.olcuyor || (TEST && test.dondur)) return;
    kare++; window.__kare = kare;
    if (vitrin && !perde.hidden) { vitrinCiz(dt); return; }
    sahne(dt); gosterge(dt);
    if (tercih.grafik === 'oto' && oto.hedef > 0 && (TEST ? test.koru : kilitli)) kaliteKoru(hamDt);
  }

  // ---------- ayar paneli ----------
  function panelKur() {
    panelKural = botKurali();
    const kok = $('ayarlar'); kok.textContent = '';
    const bolum = ad => { const h = document.createElement('h2'); h.textContent = ad; const g = document.createElement('div'); g.className = 'izgara'; kok.append(h, g); return g; };
    const satir = (g, ad, ...ogeler) => { const s = document.createElement('div'); s.className = 'satir'; const y = document.createElement('span'); y.textContent = ad; s.append(y, ...ogeler); g.appendChild(s); };
    const sayi = (g, ad, min, max, adim, al, ver) => {
      const r = document.createElement('input'), n = document.createElement('input');
      r.type = 'range'; n.type = 'number';
      for (const x of [r, n]) { x.min = min; x.max = max; x.step = adim; x.value = al(); x.setAttribute('aria-label', ad); }
      const yaz = v => { v = Math.min(max, Math.max(min, parseFloat(v))); if (!Number.isFinite(v)) { n.value = al(); return; } ver(v); r.value = v; n.value = v; sakla(); tercihUygula(); };
      r.addEventListener('input', () => yaz(r.value)); n.addEventListener('change', () => yaz(n.value));
      satir(g, ad, r, n);
    };
    const onay = (g, ad, al, ver) => { const c = document.createElement('input'); c.type = 'checkbox'; c.checked = al(); c.setAttribute('aria-label', ad); c.addEventListener('change', () => { ver(c.checked); sakla(); tercihUygula(); }); satir(g, ad, c); };
    let g = bolum('Fare ve görüş');
    sayi(g, 'Hassasiyet (CS:GO’daki sayınla aynı)', 0.1, 10, 0.01, () => tercih.hassas, v => { tercih.hassas = v; });
    sayi(g, 'Görüş açısı (4:3 karşılığı)', 70, 110, 1, () => tercih.fov, v => { tercih.fov = v; });
    onay(g, 'Fare tekeri zıplatır', () => tercih.teker, v => { tercih.teker = v; });
    onay(g, 'Klasik kuralda da boşluk basılıyken sürekli zıpla', () => tercih.oto, v => { tercih.oto = v; });
    sayi(g, 'Atış sarsıntısı (kamera)', 0, 1.5, 0.05, () => tercih.sars, v => { tercih.sars = v; });
    sayi(g, 'Ses', 0, 1, 0.05, () => tercih.ses, v => { tercih.ses = v; });
    g = bolum('Görüntü');
    { const sel = document.createElement('select'), ekle = (k, ad) => { const op = document.createElement('option'); op.value = k; op.textContent = ad; sel.appendChild(op); return op; };
      const otoSec = ekle('oto', ''), otoYaz = () => { otoSec.textContent = tercih.grafik === 'oto' && oto.hedef > 0 ? grafikAd() + ' · ekran ' + Math.round(1000 / oto.T) + ' Hz' : 'Otomatik (ekrana göre seçer)'; };
      for (const k of Object.keys(GRAFIK)) ekle(k, GRAFIK[k].ad);
      otoYaz(); sel.value = tercih.grafik; sel.setAttribute('aria-label', 'Grafik kalitesi');
      sel.addEventListener('change', () => {
        const once = tercih.grafik; tercih.grafik = sel.value; sakla();
        if (tercih.grafik === 'oto' && !TEST) {
          if (!oto.hedef && once !== 'oto') oto.sira = Math.max(0, KADEME.findIndex(q => q[0] === once));   // hiç ölçülmediyse ve ölçüm ertelenirse (maç sürüyor) eski sabit kalite sürer
          kaliteOlc().then(r => { if (!r) { otoSahne(); tercihUygula(); } otoYaz(); }, otoYaz);   // ölçülemediyse (arkadaşla maç) bu sahnenin saklı ya da kestirilen kademesi
        } else { tercihUygula(); otoYaz(); }
      });
      satir(g, 'Grafik kalitesi', sel); }
    sayi(g, 'Görüntü keskinliği', 0.5, 1, 0.05, () => tercih.olcek, v => { tercih.olcek = v; });
    onay(g, 'Kare hızını maçta da göster', () => tercih.olcum, v => { tercih.olcum = v; $('olcum').hidden = mod === 'duello' && !v; });
    g = bolum('Nişangâh');
    sayi(g, 'Çizgi boyu', 0, 40, 1, () => tercih.nisan.boy, v => { tercih.nisan.boy = v; });
    sayi(g, 'Orta boşluk', 0, 30, 1, () => tercih.nisan.bosluk, v => { tercih.nisan.bosluk = v; });
    sayi(g, 'Kalınlık', 1, 8, 1, () => tercih.nisan.kalin, v => { tercih.nisan.kalin = v; });
    onay(g, 'Orta nokta', () => tercih.nisan.nokta, v => { tercih.nisan.nokta = v; });
    { const c = document.createElement('input'); c.type = 'color'; c.value = tercih.nisan.renk; c.setAttribute('aria-label', 'Nişangâh rengi'); c.addEventListener('input', () => { tercih.nisan.renk = c.value; sakla(); tercihUygula(); }); satir(g, 'Renk', c); }
    g = bolum('Hareket ve sekme (deneme ayarları; bot da aynı ayarlarla oynar, arkadaşla maçta ev sahibininki geçerlidir)');
    { const s = document.createElement('p'); s.id = 'sonuc'; kok.insertBefore(s, g); }
    for (const [k, ad, min, max, adim] of AYARLAR) sayi(g, ad, min, max, adim, () => (k in tercih.ayar ? tercih.ayar[k] : temelAyar(k)), v => { if (v === temelAyar(k)) delete tercih.ayar[k]; else tercih.ayar[k] = v; });
    const d = document.createElement('button'); d.className = 'dugme'; d.id = 'sifirla'; d.textContent = 'Hareket ayarlarını varsayılana döndür';
    // panel yeniden kurulunca odak yeni düğmede kalır; yoksa odak sayfaya düşer ve sonraki Enter oyunu başlatırdı
    d.addEventListener('click', () => { tercih.ayar = {}; sakla(); tercihUygula(); panelKur(); $('sifirla').focus(); });
    kok.appendChild(d);
    // ayarları metin olarak ver: beğenilen sayılar geri bildirilebilsin
    const kop = document.createElement('button'), alan = document.createElement('textarea');
    kop.className = 'dugme'; kop.textContent = 'Ayarlarımı metin olarak göster';
    alan.readOnly = true; alan.hidden = true; alan.rows = 3; alan.setAttribute('aria-label', 'Ayar metni');
    kop.addEventListener('click', () => {
      const degisen = AYARLAR.filter(([k]) => k in tercih.ayar).map(([k, ad]) => ad + ' ' + tercih.ayar[k]);
      alan.value = 'Meydan ' + SURUM + ' ayarlarım: hassasiyet ' + tercih.hassas + '; görüş açısı ' + tercih.fov + '; atış sarsıntısı ' + tercih.sars + '; grafik ' + grafikAd() + (oto.olcum.length ? ' [ölçüm ' + oto.olcum.map(x => x[0] + (x[1] < 1 ? '×' + x[1] : '') + ' ' + x[2] + ' ms').join(', ') + '; ekran ' + oto.boy + ' ' + Math.round(1000 / oto.T) + ' Hz' + (oto.indi ? '; oyunda ' + oto.indi + ' kademe indi' : '') + ']' : '') + '; ' + (degisen.length ? degisen.join('; ') : 'hareket ayarları varsayılan')
        + '; kare hızı ' + fps + '; en yavaş kare ' + enYavas + ' ms; ham fare ' + (ham === null ? 'bilinmiyor' : ham ? 'açık' : 'kapalı') + '; ekran kartı ' + (CIZIM.bilgi.gpu || '?') + '; rekor ' + tercih.rekor
        + '; güç ' + kariyer.guc.toFixed(2) + ' (' + kariyer.gucN + '); düello ' + (tercih.duello.seviye === 'guc' ? 'sana göre' : BOT.SEVIYE[tercih.duello.seviye].ad) + ' bot, ' + MAC.DUZEN[tercih.duello.duzen].ad + ', ilk ' + tercih.duello.hedef + '.';
      alan.hidden = false; alan.select();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(alan.value).then(() => { kop.textContent = 'Panoya kopyalandı'; }, () => {});
    });
    kok.append(kop, alan);
    sonucYaz();
  }

  // ---------- başlangıç ----------
  const ilerleme = oran => { const y = Math.round(Math.max(0, Math.min(1, oran)) * 100); $('yukleme').firstElementChild.style.width = y + '%'; $('duello').textContent = 'Yükleniyor %' + y; };
  dogur(); tercihUygula(); panelKur();
  const secimYolla = () => { if (ag.bag && ag.durum === 'acik') ag.bag.kontrol.gonder({ t: 'secim', secim: secimim() }); };
  secenekKur('sec-kip', [['kapisma', 'Kapışma', null, 'Dört kişi, herkes tek. Ölünce hemen doğarsın.'], ['yaris', 'Silah Yarışı', null, 'Her silahla iki kişi indir, bıçakla bitir.'], ['pes', 'Peş Peşe', null, 'Tek can. Kaç kişi dayanırsın?'], ['duello', 'Düello', null, 'Turlu 1v1 ya da 2v2.']], () => tercih.duello.kip, v => { tercih.duello.kip = v; });
  secenekKur('sec-kisi', [[2, '1v1'], [4, '2v2 · takımında bir bot']], () => tercih.duello.kisi, v => { tercih.duello.kisi = v; });
  secenekKur('sec-oda', [[2, '1v1 · birbirinize karşı'], [4, '2v2 · ikiniz iki bota karşı']], () => tercih.duello.oda, v => { tercih.duello.oda = v; });
  secenekKur('sec-seviye', [['guc', 'Sana göre'], ...Object.keys(BOT.SEVIYE).map(k => [k, BOT.SEVIYE[k].ad])], () => tercih.duello.seviye, v => { tercih.duello.seviye = v; });
  secenekKur('sec-arena', Object.keys(ARENA).map(k => [k, ARENA_AD[k][0], (window.MEYDAN_KOK || '') + 'arena/' + k + '.webp', ARENA_AD[k][1]]), () => tercih.duello.arena, v => { tercih.duello.arena = v; });
  secenekKur('sec-duzen', Object.keys(MAC.DUZEN).map(k => [k, MAC.DUZEN[k].ad]), () => tercih.duello.duzen, v => { tercih.duello.duzen = v; });
  secenekKur('sec-hedef', HEDEFLER.map(n => [n, 'İlk ' + n]), () => tercih.duello.hedef, v => { tercih.duello.hedef = v; });
  secenekKur('sec-zipla', [['serbest', 'Bunnyhop · boşluğu basılı tut'], ['klasik', 'Klasik · hız sınırlı']], () => tercih.duello.zipla, v => { if (v !== tercih.duello.zipla) for (const k in SIM.ZIPLA.serbest.ek) delete tercih.ayar[k]; tercih.duello.zipla = v; tercihUygula(); menuGuncelle(); });   // kural seçilince onun kendi değerleri gelir (panelde sonradan değiştirilebilir)
  const silahAdi = i => [i, SIM.SILAHLAR[i].ad + ' · ' + SIM.SILAHLAR[i].tur.toLowerCase()];
  secenekKur('sec-tufek', MAC.SINIF.tufek.map(silahAdi), () => tercih.duello.tufek, v => { tercih.duello.tufek = v; secimYolla(); });
  secenekKur('sec-tabanca', MAC.SINIF.tabanca.map(silahAdi), () => tercih.duello.tabanca, v => { tercih.duello.tabanca = v; secimYolla(); });
  bicakYaz = () => secenekKur('sec-bicak', [[1, 'Kelebek · F ile çevir'], [0, 'Klasik']], () => tercih.duello.bicak, v => { tercih.duello.bicak = v; secimYolla(); }); bicakYaz();
  secenekKur('sec-bomba', [[false, 'Yok'], [true, 'Var · ışık, sis, el bombası']], () => tercih.duello.bomba, v => { tercih.duello.bomba = v; });
  $('tam').checked = tercih.tam;
  ipucuYaz();
  { let ad = null; try { ad = TEST ? 'talim' : location.hash.length > 4 ? 'arkadas' : localStorage.getItem('meydanSekme2'); } catch (e) { /* saklama kapalı */ } sekmeSec(['er', 'talim', 'bot', 'arkadas'].includes(ad) ? ad : 'er'); }
  ilerleme(0); kipGoster(); menuGuncelle();
  if (TEST) { perde.hidden = true; ilkGiris = 0; }
  let acildi = false;
  try { acildi = await CIZIM.baslat(tuval, KOK, ilerleme); } catch (e) { acildi = false; CIZIM.bilgi.hata = CIZIM.bilgi.hata || String(e && e.message || e); }
  if (!acildi) {
    $('duello').textContent = 'Oyun açılamadı'; $('yukleme').hidden = true; $('uyari').hidden = false; perde.hidden = false;
    $('uyari').textContent = 'Oyun açılamadı (' + (CIZIM.bilgi.hata || 'bu tarayıcıda WebGL2 yok') + '). Chrome ile dene; açıksa sayfayı yenile.';
    window.__meydan = { hata: CIZIM.bilgi.hata || 'acilamadi' }; window.__hata = window.__meydan.hata;
    return;
  }
  hazir = true; $('duello').textContent = 'Düelloya başla';
  SES.yukle(KOK + 'ses/').then(() => {}, () => {});   // kayıtlı sesler arkadan yüklenir; gelene kadar üretilen sesler çalar
  dunyaSec(POLIGON); tercihUygula(); kipGoster(); menuGuncelle();
  // Ekran kartı bağlantısı koparsa (nadir): çizim durur, bağlantı geri gelince sayfa kendini yeniler. Ayarlar kayıtlı olduğu için bir şey kaybolmaz.
  tuval.addEventListener('webglcontextlost', e => {
    e.preventDefault(); kayip = true;
    if (document.pointerLockElement) document.exitPointerLock();
    $('uyari').hidden = false; $('uyari').textContent = 'Görüntü bağlantısı koptu. Geri gelince sayfa kendini yeniler; gelmezse sayfayı yenile.';
  });
  tuval.addEventListener('webglcontextrestored', () => location.reload());
  let boyZaman = 0;
  addEventListener('resize', () => {
    CIZIM.boyutla();
    if (tercih.grafik !== 'oto' || TEST) return;
    clearTimeout(boyZaman); boyZaman = setTimeout(() => { if (tercih.grafik === 'oto' && oto.boy && ekranImza() !== oto.boy) kaliteOlc(); }, 700);   // pencere başka bir ekrana taşındıysa yeniden ölçülür
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && oto.bekliyor && tercih.grafik === 'oto') kaliteOlc(); });
  // Bağlantıyla gelindiyse (adresin # sonrası oda kodu) odaya kendiliğinden katılır.
  const adresKodu = () => { try { return window.BULUS ? BULUS.kodDuzelt(decodeURIComponent(location.hash.slice(1))) : null; } catch (e) { return null; } };   // bozuk adres oyunu durdurmasın
  const gelenKod = adresKodu();
  let sakliOda = null; try { sakliOda = window.BULUS ? BULUS.kodDuzelt(sessionStorage.getItem(ODA_SAKLA)) : null; } catch (e) { /* saklama kapalı */ }
  if (!TEST) {
    if (gelenKod) { $('cv-kod').value = gelenKod; odaAc('konuk', gelenKod); }
    else if (sakliOda) { ag.kalan = kalanOku(); ag.tut = sakliOda; odaAc('ev', sakliOda); }   // ev sahibi sayfayı yeniledi: oda aynı kodla, varsa yarıda kalan skorla geri gelir
    if (!sakliOda || gelenKod) try { sessionStorage.removeItem(KALAN_SAKLA); } catch (e) { /* saklama kapalı */ }
  }
  addEventListener('hashchange', () => { const k = adresKodu(); if (k && !ag.bag && hazir) { $('cv-kod').value = k; odaAc('konuk', k); } });   // açık sekmeye yeni oda bağlantısı yapıştırılırsa
  window.__meydan = {   // testlerin ve hata ayıklamanın eriştiği kapı
    A, D, kuklalar, tercih, test, ag, SURUM, incele, dersAc, sekmeSec, get talim() { return talim; }, get talimKayit() { return talimKayit; },
    get harita() { return harita; }, get o() { return o; }, get m() { return m; }, get bot() { return bot; }, get mod() { return mod; }, get ben() { return ben; }, get W() { return mod === 'poligon' ? PW : m.W; },
    durum: () => ({ p: o.p.slice(), v: o.v.slice(), yaw: o.yaw, pitch: o.pitch, yerde: o.yerde, comelik: o.comelik, silah: o.silah, sarjor: o.cephane[o.silah].sarjor, yedek: o.cephane[o.silah].yedek,
      S: Object.assign({}, mod !== 'poligon' ? m.ist[ben] : S), kare, fps, enYavas, ham, kilitli, fare0, fare2, perde: !perde.hidden, talim: talim ? { kod: talim.kod, S: talim.S, evre: talim.evre, kalan: talim.kalan, puan: TALIM.puan(talim), kart: talim.kart ? Object.assign({}, talim.kart) : null, sira: talim.sira ? talim.sira.i : -1, gorunen: talim.h.filter(q => !q.gizli).length } : null, sekme, zaman, cizici: Object.assign({}, CIZIM.bilgi),
      mod, ben, can: o.can, zirh: o.zirh, canli: o.canli, durbun: o.durbun, fov: sonFov, incele: incele.sure > 0 ? incele.t / incele.sure : 0, pim: o.pim, kor: o.kor, bomba: (w => ({ cisim: w.cisim.length, duman: w.duman.length }))(mod === 'poligon' ? PW : m.W), beyaz: +$('beyaz').style.opacity || 0, akis: akis.map(a => a.el.textContent), elde: o.elde ? o.elde.slice() : null,
      mac: m ? { arena: m.harita.ad, evre: m.evre, tur: m.tur, skor: m.skor.slice(), sure: m.sure, duzen: m.duzen, kazanan: m.kazanan, canlilar: m.o.map(q => q.canli), izlenen, rakip: { p: m.o[ben ^ 1].p.slice(), can: m.o[ben ^ 1].can, zirh: m.o[ben ^ 1].zirh, canli: m.o[ben ^ 1].canli, silah: m.o[ben ^ 1].silah, elde: m.o[ben ^ 1].elde ? m.o[ben ^ 1].elde.slice() : null } } : null,
      ag: { durum: ag.durum, rol: ag.rol, kod: ag.kod, neden: ag.neden, karsi: !!ag.karsi, bekleyen: !!ag.bekleyen, hazir: !!(ag.c && ag.c.hazir), ping: ag.c ? ag.c.durum.ping : 0, gorT: ag.c ? ag.c.gorT : 0, rtt: ag.rtt },
      sonuc: macSonuc ? { kazanan: macSonuc.kazanan, skor: macSonuc.skor.slice(), ben: macSonuc.ben } : null }),
    tus: (kod, bas) => { if (bas) tusBas(kod); else tus.delete(kod); },
    fare: fareOynat, ates: (b, aciyla) => { if (b && !fare0) { atesBas = true; if (aciyla) atesAci = [o.yaw, o.pitch]; } fare0 = !!b; }, durbun: tut => { durbunBas = true; if (tut !== undefined) fare2 = !!tut; },
    isinla: (x, y, z, yaw, pitch) => { o.p[0] = x; o.p[1] = y; o.p[2] = z; o.v[0] = o.v[1] = o.v[2] = 0; o.yaw = yaw; o.pitch = pitch || 0; onceGoz = SIM.goz(o, A, true); },
    rakipKoy: (x, y, z, yaw) => { const q = m && m.o[ben ^ 1]; if (!q) return false; const on = onceK[ben ^ 1]; q.p[0] = on[0] = x; q.p[1] = on[1] = y; q.p[2] = on[2] = z; q.v[0] = q.v[1] = q.v[2] = 0; q.yaw = yaw; q.pitch = 0; q.yerde = true; return true; },   // görünürlük ölçümü (arac/gorunur.js)
    bak: (yaw, pitch) => { o.yaw = yaw; o.pitch = pitch || 0; ag.bakis[0] = o.yaw; ag.bakis[1] = o.pitch; },
    tikle: n => { for (let i = 0; i < n; i++) tik(); }, ciz: () => { sahne(0); gosterge(0, true); }, sahneCiz: dt => sahne(dt > 0 ? dt : 0), gostergeYaz: () => gosterge(0, true), panelKur, tercihUygula, kaliteOlc, oto, KADEME, grafikAd,
    duello: secim => { Object.assign(tercih.duello, secim || {}); duelloBasla(); }, er: erBasla, get kariyer() { return kariyer; }, get oyun() { return oyun; }, get erSonuc() { return erSonuc; }, get macSonuc() { return macSonuc; }, rakipSec, kaplamaSec, vitrinBak, vitrinCiz: dt => { if (vitrin) vitrinCiz(dt || 0); return !!vitrin; }, poligon: poligonaGec, menuGuncelle,
    odaKur: () => odaAc('ev'), odaKatil: kod => odaAc('konuk', kod), odaAyril: odadanAyril, koptu, anaEylem: () => anaEylem(true)
  };
  gosterge(0, true);
  if (tercih.grafik === 'oto' && !TEST) { try { await kaliteOlc(); } catch (e) { console.warn('kalite ölçümü yapılamadı', e); } }
  $('yukleme').hidden = true; $('hud').classList.toggle('sakli', !perde.hidden); vitrinBak(); menuGuncelle();
  window.__hazir = true;
  requestAnimationFrame(t => { son = t; requestAnimationFrame(dongu); });
})();
