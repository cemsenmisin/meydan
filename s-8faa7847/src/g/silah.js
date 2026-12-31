// Meydan: eldeki silah (birinci şahıs). Silah modeli, kollar, hareketler. Ayrı bir sahnede, ayrı kamerayla çizilir.
// Görüş uzayı W: x ileri, y sol, z yukarı; başlangıç noktası göz; birim oyun birimi. (three.js kamera uzayına "kok" çevirir.)
import * as THREE from 'three';
import { TANIMLAR, silahKur, malzemeYap, kelebekDolu, BICAK_NO, KELEBEK_NO } from './silah_model.js';
import { kaplamaAl, KAP_ZAMAN } from './kaplama.js';
import { Kelebek } from './kelebek.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DER = Math.PI / 180, METRE = 39.37;
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4();
const BIR = new THREE.Vector3(1, 1, 1);

// ---------- kol dokusu: kumaş yen ve eldiven; köşelerin durağan yerinden hesaplanır, UV adalarına boyanır (fotoğraf doku kullanılmaz) ----------
const DOKU_N = 2048, TAKIM_RENK = [[36, 82, 160], [196, 60, 42]], TAKIM_YEN = [[46, 84, 134], [164, 54, 36]], IKI_PI = Math.PI * 2;
const TAB = new Float32Array(65536); { let s = 12345; for (let i = 0; i < 65536; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; TAB[i] = (s >>> 8) / 16777216; } }
function tab(u, v, pu) {   // yumuşak gürültü 0..1; u ekseni "pu" hücrede bir yinelenir (kolun çevresinde ek yeri kalmasın)
  const xi = Math.floor(u), yi = Math.floor(v); let fx = u - xi, fy = v - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % pu) + pu) % pu, x1 = (x0 + 1) % pu, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
  const a = TAB[y0 + x0], b = TAB[y0 + x1], ab = a + (b - a) * fx, c = TAB[y1 + x0]; return ab + (c + (TAB[y1 + x1] - c) * fx - ab) * fy;
}
const adim = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
const bayt = x => x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0;
// k: kol tarafının çerçevesi; (x, y, z): yüzey noktasının durağan yeri (metre); nb: yüzeyin elin sırtına bakışı (-1..1); pk: üçgenin parmak kemiği (yoksa null)
// o: [kırmızı, yeşil, mavi, yükseklik, pürüz, takım bandı payı]
function kolRenk(k, x, y, z, nb, pk, o) {
  const dx = x - k.E0.x, dy = y - k.E0.y, dz = z - k.E0.z, a = dx * k.d0.x + dy * k.d0.y + dz * k.d0.z, tF = a / k.L;
  const ang = Math.atan2(dx * k.e2.x + dy * k.e2.y + dz * k.e2.z, dx * k.e1.x + dy * k.e1.y + dz * k.e1.z), A = ang / IKI_PI;
  let r, g, b, h, ro, bant = 0, yen = 0;
  if (tF < 0.86) {   // ---- kumaş yen ----
    yen = 1;
    const man = tF > 0.75, zarf = 0.3 + 0.7 * Math.exp(-(((tF - 0.03) / 0.21) ** 2)) + 0.45 * Math.exp(-(((tF - 0.68) / 0.06) ** 2));
    const n1 = tab(A * 6 + 3, a * 24, 6), n2 = tab(A * 5 + 40, a * 34 + 9, 5);
    let F = Math.sin(a * IKI_PI / 0.021 + ang + 6.5 * n1) * zarf * (0.4 + 1.1 * n2) + 0.4 * Math.sin(a * IKI_PI / 0.052 + 2 * ang + 5 * n2);   // kırışık: dirsekte sık, kol boyunca çapraz
    if (man) F *= 0.12; F = F > 1.1 ? 1.1 : F < -1.1 ? -1.1 : F;
    const wa = a / 0.003, wb = A * 84, orgu = Math.sin(IKI_PI * wa) * Math.sin(IKI_PI * wb), ra = a / 0.0075, rb = A * 34, kare = ra - Math.floor(ra) < 0.14 || rb - Math.floor(rb) < 0.14 ? 1 : 0;
    let c = (1 + 0.15 * F) * (1 + 0.085 * orgu + 0.07 * kare) * (0.93 + 0.14 * tab(A * 12 + 7, a * 50, 12));
    h = 0.5 + 0.27 * F + 0.045 * orgu + 0.04 * kare;
    const ds = (Math.PI - Math.abs(ang)) * 0.04, dk = wa / 1.4, dk2 = wb / 1.4;   // kol boyunca dikiş (serçe parmak tarafı)
    if (ds < 0.0045) { c *= 0.95; h += 0.05; if (ds < 0.0007) { c *= 0.62; h -= 0.12; } else if (ds > 0.0026 && ds < 0.0036 && dk - Math.floor(dk) < 0.6) { c *= 1.22; h += 0.05; } }
    if (man) { const m = (tF - 0.75) * k.L; c *= 0.93; h += 0.1; if (m < 0.0008) { c *= 0.7; h -= 0.12; } else if (m > 0.0028 && m < 0.0037 && dk2 - Math.floor(dk2) < 0.6) { c *= 1.22; h += 0.05; } if (tF > 0.853) { c *= 0.55; h -= 0.15; } }   // manşet
    r = 0.36 * c; g = 0.375 * c; b = 0.235 * c; ro = 0.95 - 0.05 * orgu;
  } else {   // ---- eldiven ----
    const wx = x - k.W0.x, wy = y - k.W0.y, wz = z - k.W0.z, hx = (wx * k.f0.x + wy * k.f0.y + wz * k.f0.z) / k.Lm, hs = wx * k.s0.x + wy * k.s0.y + wz * k.s0.z;
    const sirt = adim(-0.05, 0.25, nb), tane = tab(hs * 1500 + 50, hx * k.Lm * 1500, 256);
    if (tF < 0.985) {   // örme bilek, üstünde takım bandı
      const fit = Math.sin(ang * 64); let c = 0.105 * (1 + 0.2 * fit) * (0.9 + 0.2 * tane); h = 0.42 + 0.1 * fit; ro = 0.96;
      if (tF > 0.895 && tF < 0.94) { bant = 0.84 + 0.2 * tane; h = 0.64; ro = 0.8; if (Math.min(tF - 0.895, 0.94 - tF) * k.L < 0.0007) bant *= 0.6; }
      if (tF < 0.867) c *= 0.6;
      r = g = b = c;
    } else {
      const orgu = Math.sin(hs * IKI_PI / 0.0019) * Math.sin(hx * k.Lm * IKI_PI / 0.0019);
      let c = 0.118 * (1 + 0.1 * orgu * sirt) * (0.88 + 0.24 * tane), av = 0.85 + 0.3 * tane;
      h = 0.5 + 0.05 * orgu * sirt + 0.1 * (tane - 0.5); ro = 0.74 + 0.1 * sirt;
      if (sirt > 0.5) {   // sırt: bilek kayışı, panel dikişi
        if (hx > 0.05 && hx < 0.21) { c *= 1.5; h += 0.1; if (Math.min(hx - 0.05, 0.21 - hx) * k.Lm < 0.0008) { c *= 0.5; h -= 0.1; } }
        else if (Math.abs(hx - 0.46) < 0.006) { c *= 0.55; h -= 0.1; }
      }
      const km = adim(0.81, 0.845, hx) * (1 - adim(1.1, 1.14, hx)) * adim(k.hsP - 0.011, k.hsP - 0.007, hs) * (1 - adim(k.hsI + 0.007, k.hsI + 0.011, hs)) * adim(0.15, 0.3, nb);
      if (km > 0) {   // parmak kökü koruması: dört tümsekli sert panel
        const lob = 0.5 + 0.5 * Math.cos(IKI_PI * (hs - k.hsP) / ((k.hsI - k.hsP) / 3));
        c += (0.05 + 0.03 * lob - c) * km; h += km * (0.2 + 0.2 * lob); ro += (0.4 - ro) * km; if (km < 0.6) c *= 0.7 + 0.5 * km;
      }
      if (pk) {
        const qa = (x - pk.H.x) * pk.A.x + (y - pk.H.y) * pk.A.y + (z - pk.H.z) * pk.A.z, de = Math.min(pk.no > 1 ? Math.abs(qa) : 1, pk.no < 3 ? Math.abs(qa - pk.len) : 1), yn = Math.abs(nb);
        if (de < 0.0048 && km <= 0) { const kor = Math.sin(qa * IKI_PI / 0.0024) * sirt; c *= 1 + 0.34 * kor; h += 0.16 * kor; }   // boğum körüğü
        if (yn < 0.14) { c *= 0.62 + 2.7 * yn; h -= 0.1 * (1 - yn / 0.14); }                                                    // parmak yan dikişi
        if (pk.no === 3 && qa > pk.len * 0.45) av *= 0.8;
      }
      r = 0.305 * av + (c - 0.305 * av) * sirt; g = 0.288 * av + (c - 0.288 * av) * sirt; b = 0.262 * av + (c - 0.262 * av) * sirt;   // avuç: açık gri süet
    }
  }
  o[0] = r; o[1] = g; o[2] = b; o[3] = h; o[4] = ro; o[5] = bant; o[6] = yen;
}
// Kol ağının üçgenleri UV uzayında taranır; her doku noktası kolRenk ile boyanır. Renk dokusu + ayrıntı dokusu (R: yükseklik, G: pürüz) döner.
function kolBoya(ag, yan) {
  const t0 = performance.now(), N = DOKU_N, geo = ag.geometry, P = geo.attributes.position, NR = geo.attributes.normal, UV = geo.attributes.uv, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, ix = geo.index, kem = ag.skeleton.bones;
  const nV = P.count, X = new Float32Array(nV * 3), NB = new Float32Array(nV), SOL = new Uint8Array(nV), v = V(), v2 = V();
  const kemik = kem.map(b => {   // parmak kemikleri: baş, eksen, boy, boğum sırası
    if (!/^(f_|thumb)/.test(b.name) || !b.children.length) return null;
    const H = V().setFromMatrixPosition(b.matrixWorld), A = V().setFromMatrixPosition(b.children[0].matrixWorld).sub(H), len = A.length();
    return len < 1e-6 ? null : { H, A: A.normalize(), len, no: +(b.name.match(/0(\d)/) || [0, 1])[1] };
  });
  const taraf = kem.map(b => /R(_end|control)?$/.test(b.name) ? 0 : /L(_end|control)?$/.test(b.name) ? 1 : -1);
  for (let i = 0; i < nV; i++) {
    let en = 0, eb = 0; for (let j = 0; j < 4; j++) { const w = SW.getComponent(i, j); if (w > en) { en = w; eb = SI.getComponent(i, j); } }
    v.fromBufferAttribute(P, i); v2.fromBufferAttribute(NR, i).add(v);
    ag.applyBoneTransform(i, v).applyMatrix4(ag.matrixWorld); ag.applyBoneTransform(i, v2).applyMatrix4(ag.matrixWorld); v2.sub(v); const boy = v2.length() || 1;
    const sol = taraf[eb] >= 0 ? taraf[eb] : v.distanceToSquared(yan.R.E0) < v.distanceToSquared(yan.L.E0) ? 0 : 1, k = sol ? yan.L : yan.R;
    X[i * 3] = v.x; X[i * 3 + 1] = v.y; X[i * 3 + 2] = v.z; SOL[i] = sol; NB[i] = v2.dot(k.arka0) / boy;
    // yen: kumaş koldan biraz bol dursun (köşe, yüzey yönünde dışa alınır; eldiven yerinde kalır, bilekte basamak oluşur)
    const dx = v.x - k.E0.x, dy = v.y - k.E0.y, dz = v.z - k.E0.z, a = dx * k.d0.x + dy * k.d0.y + dz * k.d0.z;
    if (a < 0.86 * k.L) { const A = Math.atan2(dx * k.e2.x + dy * k.e2.y + dz * k.e2.z, dx * k.e1.x + dy * k.e1.y + dz * k.e1.z) / IKI_PI, bol = (0.0035 + 0.006 * tab(A * 5 + 11, a * 20 + 5, 5)) / boy; P.setXYZ(i, P.getX(i) + NR.getX(i) * bol, P.getY(i) + NR.getY(i) * bol, P.getZ(i) + NR.getZ(i) * bol); }
  }
  P.needsUpdate = true;
  const renk = new Uint8Array(N * N * 4), ayr = new Uint8Array(N * N * 4), dolu = new Uint8Array(N * N), bantM = new Uint8Array(N * N), o = [0, 0, 0, 0, 0, 0, 0], agir = new Float32Array(kem.length), PAY = 2.5;
  for (let q = 0; q < N * N * 4; q += 4) { renk[q] = 92; renk[q + 1] = 96; renk[q + 2] = 60; renk[q + 3] = 255; ayr[q] = 128; ayr[q + 1] = 240; ayr[q + 3] = 255; }
  for (let t = 0, nT = (ix ? ix.count : nV) / 3; t < nT; t++) {
    const i0 = ix ? ix.getX(t * 3) : t * 3, i1 = ix ? ix.getX(t * 3 + 1) : t * 3 + 1, i2 = ix ? ix.getX(t * 3 + 2) : t * 3 + 2;
    const x0 = UV.getX(i0) * N, y0 = UV.getY(i0) * N, x1 = UV.getX(i1) * N, y1 = UV.getY(i1) * N, x2 = UV.getX(i2) * N, y2 = UV.getY(i2) * N, alan = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0), A = Math.abs(alan);
    if (A < 1e-7) continue;
    agir.fill(0); let pk = null, en = 0;   // üçgenin baskın kemiği (parmak ayrıntıları için)
    for (let u = 0; u < 3; u++) { const i = u === 0 ? i0 : u === 1 ? i1 : i2; for (let j = 0; j < 4; j++) { const b = SI.getComponent(i, j); agir[b] += SW.getComponent(i, j); if (agir[b] > en) { en = agir[b]; pk = kemik[b]; } } }
    const k = SOL[i0] ? yan.L : yan.R, m0 = -PAY * Math.hypot(x2 - x1, y2 - y1) / A, m1 = -PAY * Math.hypot(x2 - x0, y2 - y0) / A, m2 = -PAY * Math.hypot(x1 - x0, y1 - y0) / A;
    const xa = Math.max(0, Math.floor(Math.min(x0, x1, x2) - PAY)), xb = Math.min(N - 1, Math.ceil(Math.max(x0, x1, x2) + PAY)), ya = Math.max(0, Math.floor(Math.min(y0, y1, y2) - PAY)), yb = Math.min(N - 1, Math.ceil(Math.max(y0, y1, y2) + PAY));
    const a0 = i0 * 3, a1 = i1 * 3, a2 = i2 * 3;
    for (let py = ya; py <= yb; py++) for (let px = xa; px <= xb; px++) {
      const ex = px + 0.5 - x0, ey = py + 0.5 - y0, w1 = (ex * (y2 - y0) - (x2 - x0) * ey) / alan, w2 = ((x1 - x0) * ey - ex * (y1 - y0)) / alan, w0 = 1 - w1 - w2, q = py * N + px;
      if (w0 < 0 || w1 < 0 || w2 < 0) { if (dolu[q] || w0 < m0 || w1 < m1 || w2 < m2) continue; dolu[q] = 1; } else dolu[q] = 2;   // ada kenarı 2-3 nokta dışa taşırılır (küçük kopyalarda dikiş olmasın)
      kolRenk(k, w0 * X[a0] + w1 * X[a1] + w2 * X[a2], w0 * X[a0 + 1] + w1 * X[a1 + 1] + w2 * X[a2 + 1], w0 * X[a0 + 2] + w1 * X[a1 + 2] + w2 * X[a2 + 2], w0 * NB[i0] + w1 * NB[i1] + w2 * NB[i2], pk, o);
      const q4 = q * 4; renk[q4] = bayt(o[0]); renk[q4 + 1] = bayt(o[1]); renk[q4 + 2] = bayt(o[2]); ayr[q4] = bayt(o[3]); ayr[q4 + 1] = bayt(o[4]); ayr[q4 + 2] = o[6] > 0 ? 255 : 0; /* B: yen maskesi (takım rengi gölgelendiricide verilir) */ bantM[q] = o[5] > 0 ? Math.max(1, bayt(o[5] * 0.96)) : 0;
    }
  }
  let nB = 0; for (let q = 0; q < N * N; q++) if (bantM[q]) nB++;
  const bantI = new Uint32Array(nB), bantS = new Uint8Array(nB); nB = 0; for (let q = 0; q < N * N; q++) if (bantM[q]) { bantI[nB] = q; bantS[nB++] = bantM[q]; }
  const doku = (veri, renkli) => { const d = new THREE.DataTexture(veri, N, N, THREE.RGBAFormat); if (renkli) d.colorSpace = THREE.SRGBColorSpace; d.generateMipmaps = true; d.minFilter = THREE.LinearMipmapLinearFilter; d.magFilter = THREE.LinearFilter; d.anisotropy = 8; d.needsUpdate = true; return d; };
  return { renk: doku(renk, true), ayrinti: doku(ayr, false), veri: renk, bantI, bantS, ms: Math.round(performance.now() - t0) };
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
      k.B0t = M4().makeBasis(f0, s0, n0).transpose(); k.arka0 = sag ? n0.clone() : n0.clone().negate(); k.s0 = s0; k.f0 = f0; k.Lm = M.distanceTo(k.W0); k.hsI = I.clone().sub(k.W0).dot(s0); k.hsP = P.clone().sub(k.W0).dot(s0);
      k.G0 = k.W0.clone().addScaledVector(M.clone().sub(k.W0), 0.62).addScaledVector(k.arka0, -0.016);   // avuç içindeki tutuş noktası
      k.kontrolUstTers = M4().copy(k.kontrol.parent.matrixWorld).invert();
      k.onKol = B['forearm' + X]; k.E0 = yer('forearm' + X); k.qF0 = don('forearm' + X); const uc = yer('forearm' + X + '_end'); k.L = uc.distanceTo(k.E0); k.d0 = uc.sub(k.E0).normalize(); k.e1 = k.s0.clone().addScaledVector(k.d0, -k.s0.dot(k.d0)).normalize(); k.e2 = k.arka0.clone().addScaledVector(k.d0, -k.arka0.dot(k.d0)); k.e2.addScaledVector(k.e1, -k.e2.dot(k.e1)).normalize();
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
    this.doku = kolBoya(this.ag, this.yan);   // kök ölçeklenmeden önce: durağan yerler metre biriminde okunur
    this.kok.scale.setScalar(METRE); ust.add(this.kok);
    this.malzeme = new THREE.MeshStandardMaterial({ map: this.doku.renk, bumpMap: this.doku.ayrinti, bumpScale: 2.2, roughnessMap: this.doku.ayrinti, roughness: 1, metalness: 0 });
    // Yen takım rengindedir (0.7): karşıdan görünen gövdeyle aynı (mavi takım, kırmızı takım). Doku zeytin yeşili boyanır; gölgelendirici, ayrıntı dokusunun
    // B kanalındaki yen maskesiyle rengi değiştirir, kırışık ve dokuma gölgesini (yeşil kanalın parlaklığı) korur. 0.116 = dokudaki zeytin yeşilinin doğrusal değeri.
    this.kolTakim = { value: new THREE.Color() };
    this.malzeme.onBeforeCompile = sh => { sh.uniforms.kolTakim = this.kolTakim;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 kolTakim;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_BUMPMAP\n  diffuseColor.rgb = mix( diffuseColor.rgb, kolTakim * ( diffuseColor.g / 0.116 ), texture2D( bumpMap, vBumpMapUv ).b );\n#endif'); };
    this.ag.material = this.malzeme; this.ag.frustumCulled = false; this.takim = -1;
    this.g = { f: V(), s: V(), n: V(), R: M4(), Bt: M4(), qR: Q(), q: Q(), q2: Q(), C: V(), W: V(), E: V(), U: V(), d: V(), v: V(), v2: V(), m: M4(), mu: M4(), mf: M4(), t: M4() };
  }
  takimVer(takim) {   // takım rengi: bilekteki bant (dokuda) ve yen (gölgelendiricide)
    if (takim === this.takim) return; this.takim = takim;
    const d = this.doku, c = TAKIM_RENK[takim ? 1 : 0], p = d.veri, y = TAKIM_YEN[takim ? 1 : 0]; this.kolTakim.value.setRGB(y[0] / 255, y[1] / 255, y[2] / 255, THREE.SRGBColorSpace);
    for (let j = 0; j < d.bantI.length; j++) { const q = d.bantI[j] * 4, s = d.bantS[j] / 255; p[q] = c[0] * s; p[q + 1] = c[1] * s; p[q + 2] = c[2] * s; }
    d.renk.needsUpdate = true;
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
  kelebekAcik: { f: [0, 0, -1], a: [0, 1, 0], p: [[16, 22, 12], [10, 16, 10], [12, 18, 10], [18, 22, 12]], b: [30, 16, 10, 4] },   // parmaklar bıçağın arkasında düz, başparmak üst sapta
  kelebekTek: { f: [0, 0, -1], a: [0, 1, 0], p: [[40, 52, 26], [30, 42, 20], [18, 28, 14], [10, 20, 10]], b: [34, 20, 12, 6] },   // sap baş ve işaret parmağında kıstırılmış, ötekiler açık
  sarjorYan: { f: [0.5, -0.45, 0.74], a: [-0.1, -0.98, 0.15], p: P4(48, 60, 28), b: [20, 10, 5, 5] },
  sarjorAlt: { f: [0.3, -0.85, 0.42], a: [0, -0.2, 0.98], p: P4(50, 62, 30), b: [15, 10, 5, 5] },
  kurmaUst: { f: [-0.1, -0.95, 0.3], a: [0.8, 0, -0.6], p: P4(62, 74, 34), b: [10, 5, 5, 5] },
  kurmaSag: { f: [0.1, -0.9, 0.42], a: [-0.75, 0, 0.66], p: P4(60, 72, 32), b: [10, 5, 5, 5] },
  kurmaSol: { f: [0.1, -0.2, 0.97], a: [-0.2, -0.97, 0.1], p: P4(60, 72, 32), b: [10, 5, 5, 5] },
  kizak: { f: [0.15, -0.95, -0.25], a: [0, 0.2, -0.98], p: P4(60, 74, 34), b: [25, 10, 5, 5] },
  topuz: { f: [0.85, -0.1, 0.5], a: [0.2, 0.85, 0.5], p: P4(58, 70, 32), b: [20, 10, 5, 5] },
  bos: { f: [0.6, -0.5, 0.6], a: [0, -0.6, 0.8], p: P4(25, 30, 15), b: [5, 0, 0, 0] },
  bomba: { f: [0.93, 0.02, 0.36], a: [0.04, 0.99, 0.1], p: P4(48, 62, 34), b: [30, 8, 8, 6] },
  halka: { f: [0.25, -0.9, 0.36], a: [0.55, 0.1, -0.83], p: P4(58, 72, 36), b: [28, 14, 10, 8] }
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
const TEPKI = [{ geri: 1.5, kalk: 1.5, alev: 5.2 }, { geri: 1.7, kalk: 6.5, alev: 4.2 }, { geri: 3.4, kalk: 4.6, alev: 7 }, { geri: 0.85, kalk: 0.9, alev: 3.8 }, { geri: 1.05, kalk: 1.05, alev: 4.6 }, { geri: 0.9, kalk: 3.2, alev: 1.1 }, { geri: 0, kalk: 0, alev: 0 }];

function alevDokusu() {
  const t = document.createElement('canvas'); t.width = t.height = 128; const c = t.getContext('2d');
  let g = c.createRadialGradient(64, 64, 0, 64, 64, 62); g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.18, 'rgba(255,214,130,0.95)'); g.addColorStop(0.5, 'rgba(255,140,40,0.35)'); g.addColorStop(1, 'rgba(255,90,10,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; c.save(); c.translate(64, 64); c.rotate(a); g = c.createLinearGradient(0, 0, 62, 0); g.addColorStop(0, 'rgba(255,240,200,0.9)'); g.addColorStop(1, 'rgba(255,120,20,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, -7); c.lineTo(62, 0); c.lineTo(0, 7); c.fill(); c.restore(); }
  const d = new THREE.CanvasTexture(t); d.colorSpace = THREE.SRGBColorSpace; return d;
}

// el: { no, takim, cek: 0..1 (1 = çekildi), doldur: 0..1 (0 = doldurmuyor), hiz: yatay hız, yerde, comel: 0..1, dusey: düşey hız,
//       pim: çekili pim (0 yok, 1 uzağa, 2 yakına, 3 ortaya); durbun: 0..1 (0,6 üstünde model gizlenir), tepme: [yaw, pitch] derece: kameranın göstermediği geri tepme (silah bu kadar döner) }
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
    this.bicakTuru = 0; this.kel = new Kelebek(TANIMLAR[KELEBEK_NO]()); this.sesOlay = null; this.qK = Q(); this.qE = Q();   // bicakTuru: 0 klasik, 1 kelebek (yalnız görünüm)
    this.kapAg = [[], [], []]; { const m = this.model[KELEBEK_NO]; m.grup.traverse(o => { if (o.isMesh) { const i = o.material === this.M.cini ? 0 : o.material === this.M.ciniAlt ? 1 : o.parent === m.parca.agiz ? 2 : -1; if (i >= 0) this.kapAg[i].push(o); } }); } this._kaplama = 'cini';   // kaplanan ağlar: üst sap, alt sap, namlu
    this.d = { zaman: 0, bobFaz: 0, bob: 0, sx: 0, sy: 0, yaw: null, pitch: 0, geri: 0, geriV: 0, kalk: 0, kalkV: 0, yan: 0, don: 0, inis: 0, hava: 0, yerde: true, dusey: 0, sonAtis: 9, bicakT: 9, sapla: false, atT: 9, atW: 0, atAlt: 0, pimT: 0, pimW: 0, pimAlt: 0, bos: 9, alevT: 0, kovanSira: 0, kovanBekle: -1, inT: 0, inW: 0, inKes: false, kelW: 0, kelCek: false };
    this.mD = M4(); this.eD = new THREE.Euler();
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
    for (const { mat, geo } of this.dunyaGeo[no]) { const ag = new THREE.Mesh(geo, mat); ag.castShadow = true; ag.receiveShadow = true; if (m.tanim.tur === 'bomba') ag.position.set(0.3, 0.5, -1.4); /* gövde avuca otursun: silahlarda başlangıç noktası kabzanın üstüdür */ g.add(ag); }
    return g;
  }
  // ---- olaylar (yerel oyuncu) ----
  ates(no) {
    const D = this.d, T = TEPKI[no] || TEPKI[0], tn = this.model[no] && this.model[no].tanim; if (!tn) return;
    if (D.inW > 0) { D.inW = 0; D.inKes = true; }   // ateş incelemeyi anında keser; bu atışın izi de olağan duruştaki namludan çıkar (namluDunya)
    D.geri = Math.min(T.geri * 1.7, Math.max(0, D.geri) + T.geri); D.geriV = 0; D.kalk = Math.min(T.kalk * 2.2, Math.max(0, D.kalk) + T.kalk); D.kalkV = 0; D.yan += (Math.random() - 0.5) * T.kalk * 0.5; D.don += (Math.random() - 0.5) * T.kalk * 1.2; D.sonAtis = 0;
    if (T.alev > 0) { D.alevT = 0.012; const b = T.alev * (0.85 + Math.random() * 0.3); this.alev.scale.set(b, b, 1); this.alev.material.rotation = Math.random() * 6.283; this.alev.position.fromArray(tn.namlu); this.alev.position.x += b * 0.22; this.isik.position.fromArray(tn.namlu); }
    if (tn.kovan) { if (tn.tur === 'nisanci') D.kovanBekle = 0.52; else this.kovanAt(tn); }
  }
  // Atış anında silahın yeri. İnceleme az önce ateşle kesildiyse (inKes) son çizilen duruş yan dönmüş silahtır: iz ve kovan oradan değil, olağan duruştan çıkar.
  atisMatris(tn) { if (!this.d.inKes) return this.mW; const dr = tn.durus; return this.mD.makeRotationFromEuler(this.eD.set((dr.roll || 0) * DER, -dr.pitch * DER, dr.yaw * DER, 'ZYX')).setPosition(dr.p[0], dr.p[1], dr.p[2]); }
  kovanAt(tn) {
    const D = this.d, k = this.kovanlar[D.kovanSira++ % this.kovanlar.length], buyuk = tn.tur === 'nisanci' ? 1.9 : tn.tur === 'tufek' ? 1.5 : 0.8;
    k.ag.visible = true; k.ag.scale.set(buyuk, tn.tur === 'tabanca' || tn.tur === 'hafif' ? 1.15 : 1, tn.tur === 'tabanca' || tn.tur === 'hafif' ? 1.15 : 1); k.ag.position.fromArray(tn.kovan).applyMatrix4(this.atisMatris(tn));
    k.v.set(-8 + Math.random() * 14, -(48 + Math.random() * 26), 34 + Math.random() * 24); k.w.set(Math.random() * 30 - 15, Math.random() * 30 - 15, Math.random() * 30 - 15); k.t = 0; k.ag.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  }
  gorunum(no) { return no === BICAK_NO && this.bicakTuru ? KELEBEK_NO : no; }
  bicakVur(sapla) { this.d.bicakT = 0; this.d.kelW = 0; this.d.sapla = !!sapla; this.d.inW = 0; }
  bos() { this.d.bos = 0; }
  // Bomba: pim çekildi (sol el halkayı çeker, sağ el gerilir) ve atıldı (kol savrulur, bomba elden çıkar).
  pim() { const D = this.d; D.pimT = 0; D.inW = 0; D.atT = 9; }
  firlat() { const D = this.d; D.atW = Math.max(0.35, D.pimW); D.atAlt = D.pimAlt; D.atT = 0; D.pimW = 0; D.inW = 0; }
  // Silah inceleme (F tuşu): süresi silahın türüne göre. Oyun zamanı tutar ve el.incele ile 0..1 ilerlemeyi verir; hareketin kendisi guncelle içindedir.
  get kelBitti() { return this.kel.bitti && this.kel.incelemede; }
  inceleSure(no) { no = this.gorunum(no); if (no === KELEBEK_NO) { this.kel.basla(); return 99; }   /* ne zaman biteceğini kelBitti söyler */ const tn = this.model[no] && this.model[no].tanim; return tn ? INCELE_SURE[tn.tur] || 3.4 : 0; }
  // Namlunun dünyadaki yeri: ekranda namlu ucunun göründüğü noktadan, dünya kamerasının önünde "uzak" kadar ilerideki nokta.
  namluDunya(kamera, elKamera, uzak = 34) {
    if (this.no < 0) return null;
    const tn = this.model[this.no].tanim, mw = this.atisMatris(tn);
    const v = this.g.v.fromArray(tn.namlu).applyMatrix4(mw).applyMatrix4(this.kok.matrix).applyMatrix4(elKamera.projectionMatrix), t = Math.tan(kamera.fov * DER / 2);
    v.set(v.x * t * kamera.aspect, v.y * t, -1).multiplyScalar(uzak).applyMatrix4(kamera.matrixWorld);
    return [v.x, v.y, v.z];
  }
  get kaplama() { return this._kaplama; }
  set kaplama(kod) { if (kod === this._kaplama) return; this._kaplama = kod; const K = kaplamaAl(this.M, kod), delikli = K[0] === this.M.cini; if (!delikli && !this.kapDolu) this.kapDolu = kelebekDolu(this.M);
    this.kapAg.forEach((L, i) => { for (const o of L) { o.material = K[i]; if (i < 2) { if (!o.userData.delikli) o.userData.delikli = o.geometry; o.geometry = delikli ? o.userData.delikli : this.kapDolu[i]; } } }); }   // yalnız eldeki bıçak
  guncelle(el, dt, kamera, elKamera, cz) {
    const D = this.d, G = this.g, no = el && el.no >= 0 && !((el.durbun || 0) > 0.6) ? this.gorunum(el.no) : -1;
    KAP_ZAMAN.value = D.zaman += dt; D.sonAtis += dt; D.bicakT += dt; D.bos += dt; D.atT += dt;
    if (no !== this.no) {   // gizlenme (dürbün, ölüm) silah değişimi sayılmaz: dürbünlü atışın geri tepmesi dürbün kapanınca görünsün
      if (this.no >= 0) this.model[this.no].grup.visible = false; this.kel.izGizle(); this.no = no;
      if (no >= 0) { this.model[no].grup.visible = true; if (no !== this.sonNo) { D.geri = D.geriV = D.kalk = D.kalkV = D.yan = D.don = D.inW = D.pimW = D.pimT = 0; D.atT = 9; D.kelW = 0; D.kelCek = false; } this.sonNo = no; }
    }
    this.kollar.kok.visible = no >= 0; this.alev.visible = false; this.isik.intensity = 0;
    for (const k of this.kovanlar) { if (k.t > 0.75) { k.ag.visible = false; continue; } k.t += dt; k.v.z -= 420 * dt; k.ag.position.addScaledVector(k.v, dt); k.ag.rotation.x += k.w.x * dt; k.ag.rotation.y += k.w.y * dt; k.ag.rotation.z += k.w.z * dt; }
    if (no < 0) { D.alevT = 0; D.yaw = null; return; }   // gizliyken alev bekletilmez, bakış izlenmez (dönüşte silah sıçramasın)
    const md = this.model[no], tn = md.tanim, dr = tn.durus, cek = el.cek === undefined ? 1 : el.cek, dol = el.doldur || 0, tur = tn.tur;
    this.kollar.takimVer(el.takim ? 1 : 0);
    { const sh = this.kok.parent, km = this.kollar.malzeme; if (sh && sh.environment && km.envMap !== sh.environment) { km.envMap = sh.environment; km.envMapIntensity = 0.6 * (sh.environmentIntensity === undefined ? 1 : sh.environmentIntensity); if (sh.environmentRotation) km.envMapRotation.copy(sh.environmentRotation); km.needsUpdate = true; } }   // kollarda çevre ışığı kısılır (r187: envMapIntensity yalnız envMap verilmişse işler)
    // ---- genel hareketler ----
    const hizPay = el.yerde === false ? 0 : Math.min(1, (el.hiz || 0) / 250);
    D.bob += (hizPay - D.bob) * (1 - Math.exp(-dt * 9)); if (hizPay > 0.04) D.bobFaz += dt * 6.411;
    const bobY = Math.sin(D.bobFaz) * 0.36 * D.bob, bobZ = Math.sin(D.bobFaz * 2) * 0.16 * D.bob - 0.42 * D.bob;
    if (cz && D.yaw !== null && dt > 0) { let dy = cz.yaw - D.yaw; dy -= 360 * Math.round(dy / 360); const hx = Math.max(-0.95, Math.min(0.95, dy / dt * 0.0032)), hy = Math.max(-0.7, Math.min(0.7, (cz.pitch - D.pitch) / dt * 0.0032)), k = 1 - Math.exp(-dt * 26); D.sx += (hx - D.sx) * k; D.sy += (hy - D.sy) * k; }   // bakış gecikmesi: en çok ~1 derece, çabuk toplanır
    if (cz) { D.yaw = cz.yaw; D.pitch = cz.pitch; }
    for (let kalan = Math.min(dt, 0.1); kalan > 1e-5; kalan -= 0.004) { const h = Math.min(0.004, kalan); D.geriV += (-1900 * D.geri - 52 * D.geriV) * h; D.geri += D.geriV * h; D.kalkV += (-900 * D.kalk - 46 * D.kalkV) * h; D.kalk += D.kalkV * h; }   // geri tepme: atışta anında tam değer, yaylı hızlı dönüş, az taşma
    const us2 = Math.exp(-dt * 15); D.yan *= us2; D.don *= us2;
    if (el.yerde !== false && !D.yerde && D.dusey < -120) D.inis = Math.min(1, -D.dusey / 520);
    D.yerde = el.yerde !== false; D.dusey = el.dusey || 0; D.inis *= Math.exp(-dt * 7); D.hava += ((D.yerde ? 0 : 1) - D.hava) * (1 - Math.exp(-dt * 8));
    const comel = el.comel || 0, nefes = Math.sin(D.zaman * 1.4);
    // ---- çekme ----
    const hizli = tur === 'tabanca' || tur === 'bicak' || tur === 'bomba', esik = hizli ? 0.34 : 0.42, kalkis = Math.max(tn.kelebek ? 0 : 1 - ara(cek, 0, esik), tur === 'bomba' && D.atT > 0.44 ? 1 - ara(D.atT, 0.46, 0.8) : 0), otur = cek < 1 && !tn.kelebek ? gd(cek, esik * 0.7, esik, esik + 0.02, esik + 0.24) : 0;   // otur: yükselişin sonunda küçük taşma, sonra yerine oturma
    // ---- silaha özel: doldurma, kurma, sürgü, bıçak ----
    // Kelebek bıçak: çekme ve inceleme hareketinin bütünü g/kelebek.js'ten gelir; kesilince duruş kısa sürede toplanır, vuruşta anında açık bıçağa döner.
    const kel = tn.kelebek ? this.kel : null;
    if (kel) {
      if (cek < 1) { if (!D.kelCek || cek < kel.an - 0.2) { D.kelCek = true; kel.sec('cek'); } /* an çok geri gittiyse bıçak yeniden çekiliyordur; birkaç tiklik ağ düzeltmesi hareketi değiştirmez */ kel.hesapla(kel.har, cek, this.sesOlay); D.kelW = 1; }
      else if (el.incele > 0) { D.kelCek = false; if (!kel.incelemede) kel.basla();   /* klasik bıçak incelenirken menüden kelebeğe geçildi */ kel.ilerle(dt, el.inceleTut, this.sesOlay); D.kelW = 1; }
      else { D.kelCek = false; D.kelW *= Math.exp(-dt * 22); if (D.kelW < 0.004) D.kelW = 0; }
      kel.uygula(md, D.kelW);
    }
    let roll = 0, pitch = 0, yaw = 0, ox = 0, oy = 0, oz = 0, sarjor = 0, sarjorGizli = false, surgu = 0, surguDon = 0, solSarjor = 0, solKurma = 0, solAsagi = 0, sagKurma = 0, halkaCek = 0, sapW = 0;
    if (dol > 0 && tur !== 'bicak') {
      const t = dol;
      if (tur === 'tufek' || tur === 'hafif') {
        const egik = gd(t, 0, 0.12, 0.84, 1); roll = 26 * egik; pitch = 15 * egik; yaw = 8 * egik; oy = 2.2 * egik; oz = 3.4 * egik; ox = -1.2 * egik;
        solSarjor = gd(t, 0.02, 0.13, 0.6, 0.7); sarjor = gd(t, 0.17, 0.3, 0.44, 0.585); sarjorGizli = t > 0.31 && t < 0.43;
        oz += 0.35 * gd(t, 0.575, 0.6, 0.61, 0.68);
        solKurma = gd(t, 0.62, 0.73, 0.86, 0.97); surgu = gd(t, 0.74, 0.81, 0.83, 0.86); roll += (tn.kurma && tn.kurma.tur === 'kurmaSag' ? -46 : 4) * gd(t, 0.64, 0.74, 0.86, 0.96);
      } else if (tur === 'tabanca') {
        const egik = gd(t, 0, 0.12, 0.8, 1); roll = 30 * egik; pitch = 20 * egik; yaw = 8 * egik; oy = 1.8 * egik; oz = 4.2 * egik; ox = -1.0 * egik;
        solAsagi = gd(t, 0.03, 0.14, 0.3, 0.4); sarjor = t < 0.3 ? ara(t, 0.1, 0.24) * 1.6 : 1 - ara(t, 0.3, 0.52); sarjorGizli = t > 0.23 && t < 0.31; solSarjor = t > 0.28 ? gd(t, 0.28, 0.32, 0.56, 0.64) : 0;
        surgu = gd(t, 0.02, 0.06, 0.7, 0.725); oz += 0.4 * gd(t, 0.515, 0.54, 0.55, 0.62); pitch += 5 * gd(t, 0.7, 0.72, 0.73, 0.8);
      } else if (tur === 'nisanci') {
        const egik = gd(t, 0, 0.1, 0.88, 1); roll = 18 * egik; pitch = 11 * egik; yaw = 5 * egik; oy = 1.4 * egik; oz = 2.6 * egik;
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
      if (D.sapla && t < 0.75) { const a = sapW = gd(t, 0, 0.13, 0.3, 0.62); ox += 9 * a; oz += 2.2 * a; oy += 2.6 * a; pitch -= 34 * a; yaw += 10 * a; ox -= 2.2 * gd(t, 0, 0.05, 0.06, 0.13); }
      else if (!D.sapla && t < 0.45) { const a = ara(t, 0, 0.2), geriDon = 1 - ara(t, 0.24, 0.45), b = a * geriDon, kurulma = gd(t, 0, 0.05, 0.06, 0.12); oy += (6.5 * a - 1.5 * kurulma) * geriDon; oz += (-1.4 * a + 0.8 * kurulma) * geriDon; ox += 3.2 * Math.sin(a * Math.PI) * geriDon; yaw += 42 * b - 12 * kurulma; roll += -55 * b; pitch -= 14 * b; }
    }
    if (tur === 'bomba') {
      // Pim: sol el halkaya gelir, sola çeker; sağ el uzun atışta geriye ve yukarı, kısa atışta aşağıya gerilir. Atış: kol öne savrulur, bomba ilk anda elden çıkar.
      const p = el.pim || 0; if (p) D.pimT += dt; else D.pimT = 0;
      D.pimW += ((p ? 1 : 0) - D.pimW) * (1 - Math.exp(-dt * (p ? 13 : 22))); D.pimAlt += ((p === 2 ? 1 : p === 3 ? 0.5 : 0) - D.pimAlt) * (1 - Math.exp(-dt * 14));
      halkaCek = p ? gd(D.pimT, 0, 0.08, 0.2, 0.36) : 0;
      const at = D.atT < 0.45, w = at ? D.atW : D.pimW, b = at ? D.atAlt : D.pimAlt, k = at ? ara(D.atT, 0, 0.12) : 0, dus = at ? ara(D.atT, 0.13, 0.4) : 0, kar = (u, a) => u + (a - u) * b, titre = w * (1 - k) * Math.sin(D.zaman * 31) * 0.05;
      const sav = (ger, on) => ger * w * (1 - k) + on * k;
      ox += sav(kar(-5.4, -3.4), kar(8, 6.5)) - 6 * dus; oy += sav(kar(-1.4, -0.6), kar(2.6, 1.6)) + titre; oz += sav(kar(3.3, -2.3), kar(1.8, 2.2)) - 16 * dus; pitch += sav(kar(26, -24), kar(-42, 26)); roll += sav(kar(-14, 6), kar(12, 0)); yaw += sav(kar(6, 0), kar(10, 4));
      md.grup.visible = !(at && D.atT > 0.035);
      if (md.parca.halka) md.parca.halka.visible = !at && !(p && D.pimT > 0.13);
      if (md.parca.masa) md.parca.masa.visible = true;
    }
    // ---- inceleme (F): önce silahın sol yanı, sonra sağ yanı ve üstü göze döner, sonra yerine oturur. Sol el silahı bırakır (bıçakta zaten boştur). ----
    { const inc = el.incele || 0; if (inc > 0) { D.inT = inc; D.inW = 1; } else if (D.inW > 0) { D.inW *= Math.exp(-dt * 18); if (D.inW < 0.004) D.inW = 0; }   // kesilince (doldurma, silah değişimi) duruş 0,15 saniyede toplanır
      if (D.inW > 0 && !kel) {
        const t = D.inT, w = D.inW, H = INCELE[tur] || INCELE.tufek, a = gd(t, 0, H.z[0], H.z[1], H.z[2]) * w, b = gd(t, H.z[3], H.z[4], H.z[5], H.z[6]) * w, sal = Math.sin(t * 19) * (a + b);
        roll += H.a[0] * a + H.b[0] * b + H.sal * sal; pitch += H.a[1] * a + H.b[1] * b; yaw += H.a[2] * a + H.b[2] * b + H.sal * 0.4 * Math.sin(t * 13 + 1) * (a + b);
        ox += H.a[3] * a + H.b[3] * b; oy += H.a[4] * a + H.b[4] * b; oz += H.a[5] * a + H.b[5] * b;
        if (tur !== 'bicak') solAsagi = Math.max(solAsagi, w * gd(t, 0.015, 0.09, 0.85, 0.97));
      } }
    if (md.parca.sarjor) { const s = md.parca.sarjor, y = tn.sarjorYon, ev = tn.eksen.sarjor, yol = 9.5 * sarjor; s.position.set(ev[0] + y[0] * yol, ev[1] + y[1] * yol, ev[2] + y[2] * yol); s.rotation.y = -0.24 * Math.min(1, sarjor * 3); s.visible = !sarjorGizli; s.updateMatrix(); }
    if (md.parca.surgu) { const s = md.parca.surgu, ev = tn.eksen.surgu; s.position.set(ev[0] - tn.surguYol * surgu, ev[1], ev[2]); s.rotation.x = -surguDon * 1.1; s.updateMatrix(); }
    const tetikCek = tur === 'bicak' ? 0 : Math.max(0, 1 - D.sonAtis / 0.11);   // tetik: atışta çekilir, bırakılır (dönme noktası eksen.tetik)
    if (md.parca.tetik && tn.eksen.tetik) { const s = md.parca.tetik, ev = tn.eksen.tetik, p0 = s.userData.p0 || (s.userData.p0 = s.position.toArray()), th = 0.36 * tetikCek, dx = p0[0] - ev[0], dz = p0[2] - ev[2], co = Math.cos(th), si = Math.sin(th); s.position.set(ev[0] + dx * co + dz * si, p0[1], ev[2] - dx * si + dz * co); s.rotation.y = th; s.updateMatrix(); }
    // ---- duruş ----
    const T = this.tutucu, S = this.salla, tp = el.tepme || SIFIR;
    S.rotation.set(0, -(tp[1] + D.sy) * DER, (tp[0] - D.sx) * DER, 'ZYX'); S.updateMatrix();
    T.position.set(dr.p[0] - D.geri + ox - kalkis * 3 - comel * 0.4 + nefes * 0.05, dr.p[1] + bobY + D.sx * 0.1 + oy + D.yan * 0.03 + Math.sin(D.zaman * 0.63 + 1) * 0.045, dr.p[2] + bobZ + oz - kalkis * 11 + otur * 0.35 - D.inis * 1.7 + D.hava * 0.4 + comel * 0.25 - D.sy * 0.1 + Math.sin(D.zaman * 0.9) * 0.06 - D.geri * 0.06);
    T.rotation.set((dr.roll || 0) * DER + (roll + D.don + kalkis * 16 + comel * 2.5 + bobY * 1.6) * DER, -(dr.pitch + pitch + D.kalk + otur * 2.4 - kalkis * 40 - D.inis * 3.5 + D.hava * 1.6 + nefes * 0.15) * DER, (dr.yaw + yaw + D.yan - bobY * 0.9) * DER, 'ZYX');
    if (kel && D.kelW > 0) {   // koreografinin duruşu olağan duruşun yerine geçer; yürüme salınımı, sekme ve nefes üstüne eklenmeyi sürdürür
      const s = kel.s, w = D.kelW; this.qE.setFromEuler(this.eD.set((dr.roll || 0) * DER, -dr.pitch * DER, dr.yaw * DER, 'ZYX')).invert(); this.qK.copy(T.quaternion).multiply(this.qE);   // olağan duruştan sapma
      T.position.x += (s.p.x - dr.p[0]) * w; T.position.y += (s.p.y - dr.p[1]) * w; T.position.z += (s.p.z - dr.p[2]) * w; this.qE.copy(this.qK).multiply(s.q); T.quaternion.slerp(this.qE, w);
    }
    T.updateMatrix();
    this.mW.multiplyMatrices(S.matrix, T.matrix);
    D.inKes = false;
    if (D.alevT > 0) { D.alevT -= dt; this.alev.visible = true; this.isik.intensity = 500; }   // güçlü ışık gövdenin ince pürüzünde kare kare parıldıyordu
    // ---- eller ----
    const sagTut = tn.sag.tur || 'kabza';
    hedefYaz(G.sag, sagTut, tn.sag.p, this.mW); if (sagTut === 'kabza') { G.sag.pr[0][1] += 10 * tetikCek; G.sag.pr[0][2] += 6 * tetikCek; }
    if (sagKurma > 0 && tn.kurma) { this.mP.multiplyMatrices(this.mW, md.parca.surgu.matrix); const e = tn.eksen.surgu, q = tn.kurma.p; hedefKar(G.sag, hedefYaz(G.k, tn.kurma.tur, [q[0] - e[0], q[1] - e[1], q[2] - e[2]], this.mP), sagKurma); }
    if (kel && D.kelW > 0) {   // parmaklar tek tek: sap baş ve işaret parmağında kıstırılır, ötekiler sırayla açılıp kapanır; havadan yakalarken el düzdür
      const s = kel.s, A = TUTUS.kelebekTek, pr = G.sag.pr, b = G.sag.b;
      for (let i = 0; i < 4; i++) { const w = s.f[i] * D.kelW; for (let j = 0; j < 3; j++) pr[i][j] += (A.p[i][j] - pr[i][j]) * w; b[i] += (A.b[i] - b[i]) * s.tek * D.kelW; }
      hedefKar(G.sag, hedefYaz(G.k, 'kelebekAcik', tn.sag.p, this.mW), s.par * D.kelW);
    }
    if (kel && D.kelW > 0 && kel.s.bas > 0) for (let i = 0; i < 4; i++) G.sag.b[i] += ([2, -6, 0, 0][i] - G.sag.b[i]) * kel.s.bas * D.kelW;   // başparmak bıçağı bırakır
    this.kollar.yerlestir('R', G.sag, tur === 'bicak' ? (G.dirsek.set(4, -11.5, -9.5), kel && D.kelW > 0 && G.dirsek.lerp(kel.s.d, D.kelW), sapW > 0 ? G.dirsek.lerp(G.v.set(13, -19, -24), sapW) : G.dirsek) :   /* saplarken kol ileri uzanır: dirsek aşağı iner, kolun kesik ucu ekrana girmesin */ tur === 'bomba' ? G.dirsek.set(1 + ox * 0.4, -12.5, -15 + oz * 0.4) : G.dirsek.set(-4 + ox * 0.3, -11, -19), G.omuz.set(-15, -9, -9));
    if (tn.sol) {
      hedefYaz(G.sol, tn.sol.tur, tn.sol.p, this.mW);
      if (solSarjor > 0 && tn.sarjorTut) { this.mP.multiplyMatrices(this.mW, md.parca.sarjor.matrix); const e = tn.eksen.sarjor, q = tn.sarjorTut.p; hedefKar(G.sol, hedefYaz(G.k, tn.sarjorTut.tur, [q[0] - e[0], q[1] - e[1], q[2] - e[2]], this.mP), solSarjor); }
      if (solKurma > 0 && tn.kurma && tn.kurma.el !== 'R') { this.mP.multiplyMatrices(this.mW, md.parca.surgu.matrix); const e = tn.eksen.surgu, q = tn.kurma.p; hedefKar(G.sol, hedefYaz(G.k, tn.kurma.tur, [q[0] - e[0], q[1] - e[1], q[2] - e[2]], this.mP), solKurma); }
      if (solAsagi > 0) { hedefYaz(G.k, 'bos', [6, 6, -16], KIMLIK); hedefKar(G.sol, G.k, solAsagi); }
    } else {
      hedefYaz(G.sol, 'bos', [2, 12, -26], KIMLIK);
      if (halkaCek > 0) { const h = tn.halkaYer; hedefKar(G.sol, hedefYaz(G.k, 'halka', [h[0], h[1] + 0.7 + 5 * ara(D.pimT, 0.1, 0.26), h[2]], this.mW), halkaCek); }
    }
    this.kollar.yerlestir('L', G.sol, hizli ? G.dirsek.set(-2, 4, -22) : G.dirsek.set(4, 1, -22), G.omuz.set(-15, 8, -10));   // sol dirsek aşağıda: ön kol ekrana alt kenardan, silahın altından girer
    if (this.deneme) { if (!this.denemeVardi) this.denemeFov = elKamera.fov; const q = this.deneme, c = p => [-p[1], p[2], -p[0]]; elKamera.up.set(0, 1, 0); elKamera.position.set(...c(q.poz)); elKamera.lookAt(...c(q.hedef)); if (q.fov) { elKamera.fov = q.fov; elKamera.updateProjectionMatrix(); } this.denemeVardi = true; }
    else if (this.denemeVardi) { this.denemeVardi = false; elKamera.position.set(0, 0, 0); elKamera.quaternion.identity(); elKamera.fov = this.denemeFov || 62; elKamera.updateProjectionMatrix(); }
  }
}
const SIFIR = [0, 0], KIMLIK = new THREE.Matrix4();
// İnceleme hareketi (özgün koreografi). z: [a yükseliş sonu, a iniş başı, a iniş sonu, b yükseliş başı, b yükseliş sonu, b iniş başı, b iniş sonu] (0..1 ilerleme);
// a ve b: [yuvarlanma, yunuslama, sapma (derece), ileri, sola, yukarı (inç)]; sal: elde hafif oynatma (derece).
const INCELE_SURE = { tufek: 3.6, hafif: 3.6, tabanca: 3.0, nisanci: 3.9, bicak: 2.8, bomba: 2.6 };
const INCELE = {
  tufek:   { z: [0.13, 0.40, 0.52, 0.42, 0.56, 0.80, 0.97], a: [58, 12, 34, -2.4, 5.2, 2.6], b: [-52, 30, 10, -3.4, 3.6, 4.4], sal: 2.6 },
  hafif:   { z: [0.13, 0.40, 0.52, 0.42, 0.56, 0.80, 0.97], a: [60, 12, 34, -2.2, 5.0, 2.6], b: [-54, 30, 10, -3.2, 3.6, 4.4], sal: 2.8 },
  nisanci: { z: [0.14, 0.42, 0.54, 0.44, 0.58, 0.81, 0.97], a: [46, 10, 28, -2.0, 4.6, 2.2], b: [-40, 24, 8, -3.0, 3.2, 3.8], sal: 1.8 },
  tabanca: { z: [0.14, 0.42, 0.54, 0.44, 0.58, 0.80, 0.97], a: [72, 8, 30, -1.5, 4.2, 2.2], b: [-64, 24, 6, -2.0, 3.0, 3.4], sal: 3.4 },
  bicak:   { z: [0.16, 0.44, 0.56, 0.46, 0.60, 0.80, 0.97], a: [80, -18, 22, -1.0, 5.0, 4.5], b: [-70, -10, 8, -1.0, 4.0, 5.0], sal: 3.0 },
  bomba:   { z: [0.16, 0.44, 0.56, 0.46, 0.60, 0.80, 0.97], a: [30, 12, 46, -1.0, 4.2, 2.6], b: [-34, 18, -40, -1.0, 3.4, 3.0], sal: 3.0 }
};
