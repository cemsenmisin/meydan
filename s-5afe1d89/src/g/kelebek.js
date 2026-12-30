// Meydan: kelebek bıçağın elde çevrilmesi. Özgün koreografi: gerçek kelebek bıçağın mekaniğinden (iki sap, iki pim, her biri 0..180 derece) kurulur.
// El uzayı = silah uzayı: x uç yönü, y avucun baktığı yön, z başparmak tarafı. Bıçak xz düzleminde çevrilir; artı açı uçtan başparmak tarafına doğrudur.
import * as THREE from 'three';
import { KEL } from './silah_model.js';

const DER = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const yum = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

// Kanal: [an (sn), değer, geçiş]. Geçiş: yok = yumuşak kalkar ve durur; 1 = hızlanarak varır, durdurucuya çarpıp az geri seker; 2 = sabit hız; 3 = hızlı kalkar, yavaşlar; 4 = durgun başlar, hızlanır (düşüş).
export function iz(L, t) {
  if (!L) return 0;
  let i = 0; while (i < L.length && L[i][0] <= t) i++;
  if (i === 0) return L[0][1];
  const a = L[i - 1], b = L[i]; let sek = 0;
  if (a[2] === 1 && i > 1) { const u = (t - a[0]) / 0.1; if (u < 1) sek = Math.sign(L[i - 2][1] - a[1]) * 11 * Math.sin(Math.PI * u) * (1 - u); }
  if (!b) return a[1] + sek;
  const u = (t - a[0]) / (b[0] - a[0]), k = b[2] === 1 ? Math.pow(u, 1.6) : b[2] === 2 ? u : b[2] === 3 ? 1 - (1 - u) * (1 - u) : b[2] === 4 ? u * u : yum(u);
  return a[1] + (b[1] - a[1]) * k + sek;
}

// Elin duruşları (görüş uzayı: x ileri, y sol, z yukarı). p: elin yeri, u: ucun yönü, a: avucun baktığı yön, d: dirsek. "hazir" modelin kendi duruşudur.
const POZ = {
  alt: { p: [15.5, -8.5, -15.5], u: [0.72, 0.1, 0.6], a: [-0.5, 0.55, 0.55], d: [4, -12, -17] },
  cek: { p: [16.6, -5.0, -6.9], u: [0.2, 0.24, 0.95], a: [-0.93, -0.05, 0.2], d: [8, -14, -12] },
  on: { p: [16.2, -3.9, -5.3], u: [0.1, 0.16, 0.98], a: [-0.96, -0.12, 0.1], d: [9, -14.5, -11.5] },
  sag: { p: [16.4, -4.6, -4.4], u: [0.16, -0.22, 0.96], a: [-0.9, 0.35, 0.22], d: [8, -14, -12] },
  goster: { p: [15.8, -4.9, -4.5], u: [0.16, 0.78, 0.6], a: [-0.9, 0.02, 0.4], d: [7, -14, -12] }
};

// Hareketler. al: namlunun üst saba göre açısı, be: alt sabın namluya göre açısı (0 açık, 180 kapalı). bil: bileğin çevirme düzlemindeki dönüşü,
// kiv: uç ekseni çevresinde, egi: parmak ekseni çevresinde (elle birlikte). don: bıçağın parmakta fırıl dönüşü, yuv: işaret parmağının üstünden yuvarlanışı,
// hav: elden yukarı havalanışı (inç). par: parmakların açıklığı (0 yumruk, 1 açık), bas: başparmağın bıçağı bırakması. ses: ek sesler [an, ad].
const HAREKET = {
  cek1: { sure: 1.0, poz: [[0, 'alt'], [0.26, 'cek'], [0.62, 'cek'], [0.98, 'hazir']],
    al: [[0.2, 180], [0.42, 0, 1]], be: [[0.24, 180], [0.5, 0, 1]], bil: [[0, 30], [0.16, 38], [0.4, -30], [0.66, 6], [0.98, 0]], kiv: [[0, 40], [0.3, 0]], par: [[0.1, 0.2], [0.22, 1], [0.46, 1], [0.58, 0]] },
  cek2: { sure: 1.0, poz: [[0, 'alt'], [0.24, 'cek'], [0.7, 'on'], [0.99, 'hazir']],
    al: [[0.08, 0], [0.3, 180, 1], [0.44, 180], [0.64, 0, 1]], be: [[0.04, 0], [0.26, 180, 1], [0.48, 180], [0.7, 0, 1]], bil: [[0, -30], [0.24, 36], [0.44, 30], [0.62, -26], [0.96, 0]], par: [[0, 1], [0.66, 1], [0.78, 0]] },
  yelpaze: { sure: 3.6, poz: [[0, 'hazir'], [0.3, 'on'], [0.9, 'sag'], [1.4, 'on'], [2.05, 'on'], [2.42, 'goster'], [3.08, 'goster'], [3.58, 'hazir']], kiv: [[2.2, 0], [2.6, -24], [3.05, 34], [3.5, 0]],
    al: [[0.34, 0], [0.58, 180, 1], [0.72, 180], [0.96, 0, 1], [1.1, 0], [1.34, 180, 1], [1.76, 180], [2.0, 0, 1]],
    be: [[0.28, 0], [0.54, 180, 1], [0.76, 180], [1.02, 0, 1], [1.04, 0], [1.3, 180, 1], [1.8, 180], [2.06, 0, 1]],
    bil: [[0.1, 0], [0.28, -16], [0.5, 34], [0.72, 30], [0.94, -22], [1.08, -18], [1.3, 34], [1.6, 8], [1.76, 26], [1.98, -26], [2.3, 0]], don: [[1.38, 0], [1.78, 360]],
    par: [[0.16, 0], [0.28, 1], [1.98, 1], [2.14, 0]] },
  devir: { sure: 3.75, poz: [[0, 'hazir'], [0.3, 'on'], [1.2, 'on'], [1.7, 'sag'], [2.2, 'on'], [2.58, 'goster'], [3.22, 'goster'], [3.73, 'hazir']], kiv: [[2.36, 0], [2.76, -24], [3.2, 34], [3.65, 0]],
    al: [[0.32, 0], [0.56, 180, 1], [1.1, 180], [1.34, 0, 1], [1.5, 0], [1.74, 180, 1], [1.9, 180], [2.14, 0, 1]],
    be: [[0.28, 0], [0.52, 180, 1], [1.14, 180], [1.4, 0, 1], [1.46, 0], [1.7, 180, 1], [1.94, 180], [2.2, 0, 1]],
    yuv: [[0.6, 0], [1.08, -360]], bas: [[0.52, 0], [0.62, 1], [0.98, 1], [1.08, 0]], bil: [[0.1, 0], [0.28, -16], [0.5, 30], [0.9, 0], [1.1, 28], [1.32, -24], [1.48, -16], [1.7, 34], [1.9, 28], [2.12, -26], [2.4, 0]], egi: [[0.56, 0], [0.8, -18], [1.1, 0]],
    par: [[0.16, 0], [0.28, 1], [2.14, 1], [2.3, 0]] },
  hava: { sure: 3.7, poz: [[0, 'hazir'], [0.3, 'on'], [2.1, 'on'], [2.5, 'goster'], [3.16, 'goster'], [3.68, 'hazir']], kiv: [[2.3, 0], [2.7, -24], [3.14, 34], [3.6, 0]],
    al: [[0.32, 0], [0.56, 180, 1], [1.02, 180], [1.3, 0, 1], [1.6, 0], [1.84, 180, 1], [1.92, 180], [2.12, 0, 1]],
    be: [[0.28, 0], [0.52, 180, 1], [1.06, 180], [1.36, 0, 1], [1.56, 0], [1.8, 180, 1], [1.96, 180], [2.18, 0, 1]],
    don: [[0.78, 0], [1.34, 720, 2]], hav: [[0.78, 0], [1.06, 8.5, 3], [1.34, 0, 4]], bas: [[0.68, 0], [0.78, 1], [1.26, 1], [1.36, 0]], el: [[0.56, 0], [0.68, -1.6], [0.8, 0.9], [1.0, 0], [1.3, 0.2], [1.4, -1.3], [1.6, 0]],
    bil: [[0.1, 0], [0.28, -16], [0.5, 30], [0.7, 0], [1.4, 0], [1.6, -16], [1.82, 34], [1.92, 28], [2.1, -26], [2.4, 0]],
    par: [[0.16, 0], [0.28, 1], [0.5, 1], [0.6, 0.35], [0.76, 1], [1.32, 1], [1.42, 0.3], [1.56, 1], [2.12, 1], [2.26, 0]], ses: [[0.76, 'savur'], [1.36, 'tut']] }
};
const CEKME = ['cek1', 'cek2'], INCELEME = ['yelpaze', 'devir', 'hava'];
// Sesler: namlu ya da sap durdurucuya varınca (0: açılış tıkı, 180: kapanış tıkı).
for (const h of Object.values(HAREKET)) h.olay = [h.al, h.be].flatMap(L => L.filter(k => k[2] === 1).map(k => [k[0], k[1] === 0 ? 'ac' : 'kap'])).concat(h.ses || []).sort((a, b) => a[0] - b[0]);

const PARMAK_C = V(1.15, -0.15, -0.35), YUVAR_C = V(1.9, -0.95, 0);   // don ve yuv dönüşlerinin ekseninin geçtiği yer (işaret parmağının içi ve üstü)
export class Kelebek {
  constructor(tanim) {
    const d = tanim.durus, q = Q().setFromEuler(new THREE.Euler((d.roll || 0) * DER, -d.pitch * DER, d.yaw * DER, 'ZYX')), m = new THREE.Matrix4();
    this.poz = { hazir: { p: V(...d.p), q, d: V(4, -11.5, -9.5) } };
    for (const ad in POZ) { const o = POZ[ad], u = V(...o.u).normalize(), a = V(...o.a); a.addScaledVector(u, -a.dot(u)).normalize(); this.poz[ad] = { p: V(...o.p), q: Q().setFromRotationMatrix(m.makeBasis(u, a, u.clone().cross(a))), d: V(...o.d) }; }
    this.s = { p: V(), q: Q(), d: V(), al: 0, be: 0, gp: V(), gq: Q(), par: 0, bas: 0 };
    this.har = null; this.an = 0; this.son = { cek: -1, incele: -1 }; this.g = { q: Q(), v: V() };
  }
  get hareketler() { return HAREKET; }
  get incelemede() { return INCELEME.includes(this.har); }
  // Yeni hareket seçilir: aynı hareket art arda gelmez.
  sec(tur) {
    const L = tur === 'cek' ? CEKME : INCELEME; let i = (Math.random() * L.length) | 0; if (i === this.son[tur]) i = (i + 1) % L.length;
    this.son[tur] = i; this.har = L[i]; this.an = -1; return HAREKET[this.har].sure;
  }
  // Hareketin "an" saniyesindeki durum. ses: önceki andan bu yana geçen tıklar için çağrılır.
  hesapla(har, an, ses) {
    const h = HAREKET[har], s = this.s, g = this.g, L = h.poz; let i = 0;
    while (i < L.length && L[i][0] <= an) i++;
    const A = this.poz[L[Math.max(0, i - 1)][1]], B = this.poz[L[Math.min(L.length - 1, i)][1]], u = i > 0 && i < L.length ? yum((an - L[i - 1][0]) / (L[i][0] - L[i - 1][0])) : 0;
    s.p.lerpVectors(A.p, B.p, u); s.q.slerpQuaternions(A.q, B.q, u); s.d.lerpVectors(A.d, B.d, u); s.p.z += iz(h.el, an);
    s.q.multiply(g.q.setFromAxisAngle(Y, -iz(h.bil, an) * DER)).multiply(g.q.setFromAxisAngle(X, iz(h.kiv, an) * DER)).multiply(g.q.setFromAxisAngle(Z, iz(h.egi, an) * DER));
    s.al = iz(h.al, an); s.be = iz(h.be, an); s.par = iz(h.par, an); s.bas = iz(h.bas, an);
    // bıçağın ele göre yeri: kapanırken üst üste binen saplar avucun ortasında kalsın diye parmaklara doğru kayar; sonra fırıl, yuvarlanma, havalanma
    const don = iz(h.don, an), yuv = iz(h.yuv, an), hav = iz(h.hav, an);
    s.gq.setFromAxisAngle(Y, -don * DER); s.gp.set(0, 0, -KEL.d * (1 - Math.cos(s.al * DER))).sub(PARMAK_C).applyQuaternion(s.gq).add(PARMAK_C);
    if (yuv) { g.q.setFromAxisAngle(Z, yuv * DER); s.gp.sub(YUVAR_C).applyQuaternion(g.q).add(YUVAR_C); s.gp.x += 1.5 * Math.sin(yuv * DER / 2) ** 2; s.gq.premultiply(g.q); }   // parmakların üstünden aşar
    if (hav) s.gp.add(g.v.set(0, 0, hav).applyQuaternion(g.q.copy(s.q).invert()));
    if (ses && an - this.an < 0.3 + (this.an < 0 ? 1 : 0)) for (const [t, ad] of h.olay) if (t > this.an && t <= an) ses(ad);
    this.an = an; return s;
  }
  // Parçaları yerleştirir. w: hareketin payı (1 tam, 0 açık ve elde duran bıçak).
  uygula(md, w) {
    const s = this.s, al = s.al * w * DER, be = s.be * w * DER, a = md.parca.agiz, b = md.parca.sap, k = 2 * KEL.d, g = md.grup;
    a.rotation.y = -al; b.position.set(KEL.px + k * Math.sin(al), 0, KEL.d - k * Math.cos(al)); b.rotation.y = -al - be;
    if (w > 0) { g.position.copy(s.gp).multiplyScalar(w); g.quaternion.identity().slerp(s.gq, w); } else { g.position.set(0, 0, 0); g.quaternion.identity(); }
  }
}
export { HAREKET };
