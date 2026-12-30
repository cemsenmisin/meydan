// Meydan: arenanın görüntüsü. Haritadaki çarpışma kutularından dokulu bir avlu kurar (duvar, taş, sandık, saman, kuyu, kapı ve pencereler).
// Görüntü çarpışmayı değiştirmez: her parça kendi kutusunun içinde kalır (yalnız duvar süsleri birkaç birim taşar).
// Eksenler oyunla aynıdır: x doğu, y kuzey, z yukarı. 1 birim yaklaşık 2,54 cm.
import * as THREE from 'three';
import { yapilar } from './yapi.js';

export const DOKU_ADLARI = ['siva_beyaz', 'siva_sari', 'tas_duvar', 'cakil', 'kum', 'kaldirim', 'tahta', 'pas', 'kiremit', 'saman', 'cuval'];
// bir doku tekrarının dünyadaki boyu (birim)
const OLCEK = { siva_beyaz: 72, siva_sari: 80, tas_duvar: 104, cakil: 66, kum: 88, kaldirim: 46, tahta: 58, pas: 48, kiremit: 150, saman: 52, cuval: 30 };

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
// Pişmiş dolaylı ışık: her yüz "örnek noktaları" da üretir. arac/isik.mjs bu noktalarda gökten gelen ve çevreden yansıyan ışığı hesaplar, sonucu kaynak/isik/ altına yazar;
// oyun o dosyayı okuyup köşelere "isik" niteliği olarak verir. Küçük yüzlerde tek örnek vardır (yüzün ortası); büyük yüzler ızgaraya bölünür, her köşe bir örnektir.
// sahip: yüzün ait olduğu çarpışma kutusunun sırası (-1: yok). engel: çarpışma kutusundan belirgin taşan parçalar (saçak, balkon...): ışık hesabında gölge verir.
const ORNEK_ARA = 28, ZEMIN_ARA = 16, TEK_ORNEK = 14;
// dokuların ortalama rengi (doğrusal): yansıyan ışığın rengi için
const DOKU_RENGI = { cakil: [0.299, 0.237, 0.149], cuval: [0.278, 0.199, 0.108], kaldirim: [0.166, 0.146, 0.102], kiremit: [0.311, 0.087, 0.027], kum: [0.382, 0.307, 0.162], pas: [0.414, 0.289, 0.136], saman: [0.269, 0.194, 0.115],
  siva_beyaz: [0.498, 0.493, 0.454], siva_sari: [0.261, 0.189, 0.075], tahta: [0.081, 0.058, 0.044], tas_duvar: [0.253, 0.182, 0.112], demir: [0.414, 0.289, 0.136], zemin: [0.33, 0.26, 0.14] };
const GRI = [0.3, 0.3, 0.3];
const uzak = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
class Yigin {
  constructor() { this.h = new Map(); this.sahip = -1; this.sahipKutu = null; this.op = []; this.on = []; this.os = []; this.izgara = []; this.engel = []; this.alb = new Map(); }
  al(ad) { let y = this.h.get(ad); if (!y) { y = { p: [], n: [], u: [], c: [], i: [], o: [] }; this.h.set(ad, y); } return y; }
  ornek(x, y, z, n) { this.op.push(x, y, z); this.on.push(n[0], n[1], n[2]); this.os.push(this.sahip); return this.os.length - 1; }
  yansima(ad, c) { const t = DOKU_RENGI[ad] || GRI; return [Math.min(0.85, t[0] * c[0]), Math.min(0.85, t[1] * c[1]), Math.min(0.85, t[2] * c[2])]; }
  dortgen(ad, k, n, uv, renk) {   // k: 4 köşe (dışarıdan bakınca saat yönünün tersine), uv: 4 çift
    const y = this.al(ad), s = y.p.length / 3, c = renk || BEYAZ, ku = Math.max(uzak(k[0], k[1]), uzak(k[3], k[2])), kv = Math.max(uzak(k[0], k[3]), uzak(k[1], k[2]));
    if (this.sahip >= 0 && ad !== 'boya' && ad !== 'cam') { const t = this.yansima(ad, c), a = ku * kv; let q = this.alb.get(this.sahip); if (!q) { q = [0, 0, 0, 0]; this.alb.set(this.sahip, q); } q[0] += a * t[0]; q[1] += a * t[1]; q[2] += a * t[2]; q[3] += a; }
    if (Math.max(ku, kv) <= TEK_ORNEK) {
      const o = this.ornek((k[0][0] + k[1][0] + k[2][0] + k[3][0]) / 4, (k[0][1] + k[1][1] + k[2][1] + k[3][1]) / 4, (k[0][2] + k[1][2] + k[2][2] + k[3][2]) / 4, n);
      for (let i = 0; i < 4; i++) { y.p.push(k[i][0], k[i][1], k[i][2]); y.n.push(n[0], n[1], n[2]); y.u.push(uv[i][0], uv[i][1]); y.c.push(c[0], c[1], c[2]); y.o.push(o); }
      y.i.push(s, s + 1, s + 2, s, s + 2, s + 3); return;
    }
    const ara = ad === 'zemin' ? ZEMIN_ARA : ORNEK_ARA, nu = Math.max(1, Math.ceil(ku / ara - 1e-6)), nv = Math.max(1, Math.ceil(kv / ara - 1e-6));
    this.izgara.push(this.os.length, nu + 1, nv + 1);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, b = j / nv, w0 = (1 - a) * (1 - b), w1 = a * (1 - b), w2 = a * b, w3 = (1 - a) * b;
      const px = w0 * k[0][0] + w1 * k[1][0] + w2 * k[2][0] + w3 * k[3][0], py = w0 * k[0][1] + w1 * k[1][1] + w2 * k[2][1] + w3 * k[3][1], pz = w0 * k[0][2] + w1 * k[1][2] + w2 * k[2][2] + w3 * k[3][2];
      y.p.push(px, py, pz); y.n.push(n[0], n[1], n[2]); y.u.push(w0 * uv[0][0] + w1 * uv[1][0] + w2 * uv[2][0] + w3 * uv[3][0], w0 * uv[0][1] + w1 * uv[1][1] + w2 * uv[2][1] + w3 * uv[3][1]); y.c.push(c[0], c[1], c[2]); y.o.push(this.ornek(px, py, pz, n));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = s + j * (nu + 1) + i; y.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); }
  }
  // Parça, ait olduğu çarpışma kutusundan belirgin biçimde taşıyor mu (ya da hiçbir kutuya ait değil mi)? Öyleyse ışık hesabında engel sayılır.
  tasar(x0, y0, z0, x1, y1, z1) { const k = this.sahipKutu; if (!k) return Math.min(x1 - x0, y1 - y0, z1 - z0) >= 3; return Math.max(k.a[0] - x0, k.a[1] - y0, k.a[2] - z0, x1 - k.b[0], y1 - k.b[1], z1 - k.b[2]) >= 4; }
  // Örnek noktalarının özeti: pişmiş ışık dosyası bu geometriye mi ait?
  ozet() { let h = 2166136261; const kar = v => { h = Math.imul(h ^ (v & 0xffff), 16777619); }; for (let i = 0; i < this.op.length; i++) kar(Math.round(this.op[i] * 8)); for (let i = 0; i < this.on.length; i++) kar(Math.round(this.on[i] * 100)); kar(this.os.length); return h >>> 0; }
  // Eksenlere paralel kutu; doku dünya ölçeğinde döşenir. yuz: bit maskesi (+x 1, -x 2, +y 4, -y 8, üst 16, alt 32). kay: doku kaydırması.
  kutu(ad, a, b, renk, yuz = 31, kay = 0, olcek) {
    const o = 1 / (olcek || OLCEK[ad] || 64), [ax, ay, az] = a, [bx, by, bz] = b, k = kay;
    if (ad !== 'boya' && this.tasar(ax, ay, az, bx, by, bz)) this.engel.push({ a: [ax, ay, az], b: [bx, by, bz], r: this.yansima(ad, renk || BEYAZ) });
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
    { const u = [0, 0, 0]; for (let e = 0; e < 3; e++) u[e] = Math.abs(E[0][e]) * h[0] + Math.abs(E[1][e]) * h[1] + Math.abs(E[2][e]) * h[2];
      if (ad !== 'boya' && Math.min(d[0], d[1], d[2]) >= 1.5 && this.tasar(m[0] - u[0], m[1] - u[1], m[2] - u[2], m[0] + u[0], m[1] + u[1], m[2] + u[2])) this.engel.push({ m: m.slice(), h, E: E.map(q => q.slice()), r: this.yansima(ad, renk || BEYAZ) }); }
    const nokta = (sx, sy, sz) => [m[0] + E[0][0] * sx * h[0] + E[1][0] * sy * h[1] + E[2][0] * sz * h[2], m[1] + E[0][1] * sx * h[0] + E[1][1] * sy * h[1] + E[2][1] * sz * h[2], m[2] + E[0][2] * sx * h[0] + E[1][2] * sy * h[1] + E[2][2] * sz * h[2]];
    const yuzler = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]];   // [normal ekseni, u ekseni, v ekseni, işaret]
    for (const [ne, ue, ve, is] of yuzler) {
      const s = [0, 0, 0], kose = [];
      for (const [su, sv] of (is > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[1, -1], [-1, -1], [-1, 1], [1, 1]])) { s[ne] = is; s[ue] = su; s[ve] = sv; kose.push([nokta(s[0], s[1], s[2]), [su * h[ue] * o, sv * h[ve] * o]]); }
      this.dortgen(ad, kose.map(q => q[0]), [E[ne][0] * is, E[ne][1] * is, E[ne][2] * is], kose.map(q => q[1]), renk);
    }
  }
  // veri: pişmiş ışık (örnek başına 3 bayt) ya da null (hepsi tam açık sayılır)
  aglar(malzemeAl, veri) {
    const cik = [];
    for (const [ad, y] of this.h) {
      const g = new THREE.BufferGeometry(), n = y.o.length, isik = new Uint8Array(n * 4);   // dört baytlık adım: bazı ekran kartı katmanları üçlük adımı her yüklemede çevirir
      if (veri) for (let i = 0; i < n; i++) { const o = y.o[i] * 3; isik[i * 4] = veri[o]; isik[i * 4 + 1] = veri[o + 1]; isik[i * 4 + 2] = veri[o + 2]; } else isik.fill(255);
      g.setAttribute('position', new THREE.Float32BufferAttribute(y.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(y.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(y.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(y.c, 3)); g.setAttribute('isik', new THREE.BufferAttribute(isik, 4, true)); g.setIndex(y.i);
      g.computeBoundingSphere(); g.computeBoundingBox();
      const ag = new THREE.Mesh(g, malzemeAl(ad)); ag.castShadow = ad !== 'boya' && ad !== 'zemin'; ag.receiveShadow = true; ag.name = ad; ag.matrixAutoUpdate = false; cik.push(ag);
    }
    return cik;
  }
}
const BEYAZ = [1, 1, 1];
const ton = (r, t, oyna) => { const k = 1 + (r() - 0.5) * oyna; return [t[0] * k, t[1] * k, t[2] * k]; };

// ---------- malzemeler ----------
// Pişmiş dolaylı ışık katı: gökyüzünün dağınık ortam ışığı yerine köşelerdeki "isik" değeri kullanılır (gölgede kalan köşe koyu, güneşli zemine bakan duvar aydınlık).
// Güneş gerçek zamanlı kalır. Kabartma dokusu, ışığın çoğunun yukarıdan geldiği varsayımıyla pişmiş ışığı da biraz oynatır (gölgede yüzeyler dümdüz görünmesin).
// DOLAYLI: pişmiş dolaylı ışığın kazancı (dolgu ışığı). 1 iken gölgeler gerçekçi ama oyun için fazla koyuydu: oyuncu boyundaki piksellerin dörtte biri
// neredeyse siyahtı (L* < 15), gölgedeki rakip seçilmiyordu. 1,6 ile gölgedeki sıva L* 27'den 40'a çıkar; güneşli yerler pek değişmez (0.7).
const DOLAYLI = 1.6;
export const ISIK = { olcek: { value: 2.6 * DOLAYLI }, acik: { value: 2.2 * DOLAYLI } };
const ISIK_PARCA = `
#if defined( RE_IndirectDiffuse )
  vec3 isikYon = normalize( nonPerturbedNormal + 0.7 * normalize( ( viewMatrix * vec4( 0.0, 0.0, 1.0, 0.0 ) ).xyz ) );
  irradiance += vIsik * clamp( dot( normal, isikYon ) / max( 0.25, dot( nonPerturbedNormal, isikYon ) ), 0.5, 1.5 );
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * min( 1.0, dot( vIsik, vec3( 0.2126, 0.7152, 0.0722 ) ) / isikAcik );
#endif`;
function pisir(m, kimlik) {
  const eski = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    eski.call(m, sh, r);
    sh.uniforms.isikOlcek = ISIK.olcek; sh.uniforms.isikAcik = ISIK.acik;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 isik;\nvarying vec3 vIsik;\nuniform float isikOlcek;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIsik = isik * isik * isikOlcek;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIsik;\nuniform float isikAcik;').replace('#include <lights_fragment_maps>', ISIK_PARCA);
  };
  m.customProgramCacheKey = () => 'pisir:' + kimlik;
  return m;
}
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
    Object.assign(sh.uniforms, { renkB: { value: B.renk }, norB: { value: B.normal }, armB: { value: B.arm }, 
      gurultu: { value: G }, daire: { value: new THREE.Vector4(daire[0], daire[1], daire[2], C ? 1 : 0) }, esik: { value: new THREE.Vector2(esik[0], esik[1]) } });
    if (C) Object.assign(sh.uniforms, { renkC: { value: C.renk }, norC: { value: C.normal }, armC: { value: C.arm } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDunya;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDunya = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    // Zemin ekranın neredeyse yarısını kaplar; üç katmanın dokuz dokusu her pikselde birden okunurken karenin yarısına yakını buraya gidiyordu.
    // Bir katmanın ağırlığı sıfırsa dokuları hiç okunmaz (türevler dalın dışında alınır: textureGrad); üçüncü katmanı olmayan haritada o katman derlenmez.
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vDunya; uniform sampler2D renkB, norB, armB, ${C ? 'renkC, norC, armC, ' : ''}gurultu; uniform vec4 daire; uniform vec2 esik; vec3 zN; float zR;`)
      .replace('#include <map_fragment>', `
        vec2 zA = vDunya.xy / ${OLCEK.cakil.toFixed(1)}, zB = vDunya.xy / ${OLCEK.kum.toFixed(1)};
        vec2 zAx = dFdx(zA), zAy = dFdy(zA), zBx = dFdx(zB), zBy = dFdy(zB);
        vec3 gG = texture2D(gurultu, vDunya.xy / 880.0).rgb; float gI = texture2D(gurultu, vDunya.xy / 97.0).g;
        float kB = smoothstep(esik.x, esik.y, gG.r * 0.72 + gI * 0.28);
        vec4 zRenk = vec4(0.0); zN = vec3(0.0); zR = 0.0;
        if (kB < 1.0) { float w = 1.0 - kB; zRenk += w * textureGrad(map, zA, zAx, zAy) * vec4(1.22, 1.16, 1.06, 1.0); zN += w * textureGrad(normalMap, zA, zAx, zAy).xyz; zR += w * textureGrad(roughnessMap, zA, zAx, zAy).g; }
        if (kB > 0.0) { zRenk += kB * textureGrad(renkB, zB, zBx, zBy) * vec4(0.8, 0.78, 0.74, 1.0); zN += kB * textureGrad(norB, zB, zBx, zBy).xyz; zR += kB * textureGrad(armB, zB, zBx, zBy).g; }
        ${C ? `vec2 zC = vDunya.xy / ${OLCEK.kaldirim.toFixed(1)}, zCx = dFdx(zC), zCy = dFdy(zC);
        float uz = length(vDunya.xy - daire.xy) + (gI - 0.5) * 34.0 + (gG.b - 0.5) * 60.0, kC = 1.0 - smoothstep(daire.z - 14.0, daire.z + 10.0, uz);
        if (kC > 0.0) { zRenk = mix(zRenk, textureGrad(renkC, zC, zCx, zCy) * 0.92, kC); zN = mix(zN, textureGrad(norC, zC, zCx, zCy).xyz, kC); zR = mix(zR, textureGrad(armC, zC, zCx, zCy).g, kC); }` : ''}
        vec4 sampledDiffuseColor = zRenk;
        sampledDiffuseColor.rgb *= 0.9 + 0.2 * gG.g;
        diffuseColor *= sampledDiffuseColor;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * zR;`)
      .replace('#include <normal_fragment_maps>', `vec3 mapN = zN * 2.0 - 1.0; mapN.xy *= normalScale; normal = normalize(tbn * mapN);`);
  };
  return m;
}

function malzemeler(D, G) {
  const h = new Map();
  const std = (ad, kir, ek) => dunyaKati(new THREE.MeshStandardMaterial(Object.assign({ map: D[ad].renk, normalMap: D[ad].normal, roughnessMap: D[ad].arm, aoMap: D[ad].arm, metalness: 0, roughness: 1, vertexColors: true }, ek)), G, kir);
  return ad => {
    let m = h.get(ad); if (m) return m;
    if (ad === 'cam') m = new THREE.MeshStandardMaterial({ color: 0x0b1016, roughness: 0.12, metalness: 0, envMapIntensity: 1.4, vertexColors: true });
    else if (ad === 'su') m = new THREE.MeshStandardMaterial({ color: 0x3f8f96, roughness: 0.07, metalness: 0.05, envMapIntensity: 1.1, vertexColors: true });
    else if (ad === 'boya') m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    else if (ad === 'demir') m = new THREE.MeshStandardMaterial({ map: D.pas.renk, normalMap: D.pas.normal, roughnessMap: D.pas.arm, metalnessMap: D.pas.arm, metalness: 1, roughness: 1, vertexColors: true });
    else if (ad === 'tahta') m = std('tahta', [26, 0.72]);
    else if (ad === 'saman') m = std('saman', [20, 0.7], { normalScale: new THREE.Vector2(1.4, 1.4) });
    else if (ad === 'tas_duvar') m = std('tas_duvar', [30, 0.74], { normalScale: new THREE.Vector2(1.25, 1.25) });
    else if (ad === 'kiremit') m = std('kiremit', [0.01, 1]);
    else if (ad === 'kaldirim') m = std('kaldirim', [58, 0.66], { aoMap: null });   // bu dokunun ortam kapanması kanalı boştur (0): kullanılırsa gölgedeki taş simsiyah olur
    else m = std(ad, [58, 0.66]);
    m = pisir(m, m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile ? 'duz' : 'kat'); h.set(ad, m); return m;
  };
}

// ---------- parça kurucular ----------
const KESME = [1.42, 1.5, 2.2], KESME_K = [1.12, 1.18, 1.7], DEMIR = [0.3, 0.29, 0.28], YESIL = [0.42, 1.2, 0.5], AHSAP = [0.95, 0.82, 0.68];   // kesme taş 'kum' dokusuyla, yeşillik ve bez 'cuval' dokusuyla boyanır
const SIVALAR = [['siva_beyaz', [1, 1, 1]], ['siva_sari', [1.75, 1.5, 1.05]], ['siva_beyaz', [1.0, 0.9, 0.74]], ['siva_beyaz', [0.74, 0.84, 0.94]], ['siva_sari', [2.2, 1.45, 1.0]], ['siva_beyaz', [0.98, 0.78, 0.68]], ['siva_beyaz', [0.86, 0.9, 0.78]]];
// Çatılarda oynanan arenada ev yüzleri tam rakibin arkasına düşer: turuncu, koyu sarı ve mavi sıva aynı renkli oyuncuyu saklar, orada yalnız açık sıvalar kullanılır (ölçüm: arac/gorunur.js)
const SIVA_ACIK = [0, 2, 6, 5].map(i => SIVALAR[i]);
const BOYALAR = [[0.75, 1.55, 1.95], [0.95, 1.6, 1.15], [1.9, 1.25, 0.8], [0.85, 1.25, 1.9], [1.7, 0.62, 0.5], [1.9, 1.7, 1.2]];
const CICEK = [[2.5, 0.4, 0.45], [2.4, 2.9, 5.0], [1.7, 0.55, 2.6], [2.6, 2.3, 0.45]];

// Ahşap sandık: gövde, kenar çıtaları, yan yüzlerde çapraz destek, köşe demirleri, aralıklı kapak tahtaları.
function sandik(Y, a, b, r, boya) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], w = Math.max(3.5, Math.min(7, Math.min(dx, dy, dz) * 0.13)), t = 1.3, kay = r() * 7;
  const g = boya ? [0.9 + boya[0] * 1.5, 0.9 + boya[1] * 1.5, 0.9 + boya[2] * 1.5] : ton(r, [2.25, 1.95, 1.55], 0.14), c = [g[0] * 0.66, g[1] * 0.64, g[2] * 0.62];
  Y.kutu('tahta', [a[0] + t, a[1] + t, a[2]], [b[0] - t, b[1] - t, b[2] - t], g, 31, kay);
  for (const z of [a[2], b[2] - w]) {   // alt ve üst çerçeve
    Y.kutu('tahta', [a[0], a[1], z], [b[0], a[1] + w, z + w], c, 31, kay + 0.3); Y.kutu('tahta', [a[0], b[1] - w, z], [b[0], b[1], z + w], c, 31, kay + 0.5);
    Y.kutu('tahta', [a[0], a[1] + w, z], [a[0] + w, b[1] - w, z + w], c, 31, kay + 0.7); Y.kutu('tahta', [b[0] - w, a[1] + w, z], [b[0], b[1] - w, z + w], c, 31, kay + 0.9);
  }
  for (const [x, y] of [[a[0], a[1]], [b[0] - w, a[1]], [a[0], b[1] - w], [b[0] - w, b[1] - w]]) {
    Y.kutu('tahta', [x, y, a[2] + w], [x + w, y + w, b[2] - w], c, 15, kay + 1.1);   // dikmeler
    for (const z of [a[2] + w * 0.3, b[2] - w * 0.3 - 2]) Y.kutu('demir', [x - 0.2, y - 0.2, z], [x + w + 0.2, y + w + 0.2, z + 2], DEMIR, 15);   // köşe demirleri
  }
  const cap = (m, uz, E) => Y.egik('tahta', m, [uz, t * 0.9, w * 0.85], E, c);   // çapraz destekler (yan yüzler)
  const hz = dz - 2 * w;
  if (dx > 3.2 * w && hz > 2 * w) for (const [y, s] of [[a[1] + t * 0.45, 1], [b[1] - t * 0.45, -1]]) { const L = dx - 2 * w, u = Math.hypot(L, hz), ex = [L / u, 0, s * hz / u]; cap([(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2], u, [ex, [0, 1, 0], [-ex[2], 0, ex[0]]]); }
  if (dy > 3.2 * w && hz > 2 * w) for (const [x, s] of [[a[0] + t * 0.45, 1], [b[0] - t * 0.45, -1]]) { const L = dy - 2 * w, u = Math.hypot(L, hz), ey = [0, L / u, s * hz / u]; cap([x, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], u, [ey, [-1, 0, 0], [0, -ey[2], ey[1]]]); }
  const nt = Math.max(2, Math.round((dx - 2 * w) / 8)), tw = (dx - 2 * w) / nt;   // kapak tahtaları (aralıklı)
  for (let i = 0; i < nt; i++) Y.kutu('tahta', [a[0] + w + i * tw + 0.22, a[1] + w, b[2] - t], [a[0] + w + (i + 1) * tw - 0.22, b[1] - w, b[2] - t * 0.35 - r() * 0.2], ton(r, g, 0.14), 19, kay + 1.7 + i * 0.37);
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
// Üst yüzeye kapak taşları dizer (duvar başlığı ya da döşeme). ad: taşın malzemesi, olc: doku ölçeği.
function kapakTaslari(Y, a, b, r, kal, tasma, renk, ad = 'tas_duvar', olc = 150) {
  const dx = b[0] - a[0], dy = b[1] - a[1], z0 = b[2] - kal;
  if (Math.min(dx, dy) <= 44) {
    const e = dx >= dy ? 0 : 1, o = 1 - e; let s = a[e] - tasma; const son = b[e] + tasma;
    while (s < son - 0.5) { let u = 13 + r() * 22; if (son - (s + u) < 9) u = son - s; const p = [0, 0, z0 + (r() - 0.5) * 0.7], q = [0, 0, b[2] - r() * 0.5], ic = r() < 0.2 ? 0.7 : 0; p[e] = s + 0.35; q[e] = s + u - 0.35; p[o] = a[o] - tasma + ic; q[o] = b[o] + tasma - ic * r(); Y.kutu(ad, p, q, ton(r, renk, 0.2), 63, r() * 9, olc); s += u; }
  } else {
    const nx = Math.max(1, Math.round(dx / 30)), ny = Math.max(1, Math.round(dy / 30)), wx = dx / nx, wy = dy / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) Y.kutu(ad, [a[0] + i * wx + 0.4, a[1] + j * wy + 0.4, z0], [a[0] + (i + 1) * wx - 0.4, a[1] + (j + 1) * wy - 0.4, b[2] - r() * 0.35], ton(r, renk, 0.18), 31, r() * 9, olc);
    Y.kutu(ad, [a[0], a[1], z0], [b[0], b[1], b[2] - 0.8], [renk[0] * 0.45, renk[1] * 0.45, renk[2] * 0.45], 31, 0, olc);   // derz
  }
}
function tasDuvar(Y, a, b, r, renk) {
  const kal = Math.min(5.5, (b[2] - a[2]) * 0.2);
  Y.kutu('tas_duvar', [a[0] + 1.2, a[1] + 1.2, a[2]], [b[0] - 1.2, b[1] - 1.2, b[2] - kal], ton(r, renk, 0.06), 15, r() * 3);
  kapakTaslari(Y, a, b, r, kal, 0, [renk[0] * 1.08, renk[1] * 1.08, renk[2] * 1.06], 'tas_duvar', 210);
}
// Sıvalı iç duvar: taş etek, kesme taş kuşak, sıva gövde, kesme taş başlık; uzun duvarlarda payandalar.
function sivaDuvar(Y, a, b, r, siva) {
  const h = b[2] - a[2], etek = Math.min(30, h * 0.3), bas = Math.min(7, h * 0.1), e = (b[0] - a[0]) >= (b[1] - a[1]) ? 0 : 1, L = b[e] - a[e];
  Y.kutu('tas_duvar', a, [b[0], b[1], a[2] + etek], ton(r, [0.95, 0.93, 0.9], 0.05), 15, r() * 3);
  Y.kutu(siva, [a[0] + 1.4, a[1] + 1.4, a[2] + etek], [b[0] - 1.4, b[1] - 1.4, b[2] - bas], BEYAZ, 15, r() * 3);
  Y.kutu('kum', [a[0] + 0.3, a[1] + 0.3, a[2] + etek - 1.5], [b[0] - 0.3, b[1] - 0.3, a[2] + etek + 2], KESME_K, 31, r() * 3);
  if (L > 300) for (let i = 0, n = Math.round(L / 235); i <= n; i++) { const p = [a[0], a[1], a[2] + etek + 2], q = [b[0], b[1], b[2] - bas]; p[e] = a[e] + (L - 12) * i / n; q[e] = p[e] + 12; Y.kutu('kum', p, q, ton(r, KESME, 0.08), 15, r() * 5); }
  kapakTaslari(Y, [a[0], a[1], b[2] - bas], b, r, bas, 0, KESME, 'kum', 0);
}
// Kapalı kuyu: taş gövde, ahşap kapak, demir halka.
function kuyu(Y, a, b, r) {
  const kap = 7;
  Y.kutu('tas_duvar', [a[0] + 2, a[1] + 2, a[2]], [b[0] - 2, b[1] - 2, b[2] - kap - 5], ton(r, [0.9, 0.88, 0.85], 0.04), 15, 0.37);
  kapakTaslari(Y, [a[0], a[1], b[2] - kap - 5], [b[0], b[1], b[2] - kap], r, 5, 0, KESME, 'kum', 0);
  const n = 8, w = (b[0] - a[0] - 12) / n;
  for (let i = 0; i < n; i++) Y.kutu('tahta', [a[0] + 6 + i * w + 0.25, a[1] + 6, b[2] - kap], [a[0] + 6 + (i + 1) * w - 0.25, b[1] - 6, b[2] - 2.2 - r() * 0.3], ton(r, [2.0, 1.75, 1.4], 0.22), 31, r() * 9);
  for (const y of [a[1] + 20, b[1] - 26]) { Y.kutu('tahta', [a[0] + 9, y, b[2] - 2.4], [b[0] - 9, y + 6, b[2]], [1.4, 1.2, 0.95], 31, r() * 9); Y.kutu('demir', [a[0] + 7, y + 2, b[2] - 2.6], [b[0] - 7, y + 4, b[2] - 0.1], DEMIR, 31); }
  Y.kutu('demir', [(a[0] + b[0]) / 2 - 5, (a[1] + b[1]) / 2 - 1, b[2] - 2.4], [(a[0] + b[0]) / 2 + 5, (a[1] + b[1]) / 2 + 1, b[2] - 0.2], [0.75, 0.75, 0.75], 31);
}
// Boyalı tahta perde (uzun ince engeller): dikmeler arasında yatay tahtalar, dikmelerde demir kuşak.
function tahtaPerde(Y, a, b, r, boya) {
  const e = (b[0] - a[0]) >= (b[1] - a[1]) ? 0 : 1, o = 1 - e, L = b[e] - a[e], n = Math.max(1, Math.round(L / 70)), g = [1.9 + boya[0] * 3.2, 1.9 + boya[1] * 3.2, 1.9 + boya[2] * 3.2];   // ahşap dokusu çok koyudur (yansıtma 0,06): boyalı tahtanın gölgede siyaha düşmemesi için çarpan yüksek tutulur
  for (let i = 0; i <= n; i++) { const p = [0, 0, a[2]], q = [0, 0, b[2]]; p[e] = a[e] + (L - 7) * i / n; q[e] = p[e] + 7; p[o] = a[o]; q[o] = b[o]; Y.kutu('tahta', p, q, [2.25, 1.95, 1.55], 31, r() * 9);
    for (const f of [0.22, 0.78]) { const z = a[2] + (b[2] - a[2]) * f; Y.kutu('demir', [p[0] - 0.2, p[1] - 0.2, z], [q[0] + 0.2, q[1] + 0.2, z + 2.2], DEMIR, 15); } }
  const sira = Math.max(2, Math.round((b[2] - a[2]) / 8)), sh = (b[2] - a[2] - 3) / sira;
  for (let j = 0; j < sira; j++) { const p = [0, 0, a[2] + 1.5 + j * sh + 0.35], q = [0, 0, a[2] + 1.5 + (j + 1) * sh - 0.35]; p[e] = a[e] + 1; q[e] = b[e] - 1; p[o] = a[o] + 3 + r() * 0.5; q[o] = b[o] - 3 - r() * 0.5; Y.kutu('tahta', p, q, ton(r, g, 0.24), 31, r() * 9); }
}

// Cephe yerel eksenleri: u duvar boyunca, c duvar yüzünden arenaya doğru (eksi: duvarın içine), z yukarı.
function yerel(Y, e, ic, yuz) {
  const o = 1 - e, ve = e === 0 ? [1, 0, 0] : [0, 1, 0], vn = o === 0 ? [ic, 0, 0] : [0, ic, 0];
  const nok = (u, c, z) => { const p = [0, 0, z]; p[e] = u; p[o] = yuz + ic * c; return p; };
  const yon = l => [ve[0] * l[0] + vn[0] * l[1], ve[1] * l[0] + vn[1] * l[1], l[2]];
  const maske = m => { let w = m & 48; if (e === 0) { w |= m & 3; if (m & 4) w |= ic > 0 ? 4 : 8; if (m & 8) w |= ic > 0 ? 8 : 4; } else { if (m & 1) w |= 4; if (m & 2) w |= 8; if (m & 4) w |= ic > 0 ? 1 : 2; if (m & 8) w |= ic > 0 ? 2 : 1; } return w; };
  // K: kutu (u0..u1, c0..c1, z0..z1). m: yerel yüz maskesi (uç+ 1, uç- 2, ön 4, arka 8, üst 16, alt 32)
  const K = (ad, u0, u1, c0, c1, z0, z1, renk, m = 55, olcek = 0, kay = 0) => { if (u1 - u0 < 0.05 || z1 - z0 < 0.05) return; const p = nok(u0, c0, z0), q = nok(u1, c1, z1), lo = Math.min(p[o], q[o]), hi = Math.max(p[o], q[o]); p[o] = lo; q[o] = hi; Y.kutu(ad, p, q, renk, maske(m), kay, olcek); };
  // EK: döndürülmüş kutu; merkez ve eksenler yerel (u, c, z)
  const EK = (ad, m, d, A, renk, olcek) => { let x = yon(A[0]); const y = yon(A[1]), z = yon(A[2]), det = x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]); if (det < 0) x = [-x[0], -x[1], -x[2]]; Y.egik(ad, nok(m[0], m[1], m[2]), d, [x, y, z], renk, olcek); };
  // Q: dörtgen (ya da son iki köşesi aynı üçgen); ist: yüzün bakması istenen yerel yön
  const Q = (ad, P4, ist, renk, olcek) => {
    let k = P4.map(p => nok(p[0], p[1], p[2])); const w = yon(ist), s = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], a1 = s(k[1], k[0]), a2 = s(k[2], k[0]);
    let n = [a1[1] * a2[2] - a1[2] * a2[1], a1[2] * a2[0] - a1[0] * a2[2], a1[0] * a2[1] - a1[1] * a2[0]]; const nl = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0] / nl, n[1] / nl, n[2] / nl];
    if (n[0] * w[0] + n[1] * w[1] + n[2] * w[2] < 0) { k = [k[0], k[3], k[2], k[1]]; n = [-n[0], -n[1], -n[2]]; }
    const th = Math.hypot(n[0], n[1]) || 1, f = 1 / (olcek || OLCEK[ad] || 64);
    Y.dortgen(ad, k, n, k.map(q => [(q[0] * n[1] - q[1] * n[0]) / th * f, q[2] / Math.max(0.3, th) * f]), renk);
  };
  return { K, EK, Q };
}

// Pencere. c0: camın düzlemi, cy: çevresindeki duvarın yüzü, enCok: bu yükseklikte izinli en büyük çıkıntı.
function pencere(C, r, m, z, w, h, c0, cy, enCok, boya, koyu, sv) {
  const { K, EK } = C, kasa = [1.6, 1.45, 1.25], pay = enCok - cy, bol = h * (sv.kapi ? 0.72 : 0.5);
  K('cam', m - w, m + w, c0 - 0.2, c0, z, z + h, BEYAZ, 4);
  for (const [u0, u1, z0, z1] of [[-w, -w + 2.4, 0, h], [w - 2.4, w, 0, h], [-w + 2.4, w - 2.4, 0, 2.4], [-w + 2.4, w - 2.4, h - 2.4, h], [-1.1, 1.1, 2.4, h - 2.4], [-w + 2.4, w - 2.4, bol - 1.1, bol + 1.1]]) K('tahta', m + u0, m + u1, c0, c0 + 1.8, z + z0, z + z1, kasa);
  if (!sv.kapi) K('kum', m - w - 6, m + w + 6, cy, cy + Math.min(4.6, pay), z - 4.5, z, KESME);                       // denizlik
  if (sv.tas && pay >= 3) { K('kum', m - w - 5, m - w, cy, cy + 2.8, z, z + h, KESME, 7); K('kum', m + w, m + w + 5, cy, cy + 2.8, z, z + h, KESME, 7); K('kum', m - w - 7, m + w + 7, cy, cy + 3.4, z + h, z + h + 7, KESME); }   // taş söve ve lento
  else K('tahta', m - w - 3, m + w + 3, cy, cy + Math.min(1.5, pay), z + h, z + h + 4.5, AHSAP);
  if (sv.parmak) { const c = cy + 3; for (let x = -w + 3.4; x < w - 1; x += 6.2) K('demir', m + x - 0.55, m + x + 0.55, c, c + 1.1, z - 0.5, z + h + 0.5, DEMIR, 7); for (const f of [0.18, 0.82]) K('demir', m - w - 1.5, m + w + 1.5, c + 0.2, c + 1.3, z + h * f - 0.8, z + h * f + 0.8, DEMIR); }
  if (sv.kepenk) {   // kepenkler: açısı izinli çıkıntıya göre
    const kw = w * (sv.kapi ? 0.9 : 0.98), enAci = Math.asin(Math.max(0, Math.min(1, (pay - 2.6) / kw)));
    for (const s of [-1, 1]) {
      const aci = enAci * (0.25 + 0.75 * r()), mu = m + s * (w + (sv.tas ? 5 : 0.6)), cs = Math.cos(aci), sn = Math.sin(aci), A = [[s * cs, sn, 0], [-s * sn, cs, 0], [0, 0, 1]];
      EK('tahta', [mu + s * cs * kw / 2, cy + 1 + sn * kw / 2, z + h / 2], [kw, 1.5, h + 1], A, ton(r, boya, 0.12), 40);
      for (const f of [0.2, 0.8]) EK('tahta', [mu + s * cs * kw / 2 - s * sn * 1.1, cy + 1 + sn * kw / 2 + cs * 1.1, z + h * f], [kw, 0.8, 3], A, koyu);
    }
  }
  if (sv.cicek && pay >= 4) {   // çiçeklik
    const c1 = cy + Math.min(8, pay - 1.5); K('tahta', m - w - 2, m + w + 2, cy, c1, z - 11, z - 4.5, [1.2, 1.0, 0.8]);
    for (let x = -w; x < w - 2; x += 5 + r() * 3) { K('cuval', m + x, m + x + 6, cy + 0.5, c1 + 0.6, z - 5, z + 1 + r() * 5, ton(r, YESIL, 0.35), 55, 50); if (r() < 0.6) K('cuval', m + x + 1.5, m + x + 4.5, c1 - 2.2, c1 + 1.1, z + 1, z + 4 + r() * 3, CICEK[Math.floor(r() * CICEK.length)], 55, 30); }
  }
}
// Kapı: eşik, taş ya da ahşap söve ve lento, iki kanat, kuşaklar, menteşe ve kol.
function kapi(C, r, m, boya, koyu) {
  const { K } = C, w = 21 + r() * 3, h = 89 + r() * 3, kr = ton(r, boya, 0.1);
  K('kum', m - w - 11, m + w + 11, 0, 5, 0, 3, KESME_K);
  if (r() < 0.6) { for (const s of [-1, 1]) K('kum', m + (s < 0 ? -w - 8 : w), m + (s < 0 ? -w : w + 8), 0, 4.4, 3, h + 3, KESME); K('kum', m - w - 11, m + w + 11, 0, 4.8, h + 3, h + 13, KESME); K('kum', m - 5, m + 5, 0, 5, h + 1, h + 15, KESME_K); }
  else { for (const s of [-1, 1]) K('tahta', m + (s < 0 ? -w - 6 : w), m + (s < 0 ? -w : w + 6), 0, 4.2, 3, h + 3, [1.1, 0.95, 0.8]); K('tahta', m - w - 10, m + w + 10, 0, 4.6, h + 3, h + 12, [1.1, 0.95, 0.8]); }
  K('tahta', m - w, m - 0.35, 0, 3, 3, h + 3, kr, 7, 46); K('tahta', m + 0.35, m + w, 0, 3, 3, h + 3, kr, 7, 46); K('tahta', m - 0.35, m + 0.35, 0, 2, 3, h + 3, [0.2, 0.18, 0.16], 4);
  for (const z of [9, 46, h - 9]) K('tahta', m - w, m + w, 3, 3.8, z, z + 6, koyu);
  for (const s of [-1, 1]) for (const z of [14, h - 13]) K('demir', m + (s < 0 ? -w : w - 13), m + (s < 0 ? -w + 13 : w), 3.8, 4.3, z, z + 2.2, DEMIR);
  K('demir', m + 3, m + 5.2, 3.8, 5, 47, 55, DEMIR); K('demir', m - 8, m - 4, 3.8, 4.8, 60, 64, DEMIR);
}
// Dükkân önü (çarşı): kapalı ahşap kepenk, demir kuşaklar, kilit, üstte boyalı tabela (yazısız).
function dukkan(C, r, m, w, boya) {
  const { K } = C, kr = ton(r, boya, 0.1), n = Math.max(4, Math.round(2 * w / 11)), pw = 2 * w / n;
  K('kum', m - w - 7, m + w + 7, 0, 5, 0, 3, KESME_K);
  for (const s of [-1, 1]) K('tahta', m + (s < 0 ? -w - 5 : w), m + (s < 0 ? -w : w + 5), 0, 4.2, 3, 97, [1.1, 0.95, 0.8]);
  K('tahta', m - w - 5, m + w + 5, 0, 4.4, 92, 99.5, [1.1, 0.95, 0.8]);
  for (let i = 0; i < n; i++) K('tahta', m - w + i * pw + 0.25, m - w + (i + 1) * pw - 0.25, 0, 2.8, 3, 92, ton(r, kr, 0.16), 7, 46, i * 0.37);
  for (const z of [22, 70]) K('demir', m - w, m + w, 2.8, 3.5, z, z + 3, DEMIR);
  K('demir', m - 3, m + 3, 3.5, 4.8, 42, 50, DEMIR);
  K('tahta', m - w + 4, m + w - 4, 0, 3.2, 100.5, 109, ton(r, [1.9, 1.7, 1.3], 0.1), 55, 46); K('cuval', m - 8, m + 8, 3.2, 3.9, 102, 107.5, CICEK[Math.floor(r() * 4)], 55, 30);
}
function saksi(C, r, u, c, z) { const { K } = C, g = 3 + r() * 1.5; K('kum', u - g, u + g, c - g, c + g, z, z + 6.5, [1.9, 0.85, 0.5], 63); K('cuval', u - g - 2, u + g + 2, c - g - 2, c + g + 2, z + 6.5, z + 13 + r() * 6, ton(r, YESIL, 0.3), 63, 50); if (r() < 0.7) K('cuval', u - 2, u + 2, c - 2, c + 2, z + 13, z + 17 + r() * 5, CICEK[Math.floor(r() * CICEK.length)], 63, 30); }
// Üst kat cumbası (230 biriminin üstünde: kimse erişemez).
function cumba(C, r, m, cum, H, siva, sr, boya, koyu) {
  const { K } = C, w = 40, c1 = 33, z0 = 236, z1 = H - 9;
  for (const x of [-30, -10, 10, 30]) K('tahta', m + x - 2.6, m + x + 2.6, cum, c1 - 1, 230.5, z0, [0.85, 0.74, 0.6]);
  K('tahta', m - w - 1, m + w + 1, cum, c1 + 1, z0 - 1.5, z0 + 3, AHSAP);
  K(siva, m - w, m + w, cum, c1, z0 + 3, z1, [sr[0] * 1.06, sr[1] * 1.06, sr[2] * 1.06], 7 | 32);
  for (const s of [-1, 1]) { K('tahta', m + s * w - 2.5, m + s * w + 2.5, c1 - 2.5, c1 + 0.8, z0 + 3, z1, AHSAP); pencere(C, r, m + s * 19, z0 + 26, 12, 44, c1 + 0.2, c1, 40, boya, koyu, {}); }
}
// Üst kat balkonu: taş döşeme, demir korkuluk, balkon kapısı, saksılar.
function balkon(C, r, m, cum, boya, koyu) {
  const { K } = C, w = 44, c1 = 34, z0 = 232, zt = z0 + 38;
  for (const x of [-34, 0, 34]) K('kum', m + x - 4, m + x + 4, cum, c1 - 4, 230.2, z0 + 0.5, KESME_K);
  K('kum', m - w, m + w, cum, c1, z0 + 0.5, z0 + 4.5, KESME);
  K('demir', m - w, m + w, c1 - 1.6, c1 - 0.2, zt, zt + 1.6, DEMIR); K('demir', m - w, m + w, c1 - 1.4, c1 - 0.4, z0 + 7.5, z0 + 8.7, DEMIR);
  for (let i = 0; i <= 12; i++) { const x = -w + 0.8 + (2 * w - 1.6) * i / 12; K('demir', m + x - 0.6, m + x + 0.6, c1 - 1.5, c1 - 0.3, z0 + 4.5, zt, DEMIR, 7); }
  for (const s of [-1, 1]) { K('demir', m + s * w - 0.7, m + s * w + 0.7, cum, c1 - 0.2, zt, zt + 1.6, DEMIR); K('demir', m + s * w - 0.5, m + s * w + 0.5, cum, c1 - 0.4, z0 + 7.5, z0 + 8.7, DEMIR); for (let c = cum + 5; c < c1 - 3; c += 6.5) K('demir', m + s * w - 0.6, m + s * w + 0.6, c, c + 1.2, z0 + 4.5, zt, DEMIR); }
  pencere(C, r, m, z0 + 4.5, 15, 82, cum + 0.4, cum, 40, boya, koyu, { kepenk: 1, kapi: 1 });
  for (const x of [-35, -25, 31]) saksi(C, r, m + x + r() * 3, c1 - 8, z0 + 4.5);
}

// Dış duvar: duvar boyunca yan yana, birbirinden farklı evler (genişlik, kat yüksekliği, sıva rengi, çatı türü, çıkma, cumba ya da balkon).
// Çıkıntı sınırları: z < 100 en çok 5, 100-230 en çok 12, 230 üstü en çok 40 birim.
function disDuvar(Y, a, b, r, P, sira) {
  const e = (b[0] - a[0]) >= (b[1] - a[1]) ? 0 : 1, o = 1 - e, ic = ((a[o] + b[o]) / 2) < 0 ? 1 : -1, yuz = ic > 0 ? b[o] : a[o], ust = b[2];
  const C = yerel(Y, e, ic, yuz), { K, EK, Q } = C;
  const v0 = Math.max(a[e], isFinite(P.ic[e]) ? P.ic[e] : a[e]), v1 = Math.min(b[e], isFinite(P.ic[e + 2]) ? P.ic[e + 2] : b[e]), L = v1 - v0;
  P.duvar.push({ C, v0, v1 });
  const n = Math.max(1, Math.round(L / 255)), sinir = [v0]; for (let i = 1; i < n; i++) sinir.push(v0 + L * i / n + (r() - 0.5) * 56); sinir.push(v1);
  let onSiva = -1, onYuk = e === 1, lamba = null;
  for (let i = 0; i < n; i++) {
    const h0 = sinir[i], h1 = sinir[i + 1], W = h1 - h0, mid = (h0 + h1) / 2, uc = i === 0 || i === n - 1, yuk = uc ? e === 0 : !onYuk || r() < 0.25; onYuk = yuk;   // köşelerde: kuzey-güney duvarının evi yüksek, doğu-batınınki alçak
    const SL = P.yakin ? SIVA_ACIK : SIVALAR; let si = Math.floor(r() * SL.length); if (si === onSiva) si = (si + 1) % SL.length; onSiva = si;
    const [siva, sr] = SL[si], boya = BOYALAR[Math.floor(r() * BOYALAR.length)], koyu = [boya[0] * 0.55, boya[1] * 0.55, boya[2] * 0.55];
    const cum = r() < 0.55 && !P.yakin ? 8 : 0, H = yuk ? ust + 50 + r() * 34 : ust + 2 + r() * 12, zk1 = 122 + r() * 8, zp = 24 + r() * 10, kay = sira * 0.31 + i * 0.17, ov = Math.min(30, 36.5 - cum);
    const cati = yuk ? (W < 290 && r() < 0.45 ? 'kalkan' : 'sacak') : (r() < 0.3 ? 'dam' : W < 290 && r() < 0.25 ? 'kalkan' : 'sacak'), Ht = H + (cati === 'sacak' ? 10.5 : 0);
    const x0 = e === 0 && i === 0 ? h0 - 32 : h0, x1 = e === 0 && i === n - 1 ? h1 + 32 : h1, xm = (x0 + x1) / 2;   // köşe evi duvar kalınlığını da örter
    // gövde: alt katta sıva çarpışma yüzündedir; taş etek, etek silmesi, köşe taşları
    K(siva, h0, h1, -30, 0, zp, ust, sr, 4, 0, kay); K('tas_duvar', h0, h1, -30, 2.5, 0, zp, ton(r, [0.95, 0.93, 0.9], 0.06), 23, 0, kay);
    K(siva, x0, x1, -190, 0, ust, Ht, sr, 23, 0, kay);
    const nb = Math.max(1, Math.floor(W / 92)), bw = W / nb, kb = Math.floor(r() * nb), bos = [];
    for (let j = 0; j < nb; j++) {   // alt kat: kapı, dükkân ya da pencere
      const m = h0 + bw * (j + 0.5), sec = r(), dw = Math.min(46, bw / 2 - 12);
      if (j === kb) { kapi(C, r, m, boya, koyu); bos.push([m - 36, m + 36]); }
      else if (P.carsi && sec < 0.5) { dukkan(C, r, m, dw, boya); bos.push([m - dw - 7, m + dw + 7]); }
      else if (sec < 0.88) { const pm = r() < 0.55; pencere(C, r, m, 46 + r() * 4, 16, 46, 0.4, 0, 5, boya, koyu, { tas: 1, parmak: pm, kepenk: !pm }); }
    }
    let s0 = h0; for (const [d0, d1] of [...bos, [h1, h1]]) { K('kum', s0, d0, 0, 4.6, zp, zp + 3.5, KESME, 55, 0, kay); K('kum', s0, d0, 0, 3.4, zp + 3.5, zp + 5.5, KESME_K, 55, 0, kay); s0 = d1; }
    for (const [u0, u1] of [[h0, h0 + 7], [h1 - 7, h1]]) { K('kum', u0, u1, 0, 3.2, zp + 5.5, zk1 - 12, ton(r, KESME, 0.08)); if (!cum) K('kum', u0, u1, 0, 3, zk1, H - 14, ton(r, KESME, 0.08)); }
    // kat kuşağı: çıkmalı evde ahşap kiriş ve kiriş uçları, öbüründe taş silme
    if (cum) { K('tahta', h0, h1, 0, cum + 1.2, zk1 - 6, zk1, AHSAP, 55, 0, kay); for (let x = h0 + 9; x < h1 - 4; x += 21) K('tahta', x - 2.6, x + 2.6, 0, cum + 0.4, zk1 - 12, zk1 - 6, [0.8, 0.7, 0.58]); }
    else K('kum', h0, h1, 0, 3.6, zk1 - 5, zk1, KESME, 55, 0, kay);
    // üst kat pencereleri; yüksek evde ikinci sıra ve ortada cumba ya da balkon
    const nu = Math.max(1, Math.floor(W / 84)), uw = W / nu, zs = zk1 + 28, wh = 52, ww = 15, acik1 = [], acik2 = [], oz = yuk ? ['cumba', 'balkon', 'pencere'][Math.floor(r() * 3)] : '';
    for (let j = 0; j < nu; j++) {
      const m = h0 + uw * (j + 0.5); acik1.push([m - ww, m + ww]); pencere(C, r, m, zs, ww, wh, 0.4, cum, P.yakin ? 5 : 12, boya, koyu, { tas: !cum, kepenk: 1, cicek: r() < 0.3 });
      if (yuk) { if (oz !== 'pencere' && Math.abs(m - mid) < 62) continue; acik2.push([m - ww, m + ww]); pencere(C, r, m, 262, ww, 48, 0.4, cum, 40, boya, koyu, { tas: !cum, kepenk: 1, cicek: r() < 0.35 }); }
      else if (r() < 0.6) { K('cam', m - 7, m + 7, cum, cum + 0.4, 247, 259, BEYAZ, 4); K('kum', m - 9, m + 9, cum, cum + 2.5, 244, 247, KESME); K('kum', m - 9, m + 9, cum, cum + 2, 259, 262, KESME); }
    }
    if (cum) {   // çıkma: üst kat duvarı 8 birim öndedir; pencereler bu kalınlığın içinde, girintide kalır
      const kat = (zA, zB, acik) => { let s = h0; for (const [d0, d1] of [...acik, [h1, h1]]) { K(siva, s, d0, 0, cum, zA, zB, sr, 7, 0, kay); s = d1; } };
      K(siva, h0, h1, 0, cum, zk1, zs, sr, 55, 0, kay); kat(zs, zs + wh, acik1);
      if (yuk) { K(siva, h0, h1, 0, cum, zs + wh, 262, sr, 55, 0, kay); kat(262, 310, acik2); K(siva, x0, x1, 0, cum, 310, Ht, sr, 55, 0, kay); } else K(siva, x0, x1, 0, cum, zs + wh, Ht, sr, 55, 0, kay);
      for (const u of [h0, h1 - 5]) K('tahta', u, u + 5, cum, cum + 0.9, zk1, H - 12, AHSAP);
    }
    if (oz === 'cumba') cumba(C, r, mid, cum, H, siva, sr, boya, koyu); else if (oz === 'balkon') balkon(C, r, mid, cum, boya, koyu);
    // çatı
    const kr = ton(r, [0.92, 0.9, 0.88], 0.14); let bacaZ = null;
    if (cati === 'sacak') {   // saçaklı eğimli çatı: mertek uçları, saçak altı tahtası, oluk, yağmur borusu
      const tp = 0.5, ko = Math.atan(tp), run = cum + ov + 190, ze = H - 4;
      EK('kiremit', [xm, (cum + ov - 190) / 2, ze + run * tp / 2], [x1 - x0 + 10, run / Math.cos(ko), 4], [[1, 0, 0], [0, -Math.cos(ko), Math.sin(ko)], [0, Math.sin(ko), Math.cos(ko)]], kr);
      K('tahta', x0, x1, cum, cum + ov - 3, H - 9, H - 7.5, [0.9, 0.78, 0.64], 39);
      for (let x = h0 + 8; x < h1 - 3; x += 23) K('tahta', x - 2.4, x + 2.4, cum, cum + ov - 1.5, H - 14, H - 9, [0.8, 0.7, 0.58], 39);
      K('demir', x0, x1, cum + ov - 1, cum + ov + 2.2, H - 9.5, H - 5.5, DEMIR);
      for (const [u, s] of [[x0, -1], [x1, 1]]) Q(siva, [[u, cum, H], [u, -190, H], [u, -190, ze + run * tp - 3], [u, cum, ze + ov * tp - 3]], [s, 0, 0], sr);
      const u = h1 - 12; K('demir', u - 1.6, u + 1.6, 0.4, 4.2, 7, zk1, DEMIR, 7); K('demir', u - 1.6, u + 1.6, cum + 0.4, cum + 3.8, zk1, H - 12, DEMIR, 39); K('demir', u - 1.6, u + 1.6, cum + 0.4, cum + ov, H - 15, H - 12, DEMIR);
      bacaZ = c => ze + (cum + ov - c) * tp;
    } else if (cati === 'kalkan') {   // alınlığı arenaya bakan beşik çatı
      const tq = 0.55, kq = Math.atan(tq), yar = (x1 - x0) / 2 + 9, G = (x1 - x0) / 2 * tq, co = cum + ov * 0.7, zg = H + G * 0.3;
      Q(siva, [[x0, cum, H], [x1, cum, H], [xm, cum, H + G], [xm, cum, H + G]], [0, 1, 0], sr);
      for (const s of [-1, 1]) {
        const cu = xm + s * yar / 2, cz = H + G - yar * tq / 2 + 2.4, A = [[0, 1, 0], [s * Math.cos(kq), 0, -Math.sin(kq)], [s * Math.sin(kq), 0, Math.cos(kq)]];
        EK('kiremit', [cu, (co - 190) / 2, cz], [co + 190, yar / Math.cos(kq), 4], A, kr); EK('tahta', [cu, co - 1.4, cz - 4.6], [2.4, yar / Math.cos(kq), 6], A, [0.9, 0.78, 0.64]);
      }
      K('cam', xm - 7, xm + 7, cum, cum + 0.4, zg, zg + 16, BEYAZ, 4); K('kum', xm - 10, xm + 10, cum, cum + 2.6, zg - 3.5, zg, KESME); K('kum', xm - 9, xm + 9, cum, cum + 2.2, zg + 16, zg + 19, KESME);
      K('kum', x0, x1, cum, cum + 3, H - 4, H, KESME, 55, 0, kay);
      bacaZ = (c, u) => H + G - Math.abs(u - xm) * tq;
    } else {   // düz dam: silme, korkuluk başlığı, çardak, çamaşır ipi
      K('kum', x0, x1, cum, cum + 4, H - 13, H - 9, KESME, 55, 0, kay); K('kum', x0, x1, cum, cum + 8, H - 9, H - 5, KESME, 55, 0, kay);
      K('kum', x0 - 1, x1 + 1, -14, cum + 2.5, H, H + 4, KESME_K, 63, 0, kay); K('kum', x0 - 1, x0 + 9, -190, -14, H, H + 4, KESME_K); K('kum', x1 - 9, x1 + 1, -190, -14, H, H + 4, KESME_K);
      const p0 = x0 + 22, p1 = x1 - 22, zc = H + 66;
      for (const u of [p0, p1]) for (const c of [-34, -120]) K('tahta', u - 2.6, u + 2.6, c - 2.6, c + 2.6, H, zc, [1.0, 0.86, 0.7], 63);
      for (const c of [-34, -120]) K('tahta', p0 - 10, p1 + 10, c - 2, c + 2, zc, zc + 5, [1.0, 0.86, 0.7], 63);
      for (let u = p0 - 4; u <= p1 + 4; u += 17) K('tahta', u - 1.5, u + 1.5, -132, -22, zc + 5, zc + 8, [0.9, 0.78, 0.64], 63);
      for (let k = 0; k < 6; k++) { const u = p0 + (p1 - p0) * r(), c = -40 - r() * 70, g = 14 + r() * 16; K('cuval', u - g, u + g, c - g * 0.8, c + g * 0.8, zc + 6, zc + 12 + r() * 8, ton(r, YESIL, 0.35), 63, 60); }
      K('demir', p0, p1, -34.3, -33.7, zc - 12, zc - 11.4, DEMIR, 63);
      for (let u = p0 + 8; u < p1 - 14; u += 13 + r() * 10) { const g = 5 + r() * 6; K('cuval', u, u + g * 2, -34.6, -33.4, zc - 26 - r() * 14, zc - 11.6, [[2.4, 2.9, 5.2], [2.3, 0.5, 0.5], [0.7, 1.3, 3.2], [2.5, 2.2, 0.6]][Math.floor(r() * 4)], 63, 30); }
    }
    if (bacaZ) { const u = h0 + W * (0.2 + r() * 0.6), c = -70 - r() * 60, zr = bacaZ(c, u); K(siva, u - 9, u + 9, c - 9, c + 9, zr - 16, zr + 34, [sr[0] * 0.9, sr[1] * 0.9, sr[2] * 0.9], 63); K('kum', u - 11, u + 11, c - 11, c + 11, zr + 34, zr + 37.5, KESME_K, 63); }
    // duvar feneri ve fenerler arasında sarkan kablo; asma tabela (yazısız)
    if (r() < 0.5) {
      const u = h0 + 11, c = cum + 13; K('demir', u - 0.7, u + 0.7, cum, c + 1.5, 251, 252.4, DEMIR); K('demir', u - 0.5, u + 0.5, c - 0.5, c + 0.5, 246.5, 251, DEMIR); K('demir', u - 3.4, u + 3.4, c - 3.4, c + 3.4, 245, 246.5, DEMIR, 63);
      K('cuval', u - 2.5, u + 2.5, c - 2.5, c + 2.5, 236.5, 245, [3.2, 2.8, 1.3], 15, 30); K('demir', u - 3, u + 3, c - 3, c + 3, 235, 236.5, DEMIR, 63);
      if (lamba) { const cc = Math.max(cum, lamba[1]) + 1.4, N = 5; for (let k = 0; k < N; k++) { const f = t => [lamba[0] + (u - lamba[0]) * t, 252 - 72 * t * (1 - t)], [ua, za] = f(k / N), [ub, zb] = f((k + 1) / N), uz = Math.hypot(ub - ua, zb - za); EK('demir', [(ua + ub) / 2, cc, (za + zb) / 2], [uz + 0.3, 0.55, 0.55], [[(ub - ua) / uz, 0, (zb - za) / uz], [0, 1, 0], [-(zb - za) / uz, 0, (ub - ua) / uz]], [0.1, 0.1, 0.1]); } }
      lamba = [u, cum];
    }
    if (r() < (P.carsi ? 0.6 : 0.2)) { const u = h1 - 24; K('demir', u - 0.7, u + 0.7, cum, cum + 27, 258, 259.4, DEMIR); for (const c of [cum + 8, cum + 23]) K('demir', u - 0.4, u + 0.4, c - 0.4, c + 0.4, 254, 258, DEMIR); K('tahta', u - 1, u + 1, cum + 5, cum + 26, 236, 254, ton(r, boya, 0.1), 63, 46); K('cuval', u - 1.4, u + 1.4, cum + 11, cum + 20, 241, 249, CICEK[Math.floor(r() * 4)], 63, 30); }
  }
}

// Zemin ayrıntıları (yüksekliği en çok 1,5 birim): duvar dibinde kaldırım taşları, yağmur oluğu ve ızgaralar, saman balyalarının çevresinde dökülmüş saman.
function zeminSus(Y, P, r) {
  for (const { C, v0, v1 } of P.duvar) {
    const { K } = C;
    for (let s = v0; s < v1 - 1;) { let u = 15 + r() * 16; if (v1 - (s + u) < 10) u = v1 - s; K('kum', s + 0.3, s + u - 0.3, 0, 8.5 + r() * 2, 0, 1 + r() * 0.4, ton(r, KESME_K, 0.2), 23, 0, r() * 5); s += u; }
    K('tas_duvar', v0 + 12, v1 - 12, 11.5, 20, 0, 0.3, [0.5, 0.5, 0.52], 20, 150);
    for (let u = v0 + 130 + r() * 80; u < v1 - 60; u += 300 + r() * 120) { K('demir', u - 10, u + 10, 10.5, 21, 0, 0.7, DEMIR, 63); for (let k = -3; k <= 3; k++) K('demir', u + k * 2.8 - 0.7, u + k * 2.8 + 0.7, 11.5, 20, 0.7, 1.0, [0.1, 0.1, 0.1], 16); }
  }
  for (const k of P.saman) for (let i = 0; i < 26; i++) {
    const x = k.a[0] - 38 + r() * (k.b[0] - k.a[0] + 76), y = k.a[1] - 38 + r() * (k.b[1] - k.a[1] + 76), sx = 4 + r() * 10, sy = 3 + r() * 7;
    if (x + sx > k.a[0] - 1 && x < k.b[0] + 1 && y + sy > k.a[1] - 1 && y < k.b[1] + 1) continue;
    Y.kutu('saman', [x, y, 0], [x + sx, y + sy, 0.3 + r() * 0.45], ton(r, [1.95, 1.66, 1.02], 0.25), 31, r() * 5);
  }
}

// Arena duvarlarının ötesi (çarpışmasız, gölge düşürmez): yamaçta evler, selviler, çınarlar, bir kule, uzak tepeler. Yalnız çatıların üstünden görünür.
function arkaPlan(grup, P, malAl, isikBayt) {
  const s = P.ic; if (!isFinite(s[0] + s[1] + s[2] + s[3])) return;
  const r = rastgele(7717 + Math.round(s[2] - s[0])), T = {}, mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2;
  const dort = (ad, k, ic, renk, olcek) => {   // ic: cismin içinden bir nokta (yüz dışarı baksın diye)
    const y = T[ad] || (T[ad] = { p: [], n: [], u: [], c: [], i: [] }), b = y.p.length / 3, f = 1 / (olcek || OLCEK[ad] || 64);
    const a1 = [k[1][0] - k[0][0], k[1][1] - k[0][1], k[1][2] - k[0][2]], a2 = [k[2][0] - k[0][0], k[2][1] - k[0][1], k[2][2] - k[0][2]];
    let n = [a1[1] * a2[2] - a1[2] * a2[1], a1[2] * a2[0] - a1[0] * a2[2], a1[0] * a2[1] - a1[1] * a2[0]]; const nl = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0] / nl, n[1] / nl, n[2] / nl];
    if (n[0] * (k[0][0] - ic[0]) + n[1] * (k[0][1] - ic[1]) + n[2] * (k[0][2] - ic[2]) < 0) { k = [k[0], k[3], k[2], k[1]]; n = [-n[0], -n[1], -n[2]]; }
    const th = Math.hypot(n[0], n[1]);
    for (const q of k) { y.p.push(q[0], q[1], q[2]); y.n.push(n[0], n[1], n[2]); y.c.push(renk[0], renk[1], renk[2]); if (th < 0.2) y.u.push(q[0] * f, q[1] * f); else y.u.push((q[0] * n[1] - q[1] * n[0]) / th * f, q[2] / Math.max(0.3, th) * f); }
    y.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const kutu = (ad, x0, y0, z0, x1, y1, z1, renk, olcek) => { const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]; for (const [xa, ya, xb, yb] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]) dort(ad, [[xa, ya, z0], [xb, yb, z0], [xb, yb, z1], [xa, ya, z1]], c, renk, olcek); dort(ad, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], c, renk, olcek); };
  const ev = (x, y, z0, w, d, h) => {   // beşik çatılı ev; pencereler koyu dörtgenler
    const [sv, sr] = SIVALAR[Math.floor(r() * SIVALAR.length)], x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2, zt = z0 + h, c = [x, y, z0 + h / 2], cg = Math.min(w, d) * 0.3, kr = ton(r, [0.9, 0.88, 0.86], 0.2), t = 14, dv = sv === 'siva_sari' ? [1.0, 0.82, 0.5] : sr;
    kutu('siva_beyaz', x0, y0, z0 - 400, x1, y1, zt, dv, 90);
    if (w >= d) { for (const [ye, s] of [[y0 - t, -1], [y1 + t, 1]]) dort('kiremit', [[x0 - t, ye, zt - 5], [x1 + t, ye, zt - 5], [x1 + t, y, zt + cg], [x0 - t, y, zt + cg]], c, kr); for (const xe of [x0, x1]) dort('siva_beyaz', [[xe, y0, zt], [xe, y1, zt], [xe, y, zt + cg - 3], [xe, y, zt + cg - 3]], c, dv, 90); }
    else { for (const xe of [x0 - t, x1 + t]) dort('kiremit', [[xe, y0 - t, zt - 5], [xe, y1 + t, zt - 5], [x, y1 + t, zt + cg], [x, y0 - t, zt + cg]], c, kr); for (const ye of [y0, y1]) dort('siva_beyaz', [[x0, ye, zt], [x1, ye, zt], [x, ye, zt + cg - 3], [x, ye, zt + cg - 3]], c, dv, 90); }
    for (let zz = zt - 62; zz > z0 + 10; zz -= 104) for (const [ax, ay, bx, by, nx, ny] of [[x0, y0, x1, y0, 0, -1], [x1, y0, x1, y1, 1, 0], [x1, y1, x0, y1, 0, 1], [x0, y1, x0, y0, -1, 0]]) {
      const uz = Math.hypot(bx - ax, by - ay), nn = Math.max(1, Math.floor(uz / 58));
      for (let j = 0; j < nn; j++) { if (r() < 0.2) continue; const p = g => [ax + (bx - ax) * g + nx * 1.5, ay + (by - ay) * g + ny * 1.5], pa = p((j + 0.5) / nn - 10 / uz), pb = p((j + 0.5) / nn + 10 / uz); dort('siva_beyaz', [[pa[0], pa[1], zz], [pb[0], pb[1], zz], [pb[0], pb[1], zz + 36], [pa[0], pa[1], zz + 36]], c, [0.09, 0.1, 0.12], 90); }
    }
  };
  const selvi = (x, y, z0, h, g) => { const kr = ton(r, [0.2, 0.62, 0.3], 0.3), c = [x, y, z0 + h * 0.3], N = 7, zb = z0 + h * 0.22, p = (i, q, z) => [x + Math.cos(i / N * 6.2832) * g * q, y + Math.sin(i / N * 6.2832) * g * q, z]; for (let i = 0; i < N; i++) { dort('cuval', [p(i, 1, zb), p(i + 1, 1, zb), [x, y, z0 + h], [x, y, z0 + h]], c, kr, 70); dort('cuval', [p(i, 1, zb), p(i + 1, 1, zb), p(i + 1, 0.5, z0), p(i, 0.5, z0)], c, kr, 70); } };
  const agac = (x, y, z0, h, g) => {
    const kr = ton(r, [0.36, 0.95, 0.42], 0.3), cz = z0 + h - g * 0.75, c = [x, y, cz], N = 8, M = 5; kutu('cuval', x - 9, y - 9, z0 - 300, x + 9, y + 9, cz, [0.5, 0.4, 0.34], 60);
    const p = (jj, ii) => { const fi = -1.5708 + 3.1416 * jj / M, a = ii / N * 6.2832, q = g * (0.86 + 0.28 * ((((ii % N) * 7 + jj * 13) % 5) / 4)); return [x + Math.cos(fi) * Math.cos(a) * q, y + Math.cos(fi) * Math.sin(a) * q, cz + Math.sin(fi) * q * 0.75]; };
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) dort('cuval', j === 0 ? [p(1, i), p(1, i + 1), p(0, i), p(0, i)] : [p(j, i), p(j, i + 1), p(j + 1, i + 1), p(j + 1, i)], c, kr, 70);
  };
  const kule = (x, y, h) => {
    const g = 46, tas = [0.86, 0.8, 0.68], ak = [0.95, 0.9, 0.8]; kutu('siva_beyaz', x - g, y - g, -100, x + g, y + g, h, tas, 90); kutu('siva_beyaz', x - g - 6, y - g - 6, h, x + g + 6, y + g + 6, h + 14, ak, 90);
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kutu('siva_beyaz', x + dx * (g - 7) - 7, y + dy * (g - 7) - 7, h + 14, x + dx * (g - 7) + 7, y + dy * (g - 7) + 7, h + 104, tas, 90);
    kutu('siva_beyaz', x - g + 4, y - g + 4, h + 14, x + g - 4, y + g - 4, h + 104, [0.07, 0.07, 0.08], 90); kutu('siva_beyaz', x - g - 4, y - g - 4, h + 104, x + g + 4, y + g + 4, h + 116, ak, 90);
    const c = [x, y, h + 120], t = g + 12; for (const [ax, ay, bx, by] of [[-t, -t, t, -t], [t, -t, t, t], [t, t, -t, t], [-t, t, -t, -t]]) dort('kiremit', [[x + ax, y + ay, h + 116], [x + bx, y + by, h + 116], [x, y, h + 206], [x, y, h + 206]], c, [0.85, 0.83, 0.8]);
  };
  const tepe = (R0, zmin, zmax, renk, N) => { const hs = []; for (let i = 0; i < N; i++) hs.push(zmin + (zmax - zmin) * (0.5 + 0.5 * Math.sin(i * 0.9 + r() * 2)) * (0.6 + 0.4 * r())); const p = (a, rr, z) => [mx + Math.cos(a) * rr, my + Math.sin(a) * rr, z]; for (let i = 0; i < N; i++) { const a0 = i / N * 6.2832, a1 = (i + 1) / N * 6.2832; dort('cuval', [p(a0, R0, -60), p(a1, R0, -60), p(a1, R0 * 1.25, hs[(i + 1) % N]), p(a0, R0 * 1.25, hs[i])], p((a0 + a1) / 2, R0 * 1.7, -500), ton(r, renk, 0.12), 420); } };
  [[0, -1, s[1]], [1, 0, s[2]], [0, 1, s[3]], [-1, 0, s[0]]].forEach(([nx, ny, yz], q) => {   // güney, doğu, kuzey, batı; doğu ve kuzey yamaçtır
    const yamac = q === 1 || q === 2, t0 = nx ? s[1] : s[0], t1 = nx ? s[3] : s[2];
    for (let k = 0; k < 3; k++) for (let t = t0 - 380 + r() * 120; t < t1 + 380; t += 190 + r() * 130) {
      const d = 360 + 250 * k + (r() - 0.5) * 90, taban = (yamac ? 170 : 70) * (k + 0.6), x = nx ? yz + nx * d : t, y = ny ? yz + ny * d : t, sec = r();
      if (sec < 0.55) ev(x, y, taban, 140 + r() * 80, 130 + r() * 60, 210 + r() * 120); else if (sec < 0.85) selvi(x, y, taban - 40, 330 + r() * 240, 30 + r() * 14); else agac(x, y, taban - 40, 300 + r() * 160, 95 + r() * 45);
    }
  });
  kule(s[2] + 470, s[3] + 400, 640); tepe(2900, 260, 560, [0.5, 1.1, 1.2], 40); tepe(4300, 420, 1000, [0.75, 1.5, 3.6], 44);
  for (const ad in T) {
    const y = T[ad], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(y.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(y.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(y.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(y.c, 3)); g.setIndex(y.i); g.computeBoundingSphere();
    { const n = y.p.length / 3, isik = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { isik[i * 4] = isikBayt[0]; isik[i * 4 + 1] = isikBayt[1]; isik[i * 4 + 2] = isikBayt[2]; } g.setAttribute('isik', new THREE.BufferAttribute(isik, 4, true)); }
    const ag = new THREE.Mesh(g, malAl(ad)); ag.castShadow = false; ag.receiveShadow = false; ag.userData.arka = true; ag.name = 'arka_' + ad; ag.matrixAutoUpdate = false; grup.add(ag);
  }
}
// dunyaKur için ön hesap: dış duvarların iç yüzlerinden arenanın iç dikdörtgeni.
function p3Hazirla(harita, R) {
  const P = { ic: [-Infinity, -Infinity, Infinity, Infinity], duvar: [], saman: [], carsi: harita.ad === 'Çarşı', yakin: !!harita.katli };   // yakin: oyuncu dış duvarın üst katına değebilir (damların üstü): orada da duvardan en çok 5 birim taşılır
  for (const k of harita.kutular) { if (!(k.g === 'dis' || (!k.g && k.renk === R.duvar && k.b[2] - k.a[2] >= 200))) continue; const o = (k.b[0] - k.a[0]) >= (k.b[1] - k.a[1]) ? 1 : 0; if ((k.a[o] + k.b[o]) / 2 < 0) P.ic[o] = Math.max(P.ic[o], k.b[o]); else P.ic[o + 2] = Math.min(P.ic[o + 2], k.a[o]); }
  return P;
}

// ---------- arena ----------
const YAPI = yapilar({ ton, yerel, kapakTaslari, sivaDuvar, pencere, kapi, SIVA_ACIK, BOYALAR, KESME, KESME_K, DEMIR, AHSAP, BEYAZ });   // Burç, Han ve Dam'ın yapı parçaları (g/yapi.js)
// Arenanın bütün durağan geometrisini toplar.  harita: HARITA modülünün verdiği nesne.  R: HARITA.R (renk adları).
// esya(ad, x, y, z, olcek, aci): hazır model yerleştirir (ışık hesabı için çağrıldığında boştur; geometri ve örnek sırası iki durumda da aynıdır).
function yiginKur(harita, R, esya) {
  const Y = new Yigin(), r = rastgele(harita.ad.length * 7919 + harita.kutular.length), harman = harita.ad === 'Harman';
  let s = harita.sinir;
  if (!s) { s = [Infinity, Infinity, -Infinity, -Infinity]; for (const k of harita.kutular) { s[0] = Math.min(s[0], k.a[0]); s[1] = Math.min(s[1], k.a[1]); s[2] = Math.max(s[2], k.b[0]); s[3] = Math.max(s[3], k.b[1]); } for (let i = 0; i < 4; i++) s[i] = Math.max(-9000, Math.min(9000, s[i])); }
  // zemin: ızgaraya bölünür (pişmiş ışık köşelerde durur)
  { const x0 = s[0] - 40, y0 = s[1] - 40, x1 = s[2] + 40, y1 = s[3] + 40; Y.dortgen('zemin', [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]], [0, 0, 1], [[x0 / 96, y0 / 96], [x1 / 96, y0 / 96], [x1 / 96, y1 / 96], [x0 / 96, y1 / 96]], BEYAZ); }
  let dis = 0;
  const P3 = p3Hazirla(harita, R); Y.P3 = P3;
  for (let sira = 0; sira < harita.kutular.length; sira++) {
    const k = harita.kutular[sira], a = k.a, b = k.b, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    if (b[2] <= 0.001) continue;                                    // zemin kutuları: üstleri zemin düzlemidir
    let g = k.g; Y.sahip = sira; Y.sahipKutu = k;
    if (!g) {
      if (k.renk === R.duvar) g = dz >= 200 ? 'dis' : 'duvar';
      else if (k.renk === R.bolme) g = Math.min(dx, dy) <= 40 && dz > 40 ? 'duvar' : 'tas';
      else if (k.renk === R.koyu) g = 'tasKoyu';
      else if (k.renk === R.gri) g = 'tas';
      else g = Math.min(dx, dy) < 30 && Math.max(dx, dy) > 100 ? 'perde' : 'sandikBoyali';
    }
    if (g === 'dis') (YAPI.dis[harita.tarz] || disDuvar)(Y, a, b, r, P3, dis++);
    else if (YAPI.ic[g]) YAPI.ic[g](Y, k, r, P3);
    else if (g === 'duvar') sivaDuvar(Y, a, b, r, 'siva_beyaz');
    else if (g === 'tas') tasDuvar(Y, a, b, r, [1, 1, 1]);
    else if (g === 'tasKoyu') tasDuvar(Y, a, b, r, [0.62, 0.64, 0.68]);
    else if (g === 'saman') { saman(Y, a, b, r); P3.saman.push(k); }
    else if (g === 'sandik') sandik(Y, a, b, r, null);
    else if (g === 'sandikBoyali') sandik(Y, a, b, r, k.renk);
    else if (g === 'perde') tahtaPerde(Y, a, b, r, k.renk);
    else if (g === 'kuyu') kuyu(Y, a, b, r);
    else if (g === 'fici') esya('fici', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2], Math.min(dx, dy) / 29.6, r() * 6.283);
    else sandik(Y, a, b, r, null);
  }
  Y.sahip = -1; Y.sahipKutu = null;
  // yer işaretleri ve öteki süsler
  for (const k of harita.sus) {
    const c = [k.renk[0] * 0.9, k.renk[1] * 0.9, k.renk[2] * 0.9];
    if (k.b[2] - k.a[2] <= 1) Y.dortgen('boya', [[k.a[0], k.a[1], k.a[2] + 0.3], [k.b[0], k.a[1], k.a[2] + 0.3], [k.b[0], k.b[1], k.a[2] + 0.3], [k.a[0], k.b[1], k.a[2] + 0.3]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], c);
    else Y.kutu('boya', k.a, k.b, c, 63);
  }
  zeminSus(Y, P3, r);
  // süs eşyaları (çarpışmasız, küçük): kuyunun dibinde kova ve testiler
  if (harman) { esya('kova', 58, -30, 0, 1, 0.6); esya('kova', -58, 30, 0, 1, 3.7); esya('testi', 56, 34, 0, 1.25, 1.1); esya('testi', -56, -34, 0, 1.25, 4.2); esya('saksi', 64, 22, 0, 1.2, 0.2); esya('saksi', -64, -22, 0, 1.2, 3.3); }
  return Y;
}
// Işık hesabı (arac/isik.mjs) için: yalnız geometri, örnek noktaları ve engeller.
export function dunyaYigini(harita, R) { return yiginKur(harita, R, () => {}); }

const ZEMIN = { 'Çarşı': ['kaldirim', 'kum', [0.6, 0.82]], 'Burç': ['cakil', 'kum', [0.3, 0.56]], 'Han': ['kaldirim', 'cakil', [0.74, 0.92]], 'Dam': ['kaldirim', 'cakil', [0.46, 0.64]] };   // arenanın iki zemin dokusu ve karışım eşiği
export const ISIK_IMZA = 0x3149594d, ISIK_BASLIK = 24;   // dosya: imza, örnek sayısı, özet (üçü de 32 bit), ölçek, açık gök parlaklığı (32 bit kayan), sonra örnek başına 3 bayt (karekök kodlu)
// D: dokular.  G: gürültü dokusu.  M: yüklenmiş modeller { fici, ... } (THREE.Object3D).  isik: pişmiş ışık dosyası (ArrayBuffer) ya da null.
export function dunyaKur(harita, R, D, G, M, isik) {
  const grup = new THREE.Group(), malAl = malzemeler(D, G), harman = harita.ad === 'Harman', [za, zb, ze] = ZEMIN[harita.ad] || ['cakil', 'kum', [0.4, 0.68]];
  const zm = pisir(zeminMalzemesi(D, G, D[za], D[zb], harman ? D.kaldirim : null, [0, 0, 215], ze), harman ? 'zeminC' : 'zemin');   // üç katmanlı zeminin gölgelendiricisi ayrıdır: anahtarı da ayrı
  const esya = (ad, x, y, z, olc, aci) => { const model = M && M[ad]; if (!model) return; const f = model.clone(); f.scale.setScalar(39.37 * olc); f.rotation.set(Math.PI / 2, aci, 0); f.position.set(x, y, z); f.traverse(q => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } }); grup.add(f); };
  const Y = yiginKur(harita, R, esya);
  // Pişmiş ışık dosyası bu geometriye aitse kullanılır; değilse (harita değişti, dosya eski) düz ortam ışığına dönülür.
  let veri = null;
  if (isik && isik.byteLength === ISIK_BASLIK + Y.os.length * 3) { const b = new DataView(isik); if (b.getUint32(0, true) === ISIK_IMZA && b.getUint32(4, true) === Y.os.length && b.getUint32(8, true) === Y.ozet()) { veri = new Uint8Array(isik, ISIK_BASLIK); ISIK.olcek.value = b.getFloat32(12, true) * DOLAYLI; ISIK.acik.value = b.getFloat32(16, true) * DOLAYLI; } }
  if (!veri) { ISIK.olcek.value = 2.6 * DOLAYLI; ISIK.acik.value = 2.2 * DOLAYLI; }
  grup.userData.isik = !!veri; grup.userData.ornek = Y.os.length; grup.userData.engel = Y.engel;   // engel: çarpışma kutularından taşan parçalar (evlerin üst katları, saçaklar): sisin güneş payı için
  for (const ag of Y.aglar(ad => (ad === 'zemin' ? zm : malAl(ad)), veri)) grup.add(ag);
  // arka plan (duvarların ötesi): pişmiş ışığı yoktur; açık gök ışığının biraz altında, hafif mavi bir değer alır
  { const k = c => Math.round(255 * Math.sqrt(Math.min(1, ISIK.acik.value * 0.8 * c / ISIK.olcek.value))); arkaPlan(grup, Y.P3, malAl, veri ? [k(0.93), k(1), k(1.12)] : [255, 255, 255]); }
  grup.updateMatrixWorld(true);
  return grup;
}
