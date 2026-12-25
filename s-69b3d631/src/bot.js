// Meydan: bot (bilgisayar rakip). Oyuncuyla aynı benzetimi ve aynı komutları kullanır: yalnızca bakışını çevirir ve tuşlara "basar".
// Hile yoktur: rakibi ancak görüş hattı açıksa ve bakış açısının içindeyse görür, ayak sesini ve silah sesini duyar,
// tepki süresi vardır, nişanı gecikmeli ve titrektir, sekmeyi ancak bildiği kadar düzeltir. Saf mantıktır; Node'da da çalışır.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur(require('./sim.js'));
  else kok.BOT = kur(kok.SIM);
})(typeof self !== 'undefined' ? self : this, function (SIM) {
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
  const SEVIYE = {
    kolay: { ad: 'Kolay', tepki: 0.55, donus: 5, enHiz: 280, titreme: 1.4, gecikme: 0.22, ongoru: 0, kafa: 0.08, sekme: 0.62, seriKat: 5, izin: 2.2, orta: [6, 12], uzak: [4, 8], kacamak: 0, karsiDur: false, comel: 0.1, fov: 90, duyma: 0.5, sabir: 0.35, yanSilah: 0, sessiz: 0, kendi: 0.5, tara: 22, inat: 3.0 },
    orta: { ad: 'Orta', tepki: 0.38, donus: 8, enHiz: 460, titreme: 0.85, gecikme: 0.15, ongoru: 0.45, kafa: 0.3, sekme: 0.78, seriKat: 2.4, izin: 1.6, orta: [5, 9], uzak: [3, 5], kacamak: 0.3, karsiDur: true, comel: 0.3, fov: 100, duyma: 0.75, sabir: 0.4, yanSilah: 0.4, sessiz: 0.2, kendi: 0.75, tara: 34, inat: 3.0 },
    zor: { ad: 'Zor', tepki: 0.27, donus: 11, enHiz: 680, titreme: 0.5, gecikme: 0.11, ongoru: 0.75, kafa: 0.6, sekme: 0.9, seriKat: 1.6, izin: 1.2, orta: [4, 7], uzak: [2, 4], kacamak: 0.65, karsiDur: true, comel: 0.5, fov: 106, duyma: 0.9, sabir: 0.45, yanSilah: 0.8, sessiz: 0.5, kendi: 0.9, tara: 42, inat: 2.6 },
    usta: { ad: 'Usta', tepki: 0.18, donus: 14, enHiz: 950, titreme: 0.28, gecikme: 0.08, ongoru: 0.92, kafa: 0.85, sekme: 0.96, seriKat: 1.2, izin: 1, orta: [3, 6], uzak: [2, 3], kacamak: 0.85, karsiDur: true, comel: 0.6, fov: 110, duyma: 1, sabir: 0.5, yanSilah: 1, sessiz: 0.7, kendi: 0.97, tara: 42, inat: 2.2 }
  };

  function rnd(b) { let t = (b.rs = (b.rs + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function gauss(b) { let u = rnd(b); if (u < 1e-9) u = 1e-9; return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307179586 * rnd(b)); }
  const aciFark = a => { a %= 360; return a > 180 ? a - 360 : a < -180 ? a + 360 : a; };
  const arasi = (b, r) => r[0] + Math.floor(rnd(b) * (r[1] - r[0] + 1));

  // ---------- yürüme ağı: 16 birimlik hücreler; her hücrede oyuncu kutusunun durabildiği zemin yüksekliği ----------
  function agKur(harita) {
    if (harita.ag) return harita.ag;
    const K = harita.kutular, S = harita.sinir, x0 = S[0], y0 = S[1], nx = Math.ceil((S[2] - S[0]) / HUCRE), ny = Math.ceil((S[3] - S[1]) / HUCRE), n = nx * ny;
    const h = SIM.AYAR.en / 2, boy = SIM.AYAR.boy, bas = SIM.AYAR.basamak + 0.5, z = new Float32Array(n), dar = new Uint8Array(n);
    const s = { oran: 1, p: [0, 0, 0], n: [0, 0, 0], icte: false, tam: false };
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const i = iy * nx + ix, cx = x0 + (ix + 0.5) * HUCRE, cy = y0 + (iy + 0.5) * HUCRE;
      z[i] = NaN;
      if (!SIM.sigar(K, cx, cy, TAVAN, h, boy)) continue;
      SIM.supur(K, [cx, cy, TAVAN], [cx, cy, -16], h, boy, s);
      if (s.oran >= 1 || s.p[2] > EN_YUKSEK) continue;
      z[i] = s.p[2];
    }
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {   // duvar dibi ve basamak kenarı hücreler: yol buralardan uzak durmaya çalışır
      const i = iy * nx + ix;
      if (z[i] !== z[i]) continue;
      for (let d = 0; d < 8; d++) {
        const X = ix + DX[d], Y = iy + DY[d];
        if (X < 0 || Y < 0 || X >= nx || Y >= ny) { dar[i] = 1; break; }
        const zj = z[Y * nx + X];
        if (zj !== zj || Math.abs(zj - z[i]) > bas) { dar[i] = 1; break; }
      }
    }
    harita.ag = { x0, y0, nx, ny, z, dar, bas, g: new Float32Array(n), ust: new Int32Array(n), damga: new Uint32Array(n), nesil: 0, H: [], HF: [] };
    return harita.ag;
  }
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

  // (x, y)'nin hücresi. zo verilirse (oyuncunun gerçek yüksekliği) o yükseklikteki en yakın hücre aranır: sandığın dibinde duran
  // oyuncunun hücresi ağda "sandığın üstü" diye kayıtlı olabilir; yol oradan başlarsa sandığın üstünden geçer ve izlenemez.
  function hucreBul(ag, x, y, zo) {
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
  // sz (isteğe bağlı): yola çıkanın gerçek yüksekliği.
  function yolBul(ag, sx, sy, hx, hy, sz) {
    const bas = hucreBul(ag, sx, sy, sz), bit = hucreBul(ag, hx, hy);
    if (bas < 0 || bit < 0) return null;
    const { nx, ny, z, dar, g, ust, damga, x0, y0 } = ag, acik = ++ag.nesil * 2, kapali = acik + 1;
    ag.H.length = 0; ag.HF.length = 0;
    const bx = bit % nx, by = (bit - bx) / nx;
    const tah = i => { const x = i % nx, y = (i - x) / nx, dx = Math.abs(x - bx), dy = Math.abs(y - by); return (dx + dy - 0.5857864376 * Math.min(dx, dy)) * HUCRE; };
    g[bas] = 0; ust[bas] = -1; damga[bas] = acik; yiginKoy(ag, bas, tah(bas));
    let enIyi = bas, enIyiT = tah(bas);
    while (ag.H.length) {
      const i = yiginAl(ag);
      if (damga[i] === kapali) continue;
      damga[i] = kapali;
      if (i === bit) { enIyi = i; break; }
      const ti = tah(i); if (ti < enIyiT) { enIyiT = ti; enIyi = i; }
      const x = i % nx, y = (i - x) / nx, zi = z[i];
      for (let d = 0; d < 8; d++) {
        const X = x + DX[d], Y = y + DY[d];
        if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue;
        const j = Y * nx + X, zj = z[j];
        if (zj !== zj || zj - zi > ag.bas || damga[j] === kapali) continue;
        if (d >= 4) {   // çapraz adım: iki yan hücre de aynı düzlükte yürünür olmalı (köşe kesilmez)
          const za = z[y * nx + X], zc = z[Y * nx + x];
          if (za !== za || zc !== zc || Math.abs(za - zi) > ag.bas || Math.abs(zc - zi) > ag.bas) continue;
        }
        const yeni = g[i] + (d >= 4 ? 22.627417 : 16) * (dar[j] ? 1.8 : 1);
        if (damga[j] !== acik || yeni < g[j]) { g[j] = yeni; ust[j] = i; damga[j] = acik; yiginKoy(ag, j, yeni + tah(j)); }
      }
    }
    const yol = [];
    for (let i = enIyi; i >= 0; i = ust[i]) yol.push([x0 + (i % nx + 0.5) * HUCRE, y0 + (Math.floor(i / nx) + 0.5) * HUCRE, z[i]]);
    yol.reverse();
    return yol;
  }

  // Oyuncu kutusu p'den (hx, hy)'ye dümdüz yürüyebilir mi? Basamak çıkar, alçağa iner; duvara takılırsa hayır.
  const sY = { oran: 1, p: [0, 0, 0], n: [0, 0, 0], icte: false, tam: false }, tA = [0, 0, 0], tB = [0, 0, 0];
  function duzYol(K, p, hx, hy) {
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
      if (sY.oran >= 1) return false;
      z = sY.p[2];
    }
    return true;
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
      hal: 'ara', tutSure: 0, gezi: null, bak: null, bakY: 0, bakP: 0, tahmin: [0, 0], farkOnce: false, kovalaT: 0,
      yol: null, yolI: 0, yolHedef: [0, 0], yolSure: 0, cekSure: 0, takilP: [0, 0], takilT: 0, kacin: 0, kacinYon: 1, etkisiz: 0, ilerle: 0, inatSure: 0
    };
  }

  // Görme dışındaki haberler (ses, yenen mermi, temas) anında işlenmez: insan gibi, tepki süresine yakın bir gecikmeyle öğrenilir.
  // gec: gecikme (sn). Sıra bozulmasın diye her haber bir öncekinden önce işlenmez.
  function haberVer(b, x, y, z, gec) {
    if (b.haberler.length >= 16) return;
    const t = Math.max(b.haberSon, b.zaman + gec); b.haberSon = t;
    b.haberler.push([t, b.zaman, x, y, z]);
  }
  const haberGec = (b, pay) => Math.max(0.12, b.sv.tepki * (pay + 0.3 * rnd(b)));

  function turBasi(b, m, ben) {
    const o = m.o[ben], q = m.o[1 - ben], N = m.harita.noktalar || [];
    b.tur = m.tur; b.gor = 0; b.gorulen = 0; b.sonGorus = -99; b.sonYer = null; b.sonBilgi = -99; b.can = o.can; b.izlenim = null; b.haberler.length = 0; b.haberSon = 0; b.temasT = 0; b.sonFark = -99;
    b.hata[0] = b.hata[1] = 0; b.savruk = 0; b.kalan = 0; b.araSure = 0; b.sonrakiTik = 0; b.bosKarar = 0; b.kacSure = 0; b.yanSure = 0; b.durbunBekle = 0;
    b.yol = null; b.yolSure = 0; b.takilT = 0; b.takilP[0] = o.p[0]; b.takilP[1] = o.p[1]; b.kacin = 0; b.etkisiz = 0; b.ilerle = 0; b.inatSure = 0;
    b.bak = [q.p[0], q.p[1], q.p[2]]; b.tahmin[0] = q.p[0]; b.tahmin[1] = q.p[1];   // rakibin doğduğu yer: nereden geleceğine dair ilk tahmin
    b.bakY = o.yaw; b.bakP = 0; b.farkOnce = false; b.kovalaT = 0;
    b.taraf = o.p[0] < 0 ? -1 : 1; b.bakilan.length = N.length; b.bakilan.fill(0);   // taraf: bu turda kendi yarısı
    for (let i = 0; i < IZ_N; i++) { b.iz[i * 6] = q.p[0]; b.iz[i * 6 + 1] = q.p[1]; b.iz[i * 6 + 2] = q.p[2]; b.iz[i * 6 + 3] = 0; b.iz[i * 6 + 4] = 0; b.iz[i * 6 + 5] = 0; }
    // tur planı: ya kendi yarısında bir yerde bekler ya da doğrudan arar
    const kendi = N.filter(n => (n[0] < 0) === (o.p[0] < 0) && Math.hypot(n[0] - o.p[0], n[1] - o.p[1]) > 120);
    if (kendi.length && rnd(b) < b.sv.sabir) { b.gezi = kendi[Math.floor(rnd(b) * kendi.length)]; b.hal = 'git-tut'; b.tutSure = 3 + rnd(b) * 5; }
    else { b.gezi = null; b.hal = 'ara'; }
  }

  // Arama: rakipten haber yokken uğranacak yeri seçer. Rastgele dolaşmaz; bu turda bakmadığı yerleri sırayla tarar,
  // önce rakibin yarısını (saklanan rakip çoğunlukla oradadır). Yakınından geçtiği ya da açıkça gördüğü yer "bakılmış" sayılır.
  function geziSec(b, o, N, K, g) {
    if (!N.length) return [0, 0];
    let kalan = 0;
    for (let i = 0; i < N.length; i++) {
      const u = Math.hypot(N[i][0] - o.p[0], N[i][1] - o.p[1]);
      if (u < 150 || (u < 380 && gorunur(K, g, N[i][0], N[i][1], 40))) b.bakilan[i] = 1;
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
  function yolIzle(b, o, ag, K, hx, hy, dt, d) {
    const u = Math.hypot(hx - o.p[0], hy - o.p[1]);
    if (u < 26) return false;
    b.yolSure -= dt; b.cekSure -= dt;
    if (!b.yol || b.yolSure <= 0 || Math.hypot(hx - b.yolHedef[0], hy - b.yolHedef[1]) > 48) {
      b.yol = yolBul(ag, o.p[0], o.p[1], hx, hy, o.p[2]); b.yolI = 0; b.yolHedef[0] = hx; b.yolHedef[1] = hy; b.yolSure = 1.2 + rnd(b) * 0.4; b.cekSure = 0;
      if (!b.yol || !b.yol.length) { b.yol = null; return false; }
    }
    const Y = b.yol;
    while (b.yolI < Y.length - 1 && Math.hypot(Y[b.yolI][0] - o.p[0], Y[b.yolI][1] - o.p[1]) < 20) b.yolI++;
    if (b.cekSure <= 0 && o.yerde) {   // ipi ger: dümdüz yürünebilen en uzak yol noktasına yönel
      b.cekSure = 0.15;
      for (let j = Math.min(Y.length - 1, b.yolI + 18); j > b.yolI; j -= 3) if (duzYol(K, o.p, Y[j][0], Y[j][1])) { b.yolI = j; break; }
    }
    const n = Y[b.yolI], dx = n[0] - o.p[0], dy = n[1] - o.p[1], l = Math.hypot(dx, dy);
    if (b.yolI >= Y.length - 1 && l < 14) return false;   // yolun sonu (hedefe varılamıyorsa en yakın nokta)
    d[0] = l > 0 ? dx / l : 0; d[1] = l > 0 ? dy / l : 0;
    return true;
  }

  // Beklerken bakılacak yer: rakibin tahmin edilen yerine giden yolun ilk görünen kesimi (duvara değil, gelinecek yola bakar).
  function izleNoktasi(b, o, ag) {
    const y = yolBul(ag, o.p[0], o.p[1], b.tahmin[0], b.tahmin[1], o.p[2]);
    if (y && y.length > 6) { const n = y[Math.min(y.length - 1, 16)]; b.bak = [n[0], n[1], n[2]]; }
  }

  const yonV = [0, 0];
  // Botun bir tiki. m: maç, ben: botun sıra numarası, E: bir önceki tikin olayları (duymak için). Bakışı çevirir, komutu döndürür.
  function adim(b, m, ben, dt, E) {
    const k = b.k;
    k.ileri = 0; k.yan = 0; k.zipla = false; k.comel = false; k.yuru = false; k.ates = false; k.atesBas = false; k.doldur = false; k.silah = -1; k.durbun = false;
    const o = m.o[ben], q = m.o[1 - ben], A = m.A, sv = b.sv, K = m.harita.kutular;
    b.zaman += dt;
    if (m.tur !== b.tur || (m.evre === 'don' && b.evre !== 'don')) turBasi(b, m, ben);
    b.evre = m.evre;
    if (!o.canli || m.evre === 'bitti') return k;
    const ag = agKur(m.harita), s = SIM.SILAHLAR[o.silah], c = o.cephane[o.silah], g = SIM.goz(o, A, false), oyna = m.evre === 'oyna';

    // --- rakibin izi (algı gecikmesi için halka) ---
    const R = b.iz, ri = (b.izI = (b.izI + 1) % IZ_N) * 6;
    R[ri] = q.p[0]; R[ri + 1] = q.p[1]; R[ri + 2] = q.p[2]; R[ri + 3] = q.comelT; R[ri + 4] = q.v[0]; R[ri + 5] = q.v[1];

    // --- görme: iki tikte bir; kafa, göğüs ve bacak için görüş hattı ---
    if ((b.sayac++ & 1) === 0) {
      b.gor = 0;
      if (q.canli && oyna) {
        const aci = Math.atan2(q.p[1] - g[1], q.p[0] - g[0]) / DER, fov = o.durbun > 0 ? 44 : sv.fov;
        const ustte = Math.hypot(q.p[0] - g[0], q.p[1] - g[1]) < 46 && q.p[2] > o.p[2] + 40;   // tepesindeki rakibi ancak yukarı bakıyorsa görür
        if (ustte ? o.pitch > 40 : Math.abs(aciFark(aci - o.yaw)) <= fov / 2) {
          const cz = q.comelT * 18;
          if (gorunur(K, g, q.p[0], q.p[1], q.p[2] + 66 - cz)) b.gor |= 1;
          if (gorunur(K, g, q.p[0], q.p[1], q.p[2] + 52 - cz)) b.gor |= 2;
          if (gorunur(K, g, q.p[0], q.p[1], q.p[2] + (q.comelT > 0.5 ? 8 : 17))) b.gor |= 4;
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
    if (fark) { if (!b.sonYer) b.sonYer = [0, 0, 0]; b.sonYer[0] = q.p[0]; b.sonYer[1] = q.p[1]; b.sonYer[2] = q.p[2]; b.sonBilgi = b.zaman; b.sonFark = b.zaman; b.tahmin[0] = q.p[0]; b.tahmin[1] = q.p[1]; }
    else if (b.farkOnce) b.kovalaT = b.zaman + 0.25 + rnd(b) * 3 * sv.sabir;   // rakip gözden kayboldu: hemen koşmaz, kaybolduğu köşeye nişanlı bir süre bekler
    b.farkOnce = fark;

    // --- duyma ve acı: rakibin sesleri ve yenen mermi, rakibin yerini aşağı yukarı bildirir ---
    if (E && oyna) {
      const u = Math.hypot(q.p[0] - o.p[0], q.p[1] - o.p[1]);
      for (let i = 0; i < E.length; i++) {
        const e = E[i];
        if (e.kim === ben && (e.t === 'ates' || e.t === 'bicak') && e.hedef >= 0) b.etkisiz = 0;   // vurdu: çatışma etkili
        if (e.kim !== 1 - ben) continue;
        const r = (e.t === 'ates' ? (SIM.SILAHLAR[e.silah].sinif === 'tabanca' && SIM.SILAHLAR[e.silah].kod === 'igne' ? 1400 : 3000) : e.t === 'adim' ? 1100 : e.t === 'inis' || e.t === 'zipla' ? 700 : e.t === 'doldur' ? 500 : e.t === 'bicak' ? 400 : 0) * sv.duyma;   // susturuculu tabanca daha yakından duyulur
        if (r > 0 && u < r && !fark) {
          const sap = 30 + u * 0.06;
          haberVer(b, q.p[0] + (rnd(b) * 2 - 1) * sap, q.p[1] + (rnd(b) * 2 - 1) * sap, q.p[2], haberGec(b, 0.6));
        }
      }
    }
    // yenen mermi: geldiği yönü ve aşağı yukarı yeri bildirir (oyuncunun ekranındaki hasar yönü oku gibi)
    if (o.can < b.can && !fark && q.canli) {
      const u = Math.hypot(q.p[0] - o.p[0], q.p[1] - o.p[1]), sap = 20 + u * 0.04;
      haberVer(b, q.p[0] + (rnd(b) * 2 - 1) * sap, q.p[1] + (rnd(b) * 2 - 1) * sap, q.p[2], haberGec(b, 0.6));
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
      if (!fark && oyna && q.canli && hb[1] > b.sonFark) { b.sonYer = [hb[2], hb[3], hb[4]]; b.sonBilgi = b.zaman; if (b.hal !== 'ara') b.hal = 'ara'; }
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
    const mermi = i => (i >= 0 ? o.cephane[i].sarjor + o.cephane[i].yedek : 0);
    if (o.doldur <= 0) {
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
    const kosarak = yakin && s.oto && !!s.sapma && (s.sapma.dur + s.sapma.kos) * SIM.DERECE < Math.atan2(8, b.uzak) / DER * 2.2;
    if (s.yakin) {   // bıçak (yalnız mermi bitince): menzile girince savurur; rakip arkasını dönmüşse saplar
      if (fark && oyna && o.cek <= 0 && o.sonraki <= 0 && Math.hypot(dY * Math.cos(o.pitch * DER), dP) < 14) {
        const dx = q.p[0] - o.p[0], dy = q.p[1] - o.p[1], dl = Math.hypot(dx, dy) || 1, arkada = (dx * Math.cos(q.yaw * DER) + dy * Math.sin(q.yaw * DER)) / dl > 0.6;
        // bıçağın izi kalındır: gövde kutusuna menzil + 32 birim merkez uzaklığından erişir; bot biraz içeriden vurur
        if (arkada && b.uzak < s.yakin.sapla.menzil + 26) k.durbun = true;
        else if (b.uzak < s.yakin.kes.menzil + 26) { k.ates = true; k.atesBas = true; }
      }
    } else if (fark && oyna && c.sarjor > 0 && o.doldur <= 0 && o.cek <= 0 && !(b.ilerle > 0)) {   // ilerlerken ateş etmez (koşarken mermi tutmaz)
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
    else if (fark) {
      const ex = q.p[0] - o.p[0], ey = q.p[1] - o.p[1], eu = Math.hypot(ex, ey) || 1, sx = ey / eu, sy = -ex / eu;   // (sx, sy): rakibe göre sağ
      if (s.yakin || b.ilerle > 0) {   // bıçakla ya da etkisiz çatışmadan sonra: yol açıksa dosdoğru üstüne; arada engel varsa çevresinden dolaşır
        if (duzYol(K, o.p, q.p[0], q.p[1]) || !yolIzle(b, o, ag, K, q.p[0], q.p[1], dt, yonV)) { wx = ex / eu; wy = ey / eu; }
        else { wx = yonV[0]; wy = yonV[1]; }
      }
      else if (kosarak || (o.doldur > 0 && sv.kacamak > 0.25)) {   // koşarak ateş ya da açıkta şarjör değiştirme: sağa sola kaç
        if (b.yanSure <= 0) { b.yanYon = rnd(b) < 0.5 ? -1 : 1; b.yanSure = 0.3 + rnd(b) * 0.4; }
        b.yanSure -= dt;
        if (!duzYol(K, o.p, o.p[0] + sx * b.yanYon * 40, o.p[1] + sy * b.yanYon * 40)) b.yanYon = -b.yanYon;
        wx = sx * b.yanYon; wy = sy * b.yanYon;
      } else if (b.kacSure > 0) {   // seriler arasında yana kaç
        b.kacSure -= dt;
        if ((b.sayac & 15) === 0 && !duzYol(K, o.p, o.p[0] + sx * b.yanYon * 48, o.p[1] + sy * b.yanYon * 48)) b.yanYon = -b.yanYon;
        wx = sx * b.yanYon; wy = sy * b.yanYon;
      } else if (sv.karsiDur && hiz > 22) { wx = -o.v[0] / hiz; wy = -o.v[1] / hiz; }   // ters tuşla dur
      k.comel = b.comelKarar && s.oto && !s.yakin && b.kalan > 0 && b.seriAtis >= 2 && !kosarak;   // seri atarken çömelir (yakında da); koşarak ateş ederken çömelmez
    } else {
      let hedef = null;
      if (b.sonYer && b.zaman - b.sonBilgi < 9) { hedef = b.sonYer; if (b.hal !== 'ara') b.hal = 'ara'; }
      else {
        b.sonYer = null;
        if (!b.gezi) { b.gezi = geziSec(b, o, m.harita.noktalar || [], K, g); }
        hedef = b.gezi;
      }
      if (b.hal === 'tut') { b.tutSure -= dt; if (b.tutSure <= 0) { b.hal = 'ara'; b.gezi = null; } }
      else if (hedef === b.sonYer && b.zaman < b.kovalaT) { /* kaybolduğu köşeyi tutuyor */ }
      else if (yolIzle(b, o, ag, K, hedef[0], hedef[1], dt, yonV)) {
        wx = yonV[0]; wy = yonV[1];
        k.yuru = hedef === b.sonYer && sv.sessiz > 0 && Math.hypot(hedef[0] - o.p[0], hedef[1] - o.p[1]) < 520 && ((b.tur * 7 + ben) % 10) / 10 < sv.sessiz;
      } else if (hedef === b.sonYer) { if (b.zaman - b.sonBilgi > 0.7) { b.sonYer = null; b.yol = null; } }   // bilinen yere varıldı: haber tazeyse kısa bir an oraya (tepesine de) bakar; rakip yoksa aramaya döner
      else if (b.hal === 'git-tut') { b.hal = 'tut'; b.yol = null; izleNoktasi(b, o, ag); }       // bekleme yerine varıldı
      else {   // gezi noktasına varıldı: bazen bekle, sonra yenisini seç
        b.yol = null;
        if (rnd(b) < sv.sabir) { b.hal = 'tut'; b.tutSure = 1.5 + rnd(b) * 3; izleNoktasi(b, o, ag); } else b.gezi = null;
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
    if (b.yuruyor) {   // dünya yönünü bakışa göre tuşlara çevir
      const cy = Math.cos(o.yaw * DER), sy = Math.sin(o.yaw * DER), f = wx * cy + wy * sy, r = wx * sy - wy * cy;
      if (fark) { k.ileri = f > 0.38 ? 1 : f < -0.38 ? -1 : 0; k.yan = r > 0.38 ? 1 : r < -0.38 ? -1 : 0; }   // dövüşte sekiz yön (tuşlar)
      else { k.ileri = f; k.yan = r; }   // ararken bakındığı için yürüyüş yönü bakıştan bağımsızdır (tuşları sırayla basıp bırakmanın karşılığı)
    }
    return k;
  }

  return { SEVIYE, yeni, adim, agKur, yolBul, duzYol, gorunur };
});
