// Meydan: silah modelleri. Hepsi kodla kurulur: özgün tasarımlardır, gerçek bir markanın ya da başka bir oyunun modeli değildir.
// Silah uzayı: x ileri (namlu yönü), y sol, z yukarı; 1 birim = 1 oyun birimi (yaklaşık 2,54 cm). Başlangıç noktası: kabzanın üst ortası (bıçakta sapın ortası).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DER = Math.PI / 180;

// ---------- parça yardımcıları ----------
// Yan görünüşten (x ileri, z yukarı) çizilen çokgen, y yönünde "kalin" kadar kalınlaştırılır; pah kenarları yumuşatır.
export function profil(nokta, kalin, pah = 0.1, y = 0) {
  const s = new THREE.Shape();
  for (let i = 0; i < nokta.length; i++) i ? s.lineTo(nokta[i][0], nokta[i][1]) : s.moveTo(nokta[i][0], nokta[i][1]);
  s.closePath();
  const ic = Math.max(0.004, kalin - 2 * pah);
  const g = new THREE.ExtrudeGeometry(s, { depth: ic, steps: 1, bevelEnabled: pah > 0, bevelThickness: pah, bevelSize: pah, bevelOffset: -pah, bevelSegments: 2, curveSegments: 4 });
  g.rotateX(Math.PI / 2); g.translate(0, ic / 2 + y, 0);
  const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.25, u.getY(i) * 0.25);
  return g;
}
export function boru(x0, x1, r, z = 0, y = 0, r2 = r, seg = 18) { const g = new THREE.CylinderGeometry(r2, r, x1 - x0, seg, 1, false); g.rotateZ(-Math.PI / 2); g.translate((x0 + x1) / 2, y, z); return g; }
export function boruY(y0, y1, r, x, z, seg = 14) { const g = new THREE.CylinderGeometry(r, r, Math.abs(y1 - y0), seg, 1, false); g.translate(x, (y0 + y1) / 2, z); return g; }
export function boruZ(z0, z1, r, x, y, seg = 14) { const g = new THREE.CylinderGeometry(r, r, Math.abs(z1 - z0), seg, 1, false); g.rotateX(Math.PI / 2); g.translate(x, y, (z0 + z1) / 2); return g; }
export function kutu(x0, x1, y0, y1, z0, z1) { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; }
export function kure(x, y, z, r) { const g = new THREE.SphereGeometry(r, 14, 10); g.translate(x, y, z); return g; }
// Eğri şarjör profili: üst ortası (x0, z0); egim0: öne yatıklık (derece), egimArtis: birim başına eğrilme.
function yay(x0, z0, gen, boy, egim0, egimArtis, n = 7) {
  const on = [], arka = []; let x = x0, z = z0, a = egim0 * DER; const ds = boy / n;
  for (let i = 0; i <= n; i++) { const c = Math.cos(a), s = Math.sin(a); on.push([x + c * gen / 2, z + s * gen / 2]); arka.push([x - c * gen / 2, z - s * gen / 2]); x += s * ds; z -= c * ds; a += egimArtis * DER * ds; }
  return on.concat(arka.reverse());
}
// İnce çerçeve (tetik korkuluğu): dış hat noktaları verilir, içi "et" kadar boş bırakılır.
function korkuluk(x0, x1, z0, alt, et, kalin, egri = 0.14) {
  return profil([[x0, z0], [x0, alt + egri], [x0 + egri, alt], [x1 - egri * 2, alt - egri], [x1, alt + egri * 2], [x1, z0], [x1 - et, z0], [x1 - et, alt + egri * 2 + et * 0.3], [x1 - egri * 2 - et * 0.3, alt - egri + et], [x0 + egri + et * 0.4, alt + et], [x0 + et, alt + egri + et * 0.4], [x0 + et, z0]], kalin, 0.03);
}
const tetik = (x, z, k = 0.2) => profil([[x, z], [x + 0.3, z], [x + 0.2, z - 0.55], [x + 0.02, z - 0.92], [x - 0.12, z - 0.86], [x + 0.02, z - 0.5]], k, 0.04);

// ---------- dokular (tuvalde üretilir) ----------
function tuval(w, h, ciz) { const t = document.createElement('canvas'); t.width = w; t.height = h; ciz(t.getContext('2d'), w, h); return t; }
function rasgele(tohum) { let s = tohum >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function puruzDokusu() {   // G: pürüz çarpanı (çizikler ve aşınma), B: metallik (tam)
  const r = rasgele(71), t = tuval(256, 256, (c, w, h) => {
    const d = c.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const g = 190 + r() * 60; d.data[i * 4] = 255; d.data[i * 4 + 1] = g; d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = 255; }
    c.putImageData(d, 0, 0);
    for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(255,${(120 + r() * 80) | 0},255,${0.25 + r() * 0.4})`; c.lineWidth = 0.6 + r(); c.beginPath(); const x = r() * w, y = r() * h, a = (r() - 0.5) * 0.5; c.moveTo(x, y); c.lineTo(x + Math.cos(a) * (10 + r() * 60), y + Math.sin(a) * (10 + r() * 60)); c.stroke(); }
    for (let i = 0; i < 24; i++) { const x = r() * w, y = r() * h, q = 8 + r() * 26, gr = c.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(x - q, y - q, q * 2, q * 2); }
  });
  const d = new THREE.CanvasTexture(t); d.wrapS = d.wrapT = THREE.RepeatWrapping; d.anisotropy = 4; return d;
}
function ahsapDokusu() {
  const r = rasgele(1907), t = tuval(512, 256, (c, w, h) => {
    c.fillStyle = '#8a5326'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) {
      const y = r() * h, kal = 0.5 + r() * 2.2, koyu = r() < 0.72;
      c.strokeStyle = koyu ? `rgba(${40 + r() * 30 | 0},${18 + r() * 14 | 0},${6 + r() * 8 | 0},${0.1 + r() * 0.3})` : `rgba(214,150,84,${0.06 + r() * 0.16})`; c.lineWidth = kal;
      c.beginPath(); let yy = y; c.moveTo(0, yy); for (let x = 0; x <= w; x += 32) { yy += (r() - 0.5) * 5; c.lineTo(x, yy); } c.stroke();
    }
    for (let i = 0; i < 5; i++) { const x = r() * w, y = r() * h; for (let k = 6; k > 0; k--) { c.strokeStyle = `rgba(46,22,8,${0.18})`; c.lineWidth = 1.2; c.beginPath(); c.ellipse(x, y, k * 5, k * 1.7, 0, 0, 6.3); c.stroke(); } }
  });
  const d = new THREE.CanvasTexture(t); d.wrapS = d.wrapT = THREE.RepeatWrapping; d.colorSpace = THREE.SRGBColorSpace; d.anisotropy = 8; return d;
}

export function malzemeYap() {
  const puruz = puruzDokusu(), M = {};
  const metal = (renk, p, m = 0.8) => new THREE.MeshStandardMaterial({ color: renk, metalness: m, roughness: p, roughnessMap: puruz, metalnessMap: puruz, envMapIntensity: 0.6 });
  const plastik = (renk, p) => new THREE.MeshStandardMaterial({ color: renk, metalness: 0, roughness: p, roughnessMap: puruz, envMapIntensity: 0.45 });
  M.celik = metal(0x3b3e43, 0.5);          // karartılmış çelik
  M.celik2 = metal(0x54585e, 0.44);         // biraz açık, saç parçalar
  M.celikAcik = metal(0xb4b8bd, 0.3, 1);       // çıplak çelik (sürgü, mekanizma)
  M.krom = metal(0xc9ccd0, 0.26, 1);           // fırçalanmış parlak çelik
  M.bicak = metal(0xd4d8dc, 0.18, 1);
  M.mat = metal(0x2a2c30, 0.72, 0.5);             // mat siyah kaplama (dürbün, susturucu)
  M.pirinc = metal(0xd8b25a, 0.32);
  M.koyu = new THREE.MeshStandardMaterial({ color: 0x030304, metalness: 0, roughness: 0.95 });   // delik, yarık, namlu ağzı
  M.polimer = plastik(0x222326, 0.7);
  M.polimerYesil = plastik(0x3f4636, 0.7);
  M.lastik = plastik(0x111113, 0.92);
  M.bakalit = new THREE.MeshStandardMaterial({ color: 0x6b2c14, metalness: 0, roughness: 0.3 });
  M.ahsap = new THREE.MeshStandardMaterial({ map: ahsapDokusu(), color: 0xffffff, metalness: 0, roughness: 0.46 });
  M.cam = new THREE.MeshStandardMaterial({ color: 0x0a1830, metalness: 1, roughness: 0.04 });
  return M;
}

// ---------- silahlar ----------
// Her tanım: kisim { govde, sarjor, surgu, ... } = [malzeme adı, geometri] listeleri; eksen: hareketli kısmın dönme noktası;
// namlu: namlu ucu; kovan: boş kovanın çıktığı yer; sag / sol: ellerin tutuş yeri (p: avuç noktası, f: parmak yönü, a: avucun baktığı yön).
function ray(g, x0, x1, z, n, gen = 0.42) { g.push(['celik', kutu(x0, x1, -0.3, 0.3, z, z + 0.12)]); const ad = (x1 - x0 - 0.3) / (n - 1); for (let i = 0; i < n; i++) g.push(['celik', kutu(x0 + i * ad, x0 + i * ad + 0.3, -gen, gen, z + 0.1, z + 0.27)]); }

function balyoz() {   // ağır tüfek: ahşap kundak, eğri şarjör
  const bz = 1.62, g = [], sj = [], sg = [];
  g.push(['celik', profil([[-2.1, -0.05], [-2.1, 1.5], [7.6, 1.5], [7.6, 0.55], [6.2, 0.2], [6.0, -0.05]], 1.22, 0.07)]);
  g.push(['celik2', profil([[-1.9, 1.5], [-1.9, 2.02], [-1.2, 2.36], [5.4, 2.36], [6.1, 2.2], [6.1, 1.5]], 1.26, 0.3)]);
  for (let i = 0; i < 5; i++) g.push(['celik', kutu(-0.6 + i * 1.2, -0.45 + i * 1.2, -0.5, 0.5, 2.3, 2.4)]);                    // kapak kaburgaları
  g.push(['celik', profil([[6.1, 1.5], [6.1, 2.5], [7.9, 2.5], [7.9, 1.5]], 1.0, 0.1)]);
  g.push(['celik', profil([[6.2, 2.5], [6.2, 2.72], [8.7, 2.64], [8.7, 2.46]], 0.42, 0.04)]);
  g.push(['celik', kutu(6.0, 6.35, -0.34, -0.1, 2.7, 3.02)]); g.push(['celik', kutu(6.0, 6.35, 0.1, 0.34, 2.7, 3.02)]);          // gez
  g.push(['ahsap', profil([[7.9, 2.0], [7.9, 2.86], [8.3, 2.98], [14.2, 2.98], [14.6, 2.86], [14.6, 2.0]], 1.5, 0.36)]);
  g.push(['ahsap', profil([[7.6, 0.68], [7.6, 1.92], [14.7, 1.92], [14.7, 0.9], [13.9, 0.66], [9.0, 0.56]], 1.78, 0.4)]);
  for (let i = 0; i < 3; i++) for (const y of [-0.9, 0.9]) g.push(['koyu', kutu(9.2 + i * 1.5, 10.1 + i * 1.5, y - 0.02, y + 0.02, 2.3, 2.55)]);
  g.push(['celik', boru(14.6, 17.3, 0.34, 2.52)]);
  g.push(['celik', profil([[16.6, 1.3], [16.6, 2.9], [17.7, 2.9], [17.9, 1.3]], 0.78, 0.1)]);
  g.push(['celik', boru(7.6, 21.6, 0.33, bz)]);
  g.push(['celik', profil([[19.3, 1.4], [19.3, 2.2], [19.55, 3.3], [19.95, 3.3], [20.2, 2.2], [20.2, 1.4]], 0.72, 0.08)]);
  g.push(['celik', boru(21.6, 23.3, 0.46, bz)]); g.push(['koyu', boru(23.28, 23.33, 0.22, bz)]);
  g.push(['koyu', kutu(22.0, 22.9, -0.5, 0.5, bz + 0.12, bz + 0.3)]);
  g.push(['ahsap', profil([[-2.1, 1.45], [-2.1, 0.05], [-11.6, -2.7], [-12.3, -2.5], [-12.3, 1.15], [-11.7, 1.42]], 1.55, 0.34)]);
  g.push(['celik', profil([[-12.3, -2.55], [-12.3, 1.2], [-12.6, 1.1], [-12.6, -2.45]], 1.5, 0.08)]);
  g.push(['bakalit', profil([[-0.7, -0.02], [1.25, -0.02], [0.45, -3.85], [-1.75, -3.6]], 1.2, 0.28)]);
  g.push(['celik', korkuluk(1.2, 3.55, 0, -1.38, 0.12, 0.7)]); g.push(['celik', tetik(2.0, -0.05)]);
  g.push(['celik2', profil([[-1.2, 0.9], [-1.2, 1.25], [4.2, 1.05], [4.6, 0.8], [4.2, 0.7]], 0.08, 0.02, -0.66)]);              // seçici kol (sağ yan)
  g.push(['celik', boruY(0.61, 0.68, 0.16, 0.2, 0.55)]); g.push(['celik', boruY(0.61, 0.68, 0.16, 5.6, 1.0)]);                  // perçinler (sol yan)
  g.push(['celik2', kutu(0.6, 4.6, 0.61, 0.66, 0.7, 1.3)]);                                                                     // yan ray plakası
  sg.push(['celikAcik', kutu(2.4, 5.4, -0.66, -0.56, 1.66, 2.2)]); sg.push(['celikAcik', boruY(-1.25, -0.6, 0.17, 5.0, 1.85)]); // sürgü ve kurma kolu (sağ)
  sj.push(['bakalit', profil(yay(4.85, 0.35, 2.4, 8.6, 6, 4.2), 0.95, 0.12)]);
  return { ad: 'balyoz', tur: 'tufek', kisim: { govde: g, sarjor: sj, surgu: sg }, eksen: { sarjor: [4.85, 0, 0.2], surgu: [0, 0, 0] }, sarjorYon: [0.12, 0, -1], surguYol: 2.6,
    namlu: [23.4, 0, bz], kovan: [3.8, -0.7, 1.95], sag: { p: [-0.75, -0.5, -1.75] }, sol: { p: [11.4, 0.2, 0.62], tur: 'kundak' }, sarjorTut: { p: [6.6, 0.5, -3.6], tur: 'sarjorYan' }, kurma: { p: [5.0, -1.2, 1.85], tur: 'kurmaSag' }, durus: { p: [12.6, -5.3, -5.9], yaw: 2.6, pitch: 1.0 } };
}

function mizrak() {   // hafif tüfek: düz üst ray, açılır nişangâhlar, ayarlı dipçik
  const bz = 1.95, g = [], sj = [], sg = [];
  g.push(['celik', profil([[-1.9, 0.0], [-1.9, 1.4], [6.6, 1.4], [6.6, 0.35], [5.95, 0.12], [5.8, -1.3], [3.3, -1.55], [3.1, -0.05], [1.3, -0.05]], 1.0, 0.08)]);
  g.push(['celik', profil([[-2.0, 1.4], [-2.0, 2.5], [-1.3, 2.7], [6.6, 2.7], [6.6, 1.4]], 1.14, 0.16)]);
  ray(g, -1.2, 15.3, 2.68, 31);
  g.push(['polimer', profil([[6.6, 0.95], [6.6, 2.72], [15.4, 2.72], [15.4, 1.1], [14.6, 0.95]], 1.9, 0.42)]);
  for (let i = 0; i < 6; i++) for (const y of [-0.96, 0.96]) g.push(['koyu', kutu(7.5 + i * 1.3, 8.3 + i * 1.3, y - 0.02, y + 0.02, 1.65, 2.05)]);
  g.push(['celik', boru(15.4, 19.2, 0.34, bz)]); g.push(['celik', boru(19.2, 20.9, 0.45, bz)]); g.push(['koyu', boru(20.88, 20.93, 0.2, bz)]);
  for (let i = 0; i < 3; i++) g.push(['koyu', kutu(19.5 + i * 0.42, 19.72 + i * 0.42, -0.47, 0.47, bz - 0.08, bz + 0.08)]);
  g.push(['celik', profil([[14.2, 2.94], [14.2, 3.7], [14.5, 4.0], [14.85, 4.0], [15.15, 3.7], [15.15, 2.94]], 0.52, 0.06)]); g.push(['koyu', kutu(14.3, 15.05, -0.1, 0.1, 3.2, 3.75)]);
  g.push(['celik', profil([[-0.95, 2.94], [-0.95, 3.7], [-0.7, 3.95], [-0.3, 3.95], [-0.05, 3.7], [-0.05, 2.94]], 0.66, 0.06)]); g.push(['koyu', boru(-0.97, -0.03, 0.12, 3.55)]);
  g.push(['celik', boru(-9.2, -1.9, 0.6, 1.85)]);
  g.push(['polimer', profil([[-6.2, 2.62], [-12.6, 2.7], [-13.1, 2.3], [-13.1, -1.7], [-12.3, -2.0], [-9.4, 0.7], [-6.2, 1.0]], 1.5, 0.22)]);
  g.push(['polimer', profil([[-0.5, 0.05], [1.45, 0.05], [0.75, -3.9], [-1.55, -3.75]], 1.18, 0.25)]);
  g.push(['celik', korkuluk(1.3, 3.2, 0, -1.32, 0.11, 0.6)]); g.push(['celik', tetik(2.0, -0.05)]);
  g.push(['celik2', boruY(0.5, 0.56, 0.22, 0.9, 0.75)]); g.push(['celik2', kutu(0.75, 1.5, 0.54, 0.6, 0.7, 0.82)]);              // seçici (sol yan)
  g.push(['celik2', kutu(2.7, 3.2, 0.5, 0.6, 0.75, 1.35)]);                                                                    // sürgü tutucu
  g.push(['koyu', boruY(0.5, 0.515, 0.11, -0.9, 0.5)]); g.push(['koyu', boruY(0.5, 0.515, 0.11, 5.9, 0.75)]);                  // pimler
  sg.push(['celik', kutu(-2.4, -1.6, -0.72, 0.72, 2.2, 2.5)]); sg.push(['celik', kutu(-2.3, 2.0, -0.2, 0.2, 2.42, 2.52)]);     // kurma kolu
  sj.push(['celik2', profil([[3.42, 0.5], [5.66, 0.5], [6.22, -5.5], [3.98, -5.82]], 0.86, 0.1)]); sj.push(['polimer', profil([[6.3, -5.4], [3.85, -5.75], [3.9, -6.1], [6.3, -5.78]], 0.98, 0.1)]);
  return { ad: 'mizrak', tur: 'tufek', kisim: { govde: g, sarjor: sj, surgu: sg }, eksen: { sarjor: [4.55, 0, 0.3], surgu: [0, 0, 0] }, sarjorYon: [0.1, 0, -1], surguYol: 2.4,
    namlu: [21.0, 0, bz], kovan: [3.7, -0.65, 1.95], sag: { p: [-0.6, -0.5, -1.75] }, sol: { p: [11.0, 0.2, 0.9], tur: 'kundak' }, sarjorTut: { p: [5.0, 0.46, -3.0], tur: 'sarjorYan' }, kurma: { p: [3.3, 0.62, 0.75], tur: 'kurmaSol' }, durus: { p: [13.0, -5.3, -6.1], yaw: 2.6, pitch: 1.0 } };
}

function kartal() {   // keskin nişancı tüfeği: sürgülü, büyük dürbün
  const bz = 2.0, dz = 3.9, g = [], sj = [], sg = [];
  g.push(['polimerYesil', profil([[-14.2, 2.0], [-14.2, -2.9], [-12.8, -3.1], [-9.5, -1.3], [-5.2, -1.1], [-2.2, -1.25], [-2.9, -3.9], [-0.6, -3.7], [0.6, -0.9], [1.0, -0.6], [4.8, -0.6], [5.6, 0.0], [15.0, 0.35], [15.0, 1.35], [-1.6, 1.35], [-3.0, 2.2], [-8.5, 2.55], [-9.2, 2.0]], 1.9, 0.32)]);
  g.push(['lastik', profil([[-14.2, 2.0], [-14.2, -2.9], [-14.85, -2.8], [-14.85, 1.9]], 1.7, 0.2)]);
  g.push(['celik', korkuluk(0.9, 2.95, -0.6, -1.7, 0.11, 0.6)]); g.push(['celik', tetik(1.75, -0.6)]);
  g.push(['mat', boru(-2.6, 6.8, 0.7, bz)]); g.push(['mat', boru(6.8, 30.5, 0.54, bz, 0, 0.45)]);
  g.push(['mat', boru(30.5, 33.2, 0.68, bz)]); g.push(['koyu', boru(33.18, 33.23, 0.24, bz)]);
  for (let i = 0; i < 3; i++) g.push(['koyu', kutu(30.9 + i * 0.7, 31.25 + i * 0.7, -0.7, 0.7, bz - 0.16, bz + 0.16)]);
  for (const x of [0.6, 6.6]) { g.push(['mat', kutu(x, x + 0.85, -0.32, 0.32, 2.6, dz - 0.5)]); g.push(['mat', boru(x - 0.05, x + 0.9, 0.74, dz)]); }
  g.push(['mat', boru(-1.2, 9.8, 0.6, dz)]); g.push(['mat', boru(9.8, 12.2, 0.6, dz, 0, 1.02)]); g.push(['mat', boru(12.2, 14.6, 1.02, dz)]); g.push(['cam', boru(14.56, 14.64, 0.92, dz)]);
  g.push(['mat', boru(-3.7, -1.2, 0.8, dz)]); g.push(['lastik', boru(-4.15, -3.7, 0.84, dz)]); g.push(['cam', boru(-4.17, -4.1, 0.7, dz)]);
  g.push(['mat', boruZ(dz + 0.5, dz + 1.3, 0.42, 4.2, 0)]); g.push(['mat', boruY(0.5, 1.15, 0.42, 4.2, dz)]); g.push(['mat', boruY(-1.15, -0.5, 0.42, 4.2, dz)]);
  sg.push(['celikAcik', boru(-2.9, 2.0, 0.44, bz)]); sg.push(['mat', boruY(-1.7, -0.6, 0.16, -1.9, bz)]); sg.push(['mat', kure(-1.9, -1.95, bz - 0.1, 0.38)]);
  sj.push(['celik2', profil([[3.1, -0.3], [5.3, -0.3], [5.4, -2.4], [3.2, -2.5]], 1.0, 0.1)]);
  return { ad: 'kartal', tur: 'nisanci', kisim: { govde: g, sarjor: sj, surgu: sg }, eksen: { sarjor: [4.2, 0, -0.4], surgu: [0, 0, bz] }, sarjorYon: [0.03, 0, -1], surguYol: 3.4,
    namlu: [33.3, 0, bz], kovan: [2.6, -0.75, 2.1], sag: { p: [-1.65, -0.5, -2.45] }, sol: { p: [10.2, 0.2, 0.25], tur: 'kundak' }, sarjorTut: { p: [4.2, 0.2, -2.5], tur: 'sarjorAlt' }, kurma: { p: [-1.9, -1.95, 1.9], tur: 'topuz', el: 'R' }, durus: { p: [13.6, -5.4, -6.6], yaw: 2.4, pitch: 0.8 } };
}

function ari() {   // hafif makineli: kısa gövde, kabzada uzun şarjör, öndeki dik tutamak
  const bz = 1.3, g = [], sj = [], sg = [];
  g.push(['polimer', profil([[-3.2, -0.1], [-3.2, 1.9], [-2.6, 2.2], [7.6, 2.2], [7.6, 0.5], [6.4, 0.2], [6.2, -0.1]], 1.5, 0.18)]);
  ray(g, -2.6, 7.3, 2.18, 20, 0.4);
  g.push(['celik', profil([[6.3, 2.44], [6.3, 3.0], [6.5, 3.2], [6.8, 3.2], [7.0, 3.0], [7.0, 2.44]], 0.44, 0.05)]);
  g.push(['celik', kutu(-2.4, -1.9, -0.36, -0.12, 2.44, 3.1)]); g.push(['celik', kutu(-2.4, -1.9, 0.12, 0.36, 2.44, 3.1)]);
  g.push(['celik', boru(7.6, 9.2, 0.4, bz)]); g.push(['celik2', boru(9.2, 9.8, 0.5, bz)]); g.push(['koyu', boru(9.78, 9.83, 0.2, bz)]);
  g.push(['polimer', profil([[-0.7, -0.05], [1.5, -0.05], [1.0, -4.0], [-1.3, -4.0]], 1.25, 0.25)]);
  g.push(['polimer', korkuluk(1.4, 3.35, -0.1, -1.36, 0.12, 0.62)]); g.push(['celik', tetik(2.05, -0.1)]);
  g.push(['polimer', profil([[4.6, -0.1], [6.0, -0.1], [5.85, -3.3], [4.9, -3.4]], 1.1, 0.26)]);
  g.push(['celik2', boruY(0.74, 0.8, 0.2, -1.2, 0.9)]); g.push(['koyu', boruY(0.75, 0.77, 0.11, 3.6, 0.6)]); g.push(['koyu', boruY(0.75, 0.77, 0.11, -2.4, 0.6)]);
  for (let i = 0; i < 4; i++) g.push(['koyu', kutu(1.2 + i * 0.5, 1.4 + i * 0.5, 0.74, 0.77, 1.3, 1.8)]);
  sg.push(['celik', boruY(0.75, 1.1, 0.2, 4.4, 1.62)]); sg.push(['celik', kutu(4.2, 4.6, 0.7, 0.78, 1.5, 1.74)]);
  sj.push(['celik2', profil([[-0.55, -3.5], [0.85, -3.5], [0.2, -8.9], [-1.2, -8.9]], 0.8, 0.07)]); sj.push(['polimer', profil([[0.3, -8.8], [-1.3, -8.8], [-1.35, -9.15], [0.25, -9.15]], 0.92, 0.08)]);
  return { ad: 'ari', tur: 'hafif', kisim: { govde: g, sarjor: sj, surgu: sg }, eksen: { sarjor: [0.15, 0, -3.5], surgu: [0, 0, 0] }, sarjorYon: [-0.13, 0, -1], surguYol: 1.5,
    namlu: [9.9, 0, bz], kovan: [3.0, -0.8, 1.7], sag: { p: [-0.6, -0.52, -1.8] }, sol: { p: [5.25, 0.5, -1.8], tur: 'tutamak' }, sarjorTut: { p: [-0.5, 0.1, -9.2], tur: 'sarjorAlt' }, kurma: { p: [4.4, 1.0, 1.62], tur: 'kurmaSol' }, durus: { p: [14.5, -5.0, -6.2], yaw: 3.2, pitch: 1.4 } };
}

function tokmak() {   // ağır tabanca: iri gövde, parlak üst takım
  const bz = 1.6, g = [], sj = [], sg = [];
  g.push(['celik', profil([[-1.6, 0.35], [-1.6, 0.95], [5.2, 0.95], [5.2, 0.3], [4.2, 0.05], [1.0, 0.05], [0.9, 0.35]], 1.15, 0.1)]);
  g.push(['celik', profil([[-1.7, 0.4], [0.95, 0.4], [0.15, -4.5], [-2.5, -4.3]], 1.16, 0.2)]);
  for (const y of [-0.6, 0.6]) g.push(['lastik', profil([[-1.45, 0.0], [0.6, 0.0], [-0.1, -4.2], [-2.2, -4.0]], 0.1, 0.03, y)]);
  g.push(['celik', korkuluk(0.9, 3.5, 0.1, -1.4, 0.13, 0.56)]); g.push(['celik', tetik(1.75, 0.05)]);
  g.push(['krom', profil([[3.4, 0.95], [3.4, 2.3], [8.9, 2.3], [8.9, 1.0], [8.4, 0.95]], 1.1, 0.3)]);
  g.push(['krom', profil([[3.6, 2.28], [3.6, 2.5], [8.7, 2.5], [8.7, 2.28]], 0.5, 0.06)]);
  g.push(['koyu', boru(8.88, 8.93, 0.3, bz)]); g.push(['celik', kutu(8.2, 8.6, -0.06, 0.06, 2.48, 2.76)]);
  sg.push(['krom', profil([[-1.7, 0.95], [-1.7, 2.15], [-1.2, 2.35], [3.4, 2.35], [3.4, 0.95]], 1.22, 0.14)]);
  for (let i = 0; i < 6; i++) for (const y of [-0.612, 0.612]) sg.push(['koyu', kutu(-1.3 + i * 0.28, -1.2 + i * 0.28, y - 0.008, y + 0.008, 1.15, 2.15)]);
  sg.push(['celik', kutu(-1.5, -1.1, -0.38, -0.12, 2.3, 2.62)]); sg.push(['celik', kutu(-1.5, -1.1, 0.12, 0.38, 2.3, 2.62)]);
  g.push(['celik', profil([[-1.7, 1.0], [-2.05, 1.5], [-2.0, 1.95], [-1.7, 1.8]], 0.3, 0.05)]);                                   // horoz
  g.push(['celik2', boruY(0.58, 0.66, 0.2, -0.7, 0.8)]); g.push(['celik2', kutu(-1.0, 0.2, 0.6, 0.66, 0.72, 0.86)]);             // emniyet
  sj.push(['celik2', profil([[-1.25, -0.2], [0.4, -0.2], [-0.32, -4.6], [-1.97, -4.45]], 0.72, 0.06)]); sj.push(['celik', profil([[-0.2, -4.5], [-2.1, -4.33], [-2.15, -4.68], [-0.25, -4.86]], 1.1, 0.08)]);
  return { ad: 'tokmak', tur: 'tabanca', kisim: { govde: g, sarjor: sj, surgu: sg }, eksen: { sarjor: [-0.4, 0, -0.2], surgu: [0, 0, 0] }, sarjorYon: [-0.16, 0, -1], surguYol: 1.9,
    namlu: [9.0, 0, bz], kovan: [1.2, -0.62, 2.0], sag: { p: [-1.0, -0.5, -1.9] }, sol: { p: [-0.5, 0.72, -2.3], tur: 'sarma' }, sarjorTut: { p: [-1.2, 0.1, -4.9], tur: 'sarjorAlt' }, kurma: { p: [0.0, 0.1, 2.36], tur: 'kizak' }, durus: { p: [16.0, -4.6, -5.6], yaw: 3.6, pitch: 2.0 } };
}

function igne() {   // susturuculu tabanca
  const bz = 1.42, g = [], sj = [], sg = [];
  g.push(['polimer', profil([[-1.4, 0.25], [-1.4, 0.8], [5.3, 0.8], [5.3, 0.2], [4.0, 0.0], [1.0, 0.0], [0.85, 0.25]], 1.1, 0.12)]);
  g.push(['polimer', profil([[-1.5, 0.3], [0.85, 0.3], [0.2, -4.0], [-2.3, -3.85]], 1.15, 0.28)]);
  g.push(['polimer', korkuluk(0.85, 3.1, 0.05, -1.3, 0.12, 0.56)]); g.push(['celik', tetik(1.7, 0.0)]);
  for (let i = 0; i < 4; i++) g.push(['koyu', kutu(3.3 + i * 0.5, 3.52 + i * 0.5, -0.42, 0.42, 0.02, 0.1)]);                     // alt ray çentikleri
  sg.push(['celik', profil([[-1.5, 0.8], [-1.5, 1.85], [-1.1, 2.0], [5.6, 2.0], [5.75, 1.6], [5.75, 0.8]], 1.04, 0.12)]);
  for (let i = 0; i < 6; i++) for (const y of [-0.522, 0.522]) sg.push(['koyu', kutu(-1.2 + i * 0.25, -1.11 + i * 0.25, y - 0.008, y + 0.008, 0.95, 1.85)]);
  sg.push(['celik', kutu(5.1, 5.42, -0.07, 0.07, 1.98, 2.44)]); sg.push(['celik', kutu(-1.3, -0.9, -0.36, -0.12, 1.98, 2.42)]); sg.push(['celik', kutu(-1.3, -0.9, 0.12, 0.36, 1.98, 2.42)]);
  g.push(['celik', boru(5.75, 6.5, 0.3, bz)]); g.push(['mat', boru(6.5, 12.8, 0.66, bz)]); g.push(['celik', boru(6.5, 7.15, 0.71, bz)]); g.push(['koyu', boru(12.78, 12.84, 0.2, bz)]);
  for (let i = 0; i < 3; i++) g.push(['celik', boru(11.2 + i * 0.45, 11.32 + i * 0.45, 0.675, bz)]);
  g.push(['celik2', kutu(-0.9, 0.3, 0.55, 0.61, 0.5, 0.64)]);
  sj.push(['celik2', profil([[-1.15, -0.2], [0.35, -0.2], [-0.2, -4.1], [-1.75, -3.98]], 0.7, 0.06)]); sj.push(['polimer', profil([[-0.1, -4.0], [-1.9, -3.85], [-1.95, -4.2], [-0.15, -4.36]], 1.08, 0.08)]);
  return { ad: 'igne', tur: 'tabanca', kisim: { govde: g, sarjor: sj, surgu: sg }, eksen: { sarjor: [-0.4, 0, -0.2], surgu: [0, 0, 0] }, sarjorYon: [-0.15, 0, -1], surguYol: 1.5,
    namlu: [12.9, 0, bz], kovan: [1.2, -0.55, 1.7], sag: { p: [-0.95, -0.5, -1.75] }, sol: { p: [-0.45, 0.7, -2.1], tur: 'sarma' }, sarjorTut: { p: [-1.1, 0.1, -4.4], tur: 'sarjorAlt' }, kurma: { p: [0.0, 0.1, 2.02], tur: 'kizak' }, durus: { p: [15.6, -4.6, -5.4], yaw: 3.6, pitch: 2.0 } };
}

function bicak() {   // bıçak: x ileri (uç), kesici kenar aşağıda
  const g = [];
  g.push(['lastik', profil([[-2.3, -0.45], [-2.3, 0.45], [-2.0, 0.55], [2.0, 0.5], [2.0, -0.5], [-2.0, -0.55]], 0.86, 0.26)]);
  for (let i = 0; i < 5; i++) g.push(['polimer', kutu(-1.6 + i * 0.75, -1.35 + i * 0.75, -0.45, 0.45, -0.5, 0.5)]);
  g.push(['celik', profil([[2.0, -0.85], [2.0, 0.8], [2.35, 0.8], [2.35, -0.85]], 0.95, 0.08)]);
  g.push(['bicak', profil([[2.35, -0.62], [7.9, -0.62], [9.5, 0.2], [7.4, 0.62], [2.35, 0.62]], 0.17, 0.075)]);
  g.push(['celik', kutu(3.0, 7.0, -0.09, 0.09, 0.14, 0.3)]);
  g.push(['celik', profil([[-2.3, -0.5], [-2.3, 0.5], [-2.75, 0.4], [-2.75, -0.4]], 0.8, 0.1)]);
  return { ad: 'bicak', tur: 'bicak', kisim: { govde: g }, eksen: {}, namlu: [9.5, 0, 0.2], kovan: null, sag: { p: [0, -0.28, 0], tur: 'yumruk' }, sol: null, durus: { p: [14.5, -5.6, -6.8], yaw: 22, pitch: 48, roll: -18 } };
}

export const TANIMLAR = [balyoz, tokmak, kartal, ari, mizrak, igne, bicak];   // sıra SIM.SILAHLAR ile aynı

// Tanımdan sahne nesnesi: her kısım malzemeye göre birleştirilir. Dönüş: { grup, parca: { sarjor, surgu, ... }, tanim }
export function silahKur(tanim, M) {
  const grup = new THREE.Group(), parca = {};
  for (const ad of Object.keys(tanim.kisim)) {
    const ev = (tanim.eksen && tanim.eksen[ad]) || [0, 0, 0], g = ad === 'govde' ? grup : new THREE.Group(), mat = {};
    for (const [m, geo] of tanim.kisim[ad]) {
      const q = geo.index ? geo.toNonIndexed() : geo;
      for (const a of Object.keys(q.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') q.deleteAttribute(a);
      if (g !== grup) q.translate(-ev[0], -ev[1], -ev[2]);
      (mat[m] = mat[m] || []).push(q);
    }
    for (const m of Object.keys(mat)) { if (!M[m]) throw new Error('malzeme yok: ' + m); const ag = new THREE.Mesh(mergeGeometries(mat[m], false), M[m]); ag.frustumCulled = false; g.add(ag); }
    if (g !== grup) { g.position.set(ev[0], ev[1], ev[2]); grup.add(g); parca[ad] = g; }
  }
  return { grup, parca, tanim };
}
