// Meydan: er meydanının on rakibinin kılığı. Her kılık = gövdenin bölge renkleri + kemiklere takılan basit parçalar (hepsi burada, koddan çizilir).
// Uzay: manken, inç; x sol, y yukarı, z ileri. Baş 61..71, omuz 57, bel 41, kalça 38. Vuruş kutuları kılıktan etkilenmez: parçalar yalnız görüntüdür, gövdeden taşan her şey (tüy, külah) boştur.
// Renk kuralı (arac/gorunur.js ölçümü): üst beden doygun ve açık, bacak ve bot koyu; sarı ve haki üst beden yok (güneşli sıvada kaybolur).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const R90 = Math.PI / 2, KOYU = 0x1b1512, BEYAZ = 0xf4efe6, ALTIN = 0xe9b43a, GUMUS = 0xc9d2da;

function kurucu(m, r, on, ark, yuzey) {
  const T = new Map(), mat = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  const Y = {
    // geo'yu kemiğe ekler: yer [x,y,z], dönüş [x,y,z] (radyan), ölçek sayı ya da [x,y,z]; metal: parlak malzeme
    koy(kemik, geo, renk, yer, don, olcek, metal) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(), s = olcek === undefined ? [1, 1, 1] : Array.isArray(olcek) ? olcek : [olcek, olcek, olcek], d = don || [0, 0, 0]; g.deleteAttribute('uv'); if (g.attributes.uv1) g.deleteAttribute('uv1');
      g.applyMatrix4(mat.compose(new THREE.Vector3(...yer), q.setFromEuler(e.set(d[0], d[1], d[2])), new THREE.Vector3(...s)));
      const n = g.attributes.position.count, a = new Float32Array(n * 3); c.setHex(renk); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); const k = kemik + (metal ? '|m' : '|k'); if (!T.has(k)) T.set(k, []); T.get(k).push(g); return Y;
    },
    top: (kemik, renk, yer, olcek, don, metal) => Y.koy(kemik, KURE, renk, yer, don, olcek, metal),
    kutu: (kemik, renk, yer, boy, don, metal) => Y.koy(kemik, KUTU, renk, yer, don, boy, metal),
    boru: (kemik, renk, yer, r1, r2, h, don, metal) => Y.koy(kemik, new THREE.CylinderGeometry(r1, r2, h, 14), renk, yer, don, 1, metal),
    // gövdeyi önden (ya da arkadan) saran eğri levha: a yarı açı, r1/r2 üst ve alt genişlik
    levha: (kemik, renk, y, h, a, rx, rz, arka, acik) => Y.koy(kemik, new THREE.CylinderGeometry(1, acik || 1, h, 16, 1, true, (arka ? Math.PI : 0) - a, 2 * a), renk, [0, y, 0], null, [rx, 1, rz]),
    halka: (kemik, renk, yer, R, k, don, olcek, metal, yay) => Y.koy(kemik, new THREE.TorusGeometry(R, k, 8, 22, yay || Math.PI * 2), renk, yer, don, olcek, metal),
    yuz: (u, v, dis) => [m.x + u * r.x, m.y + v * r.y, m.z + r.z * Math.sqrt(Math.max(0.05, 1 - u * u - v * v)) + (dis || 0)],
    // yüz: göz, kaş, burun, ağız, bıyık. kas: kaş eğimi (+ kızgın, - şaşkın), goz: büyüklük
    surat(o) {
      const g = o.goz || 1; for (const s of [-1, 1]) { Y.top('head', 0xffffff, Y.yuz(0.4 * s, 0.1, -0.35), [0.95 * g, 1.12 * g, 0.7]); Y.top('head', 0x17110e, Y.yuz(0.38 * s, 0.09, 0.22), [0.44 * g, 0.52 * g, 0.3]); Y.kutu('head', o.kil, Y.yuz(0.42 * s, 0.4, 0.15), [2, o.kasKalin || 0.5, 0.6], [0, 0.35 * s, s * (o.kas || 0)]); }
      Y.top('head', o.burunRenk || o.ten, Y.yuz(0, -0.13, 0.35), [0.62 * (o.burun || 1), 0.85 * (o.burun || 1), 0.8 * (o.burun || 1)]);
      if (o.agiz) Y.halka('head', 0x7a2b22, Y.yuz(0, -0.42 - (o.agiz > 0 ? 0 : 0.14), 0.1), 1, 0.17, [0, 0, o.agiz > 0 ? Math.PI : 0], [1.05, 0.62, 1], false, Math.PI);
      if (o.biyik) for (const s of [-1, 1]) { const b = o.biyik; Y.top('head', o.kil, Y.yuz(0.27 * s, -0.33, 0.35), [1.25 * b, 0.55 * b, 0.6], [0, 0.3 * s, -0.28 * s]); if (b > 1) Y.halka('head', o.kil, Y.yuz(0.62 * s, -0.27, 0.05), 0.75 * b, 0.24 * b, [0, 0.55 * s, Math.PI], 1, false, Math.PI * 1.05); }
      return Y;
    },
    dugmeler: (renk, y0, n, ara) => { for (let i = 0; i < n; i++) Y.top('spine003', renk, [0, y0 - i * ara, yuzey(0, y0 - i * ara) + 0.1], [0.55, 0.55, 0.35], null, true); return Y; },
    // omuzdan karşı kalçaya inen kayış: gövdenin yüzeyini izleyen kısa parçalar, önde ve arkada
    kayis: (renk, en) => { for (const arka of [false, true]) for (let i = 0; i < 9; i++) { const t = i / 8, x = -4.4 + 10.4 * t, y = 57.5 - 15.5 * t; Y.kutu('spine003', renk, [x, y, yuzey(x, y, arka) + (arka ? -0.12 : 0.12)], [en || 1.3, 2.7, 0.45], [arka ? 0.12 : -0.12, 0, 0.6]); } return Y; },
    kemer: (renk, y, h, metal) => Y.koy('spine001', new THREE.CylinderGeometry(1, 1, h || 1.8, 24, 1, true), renk, [0, y || 40.5, 0], null, [6.35, 1, 4.9], metal),
    bitir: () => { const L = []; for (const [k, G] of T) { const g = mergeGeometries(G, false); g.computeBoundingSphere(); const [kemik, tur] = k.split('|'); L.push({ kemik, metal: tur === 'm', geo: g }); } return L; }
  };
  return Y;
}
const KURE = new THREE.SphereGeometry(1, 14, 10), KUTU = new THREE.BoxGeometry(1, 1, 1);
const kubbe = o => new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * o);

// renk: ust (gövde, üst kol), on (ön kol), alt (bacak), baldir, bot, el, ten (baş), eklem; ya da desen(kemik, x, y, z) → renk. ciz(Y, k): parçalar.
export const GORUNUS = {
  cirak: { renk: { ust: 0x1487c4, on: 0x1487c4, alt: 0x3b2c22, bot: 0x2a201a, el: 0xe9b48e, ten: 0xe9b48e }, ciz(Y, k) {
    Y.surat({ ten: 0xe0a47c, kil: 0x6b4327, goz: 1.12, kas: -0.28, agiz: 1 }); const { m, r } = k;
    Y.koy('head', new THREE.CylinderGeometry(1, 1, 1.9, 20), BEYAZ, [m.x, m.y + r.y * 0.62, m.z], [-0.12, 0, 0], [r.x + 0.35, 1, r.z + 0.35]); Y.top('head', BEYAZ, [m.x + 0.4, m.y + r.y * 0.62 + 2, m.z - 0.5], [r.x + 1, 1.9, r.z + 0.7], [-0.15, 0, -0.1]);   // fırıncı takkesi
    Y.top('head', 0x6b4327, [m.x + 1.2, m.y + r.y * 0.5, m.z + r.z * 0.86], [1.1, 0.7, 0.5], [0, 0, 0.4]);
    Y.levha('spine002', 0xc22a20, 43.5, 17, 1.05, 6.6, k.on + 0.35, false, 1.08); for (const s of [-1, 1]) Y.kutu('spine003', 0xc22a20, [2.4 * s, 55, k.on - 0.9], [0.8, 6, 0.4], [-0.25, 0, -0.16 * s]); Y.kutu('spine002', 0x8f1c15, [0, 41, k.on + 0.55], [5, 3.6, 0.5]);
  } },
  postaci: { renk: { ust: 0xdb2f6d, on: 0xdb2f6d, alt: 0x2c3057, bot: 0x17181f, el: 0xd9a178, ten: 0xd9a178 }, ciz(Y, k) {
    Y.surat({ ten: 0xcf9168, kil: 0x2c1c14, kas: 0.05, biyik: 0.72, burun: 1.15 }); const { m, r } = k;
    Y.koy('head', new THREE.CylinderGeometry(1.12, 0.96, 2.6, 20), 0x2c3057, [m.x, m.y + r.y * 0.72, m.z], [-0.08, 0, 0], [r.x + 0.5, 1, r.z + 0.4]); Y.koy('head', new THREE.CylinderGeometry(1, 1, 0.35, 18, 1, false, -1.2, 2.4), 0x14151c, [m.x, m.y + r.y * 0.46, m.z + 1.4], [0.22, 0, 0], [r.x + 0.6, 1, r.z + 0.9]); Y.top('head', 0xffcf33, [m.x, m.y + r.y * 0.72, m.z + r.z + 0.7], [0.85, 0.85, 0.35], null, true);
    Y.kayis(0xf2b91f, 1.4); Y.kutu('hips', 0xf2b91f, [7.6, 36.5, -0.6], [3.2, 7, 8.5], [0, 0, 0.08]); Y.kutu('hips', 0xc98f10, [9.3, 38.3, -0.6], [0.5, 3.6, 8.7], [0, 0, 0.08]); for (let i = 0; i < 3; i++) Y.kutu('hips', BEYAZ, [7.2 + i * 0.5, 41 + i * 0.3, -2.6 + i * 2.2], [0.25, 3.2, 2.6], [0.2 * (i - 1), 0, 0.1]); Y.kutu('head', BEYAZ, [m.x - r.x - 0.7, m.y + r.y * 0.85, m.z], [0.25, 2, 2.8], [0.3, 0, 0.1]);
    Y.dugmeler(0xffcf33, 54, 3, 3.4); Y.kemer(0x14151c, 40.5, 1.5);
  } },
  bekci: { renk: { ust: 0x3a9c4c, on: 0x3a9c4c, alt: 0x26352b, bot: 0x15161a, el: 0x1d1f22, ten: 0xcd9670 }, ciz(Y, k) {
    Y.surat({ ten: 0xc08460, kil: 0xb9bcc0, kas: 0.12, kasKalin: 0.75, biyik: 1.25, burun: 1.25 }); const { m, r } = k;
    Y.koy('head', new THREE.CylinderGeometry(1.36, 0.98, 2.4, 22), 0x223128, [m.x, m.y + r.y * 0.78, m.z], [-0.1, 0, 0], [r.x + 0.4, 1, r.z + 0.4]); Y.koy('head', new THREE.CylinderGeometry(1, 1, 0.9, 20), ALTIN, [m.x, m.y + r.y * 0.53, m.z], [-0.1, 0, 0], [r.x + 0.55, 1, r.z + 0.55], true); Y.koy('head', new THREE.CylinderGeometry(1, 1, 0.35, 18, 1, false, -1.15, 2.3), 0x0f1210, [m.x, m.y + r.y * 0.43, m.z + 1.3], [0.3, 0, 0], [r.x + 0.5, 1, r.z + 1]); Y.top('head', ALTIN, [m.x, m.y + r.y * 0.85, m.z + r.z + 1.1], [0.8, 1, 0.35], null, true);
    Y.dugmeler(ALTIN, 55, 4, 3.3); for (const s of [-1, 1]) Y.kutu('spine003', ALTIN, [6 * s, 58.4, -0.4], [3.4, 0.6, 2.6], [0, 0, -0.22 * s], true); Y.kemer(0x14110e, 40.5, 2); Y.kutu('spine001', ALTIN, [0, 40.5, 5], [2.2, 1.8, 0.5], null, true);
    Y.boru('hips', 0x2a2a2c, [-7.4, 38.2, 0.6], 1.5, 1.5, 0.7); Y.boru('hips', 0xffd873, [-7.4, 35.9, 0.6], 1.35, 1.35, 3.8); Y.boru('hips', 0x2a2a2c, [-7.4, 33.7, 0.6], 1.6, 1.6, 0.7); Y.boru('spine003', GUMUS, [2.6, 51.2, k.yuzey(2.6, 51.2) + 0.4], 0.5, 0.5, 1.7, [0, 0, R90], true);   // fener, düdük
  } },
  kasap: { renk: { ust: 0xd4261c, on: 0xd4261c, alt: 0x262a38, bot: 0x1c1a19, el: 0xe2a182, ten: 0xe2a182 }, cizgi: [0xdb2a1e, 0x64120f, 0, 0.6], desen: a => (/spine|shoulder|upper_arm|forearm/.test(a) ? 0xffffff : -1), ciz(Y, k) {
    Y.surat({ ten: 0xd88c6c, kil: 0x1d1411, kas: 0.34, kasKalin: 0.85, biyik: 1.5, burun: 1.35 }); const { m, r } = k;
    Y.koy('head', new THREE.CylinderGeometry(1.04, 1, 3, 20), BEYAZ, [m.x, m.y + r.y * 0.8, m.z], [-0.06, 0, 0], [r.x + 0.35, 1, r.z + 0.35]); Y.koy('head', new THREE.CylinderGeometry(1, 1, 0.7, 20), 0xe23a30, [m.x, m.y + r.y * 0.56, m.z], [-0.06, 0, 0], [r.x + 0.5, 1, r.z + 0.5]);
    Y.top('spine002', 0x20304f, [0, 43.6, 1.9], [6.7, 6.4, 6.2]); Y.levha('hips', 0x20304f, 35.5, 9, 1.2, 6.9, 5.7, false, 1.1); Y.kutu('spine003', 0x20304f, [3, 53.6, k.on - 0.6], [0.9, 8, 0.4], [-0.16, 0, -0.14]); Y.kutu('spine003', 0x20304f, [-3, 53.6, k.on - 0.6], [0.9, 8, 0.4], [-0.16, 0, 0.14]); Y.kemer(0x3a1512, 41, 1.4); Y.boru('hips', GUMUS, [6.9, 35.4, 1], 0.45, 0.45, 9, [0.1, 0, 0.06], true); Y.boru('hips', 0x5b3a22, [6.7, 41, 1.4], 0.6, 0.6, 3.2, [0.1, 0, 0.06]);
  } },
  kartalci: { renk: { ust: 0xf0681c, on: 0xf0681c, alt: 0x3a3327, bot: 0x2b1b12, el: 0x4a2a18, ten: 0xc98d62 }, desen: (a, x, y, z) => (/spine/.test(a) && y < 57.5 && !(z > 0 && Math.abs(x) < 2.1) ? 0x5e341b : -1), ciz(Y, k) {
    Y.surat({ ten: 0xbc7c52, kil: 0x3a2115, kas: 0.22, burun: 1.5, agiz: -1 }); const { m, r } = k;
    Y.koy('head', kubbe(0.5), 0x4a2a18, [m.x, m.y + r.y * 0.42, m.z], [-0.1, 0, 0], [r.x + 0.7, r.y * 0.78, r.z + 0.7]); Y.koy('head', new THREE.CylinderGeometry(1, 1, 0.5, 22), 0x3a2012, [m.x, m.y + r.y * 0.44, m.z], [-0.1, 0, 0], [r.x + 2.4, 1, r.z + 2.4]); for (const [s, b, n] of [[-1, 7, BEYAZ], [-1.12, 5.6, 0x8a4b22]]) Y.top('head', n, [m.x + s * (r.x + 0.5), m.y + r.y * 0.9 + b * 0.32, m.z - 1.2], [0.28, b * 0.62, 0.95], [-0.55, 0, 0.2]);
    Y.halka('head', GUMUS, Y.yuz(0.4, 0.1, 0.3), 1.2, 0.26, null, 1, true); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const y = 56 - i * 2.6, x = 2.1 * s; Y.kutu('spine003', 0xd9b48a, [x, y, k.yuzey(x, y) + 0.05], [0.45, 2.7, 0.35]); }   // yelek kenarı
    Y.kemer(0x2b1b12, 40.5, 2); Y.kutu('spine001', ALTIN, [0, 40.5, 5], [2, 2, 0.5], null, true);
    // sol omuzda kartal
    const x = 8.2, y = 61.6, z = -0.6; Y.top('spine003', 0x5a3418, [x, y + 1.4, z], [1.75, 2.9, 1.9], [0.35, 0, 0]); for (const s of [-1, 1]) Y.top('spine003', 0x3f2411, [x + 1.5 * s, y + 1.2, z - 0.4], [0.5, 2.7, 1.6], [0.35, 0, 0.1 * s]); Y.top('spine003', BEYAZ, [x, y + 4.7, z + 0.9], [1.2, 1.25, 1.3]); Y.koy('spine003', new THREE.ConeGeometry(0.5, 1.4, 8), 0xf2b91f, [x, y + 4.5, z + 2.5], [R90 + 0.5, 0, 0]); for (const s of [-1, 1]) Y.top('spine003', KOYU, [x + 0.75 * s, y + 5, z + 1.75], 0.27); Y.kutu('spine003', 0x3f2411, [x, y - 1.2, z - 2.1], [1.6, 3.4, 0.5], [0.5, 0, 0]);
  } },
  sisci: { renk: { ust: 0x9b45dd, on: 0x9b45dd, alt: 0x332c49, bot: 0x18161f, el: 0x24212e, ten: 0x3a3350 }, ciz(Y, k) {
    const { m, r } = k; Y.koy('head', kubbe(0.72), 0x7a30b8, [m.x, m.y + 0.2, m.z - 0.5], [-0.42, 0, 0], [r.x + 1.15, r.y + 1.1, r.z + 1.3]); Y.koy('head', new THREE.ConeGeometry(1.8, 4, 12), 0x7a30b8, [m.x, m.y + r.y * 0.72, m.z - r.z - 1.2], [-1.9, 0, 0]);   // sivri kukuleta
    for (const s of [-1, 1]) { const g = Y.yuz(0.42 * s, 0.12, 0.35); Y.boru('head', 0x3b3f46, g, 1.45, 1.45, 1, [R90, 0, 0], true); Y.boru('head', 0x7df3ff, [g[0], g[1], g[2] + 0.42], 1.08, 1.08, 0.5, [R90, 0, 0]); } Y.kutu('head', 0x3b3f46, Y.yuz(0, 0.14, 0.5), [1.2, 0.5, 0.6], null, true);
    Y.top('head', 0xb9bcc6, [m.x, m.y - r.y * 0.52, m.z + 0.7], [r.x + 0.5, r.y * 0.46, r.z + 0.2]); Y.halka('spine003', 0xb9bcc6, [0, 59.4, 0.3], 3.5, 1.35, [R90 + 0.12, 0, 0], [1.1, 1.05, 1]); for (let i = 0; i < 4; i++) { const x = 2.2 + i * 0.25, y = 57 - i * 2; Y.kutu('spine003', i & 1 ? 0xa4a8b4 : 0xb9bcc6, [x, y, k.yuzey(x, y) + 0.2], [2.4, 2.2, 0.6], [-0.1, 0, 0.12]); }
    Y.kemer(0x17151d, 40.5, 1.9); for (const [x, c] of [[-4.2, 0xd8dce4], [-1.4, 0xff8a3c], [1.4, 0xd8dce4], [4.2, 0xff8a3c]]) { const z = 4.9 * Math.sqrt(1 - (x / 6.6) ** 2) + 0.6; Y.boru('spine001', c, [x, 40, z], 0.95, 0.95, 3.2); Y.boru('spine001', 0x2b2d33, [x, 42, z], 0.5, 0.5, 0.9, null, true); }
    Y.levha('spine003', 0x6a28a3, 46, 24, 1.15, 7.3, -k.ark + 0.9, true, 1.18);
  } },
  ikizler: { renk: { ust: 0xe33420, on: 0xe33420, alt: 0x202c58, bot: 0x4a2a18, el: 0xe9b48e, ten: 0xe9b48e }, cizgi: [0xe8301c, 0x1c2450, 1, 0.64], desen: a => (/spine|shoulder|upper_arm|forearm/.test(a) ? 0xffffff : -1), ciz(Y, k) {
    Y.surat({ ten: 0xdc9d74, kil: 0xa04a1c, goz: 1.05, kas: -0.1, agiz: 1, burun: 0.95 }); const { m, r } = k; for (const s of [-1, 1]) Y.halka('head', 0x20222a, Y.yuz(0.42 * s, 0.09, 0.35), 1.25, 0.17); Y.kutu('head', 0x20222a, Y.yuz(0, 0.12, 0.45), [1, 0.25, 0.3]); Y.kutu('head', 0xffffff, Y.yuz(0, -0.5, 0.25), [0.7, 0.55, 0.3]);
    Y.top('head', 0x12a08c, [m.x - 0.6, m.y + r.y * 0.72, m.z - 0.2], [r.x + 1.5, 1.7, r.z + 1.2], [0, 0, 0.16]); Y.koy('head', new THREE.CylinderGeometry(1, 1, 0.35, 18, 1, false, -1.1, 2.2), 0x0d7a6b, [m.x, m.y + r.y * 0.5, m.z + 1.4], [0.12, 0, 0], [r.x + 0.6, 1, r.z + 0.8]); for (const s of [-1, 1]) Y.top('head', 0xa04a1c, [m.x + s * (r.x + 0.1), m.y + 0.6, m.z + 0.3], [0.7, 1.9, 1.5]);
    for (const s of [-1, 1]) { for (const arka of [false, true]) for (let i = 0; i < 7; i++) { const y = 57.5 - i * 2.6, x = 3.1 * s; Y.kutu('spine003', 0xffc933, [x, y, k.yuzey(x, y, arka) + (arka ? -0.1 : 0.1)], [1.1, 2.9, 0.45]); } } Y.kemer(0x27345c, 40.2, 2.4);
  } },
  cambaz: { renk: { ust: 0xe5332f, on: 0xe5332f, alt: 0x4a1f5c, bot: 0x6d2a86, el: 0xf6efe6, ten: 0xf6efe6 }, desen: (a, x) => (/spine|shoulder|upper_arm|forearm/.test(a) ? (x > 0 ? 0xe5332f : 0xff9a1f) : /thigh|shin|hips/.test(a) ? (x > 0 ? 0x5a2470 : 0xb3202a) : -1), ciz(Y, k) {
    Y.surat({ ten: 0xf6efe6, kil: 0x5a2470, goz: 1, kas: -0.35, agiz: 1, burun: 1.15, burunRenk: 0xe5332f }); const { m, r } = k; for (const s of [-1, 1]) Y.top('head', 0xff7d6b, Y.yuz(0.66 * s, -0.22, -0.1), [0.75, 0.6, 0.3]);
    for (const s of [-1, 1]) { const c = s > 0 ? 0x5a2470 : 0xe5332f; Y.koy('head', new THREE.SphereGeometry(1, 14, 9, s > 0 ? -R90 : R90, Math.PI, 0, Math.PI * 0.52), c, [m.x, m.y + r.y * 0.3, m.z], null, [r.x + 0.6, r.y * 0.86, r.z + 0.6]); Y.koy('head', new THREE.ConeGeometry(1.9, 7, 12), c, [m.x + s * 4.4, m.y + r.y + 1.5, m.z], [0, 0, -s * 0.95]); Y.koy('head', new THREE.ConeGeometry(0.95, 4, 10), c, [m.x + s * 8, m.y + r.y + 1.7, m.z], [0, 0, -s * 2.1]); Y.top('head', ALTIN, [m.x + s * 9.4, m.y + r.y - 0.2, m.z], 0.85, null, true); }
    Y.halka('spine003', BEYAZ, [0, 59.6, 0.2], 3.9, 1.05, [R90, 0, 0], [1.1, 1.05, 0.8]); Y.halka('spine003', 0xff9a1f, [0, 58.7, 0.2], 4.7, 0.7, [R90, 0, 0], [1.1, 1.05, 0.7]); for (let i = 0; i < 3; i++) Y.top('spine003', BEYAZ, [0, 54 - i * 4, k.yuzey(0, 54 - i * 4) + 0.3], [1.1, 1.1, 0.8]); Y.kemer(0x5a2470, 40.5, 2.2);
  } },
  ayna: { renk: { ust: 0x2f74e6, on: 0x2f74e6, alt: 0x333d52, bot: 0x17181c, el: 0x4c5057, ten: 0x39414f }, ciz(Y, k) {
    const { m, r } = k; Y.top('head', 0xdfe9f2, [m.x, m.y + 0.1, m.z + r.z * 0.42], [r.x + 0.55, r.y + 0.2, r.z * 0.78], null, true); Y.halka('head', ALTIN, [m.x, m.y + 0.1, m.z + r.z * 0.4], 1, 0.13, null, [r.x + 1.05, r.y + 0.75, 5], true); Y.top('head', ALTIN, [m.x, m.y + r.y + 1.3, m.z + r.z * 0.4], [1.1, 0.8, 0.6], null, true); for (const s of [-1, 1]) Y.top('head', ALTIN, [m.x + s * 1.6, m.y + r.y + 0.8, m.z + r.z * 0.4], [0.7, 0.5, 0.5], null, true); Y.koy('head', kubbe(0.6), 0x2459b8, [m.x, m.y, m.z - 0.7], [-0.6, 0, 0], [r.x + 0.8, r.y + 0.6, r.z + 0.7]);
    Y.kemer(0x17181c, 40.5, 1.8); Y.kutu('spine001', GUMUS, [0, 40.5, 5], [2.2, 1.8, 0.5], null, true); Y.halka('spine003', ALTIN, [0, 52, k.yuzey(0, 52) + 0.25], 1.9, 0.25, null, 1, true); Y.top('spine003', 0xdfe9f2, [0, 52, k.yuzey(0, 52) + 0.15], [1.8, 1.8, 0.35], null, true);
  } },
  pehlivan: { renk: { ust: 0xd9743c, on: 0xd9743c, alt: 0x1c1512, baldir: 0xd9743c, bot: 0xc9652f, el: 0xd9743c, ten: 0xd9743c, eklem: 0xc4622e }, ciz(Y, k) {
    Y.surat({ ten: 0xc4622e, kil: 0x14100e, kas: 0.3, kasKalin: 1, biyik: 1.85, burun: 1.4 }); const { m, r } = k; Y.koy('head', kubbe(0.42), 0x14100e, [m.x, m.y + 0.5, m.z - 0.5], [-0.35, 0, 0], [r.x + 0.3, r.y + 0.15, r.z + 0.3]); for (const s of [-1, 1]) Y.top('head', 0xc4622e, [m.x + s * (r.x + 0.35), m.y - 0.2, m.z - 0.2], [0.5, 1.2, 0.8]);
    for (const s of [-1, 1]) { Y.top('spine003', 0xe08148, [3 * s, 53.4, k.on - 2.1], [3.3, 2.7, 1.9]); Y.top('upper_arm' + (s > 0 ? 'L' : 'R'), 0xd9743c, [8.6 * s, 57.2, -0.4], [2.7, 2.5, 2.6]); }
    // altın kemer: levha, kırmızı taşlar
    Y.kemer(0x5a1212, 40.6, 5); Y.kemer(ALTIN, 42.8, 0.7, true); Y.kemer(ALTIN, 38.4, 0.7, true); Y.top('spine001', ALTIN, [0, 40.6, 4.5], [3.5, 3, 1.1], null, true); Y.top('spine001', 0xd01818, [0, 40.6, 5.5], [1.4, 1.2, 0.5]); for (const s of [-1, 1]) { Y.top('spine001', ALTIN, [4.5 * s, 40.6, 3.4], [1.6, 1.9, 0.8], [0, 0.75 * s, 0], true); Y.top('spine001', 0xd01818, [4.8 * s, 40.6, 4], [0.65, 0.75, 0.4], [0, 0.75 * s, 0]); Y.boru('shin' + (s > 0 ? 'L' : 'R'), 0x2c211b, [3.9 * s, 15.6, 0], 2.7, 2.6, 1.6); }
  } }
};
// yuzey(x, y, arka): gövdenin o noktadaki ön (arka) yüzeyinin z'si; düğme ve kayış gövdeye otursun
export const kilikParcalari = (kod, m, r, on, ark, yuzey) => { const Y = kurucu(m, r, on, ark, yuzey); GORUNUS[kod].ciz(Y, { m, r, on, ark, yuzey }); return Y.bitir(); };
// Gövde köşesinin rengi: a kemiğin adı (DEF- dahil), x y z inç
export function kilikRenk(kod, a, x, y, z, eklem) {
  const G = GORUNUS[kod], R = G.renk; if (G.desen) { const d = G.desen(a, x, y, z); if (d >= 0) return d; }
  if (/foot|toe/.test(a) || (/shin/.test(a) && y < 9 && !R.baldir)) return R.bot; if (/hand|f_|thumb/.test(a)) return R.el; if (/head|neck/.test(a)) return R.ten; if (/shin/.test(a) && R.baldir) return y < 16.5 ? R.baldir : R.alt; if (/thigh|shin|hips/.test(a)) return R.alt; if (/forearm/.test(a)) return R.on; return eklem && R.eklem ? R.eklem : R.ust;
}
