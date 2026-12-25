// Meydan: arenanın görüntüsü. Haritadaki çarpışma kutularından dokulu bir avlu kurar (duvar, taş, sandık, saman, kuyu, kapı ve pencereler).
// Görüntü çarpışmayı değiştirmez: her parça kendi kutusunun içinde kalır (yalnız duvar süsleri birkaç birim taşar).
// Eksenler oyunla aynıdır: x doğu, y kuzey, z yukarı. 1 birim yaklaşık 2,54 cm.
import * as THREE from 'three';

export const DOKU_ADLARI = ['siva_beyaz', 'siva_sari', 'tas_duvar', 'cakil', 'kum', 'kaldirim', 'tahta', 'pas', 'kiremit', 'saman', 'cuval'];
// bir doku tekrarının dünyadaki boyu (birim)
const OLCEK = { siva_beyaz: 118, siva_sari: 118, tas_duvar: 84, cakil: 92, kum: 130, kaldirim: 104, tahta: 62, pas: 60, kiremit: 58, saman: 52, cuval: 30 };

export function rastgele(tohum) { let t = tohum >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

export function dokuYukle(kok, yonetici, aniso) {
  const yuk = new THREE.TextureLoader(yonetici), D = {};
  const al = (ad, renkli) => { const t = yuk.load(kok + ad + '.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (renkli) t.colorSpace = THREE.SRGBColorSpace; return t; };
  for (const ad of DOKU_ADLARI) D[ad] = { renk: al(ad + '_renk', true), normal: al(ad + '_normal'), arm: al(ad + '_arm') };
  return D;
}

// Yumuşak, tekrarlanan gürültü dokusu (üç bağımsız kanal): büyük yüzeylerde renk oynaması ve zemin karışımı için.
export function gurultuDokusu(boy = 256) {
  const r = rastgele(20261224), veri = new Uint8Array(boy * boy * 4);
  for (let k = 0; k < 3; k++) {
    const alan = new Float32Array(boy * boy); let genlik = 1, top = 0;
    for (const hucre of [4, 8, 16, 32, 64]) {
      const n = boy / hucre, g = new Float32Array(hucre * hucre); for (let i = 0; i < g.length; i++) g[i] = r();
      for (let y = 0; y < boy; y++) for (let x = 0; x < boy; x++) {
        const fx = x / n, fy = y / n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = g[(y0 % hucre) * hucre + (x0 % hucre)], b = g[(y0 % hucre) * hucre + ((x0 + 1) % hucre)], c = g[((y0 + 1) % hucre) * hucre + (x0 % hucre)], d = g[((y0 + 1) % hucre) * hucre + ((x0 + 1) % hucre)];
        alan[y * boy + x] += genlik * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
      top += genlik; genlik *= 0.55;
    }
    let enAz = 1e9, enCok = -1e9; for (let i = 0; i < alan.length; i++) { enAz = Math.min(enAz, alan[i]); enCok = Math.max(enCok, alan[i]); }
    for (let i = 0; i < alan.length; i++) veri[i * 4 + k] = Math.round(255 * (alan[i] - enAz) / (enCok - enAz));
  }
  for (let i = 0; i < boy * boy; i++) veri[i * 4 + 3] = 255;
  const t = new THREE.DataTexture(veri, boy, boy, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// ---------- geometri toplayıcı: malzeme başına tek ağ ----------
class Yigin {
  constructor() { this.h = new Map(); }
  al(ad) { let y = this.h.get(ad); if (!y) { y = { p: [], n: [], u: [], c: [], i: [] }; this.h.set(ad, y); } return y; }
  dortgen(ad, k, n, uv, renk) {   // k: 4 köşe (dışarıdan bakınca saat yönünün tersine), uv: 4 çift
    const y = this.al(ad), s = y.p.length / 3, c = renk || BEYAZ;
    for (let i = 0; i < 4; i++) { y.p.push(k[i][0], k[i][1], k[i][2]); y.n.push(n[0], n[1], n[2]); y.u.push(uv[i][0], uv[i][1]); y.c.push(c[0], c[1], c[2]); }
    y.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  // Eksenlere paralel kutu; doku dünya ölçeğinde döşenir. yuz: bit maskesi (+x 1, -x 2, +y 4, -y 8, üst 16, alt 32). kay: doku kaydırması.
  kutu(ad, a, b, renk, yuz = 31, kay = 0, olcek) {
    const o = 1 / (olcek || OLCEK[ad] || 64), [ax, ay, az] = a, [bx, by, bz] = b, k = kay;
    if (yuz & 1) this.dortgen(ad, [[bx, ay, az], [bx, by, az], [bx, by, bz], [bx, ay, bz]], [1, 0, 0], [[ay * o + k, az * o + k], [by * o + k, az * o + k], [by * o + k, bz * o + k], [ay * o + k, bz * o + k]], renk);
    if (yuz & 2) this.dortgen(ad, [[ax, by, az], [ax, ay, az], [ax, ay, bz], [ax, by, bz]], [-1, 0, 0], [[-by * o + k, az * o + k], [-ay * o + k, az * o + k], [-ay * o + k, bz * o + k], [-by * o + k, bz * o + k]], renk);
    if (yuz & 4) this.dortgen(ad, [[bx, by, az], [ax, by, az], [ax, by, bz], [bx, by, bz]], [0, 1, 0], [[-bx * o + k, az * o + k], [-ax * o + k, az * o + k], [-ax * o + k, bz * o + k], [-bx * o + k, bz * o + k]], renk);
    if (yuz & 8) this.dortgen(ad, [[ax, ay, az], [bx, ay, az], [bx, ay, bz], [ax, ay, bz]], [0, -1, 0], [[ax * o + k, az * o + k], [bx * o + k, az * o + k], [bx * o + k, bz * o + k], [ax * o + k, bz * o + k]], renk);
    if (yuz & 16) this.dortgen(ad, [[ax, ay, bz], [bx, ay, bz], [bx, by, bz], [ax, by, bz]], [0, 0, 1], [[ax * o + k, ay * o + k], [bx * o + k, ay * o + k], [bx * o + k, by * o + k], [ax * o + k, by * o + k]], renk);
    if (yuz & 32) this.dortgen(ad, [[ax, by, az], [bx, by, az], [bx, ay, az], [ax, ay, az]], [0, 0, -1], [[ax * o + k, -by * o + k], [bx * o + k, -by * o + k], [bx * o + k, -ay * o + k], [ax * o + k, -ay * o + k]], renk);
  }
  // Döndürülmüş kutu: merkez m, boyutlar d (yerel x, y, z), eksenler E (3 birim vektör). Doku yerel ölçekte döşenir.
  egik(ad, m, d, E, renk, olcek) {
    const o = 1 / (olcek || OLCEK[ad] || 64), h = [d[0] / 2, d[1] / 2, d[2] / 2];
    const nokta = (sx, sy, sz) => [m[0] + E[0][0] * sx * h[0] + E[1][0] * sy * h[1] + E[2][0] * sz * h[2], m[1] + E[0][1] * sx * h[0] + E[1][1] * sy * h[1] + E[2][1] * sz * h[2], m[2] + E[0][2] * sx * h[0] + E[1][2] * sy * h[1] + E[2][2] * sz * h[2]];
    const yuzler = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]];   // [normal ekseni, u ekseni, v ekseni, işaret]
    for (const [ne, ue, ve, is] of yuzler) {
      const s = [0, 0, 0], kose = [];
      for (const [su, sv] of (is > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[1, -1], [-1, -1], [-1, 1], [1, 1]])) { s[ne] = is; s[ue] = su; s[ve] = sv; kose.push([nokta(s[0], s[1], s[2]), [su * h[ue] * o, sv * h[ve] * o]]); }
      this.dortgen(ad, kose.map(q => q[0]), [E[ne][0] * is, E[ne][1] * is, E[ne][2] * is], kose.map(q => q[1]), renk);
    }
  }
  aglar(malzemeAl) {
    const cik = [];
    for (const [ad, y] of this.h) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(y.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(y.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(y.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(y.c, 3)); g.setIndex(y.i);
      g.computeBoundingSphere(); g.computeBoundingBox();
      const ag = new THREE.Mesh(g, malzemeAl(ad)); ag.castShadow = ad !== 'boya'; ag.receiveShadow = true; ag.name = ad; ag.matrixAutoUpdate = false; cik.push(ag);
    }
    return cik;
  }
}
const BEYAZ = [1, 1, 1];
const ton = (r, t, oyna) => { const k = 1 + (r() - 0.5) * oyna; return [t[0] * k, t[1] * k, t[2] * k]; };

// ---------- malzemeler ----------
// Her dünya malzemesine eklenen kat: büyük ölçekli renk oynaması ve yere yakın kirlenme (dünya konumuna göre).
function dunyaKati(m, G, kir) {
  m.onBeforeCompile = sh => {
    sh.uniforms.gurultu = { value: G }; sh.uniforms.kir = { value: new THREE.Vector2(kir[0], kir[1]) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDunya;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDunya = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDunya;\nuniform sampler2D gurultu;\nuniform vec2 kir;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float gN = texture2D(gurultu, vDunya.xy / 610.0 + vDunya.z / 395.0).r;
        float gM = texture2D(gurultu, vDunya.xy / 173.0 - vDunya.z / 211.0).g;
        diffuseColor.rgb *= 0.86 + 0.20 * gN + 0.10 * gM;
        float gK = smoothstep(0.0, kir.x, vDunya.z + (gM - 0.5) * kir.x * 0.9);
        diffuseColor.rgb *= mix(vec3(kir.y, kir.y * 0.95, kir.y * 0.88), vec3(1.0), gK);`);
  };
  return m;
}

// Zemin: iki dokunun gürültüyle karışımı; istenirse ortada taş döşeli daire (harman yeri).
function zeminMalzemesi(D, G, A, B, C, daire, esik) {
  const m = new THREE.MeshStandardMaterial({ map: A.renk, normalMap: A.normal, roughnessMap: A.arm, metalness: 0, roughness: 1 });
  m.normalScale.set(1.1, 1.1);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { renkB: { value: B.renk }, norB: { value: B.normal }, armB: { value: B.arm }, renkC: { value: (C || B).renk }, norC: { value: (C || B).normal }, armC: { value: (C || B).arm },
      gurultu: { value: G }, daire: { value: new THREE.Vector4(daire[0], daire[1], daire[2], C ? 1 : 0) }, esik: { value: new THREE.Vector2(esik[0], esik[1]) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDunya;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDunya = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vDunya; uniform sampler2D renkB, norB, armB, renkC, norC, armC, gurultu; uniform vec4 daire; uniform vec2 esik; vec2 zA, zB, zC; float kB, kC;`)
      .replace('#include <map_fragment>', `
        zA = vDunya.xy / ${OLCEK.cakil.toFixed(1)}; zB = vDunya.xy / ${OLCEK.kum.toFixed(1)}; zC = vDunya.xy / ${OLCEK.kaldirim.toFixed(1)};
        vec3 gG = texture2D(gurultu, vDunya.xy / 880.0).rgb; float gI = texture2D(gurultu, vDunya.xy / 97.0).g;
        kB = smoothstep(esik.x, esik.y, gG.r * 0.72 + gI * 0.28);
        float uz = length(vDunya.xy - daire.xy) + (gI - 0.5) * 34.0 + (gG.b - 0.5) * 60.0;
        kC = daire.w * (1.0 - smoothstep(daire.z - 14.0, daire.z + 10.0, uz));
        vec4 sampledDiffuseColor = mix(mix(texture2D(map, zA) * vec4(1.22, 1.16, 1.06, 1.0), texture2D(renkB, zB) * vec4(0.8, 0.78, 0.74, 1.0), kB), texture2D(renkC, zC) * 0.92, kC);
        sampledDiffuseColor.rgb *= 0.9 + 0.2 * gG.g;
        diffuseColor *= sampledDiffuseColor;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * mix(mix(texture2D(roughnessMap, zA).g, texture2D(armB, zB).g, kB), texture2D(armC, zC).g, kC);`)
      .replace('#include <normal_fragment_maps>', `vec3 mapN = mix(mix(texture2D(normalMap, zA).xyz, texture2D(norB, zB).xyz, kB), texture2D(norC, zC).xyz, kC) * 2.0 - 1.0; mapN.xy *= normalScale; normal = normalize(tbn * mapN);`);
  };
  return m;
}

function malzemeler(D, G) {
  const h = new Map();
  const std = (ad, kir, ek) => dunyaKati(new THREE.MeshStandardMaterial(Object.assign({ map: D[ad].renk, normalMap: D[ad].normal, roughnessMap: D[ad].arm, aoMap: D[ad].arm, metalness: 0, roughness: 1, vertexColors: true }, ek)), G, kir);
  return ad => {
    let m = h.get(ad); if (m) return m;
    if (ad === 'cam') m = new THREE.MeshStandardMaterial({ color: 0x0b1016, roughness: 0.12, metalness: 0, envMapIntensity: 1.4, vertexColors: true });
    else if (ad === 'boya') m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    else if (ad === 'demir') m = new THREE.MeshStandardMaterial({ map: D.pas.renk, normalMap: D.pas.normal, roughnessMap: D.pas.arm, metalnessMap: D.pas.arm, metalness: 1, roughness: 1, vertexColors: true });
    else if (ad === 'tahta') m = std('tahta', [26, 0.72]);
    else if (ad === 'saman') m = std('saman', [20, 0.7], { normalScale: new THREE.Vector2(1.4, 1.4) });
    else if (ad === 'tas_duvar') m = std('tas_duvar', [30, 0.74], { normalScale: new THREE.Vector2(1.25, 1.25) });
    else if (ad === 'kiremit') m = std('kiremit', [0.01, 1]);
    else m = std(ad, [58, 0.66]);
    h.set(ad, m); return m;
  };
}

// ---------- parça kurucular ----------
// Ahşap sandık: gövde, kenar çıtaları ve yan yüzlerde çapraz destek.
function sandik(Y, a, b, r, boya) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], w = Math.max(3.5, Math.min(7, Math.min(dx, dy, dz) * 0.13)), t = 1.3, kay = r() * 7;
  const g = boya ? [0.9 + boya[0] * 1.5, 0.9 + boya[1] * 1.5, 0.9 + boya[2] * 1.5] : ton(r, [2.25, 1.95, 1.55], 0.14), c = [g[0] * 0.66, g[1] * 0.64, g[2] * 0.62];
  Y.kutu('tahta', [a[0] + t, a[1] + t, a[2]], [b[0] - t, b[1] - t, b[2] - t], g, 31, kay);
  for (const z of [a[2], b[2] - w]) {   // alt ve üst çerçeve
    Y.kutu('tahta', [a[0], a[1], z], [b[0], a[1] + w, z + w], c, 31, kay + 0.3); Y.kutu('tahta', [a[0], b[1] - w, z], [b[0], b[1], z + w], c, 31, kay + 0.5);
    Y.kutu('tahta', [a[0], a[1] + w, z], [a[0] + w, b[1] - w, z + w], c, 31, kay + 0.7); Y.kutu('tahta', [b[0] - w, a[1] + w, z], [b[0], b[1] - w, z + w], c, 31, kay + 0.9);
  }
  for (const [x, y] of [[a[0], a[1]], [b[0] - w, a[1]], [a[0], b[1] - w], [b[0] - w, b[1] - w]]) Y.kutu('tahta', [x, y, a[2] + w], [x + w, y + w, b[2] - w], c, 15, kay + 1.1);   // dikmeler
  // çapraz destekler (yan yüzler)
  const cap = (m, uz, E) => Y.egik('tahta', m, [uz, t * 0.9, w * 0.85], E, c);
  const hz = dz - 2 * w;
  if (dx > 3.2 * w && hz > 2 * w) for (const [y, s] of [[a[1] + t * 0.45, 1], [b[1] - t * 0.45, -1]]) { const L = dx - 2 * w, u = Math.hypot(L, hz), ex = [L / u, 0, s * hz / u]; cap([(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2], u, [ex, [0, 1, 0], [-ex[2], 0, ex[0]]]); }
  if (dy > 3.2 * w && hz > 2 * w) for (const [x, s] of [[a[0] + t * 0.45, 1], [b[0] - t * 0.45, -1]]) { const L = dy - 2 * w, u = Math.hypot(L, hz), ey = [0, L / u, s * hz / u]; cap([x, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], u, [ey, [-1, 0, 0], [0, -ey[2], ey[1]]]); }
  Y.kutu('tahta', [a[0] + w, a[1] + w, b[2] - t], [b[0] - w, b[1] - w, b[2] - t * 0.4], g, 16, kay + 1.7);   // kapak tahtaları
}
// Saman balyaları: kutu, kat kat balyalara bölünür; her balyada iki ip.
function saman(Y, a, b, r) {
  const dz = b[2] - a[2], kat = Math.max(1, Math.round(dz / 44)), kh = dz / kat;
  for (let k = 0; k < kat; k++) {
    const uzunX = ((b[0] - a[0]) >= (b[1] - a[1])) !== (k % 2 === 1 && Math.abs((b[0] - a[0]) - (b[1] - a[1])) < 8), e = uzunX ? 1 : 0, L = b[e] - a[e], n = Math.max(1, Math.round(L / 42)), bw = L / n;
    for (let i = 0; i < n; i++) {
      const p = [a[0], a[1], a[2] + k * kh], q = [b[0], b[1], a[2] + (k + 1) * kh]; p[e] = a[e] + i * bw; q[e] = a[e] + (i + 1) * bw;
      const g = 0.5, c = ton(r, [1.95, 1.66, 1.02], 0.16), ic0 = [p[0] + g, p[1] + g, p[2] + (k ? 0.3 : 0)], ic1 = [q[0] - g, q[1] - g, q[2] - (k === kat - 1 ? 0 : 0.3)];
      Y.kutu('saman', ic0, ic1, c, 31, r() * 5);
      const o = 1 - e, U = q[o] - p[o];   // ipler balyayı kısa eksen boyunca sarar
      for (const f of [0.28, 0.72]) { const s0 = [p[0], p[1], p[2]], s1 = [q[0], q[1], q[2]]; s0[o] = p[o] + U * f - 0.7; s1[o] = p[o] + U * f + 0.7; s0[e] += 0.1; s1[e] -= 0.1; s1[2] = q[2] + (k === kat - 1 ? 0 : -0.1); Y.kutu('cuval', s0, s1, [0.5, 0.42, 0.3], 31); }
    }
  }
}
// Üst yüzeye kapak taşları dizer (duvar başlığı ya da döşeme).
function kapakTaslari(Y, a, b, r, kal, tasma, renk) {
  const dx = b[0] - a[0], dy = b[1] - a[1], z0 = b[2] - kal;
  if (Math.min(dx, dy) <= 44) {
    const e = dx >= dy ? 0 : 1, o = 1 - e; let s = a[e] - tasma; const son = b[e] + tasma;
    while (s < son - 0.5) { let u = 17 + r() * 16; if (son - (s + u) < 9) u = son - s; const p = [0, 0, z0 + (r() - 0.5) * 0.5], q = [0, 0, b[2]]; p[e] = s + 0.35; q[e] = s + u - 0.35; p[o] = a[o] - tasma - r() * 0.6; q[o] = b[o] + tasma + r() * 0.6; Y.kutu('tas_duvar', p, q, ton(r, renk, 0.2), 63, r() * 9, 150); s += u; }
  } else {
    const nx = Math.max(1, Math.round(dx / 30)), ny = Math.max(1, Math.round(dy / 30)), wx = dx / nx, wy = dy / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) Y.kutu('tas_duvar', [a[0] + i * wx + 0.4, a[1] + j * wy + 0.4, z0], [a[0] + (i + 1) * wx - 0.4, a[1] + (j + 1) * wy - 0.4, b[2] - r() * 0.35], ton(r, renk, 0.18), 31, r() * 9, 150);
    Y.kutu('tas_duvar', [a[0], a[1], z0], [b[0], b[1], b[2] - 0.8], [renk[0] * 0.45, renk[1] * 0.45, renk[2] * 0.45], 31, 0, 150);   // derz
  }
}
function tasDuvar(Y, a, b, r, renk) {
  const kal = Math.min(5.5, (b[2] - a[2]) * 0.2);
  Y.kutu('tas_duvar', [a[0] + 1.2, a[1] + 1.2, a[2]], [b[0] - 1.2, b[1] - 1.2, b[2] - kal], ton(r, renk, 0.06), 15, r() * 3);
  kapakTaslari(Y, a, b, r, kal, 0, [renk[0] * 1.08, renk[1] * 1.08, renk[2] * 1.06]);
}
// Sıvalı iç duvar: taş etek, sıva gövde, kiremit başlık.
function sivaDuvar(Y, a, b, r, siva) {
  const h = b[2] - a[2], etek = Math.min(30, h * 0.3), bas = Math.min(7, h * 0.1);
  Y.kutu('tas_duvar', a, [b[0], b[1], a[2] + etek], ton(r, [0.95, 0.93, 0.9], 0.05), 15, r() * 3);
  Y.kutu(siva, [a[0] + 1.4, a[1] + 1.4, a[2] + etek], [b[0] - 1.4, b[1] - 1.4, b[2] - bas], BEYAZ, 15, r() * 3);
  Y.kutu('tas_duvar', [a[0] + 0.6, a[1] + 0.6, a[2] + etek - 1.5], [b[0] - 0.6, b[1] - 0.6, a[2] + etek + 1.2], [0.8, 0.78, 0.74], 31, r() * 3);
  kapakTaslari(Y, [a[0], a[1], b[2] - bas], b, r, bas, 0, [1.02, 0.99, 0.95]);
}
// Kapalı kuyu: taş gövde, ahşap kapak, demir halka.
function kuyu(Y, a, b, r) {
  const kap = 7;
  Y.kutu('tas_duvar', [a[0] + 2, a[1] + 2, a[2]], [b[0] - 2, b[1] - 2, b[2] - kap - 5], ton(r, [0.9, 0.88, 0.85], 0.04), 15, 0.37);
  kapakTaslari(Y, [a[0], a[1], b[2] - kap - 5], [b[0], b[1], b[2] - kap], r, 5, 0, [1.0, 0.98, 0.94]);
  const n = 8, w = (b[0] - a[0] - 12) / n;
  for (let i = 0; i < n; i++) Y.kutu('tahta', [a[0] + 6 + i * w + 0.25, a[1] + 6, b[2] - kap], [a[0] + 6 + (i + 1) * w - 0.25, b[1] - 6, b[2] - 2.2 - r() * 0.3], ton(r, [2.0, 1.75, 1.4], 0.22), 31, r() * 9);
  for (const y of [a[1] + 20, b[1] - 26]) Y.kutu('tahta', [a[0] + 9, y, b[2] - 2.4], [b[0] - 9, y + 6, b[2]], [1.4, 1.2, 0.95], 31, r() * 9);
  Y.kutu('demir', [(a[0] + b[0]) / 2 - 5, (a[1] + b[1]) / 2 - 1, b[2] - 2.4], [(a[0] + b[0]) / 2 + 5, (a[1] + b[1]) / 2 + 1, b[2] - 0.2], [0.75, 0.75, 0.75], 31);
}
// Boyalı tahta perde (uzun ince engeller): dikmeler arasında yatay tahtalar.
function tahtaPerde(Y, a, b, r, boya) {
  const e = (b[0] - a[0]) >= (b[1] - a[1]) ? 0 : 1, o = 1 - e, L = b[e] - a[e], n = Math.max(1, Math.round(L / 70)), g = [0.5 + boya[0] * 0.6, 0.5 + boya[1] * 0.6, 0.5 + boya[2] * 0.6];
  for (let i = 0; i <= n; i++) { const p = [0, 0, a[2]], q = [0, 0, b[2]]; p[e] = a[e] + (L - 7) * i / n; q[e] = p[e] + 7; p[o] = a[o]; q[o] = b[o]; Y.kutu('tahta', p, q, [0.6, 0.56, 0.5], 31, r() * 9); }
  const sira = Math.max(2, Math.round((b[2] - a[2]) / 11)), sh = (b[2] - a[2] - 3) / sira;
  for (let j = 0; j < sira; j++) { const p = [0, 0, a[2] + 1.5 + j * sh + 0.35], q = [0, 0, a[2] + 1.5 + (j + 1) * sh - 0.35]; p[e] = a[e] + 1; q[e] = b[e] - 1; p[o] = a[o] + 3; q[o] = b[o] - 3; Y.kutu('tahta', p, q, ton(r, g, 0.2), 31, r() * 9); }
}

// Dış duvar (ev cepheleri): taş etek, sıva, ahşap hatıl, kiremit saçak; iç yüzde kapılar ve kepenkli pencereler; arkada çatı.
function disDuvar(Y, a, b, r, harita, sira) {
  const e = (b[0] - a[0]) >= (b[1] - a[1]) ? 0 : 1, o = 1 - e, ic = ((a[o] + b[o]) / 2) < 0 ? 1 : -1;   // iç yüz arenanın merkezine bakar
  const siva = e === 1 ? 'siva_sari' : 'siva_beyaz', ust = b[2], yuz = ic > 0 ? b[o] : a[o], etek = 46, saçak = 13;
  const kutuO = (ad, e0, e1, cik, kal, z0, z1, renk, kay, olcek) => { const p = [0, 0, z0], q = [0, 0, z1]; p[e] = e0; q[e] = e1; p[o] = Math.min(yuz + ic * cik, yuz - ic * kal); q[o] = Math.max(yuz + ic * cik, yuz - ic * kal); Y.kutu(ad, p, q, renk, 63, kay || 0, olcek); };
  const u0 = a[e], u1 = b[e];
  kutuO('tas_duvar', u0, u1, 1.6, 30, a[2], etek, ton(r, [0.95, 0.93, 0.9], 0.04), sira * 0.31);
  kutuO(siva, u0, u1, 0, 30, etek, ust - saçak, e === 1 ? [1.75, 1.5, 1.05] : BEYAZ, sira * 0.17);
  kutuO('tahta', u0, u1, 1.1, 2, ust - saçak - 9, ust - saçak, [1.0, 0.88, 0.74], sira * 0.4);                 // saçak altı hatıl
  kutuO('kiremit', u0 - 8, u1 + 8, 9, 34, ust - saçak, ust, [0.92, 0.9, 0.88], sira * 0.23);                   // saçak
  // arkadaki eğimli çatı (yalnız uzaktan görünür)
  { const dis = yuz - ic * 30, tepe = yuz - ic * 190, zt = ust + 84, p = [[0, 0, ust - 2], [0, 0, ust - 2], [0, 0, zt], [0, 0, zt]]; const sirala = ic > 0 === (e === 0) ? [u1 + 40, u0 - 40, u0 - 40, u1 + 40] : [u0 - 40, u1 + 40, u1 + 40, u0 - 40];
    for (let i = 0; i < 4; i++) { p[i][e] = sirala[i]; p[i][o] = i < 2 ? dis : tepe; }
    const uz = Math.hypot(160, 86), n = [0, 0, 160 / uz]; n[o] = ic * 86 / uz; const K = 1 / OLCEK.kiremit;
    Y.dortgen('kiremit', p, n, [[sirala[0] * K, 0], [sirala[1] * K, 0], [sirala[2] * K, uz * K], [sirala[3] * K, uz * K]], [0.8, 0.78, 0.76]); }
  // cephe süsleri
  const L = u1 - u0, adet = Math.max(2, Math.round(L / 250)), ara = L / adet;
  const boyalar = [[0.75, 1.55, 1.95], [0.95, 1.6, 1.15], [1.9, 1.25, 0.8], [0.85, 1.25, 1.9]];
  for (let i = 0; i < adet; i++) {
    const m = u0 + ara * (i + 0.5) + (r() - 0.5) * 30, boya = boyalar[Math.floor(r() * boyalar.length)], koyu = [boya[0] * 0.55, boya[1] * 0.55, boya[2] * 0.55];
    if ((i + sira) % 2 === 0) {   // kapı
      const w = 23, h = 92;
      kutuO('tas_duvar', m - w - 9, m + w + 9, 5, 1, 0, 5, [0.82, 0.8, 0.77], r() * 5);                         // eşik
      kutuO('tahta', m - w - 5, m + w + 5, 2.6, 1, 5, h + 11, [1.5, 1.35, 1.15], r() * 5);                      // kasa
      kutuO('tahta', m - w, m + w, 3.4, 1, 5, h + 5, ton(r, boya, 0.1), r() * 5, 46);                            // kanat
      kutuO('tahta', m - w, m + w, 4.3, 1, 30, 35, koyu, r() * 5); kutuO('tahta', m - w, m + w, 4.3, 1, 70, 75, koyu, r() * 5);   // kuşaklar
      kutuO('demir', m + w - 8, m + w - 4, 5.6, 1, 48, 56, [0.5, 0.5, 0.5]);                                     // kol
    } else {                      // alt kat penceresi
      pencere(kutuO, r, m, 96, 20, 54, boya, koyu);
    }
    pencere(kutuO, r, m + (r() - 0.5) * 24, 196, 17, 46, boya, koyu);                                            // üst kat penceresi
  }
}
function pencere(kutuO, r, m, z, w, h, boya, koyu) {
  kutuO('tahta', m - w - 3.5, m + w + 3.5, 2.2, 1, z - 3.5, z + h + 3.5, [1.6, 1.45, 1.25], r() * 5);          // kasa
  kutuO('cam', m - w, m + w, 1.2, 1, z, z + h, [1, 1, 1]);
  kutuO('tahta', m - 1.2, m + 1.2, 2.6, 1, z, z + h, [1.6, 1.45, 1.25]); kutuO('tahta', m - w, m + w, 2.6, 1, z + h * 0.5 - 1.2, z + h * 0.5 + 1.2, [1.6, 1.45, 1.25]);
  kutuO('tas_duvar', m - w - 7, m + w + 7, 4.5, 1, z - 7.5, z - 3.5, [0.86, 0.84, 0.8], r() * 5);                // denizlik
  for (const s of [-1, 1]) {   // duvara yatmış açık kepenkler
    const k0 = m + s * (w + 3.5), k1 = m + s * (w + 3.5 + w * 0.98);
    kutuO('tahta', Math.min(k0, k1), Math.max(k0, k1), 2.0, 1, z - 1, z + h + 1, ton(r, boya, 0.12), r() * 5, 40);
    for (const f of [0.2, 0.8]) kutuO('tahta', Math.min(k0, k1), Math.max(k0, k1), 2.8, 1, z + h * f - 1.6, z + h * f + 1.6, koyu, r() * 5);
  }
}

// ---------- arena ----------
// harita: HARITA modülünün verdiği nesne.  R: HARITA.R (renk adları).  D: dokular.  G: gürültü dokusu.  M: yüklenmiş modeller { fici, ... } (THREE.Object3D).
export function dunyaKur(harita, R, D, G, M) {
  const grup = new THREE.Group(), Y = new Yigin(), r = rastgele(harita.ad.length * 7919 + harita.kutular.length), malAl = malzemeler(D, G);
  const harman = harita.ad === 'Harman', carsi = harita.ad === 'Çarşı';
  let s = harita.sinir;
  if (!s) { s = [Infinity, Infinity, -Infinity, -Infinity]; for (const k of harita.kutular) { s[0] = Math.min(s[0], k.a[0]); s[1] = Math.min(s[1], k.a[1]); s[2] = Math.max(s[2], k.b[0]); s[3] = Math.max(s[3], k.b[1]); } for (let i = 0; i < 4; i++) s[i] = Math.max(-9000, Math.min(9000, s[i])); }
  // zemin
  const zm = carsi ? zeminMalzemesi(D, G, D.kaldirim, D.kum, null, [0, 0, 0], [0.6, 0.82]) : zeminMalzemesi(D, G, D.cakil, D.kum, harman ? D.kaldirim : null, [0, 0, 215], [0.4, 0.68]);
  const zg = new THREE.PlaneGeometry(s[2] - s[0] + 80, s[3] - s[1] + 80); zg.translate((s[0] + s[2]) / 2, (s[1] + s[3]) / 2, 0);
  { const u = zg.attributes.uv, p = zg.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 96, p.getY(i) / 96); }
  const zemin = new THREE.Mesh(zg, zm); zemin.receiveShadow = true; zemin.name = 'zemin'; zemin.matrixAutoUpdate = false; grup.add(zemin);
  let dis = 0;
  for (const k of harita.kutular) {
    const a = k.a, b = k.b, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    if (b[2] <= 0.001) continue;                                    // zemin kutuları: üstleri zemin düzlemidir
    let g = k.g;
    if (!g) {
      if (k.renk === R.duvar) g = dz >= 200 ? 'dis' : 'duvar';
      else if (k.renk === R.bolme) g = Math.min(dx, dy) <= 40 && dz > 40 ? 'duvar' : 'tas';
      else if (k.renk === R.koyu) g = 'tasKoyu';
      else if (k.renk === R.gri) g = 'tas';
      else g = Math.min(dx, dy) < 30 && Math.max(dx, dy) > 100 ? 'perde' : 'sandikBoyali';
    }
    if (g === 'dis') disDuvar(Y, a, b, r, harita, dis++);
    else if (g === 'duvar') sivaDuvar(Y, a, b, r, 'siva_beyaz');
    else if (g === 'tas') tasDuvar(Y, a, b, r, [1, 1, 1]);
    else if (g === 'tasKoyu') tasDuvar(Y, a, b, r, [0.62, 0.64, 0.68]);
    else if (g === 'saman') saman(Y, a, b, r);
    else if (g === 'sandik') sandik(Y, a, b, r, null);
    else if (g === 'sandikBoyali') sandik(Y, a, b, r, k.renk);
    else if (g === 'perde') tahtaPerde(Y, a, b, r, k.renk);
    else if (g === 'kuyu') kuyu(Y, a, b, r);
    else if (g === 'fici' && M && M.fici) {
      const f = M.fici.clone(), olc = Math.min(dx, dy) / 29.6; f.scale.setScalar(39.37 * olc); f.rotation.set(Math.PI / 2, r() * 6.283, 0); f.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]);
      f.traverse(q => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } }); grup.add(f);
    } else sandik(Y, a, b, r, null);
  }
  // yer işaretleri ve öteki süsler
  for (const k of harita.sus) {
    const c = [k.renk[0] * 0.9, k.renk[1] * 0.9, k.renk[2] * 0.9];
    if (k.b[2] - k.a[2] <= 1) Y.dortgen('boya', [[k.a[0], k.a[1], k.a[2] + 0.3], [k.b[0], k.a[1], k.a[2] + 0.3], [k.b[0], k.b[1], k.a[2] + 0.3], [k.a[0], k.b[1], k.a[2] + 0.3]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], c);
    else Y.kutu('boya', k.a, k.b, c, 63);
  }
  for (const ag of Y.aglar(malAl)) grup.add(ag);
  // süs eşyaları (çarpışmasız, küçük): kuyunun dibinde kova ve testiler
  if (harman && M) {
    const koy = (model, x, y, z, olc, aci) => { if (!model) return; const f = model.clone(); f.scale.setScalar(39.37 * olc); f.rotation.set(Math.PI / 2, aci, 0); f.position.set(x, y, z); f.traverse(q => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } }); grup.add(f); };
    koy(M.kova, 58, -30, 0, 1, 0.6); koy(M.kova, -58, 30, 0, 1, 3.7);
    koy(M.testi, 56, 34, 0, 1.25, 1.1); koy(M.testi, -56, -34, 0, 1.25, 4.2); koy(M.saksi, 64, 22, 0, 1.2, 0.2); koy(M.saksi, -64, -22, 0, 1.2, 3.3);
  }
  grup.updateMatrixWorld(true);
  return grup;
}
