// Meydan: ağ paketlerinin ikili yazımı ve okunuşu. Saf mantıktır; tarayıcıda ve Node'da çalışır.
//
//   komutYaz(p) / komutOku(tampon)   istemci → sunucu.  p = { ben, sira, komutlar: [en yeni, bir önceki, ...], ackTik, ackBekle, ackOlay }
//        komut = { ileri, yan, zipla, comel, yuru, ates, atesBas, doldur, silah, durbun, yaw, pitch, aci: [yaw, pitch] | null, tur, gorT }
//   anlikYaz(s) / anlikOku(tampon)   sunucu → istemci.  s = { ben, n, bekliyor, adim, tik, sonSira, derinlik, bekle, mac, oz, uzak: [...], olaylar: [{ no, tik, sira, e }] }
//   komutDuzelt(k)                   komutu ağda taşınabilen değerlere yuvarlar. İstemci tahminden ÖNCE çağırır: iki taraf birebir aynı sayılarla hesaplar.
//   durumKopyala(hedef, kaynak), durumEsit(a, b), uzakYaz(o, cik)
//   muhurle(tampon)                  denetim sayısını yeniden hesaplar (yalnız deneme için)
//
// Okuyucular bozuk, kesik ya da fazla uzun girdide null döndürür, hiç hata fırlatmaz.
// Oyuncunun kendi durumu kayıpsız taşınır (her sayı ya 4 baytta tam gösterilebiliyorsa 4, değilse 8 bayt); rakip durumu ve olaylardaki kesirli sayılar yuvarlanır.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('../sim.js'));
  else kok.KODLA = kur(kok.SIM);
})(typeof self !== 'undefined' ? self : this, function (SIM) {
  'use strict';

  const T_KOMUT = 0xA2, T_ANLIK = 0xB2;   // paket türü + protokol sürümü
  const ENCOK_OYUNCU = 4, ENCOK_BOY = 4096, ENCOK_KOMUT = 8, GOR_BOL = 64, GOR_YOK = 0xFFFF, ACI_BOL = 512, SN = SIM.SILAHLAR.length;
  const EVRE = ['don', 'oyna', 'ara', 'bitti'], NEDEN = ['', 'olum', 'berabere', 'sure'], DUZEN = ['tufek', 'hafif', 'nisanci', 'tabanca', 'karisik', 'bicak'];

  // ---------- denetim sayısı (CRC-16/CCITT) ----------
  const CRC = new Uint16Array(256);
  for (let i = 0; i < 256; i++) { let c = i << 8; for (let j = 0; j < 8; j++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1; CRC[i] = c; }
  function crc(u, n) {   // 1. ve 2. baytlar denetim sayısının kendisidir, atlanır
    let c = 0xFFFF;
    for (let i = 0; i < n; i++) if (i !== 1 && i !== 2) c = ((c << 8) ^ CRC[((c >> 8) ^ u[i]) & 255]) & 0xFFFF;
    return c;
  }

  // ---------- yazıcı (tek ortak tampon) ----------
  const YB = new ArrayBuffer(ENCOK_BOY), Y = new DataView(YB), YU = new Uint8Array(YB);
  let y = 0;
  const y8 = v => { Y.setUint8(y, v); y += 1; }, y16 = v => { Y.setUint16(y, v); y += 2; }, y32 = v => { Y.setUint32(y, v >>> 0); y += 4; };
  const yf = v => { Y.setFloat32(y, v); y += 4; }, yd = v => { Y.setFloat64(y, v); y += 8; };
  function yv(v) { v = v > 0 ? Math.floor(v) : 0; while (v > 127) { y8((v % 128) | 128); v = Math.floor(v / 128); } y8(v); }   // değişken boylu işaretsiz tam sayı
  const yz = v => yv(v < 0 ? -v * 2 - 1 : v * 2);
  function ys(s) { const n = Math.min(40, s.length); y8(n); for (let i = 0; i < n; i++) y16(s.charCodeAt(i)); }
  function yBitir() { Y.setUint16(1, crc(YU, y)); return YB.slice(0, y); }

  // ---------- okuyucu (sınır aşımında bozuk = true, değer 0) ----------
  let D = null, o = 0, son = 0, bozuk = false;
  const var_ = n => { if (o + n > son) { bozuk = true; return false; } o += n; return true; };
  const o8 = () => (var_(1) ? D.getUint8(o - 1) : 0), o16 = () => (var_(2) ? D.getUint16(o - 2) : 0), o32 = () => (var_(4) ? D.getUint32(o - 4) : 0);
  const sonlu = v => { if (v - v !== 0) { bozuk = true; return 0; } return v; };
  const of = () => (var_(4) ? sonlu(D.getFloat32(o - 4)) : 0), od = () => (var_(8) ? sonlu(D.getFloat64(o - 8)) : 0);
  function ov() { let v = 0, c = 1; for (let i = 0; i < 6; i++) { const b = o8(); v += (b & 127) * c; if (b < 128) return v; c *= 128; } bozuk = true; return 0; }
  const oz = () => { const v = ov(); return v % 2 ? -(v + 1) / 2 : v / 2; };
  function os() { const n = o8(); if (n > 40) { bozuk = true; return ''; } let s = ''; for (let i = 0; i < n && !bozuk; i++) s += String.fromCharCode(o16()); return s; }
  const sinirla = (v, n) => { if (v >= n) { bozuk = true; return 0; } return v; };
  function oBasla(t, tur) {
    let b, bas = 0, n;
    if (t instanceof ArrayBuffer) { b = t; n = t.byteLength; }
    else if (ArrayBuffer.isView(t)) { b = t.buffer; bas = t.byteOffset; n = t.byteLength; }
    else return false;
    if (n < 4 || n > ENCOK_BOY) return false;
    const u = new Uint8Array(b, bas, n);
    if (u[0] !== tur || ((u[1] << 8) | u[2]) !== crc(u, n)) return false;
    D = new DataView(b, bas, n); o = 3; son = n; bozuk = false;
    return true;
  }

  // ---------- komut paketi ----------
  const kis = (v, a, b) => (v > a ? (v < b ? v : b) : a);   // NaN → a
  // k yerinde düzeltilir ve döndürülür
  function komutDuzelt(k) {
    k.ileri = Math.round(kis(k.ileri, -1, 1) * 127) / 127 || 0; k.yan = Math.round(kis(k.yan, -1, 1) * 127) / 127 || 0;
    k.zipla = !!k.zipla; k.comel = !!k.comel; k.yuru = !!k.yuru; k.ates = !!k.ates; k.atesBas = !!k.atesBas; k.doldur = !!k.doldur; k.durbun = !!k.durbun;
    k.silah = k.silah >= 0 && k.silah < SN ? k.silah | 0 : -1;
    k.yaw = Math.fround(isFinite(k.yaw) ? kis(k.yaw, -1e6, 1e6) : 0); k.pitch = Math.fround(kis(k.pitch, -90, 90));
    if (!k.atesBas || !k.aci) k.aci = null;
    else {   // tıklama anının bakışı, tik bakışına göre farkla taşınır (1/512 derece)
      const a = Math.round(kis(k.aci[0] - k.yaw, -63, 63) * ACI_BOL), b = Math.round(kis(k.aci[1] - k.pitch, -63, 63) * ACI_BOL);
      k.aci = a || b ? [k.yaw + a / ACI_BOL, k.pitch + b / ACI_BOL] : null;
    }
    k.tur = k.tur & 3;
    k.gorT = k.gorT >= 0 ? Math.round(k.gorT * GOR_BOL) / GOR_BOL : -1;
    return k;
  }
  const eksen = v => (v === 0 ? 0 : v === 1 ? 1 : v === -1 ? 2 : 3);
  function komutYaz(p) {
    const L = p.komutlar, n = Math.min(ENCOK_KOMUT, L.length);
    y = 0; y8(T_KOMUT); y16(0);
    y8((n - 1) | (p.ben << 3)); yv(p.sira); yv(p.ackTik); y8(kis(Math.round(p.ackBekle * 4), 0, 255)); yv(p.ackOlay);
    let oy = NaN, op = NaN;
    for (let i = 0; i < n; i++) {
      const k = L[i], ei = eksen(k.ileri), ey = eksen(k.yan), ayni = k.yaw === oy && k.pitch === op;
      y16((k.zipla ? 1 : 0) | (k.comel ? 2 : 0) | (k.yuru ? 4 : 0) | (k.ates ? 8 : 0) | (k.atesBas ? 16 : 0) | (k.doldur ? 32 : 0) | (k.durbun ? 64 : 0) |
        (ei << 7) | (ey << 9) | (k.aci ? 2048 : 0) | (ayni ? 4096 : 0) | (k.silah >= 0 ? 8192 : 0) | (k.tur << 14));
      if (ei === 3) Y.setInt8(y++, Math.round(k.ileri * 127));
      if (ey === 3) Y.setInt8(y++, Math.round(k.yan * 127));
      if (!ayni) { yf(k.yaw); yf(k.pitch); oy = k.yaw; op = k.pitch; }
      if (k.aci) { Y.setInt16(y, Math.round((k.aci[0] - k.yaw) * ACI_BOL)); Y.setInt16(y + 2, Math.round((k.aci[1] - k.pitch) * ACI_BOL)); y += 4; }
      if (k.silah >= 0) y8(k.silah);
      y16(k.gorT < 0 ? GOR_YOK : kis(Math.round((p.ackTik - k.gorT) * GOR_BOL) + 8192, 0, GOR_YOK - 1));   // görüntü zamanı, alınan son tike göre
    }
    return yBitir();
  }
  const o8i = () => (var_(1) ? D.getInt8(o - 1) : 0), o16i = () => (var_(2) ? D.getInt16(o - 2) : 0);
  const okuEksen = c => (c === 0 ? 0 : c === 1 ? 1 : c === 2 ? -1 : kis(o8i(), -127, 127) / 127);
  function komutOku(t) {
    if (!oBasla(t, T_KOMUT)) return null;
    const b = o8(), n = (b & 7) + 1, p = { ben: (b >> 3) & 3, sira: ov(), komutlar: [], ackTik: ov(), ackBekle: o8() / 4, ackOlay: ov() };
    if (b >> 5) bozuk = true;
    let oy = 0, op = 0;
    for (let i = 0; i < n && !bozuk; i++) {
      const f = o16(), k = { ileri: okuEksen((f >> 7) & 3), yan: okuEksen((f >> 9) & 3), zipla: !!(f & 1), comel: !!(f & 2), yuru: !!(f & 4), ates: !!(f & 8), atesBas: !!(f & 16), doldur: !!(f & 32), silah: -1, durbun: !!(f & 64), yaw: 0, pitch: 0, aci: null, tur: f >> 14, gorT: -1 };
      if (!(f & 4096)) { oy = of(); op = of(); if (Math.abs(oy) > 1e6 || Math.abs(op) > 90) bozuk = true; } else if (i === 0) bozuk = true;
      k.yaw = oy; k.pitch = op;
      if (f & 2048) { const a = o16i(), c = o16i(); k.aci = [oy + a / ACI_BOL, op + c / ACI_BOL]; if (!k.atesBas) bozuk = true; }
      if (f & 8192) k.silah = sinirla(o8(), SN);
      const g = o16(); if (g !== GOR_YOK) k.gorT = Math.max(0, p.ackTik - (g - 8192) / GOR_BOL);
      p.komutlar.push(k);
    }
    return bozuk || o !== son ? null : p;
  }

  // ---------- oyuncunun tam durumu (kayıpsız) ----------
  // Kesirli alanlar: [ad, olağan değer]. Olağan değerdeyse hiç yazılmaz; alan başına 2 bit tür: 0 olağan, 1 = 4 bayt (tam), 2 = 8 bayt.
  const KESIR = [['yaw', 0], ['pitch', 0], ['comelT', 0], ['gorusKay', 0], ['yorgun', 0], ['adimYol', 0], ['sonraki', 0], ['doldur', 0], ['cek', 0], ['sekme', 0], ['sonAtes', 99], ['ceza', 0],
    ['atesTampon', 0], ['saplaTampon', 0], ['darbe', 0], ['durbunT', 0], ['durbunGeriT', 0], ['zirh', 100], ['comelHiz', 8], ['comelSon', 1], ['pimT', 0], ['kor', 0]];
  const TAM = ['silah', 'atisNo', 'durbun', 'durbunGeri', 'can', 'tohum', 'pim'], IKIL = ['yerde', 'comelik', 'kask', 'canli', 'yuru', 'sikisti', 'comelTus'];
  const KN = KESIR.length, FN = 6 + KN + SN;   // p, v, kesirli alanlar, bekle
  const kv = new Float64Array(FN);
  function durumYaz(q) {
    kv[0] = q.p[0]; kv[1] = q.p[1]; kv[2] = q.p[2]; kv[3] = q.v[0]; kv[4] = q.v[1]; kv[5] = q.v[2];
    for (let i = 0; i < SN; i++) kv[6 + KN + i] = q.bekle[i];
    const tb = y; y += Math.ceil(FN / 4); YU.fill(0, tb, y);
    for (let i = 0; i < FN; i++) {
      const kes = i >= 6 && i < 6 + KN, v = kes ? q[KESIR[i - 6][0]] : kv[i], c = v === (kes ? KESIR[i - 6][1] : 0) ? 0 : Math.fround(v) === v ? 1 : 2;
      if (c === 1) yf(v); else if (c === 2) yd(v);
      YU[tb + (i >> 2)] |= c << ((i & 3) * 2);
    }
    let b = 0; for (let i = 0; i < IKIL.length; i++) if (q[IKIL[i]]) b |= 1 << i;
    y8(b); y8(q.elde ? 1 : 0);   // ikili alanlar (en çok 8) ve "elde listesi var" işareti ayrı baytlarda
    for (let i = 0; i < TAM.length; i++) yz(q[TAM[i]]);
    let cm = 0; for (let i = 0; i < SN; i++) if (q.cephane[i].sarjor !== SIM.SILAHLAR[i].sarjor || q.cephane[i].yedek !== SIM.SILAHLAR[i].yedek) cm |= 1 << i;
    yv(cm);
    for (let i = 0; i < SN; i++) if (cm & (1 << i)) { yv(q.cephane[i].sarjor); yv(q.cephane[i].yedek); }
    if (q.elde) { y8(q.elde.length); for (let i = 0; i < q.elde.length; i++) y8(q.elde[i]); }
  }
  function durumOku() {
    const q = SIM.oyuncu(0, 0, 0, 0), tb = o; q.sikisti = false;
    if (!var_(Math.ceil(FN / 4))) return q;
    for (let i = 0; i < FN && !bozuk; i++) {
      const c = (D.getUint8(tb + (i >> 2)) >> ((i & 3) * 2)) & 3;
      if (c === 3) { bozuk = true; break; }
      const kes = i >= 6 && i < 6 + KN, v = c === 1 ? of() : c === 2 ? od() : kes ? KESIR[i - 6][1] : 0;
      if (Math.abs(v) > 1e7) { bozuk = true; break; }
      if (i < 3) q.p[i] = v; else if (i < 6) q.v[i - 3] = v; else if (kes) q[KESIR[i - 6][0]] = v; else q.bekle[i - 6 - KN] = v;
    }
    const b = o8(), b2 = o8(); if ((b >> IKIL.length) || b2 > 1) bozuk = true;
    for (let i = 0; i < IKIL.length; i++) q[IKIL[i]] = !!(b & (1 << i));
    for (let i = 0; i < TAM.length; i++) q[TAM[i]] = oz();
    if (q.silah < 0 || q.silah >= SN || q.durbun < 0 || q.durbun > 2 || q.durbunGeri < 0 || q.durbunGeri > 2 || q.pim < 0 || q.pim > 3 || q.atisNo < 0 || Math.abs(q.tohum) > 4294967295) bozuk = true;
    const cm = ov(); if (cm >> SN) bozuk = true;
    for (let i = 0; i < SN && !bozuk; i++) if (cm & (1 << i)) { q.cephane[i].sarjor = ov(); q.cephane[i].yedek = ov(); }
    if (b2 & 1) { const n = o8(); if (n < 1 || n > SN) bozuk = true; q.elde = []; for (let i = 0; i < n && !bozuk; i++) q.elde.push(sinirla(o8(), SN)); }
    return q;
  }
  function durumKopyala(h, q) {
    h.p[0] = q.p[0]; h.p[1] = q.p[1]; h.p[2] = q.p[2]; h.v[0] = q.v[0]; h.v[1] = q.v[1]; h.v[2] = q.v[2];
    for (let i = 0; i < KN; i++) { const a = KESIR[i][0]; h[a] = q[a]; }
    for (let i = 0; i < TAM.length; i++) h[TAM[i]] = q[TAM[i]];
    for (let i = 0; i < IKIL.length; i++) h[IKIL[i]] = !!q[IKIL[i]];
    for (let i = 0; i < SN; i++) { h.bekle[i] = q.bekle[i]; h.cephane[i].sarjor = q.cephane[i].sarjor; h.cephane[i].yedek = q.cephane[i].yedek; }
    if (!q.elde) h.elde = null; else { if (!h.elde) h.elde = []; h.elde.length = q.elde.length; for (let i = 0; i < q.elde.length; i++) h.elde[i] = q.elde[i]; }
    return h;
  }
  function durumEsit(a, b) {
    for (let i = 0; i < 3; i++) if (a.p[i] !== b.p[i] || a.v[i] !== b.v[i]) return false;
    for (let i = 0; i < KN; i++) if (a[KESIR[i][0]] !== b[KESIR[i][0]]) return false;
    for (let i = 0; i < TAM.length; i++) if (a[TAM[i]] !== b[TAM[i]]) return false;
    for (let i = 0; i < IKIL.length; i++) if (!a[IKIL[i]] !== !b[IKIL[i]]) return false;
    for (let i = 0; i < SN; i++) if (a.bekle[i] !== b.bekle[i] || a.cephane[i].sarjor !== b.cephane[i].sarjor || a.cephane[i].yedek !== b.cephane[i].yedek) return false;
    const x = a.elde, z = b.elde; if (!x || !z) return !x === !z;
    if (x.length !== z.length) return false;
    for (let i = 0; i < x.length; i++) if (x[i] !== z[i]) return false;
    return true;
  }

  // ---------- öteki oyuncunun görüntü durumu ----------
  const UZAK_IKIL = ['yerde', 'comelik', 'canli', 'yuru', 'kask'];
  const yaw16 = a => Math.round((((a % 360) + 360) % 360) * 65536 / 360) & 65535, sn64 = v => kis(Math.ceil(v * 64), 0, 255);
  function uzakYaz(no, q) {
    let b = 0; for (let i = 0; i < 5; i++) if (q[UZAK_IKIL[i]]) b |= 1 << i;
    y8(b | (no << 5) | (q.doldur > 0 || q.cek > 0 ? 128 : 0)); y8(q.silah | (q.durbun << 4) | (q.pim << 6));
    yf(q.p[0]); yf(q.p[1]); yf(q.p[2]);
    for (let i = 0; i < 3; i++) { Y.setInt16(y, kis(Math.round(q.v[i] * 8), -32767, 32767)); y += 2; }
    y16(yaw16(q.yaw)); Y.setInt16(y, Math.round(kis(q.pitch, -90, 90) * 360)); y += 2;
    y8(Math.round(kis(q.comelT, 0, 1) * 255)); y8(kis(Math.round(q.can), 0, 255));
    if (b >= 0 && (q.doldur > 0 || q.cek > 0)) { y8(sn64(q.doldur)); y8(sn64(q.cek)); }
  }
  function uzakOku() {
    const b = o8(), s = o8(), u = { no: (b >> 5) & 3, p: [of(), of(), of()], v: [0, 0, 0], yaw: 0, pitch: 0, comelT: 0, can: 0, silah: sinirla(s & 15, SN), durbun: sinirla((s >> 4) & 3, 3), pim: s >> 6, doldur: 0, cek: 0 };
    for (let i = 0; i < 5; i++) u[UZAK_IKIL[i]] = !!(b & (1 << i));
    for (let i = 0; i < 3; i++) { u.v[i] = o16i() / 8; if (Math.abs(u.p[i]) > 1e7) bozuk = true; }
    u.yaw = o16() * 360 / 65536; if (u.yaw > 180) u.yaw -= 360;
    u.pitch = o16i() / 360; if (Math.abs(u.pitch) > 90) bozuk = true;
    u.comelT = o8() / 255; u.can = o8();
    if (b & 128) { u.doldur = o8() / 64; u.cek = o8() / 64; }
    return u;
  }

  // ---------- olaylar ----------
  // Bilinen türlerin alan sırası bellidir (alan adı taşınmaz); bilinmeyen tür ya da farklı alanlar adlarıyla yazılır, böylece sim.js'e yeni olay eklenince ağ bozulmaz.
  const SEMA = [['inis', 'hiz', 'kim'], ['basla', 'kim'], ['adim', 'kim'], ['durbun', 'kademe', 'kim'], ['doldur', 'kim'], ['doldu', 'kim'], ['zipla', 'kim'], ['silah', 'silah', 'kim'],
    ['ates', 'silah', 'bas', 'bit', 'n', 'hedef', 'bolge', 'hasar', 'oldu', 'mesafe', 'del', 'kim'],
    ['bicak', 'silah', 'sapla', 'hedef', 'bolge', 'hasar', 'oldu', 'arka', 'duvar', 'bit', 'kim'],
    ['turBitti', 'kim', 'kazanan', 'neden', 'skor', 'verilen', 'isabet', 'can'], ['tur', 'kim', 'n', 'duzen'], ['macBitti', 'kim', 'kazanan', 'skor'],
    ['pim', 'silah', 'kim'], ['firlat', 'silah', 'bas', 'hiz', 'no', 'kim'], ['patla', 'silah', 'p', 'hasar', 'kor', 'olu', 'no', 'kim']];
  const SEMA_NO = {}; SEMA.forEach((s, i) => { SEMA_NO[s[0]] = i; });
  const SOZ = ['', 'kafa', 'govde', 'karin', 'bacak', 'olum', 'berabere', 'sure', 'tufek', 'hafif', 'nisanci', 'tabanca', 'karisik'];
  // değer: üst 4 bit tür, alt 4 bit küçük değer. 0: tam sayı -1..14 | 1: tam sayı | 2: kesirli (4 bayt) | 3: yanlış/doğru/null | 4: bilinen söz | 5: söz | 6: dizi
  function degerYaz(v, der) {
    if (typeof v === 'number') { if (!Number.isInteger(v)) v = isFinite(v) ? Math.fround(v) : 0; if (Number.isInteger(v) && Math.abs(v) < 1e9) { if (v >= -1 && v <= 14) y8(v + 1); else { y8(16); yz(v); } } else { y8(32); yf(v); } }
    else if (typeof v === 'boolean') y8(48 | (v ? 1 : 0));
    else if (typeof v === 'string') { const i = SOZ.indexOf(v); if (i >= 0) y8(64 | i); else { y8(80); ys(v); } }
    else if (Array.isArray(v) && der < 3) { const n = Math.min(15, v.length); y8(96 | n); for (let i = 0; i < n; i++) degerYaz(v[i], der + 1); }
    else y8(50);
  }
  function degerOku(der) {
    const b = o8(), a = b & 15;
    switch (b >> 4) {
      case 0: return a - 1;
      case 1: return oz();
      case 2: return of();
      case 3: return a === 0 ? false : a === 1 ? true : (a === 2 || (bozuk = true), null);
      case 4: return SOZ[sinirla(a, SOZ.length)];
      case 5: return os();
      case 6: { if (der >= 3) { bozuk = true; return null; } const L = []; for (let i = 0; i < a && !bozuk; i++) L.push(degerOku(der + 1)); return L; }
    }
    bozuk = true; return null;
  }
  function olayYaz(e) {
    const no = SEMA_NO[e.t], S = no === undefined ? null : SEMA[no], ad = Object.keys(e);
    let uyar = S && ad.length === S.length;
    if (uyar) for (let i = 1; i < S.length; i++) if (e[S[i]] === undefined) { uyar = false; break; }
    if (uyar) { y8(no); for (let i = 1; i < S.length; i++) degerYaz(e[S[i]], 0); return; }
    y8(255); ys(String(e.t)); const L = ad.filter(a => a !== 't').slice(0, 30); y8(L.length);
    for (const a of L) { ys(a); degerYaz(e[a], 0); }
  }
  const bombaMi = i => !!(SIM.SILAHLAR[i] && SIM.SILAHLAR[i].atma);
  const sayilar = (L, n) => Array.isArray(L) && (n === undefined || L.length === n) && L.every(Number.isFinite);
  // İki yazılışta da (sıralı, adlı) aynı denetim: istemcinin sayaçlara işlediği alanlar yerinde ve doğru türde olmalı. n: oyuncu sayısı
  function olayOku(n) {
    const e = olayAl(); if (bozuk) return e;
    if (typeof e.t !== 'string' || ((e.kim !== undefined || Object.prototype.hasOwnProperty.call(SEMA_NO, e.t)) && !Number.isInteger(e.kim))) bozuk = true;
    if (e.t === 'turBitti' && !(sayilar(e.verilen, n) && sayilar(e.isabet, n))) bozuk = true;
    if (e.t === 'turBitti' || e.t === 'macBitti') for (const a of ['skor', 'can']) if (a in e && !sayilar(e[a])) bozuk = true;
    if (e.t === 'ates' && !(sayilar(e.bas, 3) && sayilar(e.bit, 3))) bozuk = true;
    if (e.t === 'macBitti' && !sayilar(e.skor, n)) bozuk = true;
    if (e.t === 'firlat' && !(sayilar(e.bas, 3) && sayilar(e.hiz, 3) && Number.isInteger(e.no) && bombaMi(e.silah) && e.kim >= 0 && e.kim < n && e.hiz.every(v => Math.abs(v) < 5000))) bozuk = true;
    if (e.t === 'patla' && !(sayilar(e.p, 3) && sayilar(e.hasar, n) && sayilar(e.kor, n) && sayilar(e.olu, n) && Number.isInteger(e.no) && bombaMi(e.silah) && e.kim >= 0 && e.kim < n)) bozuk = true;
    if ('silah' in e && !(Number.isInteger(e.silah) && e.silah >= 0 && e.silah < SIM.SILAHLAR.length)) bozuk = true;   // istemci silah tablosuna bununla bakar
    return e;
  }
  function olayAl() {
    const no = o8(), e = {};
    if (no === 255) {
      e.t = os(); const n = o8(); if (n > 30) bozuk = true;
      for (let i = 0; i < n && !bozuk; i++) { const a = os(); if (a === '__proto__' || a === 't') bozuk = true; else e[a] = degerOku(0); }
      return e;
    }
    const S = SEMA[sinirla(no, SEMA.length)]; e.t = S[0];
    for (let i = 1; i < S.length && !bozuk; i++) e[S[i]] = degerOku(0);
    return e;
  }

  // ---------- anlık görüntü ----------
  const ENCOK_ANLIK = 1180;   // olaylar paketi en çok bu boya getirir (tek UDP parçasında kalsın); sığmayanlar sonraki paketlerde gider
  let sonSigan = 0;
  function anlikYaz(s) {
    const m = s.mac;
    y = 0; y8(T_ANLIK); y16(0);
    y8(s.ben | ((s.n - 1) << 2) | (s.bekliyor ? 16 : 0) | ((s.adim - 1) << 5));
    yv(s.tik); yv(s.sonSira); yv(s.derinlik); y8(kis(Math.round(s.bekle * 4), 0, 255));
    y8(EVRE.indexOf(m.evre) | (NEDEN.indexOf(m.neden) << 2) | (DUZEN.indexOf(m.duzen) << 4)); y8((m.kazanan + 1) | ((m.turKazanan + 1) << 4));
    yd(m.sure); yv(m.tur); for (let i = 0; i < s.n; i++) yv(m.skor[i] || 0);
    durumYaz(s.oz);
    for (let i = 0; i < s.uzak.length; i++) uzakYaz(s.uzak[i].no, s.uzak[i].o);
    const sy = y; y8(0); let n = 0;
    for (let i = 0; i < s.olaylar.length && n < 255; i++) {
      const q = s.olaylar[i], b = y;
      yv(q.no); yv(s.tik - q.tik); yv(q.sira >= 0 ? s.sonSira - q.sira + 1 : 0); olayYaz(q.e);
      if (y > ENCOK_ANLIK) { y = b; break; }
      n++;
    }
    YU[sy] = n; sonSigan = n;
    return yBitir();
  }
  function anlikOku(t) {
    if (!oBasla(t, T_ANLIK)) return null;
    const b = o8(), n = ((b >> 2) & 3) + 1, s = { ben: b & 3, n, bekliyor: !!(b & 16), adim: ((b >> 5) & 3) + 1, tik: ov(), sonSira: ov(), derinlik: ov(), bekle: o8() / 4, mac: null, oz: null, uzak: [], olaylar: [] };
    if (b >> 7 || s.ben >= n) bozuk = true;
    const e = o8(), q = o8();
    const m = s.mac = { evre: EVRE[e & 3], neden: NEDEN[(e >> 2) & 3], duzen: DUZEN[sinirla(e >> 4, DUZEN.length)], kazanan: sinirla(q & 15, n + 1) - 1, turKazanan: sinirla(q >> 4, n + 1) - 1, sure: od(), tur: ov(), skor: [] };
    if (Math.abs(m.sure) > 1e6) bozuk = true;
    for (let i = 0; i < n; i++) m.skor.push(ov());
    s.oz = durumOku();
    let gor = 1 << s.ben;
    for (let i = 0; i < n - 1 && !bozuk; i++) { const u = uzakOku(); if (u.no >= n || gor & (1 << u.no)) bozuk = true; gor |= 1 << u.no; s.uzak.push(u); }
    const on = o8();
    for (let i = 0; i < on && !bozuk; i++) {
      const no = ov(), g = ov(), k = ov(), ev = olayOku(s.n);
      if (g > s.tik || k > s.sonSira + 1) bozuk = true;
      s.olaylar.push({ no, tik: s.tik - g, sira: k ? s.sonSira - k + 1 : -1, e: ev });
    }
    return bozuk || o !== son ? null : s;
  }

  function muhurle(t) { const u = new Uint8Array(t); if (u.length > 2) { const c = crc(u, u.length); u[1] = c >> 8; u[2] = c & 255; } return t; }

  return {
    ENCOK_OYUNCU, ENCOK_BOY, ENCOK_KOMUT, GOR_BOL, komutDuzelt, komutYaz, komutOku, anlikYaz, anlikOku, durumKopyala, durumEsit, muhurle,
    sigan: () => sonSigan,   // son anlikYaz çağrısında pakete sığan olay sayısı
    ALANLAR: KESIR.map(a => a[0]).concat(TAM, IKIL, ['p', 'v', 'bekle', 'cephane', 'elde'])   // taşınan durum alanları (deneme, SIM.oyuncu ile karşılaştırır)
  };
});
