// Meydan: aktarma. İki tarayıcı doğrudan bağlanamıyorsa (ağları buna izin vermiyorsa) oyun verisi buluşma aracısı üstünden, uçtan uca şifreli taşınır.
//   AKTARMA.ac({ kod, rol, ben, karsi, adresler, WS, saat, acildi(), oyun(tampon), kontrol(nesne), veda() }) → aktarma
//        rol: 'ev' | 'konuk'.  ben, karsi: iki tarafın bu oturumdaki kimliği (buluşmada öğrenilir). Başka oturumdan kalan ya da kopyalanan çerçeve çözülmez.
//   aktarma.oyun(tampon)     oyun paketi. ARALIK içinde gelenler tek iletide birleştirilir: aracı saniyede az sayıda iletiyi düzenli taşır (2026-12-31 ölçümü: 40/sn × 600 bayt)
//   aktarma.kontrol(nesne)   sıralı ve güvenilir (karşı onaylayana dek yinelenir)
//   sec.ses()                karşıdan geçerli her çerçevede çağrılır (boş nabız dahil)
//   aktarma.vedaEt()         eşzamanlıdır (hazır şifreli çerçeve): sayfa kapanırken de çıkar
//   aktarma.rtt()            ms ya da null      aktarma.atilan      aktarma.kapat()
// Çerçeve = 12 bayt IV + AES-GCM( no, kontrol onayı, gönderenin saati, karşının saatinin yankısı, parçalar ). İki yönün konusu ayrıdır.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('./bulus.js'));
  else kok.AKTARMA = kur(kok.BULUS);
})(typeof self !== 'undefined' ? self : this, function (BULUS) {
  'use strict';

  // Yalnız oyun hızını kaldıran aracılar. broker.emqx.io istemci başına saniyede 10 iletiyle sınırlı (ölçüldü): buluşmaya yeter, oyuna yetmez.
  const ADRESLER = ['wss://broker.hivemq.com:8884/mqtt'];
  const ARALIK = 25;          // ms: iki oyun iletisi arası (saniyede en çok 40)
  const NABIZ = 250;          // ms: açılana dek yoklama, sonra kontrol yinelemesi; açıkken boş nabız iki turda bir
  const YINELE = 400;         // ms: onaylanmayan kontrol iletisi bu kadar + gidiş dönüş sonra yeniden yollanır
  const YIGILMA = 6000;       // bayt: soket bu kadar birikmişse oyun paketi atılır (eski veriyi geç yollamaktansa kaybetmek iyidir)
  const BAS = 25, PENCERE = 1024, VEDA_NO = 0xFFFFFFFF;
  const yazi = new TextEncoder(), oku = new TextDecoder();

  function ac(sec) {
    const saat = sec.saat || (() => performance.now()), ev = sec.rol === 'ev', WS = sec.WS || WebSocket;
    const ek = (kim, kime) => yazi.encode('meydan-aktarma|' + kim + '>' + kime), ekGiden = ek(sec.ben, sec.karsi), ekGelen = ek(sec.karsi, sec.ben);
    let anahtar = null, aracilar = [], kapali = false, acik = false, tik = 0, tur = 0, no = 0, sonOyun = -1e9, sonGiden = -1e9, zaman = 0, bekleyen = [], isci = null;
    let karsiT = 0, karsiTz = 0, rtt = null, enYeni = 0, gidenSira = Promise.resolve(), gelenSira = Promise.resolve(), vedaHazir = null, veda = false;
    let kNo = 0, kAl = 0, kGiden = [], konuAl = '', konuYolla = ''; const gorulen = new Set(), kGelen = new Map();   // kGiden: onay bekleyen kontrol iletileri { no, b, z }

    const a = { atilan: 0, giden: 0, gelen: 0, bozuk: 0, rtt: () => rtt, acikMi: () => acik };

    function cerceve(parcalar, buNo) {
      let n = BAS; for (const p of parcalar) n += 3 + (p.tur === 1 ? 4 : 0) + p.b.length;
      const c = new Uint8Array(n), v = new DataView(c.buffer), z = saat(); let i = BAS;
      c[0] = 1; v.setUint32(1, buNo); v.setUint32(5, kAl); v.setFloat64(9, z); v.setFloat64(17, karsiT ? karsiT + (z - karsiTz) : 0);
      for (const p of parcalar) { c[i] = p.tur; v.setUint16(i + 1, p.b.length); i += 3; if (p.tur === 1) { v.setUint32(i, p.no); i += 4; } c.set(p.b, i); i += p.b.length; }
      return c;
    }
    async function sifrele(duz) {
      const iv = crypto.getRandomValues(new Uint8Array(12)), s = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: ekGiden }, anahtar, duz)), c = new Uint8Array(12 + s.length);
      c.set(iv); c.set(s, 12); return c;
    }
    const dagit = c => { let n = 0; for (const x of aracilar) if (x.yolla(c, konuYolla)) n++; return n; };
    function yolla(parcalar) {   // sıra korunur
      if (kapali || !anahtar) return;
      const c = cerceve(parcalar, ++no); a.giden++; sonGiden = saat();
      gidenSira = gidenSira.then(() => sifrele(c)).then(s => { if (!kapali) dagit(s); }).catch(() => { /* kapanıyor */ });
    }
    const kontrolAl = z => {   // yollanacak kontrol parçaları: yeni ya da yinelenme zamanı gelmiş
      const c = []; let boy = 0;
      for (const k of kGiden) { if (z - k.z < YINELE + (rtt || 0)) continue; if (boy && boy + k.b.length > 16000) break; k.z = z; boy += k.b.length; c.push({ tur: 1, no: k.no, b: k.b }); }
      return c;
    };
    function bosalt() {
      clearTimeout(zaman); zaman = 0; if (kapali) return;
      const z = saat(); let p = bekleyen; bekleyen = []; sonOyun = z;
      if (p.length && aracilar.length && Math.min(...aracilar.map(x => x.birikme())) > YIGILMA) { a.atilan += p.length; p = []; }
      const k = kontrolAl(z); if (p.length || k.length) yolla([...k, ...p.map(b => ({ tur: 0, b }))]);
    }
    a.oyun = t => {
      if (kapali || !acik) return;
      bekleyen.push(new Uint8Array(t.slice ? t.slice(0) : t)); const kalan = ARALIK - (saat() - sonOyun);
      if (kalan <= 0.5) bosalt(); else if (!zaman) zaman = setTimeout(bosalt, kalan);   // arka plandaki sekmede zamanlayıcı yavaştır; sonraki paket süresi dolanı kendisi yollar
    };
    a.kontrol = n => { const b = yazi.encode(JSON.stringify(n)); if (kapali || b.length > 60000) return false; kGiden.push({ no: ++kNo, b, z: -1e9 }); if (acik) bosalt(); return true; };
    a.vedaEt = () => { if (!veda && vedaHazir && !kapali) { veda = true; dagit(vedaHazir); } };
    a.kapat = () => { if (kapali) return; kapali = true; clearInterval(tik); clearTimeout(zaman); if (isci) isci.terminate(); for (const x of aracilar) x.kapat(); };

    async function al(b) {
      if (kapali || !anahtar || b.length < 12 + BAS + 16) return void a.bozuk++;
      let d; try { d = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: ekGelen }, anahtar, b.subarray(12))); } catch (e) { a.bozuk++; return; }
      if (kapali || d[0] !== 1) return;
      const v = new DataView(d.buffer), buNo = v.getUint32(1), z = saat();
      if (buNo === VEDA_NO) { sec.veda(); return; }
      if (gorulen.has(buNo) || buNo + PENCERE <= enYeni) return;   // kopya ya da çok eski
      gorulen.add(buNo); if (buNo > enYeni) enYeni = buNo;
      if (gorulen.size > PENCERE * 2) for (const x of gorulen) if (x + PENCERE <= enYeni) gorulen.delete(x);
      a.gelen++; if (sec.ses) sec.ses();
      const onay = v.getUint32(5), yanki = v.getFloat64(17); if (kGiden.length && kGiden[0].no <= onay) kGiden = kGiden.filter(k => k.no > onay);
      if (buNo === enYeni) { karsiT = v.getFloat64(9); karsiTz = z; }
      if (yanki > 0) { const g = Math.max(0, z - yanki); rtt = rtt === null ? g : rtt + (g - rtt) * 0.1; }
      if (!acik) {
        if (yanki > 0) { acik = true; sec.acildi(); if (kapali) return; bosalt(); }   // karşı bizi, biz de karşıyı duyuyoruz
        yolla([]);   // yankısını hemen geri ver
      } else if (z - sonGiden > 900) yolla([]);   // bu sekme arka planda ve zamanlayıcısı uyuyor: karşının nabzı bizimkini de attırır
      const oyunlar = []; let i = BAS;
      while (i + 3 <= d.length) {
        const t = d[i], boy = v.getUint16(i + 1); i += 3; let kn = 0; if (t === 1) { kn = v.getUint32(i); i += 4; }
        if (i + boy > d.length) break; const g = d.slice(i, i + boy); i += boy;
        if (t === 0) oyunlar.push(g.buffer); else if (t === 1 && kn > kAl && kn < kAl + 4096) kGelen.set(kn, g);
      }
      while (kGelen.has(kAl + 1)) { const g = kGelen.get(++kAl); kGelen.delete(kAl); let n; try { n = JSON.parse(oku.decode(g)); } catch (e) { continue; } sec.kontrol(n); if (kapali) return; }
      for (const g of oyunlar) { sec.oyun(g); if (kapali) return; }
    }

    BULUS.aktarmaAnahtari(sec.kod).then(async t => {
      if (kapali) return;
      anahtar = t.anahtar; konuAl = t.konu + (ev ? '/k' : '/e'); konuYolla = t.konu + (ev ? '/e' : '/k');
      vedaHazir = await sifrele(cerceve([], VEDA_NO)); if (kapali) return;
      const olay = { yuk: b => { gelenSira = gelenSira.then(() => al(b)).catch(e => { if (typeof console !== 'undefined') console.error('aktarma', e); }); }, hazir: () => yolla([]), koptu() { /* aracı kendisi yeniden bağlanır */ } };
      aracilar = (sec.adresler || ADRESLER).map(x => BULUS.araci(x, konuAl, WS, olay));
      const vur = () => { if (kapali) return; tur++; const k = acik ? kontrolAl(saat()) : []; if (k.length) yolla(k); else if (!acik || tur % 2 === 0) yolla([]); };
      // Nabız ayrı bir işçiden gelir: arka plandaki sekmenin zamanlayıcısı dakikada bire kadar yavaşlar. İşçi yoksa sayfanın zamanlayıcısı kullanılır.
      const sayfadan = () => { if (!tik && !kapali) tik = setInterval(vur, NABIZ); };
      try { isci = new Worker(URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${NABIZ});`], { type: 'text/javascript' }))); isci.onmessage = vur; isci.onerror = () => { isci = null; sayfadan(); }; } catch (e) { isci = null; sayfadan(); }
    }).catch(() => { /* şifreleme yok: süre dolunca üst katman açıklar */ });
    return a;
  }

  return { ac, ADRESLER, ARALIK };
});
