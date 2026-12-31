// Meydan: silah modelleri. Hepsi kodla kurulur: özgün tasarımlardır, gerçek bir markanın ya da başka bir oyunun modeli değildir.
// Silah uzayı: x ileri (namlu yönü), y sol, z yukarı; 1 birim = 1 oyun birimi (yaklaşık 2,54 cm). Başlangıç noktası: kabzanın üst ortası (bıçakta sapın ortası).
// Yüzeyler: her parça "kaplama" adıyla verilir. Boyalı / metal / polimer kaplamaların hepsi tek malzemede (M.govde) toplanır: renk, pürüz ve
// metallik küçük bir paletten okunur (uv), ince doku ve lekeler ikinci doku koordinatından (uv1). Ahşap ve cam ayrı malzemedir.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DER = Math.PI / 180;

// ---------- parça yardımcıları ----------
// Köşe yuvarlama: nokta [x, z, r]; r verilen (ya da r0 > 0 ise her) köşe yumuşak bir yayla değiştirilir.
function yuvar(nokta, r0 = 0, adim = 24) {
  const n = nokta.length, c = [];
  for (let i = 0; i < n; i++) {
    const p = nokta[i], r = p[2] === undefined ? r0 : p[2];
    if (!(r > 0)) { c.push([p[0], p[1]]); continue; }
    const a = nokta[(i + n - 1) % n], b = nokta[(i + 1) % n];
    let ax = a[0] - p[0], az = a[1] - p[1], bx = b[0] - p[0], bz = b[1] - p[1];
    const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb;
    const don = Math.acos(Math.max(-1, Math.min(1, -(ax * bx + az * bz))));
    if (don < 0.05) { c.push([p[0], p[1]]); continue; }
    const t = Math.min(r * Math.tan(don / 2), la * 0.48, lb * 0.48), k = Math.max(2, Math.ceil(don / (adim * DER)));
    for (let j = 0; j <= k; j++) { const s = j / k, u = 1 - s; c.push([p[0] + ax * t * u * u + bx * t * s * s, p[1] + az * t * u * u + bz * t * s * s]); }
  }
  return c;
}
// Pah yüzeylerini (kenar aşınması için) işaretler: normali "eksen"e ne dik ne paralel olan üçgenler. boy > 0 ise yalnız kısa olanlar.
function isaretle(g, eksen, boy = 0) {
  const P = g.attributes.position.array, n = P.length / 3, K = new Float32Array(n);
  for (let f = 0; f < n; f += 3) {
    const i = f * 3, ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
    const c = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(c[0], c[1], c[2]); if (l < 1e-9) continue;
    const e = Math.abs(c[eksen]) / l; if (e < 0.2 || e > 0.98) continue;
    if (boy && Math.max(P[i], P[i + 3], P[i + 6]) - Math.min(P[i], P[i + 3], P[i + 6]) > boy) continue;
    K[f] = K[f + 1] = K[f + 2] = 1;
  }
  g.setAttribute('kenar', new THREE.BufferAttribute(K, 1)); return g;
}
function cikar(nokta, boy, pah, o) {
  const s = new THREE.Shape(), ciz = (yol, pt) => { for (let i = 0; i < pt.length; i++) i ? yol.lineTo(pt[i][0], pt[i][1]) : yol.moveTo(pt[i][0], pt[i][1]); yol.closePath(); };
  ciz(s, yuvar(nokta, o.yuv || 0));
  for (const d of o.delik || []) { const y = new THREE.Path(); ciz(y, yuvar(d, 0)); s.holes.push(y); }
  pah = Math.max(0, Math.min(pah, boy / 2 - 0.002));
  const ic = Math.max(0.004, boy - 2 * pah), gen = o.pahGen || pah;
  const g = new THREE.ExtrudeGeometry(s, { depth: ic, steps: 1, bevelEnabled: pah > 0, bevelThickness: pah, bevelSize: gen, bevelOffset: -gen, bevelSegments: o.seg || (pah > 0.13 ? 3 : 1), curveSegments: 4 });
  g.userData.ic = ic; g.userData.pah = pah; return g;
}
// Yan görünüşten (x ileri, z yukarı) çizilen çokgen, y yönünde "kalin" kadar kalınlaştırılır. pah <= 0,13: keskin pah (işlenmiş kenar); büyükse yuvarlak kenar.
// o: { yuv: köşe yarıçapı, delik: [çokgen...], seg, pahGen, kenar: false (aşınma işareti olmasın) }
export function profil(nokta, kalin, pah = 0.1, y = 0, o = {}) {
  const g = cikar(nokta, kalin, pah, o), p = g.userData.pah;
  g.rotateX(Math.PI / 2); g.translate(0, g.userData.ic / 2 + y, 0);
  if (p > 0 && p <= 0.13 && o.kenar !== false) isaretle(g, 1);
  return g;
}
// Önden görünüşten (y sol, z yukarı) çizilen kesit, x0..x1 arasında uzatılır.
function kesit(nokta, x0, x1, pah = 0, o = {}) {
  const g = cikar(nokta, x1 - x0, pah, o), p = g.userData.pah;
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)); g.translate(x0 + p, 0, 0);
  if (p > 0 && p <= 0.13 && o.kenar !== false) isaretle(g, 0);
  return g;
}
// Torna: [x, yarıçap] noktaları x ekseni çevresinde döndürülür (arkadan öne sıralı noktalar dışa bakar, öne-arkaya sıralılar içe).
function torna(pts, z = 0, y = 0, seg = 24, fi0 = 0, fi = Math.PI * 2) {
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(p[1], 0), p[0])), seg, fi0, fi).toNonIndexed();
  g.rotateZ(-Math.PI / 2); isaretle(g, 0, 0.22); g.translate(0, y, z); return g;
}
// Tornayı başka eksene çevirir: 'z' (yukarı), 'y' (sola), '-y' (sağa); noktaların x'i eksen boyunca uzaklıktır.
function tornaE(pts, eksen, x, y, z, seg = 16) {
  const g = torna(pts, 0, 0, seg);
  if (eksen === 'z') g.rotateY(-Math.PI / 2); else g.rotateZ(eksen === 'y' ? Math.PI / 2 : -Math.PI / 2);
  g.translate(x, y, z); return g;
}
const delik = (x, r, z, y = 0, derin = 0.6) => ['koyu', torna([[x + 0.003, r], [x - derin, r], [x - derin, 0]], z, y, 12)];   // namlu ağzı deliği
export function boru(x0, x1, r, z = 0, y = 0, r2 = r, seg = 20) { const g = new THREE.CylinderGeometry(r2, r, x1 - x0, seg, 1, false); g.rotateZ(-Math.PI / 2); g.translate((x0 + x1) / 2, y, z); return g; }
export function boruY(y0, y1, r, x, z, seg = 14) { const g = new THREE.CylinderGeometry(r, r, Math.abs(y1 - y0), seg, 1, false); g.translate(x, (y0 + y1) / 2, z); return g; }
export function boruZ(z0, z1, r, x, y, seg = 14) { const g = new THREE.CylinderGeometry(r, r, Math.abs(z1 - z0), seg, 1, false); g.rotateX(Math.PI / 2); g.translate(x, y, (z0 + z1) / 2); return g; }
// Kutu; pah > 0 ise on iki kenarı da pahlıdır.
export function kutu(x0, x1, y0, y1, z0, z1, pah = 0) {
  if (pah > 0) return profil([[x0 + pah, z0], [x0, z0 + pah], [x0, z1 - pah], [x0 + pah, z1], [x1 - pah, z1], [x1, z1 - pah], [x1, z0 + pah], [x1 - pah, z0]], y1 - y0, pah, (y0 + y1) / 2);
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g;
}
export function kure(x, y, z, r) { const g = new THREE.SphereGeometry(r, 16, 12); g.translate(x, y, z); return g; }
function halka(x, y, z, R, r, eksen = 'y') { const g = new THREE.TorusGeometry(R, r, 6, 14); if (eksen === 'y') g.rotateX(Math.PI / 2); else g.rotateY(Math.PI / 2); g.translate(x, y, z); return g; }
// Eğri şarjörün orta çizgisi: üst ortası (x0, z0); egim0: öne yatıklık (derece), artis: birim başına eğrilme. Dönüş: [x, z, açı] örnekleri.
function yayOrta(x0, z0, boy, egim0, artis, n = 7) { const o = []; let x = x0, z = z0, a = egim0 * DER; const ds = boy / n; for (let i = 0; i <= n; i++) { o.push([x, z, a]); x += Math.sin(a) * ds; z -= Math.cos(a) * ds; a += artis * DER * ds; } return o; }
// Orta çizgi çevresinde "gen" genişliğinde şerit çokgeni; kay: öne (+) ya da arkaya (-) kaydırma.
function serit(orta, gen, kay = 0) { const on = [], arka = []; for (const [x, z, a] of orta) { const c = Math.cos(a), s = Math.sin(a); on.push([x + c * (kay + gen / 2), z + s * (kay + gen / 2)]); arka.push([x + c * (kay - gen / 2), z + s * (kay - gen / 2)]); } return on.concat(arka.reverse()); }
// Başlangıç noktasında kurulmuş parçayı şarjörün bir örnek noktasına oturtur (yerel x: şarjör genişliği, yerel z: yukarı).
function oturt(g, u) { g.rotateY(-u[2]); g.translate(u[0], 0, u[1]); return g; }
// İnce çerçeve (tetik korkuluğu): dış hat noktaları verilir, içi "et" kadar boş bırakılır.
function korkuluk(x0, x1, z0, alt, et, kalin, egri = 0.14) {
  return profil([[x0, z0], [x0, alt + egri], [x0 + egri, alt], [x1 - egri * 2, alt - egri], [x1, alt + egri * 2], [x1, z0], [x1 - et, z0], [x1 - et, alt + egri * 2 + et * 0.3], [x1 - egri * 2 - et * 0.3, alt - egri + et], [x0 + egri + et * 0.4, alt + et], [x0 + et, alt + egri + et * 0.4], [x0 + et, z0]], kalin, 0.03);
}
const tetik = (x, z, k = 0.2) => profil([[x, z], [x + 0.3, z], [x + 0.2, z - 0.55, 0.3], [x + 0.02, z - 0.92, 0.1], [x - 0.12, z - 0.86, 0.1], [x + 0.02, z - 0.5, 0.3]], k, 0.04);
// Üst ray: taban + enine dişler (kırlangıç kuyruğu kesitli).
function ray(g, x0, x1, z, n, gen = 0.42, kap = 'siyah') {
  g.push([kap, kutu(x0, x1, -gen * 0.7, gen * 0.7, z, z + 0.13)]);
  const ad = (x1 - x0 - 0.3) / (n - 1), k = [[-gen, 0.1], [-gen, 0.2], [-gen + 0.09, 0.29], [gen - 0.09, 0.29], [gen, 0.2], [gen, 0.1], [gen - 0.1, 0.02], [-gen + 0.1, 0.02]].map(p => [p[0], p[1] + z]);
  for (let i = 0; i < n; i++) g.push([kap, kesit(k, x0 + i * ad, x0 + i * ad + 0.3)]);
}
// Yan yüzde pim / vida başı; y: yüzeyin y'si (işareti yanı belirler).
function pim(g, x, z, y, r = 0.13, kap = 'fosfat') { const s = Math.sign(y); g.push([kap, boruY(y - s * 0.03, y + s * 0.04, r, x, z, 12)]); g.push(['koyu', boruY(y + s * 0.03, y + s * 0.06, r * 0.42, x, z, 8)]); }
// Kabzanın iki yanında yatay tutuş dişleri: arka ve ön kenar çizgileri arasında n şerit (kalin: kabzadan biraz kalın).
function kabzaDis(g, kap, arkaUst, arkaAlt, onUst, onAlt, kalin, n, t0 = 0.25, t1 = 0.92, o) {
  const L = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (let i = 0; i < n; i++) {
    const ta = t0 + (t1 - t0) * i / n, tb = ta + (t1 - t0) / n * 0.55, A = L(arkaUst, arkaAlt, ta), B = L(arkaUst, arkaAlt, tb), C = L(onUst, onAlt, tb), D = L(onUst, onAlt, ta);
    g.push([kap, profil([L(A, D, 0.17), L(B, C, 0.17), L(B, C, 0.83), L(A, D, 0.83)], kalin, 0.03, 0, { kenar: false }), o]);
  }
}

// ---------- normaller ve doku koordinatları ----------
// Alan ağırlıklı, açı eşikli normaller: eşikten küçük açılı komşu yüzler yumuşak birleşir, büyük düz yüzler düz kalır (yastık gibi şişmez).
function yumusat(g, aci = 0.7) {
  const P = g.attributes.position.array, nv = P.length / 3, nf = nv / 3, A = new Float32Array(nf * 3), U = new Float32Array(nf * 3), an = new Float64Array(nv), ilk = new Map(), sonra = new Int32Array(nv), N = new Float32Array(nv * 3), cosA = Math.cos(aci);
  for (let f = 0; f < nf; f++) {
    const i = f * 9, ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, l = Math.hypot(cx, cy, cz);
    A[f * 3] = cx; A[f * 3 + 1] = cy; A[f * 3 + 2] = cz;
    if (l > 1e-12) { U[f * 3] = cx / l; U[f * 3 + 1] = cy / l; U[f * 3 + 2] = cz / l; }
  }
  for (let v = 0; v < nv; v++) {
    const k = ((Math.round(P[v * 3] * 400) + 60000) * 131072 + Math.round(P[v * 3 + 1] * 400) + 60000) * 131072 + Math.round(P[v * 3 + 2] * 400) + 60000;
    an[v] = k; const o = ilk.get(k); sonra[v] = o === undefined ? -1 : o; ilk.set(k, v);
  }
  for (let v = 0; v < nv; v++) {
    const f = ((v / 3) | 0) * 3, ux = U[f], uy = U[f + 1], uz = U[f + 2]; let x = 0, y = 0, z = 0;
    for (let w = ilk.get(an[v]); w >= 0; w = sonra[w]) { const q = ((w / 3) | 0) * 3; if (U[q] * ux + U[q + 1] * uy + U[q + 2] * uz >= cosA) { x += A[q]; y += A[q + 1]; z += A[q + 2]; } }
    const l = Math.hypot(x, y, z) || 1; N[v * 3] = x / l; N[v * 3 + 1] = y / l; N[v * 3 + 2] = z / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
const UVO = 0.2;   // kutu izdüşümü ölçeği: ince doku 5 birimde bir yinelenir
const gur = (x, y, z) => 0.5 + 0.5 * Math.sin(x * 2.1 + y * 5.3 + z * 3.7) * Math.sin(x * 0.9 - z * 1.7 + 1.3);
// uv1: kutu izdüşümü (yüzün baktığı yöne göre). uv: paletli kaplamada palet hücresi (v: aşınma), değilse kutu izdüşümü (ahşap damarı "eks" boyunca).
function kapla(q, sut, eks, asin = 1) {
  const P = q.attributes.position.array, n = P.length / 3, uv = new Float32Array(n * 2), uv1 = new Float32Array(n * 2), K = q.attributes.kenar ? q.attributes.kenar.array : null;
  for (let f = 0; f < n; f += 3) {
    const i = f * 3, ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
    const cx = Math.abs(uy * vz - uz * vy), cy = Math.abs(uz * vx - ux * vz), cz = Math.abs(ux * vy - uy * vx), d = cx > cy && cx > cz ? 0 : cy >= cz ? 1 : 2;
    for (let k = 0; k < 3; k++) {
      const j = f + k, x = P[j * 3], y = P[j * 3 + 1], z = P[j * 3 + 2]; let a, b;
      if (eks === 'z') { a = d === 2 ? x : z; b = d === 2 ? y : d === 1 ? x : y; } else { a = d === 0 ? y : x; b = d === 2 ? y : z; }
      uv1[j * 2] = a * UVO; uv1[j * 2 + 1] = b * UVO;
      if (sut >= 0) { uv[j * 2] = (sut + 0.5) / SUTUN.length; uv[j * 2 + 1] = 0.25 + (K && K[j] > 0.5 ? 0.5 * asin * (0.12 + 0.6 * gur(x, y, z)) : 0); } else { uv[j * 2] = a / 16; uv[j * 2 + 1] = b / 8; }
    }
  }
  q.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); q.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
}

// ---------- kaplamalar ve dokular ----------
// ad: [renk, pürüz, metallik, aşınmış kenarın rengi, pürüzü, metalliği]
const KAPLAMA = {
  celik: [0x303133, 0.5, 0.72, 0x8c8a86, 0.38, 0.9],            // karartılmış çelik (gövde, namlu)
  fosfat: [0x3d3e3d, 0.66, 0.45, 0x807f7b, 0.5, 0.7],           // fosfat kaplı koyu gri (küçük parçalar)
  celikAcik: [0x8c8e90, 0.34, 0.95, 0xc2c3c4, 0.25, 1],         // çıplak çelik (sürgü, mekanizma)
  krom: [0x97989a, 0.36, 0.92, 0xc8c9ca, 0.28, 1],              // saten paslanmaz
  bicak: [0xa9abad, 0.27, 1, 0xe4e5e6, 0.16, 1],                // bıçak namlusu; aşınmış = bilenmiş ağız
  kelSap: [0x7b7f86, 0.42, 1, 0xc9cbcd, 0.34, 1],                // kelebek bıçak: fırçalı titanyum saplar
  kelAgiz: [0xc3c6c9, 0.33, 1, 0xeef0f1, 0.26, 1],                // kelebek bıçak: açık renk çelik namlu
  kelPim: [0xb8893c, 0.36, 1, 0xe0bd78, 0.3, 1],                // kelebek bıçak: pirinç pimler
  siyah: [0x1c1d1f, 0.58, 0.5, 0x66676a, 0.42, 0.85],           // mat siyah kaplama (dürbün, susturucu, ray)
  koyu: [0x030303, 1, 0, 0x030303, 1, 0],                       // delik, yarık
  polimer: [0x1b1b1d, 0.72, 0, 0x2b2b2e, 0.56, 0],
  polimerYesil: [0x393e2f, 0.74, 0, 0x4c5140, 0.6, 0],
  lastik: [0x0d0d0e, 0.9, 0, 0x161617, 0.84, 0],
  dokum: [0x3a4635, 0.62, 0.1, 0x77796f, 0.45, 0.75],           // el bombası: boyalı döküm gövde
  gaz: [0x6a746f, 0.55, 0.12, 0x9fa3a0, 0.42, 0.7],             // sis bombası: boyalı sac kutu
  bantAcik: [0xd9dee3, 0.5, 0, 0xb7bcc0, 0.5, 0.1], bantTuruncu: [0xe07a2c, 0.52, 0, 0xb9662a, 0.5, 0.1], bantSari: [0xe0b93c, 0.52, 0, 0xb8983a, 0.5, 0.1],   // tür bantları
};
const SUTUN = Object.keys(KAPLAMA);
function paletYap() {
  const n = SUTUN.length, renk = new Uint8Array(n * 8), orm = new Uint8Array(n * 8);
  SUTUN.forEach((ad, i) => { const k = KAPLAMA[ad]; for (let s = 0; s < 2; s++) { const j = (s * n + i) * 4, h = k[s * 3]; renk[j] = h >> 16; renk[j + 1] = (h >> 8) & 255; renk[j + 2] = h & 255; renk[j + 3] = 255; orm[j] = 255; orm[j + 1] = Math.round(k[s * 3 + 1] * 255); orm[j + 2] = Math.round(k[s * 3 + 2] * 255); orm[j + 3] = 255; } });
  const yap = (d, srgb) => { const t = new THREE.DataTexture(d, n, 2); t.magFilter = t.minFilter = THREE.LinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return [yap(renk, true), yap(orm, false)];
}
function tuval(w, h, ciz) { const t = document.createElement('canvas'); t.width = w; t.height = h; ciz(t.getContext('2d'), w, h); return t; }
function rasgele(tohum) { let s = tohum >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const veriDokusu = (d, w) => { const t = new THREE.DataTexture(d, w, w); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.channel = 1; t.needsUpdate = true; return t; };
function ayrintiDokusu() {   // ince taneli normal dokusu (döşenir): fosfat / döküm / polimer pütürü
  const w = 128, r = rasgele(11), h = new Float32Array(w * w), d = new Uint8Array(w * w * 4), al = (x, y) => h[((y + w) % w) * w + (x + w) % w];
  for (let i = 0; i < w * w; i++) h[i] = r();
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, dx = al(x + 1, y) - al(x - 1, y), dy = al(x, y + 1) - al(x, y - 1), l = Math.hypot(dx, dy, 1.6); d[i] = 127.5 - dx / l * 127.5; d[i + 1] = 127.5 - dy / l * 127.5; d[i + 2] = 1.6 / l * 255; d[i + 3] = 255; }
  return veriDokusu(d, w);
}
function fircaDokusu() {   // fırçalanmış metal: parça boyunca uzanan ince çizgiler (kelebek bıçak yakından incelenir, pütür orada kaba durur)
  const w = 128, r = rasgele(23), s = new Float32Array(w), d = new Uint8Array(w * w * 4); for (let i = 0; i < w; i++) s[i] = r();
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, k = 0.75 + 0.25 * Math.sin((x / w + s[(y * 7) % w]) * 6.283), dy = (s[(y + 1) % w] - s[(y + w - 1) % w]) * k, l = Math.hypot(dy, 1.6); d[i] = 127.5; d[i + 1] = 127.5 - dy / l * 127.5; d[i + 2] = 1.6 / l * 255; d[i + 3] = 255; }
  return veriDokusu(d, w);
}
function lekeDokusu() {   // geniş yumuşak lekeler: dolaylı ışığı hafifçe değiştirir (yüzey tek düze boya gibi durmasın)
  const n = 8, w = 64, r = rasgele(5), k = Array.from({ length: n * n }, () => r()), d = new Uint8Array(w * w * 4), yum = t => t * t * (3 - 2 * t), al = (a, b) => k[(b % n) * n + a % n];
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const fx = x / w * n, fy = y / w * n, x0 = fx | 0, y0 = fy | 0, tx = yum(fx - x0), ty = yum(fy - y0), i = (y * w + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 176 + 79 * ((al(x0, y0) * (1 - tx) + al(x0 + 1, y0) * tx) * (1 - ty) + (al(x0, y0 + 1) * (1 - tx) + al(x0 + 1, y0 + 1) * tx) * ty); d[i + 3] = 255;
  }
  const t = veriDokusu(d, w); t.repeat.set(0.37, 0.37); return t;
}
function ahsapDokusu() {   // ceviz: koyu, doygun olmayan kahverengi; damar u (parça boyu) yönünde
  const r = rasgele(1907), t = tuval(512, 256, (c, w, h) => {
    c.fillStyle = '#5e4029'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { const y = r() * h, k = 14 + r() * 34, gr = c.createLinearGradient(0, y - k, 0, y + k), renk = r() < 0.6 ? '40,24,13' : '128,90,56'; gr.addColorStop(0, `rgba(${renk},0)`); gr.addColorStop(0.5, `rgba(${renk},${0.16 + r() * 0.2})`); gr.addColorStop(1, `rgba(${renk},0)`); c.fillStyle = gr; c.fillRect(0, y - k, w, k * 2); }
    for (let i = 0; i < 620; i++) {
      const koyu = r() < 0.7, x0 = r() * w * 1.2 - 120, uz = 120 + r() * 520; let yy = r() * h;
      c.strokeStyle = koyu ? `rgba(${30 + r() * 22 | 0},${17 + r() * 12 | 0},${8 + r() * 8 | 0},${0.1 + r() * 0.32})` : `rgba(156,112,72,${0.05 + r() * 0.15})`; c.lineWidth = 0.4 + r() * 1.6;
      c.beginPath(); c.moveTo(x0, yy); for (let x = x0; x <= x0 + uz; x += 24) { yy += (r() - 0.5) * 2.6; c.lineTo(x, yy); } c.stroke();
    }
  });
  const d = new THREE.CanvasTexture(t); d.wrapS = d.wrapT = THREE.RepeatWrapping; d.colorSpace = THREE.SRGBColorSpace; d.anisotropy = 8; return d;
}
function ortamDokusu() {   // nötr gri ortam: yansımalar açık gökyüzünün mavisini almaz (üst yarı aydınlık, ufuk parlak, zemin koyu)
  const t = tuval(256, 128, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    for (const [k, renk] of [[0, '#7c7e80'], [0.3, '#a9aaab'], [0.46, '#dedcd8'], [0.5, '#c9c6c0'], [0.53, '#7a7771'], [0.72, '#4a4844'], [1, '#262524']]) g.addColorStop(k, renk);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const [x, y, rx, ry, a] of [[64, 34, 44, 20, 0.6], [150, 26, 56, 16, 0.35], [226, 40, 26, 14, 0.3], [40, 70, 50, 7, 0.22]]) { c.save(); c.translate(x, y); c.scale(rx, ry); const q = c.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(255,253,248,${a})`); q.addColorStop(1, 'rgba(255,253,248,0)'); c.fillStyle = q; c.fillRect(-1, -1, 2, 2); c.restore(); }
  });
  const d = new THREE.CanvasTexture(t); d.mapping = THREE.EquirectangularReflectionMapping; d.colorSpace = THREE.SRGBColorSpace; return d;
}

// Malzemeler. Yansıma için sahnenin gökyüzü değil kendi nötr ortam dokusu kullanılır (envMap verilince envMapIntensity de işler).
// İstenirse eldeki silahta yansıma bakışla dönsün diye her karede material.envMapRotation'a elSahne.environmentRotation kopyalanabilir.
export function malzemeYap() {
  const M = {}, ortam = ortamDokusu(), ayrinti = ayrintiDokusu(), [renk, orm] = paletYap();
  M.govde = new THREE.MeshStandardMaterial({ map: renk, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, normalMap: ayrinti, normalScale: new THREE.Vector2(0.3, 0.3), aoMap: lekeDokusu(), aoMapIntensity: 1, envMap: ortam, envMapIntensity: 1 });
  M.parlak = M.govde.clone(); M.parlak.normalMap = fircaDokusu(); M.parlak.normalScale.set(0.14, 0.14); M.parlak.aoMapIntensity = 0.5;   // kelebek bıçak
  // Çini: firuzeden laciverte dönen emaye saplar, iki mercan bilezik. kay: alt sabın geometrisi kendi pimine göre yazılıdır.
  const cini = kay => {
    const m = M.parlak.clone(); m.roughness = 1.35; m.envMapIntensity = 0.85; m.customProgramCacheKey = () => 'cini' + kay;
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vMx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMx = position.x + ' + kay.toFixed(2) + ';');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMx;').replace('#include <map_fragment>', '#include <map_fragment>\nfloat mU = clamp((vMx + 3.8) / 6.4, 0.0, 1.0), mB = 1.0 - smoothstep(0.075, 0.085, mU) + smoothstep(0.80, 0.81, mU) * (1.0 - smoothstep(0.855, 0.865, mU)); vec3 mR = mix(mix(vec3(0.03, 0.13, 0.62), vec3(0.03, 0.55, 0.60), smoothstep(0.12, 0.7, mU)), vec3(0.90, 0.20, 0.10), mB); diffuseColor.rgb = mR * (0.5 + 0.8 * dot(diffuseColor.rgb, vec3(0.333)));');
    };
    return m;
  };
  M.cini = cini(0); M.ciniAlt = cini(KEL.px);
  M.ahsap = new THREE.MeshPhysicalMaterial({ map: ahsapDokusu(), roughness: 0.58, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3, normalMap: ayrinti, normalScale: new THREE.Vector2(0.12, 0.12), envMap: ortam, envMapIntensity: 0.9 });
  M.cam = new THREE.MeshStandardMaterial({ color: 0x4b2f86, metalness: 1, roughness: 0.07, envMap: ortam, envMapIntensity: 1.5 });      // kaplamalı mercek: mor-mavi yansıma
  M.pirinc = new THREE.MeshStandardMaterial({ color: 0xb08d3c, metalness: 0.9, roughness: 0.36, envMap: ortam, envMapIntensity: 1 });   // boş kovan (silah.js kullanır)
  return M;
}

// ---------- silahlar ----------
// Her tanım: kisim { govde, sarjor, surgu, tetik } = [kaplama adı, geometri, seçenek?] listeleri; eksen: hareketli kısmın dönme noktası;
// namlu: namlu ucu; kovan: boş kovanın çıktığı yer; sag / sol: ellerin tutuş yeri (p: avuç noktası); sarjorTut, kurma: doldurmada elin gittiği yerler.
function balyoz() {   // ağır tüfek: ahşap kundak, eğri şarjör
  const bz = 1.62, g = [], sj = [], sg = [], tt = [];
  g.push(['celik', profil([[-2.1, -0.05], [-2.1, 1.5], [7.6, 1.5], [7.6, 0.55], [6.2, 0.2], [6.0, -0.05]], 1.22, 0.06)]);                       // sac gövde
  g.push(['celik', profil([[3.45, 0.1], [3.45, -0.38], [6.25, -0.38], [6.4, 0.1]], 1.3, 0.05)]);                                               // şarjör yuvası ağzı
  g.push(['fosfat', profil([[-1.9, 1.5], [-1.9, 2.02, 0.15], [-1.2, 2.36, 0.5], [5.5, 2.36, 0.4], [6.1, 2.16], [6.1, 1.5]], 1.26, 0.3)]);      // üst kapak (yuvarlak sırtlı)
  for (let i = 0; i < 5; i++) g.push(['fosfat', kutu(-0.7 + i * 1.2, -0.46 + i * 1.2, -0.5, 0.5, 2.3, 2.42, 0.04)]);                           // kapak kaburgaları
  g.push(['celik', profil([[6.1, 1.5], [6.1, 2.5], [7.9, 2.5], [7.9, 1.5]], 1.0, 0.08)]);                                                      // gez yatağı
  g.push(['fosfat', profil([[6.2, 2.5], [6.2, 2.74], [8.7, 2.66], [8.7, 2.48]], 0.42, 0.04)]);                                                 // gez yaprağı
  for (const y of [-0.22, 0.22]) g.push(['fosfat', kutu(6.02, 6.34, y - 0.1, y + 0.1, 2.7, 3.04, 0.03)]);                                      // gez çentiği
  g.push(['fosfat', kutu(7.2, 7.62, -0.3, 0.3, 2.58, 2.84, 0.03)]);                                                                            // gez sürgüsü
  g.push(['ahsap', profil([[7.9, 2.0], [7.9, 2.86, 0.1], [8.3, 2.98, 0.3], [14.2, 2.98, 0.3], [14.6, 2.86, 0.1], [14.6, 2.0]], 1.5, 0.36)]);   // üst kundak
  g.push(['ahsap', profil([[7.6, 0.68], [7.6, 1.92], [14.7, 1.92], [14.7, 0.9, 0.3], [13.9, 0.62, 0.8], [9.0, 0.52, 0.8]], 1.78, 0.42)]);      // alt kundak
  for (let i = 0; i < 3; i++) for (const y of [-0.76, 0.76]) g.push(['koyu', kutu(9.2 + i * 1.5, 10.1 + i * 1.5, y - 0.02, y + 0.02, 2.3, 2.56)]);
  for (const x of [7.5, 14.5]) g.push(['celik', kesit([[-0.92, 0.5], [-0.92, 3.02], [0.92, 3.02], [0.92, 0.5]], x, x + 0.42, 0.05, { yuv: 0.42 })]);   // kundak bilezikleri
  g.push(['celik', boru(14.6, 16.9, 0.34, 2.52)]);                                                                                             // gaz borusu
  g.push(['fosfat', profil([[16.55, 1.25], [16.55, 2.62], [16.85, 2.92], [17.55, 2.92], [17.95, 1.25]], 0.8, 0.08)]);                          // gaz bloğu
  g.push(['celik', torna([[7.6, 0], [7.6, 0.37], [14.9, 0.37], [15.0, 0.33], [19.0, 0.33], [19.0, 0.31], [21.5, 0.31], [21.5, 0]], bz)]);      // namlu
  g.push(['fosfat', boru(14.9, 21.2, 0.085, 1.06, 0, 0.085, 8)]);                                                                              // harbi
  g.push(['fosfat', profil([[19.25, 1.25], [19.25, 2.1], [19.5, 2.5], [20.0, 2.5], [20.25, 2.1], [20.25, 1.25]], 0.74, 0.07)]);                // arpacık kulesi
  for (const y of [-0.31, 0.31]) g.push(['fosfat', profil([[19.5, 2.45], [19.42, 3.2], [19.6, 3.4], [19.9, 3.4], [20.08, 3.2], [20.0, 2.45]], 0.1, 0.03, y)]);
  g.push(['fosfat', boruZ(2.45, 3.22, 0.07, 19.75, 0, 8)]);
  g.push(['fosfat', torna([[21.3, 0.31], [21.3, 0.43], [21.5, 0.5], [22.95, 0.5], [23.3, 0.4], [23.3, 0.21]], bz)]); g.push(delik(23.3, 0.21, bz));   // alev gizleyen
  g.push(['koyu', kutu(21.9, 22.85, -0.15, 0.15, bz + 0.45, bz + 0.52)]);
  for (const y of [-0.52, 0.45]) g.push(['koyu', kutu(21.9, 22.85, y, y + 0.07, bz - 0.15, bz + 0.15)]);
  g.push(['ahsap', profil([[-2.1, 1.45], [-2.1, 0.05], [-11.6, -2.7, 0.4], [-12.3, -2.5], [-12.3, 1.15], [-11.7, 1.42, 0.4]], 1.55, 0.36)]);   // dipçik
  g.push(['lastik', profil([[-12.3, -2.55], [-12.3, 1.2], [-12.6, 1.08], [-12.6, -2.43]], 1.5, 0.1)]);                                         // dipçik tabanı
  g.push(['celik', profil([[-2.65, -0.12], [-2.65, 1.5], [-2.0, 1.5], [-2.0, 0.0]], 1.64, 0.05)]);                                             // dipçik bileziği
  g.push(['fosfat', halka(-9.6, 0, -2.42, 0.3, 0.06)]); g.push(['fosfat', halka(14.72, 1.0, 1.5, 0.26, 0.05, 'x')]);                           // kayış halkaları
  const K = [[-0.7, -0.02], [1.25, -0.02], [0.45, -3.85], [-1.75, -3.6]];
  g.push(['ahsap', profil([K[0], K[1], [0.45, -3.85, 0.3], [-1.75, -3.6, 0.35]], 1.2, 0.3), { uv: 'z' }]);                                     // kabza
  kabzaDis(g, 'ahsap', K[0], K[3], K[1], K[2], 1.27, 6, 0.3, 0.9, { uv: 'z' });
  g.push(['fosfat', korkuluk(1.2, 3.55, 0, -1.38, 0.12, 0.7)]); tt.push(['fosfat', tetik(2.0, -0.05)]);
  g.push(['fosfat', profil([[3.5, -0.3], [3.75, -0.3], [3.62, -1.2], [3.3, -1.28]], 0.5, 0.04)]);                                              // şarjör mandalı
  g.push(['fosfat', profil([[-1.2, 0.95], [-1.2, 1.25], [4.1, 1.08], [4.6, 0.9], [4.55, 0.72], [4.1, 0.78]], 0.07, 0.02, -0.65)]);             // seçici kol (sağ yan)
  g.push(['fosfat', kutu(4.05, 4.6, -0.88, -0.62, 0.74, 0.9, 0.02)]); pim(g, -0.9, 1.1, -0.69, 0.2);
  for (const y of [-0.61, 0.61]) { pim(g, 0.2, 0.55, y); pim(g, 5.6, 1.0, y); pim(g, 2.6, 0.32, y, 0.1); }                                     // perçinler
  g.push(['fosfat', kutu(0.6, 4.6, 0.6, 0.69, 0.74, 1.28, 0.03)]);                                                                             // yan ray plakası (sol)
  g.push(['koyu', kutu(2.2, 6.0, -0.655, -0.6, 1.6, 2.24)]);                                                                                   // kovan atma penceresi
  sg.push(['celikAcik', kutu(2.4, 5.6, -0.72, -0.64, 1.68, 2.18, 0.03)]);                                                                      // sürgü taşıyıcı
  sg.push(['celikAcik', boruY(-1.05, -0.66, 0.15, 5.0, 1.85)]); sg.push(['celikAcik', boruY(-1.36, -1.0, 0.22, 5.0, 1.85)]);                   // kurma kolu (sağ)
  const so = yayOrta(4.85, 0.35, 8.6, 6, 4.2);
  sj.push(['fosfat', profil(serit(so, 2.4), 0.95, 0.1)]);
  for (const k of [0.62, -0.62]) sj.push(['fosfat', profil(serit(so.slice(1), 0.42, k), 1.04, 0.04)]);                                        // boyuna kaburgalar
  for (const i of [2, 4, 6]) sj.push(['fosfat', oturt(kutu(-1.25, 1.25, -0.5, 0.5, -0.07, 0.07, 0.03), so[i])]);                               // enine kuşaklar
  sj.push(['fosfat', oturt(kutu(-1.33, 1.33, -0.54, 0.54, -0.2, 0.12, 0.05), so[7])]);                                                         // taban
  return { ad: 'balyoz', tur: 'tufek', kisim: { govde: g, sarjor: sj, surgu: sg, tetik: tt }, eksen: { sarjor: [4.85, 0, 0.2], surgu: [0, 0, 0], tetik: [2.15, 0, -0.05] }, sarjorYon: [0.12, 0, -1], surguYol: 2.6,
    namlu: [23.4, 0, bz], kovan: [3.8, -0.7, 1.95], sag: { p: [-0.75, -0.5, -1.75] }, sol: { p: [11.4, 0.2, 0.62], tur: 'kundak' }, sarjorTut: { p: [6.6, 0.5, -3.6], tur: 'sarjorYan' }, kurma: { p: [5.0, -1.2, 1.85], tur: 'kurmaSag' }, durus: { p: [22.5, -8.7, -9.0], yaw: 4.3, pitch: 1.3, roll: -3 } };
}

function mizrak() {   // hafif tüfek: düz üst ray, açılır nişangâhlar, ayarlı dipçik
  const bz = 1.95, g = [], sj = [], sg = [], tt = [];
  g.push(['celik', profil([[-1.9, 0.0], [-1.9, 1.4], [6.6, 1.4], [6.6, 0.35], [5.95, 0.12], [5.8, -1.3, 0.15], [3.3, -1.55, 0.15], [3.1, -0.05], [1.3, -0.05]], 1.0, 0.07)]);   // alt gövde + şarjör yuvası
  g.push(['celik', profil([[-2.0, 1.4], [-2.0, 2.5], [-1.3, 2.7], [6.6, 2.7], [6.6, 1.4]], 1.14, 0.14)]);                                      // üst gövde
  ray(g, -1.2, 15.3, 2.68, 31);
  g.push(['siyah', kesit([[-0.95, 1.3], [-0.95, 2.38], [-0.6, 2.72], [0.6, 2.72], [0.95, 2.38], [0.95, 1.3], [0.6, 0.95], [-0.6, 0.95]], 6.6, 15.4, 0.06, { yuv: 0.1 })]);   // sekizgen kundak
  for (let i = 0; i < 6; i++) for (const y of [-0.97, 0.93]) g.push(['koyu', kutu(7.5 + i * 1.3, 8.4 + i * 1.3, y, y + 0.04, 1.62, 2.04)]);   // kundak yarıkları
  g.push(['fosfat', torna([[6.4, 0.9], [6.4, 1.0], [6.5, 1.04], [6.9, 1.04], [7.0, 1.0], [7.0, 0.9]], 1.85, 0, 12)]);                          // namlu somunu
  g.push(['koyu', torna([[15.42, 0.72], [15.42, 0.36]], bz, 0, 16)]);
  g.push(['celik', torna([[15.2, 0], [15.2, 0.36], [18.9, 0.36], [19.0, 0.3], [19.3, 0.3]], bz)]);                                             // namlu
  g.push(['fosfat', torna([[19.15, 0.3], [19.15, 0.46], [19.35, 0.5], [20.55, 0.5], [20.9, 0.4], [20.9, 0.2]], bz)]); g.push(delik(20.9, 0.2, bz));   // alev gizleyen
  for (let i = 0; i < 3; i++) { g.push(['koyu', kutu(19.55 + i * 0.4, 19.78 + i * 0.4, -0.52, 0.52, bz - 0.09, bz + 0.09)]); g.push(['koyu', kutu(19.55 + i * 0.4, 19.78 + i * 0.4, -0.09, 0.09, bz, bz + 0.52)]); }
  g.push(['siyah', kutu(14.0, 15.2, -0.46, 0.46, 2.9, 3.18, 0.05)]);                                                                           // arpacık (açılır)
  g.push(['siyah', profil([[14.3, 3.15], [14.22, 3.85], [14.45, 4.08], [14.9, 4.08], [15.1, 3.85], [15.02, 3.15]], 0.56, 0.05)]);
  g.push(['koyu', kutu(14.2, 15.12, -0.13, 0.13, 3.42, 3.92)]); g.push(['fosfat', boruZ(3.3, 3.86, 0.045, 14.66, 0, 6)]);
  g.push(['siyah', kutu(-1.1, 0.1, -0.46, 0.46, 2.9, 3.18, 0.05)]);                                                                            // gez (açılır)
  g.push(['siyah', profil([[-0.95, 3.15], [-0.95, 3.72], [-0.7, 3.98], [-0.3, 3.98], [-0.05, 3.72], [-0.05, 3.15]], 0.66, 0.06)]);
  g.push(['koyu', boru(-0.97, -0.03, 0.13, 3.58, 0, 0.13, 10)]);
  g.push(['siyah', torna([[-9.3, 0], [-9.3, 0.56], [-9.2, 0.6], [-2.3, 0.6], [-2.3, 0.78], [-1.9, 0.78], [-1.9, 0]], 1.85)]);                  // tampon borusu + somun
  g.push(['polimer', profil([[-6.2, 2.62, 0.2], [-12.4, 2.7, 0.3], [-12.85, 2.3, 0.2], [-12.85, -1.7, 0.2], [-12.2, -2.0, 0.3], [-9.4, 0.7, 0.6], [-6.2, 1.0, 0.2]], 1.5, 0.22, 0,
    { delik: [[[-10.0, 0.85, 0.2], [-12.3, 0.85, 0.2], [-12.3, -1.2, 0.2], [-11.95, -1.2, 0.15]]] })]);                                        // ayarlı dipçik (boşluklu)
  g.push(['lastik', profil([[-12.85, -1.75], [-12.85, 2.32], [-13.1, 2.2], [-13.1, -1.62]], 1.44, 0.1)]);                                      // dipçik tabanı
  g.push(['fosfat', profil([[-7.0, 1.0], [-7.0, 0.72], [-8.6, 0.55], [-8.7, 0.8]], 0.5, 0.05)]);                                               // ayar mandalı
  g.push(['fosfat', halka(-2.1, 0.86, 1.3, 0.22, 0.05, 'x')]);                                                                                 // kayış halkası
  const K = [[-0.5, 0.05], [1.45, 0.05], [0.75, -3.9], [-1.55, -3.75]];
  g.push(['polimer', profil([[-1.6, 0.05, 0.1], K[1], [0.75, -3.9, 0.3], [-1.55, -3.75, 0.35], [-0.78, -0.75, 0.6]], 1.18, 0.25)]);            // kabza
  kabzaDis(g, 'polimer', K[0], K[3], K[1], K[2], 1.24, 7, 0.24, 0.92);
  g.push(['celik', korkuluk(1.3, 3.2, 0, -1.32, 0.11, 0.6)]); tt.push(['fosfat', tetik(2.0, -0.05)]);
  g.push(['fosfat', boruY(0.5, 0.57, 0.22, 0.9, 0.75)]); g.push(['fosfat', kutu(0.75, 1.55, 0.54, 0.62, 0.69, 0.83, 0.02)]);                   // seçici (sol yan)
  g.push(['fosfat', profil([[2.7, 0.75], [2.7, 1.35], [3.2, 1.35], [3.2, 0.75]], 0.1, 0.03, 0.55)]);                                           // sürgü tutucu
  for (const y of [-0.5, 0.5]) { pim(g, -0.9, 0.5, y, 0.11); pim(g, 5.9, 0.75, y, 0.11); }
  g.push(['fosfat', boruY(-0.6, -0.5, 0.16, 3.9, 0.55, 12)]);                                                                                  // şarjör düğmesi (sağ)
  g.push(['koyu', kutu(1.6, 4.6, -0.6, -0.55, 1.75, 2.3)]);                                                                                    // kovan atma penceresi
  g.push(['fosfat', profil([[1.5, 1.3], [1.5, 1.72], [4.7, 1.72], [4.7, 1.3]], 0.08, 0.03, -0.6)]);                                            // açık toz kapağı
  g.push(['celik', profil([[0.3, 1.6], [0.9, 2.3], [1.4, 2.3], [1.4, 1.6]], 0.3, 0.06, -0.6)]);                                                // kovan saptırıcı
  sg.push(['celikAcik', kutu(1.7, 4.5, -0.63, -0.6, 1.82, 2.22)]);                                                                             // sürgü (pencereden görünür)
  sg.push(['siyah', profil([[-2.45, 2.22], [-2.45, 2.5], [-1.6, 2.5], [-1.6, 2.22]], 1.5, 0.06)]); sg.push(['siyah', kutu(-2.3, 2.0, -0.2, 0.2, 2.42, 2.52)]);   // kurma kolu
  sg.push(['fosfat', kutu(-2.35, -1.75, 0.6, 0.8, 2.28, 2.44, 0.03)]);
  const so = yayOrta(4.54, 0.5, 6.1, 2.5, 1.0);
  sj.push(['polimer', profil(serit(so, 2.24), 0.86, 0.1)]);
  for (const i of [2, 3, 4, 5, 6]) sj.push(['polimer', oturt(kutu(-0.92, 0.92, -0.46, 0.46, -0.1, 0.1, 0.03), so[i])]);                        // kaburgalar
  sj.push(['polimer', oturt(kutu(-1.25, 1.25, -0.5, 0.5, -0.36, 0.0, 0.06), so[7])]);                                                          // taban
  return { ad: 'mizrak', tur: 'tufek', kisim: { govde: g, sarjor: sj, surgu: sg, tetik: tt }, eksen: { sarjor: [4.55, 0, 0.3], surgu: [0, 0, 0], tetik: [2.15, 0, -0.05] }, sarjorYon: [0.1, 0, -1], surguYol: 2.4,
    namlu: [21.0, 0, bz], kovan: [3.7, -0.65, 1.95], sag: { p: [-0.6, -0.5, -1.75] }, sol: { p: [11.0, 0.2, 0.9], tur: 'kundak' }, sarjorTut: { p: [5.0, 0.46, -3.0], tur: 'sarjorYan' }, kurma: { p: [3.3, 0.62, 0.75], tur: 'kurmaSol' }, durus: { p: [22.5, -8.7, -9.0], yaw: 4.3, pitch: 1.3, roll: -3 } };
}

function kartal() {   // keskin nişancı tüfeği: sürgülü, büyük dürbün
  const bz = 2.0, dz = 3.9, g = [], sj = [], sg = [], tt = [];
  g.push(['polimerYesil', profil([[-14.2, 2.0, 0.3], [-14.2, -2.9, 0.2], [-12.8, -3.1, 0.5], [-9.5, -1.3, 1.2], [-5.2, -1.1, 0.8], [-2.2, -1.25, 0.35], [-2.9, -3.9, 0.35], [-0.6, -3.7, 0.3], [0.6, -0.9, 0.5], [1.0, -0.6], [4.8, -0.6], [5.6, 0.0, 0.5], [15.0, 0.35, 0.3], [15.0, 1.35, 0.2], [-1.6, 1.35, 0.6], [-3.0, 2.2, 0.8], [-8.5, 2.55, 0.3], [-9.2, 2.0, 0.3]], 1.9, 0.34)]);   // kundak
  g.push(['polimer', profil([[-8.3, 2.1], [-8.3, 2.78, 0.25], [-3.6, 2.5, 0.3], [-3.3, 2.0]], 1.96, 0.3)]);                                    // ayarlı yanak yastığı
  for (const x of [-7.2, -4.6]) g.push(['fosfat', boruY(-1.12, -0.96, 0.22, x, 2.12, 12)]);
  g.push(['polimer', profil([[-14.0, 2.04], [-14.0, -2.98], [-14.22, -2.94], [-14.22, 2.04]], 1.94, 0.05)]);                                   // ara plaka
  g.push(['lastik', profil([[-14.2, 2.02], [-14.2, -2.92], [-14.85, -2.78, 0.25], [-14.85, 1.88, 0.25]], 1.74, 0.2)]);                         // lastik taban
  kabzaDis(g, 'polimer', [-2.2, -1.25], [-2.9, -3.9], [0.45, -1.2], [-0.6, -3.7], 1.96, 6, 0.1, 0.9);
  g.push(['polimer', profil([[7.0, 0.3, 0.1], [7.0, 1.0, 0.1], [13.5, 1.0, 0.1], [13.5, 0.55, 0.1]], 1.96, 0.04)]);                            // kundak tutuş paneli
  g.push(['fosfat', boruZ(-0.05, 0.3, 0.1, 12.8, 0, 8)]); g.push(['fosfat', halka(12.8, 0, -0.2, 0.2, 0.045)]);                                // kayış bağlantıları
  g.push(['fosfat', boruZ(-2.75, -2.35, 0.1, -11.5, 0, 8)]); g.push(['fosfat', halka(-11.5, 0, -2.9, 0.2, 0.045)]);
  g.push(['fosfat', korkuluk(0.9, 2.95, -0.6, -1.7, 0.11, 0.6)]); tt.push(['fosfat', tetik(1.75, -0.6)]);
  g.push(['siyah', torna([[-2.6, 0.46], [-2.6, 0.66], [-2.5, 0.72], [6.5, 0.72], [6.8, 0.62], [6.8, 0]], bz)]);                                // mekanizma gövdesi
  g.push(['koyu', torna([[1.0, 0.735], [4.3, 0.735]], bz, 0, 6, 0.5, 1.25)]);                                                                  // kovan atma penceresi (sağ üst)
  ray(g, 0.2, 7.9, bz + 0.68, 13, 0.4);
  g.push(['siyah', torna([[6.7, 0.5], [6.7, 0.6], [8.2, 0.58], [9.0, 0.54], [30.4, 0.45], [30.4, 0.3]], bz)]);                                 // ağır namlu
  g.push(['siyah', torna([[30.3, 0.4], [30.3, 0.62], [30.5, 0.7], [32.95, 0.7], [33.2, 0.58], [33.2, 0.25]], bz)]); g.push(delik(33.2, 0.25, bz));   // namlu freni
  for (let i = 0; i < 3; i++) g.push(['koyu', kutu(30.85 + i * 0.72, 31.25 + i * 0.72, -0.72, 0.72, bz - 0.17, bz + 0.17)]);
  for (const x of [0.6, 6.6]) {                                                                                                                // dürbün halkaları
    g.push(['siyah', kutu(x, x + 0.85, -0.36, 0.36, 2.9, dz - 0.5, 0.04)]);
    g.push(['siyah', torna([[x - 0.02, 0.6], [x - 0.02, 0.72], [x + 0.06, 0.78], [x + 0.79, 0.78], [x + 0.87, 0.72], [x + 0.87, 0.6]], dz, 0, 20)]);
    for (const y of [-0.98, 0.74]) g.push(['siyah', kutu(x + 0.1, x + 0.75, y, y + 0.24, dz - 0.16, dz + 0.16, 0.03)]);
    pim(g, x + 0.42, dz, -0.98, 0.1); pim(g, x + 0.42, dz, 0.98, 0.1);
  }
  g.push(['siyah', torna([[-3.72, 0.62], [-3.72, 0.8], [-1.95, 0.8], [-1.75, 0.72], [-1.55, 0.74], [-0.75, 0.74], [-0.55, 0.6], [3.45, 0.6], [3.55, 0.8], [4.85, 0.8], [4.95, 0.6], [9.7, 0.6], [12.0, 1.0], [12.2, 1.04], [14.6, 1.04], [14.6, 0.95], [14.2, 0.95]], dz)]);   // dürbün gövdesi
  g.push(['cam', torna([[14.2, 0.95], [14.28, 0.62], [14.32, 0.3], [14.33, 0]], dz, 0, 20)]);                                                  // ön mercek
  g.push(['lastik', torna([[-3.95, 0.64], [-4.25, 0.64], [-4.25, 0.84], [-4.05, 0.9], [-3.7, 0.9], [-3.7, 0.8]], dz)]);                        // göz lastiği
  g.push(['cam', torna([[-4.0, 0], [-3.97, 0.35], [-3.9, 0.64]], dz, 0, 16)]);                                                                 // arka mercek
  const kule = [[0.5, 0.36], [0.74, 0.36], [0.74, 0.46], [1.22, 0.46], [1.3, 0.4], [1.3, 0]];                                                  // ayar kuleleri
  g.push(['siyah', tornaE(kule, 'z', 4.2, 0, dz)]); g.push(['siyah', tornaE(kule, 'y', 4.2, 0, dz)]); g.push(['siyah', tornaE(kule, '-y', 4.2, 0, dz)]);
  sg.push(['celikAcik', torna([[-2.95, 0], [-2.95, 0.36], [-2.85, 0.44], [2.0, 0.44], [2.0, 0]], bz, 0, 16)]);                                 // sürgü
  sg.push(['siyah', torna([[-3.5, 0], [-3.5, 0.3], [-3.3, 0.5], [-2.9, 0.52], [-2.9, 0]], bz, 0, 16)]);                                        // sürgü kapağı
  sg.push(['siyah', boruY(-1.75, -0.4, 0.15, -1.9, bz, 10)]); sg.push(['siyah', kure(-1.9, -1.95, bz - 0.1, 0.38)]);                           // sürgü kolu ve topuzu
  sj.push(['fosfat', profil([[3.1, -0.3], [5.3, -0.3], [5.4, -2.4, 0.15], [3.2, -2.5, 0.15]], 1.0, 0.08)]);
  sj.push(['fosfat', kutu(3.6, 4.9, -0.54, 0.54, -1.9, -1.1, 0.04)]);
  sj.push(['polimer', profil([[3.05, -2.3], [5.5, -2.2], [5.52, -2.52], [3.1, -2.64]], 1.12, 0.06)]);                                          // taban
  return { ad: 'kartal', tur: 'nisanci', kisim: { govde: g, sarjor: sj, surgu: sg, tetik: tt }, eksen: { sarjor: [4.2, 0, -0.4], surgu: [0, 0, bz], tetik: [1.9, 0, -0.6] }, sarjorYon: [0.03, 0, -1], surguYol: 3.4,
    namlu: [33.3, 0, bz], kovan: [2.6, -0.75, 2.1], sag: { p: [-1.65, -0.5, -2.45] }, sol: { p: [10.2, 0.2, 0.25], tur: 'kundak' }, sarjorTut: { p: [4.2, 0.2, -2.5], tur: 'sarjorAlt' }, kurma: { p: [-1.9, -1.95, 1.9], tur: 'topuz', el: 'R' }, durus: { p: [24.0, -9.0, -8.7], yaw: 3.0, pitch: 0.8, roll: -3 } };
}

function ari() {   // hafif makineli: kısa gövde, kabzada uzun şarjör, öndeki dik tutamak
  const bz = 1.3, g = [], sj = [], sg = [], tt = [];
  g.push(['polimer', profil([[-3.2, -0.1], [-3.2, 0.95], [7.6, 0.95], [7.6, 0.5], [6.4, 0.2], [6.2, -0.1]], 1.5, 0.16)]);                      // alt gövde (polimer)
  g.push(['celik', profil([[-3.2, 0.9], [-3.2, 1.9], [-2.6, 2.2], [7.6, 2.2], [7.6, 0.9]], 1.44, 0.08)]);                                      // üst gövde (çelik)
  ray(g, -2.6, 7.3, 2.18, 20, 0.4);
  g.push(['fosfat', profil([[6.3, 2.44], [6.3, 3.0], [6.5, 3.2], [6.8, 3.2], [7.0, 3.0], [7.0, 2.44]], 0.44, 0.05)]);                          // arpacık
  g.push(['fosfat', kutu(-2.5, -1.8, -0.4, 0.4, 2.4, 2.6, 0.03)]);
  for (const y of [-0.24, 0.24]) g.push(['fosfat', kutu(-2.4, -1.9, y - 0.12, y + 0.12, 2.5, 3.1, 0.03)]);                                     // gez
  g.push(['celik', torna([[7.5, 0.3], [7.5, 0.62], [7.9, 0.62], [8.0, 0.42], [9.1, 0.42]], bz)]);                                              // namlu somunu + namlu
  g.push(['fosfat', torna([[9.0, 0.42], [9.0, 0.52], [9.1, 0.56], [9.6, 0.56], [9.8, 0.46], [9.8, 0.22]], bz)]); g.push(delik(9.8, 0.22, bz));
  for (let i = 0; i < 3; i++) for (const y of [-0.74, 0.7]) g.push(['koyu', kutu(5.5 + i * 0.6, 5.76 + i * 0.6, y, y + 0.04, 1.2, 1.9)]);      // soğutma yarıkları
  const K = [[-0.7, -0.05], [1.5, -0.05], [1.0, -4.0], [-1.3, -4.0]];
  g.push(['polimer', profil([[-1.5, 0.0, 0.1], K[1], [1.0, -4.0, 0.2], [-1.3, -4.0, 0.25], [-0.85, -0.8, 0.5]], 1.25, 0.25)]);                 // kabza (şarjör içinden geçer)
  kabzaDis(g, 'polimer', K[0], K[3], K[1], K[2], 1.31, 7, 0.22, 0.9);
  g.push(['polimer', profil([[-1.45, -3.75], [1.15, -3.75], [1.2, -4.12], [-1.5, -4.12]], 1.36, 0.08)]);                                       // şarjör ağzı
  g.push(['polimer', korkuluk(1.4, 3.35, -0.1, -1.36, 0.12, 0.62)]); tt.push(['fosfat', tetik(2.05, -0.1)]);
  g.push(['siyah', kutu(4.3, 6.3, -0.5, 0.5, -0.32, 0.02, 0.04)]);                                                                             // alt ray bloğu
  g.push(['polimer', profil([[4.6, -0.1], [6.0, -0.1], [5.85, -3.3, 0.3], [4.9, -3.4, 0.3]], 1.1, 0.3)]);                                      // dik tutamak
  for (let i = 0; i < 4; i++) g.push(['polimer', kutu(4.95, 5.82, -0.585, 0.585, -1.2 - i * 0.5, -0.96 - i * 0.5, 0.04)]);
  g.push(['fosfat', boruY(0.74, 0.82, 0.2, -1.2, 0.55)]); g.push(['fosfat', kutu(-1.2, -0.4, 0.76, 0.83, 0.49, 0.61, 0.02)]);                  // seçici
  for (const y of [-0.75, 0.75]) { pim(g, 3.6, 0.45, y, 0.11); pim(g, -2.4, 0.45, y, 0.11); }
  g.push(['koyu', kutu(1.0, 5.0, 0.7, 0.74, 1.52, 1.72)]);                                                                                     // kurma kolu yarığı (sol)
  sg.push(['fosfat', boruY(0.72, 1.12, 0.2, 4.4, 1.62, 12)]); sg.push(['fosfat', boruY(1.0, 1.16, 0.27, 4.4, 1.62, 12)]);                      // kurma kolu
  g.push(['koyu', kutu(1.6, 4.4, -0.745, -0.7, 1.35, 1.95)]); sg.push(['celikAcik', kutu(1.7, 4.3, -0.77, -0.745, 1.42, 1.88)]);               // kovan atma penceresi + sürgü
  g.push(['fosfat', kutu(-3.4, -3.15, -0.6, 0.6, 0.2, 1.9, 0.06)]); g.push(['fosfat', halka(-3.0, 0.82, 1.35, 0.24, 0.05, 'x')]);              // arka kapak, kayış halkası
  sj.push(['fosfat', profil([[-0.2, -0.6], [1.2, -0.6], [0.2, -8.9], [-1.2, -8.9]], 0.8, 0.07)]);                                              // şarjör (kabzanın içine kadar uzanır)
  sj.push(['fosfat', profil([[-0.02, -4.3], [0.3, -4.3], [-0.42, -8.6], [-0.74, -8.6]], 0.88, 0.03)]);
  sj.push(['polimer', profil([[0.35, -8.8], [-1.35, -8.8], [-1.4, -9.18], [0.3, -9.18]], 0.94, 0.08)]);
  return { ad: 'ari', tur: 'hafif', kisim: { govde: g, sarjor: sj, surgu: sg, tetik: tt }, eksen: { sarjor: [0.15, 0, -3.5], surgu: [0, 0, 0], tetik: [2.2, 0, -0.1] }, sarjorYon: [-0.13, 0, -1], surguYol: 1.5,
    namlu: [9.9, 0, bz], kovan: [3.0, -0.8, 1.7], sag: { p: [-0.6, -0.52, -1.8] }, sol: { p: [5.25, 0.5, -1.8], tur: 'tutamak' }, sarjorTut: { p: [-0.5, 0.1, -9.2], tur: 'sarjorAlt' }, kurma: { p: [4.4, 1.0, 1.62], tur: 'kurmaSol' }, durus: { p: [20.5, -7.2, -6.8], yaw: 5.0, pitch: 1.6, roll: -3 } };
}

function tokmak() {   // ağır tabanca: iri gövde, saten çelik sürgü, ceviz kabza kapakları
  const bz = 1.6, g = [], sj = [], sg = [], tt = [];
  g.push(['celik', profil([[-1.6, 0.35], [-1.6, 0.95], [7.4, 0.95], [7.4, 0.4], [7.1, 0.22], [4.0, 0.22], [3.6, 0.05], [1.0, 0.05], [0.9, 0.35]], 1.15, 0.08)]);   // gövde + alt ray
  for (let i = 0; i < 4; i++) g.push(['koyu', kutu(4.5 + i * 0.6, 4.72 + i * 0.6, -0.5, 0.5, 0.18, 0.3)]);
  g.push(['celik', profil([[-1.7, 0.4], [0.95, 0.4], [0.15, -4.5, 0.2], [-2.5, -4.3, 0.3]], 1.16, 0.2)]);                                      // kabza iskeleti
  g.push(['celik', profil([[-1.5, 0.95], [-2.55, 1.1, 0.15], [-2.5, 0.85, 0.1], [-1.75, 0.3, 0.3]], 0.9, 0.2)]);                               // kuyruk
  for (const y of [-0.6, 0.6]) { g.push(['ahsap', profil([[-1.45, 0.0, 0.15], [0.6, 0.0, 0.15], [-0.1, -4.2, 0.2], [-2.2, -4.0, 0.2]], 0.12, 0.05, y), { uv: 'z' }]); pim(g, -0.85, -2.1, y * 1.1, 0.16); }
  kabzaDis(g, 'ahsap', [-1.45, 0.0], [-2.2, -4.0], [0.6, 0.0], [-0.1, -4.2], 1.38, 7, 0.08, 0.42, { uv: 'z' }); kabzaDis(g, 'ahsap', [-1.45, 0.0], [-2.2, -4.0], [0.6, 0.0], [-0.1, -4.2], 1.38, 7, 0.58, 0.92, { uv: 'z' });
  g.push(['celik', korkuluk(0.9, 3.5, 0.1, -1.4, 0.13, 0.56)]); tt.push(['fosfat', tetik(1.75, 0.05)]);
  g.push(['celikAcik', torna([[3.0, 0], [3.0, 0.36], [8.95, 0.36], [8.95, 0.2]], bz, 0, 16)]); g.push(delik(8.95, 0.2, bz));                   // namlu (sürgü geri gidince görünür)
  g.push(['fosfat', profil([[-1.7, 1.0], [-2.1, 1.45, 0.1], [-2.05, 1.95, 0.15], [-1.7, 1.8]], 0.3, 0.05)]);                                   // horoz
  g.push(['fosfat', boruY(0.58, 0.67, 0.2, -0.7, 0.8)]); g.push(['fosfat', kutu(-1.0, 0.25, 0.6, 0.68, 0.72, 0.88, 0.02)]);                    // emniyet
  g.push(['fosfat', profil([[1.6, 0.62], [1.6, 0.9], [3.6, 0.9], [3.9, 0.7], [3.6, 0.62]], 0.07, 0.02, 0.62)]);                                // sürgü tutucu
  g.push(['fosfat', boruY(0.58, 0.68, 0.15, 0.55, -0.35, 12)]);                                                                                // şarjör düğmesi
  sg.push(['krom', profil([[-1.7, 0.95], [-1.7, 2.15], [-1.2, 2.35], [8.55, 2.35], [8.9, 2.1], [8.9, 0.95]], 1.22, 0.12)]);                    // sürgü (kızak)
  sg.push(['krom', profil([[-0.6, 2.3], [-0.6, 2.46], [8.3, 2.46], [8.5, 2.3]], 0.5, 0.05)]);                                                  // üst şerit
  for (let i = 0; i < 6; i++) for (const y of [-0.635, 0.6]) sg.push(['koyu', kutu(-1.3 + i * 0.28, -1.2 + i * 0.28, y, y + 0.035, 1.15, 2.15)]);   // arka tırtıllar
  for (let i = 0; i < 3; i++) for (const y of [-0.635, 0.6]) sg.push(['koyu', kutu(5.5 + i * 0.85, 6.05 + i * 0.85, y, y + 0.035, 1.45, 2.0)]);     // hafifletme pencereleri
  sg.push(['koyu', kutu(1.4, 3.2, -0.635, -0.3, 1.75, 2.37)]); sg.push(['celikAcik', kutu(1.55, 3.05, -0.65, -0.34, 1.86, 2.385)]);             // kovan atma penceresi + namlu yatağı
  sg.push(['fosfat', kutu(8.0, 8.45, -0.07, 0.07, 2.44, 2.78, 0.02)]); sg.push(['fosfat', kutu(-1.55, -0.95, -0.42, 0.42, 2.3, 2.44, 0.03)]);   // arpacık, gez
  for (const y of [-0.26, 0.26]) sg.push(['fosfat', kutu(-1.5, -1.0, y - 0.13, y + 0.13, 2.4, 2.68, 0.03)]);
  sj.push(['fosfat', profil([[-1.25, -0.2], [0.4, -0.2], [-0.32, -4.6], [-1.97, -4.45]], 0.72, 0.06)]);
  sj.push(['celik', profil([[-0.15, -4.48, 0.1], [-2.15, -4.3, 0.1], [-2.22, -4.72, 0.12], [-0.2, -4.9, 0.12]], 1.14, 0.1)]);                  // taban
  return { ad: 'tokmak', tur: 'tabanca', kisim: { govde: g, sarjor: sj, surgu: sg, tetik: tt }, eksen: { sarjor: [-0.4, 0, -0.2], surgu: [0, 0, 0], tetik: [1.9, 0, 0.05] }, sarjorYon: [-0.16, 0, -1], surguYol: 1.9,
    namlu: [9.0, 0, bz], kovan: [1.2, -0.62, 2.0], sag: { p: [-1.0, -0.5, -1.9] }, sol: { p: [-0.5, 0.72, -2.3], tur: 'sarma' }, sarjorTut: { p: [-1.2, 0.1, -4.9], tur: 'sarjorAlt' }, kurma: { p: [0.0, 0.1, 2.36], tur: 'kizak' }, durus: { p: [22.0, -6.4, -6.7], yaw: 5.5, pitch: 2.5, roll: -2 } };
}

function igne() {   // susturuculu tabanca: polimer gövde
  const bz = 1.42, g = [], sj = [], sg = [], tt = [];
  g.push(['polimer', profil([[-1.4, 0.25], [-1.4, 0.8], [5.3, 0.8], [5.3, 0.3], [5.1, 0.18], [3.2, 0.18], [2.9, 0.0], [1.0, 0.0], [0.85, 0.25]], 1.1, 0.1)]);   // gövde + alt ray
  for (let i = 0; i < 3; i++) g.push(['koyu', kutu(3.5 + i * 0.5, 3.7 + i * 0.5, -0.46, 0.46, 0.14, 0.26)]);
  g.push(['polimer', profil([[-2.0, 0.55, 0.12], [0.85, 0.3], [0.2, -4.0, 0.2], [-2.3, -3.85, 0.3], [-1.6, -0.3, 0.5]], 1.15, 0.28)]);         // kabza
  kabzaDis(g, 'polimer', [-1.5, 0.3], [-2.3, -3.85], [0.85, 0.3], [0.2, -4.0], 1.21, 7, 0.24, 0.92);
  g.push(['polimer', korkuluk(0.85, 3.1, 0.05, -1.3, 0.12, 0.56)]); tt.push(['fosfat', tetik(1.7, 0.0)]);
  g.push(['fosfat', kutu(-0.9, 0.35, 0.55, 0.62, 0.5, 0.64, 0.02)]); pim(g, 2.4, 0.5, 0.55, 0.1); pim(g, 2.4, 0.5, -0.55, 0.1);                // sürgü tutucu, pim
  g.push(['polimer', boruY(0.55, 0.66, 0.14, 0.5, -0.3, 10)]);                                                                                 // şarjör düğmesi
  sg.push(['celik', profil([[-1.5, 0.8], [-1.5, 1.85], [-1.1, 2.0], [5.6, 2.0], [5.75, 1.7], [5.75, 0.8]], 1.04, 0.1)]);                       // sürgü
  for (let i = 0; i < 6; i++) for (const y of [-0.545, 0.51]) sg.push(['koyu', kutu(-1.2 + i * 0.25, -1.11 + i * 0.25, y, y + 0.035, 0.95, 1.85)]);
  for (let i = 0; i < 4; i++) for (const y of [-0.545, 0.51]) sg.push(['koyu', kutu(4.3 + i * 0.25, 4.39 + i * 0.25, y, y + 0.035, 0.95, 1.85)]);
  sg.push(['koyu', kutu(1.3, 2.9, -0.545, -0.25, 1.5, 2.02)]); sg.push(['celikAcik', kutu(1.42, 2.78, -0.56, -0.28, 1.58, 2.035)]);             // kovan atma penceresi + namlu yatağı
  sg.push(['fosfat', kutu(5.1, 5.42, -0.07, 0.07, 1.98, 2.46, 0.02)]); sg.push(['fosfat', kutu(-1.35, -0.85, -0.4, 0.4, 1.96, 2.1, 0.03)]);     // yüksek arpacık, gez
  for (const y of [-0.24, 0.24]) sg.push(['fosfat', kutu(-1.3, -0.9, y - 0.12, y + 0.12, 2.06, 2.44, 0.03)]);
  g.push(['celikAcik', boru(5.7, 6.5, 0.28, bz, 0, 0.28, 14)]);                                                                                // dişli namlu ucu
  g.push(['fosfat', torna([[6.3, 0.3], [6.3, 0.52], [6.42, 0.58], [6.9, 0.58], [6.9, 0.4]], bz, 0, 6)]);                                       // anahtar ağızlı (altıgen) somun
  g.push(['siyah', torna([[6.85, 0.3], [6.85, 0.62], [6.95, 0.68], [12.55, 0.68], [12.8, 0.56], [12.8, 0.22]], bz)]); g.push(delik(12.8, 0.22, bz, 0, 0.5));   // susturucu
  for (let i = 0; i < 4; i++) g.push(['fosfat', torna([[11.0 + i * 0.36, 0.67], [11.04 + i * 0.36, 0.71], [11.16 + i * 0.36, 0.71], [11.2 + i * 0.36, 0.67]], bz)]);   // ön kapak halkaları
  for (const fi of [0.6, 2.2, 3.8, 5.4]) g.push(['koyu', torna([[7.4, 0.695], [8.0, 0.695]], bz, 0, 2, fi, 0.3)]);                             // anahtar ağzı oyukları
  sj.push(['fosfat', profil([[-1.15, -0.2], [0.35, -0.2], [-0.2, -4.1], [-1.75, -3.98]], 0.7, 0.06)]);
  sj.push(['polimer', profil([[-0.05, -4.0, 0.1], [-1.9, -3.85, 0.1], [-1.98, -4.22, 0.12], [-0.1, -4.4, 0.12]], 1.1, 0.1)]);                  // taban
  return { ad: 'igne', tur: 'tabanca', kisim: { govde: g, sarjor: sj, surgu: sg, tetik: tt }, eksen: { sarjor: [-0.4, 0, -0.2], surgu: [0, 0, 0], tetik: [1.85, 0, 0.0] }, sarjorYon: [-0.15, 0, -1], surguYol: 1.5,
    namlu: [12.9, 0, bz], kovan: [1.2, -0.55, 1.7], sag: { p: [-0.95, -0.5, -1.75] }, sol: { p: [-0.45, 0.7, -2.1], tur: 'sarma' }, sarjorTut: { p: [-1.1, 0.1, -4.4], tur: 'sarjorAlt' }, kurma: { p: [0.0, 0.1, 2.02], tur: 'kizak' }, durus: { p: [21.5, -6.4, -6.6], yaw: 5.5, pitch: 2.5, roll: -2 } };
}

function bicak() {   // bıçak: x ileri (uç), kesici kenar aşağıda
  const g = [], E = [[2.9, -0.62], [7.9, -0.62], [8.9, -0.3], [9.5, 0.2]];   // E: kesici ağız çizgisi
  const ara = (P, x) => { for (let i = 1; i < P.length; i++) if (x <= P[i][0] || i === P.length - 1) { const a = P[i - 1], b = P[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / ((b[0] - a[0]) || 1); } };
  // Uca doğru incelme; "agiz" ise ağız çizgisindeki noktalar sıfıra yakın inceltilir (düz bileme yüzeyi).
  const incelt = (q, agiz) => { const P = q.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i); let k = x > 7.2 ? Math.max(0.05, (9.5 - x) / 2.3) : 1; if (agiz && Math.abs(P.getZ(i) - ara(E, x)) < 0.012) k = Math.min(k, 0.04); P.setY(i, P.getY(i) * k); } return q; };
  const sp = [[-2.3, 0], [-2.3, 0.46]]; for (let i = 0; i < 7; i++) { const x = -2.15 + i * 0.58, s = 1 + 0.07 * Math.cos((x + 0.2) * 0.9); sp.push([x, 0.5 * s], [x + 0.07, 0.56 * s], [x + 0.4, 0.56 * s], [x + 0.47, 0.5 * s]); } sp.push([2.0, 0.5], [2.0, 0]);
  const sap = torna(sp, 0, 0, 18); sap.scale(1, 0.74, 1); g.push(['lastik', sap]);                                                              // oval, halka oluklu sap
  const topuz = torna([[-2.85, 0], [-2.85, 0.34], [-2.72, 0.46], [-2.3, 0.5], [-2.3, 0]], 0, 0, 18); topuz.scale(1, 0.76, 1); g.push(['celik', topuz]);
  g.push(['celik', profil([[2.0, -0.92, 0.12], [2.0, 0.86, 0.12], [2.36, 0.86, 0.12], [2.36, -0.92, 0.12]], 0.9, 0.1)]);                       // siper
  g.push(['bicak', incelt(profil([[2.35, -0.62], [2.9, -0.62], [2.9, -0.2], [7.6, -0.2], [9.5, 0.2], [7.2, 0.62], [2.35, 0.62]], 0.2, 0.025), false)]);   // namlu sırtı
  const agiz = incelt(profil([[2.9, -0.2], [7.6, -0.2], [9.5, 0.2], [8.9, -0.3], [7.9, -0.62], [2.9, -0.62]], 0.2, 0), true);
  agiz.setAttribute('kenar', new THREE.BufferAttribute(new Float32Array(agiz.attributes.position.count).fill(1), 1)); g.push(['bicak', agiz]);  // bilenmiş ağız
  g.push(['fosfat', kutu(3.3, 6.9, -0.112, 0.112, 0.14, 0.32)]);                                                                               // kan oluğu
  return { ad: 'bicak', tur: 'bicak', kisim: { govde: g }, eksen: {}, namlu: [9.5, 0, 0.2], kovan: null, sag: { p: [0, -0.28, 0], tur: 'yumruk' }, sol: null, durus: { p: [19.5, -8.6, -10.0], yaw: 14, pitch: 55, roll: -12 } };
}

// Kelebek bıçak: iki sap, namlunun köküne iki ayrı pimle bağlıdır; ikisi de 180 derece döner (hareketler g/kelebek.js içinde).
// govde = üst sap (başparmak tarafı; elde duran parça), agiz = namlu (üst sapın piminde döner), sap = alt sap (namlunun öbür piminde döner; parmakların bıraktığı parça).
// Açıkken sapların açık yanı dışa bakar; kapanınca iki sapın arası namluyu örter. Özgün çizim: bilinen bir markanın ya da oyunun modeli değildir.
export const KEL = { px: 2.5, d: 0.31, boy: 6.3, uc: 5.75 };
function kelebek(dolu) {   // dolu: sap levhaları deliksiz (kaplamaların deseni kesilmesin; g/kaplama.js)
  const { px, d, boy, uc } = KEL, e = px - boy, ust = [], alt = [], nm = [];
  for (const [g, s] of [[ust, 1], [alt, -1]]) {
    const z = w => s * (d + w), dis = [[px + 0.29, z(-0.28), 0.24], [px + 0.29, z(0.28), 0.24], [px - 0.8, z(0.27), 0.5], [px - 1.55, z(0.34), 0.7], [px - 3.3, z(0.285), 1.2], [px - 4.9, z(0.36), 0.7], [e + 0.1, z(0.37), 0.2], [e, z(0.12), 0.12], [e + 0.06, z(-0.28), 0.12]];
    const delik = []; if (!dolu) for (let i = 0; i < 5; i++) { const x = px - 1.2 - i * 0.93, b = 0.3 - i * 0.012; delik.push([[x - b - 0.07, z(-0.13), 0.1], [x + b - 0.07, z(-0.13), 0.1], [x + b + 0.07, z(0.14), 0.1], [x - b + 0.07, z(0.14), 0.1]]); }
    for (const y of [-0.16, 0.16]) g.push(['kelSap', profil(dis, 0.15, 0.04, y, { delik })]);                                                     // iki yan levha (araları namlu için boş)
    g.push(['fosfat', kutu(e + 0.05, e + 0.4, -0.09, 0.09, Math.min(z(-0.2), z(0.24)), Math.max(z(-0.2), z(0.24)))]);                             // uç takozu
    g.push(['fosfat', kutu(e + 0.3, px - 0.75, -0.088, 0.088, Math.min(z(-0.275), z(-0.205)), Math.max(z(-0.275), z(-0.205)))]);                  // sırt şeridi (açıkken iki sapın arasında)
    for (const x of [e + 0.24, px - 5.35]) { pim(g, x, z(0.02), 0.236, 0.09); pim(g, x, z(0.02), -0.236, 0.09); }
    g.push(['kelPim', boruY(-0.262, 0.262, 0.175, px, z(0), 18)]); pim(g, px, z(0), 0.262, 0.12, 'kelPim'); pim(g, px, z(0), -0.262, 0.12, 'kelPim');   // dönme pimi
  }
  alt.push(['celikAcik', kutu(e - 0.36, e + 0.3, -0.07, 0.07, -d - 0.1, -d + 0.08, 0.02)], ['celikAcik', kutu(e - 0.5, e - 0.34, -0.19, 0.19, -d - 0.13, -d + 0.11, 0.03)]);   // kilit mandalı
  const E = [[px + 0.95, -0.49], [px + 4.0, -0.49], [px + 5.05, -0.23], [px + uc, 0.14]];
  const cizgi = (P, x) => { for (let i = 1; i < P.length; i++) if (x <= P[i][0] || i === P.length - 1) { const a = P[i - 1], b = P[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / ((b[0] - a[0]) || 1); } };
  const incelt = (q, agz) => { const P = q.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i); let k = x > px + 3.9 ? Math.max(0.05, (px + uc - x) / (uc - 3.9)) : 1; if (agz && Math.abs(P.getZ(i) - cizgi(E, x)) < 0.012) k = Math.min(k, 0.04); P.setY(i, P.getY(i) * k); } return q; };
  nm.push(['kelAgiz', incelt(profil([[px - 0.62, -0.42, 0.18], [px + 0.72, -0.46, 0.05], [px + 0.86, -0.3, 0.06], [px + 0.95, -0.1], [px + 4.3, -0.1], [px + uc, 0.14], [px + 4.45, 0.34], [px + 3.2, 0.46], [px - 0.62, 0.45, 0.18]], 0.15, 0.02), false)]);
  const agz = incelt(profil([[px + 0.95, -0.1], [px + 4.3, -0.1], [px + uc, 0.14], [px + 5.05, -0.23], [px + 4.0, -0.49], [px + 0.95, -0.49]], 0.15, 0), true);
  agz.setAttribute('kenar', new THREE.BufferAttribute(new Float32Array(agz.attributes.position.count).fill(1), 1)); nm.push(['kelAgiz', agz]);
  nm.push(['fosfat', profil([[px + 1.15, 0.12, 0.08], [px + 3.6, 0.12, 0.08], [px + 3.75, 0.26, 0.08], [px + 1.15, 0.26, 0.08]], 0.158, 0)]);        // kan oluğu
  nm.push(['celik', boruY(-0.2, 0.2, 0.07, px - 0.42, 0, 10)]);                                                                                     // durdurma pimi: açıkken iki sapın arasında kalır
  for (const L of [ust, alt, nm]) for (const q of L) q[2] = { mat: q[0] !== 'kelSap' ? 'parlak' : L === alt ? 'ciniAlt' : 'cini' };
  return { ad: 'kelebek', tur: 'bicak', kelebek: true, kisim: { govde: ust, agiz: nm, sap: alt }, eksen: { agiz: [px, 0, d], sap: [px, 0, -d] }, namlu: [px + uc, 0, 0.14], kovan: null, sag: { p: [0, -0.24, 0], tur: 'yumruk' }, sol: null,
    durus: { p: [17.4, -7.0, -7.9], yaw: 38, pitch: 60, roll: -14 } };
}

// Kaplanan bıçağın deliksiz sap geometrileri: [üst, alt]
export function kelebekDolu(M) { const t = kelebek(true), al = (L, ev) => parcaKur(L.filter(q => q[0] === 'kelSap'), M, ev)[0].geometry; return [al(t.kisim.govde, null), al(t.kisim.sap, t.eksen.sap)]; }

// ---------- bombalar ----------
// Gövde dik durur (z yukarı), maşa arkada (başparmağın altında), halka solda. zu: gövdenin üstü; r: maşanın yaslandığı yarıçap; za: maşanın alt ucu.
function bombaUstu(zu, r, za) {
  const g = [], t = zu + 0.98;
  g.push(['celik', tornaE([[zu - 0.05, 0], [zu - 0.05, 0.62], [zu + 0.14, 0.62], [zu + 0.2, 0.5], [zu + 0.62, 0.5], [zu + 0.7, 0.4], [zu + 0.94, 0.4], [zu + 0.98, 0.34], [zu + 0.98, 0]], 'z', 0, 0, 0, 20)]);   // ateşleme başlığı
  g.push(['fosfat', boruY(-0.5, 0.62, 0.075, 0.02, zu + 0.42, 10)]);                                                                                                                  // pim
  const masa = [['celikAcik', profil([[0.42, t + 0.09, 0.05], [-r * 0.72, t + 0.09, 0.4], [-r - 0.27, t - 0.62, 0.5], [-r - 0.2, za, 0.05], [-r - 0.1, za, 0.05], [-r - 0.17, t - 0.62, 0.4], [-r * 0.7, t, 0.3], [0.42, t, 0.05]], 0.62, 0.025)]];
  masa.push(['fosfat', kutu(-0.16, 0.2, -0.22, 0.22, t - 0.1, t + 0.14, 0.03)]);
  const h = [['celikAcik', halka(0.02, 0.62 + 0.52, zu + 0.36, 0.52, 0.055, 'x')], ['celikAcik', halka(0.02, 0.66, zu + 0.42, 0.1, 0.045, 'x')]];
  return { govde: g, masa, halka: h };
}
const bombaTanim = (ad, u, g, r, zu) => ({ ad, tur: 'bomba', kisim: { govde: u.govde.concat(g), masa: u.masa, halka: u.halka }, eksen: { masa: [0, 0, 0], halka: [0, 0, 0] }, halkaYer: [0.02, 1.14, zu + 0.36], namlu: [0, 0, zu], kovan: null,
  sag: { p: [-0.05, -(r - 0.42), -0.35], tur: 'bomba' }, sol: null, durus: { p: [18.5, -7.4, -5.7], yaw: 24, pitch: 6, roll: -10 } });
function cakar() {   // ışık bombası: delikli ince boru, açık renk bilezikler
  const g = [], r = 0.92, z0 = -2.3, z1 = 2.1;
  g.push(['celik', tornaE([[z0, 0], [z0, 0.78], [z0 + 0.1, r + 0.12], [z0 + 0.62, r + 0.12], [z0 + 0.7, r], [z1 - 0.7, r], [z1 - 0.62, r + 0.12], [z1 - 0.12, r + 0.12], [z1, 0.8], [z1, 0]], 'z', 0, 0, 0, 28)]);
  for (const z of [z0 + 0.98, z1 - 0.98]) g.push(['bantAcik', tornaE([[z - 0.14, r], [z - 0.14, r + 0.035], [z + 0.14, r + 0.035], [z + 0.14, r]], 'z', 0, 0, 0, 28)]);
  for (let s = 0; s < 3; s++) for (let i = 0; i < 8; i++) { const a = (i + (s & 1) * 0.5) * Math.PI / 4, q = boruY(0, 0.07, 0.17, 0, 0, 12); q.translate(0, r - 0.03, 0); q.rotateZ(a); q.translate(0, 0, -0.78 + s * 0.68); g.push(['koyu', q]); }   // üç sıra gaz deliği
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, q = kutu(-0.2, 0.2, 0.86, 1.09, z0 + 0.16, z0 + 0.56, 0.03); q.rotateZ(a); g.push(['fosfat', q]); }   // alt bilezikte altı düz yüz
  return bombaTanim('cakar', bombaUstu(z1, r + 0.1, -0.7), g, r, z1);
}
function duman() {   // sis bombası: geniş sac kutu, turuncu bant, üstte gaz delikleri
  const g = [], r = 1.14, z0 = -2.45, z1 = 2.0;
  g.push(['gaz', tornaE([[z0, 0], [z0, r - 0.12], [z0 + 0.06, r + 0.06], [z0 + 0.2, r + 0.06], [z0 + 0.26, r], [z1 - 0.3, r], [z1 - 0.24, r + 0.05], [z1 - 0.1, r + 0.05], [z1 - 0.02, r - 0.1], [z1, 0.7], [z1, 0]], 'z', 0, 0, 0, 30)]);
  g.push(['bantTuruncu', tornaE([[-0.15, r], [-0.15, r + 0.03], [0.75, r + 0.03], [0.75, r]], 'z', 0, 0, 0, 30)]);
  g.push(['bantAcik', tornaE([[-0.55, r], [-0.55, r + 0.028], [-0.38, r + 0.028], [-0.38, r]], 'z', 0, 0, 0, 30)]);
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; g.push(['koyu', boruZ(z1 - 0.05, z1 + 0.012, 0.13, Math.cos(a) * 0.86, Math.sin(a) * 0.86, 12)]); }
  return bombaTanim('duman', bombaUstu(z1, r + 0.02, -0.9), g, r, z1);
}
function gulle() {   // el bombası: yivli yuvarlak gövde, sarı bant
  const g = [], R = 1.28, P = [], n = 22;
  for (let i = 0; i <= n; i++) { const f = -Math.PI / 2 + Math.PI * i / n, z = Math.sin(f) * R * 1.12, yiv = Math.abs(((i + 1) % 5) - 2) === 2 ? 0.05 : 0; P.push([z, Math.max(0, Math.cos(f) * R - (i > 2 && i < n - 2 ? yiv : 0))]); }
  g.push(['dokum', tornaE(P, 'z', 0, 0, 0, 30)]);
  g.push(['bantSari', tornaE([[0.52, R * 0.925], [0.52, R * 0.945], [0.74, R * 0.875], [0.74, R * 0.85]], 'z', 0, 0, 0, 30)]);
  g.push(['celik', tornaE([[1.22, 0.3], [1.22, 0.72], [1.4, 0.72], [1.4, 0.3]], 'z', 0, 0, 0, 20)]);
  return bombaTanim('gulle', bombaUstu(1.36, R - 0.02, -0.75), g, R - 0.12, 1.36);
}

export const TANIMLAR = [balyoz, tokmak, kartal, ari, mizrak, igne, bicak, cakar, duman, gulle, kelebek];   // sıra SIM.SILAHLAR ile aynı; ondan sonrakiler yalnız görünümdür (kelebek: bıçağın başka modeli)
export const BICAK_NO = 6, KELEBEK_NO = 10;

// Parça listesinden ağlar: her parçanın normalleri ve doku koordinatları kurulur, malzemeye göre birleştirilir. ev: dönme noktası (geometri ona göre kaydırılır).
export function parcaKur(liste, M, ev) {
  const kume = new Map(), ag = [];
  for (const [kap, geo, o] of liste) {
    const mat = o && o.mat ? M[o.mat] : KAPLAMA[kap] ? M.govde : M[kap]; if (!mat) throw new Error('malzeme yok: ' + kap);
    const q = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const a of Object.keys(q.attributes)) if (a !== 'position' && a !== 'kenar') q.deleteAttribute(a);
    yumusat(q, (o && o.aci) || 0.7); kapla(q, SUTUN.indexOf(kap), o && o.uv, o && o.asin !== undefined ? o.asin : 1); q.deleteAttribute('kenar');
    if (ev) q.translate(-ev[0], -ev[1], -ev[2]);
    if (!kume.has(mat)) kume.set(mat, []); kume.get(mat).push(q);
  }
  for (const [mat, L] of kume) { const m = new THREE.Mesh(mergeGeometries(L, false), mat); m.frustumCulled = false; ag.push(m); }
  return ag;
}
// Tanımdan sahne nesnesi. Dönüş: { grup, parca: { sarjor, surgu, tetik }, tanim }
export function silahKur(tanim, M) {
  const grup = new THREE.Group(), parca = {};
  for (const ad of Object.keys(tanim.kisim)) {
    const ev = (tanim.eksen && tanim.eksen[ad]) || [0, 0, 0], g = ad === 'govde' ? grup : new THREE.Group();
    for (const ag of parcaKur(tanim.kisim[ad], M, g === grup ? null : ev)) g.add(ag);
    if (g !== grup) { g.position.set(ev[0], ev[1], ev[2]); grup.add(g); parca[ad] = g; }
  }
  return { grup, parca, tanim };
}
