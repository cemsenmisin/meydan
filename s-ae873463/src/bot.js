// Meydan: bot (bilgisayar rakip). Oyuncuyla aynı benzetimi ve aynı komutları kullanır: yalnızca bakışını çevirir ve tuşlara "basar".
// Hile yoktur: rakibi ancak görüş hattı açıksa (sis de kapatır), gözü kamaşmamışsa ve bakış açısının içindeyse görür, ayak sesini ve silah sesini duyar,
// tepki süresi vardır, nişanı gecikmeli ve titrektir, sekmeyi ancak bildiği kadar düzeltir. Saf mantıktır; Node'da da çalışır.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('./sim.js'), require('./bomba.js'));
  else kok.BOT = kur(kok.SIM, kok.BOMBA);
})(typeof self !== 'undefined' ? self : this, function (SIM, BOMBA) {
  'use strict';
  const DER = Math.PI / 180, HUCRE = 16, TAVAN = 200, EN_YUKSEK = 100, IZ_N = 64;

  // Zorluk düzeyleri.
  //   tepki: rakibi gördükten sonra nişan almaya başlama süresi (sn).  donus: nişanın hedefe yaklaşma hızı (1/sn).  enHiz: en yüksek dönüş hızı (derece/sn).
  //   titreme: nişan hatası (derece).  gecikme: rakibi bu kadar eski yerinde görür (sn).  ongoru: gecikmeyi rakibin hızıyla ne kadar kapatır (0..1).
  //   kafa: kafaya nişan alma olasılığı.  sekme: sekme desenini düzeltme payı (0..1).  izin: ateş etmek için kabul ettiği hata (hedefin açısal yarıçapının katı).
  //   seriKat: düzeltemediği sekme hedefin açısal yarıçapının bu katını geçince seriyi keser (büyük = boşa uzun seri).
  //   orta, uzak: orta ve uzun mesafede bir seride attığı mermi sayısı.  kacamak: seriler arasında yana kaçma olasılığı.  karsiDur: ters tuşla ani durma.
  //   comel: seri atarken çömelme olasılığı.  fov: gördüğü açı (derece).  duyma: duyma menzili payı.  sabir: köşe tutma eğilimi.
  //   yanSilah: şarjör bitince tabancaya geçme olasılığı.  sessiz: rakibe yakınken sessiz yürüme olasılığı.
  //   kendi: kendi hareketinin nişanı kaydırmasını ne kadar karşılar (0..1); yakın dövüşte yana kaçarken isabeti bu belirler.
  //   tara: rakibi ararken yürüdüğü yönün sağına soluna bakınma açısı (derece).
  //   inat: rakibi görüp vuramadan geçen bu kadar saniyeden sonra (uzaktaysa) üstüne yürür; yerinde sayıp uzaktan boşa ateş etmez.
  //   bomba: her bombayı turda kullanma olasılığı (fırsat çıkarsa).  sakin: kendi ışık bombası patlarken arkasını dönme olasılığı.
  // İsteğe bağlı huylar (düzeylerde yok; rakiplere kişilik verir, bkz. rakipler.js). Huy yoksa rastgele sayı bile çekilmez: eski botlar bit bit aynı kalır.
  //   sek: önü açıkken sekerek koşar (0..1: her tur ya da canda olasılık).  tut: [en az, ek] köşede bekleme süresi (sn).  kos: koşarak ateşe düşkünlük (1 = herkes gibi).
  //   zikzak: üstüne koşarken sağa sola kırar (0..1).  acilis: her tura hemen bir bombayla başlamaya çalışır.
  const SEVIYE = {
    kolay: { ad: 'Kolay', tepki: 0.55, donus: 5, enHiz: 280, titreme: 1.4, gecikme: 0.22, ongoru: 0, kafa: 0.08, sekme: 0.62, seriKat: 5, izin: 2.2, orta: [6, 12], uzak: [4, 8], kacamak: 0, karsiDur: false, comel: 0.1, fov: 90, duyma: 0.5, sabir: 0.35, yanSilah: 0, sessiz: 0, kendi: 0.5, tara: 22, inat: 3.0, bomba: 0.25, sakin: 0.5 },
    orta: { ad: 'Orta', tepki: 0.38, donus: 8, enHiz: 460, titreme: 0.85, gecikme: 0.15, ongoru: 0.45, kafa: 0.3, sekme: 0.78, seriKat: 2.4, izin: 1.6, orta: [5, 9], uzak: [3, 5], kacamak: 0.3, karsiDur: true, comel: 0.3, fov: 100, duyma: 0.75, sabir: 0.4, yanSilah: 0.4, sessiz: 0.2, kendi: 0.75, tara: 34, inat: 3.0, bomba: 0.5, sakin: 0.8 },
    zor: { ad: 'Zor', tepki: 0.27, donus: 11, enHiz: 680, titreme: 0.5, gecikme: 0.11, ongoru: 0.75, kafa: 0.6, sekme: 0.9, seriKat: 1.6, izin: 1.2, orta: [4, 7], uzak: [2, 4], kacamak: 0.65, karsiDur: true, comel: 0.5, fov: 106, duyma: 0.9, sabir: 0.45, yanSilah: 0.8, sessiz: 0.5, kendi: 0.9, tara: 42, inat: 2.6, bomba: 0.75, sakin: 1 },
    usta: { ad: 'Usta', tepki: 0.18, donus: 14, enHiz: 950, titreme: 0.28, gecikme: 0.08, ongoru: 0.92, kafa: 0.85, sekme: 0.96, seriKat: 1.2, izin: 1, orta: [3, 6], uzak: [2, 3], kacamak: 0.85, karsiDur: true, comel: 0.6, fov: 110, duyma: 1, sabir: 0.5, yanSilah: 1, sessiz: 0.7, kendi: 0.97, tara: 42, inat: 2.2, bomba: 0.9, sakin: 1 }
  };

  const DUZEY = ['kolay', 'orta', 'zor', 'usta'];
  // Ara güçte bot: t = 0 kolay, 1 orta, 2 zor, 3 usta; arası doğrusal karışımdır. ek: üstüne yazılan huylar.
  function guc(t, ek) {
    const alt = Math.max(0, Math.min(2, -(+t || 0))); t = Math.max(0, Math.min(3, +t || 0)); const i = Math.min(2, Math.floor(t)), f = t - i, a = SEVIYE[DUZEY[i]], c = SEVIYE[DUZEY[i + 1]], r = {};
    for (const k in a) r[k] = typeof a[k] === 'number' ? (f ? a[k] + (c[k] - a[k]) * f : a[k]) : Array.isArray(a[k]) ? a[k].map((x, j) => Math.round(x + (c[k][j] - x) * f)) : f < 0.5 ? a[k] : c[k];
    if (alt) { r.tepki *= 1 + 0.35 * alt; r.enHiz *= 1 - 0.18 * alt; r.donus *= 1 - 0.15 * alt; r.titreme *= 1 + 0.35 * alt; r.seriKat *= 1 + 0.3 * alt; }   // 0'ın altı: Kolay'dan da acemi (Peş Peşe'nin ilk gelenleri)
    r.guc = t - alt; return Object.assign(r, ek);
  }
  // Rakibi kolaylaştırır (t: 0 aynı, 1 Kolay'ın eli): yalnız nişan ve tepki yumuşar, huyları kalır. Üst üste yenilen oyuncu için.
  const YUMUSAK = ['tepki', 'donus', 'enHiz', 'titreme', 'gecikme', 'ongoru', 'kafa', 'sekme', 'izin', 'kendi'];
  function yumusat(sv, t) { const r = Object.assign({}, sv), K = SEVIYE.kolay; for (const k of YUMUSAK) if (typeof r[k] === 'number') r[k] += (K[k] - r[k]) * Math.max(0, Math.min(1, t)); return r; }

  function rnd(b) { let t = (b.rs = (b.rs + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function gauss(b) { let u = rnd(b); if (u < 1e-9) u = 1e-9; return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307179586 * rnd(b)); }
  const aciFark = a => { a %= 360; return a > 180 ? a - 360 : a < -180 ? a + 360 : a; };
  const arasi = (b, r) => r[0] + Math.floor(rnd(b) * (r[1] - r[0] + 1));

  // ---------- yürüme ağı: 16 birimlik hücreler; her hücrede oyuncu kutusunun durabildiği zemin yüksekliği ----------
  function agKur(harita) {
    if (harita.ag) return harita.ag;
    const K = harita.kutular, S = harita.sinir, x0 = S[0], y0 = S[1], nx = Math.ceil((S[2] - S[0]) / HUCRE), ny = Math.ceil((S[3] - S[1]) / HUCRE), n = nx * ny, kat = harita.katli ? 2 : 1;
    const h = SIM.AYAR.en / 2, boy = SIM.AYAR.boy, bas = SIM.AYAR.basamak + 0.5, z = new Float32Array(n * kat).fill(NaN), dar = new Uint8Array(n * kat);
    const s = { oran: 1, p: [0, 0, 0], n: [0, 0, 0], icte: false, tam: false }, orta = c => [x0 + (c % nx + 0.5) * HUCRE, y0 + (Math.floor(c / nx) + 0.5) * HUCRE];
    // Katlı arena (harita.katli): köprü, kapı ve dam altı gibi yerlerde aynı sütunda iki zemin olabilir. Sütunun zeminleri alçaktan yükseğe sıralanır; i = kat * n + sütun.
    if (kat > 1) for (let c = 0; c < n; c++) {
      const [cx, cy] = orta(c), T = [];
      for (const k of K) if (k.b[2] > -0.01 && k.b[2] <= harita.enYuksek && k.a[0] < cx + h + 0.1 && k.b[0] > cx - h - 0.1 && k.a[1] < cy + h + 0.1 && k.b[1] > cy - h - 0.1 && !T.includes(k.b[2])) T.push(k.b[2]);
      T.sort((a, b) => a - b); let say = 0;
      for (const t of T) {
        if (!SIM.sigar(K, cx, cy, t + 1, h, boy)) continue;
        SIM.supur(K, [cx, cy, t + 1], [cx, cy, t - 1], h, boy, s); if (s.oran >= 1) continue;
        if (say === kat) throw Error(harita.ad + ': bir sütunda ikiden çok zemin var (' + cx + ', ' + cy + ')');
        z[say++ * n + c] = s.p[2];
      }
    }
    else for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const i = iy * nx + ix, cx = x0 + (ix + 0.5) * HUCRE, cy = y0 + (iy + 0.5) * HUCRE;
      if (!SIM.sigar(K, cx, cy, TAVAN, h, boy)) continue;
      SIM.supur(K, [cx, cy, TAVAN], [cx, cy, -16], h, boy, s);
      if (s.oran >= 1 || s.p[2] > EN_YUKSEK) continue;
      z[i] = s.p[2];
    }
    // Komşuluk: kom[i * 8 + d] = i zemininden d yönüne yürüyünce basılan zemin (-1: geçilmez). En çok bir basamak çıkılır, her yükseklikten inilir.
    // Katlı arenada komşu sütunun, bir basamaktan yüksek olmayan en yüksek zeminine basılır; alta iniliyorsa beden bu yükseklikten o sütuna girebilmelidir.
    const N = n * kat, kom = new Int32Array(N * 8).fill(-1);
    const bas1 = (c, zi) => { for (let q = kat - 1; q >= 0; q--) { const j = q * n + c; if (z[j] === z[j] && z[j] - zi <= bas) { if (kat > 1 && zi - z[j] > bas) { const [cx, cy] = orta(c); if (!SIM.sigar(K, cx, cy, zi, h, boy)) return -1; } return j; } } return -1; };
    for (let i = 0; i < N; i++) {   // dar: duvar dibi ve basamak kenarı hücreler; yol buralardan uzak durmaya çalışır
      if (z[i] !== z[i]) continue;
      const c = i % n, ix = c % nx, iy = (c - ix) / nx, zi = z[i];
      for (let d = 0; d < 8; d++) {
        const X = ix + DX[d], Y = iy + DY[d];
        if (X < 0 || Y < 0 || X >= nx || Y >= ny) { dar[i] = 1; continue; }
        const j = bas1(Y * nx + X, zi); let duz = j >= 0 && Math.abs(z[j] - zi) <= bas;
        if (!duz) dar[i] = 1;
        if (j < 0) continue;
        if (d >= 4) {   // çapraz adım: iki yan hücre de aynı düzlükte yürünür olmalı (köşe kesilmez)
          const a = bas1(iy * nx + X, zi), b = bas1(Y * nx + ix, zi);
          if (a < 0 || b < 0 || Math.abs(z[a] - zi) > bas || Math.abs(z[b] - zi) > bas) continue;
        }
        kom[i * 8 + d] = j;
      }
    }
    harita.ag = { x0, y0, nx, ny, n, kat, z, dar, kom, bas, g: new Float32Array(N), ust: new Int32Array(N), damga: new Uint32Array(N), nesil: 0, H: [], HF: [] };
    return harita.ag;
  }
  // (x, y) sütununda zo yüksekliğindeki oyuncunun bastığı ya da üstüne düşeceği zemin; yoksa -1. Tek katlı arenada sütunun kendisi.
  function zeminNo(ag, x, y, zo) {
    const ix = Math.floor((x - ag.x0) / HUCRE), iy = Math.floor((y - ag.y0) / HUCRE); if (ix < 0 || iy < 0 || ix >= ag.nx || iy >= ag.ny) return -1;
    const c = iy * ag.nx + ix; for (let q = ag.kat - 1; q >= 0; q--) { const j = q * ag.n + c; if (ag.z[j] === ag.z[j] && (ag.kat < 2 || ag.z[j] - zo <= ag.bas)) return j; } return -1;
  }
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

  // (x, y)'nin hücresi. zo verilirse (oyuncunun gerçek yüksekliği) o yükseklikteki en yakın hücre aranır: sandığın dibinde duran
  // oyuncunun hücresi ağda "sandığın üstü" diye kayıtlı olabilir; yol oradan başlarsa sandığın üstünden geçer ve izlenemez.
  function hucreBul(ag, x, y, zo) {
    if (ag.kat > 1) return hucreBulKatli(ag, x, y, zo);
    const { x0, y0, nx, ny, z } = ag, uyar = j => zo === undefined || Math.abs(z[j] - zo) <= ag.bas + 2;
    let ix = Math.floor((x - x0) / HUCRE), iy = Math.floor((y - y0) / HUCRE);
    ix = ix < 0 ? 0 : ix >= nx ? nx - 1 : ix; iy = iy < 0 ? 0 : iy >= ny ? ny - 1 : iy;
    if (z[iy * nx + ix] === z[iy * nx + ix] && uyar(iy * nx + ix)) return iy * nx + ix;
    let en = -1, enU = Infinity;
    for (let r = 1; r <= 6 && en < 0; r++) {
      for (let Y = iy - r; Y <= iy + r; Y++) for (let X = ix - r; X <= ix + r; X++) {
        if (X < 0 || Y < 0 || X >= nx || Y >= ny || (Math.abs(X - ix) !== r && Math.abs(Y - iy) !== r)) continue;
        const j = Y * nx + X;
        if (z[j] !== z[j] || !uyar(j)) continue;
        const u = Math.hypot(x0 + (X + 0.5) * HUCRE - x, y0 + (Y + 0.5) * HUCRE - y);
        if (u < enU) { enU = u; en = j; }
      }
    }
    return en < 0 && zo !== undefined ? hucreBul(ag, x, y) : en;
  }

  // Katlı arenada: oyuncunun altındaki zemin; o sütunda durulamıyorsa yakındaki sütunlardan yüksekliği en çok uyan. zo verilmezse en alt zemin.
  function hucreBulKatli(ag, x, y, zo) {
    const { x0, y0, nx, ny, n, kat, z } = ag, Z = zo === undefined ? 0 : zo, j0 = zeminNo(ag, x, y, Z); if (j0 >= 0 && Z - z[j0] < 90) return j0;
    const ix = Math.max(0, Math.min(nx - 1, Math.floor((x - x0) / HUCRE))), iy = Math.max(0, Math.min(ny - 1, Math.floor((y - y0) / HUCRE))); let en = j0, enU = j0 >= 0 ? Math.abs(Z - z[j0]) : Infinity;
    for (let Y = Math.max(0, iy - 6); Y <= Math.min(ny - 1, iy + 6); Y++) for (let X = Math.max(0, ix - 6); X <= Math.min(nx - 1, ix + 6); X++) for (let q = 0; q < kat; q++) {
      const j = q * n + Y * nx + X; if (z[j] !== z[j]) continue;
      const u = Math.hypot(x0 + (X + 0.5) * HUCRE - x, y0 + (Y + 0.5) * HUCRE - y) + 2 * Math.abs(z[j] - Z) + (z[j] - Z > ag.bas ? 200 : 0); if (u < enU) { enU = u; en = j; }
    }
    return en;
  }

  function yiginKoy(ag, i, f) {
    const H = ag.H, F = ag.HF; let c = H.length; H.push(i); F.push(f);
    while (c > 0) { const u = (c - 1) >> 1; if (F[u] <= f) break; H[c] = H[u]; F[c] = F[u]; c = u; }
    H[c] = i; F[c] = f;
  }
  function yiginAl(ag) {
    const H = ag.H, F = ag.HF, ilk = H[0], i = H.pop(), f = F.pop(), n = H.length;
    if (n > 0) {
      let c = 0;
      for (;;) { let k = c * 2 + 1; if (k >= n) break; if (k + 1 < n && F[k + 1] < F[k]) k++; if (F[k] >= f) break; H[c] = H[k]; F[c] = F[k]; c = k; }
      H[c] = i; F[c] = f;
    }
    return ilk;
  }

  // En kısa yol (A*). Hedefe varılamıyorsa ona en yakın varılabilen hücreye kadar olan yolu verir. Sonuç: [[x, y, z], ...]
  // sz (isteğe bağlı): yola çıkanın gerçek yüksekliği.  hz: hedefin yüksekliği (yalnız katlı arenada kullanılır).
  function yolBul(ag, sx, sy, hx, hy, sz, hz) {
    const bas = hucreBul(ag, sx, sy, sz), bit = ag.kat > 1 ? hucreBul(ag, hx, hy, hz) : hucreBul(ag, hx, hy);
    if (bas < 0 || bit < 0) return null;
    const { nx, n, z, dar, kom, g, ust, damga, x0, y0 } = ag, acik = ++ag.nesil * 2, kapali = acik + 1;
    ag.H.length = 0; ag.HF.length = 0;
    const bc = bit % n, bx = bc % nx, by = (bc - bx) / nx;
    const tah = i => { const c = i % n, x = c % nx, y = (c - x) / nx, dx = Math.abs(x - bx), dy = Math.abs(y - by); return (dx + dy - 0.5857864376 * Math.min(dx, dy)) * HUCRE; };
    g[bas] = 0; ust[bas] = -1; damga[bas] = acik; yiginKoy(ag, bas, tah(bas));
    let enIyi = bas, enIyiT = tah(bas);
    while (ag.H.length) {
      const i = yiginAl(ag);
      if (damga[i] === kapali) continue;
      damga[i] = kapali;
      if (i === bit) { enIyi = i; break; }
      const ti = tah(i); if (ti < enIyiT) { enIyiT = ti; enIyi = i; }
      for (let d = 0; d < 8; d++) {
        const j = kom[i * 8 + d]; if (j < 0 || damga[j] === kapali) continue;
        const yeni = g[i] + (d >= 4 ? 22.627417 : 16) * (dar[j] ? 1.8 : 1);
        if (damga[j] !== acik || yeni < g[j]) { g[j] = yeni; ust[j] = i; damga[j] = acik; yiginKoy(ag, j, yeni + tah(j)); }
      }
    }
    const yol = [];
    for (let i = enIyi; i >= 0; i = ust[i]) { const c = i % n; yol.push([x0 + (c % nx + 0.5) * HUCRE, y0 + (Math.floor(c / nx) + 0.5) * HUCRE, z[i]]); }
    yol.reverse();
    return yol;
  }

  // Oyuncu kutusu p'den (hx, hy)'ye dümdüz yürüyebilir mi? Basamak çıkar, alçağa iner; duvara takılırsa hayır.
  // hz verilirse yolun sonunda o yükseklikte olunmalıdır (köprünün altı ile üstü karışmasın). dus: bir adımda en çok bu kadar inilir.
  const sY = { oran: 1, p: [0, 0, 0], n: [0, 0, 0], icte: false, tam: false }, tA = [0, 0, 0], tB = [0, 0, 0];
  function duzYol(K, p, hx, hy, hz, dus) {
    const h = SIM.AYAR.en / 2, boy = SIM.AYAR.boy, bas = SIM.AYAR.basamak;
    let x = p[0], y = p[1], z = p[2];
    const dx = hx - x, dy = hy - y, u = Math.hypot(dx, dy);
    if (u < 1) return true;
    const n = Math.ceil(u / 12), ax = dx / n, ay = dy / n;
    for (let i = 0; i < n; i++) {
      tA[0] = x; tA[1] = y; tA[2] = z; tB[0] = x + ax; tB[1] = y + ay; tB[2] = z;
      SIM.supur(K, tA, tB, h, boy, sY);
      if (sY.oran < 1) {
        tB[0] = x; tB[1] = y; tB[2] = z + bas; SIM.supur(K, tA, tB, h, boy, sY);
        if (sY.oran < 1) return false;
        tA[2] = z + bas; tB[0] = x + ax; tB[1] = y + ay; SIM.supur(K, tA, tB, h, boy, sY);
        if (sY.oran < 1) return false;
        z += bas;
      }
      x += ax; y += ay;
      tA[0] = x; tA[1] = y; tA[2] = z; tB[0] = x; tB[1] = y; tB[2] = z - 400; SIM.supur(K, tA, tB, h, boy, sY);
      if (sY.oran >= 1 || (dus !== undefined && z - sY.p[2] > dus + bas)) return false;
      z = sY.p[2];
    }
    return hz === undefined || Math.abs(z - hz) < 24;
  }

  // Görüş hattı: g noktasından (x, y, z) görünüyor mu?
  const vurG = { t: 0, i: -1, n: [0, 0, 0] }, yonG = [0, 0, 0];
  function gorunur(K, g, x, y, z) {
    const dx = x - g[0], dy = y - g[1], dz = z - g[2], u = Math.hypot(dx, dy, dz);
    if (u < 1) return true;
    yonG[0] = dx / u; yonG[1] = dy / u; yonG[2] = dz / u;
    SIM.isin(K, g, yonG, vurG);
    return vurG.t >= u - 0.05;
  }

  // Çömelince göz alçalır: önündeki alçak siper hedefi kapatacaksa bot çömelmez (Burç'un mazgallarında rakibi gözden kaçırırdı)
  const comelG = [0, 0, 0];
  function comelGorur(K, o, q, A) { comelG[0] = o.p[0]; comelG[1] = o.p[1]; comelG[2] = o.p[2] + A.comelGoz; return gorunur(K, comelG, q.p[0], q.p[1], q.p[2] + 40); }

  // ---------- bot ----------
  function yeni(seviye, tohum) {
    const ozel = seviye && typeof seviye === 'object', ad = ozel ? 'ozel' : SEVIYE[seviye] ? seviye : 'orta';   // seviye: ad ya da (denemeler için) hazır ayar nesnesi
    return {
      seviye: ad, sv: ozel ? seviye : SEVIYE[ad], rs: (tohum >>> 0) || 1, k: SIM.komut(), zaman: 0, tur: -1, evre: '', sayac: 0,
      iz: new Float32Array(IZ_N * 6), izI: 0,
      gor: 0, gorulen: 0, tepki: 0.3, sonGorus: -99, bolge: 'govde', uzak: 9999, gorYer: [0, 0, 0], izlenim: null, izlenimT: 0,
      sonYer: null, sonBilgi: -99, can: 100,
      hata: [0, 0], savruk: 0, kalan: 0, seriAtis: 0, araSure: 0, sonAtisNo: 0, sonrakiTik: 0, bosKarar: 0, comelKarar: false, durbunBekle: 0,
      yanYon: 1, yanSure: 0, kacSure: 0, bakilan: [], taraf: 1, taraFaz: 0, yuruyor: false,
      haberler: [], haberSon: 0, temasT: 0, sonFark: -99,
      hal: 'ara', tutSure: 0, gezi: null, bak: null, bakY: 0, bakP: 0, tahmin: [0, 0, 0], farkOnce: false, kovalaT: 0,
      yol: null, yolI: 0, yolHedef: [0, 0], yolSure: 0, cekSure: 0, takilP: [0, 0], takilT: 0, kacin: 0, kacinYon: 1, etkisiz: 0, ilerle: 0, inatSure: 0,
      canNo: 0, anaNo: -1, sekiyor: false, sekSure: 0, sekYon: 1, zikT: 0,
      bomba: [], bm: null, bmSonra: 0, sakinBas: 0, sakinSon: 0, sakinDus: null, sakinYan: 0, durak: [0, 0, 0, -99]
    };
  }

  // Görme dışındaki haberler (ses, yenen mermi, temas) anında işlenmez: insan gibi, tepki süresine yakın bir gecikmeyle öğrenilir.
  // gec: gecikme (sn). Sıra bozulmasın diye her haber bir öncekinden önce işlenmez.
  function haberVer(b, x, y, z, gec) {
    if (b.haberler.length >= 16) return;
    const t = Math.max(b.haberSon, b.zaman + gec); b.haberSon = t;
    b.haberler.push([t, b.zaman, x, y, z]);
  }
  // Son haberlerin geldiği yer değişmiyorsa rakip orada duruyor demektir. durak: [x, y, orada ilk ve son haberin zamanı]
  function yerNot(b, x, y, u) { const d = b.durak; if (b.zaman - d[3] > 3 || Math.hypot(x - d[0], y - d[1]) > 100 + u * 0.08) { d[0] = x; d[1] = y; d[2] = b.zaman; } d[3] = b.zaman; }
  const haberGec = (b, pay) => Math.max(0.12, b.sv.tepki * (pay + 0.3 * rnd(b)));

  // ---------- 2v2: iki rakipten hangisiyle uğraşıyor ----------
  // 1v1'de tek rakip vardır. 2v2'de tur başında karşısındaki; o ölünce ya da yarım saniyedir görünmüyorken öteki görünürse ötekine döner.
  function gorurMu(b, m, o, q) {
    const g = SIM.goz(o, m.A, false), a = Math.atan2(q.p[1] - g[1], q.p[0] - g[0]) / DER, cz = q.comelT * 18, K = m.harita.kutular;
    return Math.abs(aciFark(a - o.yaw)) <= b.sv.fov / 2 && (gorunur(K, g, q.p[0], q.p[1], q.p[2] + 66 - cz) || gorunur(K, g, q.p[0], q.p[1], q.p[2] + 50 - cz));
  }
  function rakipDegis(b, q) {   // başka birine döner: öncekiyle ilgili bildikleri silinir
    b.gor = 0; b.gorulen = 0; b.sonGorus = -99; b.izlenim = null; b.farkOnce = false; b.etkisiz = 0; b.ilerle = 0; b.sonFark = -99; b.sonYer = null; b.hal = 'ara';
    for (let i = 0; i < IZ_N; i++) { b.iz[i * 6] = q.p[0]; b.iz[i * 6 + 1] = q.p[1]; b.iz[i * 6 + 2] = q.p[2]; b.iz[i * 6 + 3] = q.comelT; b.iz[i * 6 + 4] = 0; b.iz[i * 6 + 5] = 0; }
  }
  // Herkes herkese: gördüğünde kalır; gözden kaybettiyse ya da öldüyse gördüğü en yakına, gördüğü biri çok daha yakındaysa ona döner. Görmediklerinin yerini kullanmaz.
  function dusmanSec(b, m, ben) {
    const n = m.o.length, o = m.o[ben], r = b.rakip, var_ = r !== undefined && r !== ben && r < n && m.karsi(ben, r), canli = var_ && m.o[r].canli, taze = canli && b.zaman - b.sonGorus < 0.5;
    if (canli && (b.sayac & (taze ? 15 : 7)) !== 0) return r;
    let en = -1, enU = Infinity; const u = q => Math.hypot(q.p[0] - o.p[0], q.p[1] - o.p[1], q.p[2] - o.p[2]);
    if (m.evre === 'oyna' && o.canli && !(o.kor > KOR_ESIK)) for (let j = 0; j < n; j++) { const q = m.o[j]; if (j === r || j === ben || !q.canli || !m.karsi(ben, j)) continue; const d = u(q); if (d < enU && gorurMu(b, m, o, q)) { enU = d; en = j; } }
    if (en >= 0 && (!taze || enU < u(m.o[r]) * 0.45)) { b.rakip = en; rakipDegis(b, m.o[en]); return en; }
    if (canli) return r;
    for (let k = 1; k < n; k++) { const j = (ben + k + (b.sayac >> 3)) % n; if (j !== ben && m.karsi(ben, j) && m.o[j].canli) { b.rakip = j; rakipDegis(b, m.o[j]); return j; } }   // görünen yok: yaşayanlardan biri (yeri bilinmez, aranır)
    if (!var_) for (let j = 0; j < n; j++) if (j !== ben && m.karsi(ben, j)) { b.rakip = j; break; }
    return b.rakip;
  }
  function rakipSec(b, m, ben) {
    if (m.kip !== 'tur') return dusmanSec(b, m, ben);
    if (m.o.length < 3) return 1 - ben;
    if (b.rakip === undefined || ((b.rakip ^ ben) & 1) === 0) b.rakip = ben ^ 1;
    const q = m.o[b.rakip ^ 2]; if (!q.canli) return b.rakip;
    if (m.o[b.rakip].canli && !(b.zaman - b.sonGorus > 0.5 && (b.sayac & 7) === 0 && gorurMu(b, m, m.o[ben], q))) return b.rakip;
    b.rakip ^= 2; b.gor = 0; b.gorulen = 0; b.sonGorus = -99; b.izlenim = null; b.farkOnce = false; b.etkisiz = 0; b.ilerle = 0; b.sonFark = -99; b.sonYer = null; b.hal = 'ara';
    for (let i = 0; i < IZ_N; i++) { b.iz[i * 6] = q.p[0]; b.iz[i * 6 + 1] = q.p[1]; b.iz[i * 6 + 2] = q.p[2]; b.iz[i * 6 + 3] = q.comelT; b.iz[i * 6 + 4] = 0; b.iz[i * 6 + 5] = 0; }
    return b.rakip;
  }

  function turBasi(b, m, ben) {
    const serbest = m.kip !== 'tur'; b.canNo = m.canNo[ben]; b.anaNo = -1; b.sekiyor = false; b.sekSure = 0;
    if (m.o.length > 2 && !serbest) b.rakip = ben ^ 1;
    const o = m.o[ben], q = m.o[rakipSec(b, m, ben)], N = m.harita.noktalar || [], sv = b.sv;
    b.tur = m.tur; b.gor = 0; b.gorulen = 0; b.sonGorus = -99; b.sonYer = null; b.sonBilgi = -99; b.can = o.can; b.izlenim = null; b.haberler.length = 0; b.haberSon = 0; b.temasT = 0; b.sonFark = -99;
    b.hata[0] = b.hata[1] = 0; b.savruk = 0; b.kalan = 0; b.araSure = 0; b.sonrakiTik = 0; b.bosKarar = 0; b.kacSure = 0; b.yanSure = 0; b.durbunBekle = 0;
    b.yol = null; b.yolSure = 0; b.takilT = 0; b.takilP[0] = o.p[0]; b.takilP[1] = o.p[1]; b.kacin = 0; b.etkisiz = 0; b.ilerle = 0; b.inatSure = 0;
    b.bak = [q.p[0], q.p[1], q.p[2]]; b.tahmin[0] = q.p[0]; b.tahmin[1] = q.p[1]; b.tahmin[2] = q.p[2];   // rakibin doğduğu yer: nereden geleceğine dair ilk tahmin
    b.bakY = o.yaw; b.bakP = 0; b.farkOnce = false; b.kovalaT = 0;
    if (serbest) { b.bak = null; b.tahmin[0] = b.tahmin[1] = b.tahmin[2] = 0; }   // yeni can: kimin nerede olduğu bilinmez, ilk tahmin arenanın ortasıdır
    b.taraf = serbest ? 0 : o.p[0] < 0 ? -1 : 1; b.bakilan.length = N.length; b.bakilan.fill(0);   // taraf: bu turda kendi yarısı
    for (let i = 0; i < IZ_N; i++) { b.iz[i * 6] = q.p[0]; b.iz[i * 6 + 1] = q.p[1]; b.iz[i * 6 + 2] = q.p[2]; b.iz[i * 6 + 3] = 0; b.iz[i * 6 + 4] = 0; b.iz[i * 6 + 5] = 0; }
    // bu turda hangi bombaları kullanmaya niyetli (elde olanlardan)
    b.bomba = (o.elde || []).filter(i => SIM.SILAHLAR[i].atma && rnd(b) < (b.sv.bomba || 0)); b.bm = null; b.bmSonra = b.zaman + 0.8 + rnd(b) * 1.5; b.sakinBas = b.sakinSon = 0; b.durak[3] = -99; b.acilis = rnd(b) < 0.4;
    if (sv.acilis) { b.acilis = true; b.bmSonra = b.zaman + 0.1; }
    // tur planı: ya kendi yarısında bir yerde bekler ya da doğrudan arar
    const kendi = N.filter(n => (n[0] < 0) === (o.p[0] < 0) && Math.hypot(n[0] - o.p[0], n[1] - o.p[1]) > 120);
    if (kendi.length && rnd(b) < b.sv.sabir) { b.gezi = kendi[Math.floor(rnd(b) * kendi.length)]; b.hal = 'git-tut'; b.tutSure = sv.tut ? sv.tut[0] + rnd(b) * sv.tut[1] : 3 + rnd(b) * 5; }
    else { b.gezi = null; b.hal = 'ara'; }
    if (sv.sek > 0) b.sekiyor = rnd(b) < sv.sek;
  }

  // Arama: rakipten haber yokken uğranacak yeri seçer. Rastgele dolaşmaz; bu turda bakmadığı yerleri sırayla tarar,
  // önce rakibin yarısını (saklanan rakip çoğunlukla oradadır). Yakınından geçtiği ya da açıkça gördüğü yer "bakılmış" sayılır.
  function geziSec(b, o, N, K, g) {
    if (!N.length) return [0, 0];
    let kalan = 0;
    for (let i = 0; i < N.length; i++) {
      const u = Math.hypot(N[i][0] - o.p[0], N[i][1] - o.p[1]), nz = N[i][2] || 0;
      if ((u < 150 && Math.abs(nz - o.p[2]) < 60) || (u < 380 && gorunur(K, g, N[i][0], N[i][1], nz + 40))) b.bakilan[i] = 1;
      if (!b.bakilan[i]) kalan++;
    }
    if (!kalan) { for (let i = 0; i < N.length; i++) b.bakilan[i] = Math.hypot(N[i][0] - o.p[0], N[i][1] - o.p[1]) < 320 ? 1 : 0; }   // hepsine bakıldı: baştan
    let en = -1, enDeger = Infinity;
    for (let i = 0; i < N.length; i++) {
      if (b.bakilan[i]) continue;
      const yan = N[i][0] * b.taraf, pay = yan < -40 ? 0.45 : yan > 40 ? 1.6 : 0.7;   // rakibin yarısı önce, kendi yarısı en son
      const deger = Math.hypot(N[i][0] - o.p[0], N[i][1] - o.p[1]) * pay + rnd(b) * 200;
      if (deger < enDeger) { enDeger = deger; en = i; }
    }
    return en >= 0 ? N[en] : N[Math.floor(rnd(b) * N.length)];
  }

  // Hedefe giden yolu izler; gidilecek yönü (birim vektör) d'ye yazar. Varınca false döner.
  function yolIzle(b, o, ag, K, hx, hy, dt, d, hz) {
    const u = Math.hypot(hx - o.p[0], hy - o.p[1]), katli = ag.kat > 1;
    if (u < 26 && !(katli && Math.abs(hz - o.p[2]) > 60)) return false;
    b.yolSure -= dt; b.cekSure -= dt;
    if (!b.yol || b.yolSure <= 0 || Math.hypot(hx - b.yolHedef[0], hy - b.yolHedef[1]) > 48) {
      b.yol = yolBul(ag, o.p[0], o.p[1], hx, hy, o.p[2], hz); b.yolI = 0; b.yolHedef[0] = hx; b.yolHedef[1] = hy; b.yolSure = 1.2 + rnd(b) * 0.4; b.cekSure = 0;
      if (!b.yol || !b.yol.length) { b.yol = null; return false; }
    }
    const Y = b.yol;
    while (b.yolI < Y.length - 1 && Math.hypot(Y[b.yolI][0] - o.p[0], Y[b.yolI][1] - o.p[1]) < 20) b.yolI++;
    if (b.cekSure <= 0 && o.yerde) {   // ipi ger: dümdüz yürünebilen en uzak yol noktasına yönel
      b.cekSure = 0.15;
      for (let j = Math.min(Y.length - 1, b.yolI + 18); j > b.yolI; j -= 3) if (duzYol(K, o.p, Y[j][0], Y[j][1], katli ? Y[j][2] : undefined)) { b.yolI = j; break; }
    }
    const n = Y[b.yolI], dx = n[0] - o.p[0], dy = n[1] - o.p[1], l = Math.hypot(dx, dy);
    if (b.yolI >= Y.length - 1 && l < 14) return false;   // yolun sonu (hedefe varılamıyorsa en yakın nokta)
    d[0] = l > 0 ? dx / l : 0; d[1] = l > 0 ? dy / l : 0;
    return true;
  }

  // Beklerken bakılacak yer: rakibin tahmin edilen yerine giden yolun ilk görünen kesimi (duvara değil, gelinecek yola bakar).
  function izleNoktasi(b, o, ag) {
    const y = yolBul(ag, o.p[0], o.p[1], b.tahmin[0], b.tahmin[1], o.p[2], b.tahmin[2]);
    if (y && y.length > 6) { const n = y[Math.min(y.length - 1, 16)]; b.bak = [n[0], n[1], n[2]]; }
  }

  // ---------- bomba atmak ----------
  // Bot atacağı yeri seçer, sonra denemeden bulur: her tikte bir atışı (açı ve güç) gerçek uçuşla hesaplar, en iyisini tutar. Ancak yeterince yakına
  // düşen bir atış varsa bombayı eline alır, nişanı oraya çevirir, pimi çeker ve bırakır. Rakip ortaya çıkarsa vazgeçer (pim çekiliyse hemen atar).
  const DENEME = []; for (const a of [-8, 0, 8, 16, 24, 32, 42, 52]) DENEME.push([a, 1]); for (const a of [-5, 10, 25, 42]) DENEME.push([a, 3]); for (const a of [5, 30]) DENEME.push([a, 2]);
  function dene(o, no, yaw, pitch, pim, m) {   // atılan bomba nerede patlar
    const s = SIM.SILAHLAR[no].atma, r = SIM.atisIlk({ p: o.p, comelT: o.comelT, gorusKay: 0, v: [0, 0, 0] }, s, pim, yaw, pitch, m.harita.kutular, m.A);
    const c = { tur: s.tur, p: r.bas, q: [0, 0, 0], v: r.hiz, t: 0, durdu: false, sek: 0 };
    while (!BOMBA.doldu(c)) { c.t += SIM.TIK; BOMBA.uc(c, m.KB, SIM.TIK, null); if (c.durdu && c.tur !== 'duman') break; }
    return c.p;
  }
  // Rakip bilinen yerinden en kısa yolla gelse: gizli = kaç birim yürüyünce görünür olur (0: bilinen yeri zaten görünüyor), yer(d) = d birim yürümüşken bulunacağı yer
  function gelis(B, o, ag, K, g) {
    const Y = yolBul(ag, o.p[0], o.p[1], B[0], B[1], o.p[2], B[2]); if (!Y || !Y.length) return null;
    const yer = d => { let x = B[0], y = B[1], z = B[2]; for (let i = Y.length - 1; i >= 0; i--) { const n = Y[i], l = Math.hypot(n[0] - x, n[1] - y); if (l >= d && l > 0) return [x + (n[0] - x) * d / l, y + (n[1] - y) * d / l, n[2]]; d -= l; x = n[0]; y = n[1]; z = n[2]; } return [x, y, z]; };
    let gizli = 0; if (!gorunur(K, g, B[0], B[1], B[2] + 60)) { let x = B[0], y = B[1]; for (let i = Y.length - 1; i >= 0; i -= 3) { const n = Y[i]; gizli += Math.hypot(n[0] - x, n[1] - y); x = n[0]; y = n[1]; if (gorunur(K, g, x, y, n[2] + 60)) break; } }
    return { gizli, yer };
  }
  // Rakip bilinen yerinden hangi yöne koşsa en erken kaç birimde görünür olur (12 yön; açık alanda küçük, dar sokakta büyük). Duyulan yer kesin değildir:
  // sandığın içine düşerse en yakın yürünebilir yerden başlanır.
  const YON12 = []; for (let i = 0; i < 12; i++) YON12.push([Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]);
  function acilma(B, ag, K, g, son) {
    const i0 = ag.kat > 1 ? hucreBul(ag, B[0], B[1], B[2]) : hucreBul(ag, B[0], B[1]); if (i0 < 0) return 0;
    const c0 = i0 % ag.n, bz = ag.z[i0], bx = ag.x0 + (c0 % ag.nx + 0.5) * HUCRE, by = ag.y0 + (Math.floor(c0 / ag.nx) + 0.5) * HUCRE; if (gorunur(K, g, bx, by, ag.z[i0] + 60)) return 0;
    let en = son;
    for (const [cx, cy] of YON12) for (let u = 32; u < en; u += 32) {
      const x = bx + cx * u, y = by + cy * u, j = zeminNo(ag, x, y, bz), z = j < 0 ? NaN : ag.z[j];
      if (z !== z) break; if (gorunur(K, g, x, y, z + 60)) { en = u; break; }
    }
    return en;
  }
  // Fırsat var mı: { no, hedef }. Elinde bomba varken yakalanan ölür: rakibin ortaya çıkması bombayı alıp atıp silaha dönmekten (BOMBA_SN) uzun sürmeli.
  // Haberler hep aynı yerden geliyorsa rakip orada duruyordur; bir süredir adım sesi gelmiyorsa bekliyor ya da sessiz yürüyordur: daha kısa yol da yeter, bomba olduğu yere
  // atılır. Koşuyorsa patladığı anda varacağı yere atılır.
  const BOMBA_SN = 2.4, KOSU = 215, ACIK = 96;
  function bombaSec(b, m, o, ag, g) {
    const var_ = tur => b.bomba.find(i => SIM.SILAHLAR[i].atma.tur === tur && o.cephane[i].sarjor > 0);
    const isik = var_('isik'), parca = var_('parca'), sis = var_('duman');
    // Rakibin bilinen yeri: son haber ya da tur başında doğuş yeri (bunu herkes bilir; b.acilis: bu turda öyle bir atış denenecek mi)
    const ts = m.sc.turSure - m.sure, basta = !b.sonYer && b.acilis && ts < 1.2, yas = basta ? ts : b.zaman - b.sonBilgi, D = m.harita.dogus, B = basta ? (Math.hypot(D[0].p[0] - o.p[0], D[0].p[1] - o.p[1]) > Math.hypot(D[1].p[0] - o.p[0], D[1].p[1] - o.p[1]) ? D[0] : D[1]).p : b.sonYer;
    if (B && yas < 2.6 && (isik !== undefined || parca !== undefined)) {
      const u = Math.hypot(B[0] - o.p[0], B[1] - o.p[1]); if (u < 230 || u > (basta ? 1900 : 1300)) return null;
      const K = m.harita.kutular, no = isik !== undefined && (parca === undefined || rnd(b) < 0.5) ? isik : parca, duruyor = !basta && b.durak[3] - b.durak[2] > 0.9, sessiz = duruyor || (!basta && yas > 0.75 && u < 1000 * b.sv.duyma);
      const G = gelis(B, o, ag, K, g); if (!G || G.gizli < KOSU * (duruyor ? 1 : sessiz ? 1.4 : BOMBA_SN)) return null;
      if (acilma(B, ag, K, g, ACIK) < ACIK) return null;   // bir yana birkaç adım atsa görünecek: elinde bomba varken çıkar
      const yol = sessiz ? 0 : Math.min(G.gizli, KOSU * (yas + 2.5)) * (basta ? 0.75 + rnd(b) * 0.5 : 1), P = G.yer(yol);
      if (no === parca) return { no, hedef: P, pay: basta ? 200 : 130 };
      const H = G.yer(yol + 140); return { no, hedef: [H[0], H[1], H[2] + 50], goz: [P[0], P[1], P[2] + 64], pay: basta ? 200 : 170 };   // gideceği yöne, gözünün önüne
    }
    if (sis !== undefined && !b.sonYer && b.hal === 'ara' && b.yol && m.sc.turSure - m.sure < 8) {   // tur başı: gideceği yolun açığını sisle kapatır
      const Y = b.yol; for (let i = Math.min(Y.length - 1, b.yolI + 44); i > b.yolI; i--) { const u = Math.hypot(Y[i][0] - o.p[0], Y[i][1] - o.p[1]); if (u > 330 && u < 620) return { no: sis, hedef: [Y[i][0], Y[i][1], Y[i][2]], pay: 150 }; }
    }
    return null;
  }
  // Planın sıradaki denemesi: bu açı ve güçle bulunduğu yerden atsa nereye düşer? En iyisi planda kalır; kendine zarar veren atış seçilmez.
  function deneBir(p, o, m) {
    const K = m.harita.kutular, [a, guc] = DENEME[p.i++], y = Math.atan2(p.hedef[1] - o.p[1], p.hedef[0] - o.p[0]) / DER, r = dene(o, p.no, y, a, guc, m), u = Math.hypot(r[0] - p.hedef[0], r[1] - p.hedef[1], (r[2] - p.hedef[2]) * 0.6), yer = [r[0], r[1], r[2] + 2];
    if (u >= p.en || Math.hypot(r[0] - o.p[0], r[1] - o.p[1]) <= 200 || (p.goz && !BOMBA.acik(K, yer, p.goz))) return;
    if (p.tur === 'parca' && BOMBA.parcaHasar(yer, o, m.A, K, SIM.SILAHLAR[p.no].hasar) > 3) return;
    if (p.tur === 'isik' && !p.doner && BOMBA.korluk(yer, Object.assign({}, o, { yaw: y, pitch: 0 }), m.A, K) > 1) return;
    p.en = u; p.pitch = a; p.pim = guc; p.yaw = y; p.dus = yer;
  }
  // Bir tik. Dönüş: bomba işi sürüyorsa plan, yoksa null. asama: 0 hesaplıyor (yürümeyi sürdürür), 1 bombayı alıyor ve nişanlıyor, 2 pim çekili.
  function bombaci(b, m, o, ag, g, dt, fark) {
    let p = b.bm;
    if (!p) {
      if (fark || b.gor || !b.bomba.length || b.zaman < b.bmSonra || o.doldur > 0 || !o.yerde || o.kor > KOR_ESIK) return null;
      b.bmSonra = b.zaman + 0.4; const s = bombaSec(b, m, o, ag, g); if (!s) return null;
      p = b.bm = { no: s.no, tur: SIM.SILAHLAR[s.no].atma.tur, doner: rnd(b) < (b.sv.sakin || 0), hedef: s.hedef, goz: s.goz || null, pay: s.pay, asama: 0, i: 0, en: 1e9, pitch: 0, pim: 1, yaw: Math.atan2(s.hedef[1] - o.p[1], s.hedef[0] - o.p[0]) / DER, sure: 0 };
    }
    p.sure += dt;
    if (p.asama === 0) {
      if (fark) { b.bm = null; b.bmSonra = b.zaman + 2; return null; }
      deneBir(p, o, m);
      if (p.i >= DENEME.length) { if (p.en < p.pay) { p.asama = 1; p.sure = 0; p.i = -1; } else { b.bm = null; b.bmSonra = b.zaman + 1.2; return null; } }
      return p;
    }
    const elde = o.silah === p.no, atildi = o.cephane[p.no].sarjor <= 0;
    if (atildi || p.sure > 3 || (fark && p.asama === 1)) {   // atıldı, uzadı ya da rakip çıktı: silaha dön
      if (atildi) {
        b.bomba = b.bomba.filter(i => i !== p.no);
        const patlar = b.zaman + (p.tur === 'isik' ? BOMBA.ISIK.sure : p.tur === 'parca' ? BOMBA.PARCA.sure : 0);
        if (patlar > b.zaman) b.kovalaT = patlar;   // patlayana kadar siperde bekler, sonra üstüne yürür
        if (p.tur === 'isik' && p.doner) { b.sakinBas = patlar - 0.1 - 1.6 / (b.sv.donus * 0.55); b.sakinSon = patlar + 0.04; b.sakinDus = p.dus; b.sakinYan = rnd(b) < 0.5 ? 160 : -160; }   // tam patlarken arkasını döner
      }
      b.bm = null; b.bmSonra = b.zaman + 1.5; return null;
    }
    // yürürken hesaplamıştı: durunca, bombayı çekerken aynı denemeleri durduğu yerden yineler
    if (p.i < 0) { if (Math.hypot(o.v[0], o.v[1]) < 5) { p.i = 0; p.en = 1e9; } }
    else if (p.i < DENEME.length) { deneBir(p, o, m); if (p.i >= DENEME.length && p.en >= p.pay) { b.bm = null; b.bmSonra = b.zaman + 0.8; return null; } }
    p.elde = elde;
    return p;
  }

  const KOR_ESIK = 0.6;   // bundan uzun körlük kaldıysa bir şey göremez (ekran beyazdır)
  const yonV = [0, 0];
  // Botun bir tiki. m: maç, ben: botun sıra numarası, E: bir önceki tikin olayları (duymak için). Bakışı çevirir, komutu döndürür.
  function adim(b, m, ben, dt, E) {
    const k = b.k;
    k.ileri = 0; k.yan = 0; k.zipla = false; k.comel = false; k.yuru = false; k.ates = false; k.atesBas = false; k.doldur = false; k.silah = -1; k.durbun = false;
    const o = m.o[ben], A = m.A, sv = b.sv, K = m.harita.kutular;
    b.zaman += dt;
    if (m.tur !== b.tur || (m.evre === 'don' && b.evre !== 'don') || (m.kip !== 'tur' && m.canNo[ben] !== b.canNo)) turBasi(b, m, ben);
    const q = m.o[rakipSec(b, m, ben)];
    b.evre = m.evre;
    if (!o.canli || m.evre === 'bitti') return k;
    const ag = agKur(m.harita), s = SIM.SILAHLAR[o.silah], c = o.cephane[o.silah], g = SIM.goz(o, A, false), oyna = m.evre === 'oyna';

    // --- rakibin izi (algı gecikmesi için halka) ---
    const R = b.iz, ri = (b.izI = (b.izI + 1) % IZ_N) * 6;
    R[ri] = q.p[0]; R[ri + 1] = q.p[1]; R[ri + 2] = q.p[2]; R[ri + 3] = q.comelT; R[ri + 4] = q.v[0]; R[ri + 5] = q.v[1];

    // --- görme: iki tikte bir; kafa, göğüs ve bacak için görüş hattı ---
    if ((b.sayac++ & 1) === 0) {
      b.gor = 0;
      if (q.canli && oyna && !(o.kor > KOR_ESIK)) {
        const aci = Math.atan2(q.p[1] - g[1], q.p[0] - g[0]) / DER, fov = o.durbun > 0 ? 44 : sv.fov;
        const ustte = Math.hypot(q.p[0] - g[0], q.p[1] - g[1]) < 46 && q.p[2] > o.p[2] + 40;   // tepesindeki rakibi ancak yukarı bakıyorsa görür
        if (ustte ? o.pitch > 40 : Math.abs(aciFark(aci - o.yaw)) <= fov / 2) {
          const cz = q.comelT * 18, sis = m.W && m.W.duman.length > 0;   // sis: bakış çizgisi bulutun içinden yeterince uzun geçiyorsa görünmez
          for (const [bit, z] of [[1, 66 - cz], [2, 52 - cz], [4, q.comelT > 0.5 ? 8 : 17]]) if (gorunur(K, g, q.p[0], q.p[1], q.p[2] + z) && !(sis && BOMBA.dumanKapali(m.W, g, [q.p[0], q.p[1], q.p[2] + z]))) b.gor |= bit;
        }
      }
    }
    if (b.gor) {
      if (b.gorulen === 0) {   // yeni karşılaşma: tepki süresi ve nişan alınacak bölge seçilir
        // az önce gördüğü ya da duyduğu rakibe daha çabuk tepki verir; ama hiçbir düzey 0,12 saniyeden hızlı değildir
        b.tepki = Math.max(0.12, sv.tepki * (0.8 + 0.4 * rnd(b)) * (b.zaman - b.sonGorus < 0.7 ? 0.45 : 1) * (b.zaman - b.sonBilgi < 1.5 ? 0.85 : 1));
        b.bolge = s.durbun ? 'govde' : rnd(b) < sv.kafa ? 'kafa' : 'govde';
        b.comelKarar = rnd(b) < sv.comel;
        const ya = Math.atan2(q.p[1] - g[1], q.p[0] - g[0]) / DER;
        b.savruk = Math.min(2, Math.abs(aciFark(ya - o.yaw)) / 40);   // uzak açıdan dönüş ilk anda savruk olur
      }
      b.gorulen += dt; b.sonGorus = b.zaman; b.gorYer[0] = q.p[0]; b.gorYer[1] = q.p[1]; b.gorYer[2] = q.p[2];
    } else {
      // göz ucuyla kısa bir an görüp (tepki süresi dolmadan) gözden kaçırdıysa unutmaz: tepki süresi dolunca gördüğü yere döner
      if (b.gorulen >= 0.05 && b.gorulen < b.tepki) { b.izlenim = [b.gorYer[0], b.gorYer[1], b.gorYer[2]]; b.izlenimT = b.zaman + b.tepki - b.gorulen; }
      b.gorulen = 0;
    }
    const fark = b.gor !== 0 && b.gorulen >= b.tepki;   // rakibi fark etti ve tepki süresi doldu
    if (b.izlenim && (fark || b.zaman >= b.izlenimT)) {
      if (!fark && oyna && q.canli) { b.sonYer = b.izlenim; b.sonBilgi = b.zaman; if (b.hal !== 'ara') b.hal = 'ara'; }
      b.izlenim = null;
    }
    if (fark) { if (!b.sonYer) b.sonYer = [0, 0, 0]; b.sonYer[0] = q.p[0]; b.sonYer[1] = q.p[1]; b.sonYer[2] = q.p[2]; b.sonBilgi = b.zaman; b.sonFark = b.zaman; b.tahmin[0] = q.p[0]; b.tahmin[1] = q.p[1]; b.tahmin[2] = q.p[2]; yerNot(b, q.p[0], q.p[1], b.uzak); }
    else if (b.farkOnce) b.kovalaT = b.zaman + 0.25 + rnd(b) * 3 * sv.sabir;   // rakip gözden kayboldu: hemen koşmaz, kaybolduğu köşeye nişanlı bir süre bekler
    b.farkOnce = fark;

    // --- duyma ve acı: rakibin sesleri ve yenen mermi, rakibin yerini aşağı yukarı bildirir ---
    if (E && oyna) {
      for (let i = 0; i < E.length; i++) {
        const e = E[i];
        if (e.kim === ben && (e.t === 'ates' || e.t === 'bicak') && e.hedef >= 0) b.etkisiz = 0;   // vurdu: çatışma etkili
        if (!(e.kim >= 0) || !m.karsi(ben, e.kim)) continue;   // kendisi, takım arkadaşı ya da maç olayı
        const z = m.o[e.kim], u = Math.hypot(z.p[0] - o.p[0], z.p[1] - o.p[1]);
        const r = (e.t === 'ates' ? (SIM.SILAHLAR[e.silah].sinif === 'tabanca' && SIM.SILAHLAR[e.silah].kod === 'igne' ? 1400 : 3000) : e.t === 'adim' ? 1100 : e.t === 'inis' || e.t === 'zipla' ? 700 : e.t === 'firlat' ? 600 : e.t === 'doldur' ? 500 : e.t === 'bicak' ? 400 : 0) * sv.duyma;   // susturuculu tabanca daha yakından duyulur
        if (r > 0 && u < r && !fark) {
          const sap = 30 + u * 0.06;
          haberVer(b, z.p[0] + (rnd(b) * 2 - 1) * sap, z.p[1] + (rnd(b) * 2 - 1) * sap, z.p[2], haberGec(b, 0.6));
        }
      }
    }
    // yenen mermi: geldiği yönü ve aşağı yukarı yeri bildirir (oyuncunun ekranındaki hasar yönü oku gibi). Bomba hasarı rakibin yerini söylemez.
    const bombadan = !!E && E.some(e => e.t === 'patla' && e.hasar[ben] > 0) && !E.some(e => (e.t === 'ates' || e.t === 'bicak') && e.kim !== ben && e.hedef >= 0);
    if (o.can < b.can && !bombadan && !fark && q.canli) {
      const v = E && m.o.length > 2 ? E.find(e => (e.t === 'ates' || e.t === 'bicak') && e.hedef === ben) : null, z = v ? m.o[v.kim] : q, u = Math.hypot(z.p[0] - o.p[0], z.p[1] - o.p[1]), sap = 20 + u * 0.04;   // 2v2: vuran öteki rakip olabilir
      haberVer(b, z.p[0] + (rnd(b) * 2 - 1) * sap, z.p[1] + (rnd(b) * 2 - 1) * sap, z.p[2], haberGec(b, 0.6));
    }
    b.can = o.can;
    // Etkisiz çatışma: rakibi görüp ateş ettiği halde bir süredir vuramıyorsa (uzakta, siperin ardından yalnız kafası görünen rakip)
    // yerinde sayıp boşa ateş etmez; kısa bir süre üstüne yürür, yaklaşınca yeniden dener.
    if (fark && oyna && !s.yakin) {
      if (b.ilerle > 0) { b.ilerle -= dt; if (b.ilerle <= 0 || b.uzak < 420) { b.ilerle = 0; b.etkisiz = b.inatSure * 0.4; } }
      else {
        if (!(b.inatSure > 0)) b.inatSure = (sv.inat || 3) * (0.8 + 0.5 * rnd(b));
        b.etkisiz += dt;
        if (b.etkisiz > b.inatSure && b.uzak > 480) { b.ilerle = 0.8 + rnd(b) * 0.9; b.inatSure = (sv.inat || 3) * (0.8 + 0.5 * rnd(b)); b.kalan = 0; }
      }
    } else if (b.ilerle > 0 || b.zaman - b.sonGorus > 2) { b.ilerle = 0; if (b.zaman - b.sonGorus > 2) b.etkisiz = 0; }
    // temas: rakip gövdesine değiyor ya da tepesinde duruyorsa yerini öğrenir
    if (oyna && q.canli && !fark && b.zaman >= b.temasT && Math.abs(q.p[0] - o.p[0]) < 34 && Math.abs(q.p[1] - o.p[1]) < 34 && Math.abs(q.p[2] - o.p[2]) < 80) {
      haberVer(b, q.p[0], q.p[1], q.p[2], haberGec(b, 0.5)); b.temasT = b.zaman + 0.25;
    }
    // vadesi gelen haberler: son görüşten eski olan atılır
    while (b.haberler.length && b.haberler[0][0] <= b.zaman) {
      const hb = b.haberler.shift();
      if (!fark && oyna && q.canli && hb[1] > b.sonFark) { b.sonYer = [hb[2], hb[3], hb[4]]; b.sonBilgi = b.zaman; yerNot(b, hb[2], hb[3], Math.hypot(hb[2] - o.p[0], hb[3] - o.p[1])); if (b.hal !== 'ara') b.hal = 'ara'; }
    }

    // --- nişan hedefi ---
    b.hata[0] += -b.hata[0] * dt / 0.25 + sv.titreme * (1 + b.savruk) * Math.sqrt(2 * dt / 0.25) * gauss(b);
    b.hata[1] += -b.hata[1] * dt / 0.25 + sv.titreme * (1 + b.savruk) * 0.7 * Math.sqrt(2 * dt / 0.25) * gauss(b);
    if (b.savruk > 0) { b.savruk -= dt / 0.3; if (b.savruk < 0) b.savruk = 0; }
    let yT = b.bakY, pT = b.bakP, aciYari = 1, onY = 0, onP = 0;
    if (fark) {
      const gi = (((b.izI - Math.round(sv.gecikme / dt)) % IZ_N + IZ_N) % IZ_N) * 6, ong = sv.gecikme * sv.ongoru;
      const ex = R[gi] + R[gi + 4] * ong, ey = R[gi + 1] + R[gi + 5] * ong, ez = R[gi + 2], ec = R[gi + 3] * 18;
      let bolge = b.bolge;
      if (bolge === 'kafa' && !(b.gor & 1)) bolge = b.gor & 2 ? 'govde' : 'bacak';
      else if (bolge === 'govde' && !(b.gor & 2)) bolge = b.gor & 1 ? 'kafa' : 'bacak';
      const tz = ez + (bolge === 'kafa' ? 66 - ec : bolge === 'govde' ? 50 - ec : 14);
      const dx = ex - g[0], dy = ey - g[1], dz = tz - g[2], yatay = Math.hypot(dx, dy), ds = SIM.desen(s, o.sekme);
      b.uzak = Math.hypot(yatay, dz);
      aciYari = Math.atan2(bolge === 'kafa' ? 4.5 : bolge === 'govde' ? 8 : 7, b.uzak) / DER;
      yT = Math.atan2(dy, dx) / DER + b.hata[0] + ds[0] * A.sekmeOlcek * sv.sekme;
      pT = Math.atan2(dz, yatay) / DER + b.hata[1] - ds[1] * A.sekmeOlcek * sv.sekme;
      b.bakY = yT; b.bakP = pT;
      // Kendi hareketi hedefi görüşte kaydırır (yakında çok hızlı). Oyuncu kendi adımını bilir; düzeyi ölçüsünde nişanına katar.
      const kendi = sv.kendi || 0, r2 = yatay * yatay;
      if (kendi > 0 && r2 > 256) {
        onY = (dy * o.v[0] - dx * o.v[1]) / r2 * dt / DER * kendi;
        onP = (-yatay * o.v[2] + dz * (dx * o.v[0] + dy * o.v[1]) / yatay) / (r2 + dz * dz) * dt / DER * kendi;
      }
    } else {
      // rakip görünmüyorken: yakın zamanda bilinen yerine, yoksa gidilen yola, beklerken beklenen yöne bakar
      let n = null, yolda = false;
      if (b.sonYer && (b.zaman - b.sonBilgi < 2.5 || (b.zaman - b.sonBilgi < 4 && gorunur(K, g, b.sonYer[0], b.sonYer[1], b.sonYer[2] + 60)))) n = b.sonYer;
      else if (b.hal === 'tut' && b.bak) n = b.bak;
      else if (b.yol) { n = b.yol[Math.min(b.yol.length - 1, b.yolI + 9)]; yolda = !b.sonYer && b.hal === 'ara'; }
      else if (b.bak) n = b.bak;
      if (n) {
        const dx = n[0] - g[0], dy = n[1] - g[1], yatay = Math.hypot(dx, dy);
        const bilinen = n === b.sonYer;   // rakibin bilinen yeri yakında (hatta tepede) olabilir; yol noktaları için yakındaki nokta atlanır
        if (yatay > (bilinen ? 6 : 90)) b.bakY = Math.atan2(dy, dx) / DER;
        if (bilinen || yatay > 90) { const sinir = bilinen ? 80 : 25; b.bakP = Math.max(-sinir, Math.min(sinir, Math.atan2(n[2] + 60 - g[2], Math.max(yatay, 1)) / DER)); }
      }
      // rakipten haber yokken yürürken sağa sola bakınır: yalnız gittiği yöne bakmaz, yanından geçtiği yerleri de görür
      if (yolda && oyna && sv.tara) { b.taraFaz += dt * 6.2832 / 2.2; yT = b.bakY + sv.tara * Math.sin(b.taraFaz); } else yT = b.bakY;
      pT = b.bakP;
      if (b.gor !== 0) { yT = o.yaw; pT = o.pitch; }   // gözüne rakip çarptı: tepki süresi dolana kadar bakışını başka yöne çevirmez
    }
    // --- bomba: elinde ya da atmak üzereyse bakış ve tuşlar ona göredir ---
    const bm = oyna && b.bomba.length ? bombaci(b, m, o, ag, g, dt, fark) : null, atiyor = !!bm && bm.asama > 0;
    if (atiyor) { yT = bm.yaw + b.hata[0] * 0.6; pT = bm.pitch + b.hata[1] * 0.6; onY = onP = 0; }
    else if (!fark && b.gor === 0 && b.zaman >= b.sakinBas && b.zaman < b.sakinSon) {   // kendi ışığı patlamak üzere: o an bulunacağı yerden görecekse arkasını döner (atarken duvarın arkasındaydı, bu arada yürüdü)
      const f = b.sakinSon - b.zaman; if (BOMBA.acik(K, b.sakinDus, [g[0] + o.v[0] * f, g[1] + o.v[1] * f, g[2]])) { yT = Math.atan2(b.sakinDus[1] - o.p[1], b.sakinDus[0] - o.p[0]) / DER + b.sakinYan; pT = 0; }
    }
    // --- bakışı çevir: hedefe üstel yaklaşır, en yüksek dönüş hızıyla sınırlı ---
    const dY = aciFark(yT - o.yaw), dP = pT - o.pitch, kat = 1 - Math.exp(-sv.donus * (fark ? 1 : 0.55) * dt);
    let aY = dY * kat + onY, aP = dP * kat + onP;
    const enAdim = sv.enHiz * dt, bu = Math.hypot(aY, aP);
    if (bu > enAdim) { aY *= enAdim / bu; aP *= enAdim / bu; }
    o.yaw += aY; o.pitch += aP;
    if (o.yaw > 360) o.yaw -= 360; else if (o.yaw < -360) o.yaw += 360;
    if (o.pitch > 89) o.pitch = 89; else if (o.pitch < -89) o.pitch = -89;

    // --- silah: doldurma, değiştirme, dürbün, ateş ---
    const ana = o.elde ? o.elde[0] : 0, yanAday = o.elde && o.elde.length > 1 ? o.elde[1] : -1, yan = yanAday >= 0 && SIM.SILAHLAR[yanAday].yuva === 2 ? yanAday : -1, yakin = b.uzak < 260;   // yan silah yalnız tabancadır (bıçağa geçmez)
    const sakin = b.zaman - b.sonGorus > 1.6;
    if (ana !== b.anaNo) { if (b.anaNo >= 0) { b.kalan = 0; b.araSure = 0; b.bosKarar = 0; b.durbunBekle = 0; b.sonAtisNo = o.atisNo; } b.anaNo = ana; }   // elindeki ana silah değişti (Silah Yarışı'nda her basamakta)
    const mermi = i => (i >= 0 ? o.cephane[i].sarjor + o.cephane[i].yedek : 0);
    if (atiyor) {   // bombayı al, dur, nişan oturunca pimi çek, sonra bırak
      if (!bm.elde) k.silah = bm.no;
      else if (o.cek <= 0 && o.sonraki <= 0) {
        if (bm.asama === 1 && bm.i >= DENEME.length && Math.hypot(dY * Math.cos(o.pitch * DER), dP) < 1.6 && Math.hypot(o.v[0], o.v[1]) < 40) { bm.asama = 2; bm.sure = 0; bm.tut = 0.14 + rnd(b) * 0.12; }
        if (bm.asama === 2 && bm.tut > 0) { bm.tut -= dt; k.ates = (bm.pim & 1) > 0; k.durbun = (bm.pim & 2) > 0; }
      }
    } else if (s.atma) { k.silah = ana; }
    else if (o.doldur <= 0) {
      if (c.sarjor <= 0) {
        if (b.bosKarar === 0) b.bosKarar = rnd(b) < sv.yanSilah ? 2 : 1;   // şarjör bitti: bir kez karar ver (2: tabancaya geç)
        const yanDolu = yan >= 0 && o.silah !== yan && o.cephane[yan].sarjor > 0;
        if (yanDolu && (c.yedek <= 0 || (fark && b.bosKarar === 2))) k.silah = yan;
        else if (c.yedek > 0) k.doldur = true;
        else if (o.silah !== ana && mermi(ana) > 0) k.silah = ana;
        else if (yan >= 0 && o.silah !== yan && mermi(yan) > 0) k.silah = yan;
        else if (!s.yakin && mermi(ana) + mermi(yan) <= 0) { const bi = o.elde ? o.elde.find(i => SIM.SILAHLAR[i].yakin) : undefined; if (bi !== undefined) k.silah = bi; }   // hiç mermi kalmadı: bıçak
      } else {
        b.bosKarar = 0;
        if (sakin && c.sarjor < s.sarjor * 0.5 && c.yedek > 0) k.doldur = true;
        else if (sakin && o.silah !== ana && mermi(ana) > 0) k.silah = ana;
      }
    }
    if (s.durbun) {
      const iste = (fark && b.uzak > 220) || (b.hal === 'tut' && oyna);
      if (b.durbunBekle > 0) b.durbunBekle -= dt;
      else if (o.cek <= 0 && o.doldur <= 0 && o.durbunGeri === 0) {
        if (iste && o.durbun === 0) { k.durbun = true; b.durbunBekle = 0.25; }
        else if (!iste && o.durbun > 0 && b.zaman - b.sonGorus > (b.yuruyor ? 0.35 : 1.2)) { k.durbun = true; b.durbunBekle = 0.12; }   // yürüyecekse dürbünü çabuk kapatır
      }
    }
    const hiz = Math.hypot(o.v[0], o.v[1]), hizOran = hiz / SIM.tabanHiz(o, s, A);
    // Koşarak ateş: yalnız koşarkenki dağılma o uzaklıkta gövdeyi hâlâ tutturuyorsa (hafif makineliyle yakında; tüfekle ancak burun buruna).
    const kosarak = (yakin || (sv.kos > 1 && b.uzak < 260 * sv.kos)) && s.oto && !!s.sapma && (s.sapma.dur + s.sapma.kos) * SIM.DERECE < Math.atan2(8, b.uzak) / DER * 2.2 * (sv.kos || 1);
    if (s.yakin) {   // bıçak (yalnız mermi bitince): menzile girince savurur; rakip arkasını dönmüşse saplar
      if (fark && oyna && o.cek <= 0 && o.sonraki <= 0 && Math.hypot(dY * Math.cos(o.pitch * DER), dP) < 14) {
        const dx = q.p[0] - o.p[0], dy = q.p[1] - o.p[1], dl = Math.hypot(dx, dy) || 1, arkada = (dx * Math.cos(q.yaw * DER) + dy * Math.sin(q.yaw * DER)) / dl > 0.6;
        // bıçağın izi kalındır: gövde kutusuna menzil + 32 birim merkez uzaklığından erişir; bot biraz içeriden vurur
        if (arkada && b.uzak < s.yakin.sapla.menzil + 26) k.durbun = true;
        else if (b.uzak < s.yakin.kes.menzil + 26) { k.ates = true; k.atesBas = true; }
      }
    } else if (fark && oyna && !s.atma && c.sarjor > 0 && o.doldur <= 0 && o.cek <= 0 && !(b.ilerle > 0)) {   // ilerlerken ateş etmez (koşarken mermi tutmaz)
      const hata = Math.hypot(dY * Math.cos(o.pitch * DER), dP), tol = Math.max(0.3, aciYari * sv.izin);
      const durgun = hizOran < 0.34 || kosarak || (!sv.karsiDur && hizOran < 0.75);   // silah hızının %34'ünün altında hız isabeti bozmaz
      let hazir = hata < tol && durgun;
      if (s.durbun && b.uzak > 220) hazir = hazir && o.durbun > 0 && o.durbunT >= 1;
      if (s.oto) {
        // Düzeltemediği sekme (derece): seri uzadıkça büyür. Hedefi kaçıracak kadar büyüyünce seriyi keser; yeni seriye silah toparlanınca başlar.
        const dz = SIM.desen(s, o.sekme), sapan = Math.hypot(dz[0], dz[1]) * A.sekmeOlcek * (1 - sv.sekme);
        if (b.kalan > 0) {
          if (o.atisNo !== b.sonAtisNo) { b.kalan -= o.atisNo - b.sonAtisNo; b.seriAtis += o.atisNo - b.sonAtisNo; b.sonAtisNo = o.atisNo; }
          if (b.seriAtis >= 2 && sapan > aciYari * sv.seriKat) b.kalan = 0;
          if (b.kalan <= 0) {
            b.kalan = 0; b.araSure = 0.16 + rnd(b) * 0.2;
            if (!yakin && rnd(b) < sv.kacamak) { b.kacSure = b.araSure + 0.12; b.yanYon = rnd(b) < 0.5 ? -1 : 1; }
          } else if (hata < tol * 2.5) k.ates = true;
        } else if (b.araSure > 0) b.araSure -= dt;
        else if (hazir && sapan < Math.max(0.25, aciYari * 0.8)) {
          b.kalan = b.uzak < 350 ? s.sarjor : arasi(b, b.uzak < 800 ? sv.orta : sv.uzak); b.seriAtis = 0; b.sonAtisNo = o.atisNo;
          k.ates = true; k.atesBas = true;
        }
      } else if (hazir && b.zaman >= b.sonrakiTik && o.sonraki <= 0 && SIM.atisCezasi(o, s) < (yakin ? 52 : 12)) {
        k.ates = true; k.atesBas = true;
        b.sonrakiTik = b.zaman + 0.1 + rnd(b) * 0.12 + (sv.karsiDur ? 0 : 0.12);
        if (!s.durbun && !yakin && rnd(b) < sv.kacamak * 0.5) { b.kacSure = 0.2 + rnd(b) * 0.12; b.yanYon = rnd(b) < 0.5 ? -1 : 1; }
      }
    } else if (!fark) { b.kalan = 0; }

    // --- hareket ---
    let wx = 0, wy = 0;
    if (!oyna) { /* tur başı bekleyişi ve tur sonu: yerinde durur */ }
    else if (atiyor && bm.asama === 1 && !fark) { const v = Math.hypot(o.v[0], o.v[1]); if (v > 22) { wx = -o.v[0] / v; wy = -o.v[1] / v; } }   // atarken durur (koşarken atış başka yere düşer)
    else if (atiyor && bm.asama === 2) { /* pim çekili: yerinde */ }
    else if (fark) {
      const ex = q.p[0] - o.p[0], ey = q.p[1] - o.p[1], eu = Math.hypot(ex, ey) || 1, sx = ey / eu, sy = -ex / eu, kenar = ag.kat > 1 ? 24 : undefined;   // (sx, sy): rakibe göre sağ. kenar: yana kaçarken surdan ya da damdan aşağı düşmez
      if (s.yakin || b.ilerle > 0) {   // bıçakla ya da etkisiz çatışmadan sonra: yol açıksa dosdoğru üstüne; arada engel varsa çevresinden dolaşır
        if (duzYol(K, o.p, q.p[0], q.p[1], ag.kat > 1 ? q.p[2] : undefined) || !yolIzle(b, o, ag, K, q.p[0], q.p[1], dt, yonV, q.p[2])) { wx = ex / eu; wy = ey / eu; }
        else { wx = yonV[0]; wy = yonV[1]; }
        if (sv.zikzak && b.uzak > 170) {   // zikzak: nişan alana zor hedef olur; yan yol kapalıysa öbür yana kırar
          b.zikT -= dt; if (b.zikT <= 0) { b.zikT = 0.28 + rnd(b) * 0.3; b.sekYon = -b.sekYon; }
          const y = b.sekYon * 0.85 * sv.zikzak, zx = wx - wy * y, zy = wy + wx * y, zl = Math.hypot(zx, zy); if ((b.sayac & 3) === 0 && !duzYol(K, o.p, o.p[0] + zx / zl * 50, o.p[1] + zy / zl * 50, undefined, kenar)) b.sekYon = -b.sekYon; else { wx = zx / zl; wy = zy / zl; }
        }
      }
      else if (kosarak || (o.doldur > 0 && sv.kacamak > 0.25)) {   // koşarak ateş ya da açıkta şarjör değiştirme: sağa sola kaç
        if (b.yanSure <= 0) { b.yanYon = rnd(b) < 0.5 ? -1 : 1; b.yanSure = 0.3 + rnd(b) * 0.4; }
        b.yanSure -= dt;
        if (!duzYol(K, o.p, o.p[0] + sx * b.yanYon * 40, o.p[1] + sy * b.yanYon * 40, undefined, kenar)) b.yanYon = -b.yanYon;
        wx = sx * b.yanYon; wy = sy * b.yanYon;
      } else if (b.kacSure > 0) {   // seriler arasında yana kaç
        b.kacSure -= dt;
        if ((b.sayac & 15) === 0 && !duzYol(K, o.p, o.p[0] + sx * b.yanYon * 48, o.p[1] + sy * b.yanYon * 48, undefined, kenar)) b.yanYon = -b.yanYon;
        wx = sx * b.yanYon; wy = sy * b.yanYon;
      } else if (sv.karsiDur && hiz > 22) { wx = -o.v[0] / hiz; wy = -o.v[1] / hiz; }   // ters tuşla dur
      k.comel = b.comelKarar && s.oto && !s.yakin && b.kalan > 0 && b.seriAtis >= 2 && !kosarak && comelGorur(K, o, q, A);   // seri atarken çömelir (yakında da); koşarak ateş ederken çömelmez
    } else {
      let hedef = null;
      if (b.sonYer && b.zaman - b.sonBilgi < 9) { hedef = b.sonYer; if (b.hal !== 'ara') b.hal = 'ara'; }
      else {
        b.sonYer = null;
        if (!b.gezi) { b.gezi = geziSec(b, o, m.harita.noktalar || [], K, g); }
        hedef = b.gezi;
      }
      if (b.hal === 'tut') { b.tutSure -= dt; if (b.tutSure <= 0) { b.hal = 'ara'; b.gezi = null; } }
      else if (b.zaman < b.kovalaT) { /* kaybolduğu köşeyi tutuyor ya da attığı bombanın patlamasını bekliyor */ }
      else if (yolIzle(b, o, ag, K, hedef[0], hedef[1], dt, yonV, hedef[2] || 0)) {
        wx = yonV[0]; wy = yonV[1];
        k.yuru = hedef === b.sonYer && sv.sessiz > 0 && Math.hypot(hedef[0] - o.p[0], hedef[1] - o.p[1]) < 520 && ((b.tur * 7 + ben) % 10) / 10 < sv.sessiz;
      } else if (hedef === b.sonYer) { if (b.zaman - b.sonBilgi > 0.7) { b.sonYer = null; b.yol = null; } }   // bilinen yere varıldı: haber tazeyse kısa bir an oraya (tepesine de) bakar; rakip yoksa aramaya döner
      else if (b.hal === 'git-tut') { b.hal = 'tut'; b.yol = null; izleNoktasi(b, o, ag); }       // bekleme yerine varıldı
      else {   // gezi noktasına varıldı: bazen bekle, sonra yenisini seç
        b.yol = null;
        if (rnd(b) < sv.sabir) { b.hal = 'tut'; b.tutSure = sv.tut ? sv.tut[0] * 0.5 + rnd(b) * sv.tut[1] : 1.5 + rnd(b) * 3; izleNoktasi(b, o, ag); } else b.gezi = null;
      }
    }
    // takılma: yürümek isterken yerinde sayıyorsa zıpla, yolu yeniden hesapla, kısa süre yana kaç.
    // Rakibi görmeden yürürken ve bıçakla kovalarken (rakip erim dışındaysa) geçerlidir; ateş ederken yana kaçışlara karışmaz.
    if (oyna && (wx !== 0 || wy !== 0) && (!fark || b.ilerle > 0 || (s.yakin && b.uzak > s.yakin.kes.menzil + 26))) {
      {
        b.takilT += dt;
        if (b.takilT >= 0.5) {
          if (Math.hypot(o.p[0] - b.takilP[0], o.p[1] - b.takilP[1]) < 12) { k.zipla = true; b.yol = null; b.kacin = 0.3; b.kacinYon = rnd(b) < 0.5 ? -1 : 1; }
          b.takilP[0] = o.p[0]; b.takilP[1] = o.p[1]; b.takilT = 0;
        }
        if (b.kacin > 0) { b.kacin -= dt; const tx = wx; wx = wx * 0.4 - wy * b.kacinYon; wy = wy * 0.4 + tx * b.kacinYon; const l = Math.hypot(wx, wy) || 1; wx /= l; wy /= l; }
      }
    } else { b.takilT = 0; b.takilP[0] = o.p[0]; b.takilP[1] = o.p[1]; }
    b.yuruyor = wx !== 0 || wy !== 0;
    if (b.sekiyor && b.yuruyor && oyna && (!fark || (s.yakin && b.uzak > 260)) && !k.yuru && b.kacin <= 0) {   // sekerek koşu: önü düz ve açıksa boşluk basılı; havada hızına dik yöne basarak hızlanır (hep yolun bulunduğu yana)
      b.sekSure -= dt; if (b.sekSure <= 0) { b.sekSure = 0.12; b.sekAcik = duzYol(K, o.p, o.p[0] + wx * 150, o.p[1] + wy * 150, undefined, ag.kat > 1 ? 24 : undefined); }
      const hv = Math.hypot(o.v[0], o.v[1]);
      if (b.sekAcik && hv > 150) {
        k.zipla = true;
        if (!o.yerde) { const vx = o.v[0] / hv, vy = o.v[1] / hv, cap = vx * wy - vy * wx, ic = vx * wx + vy * wy; if (ic > 0.55) { const y = Math.abs(cap) < 0.02 ? b.sekYon : cap > 0 ? 1 : -1; b.sekYon = y; const f = hv > 430 ? 0.2 : 18 / hv; wx = -vy * y + vx * f; wy = vx * y + vy * f; const l = Math.hypot(wx, wy); wx /= l; wy /= l; } }
      }
    }
    if (b.yuruyor) {   // dünya yönünü bakışa göre tuşlara çevir
      const cy = Math.cos(o.yaw * DER), sy = Math.sin(o.yaw * DER), f = wx * cy + wy * sy, r = wx * sy - wy * cy;
      if (fark) { k.ileri = f > 0.38 ? 1 : f < -0.38 ? -1 : 0; k.yan = r > 0.38 ? 1 : r < -0.38 ? -1 : 0; }   // dövüşte sekiz yön (tuşlar)
      else { k.ileri = f; k.yan = r; }   // ararken bakındığı için yürüyüş yönü bakıştan bağımsızdır (tuşları sırayla basıp bırakmanın karşılığı)
    }
    return k;
  }

  return { SEVIYE, DUZEY, guc, yumusat, yeni, adim, agKur, yolBul, duzYol, gorunur };
});
