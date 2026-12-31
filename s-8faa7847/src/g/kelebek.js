// Meydan: kelebek bıçağın elde çevrilmesi. Özgün koreografi: gerçek kelebek bıçağın mekaniğinden (iki sap, iki pim, her biri 0..180 derece) kurulur.
// El uzayı = silah uzayı: x uç yönü, y avucun baktığı yön, z başparmak tarafı. Bıçak xz düzleminde çevrilir; artı açı uçtan başparmak tarafına doğrudur.
import * as THREE from 'three';
import { KEL } from './silah_model.js';

const DER = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const yum = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

// Kanal: [an (sn), değer, geçiş]. Geçiş: yok = yumuşak kalkar ve durur; 1 = hızlanarak varır, durdurucuya çarpıp az geri seker; 2 = sabit hız; 3 = hızlı kalkar, yavaşlar; 4 = durgun başlar, hızlanır (düşüş);
// 5 = anahtarda durmaz, içinden geçer (dördüncü değer: o andaki hız; yoksa komşularından bulunur, uçta sıfırdır).
const egim = (L, i) => { const k = L[i]; if (k[3] !== undefined) return k[3]; const a = L[i - 1], b = L[i + 1]; return a && b ? (b[1] - a[1]) / (b[0] - a[0]) : 0; };
export function iz(L, t) {
  if (!L) return 0;
  let i = 0; while (i < L.length && L[i][0] <= t) i++;
  if (i === 0) return L[0][1];
  const a = L[i - 1], b = L[i]; let sek = 0;
  if (a[2] === 1 && i > 1) { const u = (t - a[0]) / 0.1; if (u < 1) sek = Math.sign(L[i - 2][1] - a[1]) * 11 * Math.sin(Math.PI * u) * (1 - u); }
  if (!b) return a[1] + sek;
  const T = b[0] - a[0], u = (t - a[0]) / T;
  if (b[2] === 5) { const v = u * u, w = v * u; return (2 * w - 3 * v + 1) * a[1] + (w - 2 * v + u) * T * egim(L, i - 1) + (3 * v - 2 * w) * b[1] + (w - v) * T * egim(L, i) + sek; }
  const k = b[2] === 1 ? Math.pow(u, 1.6) : b[2] === 2 ? u : b[2] === 3 ? 1 - (1 - u) * (1 - u) : b[2] === 4 ? u * u : yum(u);
  return a[1] + (b[1] - a[1]) * k + sek;
}

// Elin duruşları (görüş uzayı: x ileri, y sol, z yukarı). p: elin yeri, u: ucun yönü, a: avucun baktığı yön, d: dirsek. "hazir" modelin kendi duruşudur.
const POZ = {
  alt: { p: [15.5, -8.5, -15.5], u: [0.72, 0.1, 0.6], a: [-0.5, 0.55, 0.55], d: [4, -12, -17] },
  cek: { p: [16.6, -5.0, -6.9], u: [0.2, 0.24, 0.95], a: [-0.93, -0.05, 0.2], d: [8, -14, -12] },
  on: { p: [16.2, -3.9, -5.3], u: [0.1, 0.16, 0.98], a: [-0.96, -0.12, 0.1], d: [9, -14.5, -11.5] },
  sag: { p: [16.4, -4.6, -4.4], u: [0.16, -0.22, 0.96], a: [-0.9, 0.35, 0.22], d: [8, -14, -12] },
  fir: { p: [15.9, -3.6, -4.3], u: [0.3, 0.3, 0.9], a: [-0.9, -0.2, 0.36], d: [9, -14.5, -11.5] },   // parmak ucu göze döner: dönen bıçak yandan görünür
  tut: { p: [16.4, -4.1, -5.9], u: [0.16, 0.3, 0.94], a: [-0.88, -0.1, 0.46], d: [9, -14.5, -12] }   // avuç yukarı bakar
};

// Hareketler. al: namlunun üst saba göre açısı, be: alt sabın namluya göre açısı (0 açık, 180 kapalı). bil: bileğin çevirme düzlemindeki dönüşü,
// kiv: uç ekseni çevresinde, egi: parmak ekseni çevresinde (elle birlikte). don: bıçağın parmakta fırıl dönüşü, yuv: işaret parmağının üstünden yuvarlanışı,
// hav: elden yukarı havalanışı (inç), el: elin yukarı aşağı oynayışı. ses: ek sesler [an, ad].
// Parmaklar: tek (baş, işaret ve orta parmak sapı kıstırır), dalga [açılış, kapanış] çiftleri (parmaklar serçeden başlayarak sırayla açılır, işaretten başlayarak kapanır),
// p0 (işaret parmağının ayrıca uzanması), par (bütün el düz: havadan yakalarken), bas (başparmak bırakır).
// İnceleme zinciri: gir → gövde (F basılı ya da yeniden basıldıysa bir gövde daha) → cik. Bütün gövdeler aynı düğümde başlar ve biter: el "on" duruşunda, bıçak açık,
// bilek sıfırdan aynı hızla (UC) geçerken; böylece arka arkaya durmadan bağlanırlar.
const UC = -170, G5 = (...L) => L.map(([t, v, m]) => (m === undefined ? [t, v, 5] : [t, v, 5, m]));   // G5: içinden geçilen kanal
const HAREKET = {
  cek1: { sure: 1.0, poz: [[0, 'alt'], [0.26, 'cek'], [0.62, 'cek'], [0.98, 'hazir']],
    al: [[0.18, 180], [0.38, 0, 1]], be: [[0.22, 180], [0.46, 0, 1]], bil: G5([0, 30], [0.15, 44], [0.38, -34], [0.56, 12], [0.76, -4], [0.98, 0]), kiv: G5([0, 40], [0.3, -6], [0.56, 4], [0.9, 0]),
    tek: [[0.06, 0.6], [0.16, 1], [0.5, 1], [0.66, 0]], dalga: [[0.1, 0.42]] },
  cek2: { sure: 1.0, poz: [[0, 'alt'], [0.24, 'cek'], [0.7, 'on'], [0.99, 'hazir']],
    al: [[0.08, 0], [0.26, 180, 1], [0.42, 180], [0.57, 0, 1]], be: [[0.04, 0], [0.21, 180, 1], [0.46, 180], [0.63, 0, 1]], bil: G5([0, -30], [0.2, 42], [0.42, 22], [0.56, -34], [0.74, 10], [0.96, 0]), kiv: G5([0, 24], [0.3, -14], [0.6, 10], [0.92, 0]),
    tek: [[0, 1], [0.66, 1], [0.8, 0]], dalga: [[0, 0.3], [0.36, 0.6]] },
  gir: { sure: 0.24, poz: [[0, 'hazir'], [0.22, 'on']], tek: [[0.04, 0], [0.2, 1]], bil: G5([0, 0], [0.12, 13], [0.24, 0, UC]) },
  cik: { sure: 0.36, poz: [[0, 'on'], [0.34, 'hazir']], tek: [[0.08, 1], [0.28, 0]], bil: G5([0, 0, UC], [0.1, -11], [0.24, 5], [0.36, 0]), kiv: G5([0, 0], [0.16, 11], [0.36, 0]) },
  // Sekiz: bilek sağa sola yatarken bıçak iki yana iki kez kapanıp açılır
  sekiz: { govde: true, sure: 1.44, poz: [[0, 'on'], [0.36, 'sag'], [0.74, 'on'], [1.08, 'sag'], [1.44, 'on']],
    be: [[0, 0], [0.13, 180, 1], [0.36, 180], [0.49, 0, 1], [0.72, 0], [0.85, 180, 1], [1.08, 180], [1.21, 0, 1]],
    al: [[0.05, 0], [0.19, 180, 1], [0.41, 180], [0.55, 0, 1], [0.77, 0], [0.91, 180, 1], [1.13, 180], [1.27, 0, 1]],
    bil: G5([0, 0, UC], [0.10, -34], [0.28, 38], [0.46, -30], [0.64, 40], [0.82, -34], [1.0, 38], [1.18, -30], [1.34, 13], [1.44, 0, UC]),
    kiv: G5([0, 0], [0.19, 26], [0.37, -22], [0.55, 26], [0.73, -22], [0.91, 26], [1.09, -22], [1.27, 14], [1.44, 0]),
    el: G5([0, 0], [0.18, 0.4], [0.36, -0.3], [0.54, 0.4], [0.72, -0.3], [0.9, 0.4], [1.08, -0.3], [1.26, 0.3], [1.44, 0]), dalga: [[0.02, 0.2], [0.38, 0.56], [0.74, 0.92], [1.10, 1.24]] },
  // Fırıldak: kapalı bıçak uzanan işaret parmağının üstünde üç tur döner
  firildak: { govde: true, sure: 1.32, poz: [[0, 'on'], [0.5, 'fir'], [0.86, 'fir'], [1.32, 'on']],
    be: [[0, 0], [0.12, 180, 1], [0.98, 180], [1.12, 0, 1]], al: [[0.04, 0], [0.17, 180, 1], [1.02, 180], [1.16, 0, 1]],
    bas: [[0.16, 0], [0.22, 1], [0.94, 1], [1.02, 0]], p0: [[0.14, 0], [0.22, 0.75], [0.96, 0.75], [1.05, 0]], dalga: [[0.02, 1.08]],
    don: [[0.20, 0], [0.34, 200, 4], [0.86, 980, 2], [1.00, 1080, 3]],
    bil: G5([0, 0, UC], [0.12, -28], [0.26, 24], [0.6, 8], [0.9, 24], [1.08, -26], [1.22, 12], [1.32, 0, UC]), egi: G5([0.2, 0], [0.6, -16], [1.0, 0]), el: G5([0.12, 0], [0.24, -0.6], [0.58, 0.35], [1.0, -0.5], [1.32, 0]) },
  // Kule: bıçak üç tur dönerek göz hizasına atılır, düz elle yakalanır
  kule: { govde: true, sure: 1.52, poz: [[0, 'on'], [0.4, 'tut'], [1.02, 'tut'], [1.52, 'on']],
    be: [[0, 0], [0.12, 180, 1], [1.10, 180], [1.24, 0, 1]], al: [[0.04, 0], [0.17, 180, 1], [1.16, 180], [1.30, 0, 1]],
    el: G5([0.12, 0], [0.25, -2.4], [0.36, 1.6], [0.56, 0.4], [0.94, 0.3], [1.04, -2.0], [1.22, 0.3], [1.52, 0]),
    bas: [[0.28, 0], [0.34, 1], [0.97, 1], [1.03, 0]], par: [[0.26, 0], [0.35, 1], [0.6, 0.72], [0.88, 1], [0.95, 1], [1.05, 0]], dalga: [[0.02, 0.18], [1.12, 1.27]],
    hav: [[0.34, 0], [0.66, 7.8, 3], [0.98, 0, 4]], don: [[0.34, 0], [0.98, 1080, 2]], kiv: G5([0.2, 0], [0.36, -40], [0.9, -44], [1.1, -14], [1.32, 0]),
    bil: G5([0, 0, UC], [0.12, -24], [0.29, -38], [0.37, 26], [0.6, 8], [0.96, 6], [1.06, -22], [1.24, 16], [1.42, 14], [1.52, 0, UC]), ses: [[0.34, 'savur'], [1.0, 'tut']] },
  // Yelpaze: kapanır açılır, kapalıyken bir tur fırıl, yine açılır
  yelpaze: { govde: true, sure: 1.46, poz: [[0, 'on'], [0.55, 'sag'], [1.0, 'fir'], [1.46, 'on']],
    be: [[0, 0], [0.13, 180, 1], [0.32, 180], [0.45, 0, 1], [0.58, 0], [0.71, 180, 1], [1.12, 180], [1.25, 0, 1]], al: [[0.04, 0], [0.18, 180, 1], [0.29, 180], [0.42, 0, 1], [0.62, 0], [0.76, 180, 1], [1.09, 180], [1.21, 0, 1]],
    don: [[0.76, 0], [1.08, 360]], bas: [[0.74, 0], [0.8, 1], [1.02, 1], [1.08, 0]], p0: [[0.72, 0], [0.8, 0.7], [1.03, 0.7], [1.11, 0]], dalga: [[0.02, 0.19], [0.3, 0.48], [0.6, 1.18]],
    bil: G5([0, 0, UC], [0.1, -32], [0.26, 36], [0.44, -28], [0.6, -14], [0.78, 34], [1.02, 24], [1.2, -28], [1.36, 13], [1.46, 0, UC]), kiv: G5([0, 0], [0.24, 18], [0.5, -16], [0.8, 14], [1.1, -8], [1.46, 0]), el: G5([0.5, 0], [0.76, -0.6], [0.94, 0.3], [1.2, 0]) },
  // Devir: kapalı bıçak işaret parmağının üstünden aşıp avuca döner
  devir: { govde: true, sure: 1.26, poz: [[0, 'on'], [0.5, 'tut'], [0.8, 'fir'], [1.26, 'on']],
    be: [[0, 0], [0.12, 180, 1], [0.9, 180], [1.04, 0, 1]], al: [[0.04, 0], [0.17, 180, 1], [0.87, 180], [1.0, 0, 1]],
    yuv: [[0.24, 0], [0.78, -360]], bas: [[0.18, 0], [0.25, 1], [0.7, 1], [0.78, 0]], p0: [[0.18, 0], [0.28, 0.6], [0.7, 0.6], [0.8, 0]], dalga: [[0.02, 0.16], [0.24, 0.74], [0.86, 0.98]],
    bil: G5([0, 0, UC], [0.12, -28], [0.3, 26], [0.54, -4], [0.8, 28], [0.98, -26], [1.15, 13], [1.26, 0, UC]), egi: G5([0.18, 0], [0.45, -22], [0.84, 0]), el: G5([0.14, 0], [0.26, -0.8], [0.5, 0.5], [0.8, -0.5], [1.1, 0]) }
};
const CEKME = ['cek1', 'cek2'], GOVDE = Object.keys(HAREKET).filter(k => HAREKET[k].govde);
// Sesler: namlu ya da sap durdurucuya varınca (0: açılış tıkı, 180: kapanış tıkı); alt sap savrulmaya başlarken kısa bir hışırtı.
for (const h of Object.values(HAREKET)) h.olay = [h.al, h.be].flatMap(L => (L || []).filter(k => k[2] === 1).map(k => [k[0], k[1] === 0 ? 'ac' : 'kap'])).concat((h.be || []).flatMap((k, i) => (k[2] === 1 ? [[h.be[i - 1][0], 'es']] : [])), h.ses || []).sort((a, b) => a[0] - b[0]);
// Parmağın açıklığı (0 yumruk, 1 açık); i: 0 işaret, 3 serçe.
function dalga(D, t, i) { let w = 0; if (D) for (const [ac, kap] of D) w = Math.max(w, yum((t - ac - (3 - i) * 0.026) / 0.09) * (1 - yum((t - kap - i * 0.022) / 0.085))); return w; }

const PARMAK_C = V(1.15, -0.15, -0.35), YUVAR_C = V(1.9, -0.95, 0);   // don ve yuv dönüşlerinin ekseninin geçtiği yer (işaret parmağının içi ve üstü)
export class Kelebek {
  constructor(tanim) {
    const d = tanim.durus, q = Q().setFromEuler(new THREE.Euler((d.roll || 0) * DER, -d.pitch * DER, d.yaw * DER, 'ZYX')), m = new THREE.Matrix4();
    this.poz = { hazir: { p: V(...d.p), q, d: V(4, -11.5, -9.5) } };
    for (const ad in POZ) { const o = POZ[ad], u = V(...o.u).normalize(), a = V(...o.a); a.addScaledVector(u, -a.dot(u)).normalize(); this.poz[ad] = { p: V(...o.p), q: Q().setFromRotationMatrix(m.makeBasis(u, a, u.clone().cross(a))), d: V(...o.d) }; }
    this.s = { p: V(), q: Q(), d: V(), al: 0, be: 0, gp: V(), gq: Q(), par: 0, bas: 0, tek: 0, f: [0, 0, 0, 0] };
    this.har = null; this.an = 0; this.saat = 0; this.bitti = false; this.sabit = null; this.sonCek = -1; this.sonGovde = ''; this.g = { q: Q(), v: V(), v2: V() }; this.izler = null;
  }
  get hareketler() { return HAREKET; }
  get govdeler() { return GOVDE; }
  get incelemede() { return this.har === 'gir' || this.har === 'cik' || !!(HAREKET[this.har] && HAREKET[this.har].govde); }
  sec() { let i = (Math.random() * CEKME.length) | 0; if (i === this.sonCek) i = (i + 1) % CEKME.length; this.sonCek = i; this.har = CEKME[i]; this.an = -1; return HAREKET[this.har].sure; }   // çekiş: aynısı art arda gelmez
  govdeSec() { const L = GOVDE.filter(k => k !== this.sonGovde); return (this.sonGovde = L[(Math.random() * L.length) | 0]); }
  basla() { this.har = 'gir'; this.saat = 0; this.an = -1; this.bitti = false; }
  // İnceleme zincirini dt kadar ilerletir. tut: F basılı ya da az önce yeniden basıldı → gövde bitince bir gövde daha.
  ilerle(dt, tut, ses) {
    if (this.sabit) return this.hesapla(this.sabit[0], this.sabit[1], null);   // denetim: verilen hareketin verilen anı
    this.saat += dt;
    while (this.saat >= HAREKET[this.har].sure) {
      const son = HAREKET[this.har].sure; this.hesapla(this.har, son, ses);
      if (this.har === 'cik') { this.bitti = true; this.saat = son; return this.s; }
      this.saat -= son; this.har = this.har === 'gir' || tut ? this.govdeSec() : 'cik'; this.an = -1;
    }
    return this.hesapla(this.har, this.saat, ses);
  }
  // Bıçağın ele göre durumu: kapanırken üst üste binen saplar avucun ortasında kalsın diye parmaklara doğru kayar; sonra fırıl, yuvarlanma, havalanma. Dönüş: [al, be, hav]
  bicak(h, an, gp, gq) {
    const g = this.g, al = iz(h.al, an), don = iz(h.don, an), yuv = iz(h.yuv, an);
    gq.setFromAxisAngle(Y, -don * DER); gp.set(0, 0, -KEL.d * (1 - Math.cos(al * DER))).sub(PARMAK_C).applyQuaternion(gq).add(PARMAK_C);
    if (yuv) { g.q.setFromAxisAngle(Z, yuv * DER); gp.sub(YUVAR_C).applyQuaternion(g.q).add(YUVAR_C); gp.x += 1.5 * Math.sin(yuv * DER / 2) ** 2; gq.premultiply(g.q); }   // parmakların üstünden aşar
    return al;
  }
  // Hareketin "an" saniyesindeki durum. ses: önceki andan bu yana geçen olaylar için çağrılır.
  hesapla(har, an, ses) {
    const h = HAREKET[har], s = this.s, g = this.g, L = h.poz; let i = 0;
    while (i < L.length && L[i][0] <= an) i++;
    const A = this.poz[L[Math.max(0, i - 1)][1]], B = this.poz[L[Math.min(L.length - 1, i)][1]], u = i > 0 && i < L.length ? yum((an - L[i - 1][0]) / (L[i][0] - L[i - 1][0])) : 0, bil = iz(h.bil, an), el = iz(h.el, an);
    s.p.lerpVectors(A.p, B.p, u); s.q.slerpQuaternions(A.q, B.q, u); s.d.lerpVectors(A.d, B.d, u); s.p.z += el; s.d.z += el * 0.5; s.d.y -= bil * 0.03;   // dirsek eli izler
    s.q.multiply(g.q.setFromAxisAngle(Y, -bil * DER)).multiply(g.q.setFromAxisAngle(X, iz(h.kiv, an) * DER)).multiply(g.q.setFromAxisAngle(Z, iz(h.egi, an) * DER));
    s.par = iz(h.par, an); s.bas = iz(h.bas, an); s.tek = h.tek ? iz(h.tek, an) : h.govde ? 1 : 0; for (let k = 0; k < 4; k++) s.f[k] = dalga(h.dalga, an, k); s.f[0] = Math.max(s.f[0] * 0.3, iz(h.p0, an));
    s.al = this.bicak(h, an, s.gp, s.gq); s.be = iz(h.be, an); const hav = iz(h.hav, an);
    if (hav) s.gp.add(g.v.set(0, 0, hav).applyQuaternion(g.q.copy(s.q).invert()));
    if (ses && an - this.an < 0.3 + (this.an < 0 ? 1 : 0)) for (const [t, ad] of h.olay) if (t > this.an && t <= an) ses(ad);
    this.an = an; this.simdi = har; return s;
  }
  yerlestir(g, a, b, al, be, gp, gq, w) {
    const k = 2 * KEL.d; al *= w * DER; be *= w * DER; a.rotation.y = -al; b.position.set(KEL.px + k * Math.sin(al), 0, KEL.d - k * Math.cos(al)); b.rotation.y = -al - be;
    if (w > 0) { g.position.copy(gp).multiplyScalar(w); g.quaternion.identity().slerp(gq, w); } else { g.position.set(0, 0, 0); g.quaternion.identity(); }
  }
  izGizle() { if (this.izler) for (const o of this.izler) o.g.visible = false; }   // bıçak elden gidince (silah değişti, dürbün, ölüm) izi de gider
  // Parçaları yerleştirir. w: hareketin payı (1 tam, 0 açık ve elde duran bıçak). Hızlı dönerken arkasında üç soluk iz kalır (hareket bulanıklığı).
  uygula(md, w) {
    const s = this.s; this.yerlestir(md.grup, md.parca.agiz, md.parca.sap, s.al, s.be, s.gp, s.gq, w);
    if (!this.izler) this.izler = [0.17, 0.11, 0.06].map(op => {
      const g = md.grup.clone(true), mat = new THREE.MeshBasicMaterial({ color: 0xaebbd0, transparent: true, opacity: op, depthWrite: false }); g.traverse(q => { if (q.isMesh) { q.material = mat; q.castShadow = false; q.renderOrder = 3; } });
      g.visible = false; md.grup.parent.add(g); return { g, a: g.children[md.grup.children.indexOf(md.parca.agiz)], b: g.children[md.grup.children.indexOf(md.parca.sap)], op, mat, p: V(), q: Q() };
    });
    const h = w === 1 && this.simdi && HAREKET[this.simdi], g = this.g; let hiz = 0;
    if (h) { const t = Math.max(0, this.an - 0.01), al = iz(h.al, t), be = iz(h.be, t); hiz = (Math.abs(s.al - al) + Math.abs(s.be - be) + Math.abs(iz(h.don, this.an) - iz(h.don, t)) + Math.abs(iz(h.yuv, this.an) - iz(h.yuv, t))) / 0.01; }
    const guc = Math.min(1, Math.max(0, (hiz - 450) / 700));
    this.izler.forEach((o, i) => {
      o.g.visible = guc > 0 && md.grup.visible; if (!o.g.visible) return;
      const t = Math.max(0, this.an - (i + 1) * 0.0075), al = this.bicak(h, t, o.p, o.q), hav = iz(h.hav, t); if (hav) o.p.add(g.v.set(0, 0, hav).applyQuaternion(g.q.copy(s.q).invert()));
      o.mat.opacity = o.op * guc; this.yerlestir(o.g, o.a, o.b, al, iz(h.be, t), o.p, o.q, 1);
    });
  }
}
export { HAREKET };
