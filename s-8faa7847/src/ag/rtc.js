// Meydan: iki tarayıcı arasında bağlantı. Önce doğrudan WebRTC denenir; ağlar izin vermezse kendiliğinden aktarmaya (aktarma.js) geçilir.
// Buluşma BULUS (herkese açık aracılar, şifreli) ya da elle taşınan kodlarla olur.
//   RTC_BAG.kur(sec)         → bağ (ev sahibi; bag.kod arkadaşa verilir)
//   RTC_BAG.katil(kod, sec)  → bağ (konuk)
//   RTC_BAG.elle(sec)        → bağ (aracısız): ev sahibi elTeklif() → kod1; konuk elYanit(kod1) → kod2; ev sahibi elYanitAl(kod2)
// sec: { durum(ad, neden, bag), araciHazir(bag), adresler, buz, politika, aktarmaAdresleri, sure: { ... } }   araciHazir: bir buluşma sunucusuna bağlanınca (her bağlanışta) çağrılır
//   ad: 'bulusuyor' | 'baglaniyor' | 'acik' | 'koptu'; neden: kullanıcıya gösterilecek Türkçe metin ya da ''
// bağ: { rol, kod, durum, neden, aktarma, tani, oyun, kontrol, kapat(), istatistik() → Promise }
//   aktarma : true = doğrudan olmadı, veri aktarma üzerinden gidiyor.  tani: o an iki tarafın ağ özeti { ben, karsi } (adres içermez) ya da null
//   oyun    : taşıma ucu (tasima.js ile aynı arayüz): gonder(tampon), mesaj, kapat(), kapandi. Sırasız, yinelemesiz.
//   kontrol : gonder(nesne), mesaj = f(nesne). Sıralı, güvenilir (JSON). mesaj atanana kadar gelenler bekletilir.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('./bulus.js'), require('./aktarma.js'));
  else kok.RTC_BAG = kur(kok.BULUS, kok.AKTARMA);
})(typeof self !== 'undefined' ? self : this, function (BULUS, AKTARMA) {
  'use strict';

  const BUZ = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
  const SURE = {           // ms
    araci: 20000,          // hiçbir aracıya bağlanılamazsa
    bulusma: 20000,        // konuk: ev sahibinden ses çıkmazsa
    dogrudan: 6000,        // teklif sonrası doğrudan kanallar bu sürede açılmazsa aktarmaya geçilir (açılan bağlantılar 0,8-2,5 sn sürüyor)
    aktarma: 16000,        // aktarma da bu sürede açılmazsa vazgeçilir
    baglanma: 25000,       // elle kodda: karşı kod girildikten sonra kanallar açılmazsa (orada aktarma yok)
    yinele: 1500,          // selam / teklif / yanıt yinelemesi
    elle: 900000,          // elle kod taşırken beklenen en uzun süre
    toplama: 4000,         // elle kod için aday toplama sınırı
    sessizlik: 10000,      // açıkken karşıdan hiç kalp atışı gelmezse (kısa ağ takılmaları maçı bitirmesin)
    dolu: 60000            // ev sahibi, bağlandıktan sonra üçüncü kişiye "oda dolu" demek için aracıda kaldığı süre
  };
  const NEDEN = {
    araci: 'Buluşma sunucularına ulaşılamadı. İnternet bağlantını denetle ve yeniden dene.',
    kod: 'Kod geçersiz. 8 harf ve rakamdan oluşmalı.',
    yok: 'Bu kodla bekleyen kimse bulunamadı. Kodu ve arkadaşının odayı açık tuttuğunu denetle.',
    dolu: 'Oda dolu.',
    dogrudan: 'Doğrudan bağlantı kurulamadı. İki ağdan biri buna izin vermiyor olabilir; başka bir ağ (örneğin telefon paylaşımı) dene.',
    gecis: 'Doğrudan bağlantı olmadı, aktarma üzerinden bağlanılıyor…',
    aktarma: 'Ne doğrudan ne de aktarma üzerinden bağlanılabildi. İkiniz de sayfayı yenileyip yeniden deneyin (sürümler aynı olmalı). Yine olmazsa biriniz başka bir ağ denesin, örneğin telefon paylaşımı.',
    kesildi: 'Bağlantı kesildi.', gitti: 'Karşı taraf ayrıldı.', kapatildi: 'Bağlantıyı kapattın.', zaman: 'Kod beklenirken süre doldu.'
  };
  const YIGILMA = 16;      // oyun kanalında bu kadar paketlik (saniyede 128 pakette yaklaşık 125 ms) veri birikmişse yeni paket atılır: eski veriyi geç yollamaktansa kaybetmek iyidir.
                           // Ölçü bayt değil pakettir: komut paketi 45, görüntü paketi 140 bayt dolayındadır; sabit bir bayt sınırı birinde saniyelerce birikmeye izin verirdi.
  const simdi = () => performance.now();

  // ---- Elle taşınan kod: SDP yerine yalnız gereken alanlar ikili yazılır, sonra base64url ----
  const b64 = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64coz = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const ozet = b => { let h = 0x811C9DC5; for (const x of b) h = Math.imul(h ^ x, 16777619) >>> 0; return [h >>> 8 & 255, h & 255]; };   // yarım kopyalanmış kodu yakalamak için
  async function gecir(akis, b) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(akis)).arrayBuffer()); }
  function sikiYaz(tip, sdp) {   // olmazsa null
    const al = r => (sdp.match(r) || [])[1], ufrag = al(/a=ice-ufrag:(\S+)/), pwd = al(/a=ice-pwd:(\S+)/), iz = al(/a=fingerprint:sha-256 (\S+)/i);
    if (!ufrag || !pwd || !iz || al(/a=mid:(\S+)/) !== '0' || (sdp.match(/^m=/gm) || []).length !== 1) return null;
    const c = [ufrag.length, ...[...ufrag].map(h => h.charCodeAt(0)), pwd.length, ...[...pwd].map(h => h.charCodeAt(0)), ...iz.split(':').map(x => parseInt(x, 16))];
    const gorulen = new Set();
    for (const m of sdp.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gi)) {
      const adr = m[1], kapi = +m[2], tur = m[3].toLowerCase() === 'host' ? 0 : 4; let g, t;
      const yerel = /^([0-9a-f-]{36})\.local$/i.exec(adr);
      if (yerel) { t = 0; g = yerel[1].replace(/-/g, '').match(/../g).map(x => parseInt(x, 16)); }
      else if (/^\d+\.\d+\.\d+\.\d+$/.test(adr)) { t = 1; g = adr.split('.').map(Number); }
      else if (adr.includes(':') && !adr.includes('.')) {
        const [bas, son] = adr.split('::'), p = bas ? bas.split(':') : [], q = son ? son.split(':') : [];
        const hepsi = son === undefined ? p : [...p, ...Array(8 - p.length - q.length).fill('0'), ...q];
        t = 2; g = hepsi.flatMap(x => { const n = parseInt(x, 16); return [n >> 8, n & 255]; });
      } else return null;
      const satir = [tur | t, kapi >> 8, kapi & 255, ...g], ad = satir.join(); if (!gorulen.has(ad)) { gorulen.add(ad); c.push(...satir); }
    }
    return c;
  }
  function sikiOku(tip, b) {
    let i = 0; const metin = () => { const n = b[i++], s = String.fromCharCode(...b.slice(i, i + n)); i += n; return s; }, hex = x => x.toString(16).padStart(2, '0');
    const ufrag = metin(), pwd = metin(), iz = Array.from(b.slice(i, i + 32), x => hex(x).toUpperCase()).join(':'); i += 32;
    let sdp = ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', 'a=ice-ufrag:' + ufrag, 'a=ice-pwd:' + pwd, 'a=ice-options:trickle',
      'a=fingerprint:sha-256 ' + iz, 'a=setup:' + (tip === 'offer' ? 'actpass' : 'active'), 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144'].join('\r\n') + '\r\n';
    for (let no = 1; i < b.length; no++) {
      const bay = b[i++], kapi = b[i++] << 8 | b[i++], t = bay & 3, n = [16, 4, 16][t], g = b.slice(i, i + n), h = Array.from(g, hex).join(''); i += n;
      if (g.length !== n) throw new Error('eksik');
      const adr = t === 0 ? h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') + '.local' : t === 1 ? Array.from(g).join('.') : h.match(/.{4}/g).join(':'), srflx = bay & 4;
      const oncelik = (srflx ? 100 : 126) * 16777216 + (65535 - no) * 256 + 255;
      sdp += `a=candidate:${no} 1 udp ${oncelik} ${adr} ${kapi} typ ${srflx ? 'srflx raddr 0.0.0.0 rport 0' : 'host'}\r\n`;
    }
    return sdp;
  }
  async function kodla(tanim) {   // ilk bayt: 1 = yanıt, 2 = ham SDP (deflate), 4 = ham SDP (sıkıştırmasız)
    let bayrak = tanim.type === 'offer' ? 0 : 1, g = sikiYaz(tanim.type, tanim.sdp);
    if (!g) {
      g = new TextEncoder().encode(tanim.sdp);
      if (typeof CompressionStream === 'function') { g = await gecir(new CompressionStream('deflate-raw'), g); bayrak |= 2; } else bayrak |= 4;
    }
    const b = [bayrak, ...g]; return b64([...b, ...ozet(b)]);
  }
  async function kodCoz(metin, tip) {
    let b; try { b = b64coz(String(metin).replace(/\s/g, '')); } catch (e) { b = []; }
    const g = Array.from(b.slice(0, -2)), o = ozet(g);
    if (g.length < 40 || o[0] !== b[b.length - 2] || o[1] !== b[b.length - 1]) throw new Error('Kod eksik ya da bozuk. Tamamını kopyaladığını denetle.');
    if ((g[0] & 1) !== (tip === 'offer' ? 0 : 1)) throw new Error(tip === 'offer' ? 'Bu bir yanıt kodu; arkadaşının ilk kodu gerekiyor.' : 'Bu bir davet kodu; arkadaşının yanıt kodu gerekiyor.');
    const govde = Uint8Array.from(g.slice(1));
    try { return { type: tip, sdp: g[0] & 2 ? new TextDecoder().decode(await gecir(new DecompressionStream('deflate-raw'), govde)) : g[0] & 4 ? new TextDecoder().decode(govde) : sikiOku(tip, govde) }; } catch (e) { throw new Error('Kod okunamadı.'); }
  }

  // Bir tarafın aday satırlarından ağ özeti: yerel aday sayısı, dış IPv4 adresi sayısı, aynı dış adreste kapı değişiyor mu, IPv6 var mı. Adresin kendisi alınmaz.
  function agOzeti(satirlar) {
    const dis = new Map(); let yerel = 0, v6 = 0;
    for (const s of satirlar) { const p = s.split(' '); if (p.length < 8 || p[2].toLowerCase() !== 'udp') continue; if (p[7] === 'host') yerel++; else if (p[7] === 'srflx') { if (p[4].includes(':')) v6++; else dis.set(p[4], (dis.get(p[4]) || new Set()).add(p[5])); } }
    return { yerel, dis: dis.size, degisken: [...dis.values()].some(k => k.size > 1), v6: v6 > 0 };
  }

  // ---- Ortak bağ: iki kanal (ya da aktarma), kalp atışı, durum ----
  function bagYap(rol, sec) {
    sec = sec || {};
    const sure = Object.assign({}, SURE, sec.sure), buz = sec.buz || BUZ;
    let ortBoy = 0;   // oyun kanalından giden paketlerin kayan ortalama boyu
    let pc = null, dcO = null, dcK = null, bekleyenAday = [], uzakAday = [], tanimTamam = false, sonSes = 0, sonTik = 0, nabiz = 0, acilis = 0, acilisMs = null, kontrolF = null, kontrolKuyruk = [], sonStat = null, akt = null;   // akt: aktarma açıksa oyun ve kontrol verisi oradan akar
    const ic = { sure, adayCikti: null, acildi: null, bitti: null, kurulamadi: null, sabirli: false };
    const bag = {
      rol, kod: null, durum: null, neden: '', aktarma: false, tani: null,
      oyun: {
        acik: false, mesaj: null, kapandi: null, atilan: 0,
        gonder(t) { if (akt) { if (bag.durum === 'acik') { akt.oyun(t); bag.oyun.atilan = akt.atilan; } return; } if (!dcO || dcO.readyState !== 'open' || bag.durum !== 'acik') return; const boy = t.byteLength; ortBoy = ortBoy ? ortBoy + (boy - ortBoy) * 0.05 : boy; if (dcO.bufferedAmount > YIGILMA * Math.max(ortBoy, boy)) { bag.oyun.atilan++; return; } try { dcO.send(t); } catch (e) { bag.oyun.atilan++; } },
        kapat() { bag.kapat(); }
      },
      kontrol: {
        gonder(n) { if (akt) return akt.kontrol(n); if (!dcK || dcK.readyState !== 'open') return false; dcK.send(JSON.stringify({ v: n })); return true; },
        get mesaj() { return kontrolF; },
        set mesaj(f) { kontrolF = f; while (kontrolF && kontrolKuyruk.length) kontrolF(kontrolKuyruk.shift()); }
      },
      kapat() { if (bag.durum === 'koptu') return; vedaEt(); bitir(NEDEN.kapatildi); },
      async istatistik() {
        const s = { rol: bag.rol, acilisMs, aracilar: ic.aracilar ? ic.aracilar() : [], ileti: ic.sayac ? ic.sayac() : null, yol: null, rtt: null };
        if (akt) sonStat = { yol: { yerel: 'aktarma', uzak: 'aktarma' }, rtt: akt.rtt() === null ? null : Math.round(akt.rtt() * 10) / 10 };
        else if (pc && bag.durum !== 'koptu') sonStat = await yolBul(pc);
        return Object.assign(s, sonStat);
      }
    };
    function durum(ad, neden) { if (bag.durum === 'koptu' || (bag.durum === ad && !neden)) return; bag.durum = ad; bag.neden = neden || ''; if (sec.durum) sec.durum(ad, bag.neden, bag); }
    function vedaEt() { if (akt) akt.vedaEt(); if (dcK && dcK.readyState === 'open') try { dcK.send('{"veda":1}'); } catch (e) { /* kapanıyor */ } if (ic.veda) ic.veda(); }
    function pcKapat() {
      const p = pc; clearInterval(nabiz); if (!p) return;
      pc = dcO = dcK = null; bekleyenAday = []; uzakAday = []; tanimTamam = false; kontrolKuyruk = [];
      p.onicecandidate = p.onconnectionstatechange = p.ondatachannel = null; p.close();
    }
    function bitir(neden) {
      if (bag.durum === 'koptu') return;
      const p = pc, vardi = bag.oyun.acik, x = akt; bag.oyun.acik = false; akt = null; if (x) { clearInterval(nabiz); setTimeout(() => x.kapat(), 300); }   // veda iletisi çıksın
      if (p && vardi) { clearInterval(nabiz); pc = null; setTimeout(() => p.close(), 200); } else pcKapat();   // veda iletisi çıksın diye kısa bekleme
      if (typeof removeEventListener === 'function') removeEventListener('pagehide', gizlendi);
      if (ic.bitti) ic.bitti();
      durum('koptu', neden);
      if (vardi && bag.oyun.kapandi) bag.oyun.kapandi();
    }
    function gizlendi() { if (bag.durum === 'koptu') return; vedaEt(); const p = pc; bitir(NEDEN.kapatildi); if (p) p.close(); }
    if (typeof addEventListener === 'function') addEventListener('pagehide', gizlendi);

    function nabizBaslat(vur) {
      sonSes = sonTik = simdi(); clearInterval(nabiz);
      nabiz = setInterval(() => {
        const t = simdi(), ara = t - sonTik; sonTik = t;
        if (ara > 2000) sonSes = Math.max(sonSes, t - sure.sessizlik / 2);   // bu sayfa donmuştu: karşıyı suçlamadan önce süre ver
        if (vur) vur();
        if (t - sonSes > sure.sessizlik) bitir(NEDEN.kesildi);
      }, 500);
    }
    function acikMi() {
      if (bag.durum === 'acik' || !dcO || !dcK || dcO.readyState !== 'open' || dcK.readyState !== 'open') return;
      acilisMs = Math.round(simdi() - acilis); bag.oyun.acik = true;
      nabizBaslat(() => { if (dcK && dcK.readyState === 'open') try { dcK.send('{"nabiz":1}'); } catch (e) { /* kapanıyor */ } });
      if (ic.acildi) ic.acildi();
      durum('acik');
      yolBul(pc).then(s => { if (!sonStat) sonStat = s; }).catch(() => { /* kapandı */ });
    }
    const kontrolVer = v => { if (kontrolF) kontrolF(v); else if (kontrolKuyruk.length < 1000) kontrolKuyruk.push(v); };
    // Doğrudan yol bırakılır, veri aktarmadan akar. ben, karsi: buluşmadaki kimlikler.
    function aktarmaAc(ben, karsi) {
      bag.tani = { ben: agOzeti(ic.adaylar.map(a => a.candidate)), karsi: agOzeti([...uzakAday, ...bekleyenAday.map(a => a.candidate)]) };   // yanıt gelmeden ulaşan adaylar da sayılır
      pcKapat(); bag.aktarma = true;
      const x = akt = AKTARMA.ac({
        kod: bag.kod, rol: bag.rol, ben, karsi, adresler: sec.aktarmaAdresleri, WS: sec.WS,
        acildi() { if (x !== akt || bag.oyun.acik) return; acilisMs = Math.round(simdi() - acilis); bag.oyun.acik = true; nabizBaslat(null); if (ic.acildi) ic.acildi(); durum('acik'); },
        ses() { if (x === akt) sonSes = simdi(); },
        oyun(t) { if (x === akt && bag.oyun.mesaj) bag.oyun.mesaj(t); },
        kontrol(n) { if (x === akt) kontrolVer(n); },
        veda() { if (x === akt) bitir(NEDEN.gitti); }
      });
      durum('baglaniyor', NEDEN.gecis);
    }
    function aktarmaKapat() { const x = akt; akt = null; bag.aktarma = false; if (x) { clearInterval(nabiz); x.kapat(); } }
    function kanal(d) {
      const p = pc; if (d.label === 'oyun') dcO = d; else if (d.label === 'kontrol') dcK = d; else return;
      d.binaryType = 'arraybuffer'; d.onopen = acikMi;
      d.onclose = () => { if (p === pc && bag.oyun.acik) bitir(NEDEN.gitti); };
      if (d === dcO) d.onmessage = o => { sonSes = simdi(); if (bag.oyun.mesaj && o.data instanceof ArrayBuffer) bag.oyun.mesaj(o.data); };
      else d.onmessage = o => {
        sonSes = simdi(); let n; try { n = JSON.parse(o.data); } catch (e) { return; }
        if (!n) return; if (n.veda) return bitir(NEDEN.gitti);
        if ('v' in n) kontrolVer(n.v);
      };
      acikMi();
    }
    Object.assign(ic, {
      bag, durum, bitir, pcKapat, aktarmaAc, aktarmaKapat, aktarmada: () => !!akt, kimlik: '',
      adaylar: [],
      pcAc() {
        acilis = acilis || simdi(); ic.adaylar = [];
        const p = pc = new RTCPeerConnection(sec.politika ? { iceServers: buz, iceTransportPolicy: sec.politika } : { iceServers: buz });
        p.onicecandidate = o => { if (p !== pc || !o.candidate || !o.candidate.candidate) return; const a = { candidate: o.candidate.candidate, sdpMid: o.candidate.sdpMid, sdpMLineIndex: o.candidate.sdpMLineIndex }; ic.adaylar.push(a); if (ic.adayCikti) ic.adayCikti(a); };
        p.onconnectionstatechange = () => { if (p !== pc || p.connectionState !== 'failed') return; if (bag.oyun.acik) bitir(NEDEN.kesildi); else if (!ic.sabirli) ic.kurulamadi(); };
        p.ondatachannel = o => { if (p === pc) kanal(o.channel); };
        return p;
      },
      sayacBaslat() { acilis = simdi(); },
      kanallariKur() { kanal(pc.createDataChannel('oyun', { ordered: false, maxRetransmits: 0 })); kanal(pc.createDataChannel('kontrol', { ordered: true })); },
      async uzakTanim(t) { const p = pc; await p.setRemoteDescription(t); if (p !== pc) return; tanimTamam = true; const b = bekleyenAday; bekleyenAday = []; ic.uzakAdaylar(b); },
      uzakAdaylar(liste) {
        if (!pc || !Array.isArray(liste)) return;
        for (const a of liste.slice(0, 40)) {
          if (!a || typeof a.candidate !== 'string' || uzakAday.includes(a.candidate)) continue;
          if (!tanimTamam) { bekleyenAday.push(a); continue; }
          uzakAday.push(a.candidate); pc.addIceCandidate(a).catch(() => { /* bu tarayıcının tanımadığı aday */ });
        }
      },
      pc: () => pc
    });
    return ic;
  }
  async function yolBul(pc) {
    const r = await pc.getStats(), s = { yol: null, rtt: null }; let cift = null;
    r.forEach(x => { if (x.type === 'transport' && x.selectedCandidatePairId) cift = r.get(x.selectedCandidatePairId); });
    if (!cift) r.forEach(x => { if (x.type === 'candidate-pair' && x.nominated && x.state === 'succeeded') cift = x; });
    if (cift) {
      const y = r.get(cift.localCandidateId), u = r.get(cift.remoteCandidateId);
      s.yol = { yerel: y ? y.candidateType : null, uzak: u ? u.candidateType : null };
      if (cift.currentRoundTripTime !== undefined) s.rtt = Math.round(cift.currentRoundTripTime * 10000) / 10;
    }
    return s;
  }

  // ---- Aracıyla buluşma ----
  function hatBagla(ic, sec, kod, islev) {
    const { bag, sure } = ic; let hat = null, tik = 0, sonBagli = simdi(), bitti = false, kullanilan = [], sonSayac = null;
    const birak = () => { if (hat) { kullanilan = [...hat.gorulen]; sonSayac = Object.assign({}, hat.sayac); hat.kapat(); hat = null; } clearInterval(tik); };
    ic.birak = birak; ic.yolla = n => { if (hat) return hat.yolla(n); };
    ic.aracilar = () => hat ? [...hat.gorulen] : kullanilan;   // karşıdan gerçekten ileti getiren aracılar
    ic.yenile = () => { if (hat) hat.yenile(); };
    ic.sayac = () => hat ? Object.assign({}, hat.sayac) : sonSayac;
    ic.bitti = () => { bitti = true; clearInterval(tik); setTimeout(birak, 300); };   // son "hoşça kal" çıksın
    setTimeout(() => ic.durum('bulusuyor'), 0);
    BULUS.hat(kod, { adresler: (sec && sec.adresler) || undefined, WS: sec && sec.WS, hazir: () => { sonBagli = simdi(); if (!bitti) { islev.tik(); if (sec && sec.araciHazir) sec.araciHazir(bag); } } }).then(h => {
      hat = h; ic.kimlik = h.kimlik; if (bitti) return birak();
      h.mesaj = n => { if (!bitti) islev.ileti(n, h.kimlik); };
      tik = setInterval(() => {
        const t = simdi();
        if (h.hazirlar().length) sonBagli = t;
        else if (bag.durum === 'bulusuyor' && t - sonBagli > sure.araci) return ic.bitir(NEDEN.araci);
        islev.tik(h.hazirlar().length > 0);
      }, sure.yinele);
    }).catch(() => { bag.kalici = true; ic.bitir('Bu tarayıcı ya da sayfa şifreli buluşmayı desteklemiyor (https gerekir).'); });   // kalici: yeniden denemek sonucu değiştirmez
  }

  function kur(sec) {
    const ic = bagYap('ev', sec), { bag, sure } = ic; let konuk = null, konukSes = 0, bas = 0, aktBas = 0, yanitGeldi = false, teklif = null, sonTekrar = 0;
    bag.kod = (sec && BULUS.kodDuzelt(sec.kod)) || BULUS.kodUret();   // sec.kod: kopan odayı aynı kodla yeniden açmak için
    const birak = neden => { ic.pcKapat(); ic.aktarmaKapat(); konuk = null; teklif = null; yanitGeldi = false; ic.durum('bulusuyor', neden); };
    // Doğrudan olmadı: iki taraf da aktarmaya geçer. Hangisi önce vazgeçerse ötekine söyler ('aktar'); açılana dek yinelenir.
    const gec = () => { if (!konuk || bag.oyun.acik || ic.aktarmada()) return; teklif = null; aktBas = simdi(); ic.aktarmaAc(ic.kimlik, konuk); ic.yolla({ tur: 'aktar', kime: konuk }); };
    ic.kurulamadi = gec;
    ic.adayCikti = a => { if (teklif) ic.yolla({ tur: 'aday', kime: konuk, liste: [a] }); };
    ic.acildi = () => setTimeout(() => ic.birak(), sure.dolu);
    ic.veda = () => { if (konuk && !bag.oyun.acik) ic.yolla({ tur: 'veda', kime: konuk }); };
    const tekrarla = () => { if (!teklif) return; sonTekrar = simdi(); if (!yanitGeldi) ic.yolla({ tur: 'teklif', kime: konuk, sdp: teklif }); if (ic.adaylar.length) ic.yolla({ tur: 'aday', kime: konuk, liste: ic.adaylar }); };
    async function basla(kim) {
      konuk = kim; bas = konukSes = simdi(); yanitGeldi = false; ic.sayacBaslat(); ic.durum('baglaniyor'); let p = null;
      try { p = ic.pcAc(); ic.kanallariKur(); await p.setLocalDescription(await p.createOffer()); } catch (e) { if (!p || p === ic.pc()) gec(); return; }   // WebRTC kapalıysa da aktarma çalışır
      if (p !== ic.pc()) return; teklif = p.localDescription.sdp; tekrarla();
    }
    hatBagla(ic, sec, bag.kod, {
      tik() {
        if (!konuk || bag.oyun.acik) return;
        if (ic.aktarmada()) { if (simdi() - aktBas > sure.aktarma) birak(NEDEN.aktarma); else ic.yolla({ tur: 'aktar', kime: konuk }); return; }
        if (simdi() - bas > sure.dogrudan) return gec();
        if (bag.durum === 'baglaniyor') tekrarla();
      },
      ileti(n, ben) {
        if (n.tur === 'selam') {
          if (!konuk) return void basla(n.kim);
          if (n.kim === konuk) { konukSes = simdi(); if (!bag.oyun.acik && simdi() - sonTekrar > 1000) tekrarla(); return; }   // arka plandaki sekmede zamanlayıcı yavaştır; selam da yineletir
          if (bag.oyun.acik) return void ic.yolla({ tur: 'dolu', kime: n.kim });
          if (simdi() - konukSes > 4000) { ic.pcKapat(); ic.aktarmaKapat(); teklif = null; basla(n.kim); }   // önceki konuk sessizce gitmiş (sayfayı yenilemiş olabilir)
          return;
        }
        if (n.kim !== konuk || n.kime !== ben) return; konukSes = simdi();
        if (bag.oyun.acik) return;
        if (n.tur === 'yanit' && !yanitGeldi && typeof n.sdp === 'string') { yanitGeldi = true; ic.uzakTanim({ type: 'answer', sdp: n.sdp }).catch(() => { if (konuk === n.kim) gec(); }); }
        else if (n.tur === 'aday') ic.uzakAdaylar(n.liste);
        else if (n.tur === 'aktar') gec();
        else if (n.tur === 'veda') birak(NEDEN.gitti);
      }
    });
    return bag;
  }

  function katil(kodMetni, sec) {
    const ic = bagYap('konuk', sec), { bag, sure } = ic, kod = BULUS.kodDuzelt(kodMetni); let ev = null, bas = 0, aktBas = 0, baslangic = 0, yanit = null, yenilendi = 0, dolu = false;
    bag.kod = kod;
    if (!kod) { setTimeout(() => ic.bitir(NEDEN.kod), 0); return bag; }
    ic.sayacBaslat();
    const gec = () => { if (!ev || bag.oyun.acik || ic.aktarmada()) return; yanit = null; aktBas = simdi(); ic.aktarmaAc(ic.kimlik, ev); ic.yolla({ tur: 'aktar', kime: ev }); };
    ic.kurulamadi = gec;
    ic.adayCikti = a => { if (yanit) ic.yolla({ tur: 'aday', kime: ev, liste: [a] }); };
    ic.acildi = () => ic.birak();
    ic.veda = () => { if (ev && !bag.oyun.acik) ic.yolla({ tur: 'veda', kime: ev }); };
    const tekrarla = () => { if (!yanit) return; ic.yolla({ tur: 'yanit', kime: ev, sdp: yanit }); if (ic.adaylar.length) ic.yolla({ tur: 'aday', kime: ev, liste: ic.adaylar }); };
    hatBagla(ic, sec, kod, {
      tik(hazir) {
        if (bag.oyun.acik || (hazir === false && !ev)) return; baslangic = baslangic || simdi();   // süre ilk aracı hazır olunca başlar
        if (ev && ic.aktarmada()) { if (simdi() - aktBas > sure.aktarma) { ic.veda(); ic.bitir(NEDEN.aktarma); } else ic.yolla({ tur: 'aktar', kime: ev }); return; }
        if (ev) { if (simdi() - bas > sure.dogrudan) gec(); else tekrarla(); return; }
        if (simdi() - baslangic > sure.bulusma) return ic.bitir(dolu ? NEDEN.dolu : NEDEN.yok);
        if (yenilendi < 2 && simdi() - baslangic > sure.bulusma * (yenilendi ? 0.6 : 0.2)) { yenilendi++; return ic.yenile(); }   // aracı kümesi bazen iletiyi tek yönde düşürüyor (emqx, ölçüldü): sürenin beşte birinde ve beşte üçünde yeniden bağlan
        ic.yolla({ tur: 'selam' });
      },
      ileti(n, ben) {
        if (n.kime !== ben) return;
        if (n.tur === 'dolu' && !ev) { dolu = true; return; }   // süre dolana kadar denemeyi sürdür: ev sahibi eski bağlantının koptuğunu birazdan fark edebilir
        if (n.tur === 'aktar' && (!ev || n.kim === ev)) { if (!ev) { ev = n.kim; bas = simdi(); ic.durum('baglaniyor'); } gec(); }
        else if (n.tur === 'teklif' && !ev && typeof n.sdp === 'string') {
          ev = n.kim; bas = simdi(); ic.durum('baglaniyor'); let p = null;
          (async () => { p = ic.pcAc(); await ic.uzakTanim({ type: 'offer', sdp: n.sdp }); await p.setLocalDescription(await p.createAnswer()); if (p !== ic.pc()) return; yanit = p.localDescription.sdp; tekrarla(); })().catch(() => { if (!p || p === ic.pc()) gec(); });
        } else if (n.kim === ev && n.tur === 'aday') ic.uzakAdaylar(n.liste);
        else if (n.kim === ev && n.tur === 'veda') ic.bitir(NEDEN.gitti);
      }
    });
    return bag;
  }

  // ---- Elle ----
  function elle(sec) {
    const ic = bagYap('elle', sec), { bag, sure } = ic; let sinir = 0, durt = 0;
    ic.sabirli = true;   // karşı kod dakikalar sonra gelebilir: "failed" o ana kadar son söz değildir
    ic.kurulamadi = () => ic.bitir(NEDEN.dogrudan);
    ic.bitti = ic.acildi = () => { clearTimeout(sinir); clearInterval(durt); };
    const bekle = (ms, neden) => { clearTimeout(sinir); sinir = setTimeout(() => ic.bitir(neden), ms); };
    const topla = p => new Promise(coz => {
      const bak = () => { if (p.iceGatheringState === 'complete') tamam(); }, tamam = () => { clearTimeout(z); p.removeEventListener('icegatheringstatechange', bak); coz(); }, z = setTimeout(tamam, sure.toplama);
      p.addEventListener('icegatheringstatechange', bak); bak();
    });
    bag.elTeklif = async () => {
      if (ic.pc() || bag.durum) throw new Error('Bu bağ zaten kullanıldı.');
      bag.rol = 'ev'; ic.durum('bulusuyor'); const p = ic.pcAc(); ic.kanallariKur(); bekle(sure.elle, NEDEN.zaman);
      await p.setLocalDescription(await p.createOffer()); await topla(p); return kodla(p.localDescription);
    };
    bag.elYanit = async kod => {
      const t = await kodCoz(kod, 'offer'); if (ic.pc() || bag.durum) throw new Error('Bu bağ zaten kullanıldı.');
      bag.rol = 'konuk'; ic.durum('baglaniyor'); const p = ic.pcAc(); bekle(sure.elle, NEDEN.dogrudan);
      await ic.uzakTanim(t); await p.setLocalDescription(await p.createAnswer()); await topla(p);
      // Ev sahibi yanıtı alana dek karşıya giden denemeler zaman aşımına uğrar; adayları yeniden vererek NAT kapısını açık tut.
      const adaylar = [...t.sdp.matchAll(/^a=(candidate:.*?)\r?$/gm)].map(m => ({ candidate: m[1], sdpMid: '0', sdpMLineIndex: 0 }));
      durt = setInterval(() => { for (const a of adaylar) p.addIceCandidate(a).catch(() => { /* yok say */ }); }, 5000);
      return kodla(p.localDescription);
    };
    bag.elYanitAl = async kod => {
      const t = await kodCoz(kod, 'answer'), p = ic.pc(); if (!p || bag.rol !== 'ev' || p.signalingState !== 'have-local-offer') throw new Error('Önce davet kodu üretilmeli.');
      ic.sayacBaslat(); ic.durum('baglaniyor'); bekle(sure.baglanma, NEDEN.dogrudan); await ic.uzakTanim(t);
    };
    return bag;
  }

  return { kur, katil, elle, BUZ, SURE, NEDEN, _: { kodla, kodCoz, sikiYaz, agOzeti } };
});
