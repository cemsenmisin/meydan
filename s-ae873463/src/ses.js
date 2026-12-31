// Meydan: sesler. Kayıtlı sesler (varlik/ses/, liste.json) yüklendiyse onlar, yüklenmediyse tarayıcıda üretilen eski sesler (S tablosu) çalar.
// Kullanım: yukle(kok) her an çağrılabilir; baslat() ilk kullanıcı tıklamasında; dinleyici(...) her karede; yerde(...) dünyadaki sesler için.
// Ses düğümleri baslat() çağrılmadan oluşmaz; öncesinde bütün çağrılar sessizce döner.
(function () {
  'use strict';
  const EN_COK = 28, HAVUZ = 40;      // aynı anda en çok ses; havuzun fazlası, kısılarak susan seslere yer bırakır
  const KISIK = 0.15;                 // sınır dolunca önce bundan kısık duyulan sesler susar
  const SONUK = 0.02;                 // susturulan sesin kısılma süresi (sn)
  const YAKIN_SINIR = 500, UZAK_SINIR = 1200;   // silah sesinde yakın kayıttan uzak kayda geçiş aralığı (birim)
  const RAKIP_ATES = 0.8;             // dünyadaki atış, kendi atışımızdan biraz kısık
  const TAK_GECIKME = 1.1;            // şarjör çıktıktan sonra takılma sesi (en kısa doldurma 2.13 sn)
  const DER = Math.PI / 180;

  let ac = null, ana = null, gurultu = null, duzey = 0.6;
  let kulakF = null, kulakG = null, cinD = null;   // patlamadan sonra çevre boğuk ve kısık duyulur: ana kazanç ile sınırlayıcı arasındaki süzgeç ve kazanç
  let cikis = null, cikisYuva = null; // sentez sesinin bağlanacağı düğüm ve ait olduğu yuva

  // ---------- yuvalar: her ses bir yuva kullanır; kazanç ve süzgeç düğümleri baştan oluşturulur, tekrar kullanılır ----------
  const yuvalar = [];
  let sira = 0;

  function yuvaKur() {
    for (let i = 0; i < HAVUZ; i++) {
      const g = ac.createGain(), f = ac.createBiquadFilter();
      f.type = 'lowpass'; g.connect(f);
      yuvalar.push({ g, f, p: null, k1: null, k2: null, kalan: 0, nesil: 0, no: 0, guc: 0, duyulan: 0, dolu: false, susuyor: false });
    }
  }
  function birak(y) {   // ses bitti: yuvayı grafikten ayır
    if (!y.dolu) return;
    y.nesil++; y.dolu = false; y.susuyor = false; y.kalan = 0; y.k1 = y.k2 = null;
    y.f.disconnect();
    if (y.p) { y.p.disconnect(); y.p = null; }
  }
  function sustur(y) {   // kısa kısılmayla sustur; düğümler kaynak bitince ayrılır
    if (!y.dolu || y.susuyor) return;
    const t = ac.currentTime;
    y.susuyor = true;
    y.g.gain.cancelScheduledValues(t); y.g.gain.setValueAtTime(Math.min(y.guc, y.g.gain.value), t); y.g.gain.linearRampToValueAtTime(0, t + SONUK);
    if (y.k1) y.k1.stop(t + SONUK);
    if (y.k2) y.k2.stop(t + SONUK);
  }
  function yerAc() {   // sınır dolduysa önce en eski kısık sesi, yoksa en eski sesi sustur
    let n = 0, kisik = null, eski = null;
    for (const y of yuvalar) {
      if (!y.dolu || y.susuyor) continue;
      n++;
      if (!eski || y.no < eski.no) eski = y;
      if (y.duyulan < KISIK && (!kisik || y.no < kisik.no)) kisik = y;
    }
    if (n >= EN_COK) sustur(kisik || eski);
  }
  // Yeni yuva: guc kazanç, kesim alçak geçiren süzgeç (0: süzgeç yok), p varsa konum/denge düğümü.
  function yuvaAl(guc, kesim, p) {
    yerAc();
    let y = null, eski = null;
    for (const a of yuvalar) {
      if (!a.dolu) { y = a; break; }
      if (a.susuyor && (!eski || a.no < eski.no)) eski = a;
    }
    if (!y) { y = eski; birak(y); }
    y.dolu = true; y.no = ++sira; y.guc = guc; y.duyulan = guc * 0.3;   // sentez için kaba değer; kayıt çalınca kaynak() yazar
    y.p = p;
    y.g.gain.cancelScheduledValues(0); y.g.gain.setValueAtTime(guc, ac.currentTime);
    y.f.Q.value = 0.5; y.f.frequency.value = Math.min(kesim || Infinity, ac.sampleRate / 2);   // yarı örnekleme hızında süzgeç etkisizdir
    if (p) { y.f.connect(p); p.connect(ana); } else y.f.connect(ana);
    return y;
  }
  function kaynakBitti(e) {
    const k = e.target;
    k.disconnect(); k._g.disconnect(); if (k._s) k._s.disconnect();
    if (k._y.nesil === k._n && --k._y.kalan <= 0) birak(k._y);
  }
  function sahiplen(k, g, s, y) { k._g = g; k._s = s; k._y = y; k._n = y.nesil; y.kalan++; k.onended = kaynakBitti; }

  // ---------- başlatma ----------
  function baslat() {   // ilk kullanıcı tıklamasında çağrılmalı
    if (ac) { if (ac.state !== 'running') devam(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC({ latencyHint: 'interactive' }); } catch (e) { return; }
    ana = ac.createGain(); ana.gain.value = duzey;
    const sinir = ac.createDynamicsCompressor();   // üst üste binen sesler kırpılmasın
    sinir.threshold.value = -10; sinir.knee.value = 8; sinir.ratio.value = 12; sinir.attack.value = 0.002; sinir.release.value = 0.09;
    kulakF = ac.createBiquadFilter(); kulakF.type = 'lowpass'; kulakF.Q.value = 0.5; kulakF.frequency.value = ac.sampleRate / 2; kulakG = ac.createGain(); cinD = ac.createGain(); cinD.gain.value = duzey; cinD.connect(sinir);   // cinD: çınlama boğma süzgecinden geçmez, ses ayarına uyar
    ana.connect(kulakF); kulakF.connect(kulakG); kulakG.connect(sinir); sinir.connect(ac.destination);
    gurultu = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = gurultu.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    yuvaKur();
    if (ac.createPanner) konumDugumu(0, 1, 0);   // tarayıcı HRTF verisini ilk düğümde arkada yükler; ilk atış sessiz kalmasın
    dinleyiciYaz();
    if (ac.state !== 'running') devam();
    hamCoz();
    ortamUygula();
  }
  function devam() { const s = ac.resume(); if (s && s.catch) s.catch(() => {}); }
  function ses(v) { duzey = v; if (ana) { ana.gain.value = v; cinD.gain.value = v; } }
  function hazir() { return ac !== null && ac.state === 'running'; }

  // ---------- kayıtlı seslerin yüklenmesi ----------
  const kayit = {};                   // ad -> { b: tamponlar, son: son çalınan, kazanc, ref, erim }
  let ortamVeri = null, ortamKazanc = 0.5, ortamSure = 0;
  let yukleme = null, hamlar = [];    // hamlar: çözecek bağlam yoksa baslat()'ı bekleyen veriler

  // Kullanıcı tıklamadan AudioContext açılamaz; çözme için çevrimdışı bağlam yeter.
  function cozucu() {
    if (ac) return ac;
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    return OC ? new OC(1, 1, 44100) : null;
  }
  function coz(c, veri) {   // eski tarayıcılar geri çağırma, yeniler söz verir
    return new Promise((tamam, hata) => { const s = c.decodeAudioData(veri, tamam, hata); if (s && s.then) s.then(tamam, hata); });
  }
  function yerlestir(is, tampon) {
    if (is.ad) kayit[is.ad].b.push(tampon);
    else { ortamVeri = tampon; ortamUygula(); }
  }
  function hamCoz() {
    const l = hamlar; hamlar = [];
    for (const h of l) coz(ac, h.veri).then((b) => yerlestir(h.is, b)).catch(() => {});
  }
  async function getir(yol) { const y = await fetch(yol); if (!y.ok) throw new Error(yol + ': ' + y.status); return y; }

  // kok: '/' ile biten klasör adresi. Hiç reddetmez; { yuklenen, toplam, hata: [dosya] } verir. Yüklenmeyen seslerin yerine sentez çalar.
  function yukle(kok, ilerleme) {
    if (!yukleme) yukleme = yukleIc(kok, ilerleme).then((s) => { if (s.hata.length) yukleme = null; return s; });
    return yukleme;
  }
  async function yukleIc(kok, ilerleme) {
    const sonuc = { yuklenen: 0, toplam: 0, hata: [] };
    const bildir = (o) => { if (ilerleme) { try { ilerleme(o); } catch (e) { /* çağıranın hatası yüklemeyi durdurmasın */ } } };
    const isler = [];
    try {
      const liste = await (await getir(kok + 'liste.json')).json();
      for (const ad of Object.keys(liste.sesler)) {
        const s = liste.sesler[ad];
        kayit[ad] = { b: [], son: -1, kazanc: s.kazanc, ref: s.ref, erim: s.erim };
        for (const dosya of s.dosyalar) isler.push({ ad, dosya });
      }
      if (liste.ortam) { ortamKazanc = liste.ortam.kazanc; ortamSure = liste.ortam.sure; isler.push({ ad: null, dosya: liste.ortam.dosya }); }
    } catch (e) { sonuc.hata.push('liste.json'); bildir(1); return sonuc; }
    sonuc.toplam = isler.length;
    let sonraki = 0, biten = 0;
    const isci = async () => {
      while (sonraki < isler.length) {
        const is = isler[sonraki++];
        try {
          const veri = await (await getir(kok + is.dosya)).arrayBuffer(), c = cozucu();
          if (c) yerlestir(is, await coz(c, veri)); else hamlar.push({ is, veri });
          sonuc.yuklenen++;
        } catch (e) { sonuc.hata.push(is.dosya); }
        bildir(++biten / isler.length);
      }
    };
    await Promise.all([isci(), isci(), isci(), isci(), isci(), isci()]);
    return sonuc;
  }

  // ---------- kayıtlı sesi çalma ----------
  function varMi(id) { const k = kayit[id]; return k !== undefined && k.b.length > 0; }

  // id sesinin rastgele bir kaydını (bir öncekinden farklı) y yuvasında çalar. Kayıt yoksa false.
  function kaynak(y, id, guc, hiz, gecikme) {
    if (!varMi(id)) return false;
    const s = kayit[id], n = s.b.length;
    let i = 0;
    if (n > 1) { if (s.son < 0) i = Math.floor(Math.random() * n); else { i = Math.floor(Math.random() * (n - 1)); if (i >= s.son) i++; } }
    s.son = i;
    const k = ac.createBufferSource(), g = ac.createGain();
    k.buffer = s.b[i]; k.playbackRate.value = (hiz || 1) * (0.97 + Math.random() * 0.06);
    g.gain.value = s.kazanc * guc; y.duyulan = Math.max(y.k1 ? y.duyulan : 0, y.guc * s.kazanc * guc);
    k.connect(g); g.connect(y.g);
    sahiplen(k, g, null, y);
    if (!y.k1) y.k1 = k; else y.k2 = k;
    k.start(ac.currentTime + (gecikme || 0));
    return true;
  }

  const ATES_YAKIN = [], ATES_UZAK = [];
  for (let i = 0; i < 6; i++) { ATES_YAKIN.push('ates_' + i + '_yakin'); ATES_UZAK.push('ates_' + i + '_uzak'); }
  const ADIM = { ahsap: 'adim_ahsap' }, DUVAR = { ahsap: 'mermi_ahsap', metal: 'mermi_metal' };
  const DUZ = { zipla: 'zipla', bos: 'bos_tetik', doldu: 'surgu', silah: 'silah_cek', durbun: 'durbun', say: 'arayuz_tik', basla: 'tur_basla', bitti: 'arayuz_onay' };

  // Oyundaki ad -> kayıtlı ses(ler). uzaklik yalnız silah sesinde yakın/uzak karışımı için. Kayıt yoksa false (sentez çalar).
  function kayitli(y, ad, arg, uzaklik) {
    if (DUZ[ad]) return kaynak(y, DUZ[ad], 1);
    switch (ad) {
      case 'ates': {
        const a = ATES_YAKIN[arg], b = ATES_UZAK[arg];
        let x = Math.max(0, Math.min(1, (uzaklik - YAKIN_SINIR) / (UZAK_SINIR - YAKIN_SINIR)));
        x = x * x * (3 - 2 * x);
        if (!varMi(b)) x = 0; else if (!varMi(a)) x = 1;
        let oldu = false;   // eşit güçte geçiş: kareler toplamı 1
        if (x < 0.999) oldu = kaynak(y, a, Math.cos(x * Math.PI / 2));
        if (x > 0.001) oldu = kaynak(y, b, Math.sin(x * Math.PI / 2)) || oldu;
        return oldu;
      }
      case 'adim': return kaynak(y, ADIM[arg] || 'adim_tas', 1);
      case 'duvar': return kaynak(y, DUVAR[arg] || 'mermi_tas', 1);
      case 'inis': return kaynak(y, 'inis', 0.35 + 0.65 * Math.min(1, arg / 320));
      case 'vurus': return kaynak(y, arg ? 'vurus_kafa' : 'vurus_govde', 1);
      case 'aci': return kaynak(y, 'vurus_govde', 0.6 + 0.4 * Math.min(1, arg / 60), 0.85);   // mermi yedin: daha kalın
      case 'bicak': {   // 0: boşa savurma, 1: ete, 2: duvara
        const son = arg === 1 ? 'bicak_et' : arg === 2 ? 'bicak_duvar' : null;
        if (!varMi('bicak_savur') || (son && !varMi(son))) return false;
        kaynak(y, 'bicak_savur', 1); if (son) kaynak(y, son, 1, 1, 0.05);
        return true;
      }
      case 'doldur':
        if (!varMi('sarjor_cikar') || !varMi('sarjor_tak')) return false;
        kaynak(y, 'sarjor_cikar', 1); kaynak(y, 'sarjor_tak', 1, 1, TAK_GECIKME);
        return true;
      case 'tur': return kaynak(y, arg ? 'tur_kazan' : 'tur_kayip', 1);
      default: return kaynak(y, ad, 1);   // liste.json'daki ad doğrudan verilmiş (ya da kaydı olmayan ses: olum)
    }
  }

  // Doldurma sesinin ikinci yarısı 1.1 sn sonra gelir; silah değişirse iptal edilir. [0] biz, [1] rakip.
  const dolum = [null, null], dolumNo = [0, 0];
  function cal(y, ad, arg, uzaklik, kim) {
    if ((ad === 'inis' || ad === 'aci' || ad === 'sek') && !(arg >= 0)) arg = 0;   // hız/hasar verilmediyse en hafifi
    try {
      if (!kayitli(y, ad, arg, uzaklik) && S[ad]) { cikis = y.g; cikisYuva = y; S[ad](arg); }
    } finally {
      cikis = null; cikisYuva = null;
      if (y.kalan === 0) birak(y);   // hiçbir şey çalınamadı
    }
    if (ad === 'doldur' && y.dolu) { dolum[kim] = y; dolumNo[kim] = y.no; }
  }
  function dolumIptal(kim) { const y = dolum[kim]; if (y && y.no === dolumNo[kim]) sustur(y); dolum[kim] = null; }

  // ---------- dinleyici ve dünyadaki sesler ----------
  // Eksen eşlemesi (oyun -> ses): ses x = oyun x (doğu), ses y = oyun z (yukarı), ses z = -oyun y (güney).
  // Saf dönmedir (ayna yok), sağ-sol korunur. Konum, bakış ve yukarı yönü hep aynı eşlemeden geçer.
  const D = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };   // oyun ekseninde
  function dinleyici(goz, yawDerece, pitchDerece) {
    D.x = goz[0]; D.y = goz[1]; D.z = goz[2]; D.yaw = yawDerece * DER; D.pitch = pitchDerece * DER;
    if (ac) dinleyiciYaz();
  }
  function dinleyiciYaz() {
    const l = ac.listener;
    if (!l) return;
    const cy = Math.cos(D.yaw), sy = Math.sin(D.yaw), cp = Math.cos(D.pitch), sp = Math.sin(D.pitch);
    // oyun ekseninde: ileri = (cy cp, sy cp, sp), yukarı = (-cy sp, -sy sp, cp)
    if (l.positionX) {
      l.positionX.value = D.x; l.positionY.value = D.z; l.positionZ.value = -D.y;
      l.forwardX.value = cy * cp; l.forwardY.value = sp; l.forwardZ.value = -sy * cp;
      l.upX.value = -cy * sp; l.upY.value = cp; l.upZ.value = sy * sp;
    } else if (l.setPosition) {   // Firefox
      l.setPosition(D.x, D.z, -D.y); l.setOrientation(cy * cp, sp, -sy * cp, -cy * sp, cp, sy * sp);
    }
  }
  // Her sese yeni düğüm: kullanılmış HRTF düğümü eski yönünden yenisine kayarak geçer, atışın ilk anı yanlış yönden duyulurdu.
  function konumDugumu(x, y, z) {
    const p = ac.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.rolloffFactor = 0;   // uzaklık kaybını azalma() hesaplar
    if (p.positionX) { p.positionX.value = x; p.positionY.value = z; p.positionZ.value = -y; } else p.setPosition(x, z, -y);
    return p;
  }

  // Liste yüklenmeden önceki değerler: ad -> [ref, erim]
  const MENZIL = { ates: [300, 6000], adim: [120, 1100], zipla: [110, 700], inis: [130, 1000], duvar: [150, 1400], vurus: [150, 1200], bicak: [110, 700], doldur: [100, 700], doldu: [100, 700], silah: [90, 500], bos: [90, 500], pim: [80, 450], firlat: [110, 700], sek: [170, 1300], patla: [260, 7000] };
  const MENZIL_YOK = [150, 1200];
  // liste.json adlarının kaydı yüklenmediyse çalacak sentez sesi: ad -> [eski ad, arg]
  const ESKI = {
    adim_tas: ['adim'], adim_ahsap: ['adim', 'ahsap'], mermi_tas: ['duvar'], mermi_ahsap: ['duvar', 'ahsap'], mermi_metal: ['duvar', 'metal'],
    vurus_govde: ['vurus', false], vurus_kafa: ['vurus', true], bicak_savur: ['bicak', 0], bicak_et: ['bicak', 1], bicak_duvar: ['bicak', 2],
    sarjor_cikar: ['doldur'], sarjor_tak: ['doldu'], surgu: ['doldu'], silah_cek: ['silah'], bos_tetik: ['bos'],
    arayuz_tik: ['say'], arayuz_onay: ['bitti'], tur_basla: ['basla'], tur_kazan: ['tur', true], tur_kayip: ['tur', false]
  };
  function temsil(ad, arg) {   // uzaklık değerleri okunacak kayıt
    switch (ad) {
      case 'ates': return ATES_YAKIN[arg];
      case 'adim': return ADIM[arg] || 'adim_tas';
      case 'duvar': return DUVAR[arg] || 'mermi_tas';
      case 'vurus': return arg ? 'vurus_kafa' : 'vurus_govde';
      case 'bicak': return arg === 1 ? 'bicak_et' : arg === 2 ? 'bicak_duvar' : 'bicak_savur';
      case 'doldur': return 'sarjor_cikar';
      default: return DUZ[ad] || ad;
    }
  }
  // ref'e kadar tam güç, sonra her katında azalır; erimin son %40'ında sıfıra iner
  function azalma(d, ref, erim) {
    return ref / (ref + 0.5 * Math.max(0, d - ref)) * Math.max(0, Math.min(1, (erim - d) / (0.4 * erim)));
  }

  // Dünyadaki ses. ad: eski ad (ates, adim, duvar, ...) ya da liste.json adı; yer: [x, y, z].
  // secenek: silah (0..5), kafa, tur (bıçak; patlamada 'parca' | 'isik' | 'duman'), hiz (iniş, bomba sekmesi), yuzey ('tas' | 'ahsap' | 'metal'), engelli (arada duvar var), guc (kazanç çarpanı)
  function yerde(ad, yer, secenek) {
    if (!hazir() || !yer) return;
    try {
      let arg;
      if (secenek) arg = ad === 'ates' ? secenek.silah : ad === 'vurus' ? secenek.kafa : ad === 'bicak' || ad === 'patla' ? secenek.tur : ad === 'inis' || ad === 'sek' ? secenek.hiz : ad === 'adim' || ad === 'duvar' ? secenek.yuzey : undefined;
      if (ad.startsWith('ates')) {   // 'ates', 'ates_3', 'ates_3_yakin' aynı yoldan geçer
        const s = secenek ? secenek.silah : undefined;
        arg = s !== undefined ? s : ad.length > 5 ? +ad[5] : 0; ad = 'ates';
      } else if (ESKI[ad] && !varMi(ad)) { arg = ESKI[ad][1]; ad = ESKI[ad][0]; }
      if (ad === 'silah' || ad === 'silah_cek') dolumIptal(1);
      const d = Math.hypot(yer[0] - D.x, yer[1] - D.y, yer[2] - D.z), k = kayit[temsil(ad, arg)], m = MENZIL[ad] || MENZIL_YOK;
      const engelli = !!(secenek && secenek.engelli), carpan = secenek && secenek.guc !== undefined ? secenek.guc : 1;
      const guc = azalma(d, k ? k.ref : m[0], k ? k.erim : m[1]) * carpan * (ad === 'ates' ? RAKIP_ATES : 1) * (engelli ? (ad === 'patla' ? 0.75 : 0.55) : 1);
      if (!(guc > 0.004)) return;
      let kesim = Math.max(900, 18000 * Math.exp(-d / 1200));   // hava tizleri yutar
      if (engelli) kesim = Math.min(ad === 'patla' ? 1500 : 900, kesim);
      const p = d >= 1 && ac.createPanner ? konumDugumu(yer[0], yer[1], yer[2]) : null;   // dinleyicinin tam üstünde yön yoktur
      cal(yuvaAl(guc, kesim, p), ad, arg, d, 1);
    } catch (e) { /* ses çalınamadıysa oyun sürsün */ }
  }

  // Eski yol: sağ-sol dengesi (pan: -1 sol .. 1 sağ), güç (0..1) ve boğukluk (duvar arkası) çağırandan gelir.
  function uzak(ad, arg, pan, guc, bogu) {
    if (!hazir() || !S[ad] || !(guc > 0.004)) return;
    try {
      let p = null;
      if (ac.createStereoPanner) { p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); }
      if (ad === 'silah') dolumIptal(1);
      cal(yuvaAl(Math.min(1, guc), bogu ? 850 : 0, p), ad, arg, 0, 1);
    } catch (e) { /* ses çalınamadıysa oyun sürsün */ }
  }

  // ---------- ortam sesi ----------
  let ortamIstek = false, ortamK = null, ortamG = null;
  function ortam(acik) { ortamIstek = !!acik; ortamUygula(); }   // istek saklanır; ses hazır olunca başlar
  function ortamUygula() {
    if (!ac) return;
    try {
      const t = ac.currentTime;
      if (ortamIstek && !ortamK && ortamVeri) {
        const k = ac.createBufferSource(), g = ac.createGain();
        k.buffer = ortamVeri; k.loop = true; k.loopStart = 0; k.loopEnd = Math.min(ortamSure || ortamVeri.duration, ortamVeri.duration);
        g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(ortamKazanc, t + 3);
        k.connect(g); g.connect(ana);
        k.onended = () => { k.disconnect(); g.disconnect(); };
        k.start(t); ortamK = k; ortamG = g;
      } else if (!ortamIstek && ortamK) {
        ortamG.gain.cancelScheduledValues(t); ortamG.gain.setValueAtTime(Math.min(ortamKazanc, ortamG.gain.value), t); ortamG.gain.linearRampToValueAtTime(0, t + 2);
        ortamK.stop(t + 2.05); ortamK = ortamG = null;
      }
    } catch (e) { /* ortam sesi olmadan da oynanır */ }
  }

  // ---------- sentez (kayıt yüklenmediyse) ----------
  // gürültü parçası: süzgeçten geçirilmiş, kısa zarf
  function hisirti(t, sure, tip, f0, f1, q, guc, hiz) {
    const k = ac.createBufferSource(); k.buffer = gurultu; k.playbackRate.value = hiz || 1; if (sure > 0.4) k.loop = true;   // gürültü bir saniyeliktir: uzun kuyrukta başa sarar
    const s = ac.createBiquadFilter(); s.type = tip; s.Q.value = q; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + sure);
    const g = ac.createGain(); g.gain.setValueAtTime(guc, t); g.gain.exponentialRampToValueAtTime(0.0008, t + sure);
    k.connect(s); s.connect(g); g.connect(cikis); sahiplen(k, g, s, cikisYuva); k.start(t, Math.random() * 0.5, sure + 0.02); if (k.loop) k.stop(t + sure + 0.03);   // başa saran ses kendiliğinden bitmez
  }
  // dalga parçası: frekansı kayan kısa ton
  function ton(t, sure, tip, f0, f1, guc) {
    const o = ac.createOscillator(); o.type = tip; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + sure);
    const g = ac.createGain(); g.gain.setValueAtTime(guc, t); g.gain.exponentialRampToValueAtTime(0.0008, t + sure);
    o.connect(g); g.connect(cikis); sahiplen(o, g, null, cikisYuva); o.start(t); o.stop(t + sure + 0.02);
  }

  // ---- meydanın sesi: davul ve saz ----
  // Davulun iki yüzü: tokmak 'düm' (kalın deri), çubuk 'tek' (ince deri).
  function dum(t, g) { ton(t, 0.34, 'sine', 118, 50, 0.95 * g); ton(t, 0.12, 'sine', 196, 92, 0.36 * g); hisirti(t, 0.045, 'lowpass', 900, 200, 0.6, 0.5 * g, 0.8); }
  function tek(t, g) { hisirti(t, 0.045, 'bandpass', 2500, 1500, 1.3, 0.55 * g, 1); ton(t, 0.07, 'triangle', 430, 330, 0.2 * g); }
  // Saz teli: çekilmiş tel (Karplus-Strong) bir kez hesaplanır, öbür notalar aynı kaydın hızı değiştirilerek çalınır. İki tel birden: biri biraz akortsuz, bağlamanın çift teli gibi.
  let telT = null; const TEL_F = 220;
  function telKur() {
    const sr = ac.sampleRate, n = Math.floor(sr * 1.5), N = Math.round(sr / TEL_F), b = ac.createBuffer(1, n, sr), y = b.getChannelData(0); let r = 12345, once = 0, en = 0;
    for (let i = 0; i < N; i++) { r = (Math.imul(r, 1103515245) + 12345) >>> 0; const x = (r >>> 16) / 32768 - 1; once = once * 0.35 + x * 0.65; y[i] = once * (i < N * 0.16 ? 1.5 : 0.85); }   // mızrap: başı sert gürültü
    for (let i = N; i < n; i++) y[i] = (y[i - N] * 0.55 + (i > N ? y[i - N - 1] : 0) * 0.45) * 0.9965;
    for (let i = 0; i < n; i++) en = Math.max(en, Math.abs(y[i])); for (let i = 0; i < n; i++) y[i] *= (i > n - 2000 ? (n - i) / 2000 : 1) / (en || 1); telT = b;
  }
  function tel(t, f, g, sure) {
    if (!telT) telKur();
    for (const [a, p] of [[1, 1], [1.0035, 0.7]]) { const k = ac.createBufferSource(); k.buffer = telT; k.playbackRate.value = f / TEL_F * a; const z = ac.createGain(), s = sure || 0.9; z.gain.setValueAtTime(g * p, t); z.gain.setValueAtTime(g * p, t + s * 0.5); z.gain.exponentialRampToValueAtTime(0.0008, t + s); k.connect(z); z.connect(cikis); sahiplen(k, z, null, cikisYuva); k.start(t); k.stop(t + s + 0.02); }
  }
  // Hicaz dizisi (re): 0 re, 1 mi bemol, 2 fa diyez, 3 sol, 4 la, 5 si bemol, 6 do, 7 tiz re …
  const PERDE = [293.66, 311.13, 369.99, 392, 440, 466.16, 523.25, 587.33, 622.25, 739.99, 783.99, 880], ezgi = (t, L, g) => { for (const [an, p, s] of L) tel(t + an, PERDE[p], g, s); };

  const S = {
    // Meydanın olayları. indirdim(n): ölmeden kaçıncı kişi (her biri bir perde yukarı) · madalya(buyuk) · yildiz(i) · odul: yeni kaplama · mac(kazandi): maç sonu
    indirdim(n) { const t = ac.currentTime; dum(t, 0.62); tel(t + 0.02, PERDE[[2, 4, 7, 9, 11][Math.min(4, Math.max(0, (n || 1) - 1))]], 0.2, 0.55); },
    madalya(buyuk) { const t = ac.currentTime + 0.14; tek(t, 0.5); if (buyuk) { tek(t + 0.09, 0.6); dum(t + 0.18, 0.6); } },
    yildiz(i) { const t = ac.currentTime; tek(t, 0.6); tel(t, PERDE[[7, 9, 11][Math.min(2, i || 0)]], 0.3, 1); },
    odul() { const t = ac.currentTime; ezgi(t, [[0, 0, 0.6], [0.09, 2, 0.6], [0.18, 4, 0.6], [0.27, 7, 0.8], [0.4, 9, 1.4]], 0.26); for (let i = 0; i < 4; i++) tek(t + i * 0.09, 0.3 + i * 0.08); dum(t + 0.4, 0.7); },
    mac(kazandi) {
      const t = ac.currentTime;
      if (kazandi) { ezgi(t, [[0, 0, 0.5], [0.16, 2, 0.5], [0.32, 3, 0.5], [0.48, 4, 0.7], [0.8, 5, 0.4], [0.96, 4, 0.4], [1.12, 3, 0.4], [1.28, 4, 0.6], [1.6, 7, 1.7]], 0.3); for (const [a, d, g] of [[0, 1, 0.8], [0.32, 0, 0.5], [0.48, 1, 0.7], [0.8, 0, 0.5], [0.96, 0, 0.5], [1.12, 1, 0.8], [1.44, 0, 0.6], [1.6, 1, 1]]) (d ? dum : tek)(t + a, g); }
      else { ezgi(t, [[0, 4, 0.6], [0.26, 3, 0.6], [0.52, 2, 0.6], [0.78, 1, 0.7], [1.1, 0, 1.5]], 0.24); dum(t, 0.5); dum(t + 1.1, 0.7); }
    },
    ates(no) {
      const t = ac.currentTime, r = 0.94 + Math.random() * 0.12;
      if (no === 0) { hisirti(t, 0.16, 'bandpass', 1900 * r, 260, 0.7, 0.5, r); ton(t, 0.13, 'sine', 170 * r, 46, 0.42); hisirti(t, 0.03, 'highpass', 5200, 3000, 0.5, 0.16, 1); }
      else if (no === 2) { hisirti(t, 0.34, 'bandpass', 950 * r, 110, 0.6, 0.75, r * 0.7); ton(t, 0.3, 'sine', 105 * r, 30, 0.7); hisirti(t, 0.05, 'highpass', 3600, 2000, 0.5, 0.22, 1); hisirti(t + 0.07, 0.5, 'lowpass', 700, 140, 0.4, 0.18, 0.6); }   // Kartal: derin, uzun kuyruklu
      else if (no === 3) { hisirti(t, 0.1, 'bandpass', 2500 * r, 480, 0.8, 0.42, r * 1.1); ton(t, 0.08, 'sine', 230 * r, 70, 0.3); hisirti(t, 0.022, 'highpass', 6000, 3600, 0.5, 0.14, 1); }   // Arı: kısa, tiz
      else if (no === 4) { hisirti(t, 0.13, 'bandpass', 2300 * r, 340, 0.75, 0.46, r * 1.05); ton(t, 0.11, 'sine', 200 * r, 55, 0.36); hisirti(t, 0.028, 'highpass', 5600, 3200, 0.5, 0.16, 1); }   // Mızrak: Balyoz'dan ince ve kuru
      else if (no === 5) { hisirti(t, 0.09, 'lowpass', 1500 * r, 420, 0.7, 0.26, r * 0.9); ton(t, 0.06, 'sine', 150 * r, 70, 0.14); hisirti(t, 0.02, 'bandpass', 3400, 2400, 2.5, 0.1, 1); }   // İğne: susturuculu, boğuk ve kısa
      else { hisirti(t, 0.2, 'bandpass', 1300 * r, 180, 0.8, 0.55, r * 0.85); ton(t, 0.17, 'sine', 130 * r, 38, 0.5); hisirti(t, 0.035, 'highpass', 4200, 2600, 0.5, 0.18, 1); }
    },
    adim() { const t = ac.currentTime; hisirti(t, 0.07, 'lowpass', 620 + Math.random() * 200, 180, 0.6, 0.16, 0.7 + Math.random() * 0.3); },
    zipla() { const t = ac.currentTime; hisirti(t, 0.06, 'lowpass', 500, 220, 0.5, 0.1, 0.8); },
    inis(g) { const t = ac.currentTime, k = Math.min(1, g / 320); hisirti(t, 0.1, 'lowpass', 420, 110, 0.6, 0.12 + 0.2 * k, 0.6); ton(t, 0.09, 'sine', 95, 45, 0.18 * k); },
    vurus(kafa) {
      const t = ac.currentTime;
      if (kafa) { ton(t, 0.1, 'triangle', 2100, 1450, 0.42); ton(t, 0.16, 'sine', 3150, 2900, 0.16); hisirti(t, 0.03, 'highpass', 6000, 4000, 0.5, 0.25, 1); }
      else { ton(t, 0.07, 'sine', 240, 120, 0.42); hisirti(t, 0.05, 'lowpass', 900, 300, 0.6, 0.3, 0.9); }
    },
    olum() { const t = ac.currentTime; ton(t + 0.03, 0.22, 'triangle', 520, 170, 0.22); },
    duvar() { const t = ac.currentTime; hisirti(t, 0.04, 'bandpass', 2600 + Math.random() * 900, 1200, 1.2, 0.07, 1); },
    bicak(tur) {   // 0: boşa savurma, 1: ete, 2: duvara
      const t = ac.currentTime;
      hisirti(t, 0.11, 'bandpass', 900, 3400, 1.1, 0.16, 1.3);
      if (tur === 1) { ton(t + 0.05, 0.08, 'sine', 190, 80, 0.36); hisirti(t + 0.05, 0.06, 'lowpass', 1100, 300, 0.7, 0.3, 0.8); }
      else if (tur === 2) { hisirti(t + 0.05, 0.05, 'bandpass', 3600, 2200, 3, 0.22, 1); ton(t + 0.05, 0.05, 'triangle', 1900, 1500, 0.1); }
    },
    bos() { const t = ac.currentTime; hisirti(t, 0.025, 'highpass', 3000, 2000, 1, 0.3, 1); },
    doldur() { const t = ac.currentTime; hisirti(t, 0.04, 'bandpass', 1800, 900, 2, 0.3, 1); hisirti(t + 0.28, 0.05, 'bandpass', 1200, 700, 2, 0.28, 0.9); },
    doldu() { const t = ac.currentTime; hisirti(t, 0.035, 'bandpass', 2400, 1500, 2.5, 0.35, 1); hisirti(t + 0.09, 0.03, 'bandpass', 3200, 2200, 3, 0.3, 1); },
    silah() { const t = ac.currentTime; hisirti(t, 0.09, 'bandpass', 900, 2200, 1.2, 0.16, 1); },
    incele() { const t = ac.currentTime; hisirti(t, 0.15, 'bandpass', 600, 1500, 0.8, 0.07, 1); hisirti(t + 0.11, 0.05, 'bandpass', 2000, 1300, 2, 0.05, 1); },   // silah elde çevrilirken kumaş hışırtısı ve hafif tıkırtı (kısık)
    // Kelebek bıçak elde çevrilirken: 'ac' sap ya da namlu açılıp durdurucuya vurur (tiz tık), 'kap' kapanıp vurur (tok tık), 'savur' havaya atılır, 'tut' ele düşer
    kelebek(ad) {
      const t = ac.currentTime, r = 0.94 + Math.random() * 0.12;
      if (ad === 'ac') { hisirti(t, 0.016, 'highpass', 5600, 3800, 0.7, 0.15, 1); ton(t, 0.055, 'triangle', 3100 * r, 3060 * r, 0.055); ton(t, 0.045, 'sine', 4700 * r, 4640 * r, 0.035); ton(t, 0.028, 'sine', 960, 520, 0.06); }
      else if (ad === 'kap') { hisirti(t, 0.02, 'bandpass', 2400 * r, 1400, 1.4, 0.22, 1); ton(t, 0.05, 'triangle', 900 * r, 860 * r, 0.09); ton(t, 0.03, 'triangle', 1850 * r, 1790 * r, 0.05); ton(t, 0.035, 'sine', 380, 210, 0.1); }
      else if (ad === 'es') hisirti(t, 0.12, 'bandpass', 900 * r, 2400 * r, 1.1, 0.045, 1);
      else if (ad === 'savur') hisirti(t, 0.17, 'bandpass', 650, 2600, 1, 0.08, 1.1);
      else { hisirti(t, 0.05, 'lowpass', 950, 300, 0.6, 0.18, 0.8); hisirti(t, 0.02, 'bandpass', 2900 * r, 1700, 1.4, 0.14, 1); ton(t, 0.045, 'triangle', 2150 * r, 2060 * r, 0.05); }
    },
    bitti() { const t = ac.currentTime; tel(t, PERDE[4], 0.26, 0.6); tel(t + 0.16, PERDE[7], 0.28, 1); dum(t + 0.16, 0.5); },   // ders sonu
    aci(g) { const t = ac.currentTime, k = 0.5 + 0.5 * Math.min(1, g / 60); ton(t, 0.12, 'sine', 150, 60, 0.5 * k); hisirti(t, 0.07, 'lowpass', 700, 200, 0.7, 0.4 * k, 0.8); ton(t + 0.02, 0.25, 'sine', 2600, 2400, 0.05 * k); },   // mermi yedin
    pim() { const t = ac.currentTime; hisirti(t, 0.03, 'bandpass', 3600, 2600, 3, 0.26, 1); ton(t + 0.01, 0.05, 'triangle', 4300, 3900, 0.07); hisirti(t + 0.13, 0.025, 'bandpass', 5200, 4200, 4, 0.2, 1); ton(t + 0.13, 0.11, 'sine', 5400, 5250, 0.05); },   // halka çekilir, pim çıkar
    firlat() { const t = ac.currentTime; hisirti(t, 0.2, 'bandpass', 420, 1700, 0.9, 0.26, 0.9); hisirti(t + 0.03, 0.03, 'bandpass', 3000, 2200, 3, 0.12, 1); },
    sek(hiz) {   // metal gövdenin sekmesi: çarpma hızıyla güçlenir
      const t = ac.currentTime, k = 0.25 + 0.75 * Math.min(1, hiz / 420), r = 0.92 + Math.random() * 0.16;
      hisirti(t, 0.02, 'bandpass', 3200 * r, 1800, 1.5, 0.4 * k, 1); ton(t, 0.09, 'triangle', 1850 * r, 1780 * r, 0.16 * k); ton(t, 0.06, 'sine', 3120 * r, 3050 * r, 0.09 * k); ton(t, 0.05, 'sine', 260, 120, 0.3 * k);
    },
    patla(tur) {
      const t = ac.currentTime, r = 0.95 + Math.random() * 0.1;
      if (tur === 'duman') { hisirti(t, 0.12, 'bandpass', 1100, 320, 0.8, 0.5, 0.9); ton(t, 0.1, 'sine', 170, 70, 0.4); hisirti(t + 0.05, 2.6, 'bandpass', 5200, 3000, 0.6, 0.3, 1); hisirti(t + 0.05, 1.4, 'highpass', 2600, 1800, 0.5, 0.1, 0.8); }   // tapa atar, gaz tıslar
      else if (tur === 'isik') { hisirti(t, 0.03, 'highpass', 5200, 3000, 0.5, 1, 1); hisirti(t, 0.26, 'bandpass', 2700 * r, 330, 0.6, 1.25, r); ton(t, 0.24, 'sine', 150 * r, 44, 0.9); hisirti(t + 0.09, 0.6, 'lowpass', 1300, 220, 0.4, 0.3, 0.7); }   // kısa, çok sert çatırtı
      else { hisirti(t, 0.025, 'highpass', 4200, 2400, 0.5, 0.8, 1); hisirti(t, 0.85, 'lowpass', 2300 * r, 85, 0.5, 1.5, 0.75 * r); ton(t, 0.6, 'sine', 92 * r, 26, 1.3); hisirti(t + 0.11, 0.7, 'lowpass', 900, 130, 0.4, 0.5, 0.6); hisirti(t + 0.24, 1.5, 'bandpass', 520, 170, 0.5, 0.22, 0.7); for (let i = 0; i < 5; i++) hisirti(t + 0.35 + Math.random() * 0.8, 0.03, 'bandpass', 2200 + Math.random() * 2200, 1400, 2, 0.07, 1); }   // gövdeli patlama, duvarlardan dönüş, düşen parçalar
    },
    durbun() { const t = ac.currentTime; hisirti(t, 0.03, 'bandpass', 2600, 1800, 3, 0.2, 1); },
    say() { tek(ac.currentTime, 0.5); },                                                        // tur başı geri sayımı
    basla() { const t = ac.currentTime; dum(t, 0.95); tek(t + 0.11, 0.5); },
    tur(kazandi) { const t = ac.currentTime + 0.12; if (kazandi) { ezgi(t, [[0, 4, 0.35], [0.09, 5, 0.35], [0.18, 4, 0.35], [0.3, 7, 1]], 0.26); dum(t, 0.5); dum(t + 0.3, 0.7); } else { ezgi(t, [[0, 3, 0.4], [0.13, 2, 0.4], [0.26, 1, 0.5], [0.42, 0, 1]], 0.2); dum(t + 0.42, 0.45); } }
  };

  // Kulak çınlaması: yakındaki patlamadan sonra ince bir ses; o sürede çevre boğuk ve kısıktır, sonuna doğru açılır. sn: süre.
  // Çınlama atış seslerinin epey altında tutulur (ölçüldü: en gür 0,4 saniyesi kendi tüfeğinden 9 dB kısık): saf tiz ses kulaklıkta çabuk rahatsız eder.
  const CIN = 0.021;
  let cinSon = 0, cinZ = null;   // sürmekte olan çınlamanın biteceği an ve ses düğümü
  function cinla(sn) {
    if (!hazir() || !(sn > 0.15)) return;
    try {
      const t = ac.currentTime, k = Math.min(1, sn / 3), b = t + sn, ust = ac.sampleRate / 2, f = kulakF.frequency, g = kulakG.gain;
      if (b <= cinSon) return;   // daha uzunu sürüyor: kısa olan onu erken bitirmesin
      cinSondur(0.06); cinSon = b;
      f.cancelScheduledValues(t); f.setValueAtTime(420 + 3200 * (1 - k), t); f.setValueAtTime(420 + 3200 * (1 - k), t + sn * 0.3); f.exponentialRampToValueAtTime(ust, b);
      g.cancelScheduledValues(t); g.setValueAtTime(1 - 0.6 * k, t); g.setValueAtTime(1 - 0.6 * k, t + sn * 0.3); g.linearRampToValueAtTime(1, b);
      const z = ac.createGain(); z.gain.value = 0.0001;   // başlangıç değeri 1'dir: aynı karede susturulursa oradan kısılmasın (kulağı acıtan bir öttürme olurdu)
      z.gain.setValueAtTime(0.0001, t); z.gain.linearRampToValueAtTime(CIN * (0.35 + 0.65 * k), t + 0.05); z.gain.exponentialRampToValueAtTime(CIN * 0.004, b); z.connect(cinD); cinZ = { z, o: [] };
      for (const h of [3140, 3162]) { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = h; o.connect(z); o.start(t); o.stop(b + 0.05); cinZ.o.push(o); o.onended = () => { o.disconnect(); if (h === 3162) z.disconnect(); }; }
    } catch (e) { /* çınlama olmadan da oynanır */ }
  }
  function cinSondur(sn) {   // çalan çınlama sesini kısa kısılmayla bitirir
    if (!cinZ) return;
    const t = ac.currentTime, z = cinZ; cinZ = null; if (t >= cinSon) return;
    z.z.gain.cancelScheduledValues(t); z.z.gain.setValueAtTime(Math.min(CIN, z.z.gain.value), t); z.z.gain.linearRampToValueAtTime(0, t + sn);
    for (const o of z.o) o.stop(t + sn + 0.01);
  }
  // Çınlama ve boğukluk hemen biter: ölünce, tur başında, kip değişince.
  function cinDur() {
    if (!ac || !cinSon) return;
    try {
      const t = ac.currentTime, f = kulakF.frequency, g = kulakG.gain; if (t < cinSon) { cinSondur(0.12); f.cancelScheduledValues(t); f.setValueAtTime(Math.max(200, f.value), t); f.exponentialRampToValueAtTime(ac.sampleRate / 2, t + 0.15); g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(1, t + 0.15); }
      cinSon = 0;
    } catch (e) { /* ses olmadan da oynanır */ }
  }

  // Kendi seslerimiz: konumsuz, tam güçte.
  const disa = {};
  for (const ad of Object.keys(S)) {
    disa[ad] = (arg) => {
      if (!hazir()) return;
      try { if (ad === 'silah') dolumIptal(0); cal(yuvaAl(1, 0, null), ad, arg, 0, 0); } catch (e) { /* ses çalınamadıysa oyun sürsün */ }
    };
  }
  window.SES = Object.assign(disa, { baslat, ses, uzak, yukle, dinleyici, yerde, ortam, cinla, cinDur });
})();
