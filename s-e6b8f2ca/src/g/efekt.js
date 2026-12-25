// Meydan: kısa ömürlü görsel efektler. Mermi izi, çarpma tozu ve kıvılcımı, mermi deliği, karşıdaki oyuncunun namlu alevi.
// Hepsi sabit boyutlu havuzlardan çalışır; oyun sırasında bellek ayrılmaz. "grup" ortam gölgesi (AO) geçişinde gizlenir.
import * as THREE from 'three';

const IZ_N = 24, PARCA_N = 256, DELIK_N = 192, ALEV_N = 4, IZ_HIZ = 15000, IZ_BOY = 320;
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
function alevDokusu() {
  return tuval(128, (c, n) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 62); g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.2, 'rgba(255,210,120,0.9)'); g.addColorStop(0.55, 'rgba(255,130,40,0.3)'); g.addColorStop(1, 'rgba(255,90,10,0)');
    c.fillStyle = g; c.fillRect(0, 0, n, n); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { c.save(); c.translate(64, 64); c.rotate(i * 1.047 + 0.2); g = c.createLinearGradient(0, 0, 62, 0); g.addColorStop(0, 'rgba(255,235,190,0.85)'); g.addColorStop(1, 'rgba(255,120,20,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, -6); c.lineTo(62, 0); c.lineTo(0, 6); c.fill(); c.restore(); }
  });
}

export class Efektler {
  constructor(sahne) {
    this.grup = new THREE.Group(); sahne.add(this.grup);
    this.g = { a: V(), b: V(), c: V(), d: V(), e: V() };
    // ---- mermi izleri: kameraya dönük ince şeritler ----
    const ig = new THREE.BufferGeometry(), idx = [], uv = [];
    this.izKonum = new Float32Array(IZ_N * 12); this.izGuc = new Float32Array(IZ_N * 4);
    for (let i = 0; i < IZ_N; i++) { const o = i * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); uv.push(0, 0, 0, 1, 1, 0, 1, 1); }
    ig.setIndex(idx); ig.setAttribute('position', new THREE.BufferAttribute(this.izKonum, 3).setUsage(THREE.DynamicDrawUsage)); ig.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    ig.setAttribute('guc', new THREE.BufferAttribute(this.izGuc, 1).setUsage(THREE.DynamicDrawUsage));
    this.izAg = new THREE.Mesh(ig, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float guc; varying vec2 vUv; varying float vGuc; void main() { vUv = uv; vGuc = guc; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; varying float vGuc; void main() { float k = 1.0 - abs(vUv.y * 2.0 - 1.0); k *= k; float u = smoothstep(0.0, 0.55, vUv.x) * (1.0 - smoothstep(0.93, 1.0, vUv.x)); gl_FragColor = vec4(vec3(2.6, 2.1, 1.25) * (k * u * vGuc), 1.0); }'
    }));
    this.izAg.frustumCulled = false; this.grup.add(this.izAg);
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
    this.pAg = new THREE.Points(pg, this.pMalzeme); this.pAg.frustumCulled = false; this.grup.add(this.pAg);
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
    // ---- karşıdaki namlu alevi ve atış ışığı ----
    const ad = alevDokusu();
    this.alevler = []; for (let i = 0; i < ALEV_N; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ad, color: new THREE.Color(2.4, 1.9, 1.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.visible = false; this.grup.add(s); this.alevler.push({ s, t: 9 }); }
    this.alevSira = 0;
    this.isik = new THREE.PointLight(0xffc27a, 0, 520, 2); sahne.add(this.isik); this.isikT = 9;
  }
  temizle() {
    for (const z of this.izler) z.canli = false; for (const q of this.parca) q.t = 1;
    this.dKonum.fill(0); this.dAg.geometry.attributes.position.needsUpdate = true; this.dSira = 0;
    for (const a of this.alevler) { a.t = 9; a.s.visible = false; } this.isik.intensity = 0; this.isikT = 9;
  }
  // a: namlu ucu, b: merminin vardığı yer. guc: parlaklık (0..1).
  iz(a, b, guc = 1) {
    const z = this.izler[this.izSira++ % IZ_N]; z.a.fromArray(a); z.y.fromArray(b).sub(z.a); z.uz = z.y.length(); if (z.uz < 90) { z.canli = false; return; }
    z.y.multiplyScalar(1 / z.uz); z.yol = 46; z.canli = true; z.guc = guc;
  }
  _parca(p, vx, vy, vz, omur, b0, b1, r, g, b, a, ek, cekim, fren) {
    const q = this.parca[this.pSira++ % PARCA_N]; q.p.copy(p); q.v.set(vx, vy, vz); q.t = 0; q.omur = omur; q.b0 = b0; q.b1 = b1; q.r = r; q.g = g; q.b = b; q.a = a; q.ek = ek; q.cekim = cekim; q.fren = fren;
  }
  // p: çarpma noktası, n: yüzey normali (bedende null), tur: 'duvar' | 'beden' | 'kafa' | 'bicak'
  vurus(p, n, tur = 'duvar') {
    const G = this.g, R = Math.random, P = G.a.fromArray(p), N = n ? G.b.fromArray(n) : G.b.set(0, 0, 1);
    if (tur === 'duvar' || tur === 'bicak') {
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
  delik(p, n) {
    const G = this.g, N = G.b.fromArray(n), T = G.c, B = G.d, P = G.e.fromArray(p).addScaledVector(N, 0.07), r = 1.5 + Math.random() * 0.5, ac = Math.random() * 6.283;
    T.set(0, 0, 1); if (Math.abs(N.z) > 0.9) T.set(1, 0, 0); T.cross(N).normalize(); B.crossVectors(N, T);
    const c = Math.cos(ac) * r, s = Math.sin(ac) * r, tx = T.x * c + B.x * s, ty = T.y * c + B.y * s, tz = T.z * c + B.z * s, bx = B.x * c - T.x * s, by = B.y * c - T.y * s, bz = B.z * c - T.z * s;
    const d = this.dKonum, o = (this.dSira++ % DELIK_N) * 12;
    d[o] = P.x - tx - bx; d[o + 1] = P.y - ty - by; d[o + 2] = P.z - tz - bz; d[o + 3] = P.x + tx - bx; d[o + 4] = P.y + ty - by; d[o + 5] = P.z + tz - bz;
    d[o + 6] = P.x - tx + bx; d[o + 7] = P.y - ty + by; d[o + 8] = P.z - tz + bz; d[o + 9] = P.x + tx + bx; d[o + 10] = P.y + ty + by; d[o + 11] = P.z + tz + bz;
    this.dAg.geometry.attributes.position.needsUpdate = true;
  }
  // Dünyadaki namlu alevi: p namlu ucu. yalnizIsik: kendi atışımız (alev eldeki silahta çizilir, burada yalnız çevre aydınlanır).
  alev(p, yalnizIsik) {
    if (!p) return;
    this.isik.position.fromArray(p); this.isikT = 0;
    if (yalnizIsik) return;
    const a = this.alevler[this.alevSira++ % ALEV_N], b = 15 + Math.random() * 7; a.t = 0; a.s.visible = true; a.s.position.fromArray(p); a.s.scale.set(b, b, 1); a.s.material.rotation = Math.random() * 6.283;
  }
  guncelle(dt, kamera, yukseklik) {
    const G = this.g, kp = kamera.position;
    // izler
    const k = this.izKonum, gc = this.izGuc; let iv = false;
    for (let i = 0; i < IZ_N; i++) {
      const z = this.izler[i], o = i * 12;
      if (!z.canli) { if (k[o] !== 0 || k[o + 9] !== 0) { for (let j = 0; j < 12; j++) k[o + j] = 0; iv = true; } continue; }
      z.yol += IZ_HIZ * dt; const bas = Math.min(z.yol, z.uz), kuyruk = Math.max(46, z.yol - IZ_BOY);
      if (kuyruk >= z.uz) { z.canli = false; for (let j = 0; j < 12; j++) k[o + j] = 0; iv = true; continue; }
      const A = G.a.copy(z.a).addScaledVector(z.y, kuyruk), B = G.b.copy(z.a).addScaledVector(z.y, bas), orta = G.c.addVectors(A, B).multiplyScalar(0.5), uzak = orta.distanceTo(kp);
      const yan = G.d.subVectors(kp, orta).cross(z.y); if (yan.lengthSq() < 1e-6) yan.set(0, 0, 1); yan.normalize().multiplyScalar(Math.max(0.5, uzak * 0.0011));
      k[o] = A.x - yan.x; k[o + 1] = A.y - yan.y; k[o + 2] = A.z - yan.z; k[o + 3] = A.x + yan.x; k[o + 4] = A.y + yan.y; k[o + 5] = A.z + yan.z;
      k[o + 6] = B.x - yan.x; k[o + 7] = B.y - yan.y; k[o + 8] = B.z - yan.z; k[o + 9] = B.x + yan.x; k[o + 10] = B.y + yan.y; k[o + 11] = B.z + yan.z;
      gc[i * 4] = gc[i * 4 + 1] = gc[i * 4 + 2] = gc[i * 4 + 3] = z.guc; iv = true;
    }
    if (iv) { this.izAg.geometry.attributes.position.needsUpdate = true; this.izAg.geometry.attributes.guc.needsUpdate = true; }
    // parçacıklar
    const pk = this.pKonum, pr = this.pRenk, pb = this.pBoy; let canli = 0;
    for (let i = 0; i < PARCA_N; i++) {
      const q = this.parca[i], o3 = i * 3, o4 = i * 4, o2 = i * 2;
      if (q.t >= 1) { pb[o2] = 0; pr[o4 + 3] = 0; continue; }
      q.t += dt / q.omur; if (q.t >= 1) { pb[o2] = 0; pr[o4 + 3] = 0; continue; }
      const f = Math.exp(-q.fren * dt); q.v.multiplyScalar(f); q.v.z -= q.cekim * dt; q.p.addScaledVector(q.v, dt);
      pk[o3] = q.p.x; pk[o3 + 1] = q.p.y; pk[o3 + 2] = q.p.z; pr[o4] = q.r; pr[o4 + 1] = q.g; pr[o4 + 2] = q.b; pr[o4 + 3] = q.a * (1 - q.t) * (q.ek ? 1 : Math.min(1, q.t * 12));
      pb[o2] = q.b0 + (q.b1 - q.b0) * (1 - (1 - q.t) * (1 - q.t)); pb[o2 + 1] = q.ek; canli++;
    }
    this.pAg.visible = canli > 0 || this.pCanli > 0; this.pCanli = canli;
    const ga = this.pAg.geometry.attributes; ga.position.needsUpdate = ga.renk.needsUpdate = ga.boy.needsUpdate = true;
    this.pMalzeme.uniforms.olcek.value = (yukseklik || 900) / (2 * Math.tan(kamera.fov * Math.PI / 360));
    // alev ve ışık
    for (const a of this.alevler) { if (!a.s.visible) continue; a.t += dt; if (a.t > 0.05) a.s.visible = false; else a.s.material.opacity = 1 - a.t / 0.05; }
    if (this.isikT < 0.07) { this.isikT += dt; this.isik.intensity = this.isikT < 0.07 ? 9000 * (1 - this.isikT / 0.07) : 0; } else if (this.isik.intensity) this.isik.intensity = 0;
  }
}
