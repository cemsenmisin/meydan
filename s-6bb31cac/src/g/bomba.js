// Meydan: uçan bombalar ve sis bulutu. Sis, hacmin içinden ışın yürütülerek çizilir: yoğunluğu ve boyu benzetimle aynı değerlerden gelir (bomba.js: sisBoy, sisYogun),
// adım sayısı grafik ayarına bağlı değildir; iki oyuncu da aynı sisi görür.
//
// Örtme: ekranın dört örnekli derinliği okunamadığı için ışının nerede biteceği iki yerden bulunur: buluta değen çarpışma kutularıyla kesişim (kesin hesap)
// ve oyuncuların ayrı çizilmiş derinliği (cizim.js, kisiDerinlik). Görüntü işlemeli yolda sahnenin kendi derinlik dokusu verilir.
//
// Doğrudan yolda ışın yürütme ana çizimden önce, en çok SIS_NOKTA noktalık ayrı bir hedefe yapılır (hazirla); ana çizimden sonra bulutun yüzeyine serilir (ser).
// Bulutun önündeki cisimlerin kenarı yine ekranın tam çözünürlüğündeki derinlik sınamasıyla kesilir.
import * as THREE from 'three';

const KUTU_N = 16, SIS_N = 4, SINIR = 1.2, KURE = 1.27, GUR_N = 48, SIS_NOKTA = 1.9e6;
const V = () => new THREE.Vector3();
// p noktasından g yönüne giden ışın, listedeki parçalardan birine değiyor mu? (parça: eksenlere paralel { a, b } ya da döndürülmüş { m, h, E })
function kapali(L, p, g) {
  for (const q of L) {
    let t0 = 0, t1 = 4000;
    for (let e = 0; e < 3 && t0 <= t1; e++) {
      let o, d, lo, hi;
      if (q.a) { o = p[e]; d = g[e]; lo = q.a[e]; hi = q.b[e]; } else { const E = q.E[e]; o = (p[0] - q.m[0]) * E[0] + (p[1] - q.m[1]) * E[1] + (p[2] - q.m[2]) * E[2]; d = g[0] * E[0] + g[1] * E[1] + g[2] * E[2]; hi = q.h[e]; lo = -hi; }
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) t1 = -1; continue; }
      const x = (lo - o) / d, y = (hi - o) / d; t0 = Math.max(t0, Math.min(x, y)); t1 = Math.min(t1, Math.max(x, y));
    }
    if (t0 <= t1) return true;
  }
  return false;
}

// Yinelenen üç boyutlu gürültü (0..1): ters Worley (kabarık, karnabahar gibi), iki sıklıkta.
function gurultu3() {
  let s = 90210; const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const N = GUR_N, d = new Float32Array(N * N * N);
  for (const [n, pay] of [[4, 0.62], [9, 0.38]]) {
    const nok = new Float32Array(n * n * n * 3); for (let i = 0; i < nok.length; i++) nok[i] = r();
    for (let z = 0, q = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, q++) {
      const X = x / N * n, Y = y / N * n, Z = z / N * n, xi = Math.floor(X), yi = Math.floor(Y), zi = Math.floor(Z); let en = 9;
      for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const i = (((zi + c + n) % n) * n + (yi + b + n) % n) * n + (xi + a + n) % n, dx = xi + a + nok[i * 3] - X, dy = yi + b + nok[i * 3 + 1] - Y, dz = zi + c + nok[i * 3 + 2] - Z, u = dx * dx + dy * dy + dz * dz; if (u < en) en = u;
      }
      d[q] += pay * (1 - Math.min(1, Math.sqrt(en)));
    }
  }
  let mn = 9, mx = -9; for (const x of d) { if (x < mn) mn = x; if (x > mx) mx = x; }
  const b = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) b[i] = Math.round((d[i] - mn) / (mx - mn) * 255);
  const t = new THREE.Data3DTexture(b, N, N, N); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const KOSE = 'varying vec3 vYer; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vYer = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const PARCA = `
precision highp sampler3D;
uniform sampler3D tGur; uniform sampler2D tDer; uniform vec2 uBoy, uYU; uniform float uDer, uGun, sY, sT; uniform vec3 uIleri, uGunes, sM, sR; uniform vec3 kA[${KUTU_N}]; uniform vec3 kB[${KUTU_N}]; uniform int kS;
varying vec3 vYer;
float gur(vec3 p) { vec3 u = p * 0.0072 + vec3(0.013, 0.009, -0.021) * sT; return texture(tGur, u).r * 0.68 + texture(tGur, u * 2.9 + vec3(0.37, 0.11, 0.03) * (1.0 + sT * 0.05)).r * 0.32; }
float yogun(vec3 p) {   // 0..1; çekirdek dolu, kabuk gürültüyle oyulur
  vec3 q = (p - sM) / sR; float ic = 1.0 - length(q); if (ic < ${(1 - SINIR).toFixed(2)}) return 0.0; if (ic > 0.36) return 1.0;
  return smoothstep(0.0, 0.2, ic + (gur(p) - 0.46) * 0.5);
}
void main() {
  vec3 g = cameraPosition, d = normalize(vYer - g) + 1e-6, o = (g - sM) / sR, e = d / sR;
  float A = dot(e, e), B = dot(o, e), C = dot(o, o) - ${(SINIR * SINIR).toFixed(4)}, k = B * B - A * C; if (k <= 0.0) discard;
  k = sqrt(k); float t0 = max(0.0, (-B - k) / A), t1 = (-B + k) / A; vec3 id = 1.0 / d;
  for (int i = 0; i < ${KUTU_N}; i++) { if (i >= kS) break; vec3 a = (kA[i] - g) * id, b = (kB[i] - g) * id, mn = min(a, b), mx = max(a, b); float u = max(max(mn.x, mn.y), mn.z), v = min(min(mx.x, mx.y), mx.z); if (u > 0.0 && u <= v) t1 = min(t1, u); }
  if (uDer > 0.5) { float z = texture(tDer, gl_FragCoord.xy / uBoy).r; t1 = min(t1, (uYU.x * uYU.y) / (uYU.y - (uYU.y - uYU.x) * z) / max(0.05, dot(d, uIleri))); }
  if (t1 <= t0) discard;
  float ad = max(11.0, (t1 - t0) / 28.0), t = t0 + ad * (0.1 + 0.8 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))), T = 1.0, top = 0.0; vec3 po = vec3(0.0);
  for (int i = 0; i < 32; i++) {
    if (t >= t1) break;
    vec3 p = g + d * t; float y = yogun(p);
    if (y > 0.004) { float a = 1.0 - exp(-y * sY * SOGURMA * min(ad, t1 - t + ad * 0.5)), w = T * a; po += p * w; top += w; T *= 1.0 - a; if (T < 0.02) { T = 0.0; break; } }
    t += ad;
  }
  float al = 1.0 - T; if (al < 0.004) discard;
  po /= top;
  // Işık: ışının sisle buluştuğu ortalama yerden güneşe doğru ne kadar sis var; üstte gök, altta yer payı.
  vec3 n = (po - sM) / sR; float y1 = yogun(po + uGunes * 20.0), y2 = yogun(po + uGunes * 54.0), isik = exp(-1.5 * y1 - 1.0 * y2) * uGun, ust = clamp(n.z * 0.55 + 0.5, 0.0, 1.0), pu = gur(po * 1.7 + 40.0);
  vec3 renk = vec3(1.02, 0.95, 0.84) * isik + mix(vec3(0.34, 0.33, 0.32), vec3(0.52, 0.56, 0.63), ust) * (0.66 + 0.62 * pu);
  gl_FragColor = vec4(renk, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * al, al);
}`;

// Görüntü işlemeli yolda sis sahneyle ton eğrisinden ÖNCE karışır, burada sonra. Eğri içbükey olduğu için aynı saydamlık burada daha seyrek görünürdü. Eşitlenen şey rakibin
// seçilebilirliğidir: koyu giysi ile açık zemin (SIS_KOYU, SIS_ACIK) arasındaki farkın öbür yolda ne kadarı kalıyorsa burada da o kadarı kalır (sis her ayarda aynı kapatsın).
const SIS_KOYU = 0.05, SIS_ACIK = 0.3;
const SERME = `
uniform sampler2D tSis; uniform vec2 uBoy; varying vec3 vYer;
vec3 ekran(vec3 c) {
#if defined( TONE_MAPPING )
  c = toneMapping(c);
#endif
  return linearToOutputTexel(vec4(c, 1.0)).rgb;
}
void main() {
  vec4 s = texture(tSis, gl_FragCoord.xy / uBoy); if (s.a < 0.004) discard;
  vec3 c = s.rgb / s.a, koyu = vec3(${SIS_KOYU.toFixed(3)}), acik = vec3(${SIS_ACIK.toFixed(3)}), bir = vec3(1.0);
  float kalan = dot(ekran(mix(acik, c, s.a)) - ekran(mix(koyu, c, s.a)), bir) / dot(ekran(acik) - ekran(koyu), bir), a = clamp(1.0 - kalan, s.a, 1.0);
  gl_FragColor = vec4(ekran(c) * a, a);
}`;
const ONCE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };   // renk saydamlıkla önceden çarpılmış

export class Bombalar {
  constructor(anaSahne, silahlar) {
    this.silahlar = silahlar; this.grup = new THREE.Group(); anaSahne.add(this.grup);
    this.havuz = new Map(); this.durum = new WeakMap();
    // ---- sis: ayrı sahne (dünyadan sonra, eldeki silahtan önce çizilir) ----
    this.sahne = new THREE.Scene(); this.sahne2 = new THREE.Scene();
    const dis = new THREE.SphereGeometry(KURE, 28, 18), ic = dis.clone(), ix = ic.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; }   // ic: üçgenleri ters (göz bulutun içindeyken görünür); tek gölgelendirici yeter
    this.dis = dis; this.ic = ic; this.ortak = { tGur: { value: gurultu3() }, tDer: { value: null }, uBoy: { value: new THREE.Vector2(1, 1) }, uYU: { value: new THREE.Vector2(2, 9000) }, uDer: { value: 0 }, uIleri: { value: V() }, uGunes: { value: V().set(0, 0, 1) } };
    this.sisler = [];
    for (let i = 0; i < SIS_N; i++) {
      const u = Object.assign({ sM: { value: V() }, sR: { value: V().set(1, 1, 1) }, sY: { value: 0 }, sT: { value: 0 }, uGun: { value: 1 }, kS: { value: 0 }, kA: { value: Array.from({ length: KUTU_N }, V) }, kB: { value: Array.from({ length: KUTU_N }, V) } }, this.ortak);
      const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: KOSE, fragmentShader: PARCA.replace('SOGURMA', window.BOMBA.SIS.sogurma.toFixed(4)), ...ONCE });
      const u2 = { tSis: { value: null }, uBoy: { value: new THREE.Vector2(1, 1) } }, ag = new THREE.Mesh(dis, m), ag2 = new THREE.Mesh(dis, new THREE.ShaderMaterial({ uniforms: u2, vertexShader: KOSE, fragmentShader: SERME, ...ONCE }));
      for (const x of [ag, ag2]) { x.frustumCulled = false; x.visible = false; } this.sahne.add(ag); this.sahne2.add(ag2); this.sisler.push({ ag, ag2, u, u2, kim: null, hedef: null });
    }
    this.dumanVar = false; this.isin = 2;   // isin: açılışta birkaç kare görünmez bir bulut çizilir ki gölgelendirici oyunun ortasında derlenmesin
  }
  temizle() { for (const L of this.havuz.values()) for (const g of L) g.visible = false; for (const s of this.sisler) { s.ag.visible = false; s.kim = null; } this.dumanVar = false; }

  // Uçan bombalar: rakibin elindeki silahla aynı birleştirilmiş model; havada döner, yerde yan yatar.
  _al(no, sira) { let L = this.havuz.get(no); if (!L) this.havuz.set(no, L = []); if (!L[sira]) { const g = this.silahlar.dunyaModeli(no); g.scale.setScalar(1.12); for (const m of g.children) m.position.set(0, 0, 0); this.grup.add(g); L[sira] = g; } return L[sira]; }
  ucanlar(W, alfa, dt) {
    for (const L of this.havuz.values()) for (const g of L) g.visible = false;
    if (!W) return; const say = {};
    for (const c of W.cisim) {
      const n = say[c.silah] || 0, g = this._al(c.silah, n), a = this.g1 || (this.g1 = V()), e = this.g2 || (this.g2 = V()), q = this.q1 || (this.q1 = new THREE.Quaternion());
      say[c.silah] = n + 1; let d = this.durum.get(c); if (!d) this.durum.set(c, d = { don: new THREE.Quaternion().setFromAxisAngle(a.set(1, 0, 0), 0.6), z: 2 });
      const hiz = Math.hypot(c.v[0], c.v[1], c.v[2]);
      if (!c.durdu && hiz > 1) { e.set(-c.v[1], c.v[0], 0); if (e.lengthSq() < 1) e.set(1, 0, 0); d.don.premultiply(q.setFromAxisAngle(e.normalize(), Math.min(0.5, hiz * dt * 0.022))); d.z += (2 - d.z) * (1 - Math.exp(-dt * 12)); }
      if (c.durdu || hiz < 60) { a.set(0, 0, 1).applyQuaternion(d.don); e.set(a.x, a.y, 0); if (e.lengthSq() < 1e-4) e.set(1, 0, 0); q.setFromUnitVectors(a, e.normalize()); d.don.slerp(q.multiply(d.don), 1 - Math.exp(-dt * 14)); d.z += (1.25 - d.z) * (1 - Math.exp(-dt * 14)); }
      g.position.set(c.q[0] + (c.p[0] - c.q[0]) * alfa, c.q[1] + (c.p[1] - c.q[1]) * alfa, c.q[2] + (c.p[2] - c.q[2]) * alfa + d.z); g.quaternion.copy(d.don); g.visible = true;
    }
  }

  // Antrenmanda son atışın yolu: nokta dizisi (son nokta büyük). L: konumlar ya da null. Noktalar uzaklaştıkça büyür ki ekranda seçilsin.
  yol(L, kamera) {
    if (!L) { if (this.nok) this.nok.visible = false; return; }
    if (!this.nok) { this.nok = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0x19d9ff, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }), 160); this.nok.frustumCulled = false; this.nok.castShadow = this.nok.receiveShadow = false; this.grup.add(this.nok); }
    this.nok.visible = true;
    const m = this.m1 || (this.m1 = new THREE.Matrix4()), g = kamera.position, n = Math.min(160, L.length); for (let i = 0; i < n; i++) { const k = Math.min(9, 0.5 + 0.0055 * Math.hypot(L[i][0] - g.x, L[i][1] - g.y, L[i][2] - g.z)) * (i === n - 1 ? 2.2 : 1); m.makeScale(k, k, k).setPosition(L[i][0], L[i][1], L[i][2]); this.nok.setMatrixAt(i, m); }
    this.nok.count = n; this.nok.instanceMatrix.needsUpdate = true;
  }

  // Sis bulutları: benzetimdeki listeden. kutular: haritanın çarpışma kutuları.
  sis(W, kamera, kutular, gunesYonu, engel) {
    const B = window.BOMBA, S = window.SIM; let var1 = false; this.ortak.uGunes.value.copy(gunesYonu);
    const L = W && B ? W.duman : [];
    for (const s of this.sisler) if (s.kim && L.indexOf(s.kim) < 0) { s.kim = null; s.ag.visible = false; }
    for (let j = Math.max(0, L.length - SIS_N); j < L.length; j++) {
      const d = L[j]; let s = this.sisler.find(x => x.kim === d);
      if (!s) { s = this.sisler.find(x => !x.kim); if (!s) continue; s.kim = d; this._kur(s, d, kutular, S, B, gunesYonu, engel || []); }
      const boy = B.sisBoy(d), y = B.sisYogun(d), r = B.SIS.yaricap * boy, h = B.SIS.yuksek * boy, u = s.u;
      if (y < 0.004) { s.ag.visible = false; continue; }
      u.sM.value.set(d.p[0], d.p[1], d.p[2] + B.SIS.orta); u.sR.value.set(r, r, h); u.sY.value = y; u.sT.value = d.t;
      this._yerlestir(s, kamera, u.sM.value, r, h); var1 = true;
    }
    if (!var1 && this.isin > 0) { const s = this.sisler[0]; this.isin--; s.u.sM.value.copy(kamera.position); s.u.sR.value.set(40, 40, 40); s.u.sY.value = 0; s.u.kS.value = 0; this._yerlestir(s, kamera, s.u.sM.value, 40, 40); var1 = true; if (!this.isin) this.isinBit = true; }
    else if (this.isinBit) { this.isinBit = false; for (const s of this.sisler) if (!s.kim) s.ag.visible = false; }
    this.dumanVar = var1;
  }
  _yerlestir(s, kamera, m, r, h) {
    const k = kamera.position, x = (k.x - m.x) / (r * KURE + 8), y = (k.y - m.y) / (r * KURE + 8), z = (k.z - m.z) / (h * KURE + 8), ic = x * x + y * y + z * z < 1;
    s.ag.visible = true; s.ag.geometry = ic ? this.ic : this.dis; s.icte = ic; s.ag.position.copy(m); s.ag.scale.set(r, r, h); s.ag.renderOrder = -m.distanceTo(k); s.ag.updateMatrixWorld();
    s.ag2.geometry = s.ag.geometry; s.ag2.position.copy(m); s.ag2.scale.copy(s.ag.scale); s.ag2.renderOrder = s.ag.renderOrder; s.ag2.material.depthTest = !ic;
  }
  _kur(s, d, kutular, S, B, gun, engel) {   // buluta değen kutular (en çok 16; çoksa en çok örtüşenler) ve bulutun güneş görme payı: bir kez hesaplanır
    const r = B.SIS.yaricap * SINIR, h = B.SIS.yuksek * SINIR, a = [d.p[0] - r, d.p[1] - r, d.p[2] + B.SIS.orta - h], b = [d.p[0] + r, d.p[1] + r, d.p[2] + B.SIS.orta + h], L = [];
    for (const k of kutular) { let v = 1; for (let i = 0; i < 3; i++) v *= Math.min(b[i], k.b[i]) - Math.max(a[i], k.a[i]) > 0 ? Math.min(b[i], k.b[i]) - Math.max(a[i], k.a[i]) : 0; if (v > 0) L.push([v, k]); }
    L.sort((x, y) => y[0] - x[0]); const n = s.u.kS.value = Math.min(KUTU_N, L.length); for (let i = 0; i < n; i++) { s.u.kA.value[i].fromArray(L[i][1].a); s.u.kB.value[i].fromArray(L[i][1].b); }
    s.kutuFazla = Math.max(0, L.length - KUTU_N);
    let ac = 0, top = 0; const o = { t: 0, i: -1, n: [0, 0, 0] }, g = [gun.x, gun.y, gun.z];
    for (const [x, y, z] of [[0, 0, 60], [0, 0, 130], [80, 0, 80], [-80, 0, 80], [0, 80, 80], [0, -80, 80]]) { const p = [d.p[0] + x, d.p[1] + y, d.p[2] + z]; S.isin(kutular, p, g, o); top++; if (!(o.t < 4000) && !kapali(engel, p, g)) ac++; }
    s.u.uGun.value = 0.12 + 0.88 * ac / top;
  }
  // Doğrudan yol, 1. adım (ana çizimden önce): her bulut kendi hedefine yürütülür. derinlikCiz(w, h): oyuncuların derinliğini aynı boyda çizer, dokusunu döndürür (yakında oyuncu yoksa null).
  hazirla(R, kamera, derinlikCiz, w, h) {
    const k = Math.min(1, Math.sqrt(SIS_NOKTA / (w * h))), olcek = k > 0.9 ? 1 : k, a = Math.ceil(w * olcek), b = Math.ceil(h * olcek), renk = R.getClearColor(this.eskiRenk || (this.eskiRenk = new THREE.Color())), alfa = R.getClearAlpha();
    this._derinlik(derinlikCiz(a, b), kamera, a, b); const acik = this.sisler.filter(s => s.ag.visible);
    R.setClearColor(0x000000, 0); R.autoClear = true;
    for (const s of acik) {
      if (!s.hedef) s.hedef = new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); else if (s.hedef.width !== a || s.hedef.height !== b) s.hedef.setSize(a, b);
      for (const q of acik) q.ag.visible = q === s; s.ag.material.depthTest = false; R.setRenderTarget(s.hedef); R.render(this.sahne, kamera); s.u2.tSis.value = s.hedef.texture; s.u2.uBoy.value.set(w, h);
    }
    for (const s of this.sisler) { const v = acik.includes(s); s.ag.visible = v; s.ag2.visible = v; }
    R.setRenderTarget(null); R.setClearColor(renk, alfa);
  }
  ser(R, kamera) { R.render(this.sahne2, kamera); }   // 2. adım (ana çizimden sonra)
  _derinlik(doku, kamera, w, h) { const o = this.ortak; o.tDer.value = doku; o.uDer.value = doku ? 1 : 0; o.uBoy.value.set(w, h); o.uYU.value.set(kamera.near, kamera.far); kamera.getWorldDirection(o.uIleri.value); }
  // Görüntü işlemeli yol: sisi tam çözünürlükte çizer. derinlik: örtme için derinlik dokusu (yoksa null), zTest: hedefin kendi derinliğiyle sınansın mı (göz bulutun içindeyken hiçbir zaman).
  ciz(R, kamera, derinlik, zTest, w, h) {
    this._derinlik(derinlik, kamera, w, h);
    for (const s of this.sisler) if (s.ag.visible) s.ag.material.depthTest = zTest && !s.icte;
    R.render(this.sahne, kamera);
  }
}
