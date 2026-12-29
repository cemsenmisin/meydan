// Meydan: kısa ömürlü görsel efektler. Mermi izi, çarpma tozu ve kıvılcımı, mermi deliği, karşıdaki oyuncunun namlu alevi, bomba patlaması (sis bulutunun kendisi bomba.js içindedir).
// Hepsi sabit boyutlu havuzlardan çalışır; oyun sırasında bellek ayrılmaz. "grup" ortam gölgesi (AO) geçişinde gizlenir.
// Havadaki efektler (iz, parçacık, alev) derinlik yazmaz; sis onlardan sonra serildiği için önündekileri de örterdi. Bu yüzden kamera ile arasında sis
// bulunmayanlar "onSahne"de toplanır ve sisten SONRA çizilir (onVar); sisin içinde ya da arkasında kalanlar eskisi gibi sisin altında kalır.
import * as THREE from 'three';

const IZ_N = 24, PARCA_N = 256, DELIK_N = 192, IS_N = 8, ALEV_N = 4, IZ_HIZ = 15000, IZ_BOY = 320, IZ_BOL = 6, IZ_D = IZ_N * IZ_BOL;   // IZ_BOL: her iz bu kadar dilime bölünür (sise giren izin yalnız önde kalan dilimleri görünsün)
const V = () => new THREE.Vector3();

function tuval(n, ciz) { const t = document.createElement('canvas'); t.width = t.height = n; ciz(t.getContext('2d'), n); const d = new THREE.CanvasTexture(t); d.colorSpace = THREE.SRGBColorSpace; return d; }
function delikDokusu() {   // koyu çekirdek, çevresinde düzensiz is ve ufalanmış sıva
  return tuval(64, (c, n) => {
    let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 26; i++) { const a = r() * 6.283, u = 6 + r() * 15, b = 2 + r() * 5; c.fillStyle = 'rgba(22,19,16,' + (0.1 + r() * 0.16).toFixed(2) + ')'; c.beginPath(); c.arc(32 + Math.cos(a) * u, 32 + Math.sin(a) * u, b, 0, 6.283); c.fill(); }
    let g = c.createRadialGradient(32, 32, 2, 32, 32, 20); g.addColorStop(0, 'rgba(12,10,9,0.95)'); g.addColorStop(0.35, 'rgba(20,17,14,0.8)'); g.addColorStop(0.6, 'rgba(40,34,28,0.3)'); g.addColorStop(1, 'rgba(60,52,44,0)');
    c.fillStyle = g; c.fillRect(0, 0, n, n);
    g = c.createRadialGradient(31, 31, 0, 32, 32, 7); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.7, 'rgba(4,3,3,0.95)'); g.addColorStop(1, 'rgba(10,8,7,0)'); c.fillStyle = g; c.fillRect(0, 0, n, n);
  });
}
function isDokusu() {   // patlamanın yerde bıraktığı is: ortası koyu, kenarı dağınık ışınlar
  return tuval(128, (c, n) => {
    let s = 31; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    let g = c.createRadialGradient(64, 64, 4, 64, 64, 60); g.addColorStop(0, 'rgba(12,11,10,0.78)'); g.addColorStop(0.35, 'rgba(16,14,12,0.52)'); g.addColorStop(0.7, 'rgba(24,21,18,0.18)'); g.addColorStop(1, 'rgba(30,26,22,0)'); c.fillStyle = g; c.fillRect(0, 0, n, n);
    for (let i = 0; i < 46; i++) { const a = r() * 6.283, u0 = 8 + r() * 14, u1 = u0 + 12 + r() * 26, e = 0.03 + r() * 0.07; g = c.createLinearGradient(64 + Math.cos(a) * u0, 64 + Math.sin(a) * u0, 64 + Math.cos(a) * u1, 64 + Math.sin(a) * u1); g.addColorStop(0, 'rgba(14,12,11,' + (0.2 + r() * 0.25).toFixed(2) + ')'); g.addColorStop(1, 'rgba(20,18,15,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(64 + Math.cos(a - e) * u0, 64 + Math.sin(a - e) * u0); c.lineTo(64 + Math.cos(a - e * 1.6) * u1, 64 + Math.sin(a - e * 1.6) * u1); c.lineTo(64 + Math.cos(a + e * 1.6) * u1, 64 + Math.sin(a + e * 1.6) * u1); c.lineTo(64 + Math.cos(a + e) * u0, 64 + Math.sin(a + e) * u0); c.fill(); }
  });
}
function alevDokusu() {
  return tuval(128, (c, n) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 62); g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.2, 'rgba(255,210,120,0.9)'); g.addColorStop(0.55, 'rgba(255,130,40,0.3)'); g.addColorStop(1, 'rgba(255,90,10,0)');
    c.fillStyle = g; c.fillRect(0, 0, n, n); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { c.save(); c.translate(64, 64); c.rotate(i * 1.047 + 0.2); g = c.createLinearGradient(0, 0, 62, 0); g.addColorStop(0, 'rgba(255,235,190,0.85)'); g.addColorStop(1, 'rgba(255,120,20,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, -6); c.lineTo(62, 0); c.lineTo(0, 6); c.fill(); c.restore(); }
  });
}

export class Efektler {
  constructor(sahne) {
    this.grup = new THREE.Group(); sahne.add(this.grup); this.onSahne = new THREE.Scene(); this.onVar = false; this.kam = [0, 0, 0]; this.nokta = [0, 0, 0];
    this.g = { a: V(), b: V(), c: V(), d: V(), e: V() };
    // ---- mermi izleri: kameraya dönük ince şeritler ----
    const ig = new THREE.BufferGeometry(), idx = [];
    this.izKonum = new Float32Array(IZ_D * 12); this.izGuc = new Float32Array(IZ_D * 4); this.izUv = new Float32Array(IZ_D * 8); this.izVar = 0;
    for (let i = 0; i < IZ_D; i++) { const o = i * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    ig.setIndex(idx); ig.setAttribute('position', new THREE.BufferAttribute(this.izKonum, 3).setUsage(THREE.DynamicDrawUsage)); ig.setAttribute('uv', new THREE.BufferAttribute(this.izUv, 2).setUsage(THREE.DynamicDrawUsage));
    ig.setAttribute('guc', new THREE.BufferAttribute(this.izGuc, 1).setUsage(THREE.DynamicDrawUsage));
    this.izAg = new THREE.Mesh(ig, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float guc; varying vec2 vUv; varying float vGuc; void main() { vUv = uv; vGuc = guc; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; varying float vGuc; void main() { float k = 1.0 - abs(vUv.y * 2.0 - 1.0); k *= k; float u = smoothstep(0.0, 0.55, vUv.x) * (1.0 - smoothstep(0.93, 1.0, vUv.x)); gl_FragColor = vec4(vec3(2.6, 2.1, 1.25) * (k * u * vGuc), 1.0); }'
    }));
    this.izAg.frustumCulled = false; this.grup.add(this.izAg); ig.setDrawRange(0, 0); this.izAg2 = this._ikinci(this.izAg);
    this.izler = []; for (let i = 0; i < IZ_N; i++) this.izler.push({ a: V(), y: V(), uz: 0, yol: 0, canli: false, guc: 1 });
    this.izSira = 0;
    // ---- toz, kıvılcım, kan sisi: tek nokta bulutu (önceden çarpılmış alfa: toplamalı ve örtücü parçacıklar aynı çizimde) ----
    const pg = new THREE.BufferGeometry();
    this.pKonum = new Float32Array(PARCA_N * 3); this.pRenk = new Float32Array(PARCA_N * 4); this.pBoy = new Float32Array(PARCA_N * 2);
    pg.setAttribute('position', new THREE.BufferAttribute(this.pKonum, 3).setUsage(THREE.DynamicDrawUsage)); pg.setAttribute('renk', new THREE.BufferAttribute(this.pRenk, 4).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('boy', new THREE.BufferAttribute(this.pBoy, 2).setUsage(THREE.DynamicDrawUsage));
    this.pMalzeme = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { olcek: { value: 800 } },
      vertexShader: 'attribute vec4 renk; attribute vec2 boy; uniform float olcek; varying vec4 vRenk; varying float vEk; void main() { vRenk = renk; vEk = boy.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(300.0, boy.x * olcek / max(1.0, -mv.z)); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec4 vRenk; varying float vEk; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float k = 1.0 - r; k *= mix(k, 1.0, vEk * 0.5); float a = vRenk.a * k; gl_FragColor = vec4(vRenk.rgb * a, a * (1.0 - vEk)); }'
    });
    this.pAg = new THREE.Points(pg, this.pMalzeme); this.pAg.frustumCulled = false; this.grup.add(this.pAg); this.pAg2 = this._ikinci(this.pAg); this.arkaL = new Int16Array(PARCA_N); this.onL = new Int16Array(PARCA_N);
    this.parca = []; for (let i = 0; i < PARCA_N; i++) this.parca.push({ p: V(), v: V(), t: 1, omur: 0, b0: 0, b1: 0, r: 0, g: 0, b: 0, a: 0, ek: 0, cekim: 0, fren: 0 });
    this.pSira = 0;
    // ---- mermi delikleri: yüzeye yapışık küçük dörtgenler ----
    const dg = new THREE.BufferGeometry(), di = [], duv = [];
    this.dKonum = new Float32Array(DELIK_N * 12);
    for (let i = 0; i < DELIK_N; i++) { const o = i * 4; di.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); duv.push(0, 0, 1, 0, 0, 1, 1, 1); }
    dg.setIndex(di); dg.setAttribute('position', new THREE.BufferAttribute(this.dKonum, 3).setUsage(THREE.DynamicDrawUsage)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(duv, 2));
    // Delik çarpışma yüzeyine konur; görünen yüzey (taş etek, pervaz, kepenk) ondan birkaç birim öndedir. Deliğin ekrandaki yeri değişmeden
    // derinliği bakış ışını boyunca 6 birim (evlerin öne çıkan üst katlarında, yerden 96 birimden yukarıda 13 birim) öne alınır: öndeki ince süsün arkasında kaybolmaz (6 birimden yakın duran başka bir şeyin üstüne de çizilebilir).
    const dm = new THREE.MeshBasicMaterial({ map: delikDokusu(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    dm.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  { vec4 izYakin = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - min( 0.5, ( position.z > 96.0 ? 13.0 : 6.0 ) / max( 1.0, length( mvPosition.xyz ) ) ) ), 1.0 ); gl_Position.z = izYakin.z / izYakin.w * gl_Position.w; }'); };
    this.dAg = new THREE.Mesh(dg, dm);
    this.dAg.frustumCulled = false; this.grup.add(this.dAg); this.dSira = 0;
    // patlama isi: aynı yöntem, büyük ve az sayıda
    const sg = new THREE.BufferGeometry(); this.sKonum = new Float32Array(IS_N * 12); this.sSira = 0;
    sg.setIndex(di.slice(0, IS_N * 6)); sg.setAttribute('position', new THREE.BufferAttribute(this.sKonum, 3).setUsage(THREE.DynamicDrawUsage)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(duv.slice(0, IS_N * 8), 2));
    const sm = new THREE.MeshBasicMaterial({ map: isDokusu(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); sm.onBeforeCompile = dm.onBeforeCompile;
    this.sAg = new THREE.Mesh(sg, sm); this.sAg.frustumCulled = false; this.sAg.renderOrder = -1; this.grup.add(this.sAg);
    // ---- karşıdaki namlu alevi ve atış ışığı ----
    const ad = alevDokusu();
    this.alevler = []; for (let i = 0; i < ALEV_N; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ad, color: new THREE.Color(2.4, 1.9, 1.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.visible = false; this.grup.add(s); this.alevler.push({ s, t: 9, sure: 0.05, b0: 1, b1: 1 }); }
    this.alevSira = 0;
    this.isik = new THREE.PointLight(0xffc27a, 0, 520, 2); sahne.add(this.isik); this.isikT = 9; this.isikG = 9000; this.isikS = 0.07;
  }
  // Aynı arabelleklerin ayrı bir aralığını sisten sonra çizen ikinci nesne (malzeme ortak: yeni gölgelendirici derlenmez).
  _ikinci(ag) {
    const g = new THREE.BufferGeometry(), a = ag.geometry; for (const ad of Object.keys(a.attributes)) g.setAttribute(ad, a.attributes[ad]); if (a.index) g.setIndex(a.index);
    const b = new ag.constructor(g, ag.material); b.frustumCulled = false; b.visible = false; g.setDrawRange(0, 0); this.onSahne.add(b); return b;
  }
  // Etki (yarıçapı r) sisten sonra mı çizilsin? Yalnız arkasında bir bulut varsa ve önünde, ekranda değdiği bir bulut yoksa.
  // Her şey bulutun kendi ölçüsünde hesaplanır (yarıçap = 1). t: bakış çizgisinin buluta en yakın yeri; 1 = etkinin durduğu uzaklık.
  _onde(D, x, y, z, r = 0) {
    const B = window.BOMBA, S = B.SIS, q = this.nokta, k = this.kam; q[0] = x; q[1] = y; q[2] = z; let n = 0, arkada = false;
    for (const s of D) {
      const g = B.sisYogun(s); if (g <= 0.02) continue;
      const b = B.sisBoy(s), R = S.yaricap * b, H = S.yuksek * b, ax = (k[0] - s.p[0]) / R, ay = (k[1] - s.p[1]) / R, az = (k[2] - s.p[2] - S.orta) / H, dx = (x - k[0]) / R, dy = (y - k[1]) / R, dz = (z - k[2]) / H;
      const t = -(ax * dx + ay * dy + az * dz) / (dx * dx + dy * dy + dz * dz || 1e-9);
      if (t < 1) { const u = Math.max(0, t); if (Math.hypot(ax + dx * u, ay + dy * u, az + dz * u) < 1.3 + r * u / H) return false; }   // bulut daha yakında: kenarına bile değmemeli
      else { arkada = true; if ((n += B.sisIci(s, k, q) * g) > 1.5) return false; }                                                     // bulut daha uzakta: etki içine girmemiş olmalı
    }
    return arkada;
  }
  temizle() {
    for (const z of this.izler) z.canli = false; for (const q of this.parca) q.t = 1;
    this.dKonum.fill(0); this.dAg.geometry.attributes.position.needsUpdate = true; this.dSira = 0; this.sKonum.fill(0); this.sAg.geometry.attributes.position.needsUpdate = true;
    for (const a of this.alevler) { a.t = 9; a.s.visible = false; } this.isik.intensity = 0; this.isikT = 9;
  }
  // a: namlu ucu, b: merminin vardığı yer. guc: parlaklık (0..1).
  iz(a, b, guc = 1) {
    const z = this.izler[this.izSira++ % IZ_N]; z.a.fromArray(a); z.y.fromArray(b).sub(z.a); z.uz = z.y.length(); if (z.uz < 90) { z.canli = false; return; }
    z.y.multiplyScalar(1 / z.uz); z.yol = 46; z.canli = true; z.guc = guc;
  }
  _parca(p, vx, vy, vz, omur, b0, b1, r, g, b, a, ek, cekim, fren) {
    const q = this.parca[this.pSira++ % PARCA_N]; q.p.copy(p); q.v.set(vx, vy, vz); q.t = 0; q.omur = omur; q.b0 = b0; q.b1 = b1; q.r = r; q.g = g; q.b = b; q.a = a; q.ek = ek; q.cekim = cekim; q.fren = fren; return q;
  }
  // p: çarpma noktası, n: yüzey normali (bedende null), tur: 'duvar' | 'tahta' (sandık, saman, fıçı: içinden geçen mermi) | 'beden' | 'kafa' | 'bicak'
  vurus(p, n, tur = 'duvar') {
    const G = this.g, R = Math.random, P = G.a.fromArray(p), N = n ? G.b.fromArray(n) : G.b.set(0, 0, 1);
    if (tur === 'tahta') {   // kıymık ve koyu toz; kıvılcım yok
      P.addScaledVector(N, 0.6);
      for (let i = 0; i < 4; i++) { const h = 30 + R() * 70; this._parca(P, N.x * h + (R() - 0.5) * 40, N.y * h + (R() - 0.5) * 40, N.z * h + (R() - 0.5) * 40 + 8, 0.45 + R() * 0.4, 2 + R() * 1.6, 9 + R() * 8, 0.78, 0.6, 0.4, 0.4, 0, -10, 3.2); }
      for (let i = 0; i < 6; i++) { const h = 90 + R() * 170; this._parca(P, N.x * h + (R() - 0.5) * 140, N.y * h + (R() - 0.5) * 140, N.z * h + (R() - 0.5) * 140 + 40, 0.35 + R() * 0.35, 0.65, 0.5, 0.62, 0.43, 0.25, 1, 0, 520, 0.8); }
      this.delik(p, n);
    } else if (tur === 'duvar' || tur === 'bicak') {
      P.addScaledVector(N, 0.6);
      const toz = tur === 'duvar' ? 5 : 2;
      for (let i = 0; i < toz; i++) { const h = 26 + R() * 60; this._parca(P, N.x * h + (R() - 0.5) * 34, N.y * h + (R() - 0.5) * 34, N.z * h + (R() - 0.5) * 34 + 8, 0.5 + R() * 0.45, 2.4 + R() * 2, 11 + R() * 10, 1.25, 1.13, 0.94, 0.42, 0, -14, 3.2); }
      const kiv = tur === 'duvar' ? (R() < 0.6 ? 3 : 0) : 6;
      for (let i = 0; i < kiv; i++) { const h = 120 + R() * 220; this._parca(P, N.x * h + (R() - 0.5) * 190, N.y * h + (R() - 0.5) * 190, N.z * h + (R() - 0.5) * 190, 0.1 + R() * 0.14, 0.7, 0.35, 5.5, 3.6, 1.5, 1, 1, 520, 1); }
      if (tur === 'duvar') for (let i = 0; i < 3; i++) { const h = 70 + R() * 120; this._parca(P, N.x * h + (R() - 0.5) * 110, N.y * h + (R() - 0.5) * 110, N.z * h + (R() - 0.5) * 110 + 30, 0.35 + R() * 0.3, 0.55, 0.45, 0.62, 0.56, 0.47, 1, 0, 520, 0.6); }   // kopan sıva kırıntıları
      if (tur === 'duvar') this.delik(p, n);
    } else {
      const kafa = tur === 'kafa';
      for (let i = 0; i < 6; i++) this._parca(P, (R() - 0.5) * 70, (R() - 0.5) * 70, (R() - 0.3) * 60, 0.22 + R() * 0.2, 2 + R() * 1.5, 7 + R() * 6, 0.42, 0.03, 0.025, 0.55, 0, 180, 3.5);
      if (kafa) for (let i = 0; i < 7; i++) this._parca(P, (R() - 0.5) * 300, (R() - 0.5) * 300, (R() - 0.2) * 280, 0.09 + R() * 0.12, 0.8, 0.3, 6, 5, 2.6, 1, 1, 520, 1);
    }
  }
  delik(p, n) { this._yama(this.dKonum, (this.dSira++ % DELIK_N) * 12, p, n, 1.5 + Math.random() * 0.5); this.dAg.geometry.attributes.position.needsUpdate = true; }
  is(p, n, r) { this._yama(this.sKonum, (this.sSira++ % IS_N) * 12, p, n, r); this.sAg.geometry.attributes.position.needsUpdate = true; }
  _yama(d, o, p, n, r) {   // yüzeye yapışık, rastgele dönük dörtgen
    const G = this.g, N = G.b.fromArray(n), T = G.c, B = G.d, P = G.e.fromArray(p).addScaledVector(N, 0.07), ac = Math.random() * 6.283;
    T.set(0, 0, 1); if (Math.abs(N.z) > 0.9) T.set(1, 0, 0); T.cross(N).normalize(); B.crossVectors(N, T);
    const c = Math.cos(ac) * r, s = Math.sin(ac) * r, tx = T.x * c + B.x * s, ty = T.y * c + B.y * s, tz = T.z * c + B.z * s, bx = B.x * c - T.x * s, by = B.y * c - T.y * s, bz = B.z * c - T.z * s;
    d[o] = P.x - tx - bx; d[o + 1] = P.y - ty - by; d[o + 2] = P.z - tz - bz; d[o + 3] = P.x + tx - bx; d[o + 4] = P.y + ty - by; d[o + 5] = P.z + tz - bz;
    d[o + 6] = P.x - tx + bx; d[o + 7] = P.y - ty + by; d[o + 8] = P.z - tz + bz; d[o + 9] = P.x + tx + bx; d[o + 10] = P.y + ty + by; d[o + 11] = P.z + tz + bz;
  }
  // Bomba patlaması. tur: 'parca' | 'isik' | 'duman' (yalnız tapa atışı). zemin: { p, n } hemen altındaki yüzey (yoksa null).
  patla(p, tur, zemin) {
    const P = this.g.a.fromArray(p), R = Math.random, y = () => (R() - 0.5) * 2;
    if (tur === 'duman') { for (let i = 0; i < 12; i++) this._parca(P, y() * 90, y() * 90, 20 + R() * 90, 0.6 + R() * 0.5, 7, 40 + R() * 22, 0.98, 0.98, 1, 0.5, 0, -16, 2.6); return; }
    const isik = tur === 'isik', a = this.alevler[this.alevSira++ % ALEV_N];
    a.t = 0; a.sure = isik ? 0.17 : 0.13; a.b0 = isik ? 70 : 90; a.b1 = isik ? 210 : 270; a.s.visible = true; a.s.position.copy(P); a.s.material.rotation = R() * 6.283;
    this.isik.position.copy(P); this.isik.position.z += 14; this.isikT = 0; this.isikG = isik ? 420000 : 260000; this.isikS = isik ? 0.2 : 0.22; this.isik.distance = 1500; this.isik.color.setHex(isik ? 0xf4f7ff : 0xffb468);
    if (isik) {
      for (let i = 0; i < 22; i++) this._parca(P, y() * 420, y() * 420, y() * 300 + 90, 0.12 + R() * 0.22, 1.3, 0.4, 8, 8, 8.6, 1, 1, 380, 1.5);
      for (let i = 0; i < 9; i++) this._parca(P, y() * 70, y() * 70, 10 + R() * 60, 0.9 + R() * 0.8, 6, 30 + R() * 18, 0.92, 0.93, 0.96, 0.34, 0, -22, 2);
      if (zemin) this.is(zemin.p, zemin.n, 15); return;
    }
    for (let i = 0; i < 20; i++) { const g = 0.16 + R() * 0.2; this._parca(P, y() * 330, y() * 330, 40 + R() * 300, 1.2 + R() * 1.3, 26, 104 + R() * 50, g * 1.14, g * 1.02, g * 0.9, 0.5, 0, -30, 3).t = -0.05 - R() * 0.05; }   // kara duman: alev sönerken belirir, yükselir
    for (let i = 0; i < 22; i++) { const b = i / 22 * 6.283 + R() * 0.3, h = 420 + R() * 260; this._parca(P, Math.cos(b) * h, Math.sin(b) * h, 10 + R() * 34, 0.7 + R() * 0.6, 12, 58 + R() * 26, 1.08, 0.98, 0.82, 0.3, 0, -10, 3.8); }   // yerden kalkan toz halkası
    for (let i = 0; i < 16; i++) this._parca(P, y() * 420, y() * 420, y() * 200 + 170, 0.12 + R() * 0.13, 30, 92 + R() * 40, 4.6, 2, 0.55, 0.42, 1, -40, 6);                                       // alev topu
    for (let i = 0; i < 28; i++) this._parca(P, y() * 430, y() * 430, 140 + R() * 420, 0.7 + R() * 0.7, 1.4 + R(), 1, 0.3, 0.27, 0.23, 1, 0, 700, 0.3);                                             // kopan parçalar
    for (let i = 0; i < 26; i++) this._parca(P, y() * 800, y() * 800, y() * 380 + 240, 0.2 + R() * 0.35, 1.4, 0.5, 7, 4, 1.4, 1, 1, 520, 1.2);                                                       // kıvılcım
    if (zemin) this.is(zemin.p, zemin.n, 58);
  }
  // Dünyadaki namlu alevi: p namlu ucu. yalnizIsik: kendi atışımız (alev eldeki silahta çizilir, burada yalnız çevre aydınlanır).
  alev(p, yalnizIsik) {
    if (!p) return;
    if (this.isikG === 9000 || this.isikT >= this.isikS) { this.isik.position.fromArray(p); this.isikT = 0; this.isikG = 9000; this.isikS = 0.07; this.isik.distance = 520; this.isik.color.setHex(0xffc27a); }   // süren patlama ışığını atış kesmez
    if (yalnizIsik) return;
    const a = this.alevler[this.alevSira++ % ALEV_N], b = 15 + Math.random() * 7; a.t = 0; a.sure = 0.05; a.b0 = a.b1 = b; a.s.visible = true; a.s.position.fromArray(p); a.s.scale.set(b, b, 1); a.s.material.rotation = Math.random() * 6.283;
  }
  // W: bombaların dünyası (sis bulutları) ya da null
  guncelle(dt, kamera, yukseklik, W) {
    const G = this.g, kp = kamera.position, D = W && window.BOMBA && W.duman.some(s => window.BOMBA.sisYogun(s) > 0.02) ? W.duman : null; this.kam[0] = kp.x; this.kam[1] = kp.y; this.kam[2] = kp.z;
    // izler: arkadakiler arabelleğin başından, sisin önünde kalan dilimler sonundan yazılır
    const k = this.izKonum, gc = this.izGuc, uv = this.izUv; let na = 0, no = 0;
    for (let i = 0; i < IZ_N; i++) {
      const z = this.izler[i]; if (!z.canli) continue;
      z.yol += IZ_HIZ * dt; const bas = Math.min(z.yol, z.uz), kuyruk = Math.max(46, z.yol - IZ_BOY);
      if (kuyruk >= z.uz) { z.canli = false; continue; }
      const A = G.a.copy(z.a).addScaledVector(z.y, kuyruk), B = G.b.copy(z.a).addScaledVector(z.y, bas), orta = G.c.addVectors(A, B).multiplyScalar(0.5), uzak = orta.distanceTo(kp);
      const yan = G.d.subVectors(kp, orta).cross(z.y); if (yan.lengthSq() < 1e-6) yan.set(0, 0, 1); yan.normalize().multiplyScalar(Math.max(0.5, uzak * 0.0011));
      const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z; let on0 = !!D && this._onde(D, A.x, A.y, A.z, 0);
      for (let j = 0; j < IZ_BOL; j++) {   // dilim, iki ucu da ortası da sisin önündeyse sonra çizilir
        const u0 = j / IZ_BOL, u1 = (j + 1) / IZ_BOL, um = (u0 + u1) / 2, on1 = !!D && this._onde(D, A.x + dx * u1, A.y + dy * u1, A.z + dz * u1, 0), onde = on0 && on1 && this._onde(D, A.x + dx * um, A.y + dy * um, A.z + dz * um, 0), s = onde ? IZ_D - 1 - no++ : na++, o = s * 12, v = s * 8, w = s * 4;
        for (let e = 0; e < 2; e++) { const t = e ? u1 : u0, x = A.x + dx * t, y = A.y + dy * t, h = A.z + dz * t, q = o + e * 6; k[q] = x - yan.x; k[q + 1] = y - yan.y; k[q + 2] = h - yan.z; k[q + 3] = x + yan.x; k[q + 4] = y + yan.y; k[q + 5] = h + yan.z; uv[v + e * 4] = t; uv[v + e * 4 + 1] = 0; uv[v + e * 4 + 2] = t; uv[v + e * 4 + 3] = 1; }
        gc[w] = gc[w + 1] = gc[w + 2] = gc[w + 3] = z.guc; on0 = on1;
      }
    }
    if (na || no) { const a = this.izAg.geometry.attributes; a.position.needsUpdate = a.guc.needsUpdate = a.uv.needsUpdate = true; }
    this.izAg.geometry.setDrawRange(0, na * 6); this.izAg2.geometry.setDrawRange((IZ_D - no) * 6, no * 6); this.izAg2.visible = no > 0;
    // parçacıklar
    const pk = this.pKonum, pr = this.pRenk, pb = this.pBoy, arkaL = this.arkaL, onL = this.onL; let nb = 0, nf = 0;
    for (let i = 0; i < PARCA_N; i++) {
      const q = this.parca[i]; if (q.t >= 1) continue;
      q.t += dt / q.omur; if (q.t < 0 || q.t >= 1) continue;   // t < 0: henüz başlamadı (patlamada duman, alevden sonra belirir)
      const f = Math.exp(-q.fren * dt); q.v.multiplyScalar(f); q.v.z -= q.cekim * dt; q.p.addScaledVector(q.v, dt);
      if (D && this._onde(D, q.p.x, q.p.y, q.p.z, Math.max(q.b0, q.b1) / 2)) onL[nf++] = i; else arkaL[nb++] = i;
    }
    for (let s = 0; s < nb + nf; s++) {   // önce arkadakiler, ardından sisin önünde kalanlar; iki öbekte de doğuş sırası korunur
      const q = this.parca[s < nb ? arkaL[s] : onL[s - nb]], o3 = s * 3, o4 = s * 4, o2 = s * 2;
      pk[o3] = q.p.x; pk[o3 + 1] = q.p.y; pk[o3 + 2] = q.p.z; pr[o4] = q.r; pr[o4 + 1] = q.g; pr[o4 + 2] = q.b; pr[o4 + 3] = q.a * (1 - q.t) * (q.ek ? 1 : Math.min(1, q.t * 12));
      pb[o2] = q.b0 + (q.b1 - q.b0) * (1 - (1 - q.t) * (1 - q.t)); pb[o2 + 1] = q.ek;
    }
    this.pAg.geometry.setDrawRange(0, nb); this.pAg2.geometry.setDrawRange(nb, nf); this.pAg.visible = nb > 0; this.pAg2.visible = nf > 0;
    if (nb + nf) { const ga = this.pAg.geometry.attributes; ga.position.needsUpdate = ga.renk.needsUpdate = ga.boy.needsUpdate = true; }
    this.pMalzeme.uniforms.olcek.value = (yukseklik || 900) / (2 * Math.tan(kamera.fov * Math.PI / 360));
    // alev ve ışık
    let alevOn = false;
    for (const a of this.alevler) { if (!a.s.visible) continue; const yp = a.s.position, onde = !!D && this._onde(D, yp.x, yp.y, yp.z, Math.max(a.b0, a.b1) / 2), yer = onde ? this.onSahne : this.grup; if (a.s.parent !== yer) yer.add(a.s); alevOn = alevOn || onde; a.t += dt; const u = a.t / a.sure; if (u > 1) a.s.visible = false; else { a.s.material.opacity = 1 - u; const b = a.b0 + (a.b1 - a.b0) * (1 - (1 - u) * (1 - u)); a.s.scale.set(b, b, 1); } }
    if (this.isikT < this.isikS) { this.isikT += dt; const u = 1 - this.isikT / this.isikS; this.isik.intensity = u > 0 ? this.isikG * (this.isikG === 9000 ? u : u * u) : 0; } else if (this.isik.intensity) this.isik.intensity = 0;
    this.onVar = no > 0 || nf > 0 || alevOn;
  }
}
