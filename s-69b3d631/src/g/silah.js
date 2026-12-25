// Meydan: eldeki silah (birinci şahıs). Silah modeli, kollar, hareketler. Ayrı bir sahnede, ayrı kamerayla çizilir.
// Görüş uzayı W: x ileri, y sol, z yukarı; başlangıç noktası göz; birim oyun birimi. (three.js kamera uzayına "kok" çevirir.)
import * as THREE from 'three';
import { TANIMLAR, silahKur, malzemeYap } from './silah_model.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DER = Math.PI / 180, METRE = 39.37;
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4();
const BIR = new THREE.Vector3(1, 1, 1);

// ---------- kol dokusu: ten dokusundan yalnız ışık-gölge ayrıntısı alınır; renk köşe renginden gelir (kol yeni ve eldiven) ----------
function kolDokusu(resim) {
  const w = resim.width, h = resim.height, t = document.createElement('canvas'); t.width = w; t.height = h;
  const c = t.getContext('2d', { willReadFrequently: true }); c.drawImage(resim, 0, 0);
  const d = c.getImageData(0, 0, w, h), p = d.data, N = w * h, dolu = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2] <= 40) continue;
    dolu[i] = 1; const k = Math.min(255, 255 * (0.42 + 0.62 * (p[i * 4] * 0.5 + p[i * 4 + 1] * 0.35 + p[i * 4 + 2] * 0.15) / 160)); p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = k;
  }
  for (let tur = 0; tur < 8; tur++) {   // ada kenarları dışa taşırılır (küçük boyutlu kopyalarda koyu dikiş olmasın)
    const yeni = [];
    for (let i = 0; i < N; i++) { if (dolu[i]) continue; const x = i % w; let k = -1; if (x > 0 && dolu[i - 1]) k = i - 1; else if (x < w - 1 && dolu[i + 1]) k = i + 1; else if (i >= w && dolu[i - w]) k = i - w; else if (i < N - w && dolu[i + w]) k = i + w; if (k >= 0) yeni.push(i, k); }
    for (let j = 0; j < yeni.length; j += 2) { const i = yeni[j], k = yeni[j + 1]; p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = p[k * 4]; dolu[i] = 1; }
  }
  for (let i = 0; i < N; i++) if (!dolu[i]) p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = 150;
  c.putImageData(d, 0, 0);
  const doku = new THREE.CanvasTexture(t); doku.colorSpace = THREE.SRGBColorSpace; doku.anisotropy = 4; return doku;
}

// ---------- kollar: iskelet her karede tutuş noktalarına göre yerleştirilir ----------
const PARMAK = ['index', 'middle', 'ring', 'pinky'];
class Kollar {
  constructor(gltf, resim, ust) {
    this.kok = gltf.scene; this.kok.updateMatrixWorld(true);
    const B = this.B = {}; this.kok.traverse(o => { if (o.name) B[o.name] = o; if (o.isSkinnedMesh) this.ag = o; });
    const yer = ad => V().setFromMatrixPosition(B[ad].matrixWorld), don = ad => { const q = Q(); B[ad].matrixWorld.decompose(V(), q, V()); return q; };
    this.olcek = V(); B.forearmR.matrixWorld.decompose(V(), Q(), this.olcek);   // kemiklerin kök uzayındaki ölçeği (model 0,1 ölçekli bir kökün altında)
    this.yan = {};
    for (const X of ['R', 'L']) {
      const k = this.yan[X] = { X }, sag = X === 'R';
      k.kontrol = B['hand' + X + 'control']; k.C0 = yer('hand' + X + 'control'); k.qC0 = don('hand' + X + 'control'); k.W0 = yer('hand' + X);
      const I = yer('f_index01' + X), M = yer('f_middle01' + X), P = yer('f_pinky01' + X);
      const f0 = M.clone().sub(k.W0).normalize(), s0 = I.clone().sub(P); s0.addScaledVector(f0, -s0.dot(f0)).normalize(); const n0 = f0.clone().cross(s0);
      k.B0t = M4().makeBasis(f0, s0, n0).transpose(); k.arka0 = sag ? n0.clone() : n0.clone().negate(); k.s0 = s0;
      k.G0 = k.W0.clone().addScaledVector(M.clone().sub(k.W0), 0.62).addScaledVector(k.arka0, -0.016);   // avuç içindeki tutuş noktası
      k.kontrolUstTers = M4().copy(k.kontrol.parent.matrixWorld).invert();
      k.onKol = B['forearm' + X]; k.E0 = yer('forearm' + X); k.qF0 = don('forearm' + X); const uc = yer('forearm' + X + '_end'); k.L = uc.distanceTo(k.E0); k.d0 = uc.sub(k.E0).normalize();
      k.ustKol = B['upper_arm' + X]; k.U0 = yer('upper_arm' + X); k.qU0 = don('upper_arm' + X); k.Lu = k.E0.distanceTo(k.U0); k.du0 = k.E0.clone().sub(k.U0).normalize();
      k.ustKolUstTers = M4().copy(k.ustKol.parent.matrixWorld).invert();
      k.parmak = [];
      for (const ad of PARMAK) for (let i = 1; i <= 3; i++) {
        const b = B['f_' + ad + '0' + i + X], cocuk = i < 3 ? yer('f_' + ad + '0' + (i + 1) + X) : yer('f_' + ad + '03' + X + '_end'), yon = cocuk.sub(yer(b.name)).normalize();
        k.parmak.push({ b, q0: b.quaternion.clone(), eksen: k.arka0.clone().cross(yon).normalize().applyQuaternion(don(b.name).invert()) });
      }
      k.bas = [];
      for (let i = 1; i <= 3; i++) {
        const b = B['thumb0' + i + X], ters = don(b.name).invert();
        k.bas.push({ b, q0: b.quaternion.clone(), buk: k.arka0.clone().multiplyScalar(sag ? -1 : 1).applyQuaternion(ters), karsi: f0.clone().multiplyScalar(sag ? -1 : 1).applyQuaternion(ters) });
      }
    }
    this.kok.scale.setScalar(METRE); ust.add(this.kok);
    this.malzeme = new THREE.MeshStandardMaterial({ map: kolDokusu(resim.image), roughness: 0.84, metalness: 0, envMapIntensity: 0.6, vertexColors: true }); this.ag.material = this.malzeme; this.ag.frustumCulled = false; this.takim = -1;
    // köşe başına "el payı": el ve parmak kemiklerine bağlı ağırlık toplamı (bilekte eldiven ile kol yeni ayrılır)
    const geo = this.ag.geometry, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, elMi = this.ag.skeleton.bones.map(b => /^(hand|palm|f_|thumb)/.test(b.name));
    this.elPay = new Float32Array(si.count);
    for (let i = 0; i < si.count; i++) { let t = 0; for (let j = 0; j < 4; j++) if (elMi[si.getComponent(i, j)]) t += sw.getComponent(i, j); const x = Math.min(1, Math.max(0, (t - 0.3) / 0.4)); this.elPay[i] = x * x * (3 - 2 * x); }
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(si.count * 3), 3));
    this.g = { f: V(), s: V(), n: V(), R: M4(), Bt: M4(), qR: Q(), q: Q(), q2: Q(), C: V(), W: V(), E: V(), U: V(), d: V(), v: V(), v2: V(), m: M4(), mu: M4(), mf: M4(), t: M4() };
  }
  takimVer(takim) {
    if (takim === this.takim) return; this.takim = takim;
    const kol = new THREE.Color().setRGB(...(takim ? [0.5, 0.46, 0.3] : [0.2, 0.27, 0.42]), THREE.SRGBColorSpace), eldiven = new THREE.Color().setRGB(0.15, 0.15, 0.165, THREE.SRGBColorSpace), r = this.ag.geometry.attributes.color;
    for (let i = 0; i < r.count; i++) { const e = this.elPay[i]; r.setXYZ(i, kol.r + (eldiven.r - kol.r) * e, kol.g + (eldiven.g - kol.g) * e, kol.b + (eldiven.b - kol.b) * e); }
    r.needsUpdate = true;
  }
  // p: avuç noktası, f: parmak yönü (bilekten parmak köklerine), a: avucun baktığı yön (hepsi W uzayında, birim: oyun birimi). dirsek, omuz: yaklaşık yerler.
  yerlestir(X, h, dirsek, omuz) {
    const k = this.yan[X], g = this.g, sag = X === 'R', p = h.p, f = h.f, a = h.a;
    g.f.copy(f).normalize(); g.n.copy(a).normalize(); if (sag) g.n.negate(); g.s.crossVectors(g.n, g.f).normalize(); g.n.crossVectors(g.f, g.s);
    g.Bt.makeBasis(g.f, g.s, g.n); g.R.multiplyMatrices(g.Bt, k.B0t); g.qR.setFromRotationMatrix(g.R);
    // el: tutuş noktası hedefe gelecek biçimde
    g.C.copy(k.C0).sub(k.G0).applyQuaternion(g.qR).addScaledVector(p, 1 / METRE);
    g.q.multiplyQuaternions(g.qR, k.qC0); g.m.compose(g.C, g.q, this.olcek); k.kontrol.matrix.multiplyMatrices(k.kontrolUstTers, g.m); k.kontrol.matrix.decompose(k.kontrol.position, k.kontrol.quaternion, k.kontrol.scale);
    g.W.copy(k.W0).sub(k.C0).applyQuaternion(g.qR).add(g.C);                                  // bilek
    // ön kol: dirsekten bileğe; elin dönüşünün bir kısmını alır
    g.E.copy(dirsek).multiplyScalar(1 / METRE).sub(g.W).normalize().multiplyScalar(k.L).add(g.W);
    g.d.copy(g.W).sub(g.E).normalize(); g.q.setFromUnitVectors(k.d0, g.d);
    g.v.copy(k.s0).applyQuaternion(g.q); g.v.addScaledVector(g.d, -g.v.dot(g.d)); g.v2.copy(g.s).addScaledVector(g.d, -g.s.dot(g.d));
    const aci = Math.atan2(g.d.dot(g.U.crossVectors(g.v, g.v2)), g.v.dot(g.v2));
    g.q2.setFromAxisAngle(g.d, aci * 0.6); g.q.premultiply(g.q2).multiply(k.qF0); g.mf.compose(g.E, g.q, this.olcek);
    // üst kol (ekranın dışında kalır)
    g.U.copy(omuz).multiplyScalar(1 / METRE).sub(g.E).normalize().multiplyScalar(k.Lu).add(g.E);
    g.v.copy(g.E).sub(g.U).normalize(); g.q.setFromUnitVectors(k.du0, g.v).multiply(k.qU0); g.mu.compose(g.U, g.q, this.olcek);
    k.ustKol.matrix.multiplyMatrices(k.ustKolUstTers, g.mu); k.ustKol.matrix.decompose(k.ustKol.position, k.ustKol.quaternion, k.ustKol.scale);
    g.t.copy(g.mu).invert(); k.onKol.matrix.multiplyMatrices(g.t, g.mf); k.onKol.matrix.decompose(k.onKol.position, k.onKol.quaternion, k.onKol.scale);
    // parmaklar: [işaret, orta, yüzük, serçe] × üç boğum (derece), baş parmak: [karşılama, b1, b2, b3]
    for (let i = 0; i < 12; i++) { const b = k.parmak[i], ac = h.pr[(i / 3) | 0][i % 3] * DER; g.q.setFromAxisAngle(b.eksen, ac); b.b.quaternion.copy(b.q0).multiply(g.q); }
    for (let i = 0; i < 3; i++) { const b = k.bas[i]; b.b.quaternion.copy(b.q0); if (i === 0) { g.q.setFromAxisAngle(b.karsi, h.b[0] * DER); b.b.quaternion.multiply(g.q); } g.q.setFromAxisAngle(b.buk, h.b[i + 1] * DER); b.b.quaternion.multiply(g.q); }
  }
}

// Tutuş biçimleri (silah uzayında yönler). f: bilekten parmak köklerine, a: avucun baktığı yön; p: dört parmağın boğum açıları, b: baş parmak.
const P4 = (a, b, c) => [[a - 2, b - 2, c], [a, b, c], [a + 2, b + 2, c + 1], [a + 4, b + 2, c + 1]];
const TUTUS = {
  kabza: { f: [0.95, -0.14, 0.29], a: [0.15, 0.98, 0.1], p: [[28, 52, 18], [72, 88, 45], [74, 90, 46], [76, 90, 46]], b: [30, 12, 8, 8] },
  kundak: { f: [0.25, -0.9, 0.35], a: [0, -0.25, 0.97], p: P4(56, 70, 32), b: [-20, 0, 10, 10] },
  tutamak: { f: [0.9, 0.2, 0.3], a: [0.1, -0.98, 0], p: P4(72, 88, 45), b: [30, 15, 10, 10] },
  sarma: { f: [0.9, -0.25, 0.3], a: [-0.1, -0.99, 0.05], p: P4(64, 82, 40), b: [22, 5, 5, 5] },
  yumruk: { f: [0, 0, -1], a: [0, 1, 0], p: P4(78, 92, 50), b: [40, 25, 18, 12] },
  sarjorYan: { f: [0.5, -0.45, 0.74], a: [-0.1, -0.98, 0.15], p: P4(48, 60, 28), b: [20, 10, 5, 5] },
  sarjorAlt: { f: [0.3, -0.85, 0.42], a: [0, -0.2, 0.98], p: P4(50, 62, 30), b: [15, 10, 5, 5] },
  kurmaUst: { f: [-0.1, -0.95, 0.3], a: [0.8, 0, -0.6], p: P4(62, 74, 34), b: [10, 5, 5, 5] },
  kurmaSag: { f: [0.1, -0.9, 0.42], a: [-0.75, 0, 0.66], p: P4(60, 72, 32), b: [10, 5, 5, 5] },
  kurmaSol: { f: [0.1, -0.2, 0.97], a: [-0.2, -0.97, 0.1], p: P4(60, 72, 32), b: [10, 5, 5, 5] },
  kizak: { f: [0.15, -0.95, -0.25], a: [0, 0.2, -0.98], p: P4(60, 74, 34), b: [25, 10, 5, 5] },
  topuz: { f: [0.85, -0.1, 0.5], a: [0.2, 0.85, 0.5], p: P4(58, 70, 32), b: [20, 10, 5, 5] },
  bos: { f: [0.6, -0.5, 0.6], a: [0, -0.6, 0.8], p: P4(25, 30, 15), b: [5, 0, 0, 0] }
};
const yum = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const ara = (t, a, b) => yum((t - a) / (b - a));                              // a..b arasında 0 → 1
const gd = (t, a, b, c, d) => ara(t, a, b) * (1 - ara(t, c, d));              // 0 → 1 → 0
const hedefYeni = () => ({ p: V(), f: V(), a: V(), pr: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], b: [0, 0, 0, 0] });
function hedefYaz(h, ad, nokta, m) {
  const t = TUTUS[ad]; h.p.fromArray(nokta).applyMatrix4(m); h.f.fromArray(t.f).transformDirection(m); h.a.fromArray(t.a).transformDirection(m);
  for (let i = 0; i < 4; i++) { for (let j = 0; j < 3; j++) h.pr[i][j] = t.p[i][j]; h.b[i] = t.b[i]; }
  return h;
}
function hedefKar(h, k, w) {   // h ← h ile k arası (w = 1 ise k)
  if (w <= 0) return h;
  h.p.lerp(k.p, w); h.f.lerp(k.f, w).normalize(); h.a.lerp(k.a, w).normalize();
  for (let i = 0; i < 4; i++) { for (let j = 0; j < 3; j++) h.pr[i][j] += (k.pr[i][j] - h.pr[i][j]) * w; h.b[i] += (k.b[i] - h.b[i]) * w; }
  return h;
}
// Atış başına görünen geri tepme (birim) ve namlu kalkışı (derece), namlu alevi boyu.
const TEPKI = [{ geri: 0.95, kalk: 1.1, alev: 5.2 }, { geri: 1.5, kalk: 5.2, alev: 4.2 }, { geri: 2.4, kalk: 3.4, alev: 7 }, { geri: 0.6, kalk: 0.8, alev: 3.8 }, { geri: 0.75, kalk: 0.85, alev: 4.6 }, { geri: 0.7, kalk: 2.6, alev: 1.1 }, { geri: 0, kalk: 0, alev: 0 }];

function alevDokusu() {
  const t = document.createElement('canvas'); t.width = t.height = 128; const c = t.getContext('2d');
  let g = c.createRadialGradient(64, 64, 0, 64, 64, 62); g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.18, 'rgba(255,214,130,0.95)'); g.addColorStop(0.5, 'rgba(255,140,40,0.35)'); g.addColorStop(1, 'rgba(255,90,10,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; c.save(); c.translate(64, 64); c.rotate(a); g = c.createLinearGradient(0, 0, 62, 0); g.addColorStop(0, 'rgba(255,240,200,0.9)'); g.addColorStop(1, 'rgba(255,120,20,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, -7); c.lineTo(62, 0); c.lineTo(0, 7); c.fill(); c.restore(); }
  const d = new THREE.CanvasTexture(t); d.colorSpace = THREE.SRGBColorSpace; return d;
}

// el: { no, takim, cek: 0..1 (1 = çekildi), doldur: 0..1 (0 = doldurmuyor), hiz: yatay hız, yerde, comel: 0..1, dusey: düşey hız,
//       durbun: 0..1 (0,6 üstünde model gizlenir), tepme: [yaw, pitch] derece: kameranın göstermediği geri tepme (silah bu kadar döner) }
export class Silahlar {
  constructor(elSahne, kolGltf, kolResim) {
    this.M = malzemeYap();
    this.kok = new THREE.Group(); this.kok.matrixAutoUpdate = false;
    this.kok.matrix.makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)); elSahne.add(this.kok);
    this.salla = new THREE.Group(); this.kok.add(this.salla);            // göz çevresinde döner (geri tepme, bakış gecikmesi)
    this.tutucu = new THREE.Group(); this.salla.add(this.tutucu);        // silahın duruşu ve hareketleri
    this.model = TANIMLAR.map(t => silahKur(t(), this.M));
    for (const m of this.model) { m.grup.visible = false; this.tutucu.add(m.grup); }
    // Rakibin elindeki silahların birleştirilmiş geometrisi burada, modeller durağan duruştayken kurulur
    // (ilk kullanımda kurulsaydı ve o an aynı silah dolduruluyorsa, yerinden oynamış parçalar kalıcı olurdu).
    this.dunyaGeo = []; for (let no = 0; no < this.model.length; no++) this.dunyaModeli(no);
    this.kollar = new Kollar(kolGltf, kolResim, this.kok);
    this.alev = new THREE.Sprite(new THREE.SpriteMaterial({ map: alevDokusu(), color: new THREE.Color(2.6, 2.0, 1.3), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })); this.alev.visible = false; this.tutucu.add(this.alev);
    this.isik = new THREE.PointLight(0xffc880, 0, 90, 1.6); this.tutucu.add(this.isik);
    const kg = new THREE.CylinderGeometry(0.16, 0.16, 1, 8); kg.rotateZ(Math.PI / 2);
    this.kovanlar = []; for (let i = 0; i < 10; i++) { const k = new THREE.Mesh(kg, this.M.pirinc); k.visible = false; k.frustumCulled = false; this.kok.add(k); this.kovanlar.push({ ag: k, v: V(), w: V(), t: 9 }); }
    this.no = -1; this.deneme = null; this.mW = M4(); this.mP = M4();
    this.d = { zaman: 0, bobFaz: 0, bob: 0, sx: 0, sy: 0, yaw: null, pitch: 0, geri: 0, kalk: 0, yan: 0, don: 0, inis: 0, hava: 0, yerde: true, dusey: 0, sonAtis: 9, bicakT: 9, sapla: false, bos: 9, alevT: 0, kovanSira: 0, kovanBekle: -1 };
    this.g = { sag: hedefYeni(), sol: hedefYeni(), k: hedefYeni(), dirsek: V(), omuz: V(), v: V(), v2: V() };
  }
  // Uzaktan görünen oyuncunun elindeki silah: aynı geometri ve malzemelerle bir kopya.
  // Rakibin elindeki silah: parçaları oynamaz, o yüzden malzeme başına tek ağda birleştirilir (kişi başına 9 çizim yerine 3-4).
  // Geometri silah başına bir kez kurulur, bütün kişiler paylaşır.
  dunyaModeli(no) {
    const m = this.model[no]; if (!m) return null;
    if (!this.dunyaGeo) this.dunyaGeo = [];
    if (!this.dunyaGeo[no]) {
      const kok = m.grup, ters = new THREE.Matrix4(), yerel = new THREE.Matrix4(), kume = new Map();
      kok.updateMatrixWorld(true); ters.copy(kok.matrixWorld).invert();
      kok.traverse(q => {
        if (!q.isMesh || !q.geometry) return;
        for (let p = q; p && p !== kok; p = p.parent) if (!p.visible) return;   // yalnız doldurma sırasında görünen yedek parçalar alınmaz
        let g = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry.clone();
        for (const ad of Object.keys(g.attributes)) if (ad !== 'position' && ad !== 'normal' && ad !== 'uv') g.deleteAttribute(ad);
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        if (!g.attributes.normal) g.computeVertexNormals();
        yerel.multiplyMatrices(ters, q.matrixWorld); g.applyMatrix4(yerel);
        if (yerel.determinant() < 0) { const P = g.attributes; for (const a of [P.position, P.normal, P.uv]) for (let i = 0; i + 2 < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) { const x = a.getComponent(i + 1, k); a.setComponent(i + 1, k, a.getComponent(i + 2, k)); a.setComponent(i + 2, k, x); } }   // aynalanmış parça: üçgen yönü düzeltilir
        const L = kume.get(q.material) || []; L.push(g); kume.set(q.material, L);
      });
      this.dunyaGeo[no] = [...kume].map(([mat, L]) => ({ mat, geo: L.length > 1 ? mergeGeometries(L, false) : L[0] }));
    }
    const g = new THREE.Group(); g.userData.namlu = m.tanim.namlu.slice(); g.userData.onEl = m.tanim.sol ? m.tanim.sol.p.slice() : null;
    for (const { mat, geo } of this.dunyaGeo[no]) { const ag = new THREE.Mesh(geo, mat); ag.castShadow = true; ag.receiveShadow = true; g.add(ag); }
    return g;
  }
  // ---- olaylar (yerel oyuncu) ----
  ates(no) {
    const D = this.d, T = TEPKI[no] || TEPKI[0], tn = this.model[no] && this.model[no].tanim; if (!tn) return;
    D.geri = Math.min(3.2, D.geri + T.geri); D.kalk = Math.min(9, D.kalk + T.kalk); D.yan += (Math.random() - 0.5) * T.kalk * 0.5; D.don += (Math.random() - 0.5) * T.kalk * 1.2; D.sonAtis = 0;
    if (T.alev > 0) { D.alevT = 0.045; const b = T.alev * (0.85 + Math.random() * 0.3); this.alev.scale.set(b, b, 1); this.alev.material.rotation = Math.random() * 6.283; this.alev.position.fromArray(tn.namlu); this.alev.position.x += b * 0.22; this.isik.position.fromArray(tn.namlu); }
    if (tn.kovan) { if (tn.tur === 'nisanci') D.kovanBekle = 0.52; else this.kovanAt(tn); }
  }
  kovanAt(tn) {
    const D = this.d, k = this.kovanlar[D.kovanSira++ % this.kovanlar.length], buyuk = tn.tur === 'nisanci' ? 1.9 : tn.tur === 'tufek' ? 1.5 : 0.8;
    k.ag.visible = true; k.ag.scale.set(buyuk, tn.tur === 'tabanca' || tn.tur === 'hafif' ? 1.15 : 1, tn.tur === 'tabanca' || tn.tur === 'hafif' ? 1.15 : 1); k.ag.position.fromArray(tn.kovan).applyMatrix4(this.mW);
    k.v.set(-8 + Math.random() * 14, -(48 + Math.random() * 26), 34 + Math.random() * 24); k.w.set(Math.random() * 30 - 15, Math.random() * 30 - 15, Math.random() * 30 - 15); k.t = 0; k.ag.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  }
  bicakVur(sapla) { this.d.bicakT = 0; this.d.sapla = !!sapla; }
  bos() { this.d.bos = 0; }
  // Namlunun dünyadaki yeri: ekranda namlu ucunun göründüğü noktadan, dünya kamerasının önünde "uzak" kadar ilerideki nokta.
  namluDunya(kamera, elKamera, uzak = 34) {
    if (this.no < 0) return null;
    const v = this.g.v.fromArray(this.model[this.no].tanim.namlu).applyMatrix4(this.mW).applyMatrix4(this.kok.matrix).applyMatrix4(elKamera.projectionMatrix), t = Math.tan(kamera.fov * DER / 2);
    v.set(v.x * t * kamera.aspect, v.y * t, -1).multiplyScalar(uzak).applyMatrix4(kamera.matrixWorld);
    return [v.x, v.y, v.z];
  }
  guncelle(el, dt, kamera, elKamera, cz) {
    const D = this.d, G = this.g, no = el && el.no >= 0 && !((el.durbun || 0) > 0.6) ? el.no : -1;
    D.zaman += dt; D.sonAtis += dt; D.bicakT += dt; D.bos += dt;
    if (no !== this.no) { if (this.no >= 0) this.model[this.no].grup.visible = false; this.no = no; if (no >= 0) this.model[no].grup.visible = true; D.geri = D.kalk = D.yan = D.don = 0; }
    this.kollar.kok.visible = no >= 0; this.alev.visible = false; this.isik.intensity = 0;
    for (const k of this.kovanlar) { if (k.t > 0.75) { k.ag.visible = false; continue; } k.t += dt; k.v.z -= 420 * dt; k.ag.position.addScaledVector(k.v, dt); k.ag.rotation.x += k.w.x * dt; k.ag.rotation.y += k.w.y * dt; k.ag.rotation.z += k.w.z * dt; }
    if (no < 0) return;
    const md = this.model[no], tn = md.tanim, dr = tn.durus, cek = el.cek === undefined ? 1 : el.cek, dol = el.doldur || 0, tur = tn.tur;
    this.kollar.takimVer(el.takim ? 1 : 0);
    // ---- genel hareketler ----
    const hizPay = el.yerde === false ? 0 : Math.min(1, (el.hiz || 0) / 250);
    D.bob += (hizPay - D.bob) * (1 - Math.exp(-dt * 9)); if (hizPay > 0.04) D.bobFaz += dt * 6.411;
    const bobY = Math.sin(D.bobFaz) * 0.3 * D.bob, bobZ = Math.sin(D.bobFaz * 2) * 0.13 * D.bob - 0.42 * D.bob;
    if (cz && D.yaw !== null && dt > 0) { let dy = cz.yaw - D.yaw; dy -= 360 * Math.round(dy / 360); const hx = Math.max(-1.7, Math.min(1.7, dy / dt * 0.005)), hy = Math.max(-1.4, Math.min(1.4, (cz.pitch - D.pitch) / dt * 0.005)), k = 1 - Math.exp(-dt * 11); D.sx += (hx - D.sx) * k; D.sy += (hy - D.sy) * k; }
    if (cz) { D.yaw = cz.yaw; D.pitch = cz.pitch; }
    const us = Math.exp(-dt * 18), us2 = Math.exp(-dt * 13); D.geri *= us; D.kalk *= us2; D.yan *= us2; D.don *= us2;
    if (el.yerde !== false && !D.yerde && D.dusey < -120) D.inis = Math.min(1, -D.dusey / 520);
    D.yerde = el.yerde !== false; D.dusey = el.dusey || 0; D.inis *= Math.exp(-dt * 7); D.hava += ((D.yerde ? 0 : 1) - D.hava) * (1 - Math.exp(-dt * 8));
    const comel = el.comel || 0, nefes = Math.sin(D.zaman * 1.4);
    // ---- çekme ----
    const hizli = tur === 'tabanca' || tur === 'bicak', kalkis = 1 - ara(cek, 0, hizli ? 0.34 : 0.42);
    // ---- silaha özel: doldurma, kurma, sürgü, bıçak ----
    let roll = 0, pitch = 0, yaw = 0, ox = 0, oy = 0, oz = 0, sarjor = 0, sarjorGizli = false, surgu = 0, surguDon = 0, solSarjor = 0, solKurma = 0, solAsagi = 0, sagKurma = 0;
    if (dol > 0 && tur !== 'bicak') {
      const t = dol;
      if (tur === 'tufek' || tur === 'hafif') {
        const egik = gd(t, 0, 0.12, 0.84, 1); roll = 22 * egik; pitch = 11 * egik; yaw = 7 * egik; oy = 1.7 * egik; oz = 1.5 * egik;
        solSarjor = gd(t, 0.02, 0.13, 0.6, 0.7); sarjor = gd(t, 0.17, 0.3, 0.44, 0.585); sarjorGizli = t > 0.31 && t < 0.43;
        oz += 0.35 * gd(t, 0.575, 0.6, 0.61, 0.68);
        solKurma = gd(t, 0.62, 0.73, 0.86, 0.97); surgu = gd(t, 0.74, 0.81, 0.83, 0.86); roll += (tn.kurma && tn.kurma.tur === 'kurmaSag' ? -46 : 4) * gd(t, 0.64, 0.74, 0.86, 0.96);
      } else if (tur === 'tabanca') {
        const egik = gd(t, 0, 0.12, 0.8, 1); roll = 30 * egik; pitch = 20 * egik; yaw = 8 * egik; oy = 1.8 * egik; oz = 3.6 * egik; ox = -1.0 * egik;
        solAsagi = gd(t, 0.03, 0.14, 0.3, 0.4); sarjor = t < 0.3 ? ara(t, 0.1, 0.24) * 1.6 : 1 - ara(t, 0.3, 0.52); sarjorGizli = t > 0.23 && t < 0.31; solSarjor = t > 0.28 ? gd(t, 0.28, 0.32, 0.56, 0.64) : 0;
        surgu = gd(t, 0.02, 0.06, 0.7, 0.725); oz += 0.4 * gd(t, 0.515, 0.54, 0.55, 0.62); pitch += 5 * gd(t, 0.7, 0.72, 0.73, 0.8);
      } else if (tur === 'nisanci') {
        const egik = gd(t, 0, 0.1, 0.88, 1); roll = 16 * egik; pitch = 8 * egik; yaw = 5 * egik; oy = 1.2 * egik; oz = 1.0 * egik;
        solSarjor = gd(t, 0.02, 0.11, 0.48, 0.57); sarjor = gd(t, 0.14, 0.24, 0.36, 0.47); sarjorGizli = t > 0.25 && t < 0.35; oz += 0.3 * gd(t, 0.46, 0.48, 0.49, 0.55);
        const u = (t - 0.56) / 0.36; if (u > 0 && u < 1) { sagKurma = gd(u, 0, 0.22, 0.8, 1); const c = (u - 0.22) / 0.56; surguDon = gd(c, 0, 0.2, 0.8, 1); surgu = gd(c, 0.2, 0.46, 0.56, 0.8); }
      }
    } else if (tur === 'nisanci' && D.sonAtis < 1.25 && cek >= 1) {
      const u = (D.sonAtis - 0.16) / 0.95; if (u > 0 && u < 1) { sagKurma = gd(u, 0, 0.22, 0.8, 1); const c = (u - 0.22) / 0.56; surguDon = gd(c, 0, 0.2, 0.8, 1); surgu = gd(c, 0.2, 0.46, 0.56, 0.8); roll -= 6 * sagKurma; }
      if (D.kovanBekle > 0 && D.sonAtis >= D.kovanBekle) { D.kovanBekle = -1; this.kovanAt(tn); }
    } else if (cek < 1 && (tur === 'tufek' || tur === 'hafif')) {
      solKurma = gd(cek, 0.44, 0.58, 0.8, 0.95); surgu = gd(cek, 0.6, 0.7, 0.72, 0.76); roll += (tn.kurma && tn.kurma.tur === 'kurmaSag' ? -30 : 4) * gd(cek, 0.46, 0.58, 0.8, 0.94);
    } else if (cek < 1 && tur === 'nisanci') {
      const u = (cek - 0.42) / 0.55; if (u > 0 && u < 1) { sagKurma = gd(u, 0, 0.22, 0.8, 1); const c = (u - 0.22) / 0.56; surguDon = gd(c, 0, 0.2, 0.8, 1); surgu = gd(c, 0.2, 0.46, 0.56, 0.8); }
    }
    if (tur !== 'bicak' && tur !== 'nisanci' && D.sonAtis < 0.07 && !(dol > 0)) surgu = Math.max(surgu, gd(D.sonAtis, 0, 0.018, 0.03, 0.07) * (tur === 'tabanca' ? 1 : 0.8));   // atışta sürgü gidip gelir
    if (tur === 'bicak') {
      const t = D.bicakT;
      if (D.sapla && t < 0.75) { const a = gd(t, 0, 0.13, 0.3, 0.62); ox += 9 * a; oz += 2.2 * a; oy += 2.6 * a; pitch -= 34 * a; yaw += 10 * a; ox -= 2.2 * gd(t, 0, 0.05, 0.06, 0.13); }
      else if (!D.sapla && t < 0.45) { const a = ara(t, 0, 0.2), geriDon = 1 - ara(t, 0.24, 0.45), b = a * geriDon, kurulma = gd(t, 0, 0.05, 0.06, 0.12); oy += (6.5 * a - 1.5 * kurulma) * geriDon; oz += (-1.4 * a + 0.8 * kurulma) * geriDon; ox += 3.2 * Math.sin(a * Math.PI) * geriDon; yaw += 42 * b - 12 * kurulma; roll += -55 * b; pitch -= 14 * b; }
    }
    if (md.parca.sarjor) { const s = md.parca.sarjor, y = tn.sarjorYon, ev = tn.eksen.sarjor, yol = 9.5 * sarjor; s.position.set(ev[0] + y[0] * yol, ev[1] + y[1] * yol, ev[2] + y[2] * yol); s.rotation.y = -0.16 * Math.min(1, sarjor * 3); s.visible = !sarjorGizli; s.updateMatrix(); }
    if (md.parca.surgu) { const s = md.parca.surgu, ev = tn.eksen.surgu; s.position.set(ev[0] - tn.surguYol * surgu, ev[1], ev[2]); s.rotation.x = -surguDon * 1.1; s.updateMatrix(); }
    // ---- duruş ----
    const T = this.tutucu, S = this.salla, tp = el.tepme || SIFIR;
    S.rotation.set(0, -(tp[1] + D.sy * 0.6) * DER, (tp[0] - D.sx * 0.7) * DER, 'ZYX'); S.updateMatrix();
    T.position.set(dr.p[0] - D.geri + ox - kalkis * 3 - comel * 0.4 + nefes * 0.03, dr.p[1] + bobY + D.sx * 0.12 + oy + D.yan * 0.03, dr.p[2] + bobZ + oz - kalkis * 11 - D.inis * 1.7 + D.hava * 0.4 + comel * 0.25 - D.sy * 0.1 + Math.sin(D.zaman * 0.9) * 0.035);
    T.rotation.set((dr.roll || 0) * DER + (roll + D.don + kalkis * 16 + comel * 2.5 + bobY * 1.6) * DER, -(dr.pitch + pitch + D.kalk * (hizli ? 1 : 0.55) - kalkis * 40 - D.inis * 3.5 + D.hava * 1.6 + nefes * 0.12) * DER, (dr.yaw + yaw + D.yan - bobY * 0.9) * DER, 'ZYX'); T.updateMatrix();
    this.mW.multiplyMatrices(S.matrix, T.matrix);
    if (D.alevT > 0) { D.alevT -= dt; this.alev.visible = true; this.isik.intensity = 2600; }
    // ---- eller ----
    const sagTut = tn.sag.tur || 'kabza';
    hedefYaz(G.sag, sagTut, tn.sag.p, this.mW);
    if (sagKurma > 0 && tn.kurma) { this.mP.multiplyMatrices(this.mW, md.parca.surgu.matrix); const e = tn.eksen.surgu, q = tn.kurma.p; hedefKar(G.sag, hedefYaz(G.k, tn.kurma.tur, [q[0] - e[0], q[1] - e[1], q[2] - e[2]], this.mP), sagKurma); }
    if (tur === 'bicak' && D.bos < 0) G.sag.p.z -= 0;
    this.kollar.yerlestir('R', G.sag, G.dirsek.set(-4 + ox * 0.3, -10.5, -18), G.omuz.set(-15, -9, -9));
    if (tn.sol) {
      hedefYaz(G.sol, tn.sol.tur, tn.sol.p, this.mW);
      if (solSarjor > 0 && tn.sarjorTut) { this.mP.multiplyMatrices(this.mW, md.parca.sarjor.matrix); const e = tn.eksen.sarjor, q = tn.sarjorTut.p; hedefKar(G.sol, hedefYaz(G.k, tn.sarjorTut.tur, [q[0] - e[0], q[1] - e[1], q[2] - e[2]], this.mP), solSarjor); }
      if (solKurma > 0 && tn.kurma && tn.kurma.el !== 'R') { this.mP.multiplyMatrices(this.mW, md.parca.surgu.matrix); const e = tn.eksen.surgu, q = tn.kurma.p; hedefKar(G.sol, hedefYaz(G.k, tn.kurma.tur, [q[0] - e[0], q[1] - e[1], q[2] - e[2]], this.mP), solKurma); }
      if (solAsagi > 0) { hedefYaz(G.k, 'bos', [6, 6, -16], KIMLIK); hedefKar(G.sol, G.k, solAsagi); }
    } else hedefYaz(G.sol, 'bos', [2, 12, -26], KIMLIK);
    this.kollar.yerlestir('L', G.sol, G.dirsek.set(-2, 9.5, -19), G.omuz.set(-15, 8, -10));
    if (this.deneme) { const q = this.deneme, c = p => [-p[1], p[2], -p[0]]; elKamera.up.set(0, 1, 0); elKamera.position.set(...c(q.poz)); elKamera.lookAt(...c(q.hedef)); if (q.fov) { elKamera.fov = q.fov; elKamera.updateProjectionMatrix(); } this.denemeVardi = true; }
    else if (this.denemeVardi) { this.denemeVardi = false; elKamera.position.set(0, 0, 0); elKamera.quaternion.identity(); elKamera.fov = 62; elKamera.updateProjectionMatrix(); }
  }
}
const SIFIR = [0, 0], KIMLIK = new THREE.Matrix4();
