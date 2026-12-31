// Meydan: karşıdaki oyuncu (üçüncü kişi). Manken iskeleti kliplerden örneklenir, üst gövde bakışa çevrilir, eller silaha uzatılır.
// Oyuncu girdisi: { id, p: ayak [x,y,z], v: hız, yaw, pitch (derece), comel 0..1, yerde, canli, silah 0..6, doldur 0..1 (0 = yok), takim 0|1, zirh, kask }
// Hesap "manken uzayında" ve inç ile yapılır: x sol, y yukarı, z ileri. Dünyaya geçiş (x,y,z) → (z,x,y) döngüsüdür (aşağıda CEVIR).
// Silah uzayı: başlangıç kabzanın üstü, +X namlu, +Z yukarı. silahlar.dunyaModeli(no) varsa o, yoksa basit bir vekil çizilir.
import { GORUNUS, kilikParcalari, kilikRenk } from './gorunus.js';
import * as THREE from 'three';
import { clone as iskeletKopya } from 'three/addons/utils/SkeletonUtils.js';

const DER = Math.PI / 180, INC = 39.37;
// Kumaş deseni: düz renkli manken "oyuncak" gibi duruyordu. Duruş konumuna (kemikler oynamadan önceki yer) bağlı üç boyutlu gürültüyle
// koyu ve açık kamuflaj lekeleri + ince dokuma; doku dosyası gerekmez, hareket ederken desen kumaşa yapışık kalır.
// guc: [leke, dokuma] (0 = yok), olcek: geometri biriminden inçe çarpan.
const KUMAS_GLSL = `
  varying vec3 vKumas; uniform vec2 kGuc;
  float kKar(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float kGur(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(kKar(i), kKar(i + vec3(1.0, 0.0, 0.0)), f.x), mix(kKar(i + vec3(0.0, 1.0, 0.0)), kKar(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
               mix(mix(kKar(i + vec3(0.0, 0.0, 1.0)), kKar(i + vec3(1.0, 0.0, 1.0)), f.x), mix(kKar(i + vec3(0.0, 1.0, 1.0)), kKar(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }`;
// Görünürlük (0.7): oyuncu "ışık ve gölgeden adamı görmek zor" dedi; ölçüm de öyle gösterdi (gölgedeki rakip ile arkasındaki yerin parlaklığı aynıydı).
// Üç şey birlikte çalışır:
//  1) üniforma orta-açık ve doygun takım rengi, teçhizat koyu: açık zeminde koyu parçalar, koyu zeminde açık parçalar ayrılır (RENK tablosu);
//  2) taban ışığı (kTaban): gövdenin ışıması yayılma rengi × kTaban'ın altına düşmez, yani gölgedeki adam kararmaz;
//  3) kenar ışığı (kKenar): bakışa yan duran yüzeyler en az bu kadar parlar; siluetin çevresi koyu zeminde belirir.
// 2 ve 3 "en az" kuralıdır: güneşte zaten parlak olan yüzeye bir şey eklemez, parlama yapmaz. İki takıma da aynı uygulanır.
// Ölçüm (arac/gorunur.js, 45 bakış çifti, Harman): taban 0,95 → 1,3 gölgedeki renk farkını 20,6'dan 25,6'ya çıkardı; beyaz kenar ışığını güçlendirmek ise
// farkı düşürdü (rengi beyaza çekiyor). Bu yüzden kenar ışığı parçanın kendi rengine boyanır ve ölçülü tutulur; asıl işi taban ışığı ve üniforma rengi yapar.
// Yayındaki değerlerle (taban 1,15, boyalı kenar, son renkler) kırmızı takımın ortanca farkı Harman'da 26,5 (gölgede 27,9), Çarşı'da 25,9; mavi takımın 27,5 ve 30,5.
// Düzeltmeden önce 8,1 ve 10,2 idi. Ölçümün sınırları arac/gorunur.js başında yazılı.
export const GORUNUR = { kKenar: { value: new THREE.Color(0.6, 0.57, 0.52) }, kTaban: { value: 1.15 } };
const GORUNUR_GLSL = `{ float kf = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ); kf *= kf * sqrt( kf );
      vec3 kTon = mix( vec3( 1.0 ), diffuseColor.rgb / max( 0.04, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) ), 0.65 );
      outgoingLight = max( max( outgoingLight, diffuseColor.rgb * kTaban ), kKenar * kTon * kf ); }
    #include <opaque_fragment>`;
function belirgin(m) {   // kumaş deseni olmayan parçalar (kayış, cam) için yalnız taban ve kenar ışığı. Rakibin silahı eldeki silahla aynı malzemeyi paylaşır, ona uygulanmaz.
  m.onBeforeCompile = sh => { sh.uniforms.kKenar = GORUNUR.kKenar; sh.uniforms.kTaban = GORUNUR.kTaban;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 kKenar; uniform float kTaban;').replace('#include <opaque_fragment>', GORUNUR_GLSL); };
  m.customProgramCacheKey = () => 'belirgin'; return m;
}
function kumas(m, guc, olcek) {
  m.onBeforeCompile = sh => {
    sh.uniforms.kGuc = { value: new THREE.Vector2(guc[0], guc[1]) }; sh.uniforms.kOlcek = { value: olcek }; sh.uniforms.kKenar = GORUNUR.kKenar; sh.uniforms.kTaban = GORUNUR.kTaban;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKumas; uniform float kOlcek;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKumas = position * kOlcek;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 kKenar; uniform float kTaban;\n' + KUMAS_GLSL).replace('#include <opaque_fragment>', GORUNUR_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float kn = kGur(vKumas * 0.15) * 0.62 + kGur(vKumas * 0.41 + 7.3) * 0.38;
          diffuseColor.rgb *= mix(1.0, 0.58, kGuc.x * (1.0 - smoothstep(0.40, 0.45, kn))) * mix(1.0, 1.34, kGuc.x * smoothstep(0.58, 0.63, kn)) * (1.0 + kGuc.y * (kGur(vKumas * 2.6) - 0.5)); }`);
  };
  m.customProgramCacheKey = () => 'kumas';
  return m;
}
const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const CEVIR = new Q4(0.5, 0.5, 0.5, 0.5), CEVIR_TERS = CEVIR.clone().invert();   // manken → oyuncu (x ileri, y sol, z yukarı)
const EX = new V3(1, 0, 0), EY = new V3(0, 1, 0), EZ = new V3(0, 0, 1);
const COMEL_INIS = 18, KAFA_Y = 66, COMEL_EGIM = 16, BICAK_SURE = 0.6, KALCA = [1];   // KAFA_Y: kafa kutusunun ortası (61..71); çömelince 18 iner
const YURU_HIZ = 44, KOS_HIZ = 210, COMEL_HIZ = 28;   // kliplerin yere göre doğal hızı (ölçüldü, birim/sn)

// Sağ el ile silahın ilişkisi Pistol_Aim_Neutral duruşundan ölçüldü (manken uzayı, silah ileri bakarken)
const KABZA = new V3(0.9, 2.2, 2.8);          // bilekten kabza üstüne
const SOL_TABANCA = new V3(2.3, -4.5, -4.4);  // kabza üstünden sol bileğe (tabanca)
const SINIF = ['tufek', 'tabanca', 'tufek', 'tufek', 'tufek', 'tabanca', 'bicak', 'bomba', 'bomba', 'bomba', 'bicak'];   // 10: kelebek bıçak (bıçağın başka görünümü)
const ON_EL = [10, 0, -0.6];
const RENK = [
  // 0.7: mavi takım ve kırmızı takım. Üst (gömlek, kollar) doygun takım rengi, pantolon koyu nötr, yelek ve teçhizat koyu, kask takım renginde.
  // Haki üniforma sıcak renkli duvarlara, lacivert de gölgeye karışıyordu; kehribar denendi, güneşli sarı sıvada kayboldu (en düşük fark 8), kırmızıda 13.
  { ust: 0x3f73b3, alt: 0x363f52, eklem: 0x1a2536, bot: 0x15161a, eldiven: 0x1b1d22, bas: 0x1c2230, yelek: 0x1f2a3d, teci: 0x2a3a55, kask: 0x33507f, serit: 0x121824 },
  { ust: 0xdb4a2f, alt: 0x5a3f38, eklem: 0x2e1b17, bot: 0x1a1513, eldiven: 0x221c1a, bas: 0x2a1f1c, yelek: 0x3a2a26, teci: 0x4d322b, kask: 0x9a3a2a, serit: 0x231614 }
];

const sik = (a, x, y) => (a < x ? x : a > y ? y : a), yumus = t => (t = sik(t, 0, 1), t * t * (3 - 2 * t));
const faz = (s, kl) => ((s.faz + kl.faz) % 1) * kl.sure, GOV = (b, i) => (i === 0 ? b.bel : i === 1 ? b.karin : b.gogus);
const aciFark = a => { a = (a + 180) % 360; if (a < 0) a += 360; return a - 180; };
const yaklas = (a, b, hiz, dt) => a + (b - a) * (1 - Math.exp(-hiz * dt));

// ---------- geçici nesneler (kare başına ayırma yapılmaz) ----------
const a1 = new V3(), a2 = new V3(), a3 = new V3(), a4 = new V3(), a5 = new V3(), hedefV = new V3(), kutupV = new V3();
const q1 = new Q4(), q2 = new Q4(), q3 = new Q4(), qSilah = new Q4(), qSol = new Q4(), qTut = new Q4(), pSilah = new V3(), pSol = new V3(), kayma = new V3();

// ---------- klip örnekleme ----------
class Klip {
  constructor(c, adlar) {
    this.sure = c.duration; this.d = new Array(adlar.length).fill(null); this.kalca = null; this.faz = 0;
    for (const t of c.tracks) {
      const n = t.name.lastIndexOf('.'), i = adlar.indexOf(t.name.slice(0, n)), tur = t.name.slice(n + 1);
      if (i < 1) continue;   // kök kemik sabittir
      if (tur === 'quaternion') this.d[i] = t.createInterpolant(); else if (tur === 'position' && i === 1) this.kalca = t.createInterpolant();
    }
  }
}
// Bir duruş: yerel dönüşler + kalça yeri. Ağırlıklı toplanır, sonunda normalize edilir.
class Durus {
  constructor(n, liste) { this.n = n; this.l = liste; this.q = new Float32Array(n * 4); this.k = new V3(); this.w = 0; }
  sifirla() { this.q.fill(0); this.k.set(0, 0, 0); this.w = 0; return this; }
  ekle(klip, t, w) {
    if (w <= 0.0005) return this;
    const q = this.q, l = this.l; t = sik(t, 0, klip.sure - 1e-4);
    for (let n = 0; n < l.length; n++) {
      const i = l[n], e = klip.d[i]; if (!e) continue;
      const r = e.evaluate(t), j = i * 4, s = q[j] * r[0] + q[j + 1] * r[1] + q[j + 2] * r[2] + q[j + 3] * r[3] < 0 ? -w : w;
      q[j] += r[0] * s; q[j + 1] += r[1] * s; q[j + 2] += r[2] * s; q[j + 3] += r[3] * s;
    }
    if (klip.kalca) { const r = klip.kalca.evaluate(t); this.k.x += r[0] * w; this.k.y += r[1] * w; this.k.z += r[2] * w; }
    this.w += w; return this;
  }
  bitir() { if (this.w > 0) this.k.multiplyScalar(1 / this.w); for (let i = 1; i < this.n; i++) { const j = i * 4, q = this.q, l = Math.hypot(q[j], q[j + 1], q[j + 2], q[j + 3]) || 1; q[j] /= l; q[j + 1] /= l; q[j + 2] /= l; q[j + 3] /= l; } return this; }
  al(i, c) { return c.fromArray(this.q, i * 4); }
  koy(i, c) { c.toArray(this.q, i * 4); }
}

export class Kisiler {
  constructor(sahne, manken, silahlar) {
    this.sahne = sahne; this.silahlar = silahlar; this.manken = manken; this.liste = new Map(); this.kare = 0;
    this.kutuGoster = false;   // deneme: vuruş kutularını tel kafes çizer
    Kisiler.son = this;        // deneme sayfasından erişim: (await import('./src/g/kisi.js')).Kisiler.son.kutuGoster = true
    this.bosuna = !manken || !manken.scene; if (this.bosuna) return;
    this._iskeletHazirla(); this._goruntuHazirla();
  }

  // ---------- hazırlık ----------
  _iskeletHazirla() {
    const s = this.manken.scene; s.updateMatrixWorld(true);
    let kok = null; s.traverse(o => { if (o.isBone && !kok) kok = o; });
    const kem = []; kok.traverse(o => { if (o.isBone) kem.push(o); });   // ana kemik hep çocuktan önce; 0 = root, 1 = kalça
    this.ad = kem.map(o => o.name); this.N = kem.length;
    this.ana = kem.map(o => kem.indexOf(o.parent)); this.ofs = kem.map(o => o.position.clone().multiplyScalar(INC));
    this.qBag = kem.map(o => o.getWorldQuaternion(new Q4())); this.pBag = kem.map(o => o.getWorldPosition(new V3()).multiplyScalar(INC));
    this.bagTers = kem.map(o => o.matrixWorld.clone().invert());
    const b = this.b = {}; for (const [k, ad] of Object.entries({ kalca: 'hips', bel: 'spine001', karin: 'spine002', gogus: 'spine003', boyun: 'neck', bas: 'head', kolR: 'upper_armR', onR: 'forearmR', elR: 'handR', kolL: 'upper_armL', onL: 'forearmL', elL: 'handL', butR: 'thighR', baldirR: 'shinR', ayakR: 'footR', parmakR: 'toeR', butL: 'thighL', baldirL: 'shinL', ayakL: 'footL', parmakL: 'toeL' })) b[k] = this.ad.indexOf('DEF-' + ad);
    this.Q = kem.map(() => new Q4()); this.P = kem.map(() => new V3()); this.Q[0].copy(this.qBag[0]); this.P[0].set(0, 0, 0);
    const hepsi = kem.map((_, i) => i).slice(1), bacak = i => /thigh|shin|foot|toe/.test(this.ad[i]);
    this.altL = hepsi.filter(i => i === 1 || bacak(i)); this.ustL = hepsi.filter(i => !bacak(i)); 
    this.alt = new Durus(this.N, this.altL); this.ust = new Durus(this.N, this.ustL); this.gec = new Durus(this.N, hepsi);
    this.k = {}; for (const c of this.manken.animations) this.k[c.name] = new Klip(c, this.ad);
    const k = this.k;
    this.bacakL = hepsi.filter(bacak); this.govdeL = [1, b.bel, b.karin, b.gogus]; this.ustUcL = this.ustL.filter(i => !this.govdeL.includes(i)); this.sarsL = [b.bel, b.karin, b.gogus, b.boyun];
    this.bacak = [[b.butR, b.baldirR, b.ayakR, b.parmakR], [b.butL, b.baldirL, b.ayakL, b.parmakL]]; this.ayak = [0, 1].map(() => ({ p: new V3(), q: new Q4(), kutup: new V3() })); this.qG = [new Q4(), new Q4(), new Q4()];
    // Sol parmakların fazladan kapanması (tüfek kundağı): eksen her eklemin ana kemiği uzayında
    this.kapa = this.ad.map((a, i) => { const e = /^DEF-f_.*0([123])L$/.exec(a); return e ? new Q4().setFromAxisAngle(new V3(0, 0, -1).applyQuaternion(this.qBag[b.elL]).applyQuaternion(this.qBag[this.ana[i]].clone().invert()), [0, 22, 34, 24][+e[1]] * DER) : null; });
    this.omuzL = this.ad.indexOf('DEF-shoulderL');
    this.parmak = this.ad.map(a => /f_|thumb/.test(a)); this.q0Ters = this.qBag[0].clone().invert();
    // Nişan duruşunda sağ ve sol elin dönüşü: silah ileri bakarken
    this._fk(this.gec.sifirla().ekle(k.Pistol_Aim_Neutral, 0, 1).bitir(), hepsi);
    this.qElR = this.Q[b.elR].clone(); this.qElL = this.Q[b.elL].clone();
    // Tüfeği alttan tutan sol el: avuç yukarı (yerel +X), parmaklar sağa-ileri (yerel +Y)
    const avuc = new V3(-0.35, 0.93, 0).normalize(), par = new V3(-0.62, -0.2, 0.75); par.addScaledVector(avuc, -par.dot(avuc)).normalize();
    this.qElLTufek = new Q4().setFromRotationMatrix(new THREE.Matrix4().makeBasis(avuc, par, new V3().crossVectors(avuc, par)));
    this.solTufek = par.clone().multiplyScalar(-3.3).addScaledVector(avuc, -1.3);   // tutuş noktasından bileğe
    // Yürüme kliplerinin fazı: sağ ayağın en ileride olduğu an ortak başlangıç sayılır
    for (const ad of ['Walk_Loop', 'Jog_Fwd_Loop', 'Crouch_Fwd_Loop']) {
      let en = -1e9; for (let i = 0; i < 48; i++) { this._fk(this.gec.sifirla().ekle(k[ad], i / 48 * k[ad].sure, 1).bitir(), hepsi); const z = this.P[b.ayakR].z; if (z > en) { en = z; k[ad].faz = i / 48; } }
    }
    this.boyBut = this.ofs[b.baldirR].length(); this.boyBaldir = this.ofs[b.ayakR].length(); this.boyKol = this.ofs[b.onR].length(); this.boyOn = this.ofs[b.elR].length();
  }

  _goruntuHazirla() {
    const aglar = []; this.manken.scene.traverse(o => { if (o.isSkinnedMesh) aglar.push(o); });
    const ad = this.ad, bas = this.ad.indexOf('DEF-head'), iskelet = aglar[0].skeleton, kemAd = iskelet.bones.map(o => o.name);
    const baskin = (g, i) => { let en = 0, e = 0; for (let j = 0; j < 4; j++) { const w = g.attributes.skinWeight.getComponent(i, j); if (w > e) { e = w; en = g.attributes.skinIndex.getComponent(i, j); } } return kemAd[en]; };
    const bk = this.basKutu = new THREE.Box3(), gk = this.govdeKutu = new THREE.Box3(), v = new V3(), c = new THREE.Color();
    const adlar = aglar.map(o => { const g = o.geometry, l = []; for (let i = 0; i < g.attributes.position.count; i++) l.push(baskin(g, i)); return l; });
    aglar.forEach((o, m) => { const g = o.geometry; for (let i = 0; i < g.attributes.position.count; i++) { v.fromBufferAttribute(g.attributes.position, i).multiplyScalar(INC); if (adlar[m][i] === ad[bas]) bk.expandByPoint(v); else if (/spine00[23]/.test(adlar[m][i]) && v.y > 47 && v.y < 54) gk.expandByPoint(v); } });
    this.malzeme = kumas(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }), [0.3, 0.16], INC);
    this.yelekMalzeme = [0, 1].map(t => kumas(new THREE.MeshStandardMaterial({ color: RENK[t].yelek, roughness: 0.9, side: THREE.DoubleSide }), [0.2, 0.2], 1));
    this.techizat = [0, 1].map(t => kumas(new THREE.MeshStandardMaterial({ color: RENK[t].teci, roughness: 0.85 }), [0.2, 0.2], 1));
    this.kaskMalzeme = [0, 1].map(t => kumas(new THREE.MeshStandardMaterial({ color: RENK[t].kask, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide }), [0.15, 0.1], 1));
    this.seritMalzeme = [0, 1].map(t => belirgin(new THREE.MeshStandardMaterial({ color: RENK[t].serit, roughness: 0.7 })));
    this.camMalzeme = belirgin(new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.18, metalness: 0.3 })); this.gorunur = GORUNUR;
    this.adlar = adlar; this.kilik = new Map(); this.kilikMalzeme = kumas(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }), [0.05, 0.14], INC);   // er meydanının rakipleri (gorunus.js): kılık ilk görüldüğünde kurulur, sonra ortak kullanılır
    this.parcaMalzeme = belirgin(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, side: THREE.DoubleSide })); this.metalMalzeme = belirgin(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.75, side: THREE.DoubleSide }));
    // Takım başına renkli gövde: köşe rengi, köşeyi en çok çeken kemiğe göre
    this.govde = [0, 1].map(t => aglar.map((o, m) => {
      const g = o.geometry, y = new THREE.BufferGeometry(), n = g.attributes.position.count, r = new Float32Array(n * 3), eklem = /Joint/i.test(o.material.name), R = RENK[t];
      for (const k in g.attributes) y.setAttribute(k, g.attributes[k]); y.setIndex(g.index);
      for (let i = 0; i < n; i++) {
        const a = adlar[m][i]; let h = R.ust;
        if (/foot|toe/.test(a) || (/shin/.test(a) && g.attributes.position.getY(i) * INC < 9)) h = R.bot; else if (/hand|f_|thumb/.test(a)) h = R.eldiven; else if (/head|neck/.test(a)) h = eklem ? R.eklem : R.bas; else if (eklem) h = R.eklem; else if (/thigh|shin|hips/.test(a)) h = R.alt;
        c.setHex(h).toArray(r, i * 3);
      }
      y.setAttribute('color', new THREE.BufferAttribute(r, 3)); return y;
    }));
    // Kumaş payı: kollar ve bacaklar normal yönünde biraz kalınlaştırılır; manken çıplak durmasın (iki takım aynı yerleri paylaşır)
    // Aynı yerdeki köşeler ortak normal ve ortak payla itilir; yoksa gövde ile eklem ağının dikişi açılır.
    const kose = new Map(), kosAd = (p, i) => Math.round(p.getX(i) * 2e4) + ',' + Math.round(p.getY(i) * 2e4) + ',' + Math.round(p.getZ(i) * 2e4);
    aglar.forEach((o, m) => { const p = o.geometry.attributes.position, nr = o.geometry.attributes.normal; for (let i = 0; i < p.count; i++) { const a = kosAd(p, i); let e = kose.get(a); if (!e) kose.set(a, e = { n: new V3(), ad: adlar[m][i] }); e.n.add(v.fromBufferAttribute(nr, i)); } });
    for (const e of kose.values()) e.n.normalize();
    aglar.forEach((o, m) => {
      const g = o.geometry, p = g.attributes.position, yp = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const e = kose.get(kosAd(p, i)), a = e.ad, w = /thigh/.test(a) ? 0.95 : /shin/.test(a) ? 0.85 : /hips|spine001/.test(a) ? 0.5 : /upper_arm/.test(a) ? 0.75 : /forearm/.test(a) ? 0.55 : /foot|toe/.test(a) ? 0.35 : 0; const alt = /foot|toe/.test(a) && e.n.y < -0.3 ? 0 : w; for (let j = 0; j < 3; j++) yp[i * 3 + j] = p.getComponent(i, j) + e.n.getComponent(j) * alt / INC; }
      const y = new THREE.BufferAttribute(yp, 3); this.govde[0][m].setAttribute('position', y); this.govde[1][m].setAttribute('position', y);
    });
    // Yelek: gövde üçgenlerinin normal yönünde şişirilmiş kopyası; aynı iskelete bağlı olduğu için gövdeyle bükülür
    this.yelek = aglar.map((o, m) => {
      const g = o.geometry, p = g.attributes.position, nr = g.attributes.normal, y = new THREE.BufferGeometry(), yp = new Float32Array(p.count * 3), ix = [];
      for (let i = 0; i < p.count; i++) for (let j = 0; j < 3; j++) yp[i * 3 + j] = p.getComponent(i, j) + nr.getComponent(i, j) * 1.1 / INC;
      const icinde = i => /spine00[123]|shoulder/.test(adlar[m][i]) && p.getY(i) * INC > 41.5 && p.getY(i) * INC < 59 && Math.abs(p.getX(i) * INC) < 6.6;
      for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i), b = g.index.getX(i + 1), d = g.index.getX(i + 2); if (icinde(a) && icinde(b) && icinde(d)) ix.push(a, b, d); }
      for (const k of ['normal', 'skinIndex', 'skinWeight']) y.setAttribute(k, g.attributes[k]); y.setAttribute('position', new THREE.BufferAttribute(yp, 3)); y.setIndex(ix); return y;
    });
    const kutu = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const on = gk.max.z + 1, ark = gk.min.z - 1;
    this.parca = {
      cep: kutu(2.7, 3.6, 1.5), plaka: kutu(9, 10, 1.3), sirt: kutu(8.4, 9.5, 1.6), telsiz: kutu(1.5, 4, 1.3), on, ark,
      cam: new THREE.CylinderGeometry(1, 1, 2.1, 20, 1, false, -1.15, 2.3),
      serit: new THREE.TorusGeometry(1, 0.1, 6, 28), kulak: kutu(1, 2.6, 2.6)   // bütün kişiler aynı geometriyi paylaşır (kişi başına yeniden kurulmaz)
    };
    // Kask: başı saran yarım elips, arkada enseye iner, önde siper
    const m = bk.getCenter(new V3()), yr = bk.getSize(new V3()).multiplyScalar(0.5);
    this.basMerkez = m; this.basYari = yr;
    const kg = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), kp = kg.attributes.position;
    for (let i = 0; i < kp.count; i++) { v.fromBufferAttribute(kp, i); const oneAlt = v.z > 0.1 ? 0.14 : -0.45; if (v.y < oneAlt) { v.y = oneAlt; const l = Math.hypot(v.x, v.z) || 1; const h = Math.sqrt(Math.max(0, 1 - Math.min(0.12, v.y * v.y))); v.x *= h / l; v.z *= h / l; } kp.setXYZ(i, v.x * (yr.x + 1.25), v.y * (yr.y + 0.9), v.z * (yr.z + 1.1)); }
    kg.computeVertexNormals(); this.parca.kask = kg;
  }

  // ---------- kinematik ----------
  _fk(d, liste) {
    for (let n = 0; n < liste.length; n++) {
      const i = liste[n], a = this.ana[i]; d.al(i, q1); this.Q[i].copy(this.Q[a]).multiply(q1);
      if (i === 1) this.P[1].copy(d.k).multiplyScalar(INC).applyQuaternion(this.Q[0]); else this.P[i].copy(this.ofs[i]).applyQuaternion(this.Q[a]).add(this.P[a]);
    }
  }
  // İki kemikli uzanma: u üst kemik, m orta, s uç. Uç hedefe gider, orta eklem kutup yönüne bakar.
  _uzan(u, m, s, hedef, kutup, L1, L2) {
    const P = this.P, Q = this.Q;
    a1.copy(hedef).sub(P[u]); let L = a1.length(); a1.multiplyScalar(1 / (L || 1)); L = sik(L, Math.abs(L1 - L2) + 0.2, (L1 + L2) * 0.998);
    const c = sik((L1 * L1 + L * L - L2 * L2) / (2 * L1 * L), -1, 1), sn = Math.sqrt(1 - c * c);
    a2.copy(kutup).addScaledVector(a1, -kutup.dot(a1)); if (a2.lengthSq() < 1e-6) a2.set(0, -1, 0).addScaledVector(a1, a1.y); a2.normalize();
    a3.copy(a1).multiplyScalar(c * L1).addScaledVector(a2, sn * L1);       // u → m
    a4.copy(a1).multiplyScalar(L).sub(a3);                                  // m → s
    a5.copy(this.ofs[m]).applyQuaternion(Q[u]).normalize(); q1.setFromUnitVectors(a5, a3.normalize()); Q[u].premultiply(q1); Q[m].premultiply(q1);
    P[m].copy(this.ofs[m]).applyQuaternion(Q[u]).add(P[u]);
    a5.copy(this.ofs[s]).applyQuaternion(Q[m]).normalize(); q1.setFromUnitVectors(a5, a4.normalize()); Q[m].premultiply(q1);
    P[s].copy(this.ofs[s]).applyQuaternion(Q[m]).add(P[m]);
  }

  // ---------- oyuncu kurma ----------
  _kur(id) {
    const s = { id, kok: new THREE.Group(), ic: new THREE.Group(), silahG: new THREE.Group(), kem: [], ag: [], yelekAg: [], silahlar: [], no: -1, silah: null, takim: -1, gorundu: 0, yeni: true,
      hiz: 0, twist: 0, geri: false, faz: 0, hava: 0, havaT: 0, inis: 0, comel: 0, donus: false, yaw: 0, tepme: 0, bicakT: -1, doldurW: 0, doldurT: 0, vurT: -1, vurKlip: null, vurW: 0, bacakW: 0, olW: 0, olT: 0, olBekle: 0,
      dusZ: 0, dusV: 0, dusP: new V3(), dusQ: new Q4(), dustu: false, kutular: null, kask: null, yelekEk: null };
    const m = iskeletKopya(this.manken.scene); m.scale.setScalar(INC); s.ic.quaternion.copy(CEVIR); s.ic.add(m, s.silahG); s.kok.add(s.ic);
    const kem = new Map(); m.traverse(o => { if (o.isBone) kem.set(o.name, o); if (o.isSkinnedMesh) s.ag.push(o); }); s.kem = this.ad.map(n => kem.get(n));
    // Kopyalama her ağa ayrı iskelet verir; kaynakta ortaksa kopyada da ortak yapılır: kişi başına tek iskelet güncellenir, tek kemik dokusu yüklenir.
    if (!this.kaynakAg) { this.kaynakAg = []; this.manken.scene.traverse(o => { if (o.isSkinnedMesh) this.kaynakAg.push(o); }); }
    s.ag.forEach((o, i) => { const k = this.kaynakAg; if (i > 0 && k[i] && k[i].skeleton === k[0].skeleton && o.skeleton !== s.ag[0].skeleton) { const eski = o.skeleton; o.bind(s.ag[0].skeleton, o.bindMatrix); eski.dispose(); } });
    s.ag.forEach((o, i) => {
      o.material = this.malzeme; o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
      const y = new THREE.SkinnedMesh(this.yelek[i], this.yelekMalzeme[0]); y.castShadow = y.receiveShadow = true; y.frustumCulled = false; o.parent.add(y); y.position.copy(o.position); y.quaternion.copy(o.quaternion); y.scale.copy(o.scale); y.bind(o.skeleton, o.bindMatrix); s.yelekAg.push(y);
    });
    this._donat(s); this.sahne.add(s.kok); this.liste.set(id, s); return s;
  }
  // Kemiğe bağlı parçalar bağlama duruşunda, manken uzayında (inç) yerleştirilir
  _tak(s, kemik) { const g = new THREE.Group(), i = this.ad.indexOf('DEF-' + kemik); g.matrixAutoUpdate = false; g.matrix.copy(this.bagTers[i]).multiply(new THREE.Matrix4().makeScale(1 / INC, 1 / INC, 1 / INC)); s.kem[i].add(g); return g; }
  _donat(s) {
    const P = this.parca, m = this.basMerkez, r = this.basYari, ekle = (g, geo, tur, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo, this.camMalzeme); o.userData.tur = tur; o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; o.castShadow = geo === P.kask || geo === P.plaka || geo === P.sirt; g.add(o); return o; };   // küçük parçalar (gözlük, şerit, cepler) gölge düşürmez: kişi başına 8 gölge çizimi azalır
    const bas = s.cam = this._tak(s, 'head'); ekle(bas, P.cam, 'cam', m.x, m.y + 0.35, m.z + 0.25).scale.set(r.x + 0.35, 1, r.z + 0.2);   // koyu gözlük: yüzün yönü okunsun
    s.kask = this._tak(s, 'head'); ekle(s.kask, P.kask, 'kask', m.x, m.y + 0.5, m.z);
    { const o = ekle(s.kask, P.serit, 'serit', m.x, m.y + 2.2, m.z); o.rotation.x = Math.PI / 2; o.scale.set(r.x + 1.0, r.z + 0.9, 5); }
    for (const y of [-1, 1]) ekle(s.kask, P.kulak, 'kask', m.x + y * (r.x + 1.1), m.y - 0.6, m.z - 0.3);
    s.yelekEk = this._tak(s, 'spine003'); const alt = this._tak(s, 'spine002'); s.yelekAlt = alt;
    ekle(s.yelekEk, P.plaka, 'yelek', 0, 51, P.on - 0.35); ekle(s.yelekEk, P.sirt, 'teci', 0, 51.5, P.ark + 1.7); ekle(s.yelekEk, P.telsiz, 'cam', 3.6, 53.5, P.on + 0.7);
    for (const x of [-3.1, 0, 3.1]) ekle(alt, P.cep, 'teci', x, 46.2, P.on + 0.55);
  }
  _kilikAl(kod) {
    let K = this.kilik.get(kod); if (K) return K; const c = new THREE.Color(), P = this.parca;
    const govde = this.govde[0].map((g, m) => {
      const y = new THREE.BufferGeometry(), p = g.attributes.position, n = p.count, r = new Float32Array(n * 3), eklem = /Joint/i.test(this.kaynakAg[m].material.name); for (const k in g.attributes) if (k !== 'color') y.setAttribute(k, g.attributes[k]); y.setIndex(g.index);
      for (let i = 0; i < n; i++) { const h = kilikRenk(kod, this.adlar[m][i], p.getX(i) * INC, p.getY(i) * INC, p.getZ(i) * INC, eklem); if (h === 0xffffff) r.fill(40, i * 3, i * 3 + 3); else c.setHex(h).toArray(r, i * 3); }   /* 40: çizgi işareti; komşu renkle arasında beyaz pay kalmasın diye çok büyük */ y.setAttribute('color', new THREE.BufferAttribute(r, 3)); return y;
    });
    this.kilik.set(kod, K = { govde, malzeme: this.kilikMalzeme, parca: kilikParcalari(kod, this.basMerkez, this.basYari, P.on, P.ark, (x, y, arka) => {   // gövde yüzeyi: noktaya en yakın köşelerin en öndeki (arkadaki)
      let z = 0; const g = this.govde[0]; for (let m = 0; m < g.length; m++) { const p = g[m].attributes.position; for (let i = 0; i < p.count; i++) { if (!/spine|shoulder|hips/.test(this.adlar[m][i])) continue; const dx = p.getX(i) * INC - x, dy = p.getY(i) * INC - y, pz = p.getZ(i) * INC; if (dx * dx + dy * dy < 2.4 && (arka ? pz < z : pz > z)) z = pz; } } return z; }) });
    const C = GORUNUS[kod].cizgi; if (C) {   // çizgili kumaş: beyaz işaretli bölgeye, bağlama duruşundaki yere göre çizgi (C: iki renk, 0 dikey / 1 yatay; kolda hep kol boyunca halka)
      const M = K.malzeme = this.kilikMalzeme.clone(); kumas(M, [0.03, 0.12], INC); const kur = M.onBeforeCompile; M.onBeforeCompile = sh => { kur(sh); sh.uniforms.cA = { value: new THREE.Color(C[0]) }; sh.uniforms.cB = { value: new THREE.Color(C[1]) }; sh.uniforms.cYon = { value: C[2] };
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 cA, cB; uniform float cYon;').replace('#include <color_fragment>', `#include <color_fragment>
        if (vColor.r > 1.0) { float cu = abs(vKumas.x) > 7.6 ? vKumas.x : (cYon > 0.5 ? vKumas.y : vKumas.x + 0.95), cf = abs(fract(cu / 3.8) - 0.5) * 2.0, cw = fwidth(cu) / 1.9; diffuseColor.rgb = mix(cA, cB, smoothstep(${(C[3] || 0.5).toFixed(2)} - cw, ${(C[3] || 0.5).toFixed(2)} + cw, cf)); }`); };
      M.customProgramCacheKey = () => 'kumas-cizgi' + (C[3] || 0.5);
    } return K;
  }
  _giydir(s, kod) {   // kod: rakibin adı ya da boş (takım üniforması)
    s.kilik = kod; if (s.kilikG) { for (const g of s.kilikG) g.removeFromParent(); s.kilikG = null; } s.cam.visible = !kod;
    if (!kod) { s.ag.forEach(o => { o.material = this.malzeme; }); s.takim = -1; return; }
    const K = this._kilikAl(kod); s.ag.forEach((o, i) => { o.geometry = K.govde[i]; o.material = K.malzeme; }); s.takim = -1; s.kilikG = [];
    for (const p of K.parca) { const g = this._tak(s, p.kemik), o = new THREE.Mesh(p.geo, p.metal ? this.metalMalzeme : this.parcaMalzeme); o.castShadow = !p.metal; o.receiveShadow = true; g.add(o); s.kilikG.push(g); }
  }
  _takimBoya(s, t) {
    s.takim = t; s.ag.forEach((o, i) => { o.geometry = this.govde[t][i]; }); for (const y of s.yelekAg) y.material = this.yelekMalzeme[t];
    const M = { cam: this.camMalzeme, kask: this.kaskMalzeme[t], serit: this.seritMalzeme[t], yelek: this.yelekMalzeme[t], teci: this.techizat[t] };
    for (const g of [s.kask, s.yelekEk, s.yelekAlt]) for (const o of g.children) o.material = M[o.userData.tur];
  }
  _vekil(no) {
    const g = new THREE.Group(), S = SINIF[no] || 'tufek', M = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.5, metalness: 0.4 });
    const k = (l, w, h, x, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(l, w, h), M); o.position.set(x, 0, z); g.add(o); };
    if (S === 'tufek') { k(11, 1.8, 3, -5, 0); k(12, 2, 3.4, 5, 0.6); k(9, 0.9, 0.9, 15, 1); k(2, 1.2, 4.5, 0.2, -2.6); k(2.4, 1.1, 6, 6, -3.6); g.userData.namlu = [19.5, 0, 1]; g.userData.onEl = [10, 0, -1]; }
    else if (S === 'tabanca') { k(8, 1.2, 1.7, 2.6, 0.9); k(1.9, 1.1, 4.4, 0, -2); g.userData.namlu = [6.6, 0, 1]; }
    else { k(4, 1, 1.2, -0.5, -0.6); k(7, 0.25, 1.3, 5, -0.5); g.userData.namlu = [8.5, 0, -0.5]; }
    return g;
  }
  _silahSec(s, no) {
    if (s.silah) s.silah.visible = false; s.no = no; let g = s.silahlar[no];
    if (!g) {
      try { if (this.silahlar && typeof this.silahlar.dunyaModeli === 'function') g = this.silahlar.dunyaModeli(no); } catch (e) { console.warn('dunyaModeli', no, e); }
      if (!g) g = this._vekil(no); else if (g.parent) g = g.clone();
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      const kt = new THREE.Box3().setFromObject(g), u = g.userData; u.dipcikUz = sik(-kt.min.x - 1.5, 8.5, 11);
      s.silahG.add(g); s.silahlar[no] = g;
    }
    g.visible = true; s.silah = g; s.dipcik = g.userData.dipcikUz; const tn = this.silahlar && this.silahlar.model && this.silahlar.model[no] && this.silahlar.model[no].tanim; s.onEl = g.userData.onEl || (tn && tn.sol && tn.sol.p) || ON_EL;   // onEl: sol elin tuttuğu nokta (el kundağının altı), silah uzayında
  }
  _sifirla(s, o) {
    s.yeni = false; s.hiz = 0; s.twist = 0; s.geri = false; s.hava = o.yerde ? 0 : 1; s.havaT = 0; s.inis = 0; s.comel = o.comel || 0; s.donus = false; s.yaw = o.yaw; s.tepme = 0; s.bicakT = -1; s.doldurW = 0;
    s.bacakW = 0; s.zaman = 0; s.vurT = -1; s.pimW = 0; s.pimAlt = 0; s.atT = 0; s.olW = 0; s.olT = 0; s.olBekle = 0; s.dustu = false;
  }

  // ---------- her kare ----------
  guncelle(oyuncular, dt) {
    if (this.bosuna) return;
    dt = sik(dt || 0, 0, 0.1); this.kare++;
    for (let i = 0; i < oyuncular.length; i++) { const o = oyuncular[i]; if (!o || !o.p) continue; const s = this.liste.get(o.id) || this._kur(o.id); if (s.gorundu !== this.kare - 1) s.yeni = true; s.gorundu = this.kare; this._oyuncu(s, o, dt); }
    for (const s of this.liste.values()) if (s.gorundu !== this.kare) { s.kok.visible = false; if (s.kutular) s.kutular.visible = false; }
  }

  _oyuncu(s, o, dt) {
    const k = this.k, b = this.b, Q = this.Q, P = this.P, alt = this.alt, ust = this.ust;
    const olu = !o.canli || s.olBekle > 0; s.olBekle = Math.max(0, s.olBekle - dt);
    if (s.yeni || (!olu && s.olW > 0)) this._sifirla(s, o);
    const kilik = o.gorunus && GORUNUS[o.gorunus] ? o.gorunus : ''; if ((s.kilik || '') !== kilik) this._giydir(s, kilik);
    const takim = o.takim ? 1 : 0; if (!kilik && s.takim !== takim) this._takimBoya(s, takim);
    const sno = (o.silah | 0) === 6 && o.bicak ? 10 : o.silah | 0; if (s.no !== sno) this._silahSec(s, sno);
    const sinif = SINIF[s.no] || 'tufek', zirh = !!o.zirh && !kilik; s.kask.visible = !!o.kask && !kilik; s.yelekEk.visible = s.yelekAlt.visible = zirh; for (const y of s.yelekAg) y.visible = zirh;
    const yaw = o.yaw || 0, pitch = sik(o.pitch || 0, -89, 89);
    s.kok.visible = true; s.kok.position.set(o.p[0], o.p[1], o.p[2]); s.kok.rotation.z = yaw * DER;

    // --- hareket ölçüleri ---
    const vx = o.v ? o.v[0] : 0, vy = o.v ? o.v[1] : 0, vz = o.v ? o.v[2] : 0, hizG = olu ? 0 : Math.hypot(vx, vy);
    s.hiz = yaklas(s.hiz, hizG, 14, dt); s.comel = yaklas(s.comel, sik(o.comel || 0, 0, 1), 30, dt);
    s.havaT = o.yerde ? 0 : s.havaT + dt; const havada = !o.yerde && (s.havaT > 0.07 || vz > 100) && !olu;
    s.hava = yaklas(s.hava, havada ? 1 : 0, havada ? 16 : 20, dt); s.inis = Math.max(0, s.inis - dt / 0.42);
    // Alt gövde: yürürken gidiş yönüne, dururken ayaklar yerinde kalır, bakış fazla dönünce yetişir
    s.twist -= aciFark(yaw - s.yaw); s.yaw = yaw; let donusAdim = 0;
    if (hizG > 12) {
      const yon = aciFark(Math.atan2(vy, vx) / DER - yaw), m = Math.abs(yon); if (m > 100) s.geri = true; else if (m < 80) s.geri = false;
      let h = s.geri ? aciFark(yon + 180) : yon; h = sik(h, -90, 90); s.twist = yaklas(s.twist, h, 13, dt); s.donus = false;
    } else if (!olu) {
      const m = Math.abs(s.twist); if (m > 50) s.donus = true; if (m < 3) s.donus = false; if (s.donus || havada) { s.twist = yaklas(s.twist, 0, 7, dt); donusAdim = sik(m / 20, 0, 1); }
    }
    s.twist = sik(s.twist, -95, 95);

    // --- alt gövde duruşu ---
    const v = s.hiz, c = yumus(s.comel), yu = sik(v / YURU_HIZ, 0, 1), ko = sik((v - YURU_HIZ) / (KOS_HIZ - 10 - YURU_HIZ), 0, 1), cy = sik(v / COMEL_HIZ, 0, 1);
    const wI = (1 - yu) * (1 - c), wY = yu * (1 - ko) * (1 - c), wK = yu * ko * (1 - c), wCI = c * (1 - cy), wCY = c * cy;
    const adim = wY * YURU_HIZ * k.Walk_Loop.sure + wK * KOS_HIZ * k.Jog_Fwd_Loop.sure + wCY * COMEL_HIZ * k.Crouch_Fwd_Loop.sure;
    if (adim > 0.5) s.faz = (s.faz + (s.geri ? -1 : 1) * v * dt / Math.max(adim, 12) + 1) % 1;
    s.zaman = (s.zaman + dt) % 1000; const hv = s.hava, y1 = 1 - hv, in1 = yumus(s.inis) * sik(1 - v / 150, 0, 1) * (1 - c) * 0.8, y2 = y1 * (1 - in1);
    const js = 0.42 + s.havaT * 1.5, jw = yumus((js - 0.8) / 0.4);
    alt.sifirla().ekle(k.Idle_Loop, s.zaman % k.Idle_Loop.sure, wI * y2).ekle(k.Walk_Loop, faz(s, k.Walk_Loop), wY * y2).ekle(k.Jog_Fwd_Loop, faz(s, k.Jog_Fwd_Loop), wK * y2)
      .ekle(k.Crouch_Idle_Loop, s.zaman % k.Crouch_Idle_Loop.sure, wCI * y2).ekle(k.Crouch_Fwd_Loop, faz(s, k.Crouch_Fwd_Loop), wCY * y2)
      .ekle(k.Jump_Land, 0.25 + (1 - s.inis) * 0.6, in1 * y1).ekle(k.Jump_Start, js, hv * (1 - jw)).ekle(k.Jump_Loop, s.zaman % k.Jump_Loop.sure, hv * jw).bitir();

    // --- üst gövde duruşu: nişan (yukarı/düz/aşağı), doldurma, bıçak, sarsılma ---
    const dol = !olu && o.doldur > 0; if (dol) s.doldurT = o.doldur; s.doldurW = yaklas(s.doldurW, dol && o.doldur < 0.9 ? 1 : 0, 13, dt); const wd = s.doldurW < 0.01 ? 0 : s.doldurW;
    let wb = 0, bt = 0; if (s.bicakT >= 0) { s.bicakT += dt; const u = s.bicakT / BICAK_SURE; if (u >= 1) s.bicakT = -1; else { wb = Math.min(yumus(u / 0.16), yumus((1 - u) / 0.35)); bt = 0.22 + 0.75 * u; } }
    const wa = (1 - wb), wp = Math.min(1, Math.abs(pitch) / 90) * 0.4;   // gövde bakışın bir kısmını, kollar ve silah tamamını alır
    ust.sifirla().ekle(k.Pistol_Aim_Neutral, 0, wa * (1 - wd) * (1 - wp)).ekle(pitch > 0 ? k.Pistol_Aim_Up : k.Pistol_Aim_Down, 0, wa * (1 - wd) * wp).ekle(k.Pistol_Reload, s.doldurT * k.Pistol_Reload.sure, wa * wd).ekle(k.Sword_Attack, bt, wb).bitir();
    let sars = 0;
    if (s.vurT >= 0) {
      const kl = s.vurKlip; s.vurT += dt; if (s.vurT >= kl.sure) s.vurT = -1;
      else for (const i of this.sarsL) { const e = kl.d[i]; if (!e) continue; q2.fromArray(e.evaluate(kl.sure - 1e-3)).invert(); q3.fromArray(e.evaluate(s.vurT)); q2.multiply(q3); q3.identity().slerp(q2, s.vurW); ust.al(i, q2).multiply(q3); ust.koy(i, q2); }
      sars = s.vurT >= 0 ? (1 - s.vurT / kl.sure) * s.vurW : 0;
    }
    s.bacakW = Math.max(0, s.bacakW - dt / 0.3); s.tepme *= Math.exp(-13 * dt);

    // --- bacaklar tam gidiş yönünde hesaplanır, ayak hedefleri saklanır ---
    const tw = s.twist * DER; this._fk(alt, KALCA); qTut.setFromAxisAngle(EY, tw);
    Q[1].premultiply(qTut); P[1].applyQuaternion(qTut); this._fk(alt, this.bacakL);
    for (let y = 0; y < 2; y++) { const B = this.bacak[y], a = this.ayak[y]; a.p.copy(P[B[2]]); a.q.copy(Q[B[2]]); a.kutup.copy(P[B[1]]).addScaledVector(P[B[0]], -0.5).addScaledVector(P[B[2]], -0.5); a1.set(0, 0, 2.5).applyQuaternion(qTut); a.kutup.add(a1); if (donusAdim > 0) a.p.y += Math.max(0, Math.sin(s.twist * 0.14 + y * Math.PI)) * 3 * donusAdim; }
    // Üst gövdenin kendi zinciri (kalçası dahil) ayrı çözülür; dönüşleri alınıp alt gövdenin üstüne oturtulur
    a2.copy(P[1]); q3.copy(Q[1]); this._fk(ust, this.govdeL); this.qG[0].copy(Q[b.bel]); this.qG[1].copy(Q[b.karin]); this.qG[2].copy(Q[b.gogus]);
    P[1].copy(a2); q1.setFromAxisAngle(EY, -tw * 0.4); Q[1].copy(q3).premultiply(q1);   // kalça dönüşün %60'ını alır, kalanı bele yayılır
    const ileriPay = (vx * Math.cos(yaw * DER) + vy * Math.sin(yaw * DER)) / 215, egim = (5 * sik(ileriPay, -0.6, 1.2) * y1 + COMEL_EGIM * c) * (1 - wb) * DER;
    q2.setFromAxisAngle(EX, egim);
    for (let i = 0; i < 3; i++) { q1.setFromAxisAngle(EY, tw * 0.6 * (0.6 - 0.3 * i) * (i < 2 ? 1 : 0)); Q[GOV(b, i)].copy(this.qG[i]).premultiply(q2).premultiply(q1); }
    for (let i = 0; i < 3; i++) { const g = GOV(b, i), an = this.ana[g]; P[g].copy(this.ofs[g]).applyQuaternion(Q[an]).add(P[an]); }
    this._fk(ust, this.ustUcL);
    // Baş bakışa döner
    const basP = -pitch * 0.9 * DER; q2.setFromAxisAngle(EX, basP * 0.5); q1.copy(this.qBag[b.boyun]).premultiply(q2); Q[b.boyun].slerp(q1, 0.7); P[b.bas].copy(this.ofs[b.bas]).applyQuaternion(Q[b.boyun]).add(P[b.boyun]);
    q3.copy(this.qBag[b.bas]).premultiply(q2.setFromAxisAngle(EX, basP)); if (sars > 0) { q2.setFromAxisAngle(EX, -sars * 0.35); q3.premultiply(q2); } Q[b.bas].copy(q3);

    // --- baş, vuruş kutusunun içinde kalacak biçimde bütün üst gövde kaydırılır; ayaklar yerinde kalır ---
    q2.setFromAxisAngle(EX, basP); a1.set(0, this.basMerkez.y - this.pBag[b.bas].y, this.basMerkez.z - this.pBag[b.bas].z).applyQuaternion(q2).add(P[b.bas]);   // başın ortası
    kayma.set(-a1.x * 0.9, (KAFA_Y - COMEL_INIS * s.comel - 7 * in1 - 2.5 * s.bacakW - a1.y) * 0.85, (0.3 - a1.z) * 0.9).multiplyScalar(1 - wb * 0.3);
    for (const i of this.ustL) P[i].add(kayma);
    for (let y = 0; y < 2; y++) {
      const B = this.bacak[y], a = this.ayak[y]; a.p.addScaledVector(kayma, hv); P[B[0]].copy(this.ofs[B[0]]).applyQuaternion(Q[1]).add(P[1]);
      this._uzan(B[0], B[1], B[2], a.p, a.kutup, this.boyBut, this.boyBaldir); Q[B[2]].copy(a.q); alt.al(B[3], q1); Q[B[3]].copy(a.q).multiply(q1);
    }

    // --- silah: önce bakış yönünde durur; doldurma ve bıçakta klipteki sağ ele bağlanır ---
    const kn = kutupV, tepAci = s.tepme * (sinif === 'tabanca' ? 5 : 2.6); qSilah.setFromAxisAngle(EX, -(pitch + tepAci) * DER);
    if (sinif === 'tufek') pSilah.copy(P[b.kolR]).add(a1.set(2.2, 1.2, 2.6)).add(a1.set(0, 0, s.dipcik - s.tepme * 1.5).applyQuaternion(qSilah));
    else if (sinif === 'tabanca') pSilah.copy(P[b.boyun]).add(a1.set(-1.6, -1.2, 1.5)).add(a1.set(0, 0.8, 15 - s.tepme * 1.2).applyQuaternion(qSilah));
    else {   // bıçak ve bomba. Pimi çekili bomba: kol geriye ve yukarı gerilir (yakına atışta aşağıda durur); rakip bundan anlar
      s.pimW = yaklas(s.pimW, sinif === 'bomba' && o.pim && !olu ? 1 : 0, 15, dt); s.pimAlt = yaklas(s.pimAlt, o.pim === 2 ? 1 : 0, 15, dt); const w = s.pimW, a = s.pimAlt;
      pSilah.copy(P[b.boyun]).add(a1.set(-7 - 3 * w, -7 + w * (12 - 19 * a), 1 - w * (4 - 3 * a))).add(a1.set(0, 0, 11 - 9 * w).applyQuaternion(qSilah));
    }
    if (s.atT > 0) s.atT -= dt; if (s.silah && sinif === 'bomba') s.silah.visible = !(s.atT > 0) && !olu;   // atılan bomba, silah değişene kadar elde görünmez
    const wk = Math.max(wd, wb);
    if (wk > 0) { q2.copy(this.qElR).invert().premultiply(Q[b.elR]); a2.copy(KABZA).applyQuaternion(q2).add(P[b.elR]); qSilah.slerp(q2, wk); pSilah.lerp(a2, wk); }
    // sağ el kabzada
    hedefV.copy(KABZA).applyQuaternion(qSilah).negate().add(pSilah); a1.copy(P[b.onR]).sub(P[b.kolR]).multiplyScalar(wb * 0.2); kn.set(-0.55, -1, -0.25).multiplyScalar(1 - wb).add(a1);
    this._uzan(b.kolR, b.onR, b.elR, hedefV, kn, this.boyKol, this.boyOn); Q[b.elR].copy(qSilah).multiply(this.qElR);
    pSilah.copy(KABZA).applyQuaternion(qSilah).add(P[b.elR]);   // kol yetişmezse silah elde kalır
    // sol el: tüfekte el kundağında (yetişmezse namlu boyunca geriye kayar), tabancada sağ elin altında, bıçakta önde
    if (sinif === 'tufek') {   // omuz da biraz öne gelir
      q1.setFromAxisAngle(EY, -20 * DER * (1 - wk)); Q[this.omuzL].premultiply(q1); P[b.kolL].copy(this.ofs[b.kolL]).applyQuaternion(Q[this.omuzL]).add(P[this.omuzL]);
      qSol.copy(qSilah).multiply(this.qElLTufek); const en = (this.boyKol + this.boyOn) * 0.985; let x = s.onEl[0];
      for (let i = 0; i < 24; i++) { pSol.set(s.onEl[1], s.onEl[2], x).add(this.solTufek).applyQuaternion(qSilah).add(pSilah); if (x <= 4 || pSol.distanceTo(P[b.kolL]) <= en) break; x -= 0.4; }
    } else if (sinif === 'tabanca') { qSol.copy(qSilah).multiply(this.qElL); pSol.copy(SOL_TABANCA).applyQuaternion(qSilah).add(pSilah); }
    else { q2.setFromAxisAngle(EX, -pitch * 0.5 * DER); qSol.copy(this.qElL).premultiply(q2); pSol.set(4, -8, 9).applyQuaternion(q2).add(P[b.boyun]); }
    if (wk > 0) { pSol.lerp(P[b.elL], wk); qSol.slerp(Q[b.elL], wk); }
    a1.copy(P[b.onL]).sub(P[b.kolL]).multiplyScalar(wb * 0.2); kn.set(0.5, -1, -0.1).multiplyScalar(1 - wb).add(a1);
    this._uzan(b.kolL, b.onL, b.elL, pSol, kn, this.boyKol, this.boyOn); Q[b.elL].copy(qSol);

    // --- kemiklere yaz; ölüyse ölüm klibine karış ---
    if (olu) { s.olT += dt; s.olW = Math.min(1, s.olW + dt / 0.14); }
    const ow = yumus(s.olW), D = k.Death01, ot = Math.min(s.olT, D.sure - 1e-3); a3.copy(P[1]);
    for (let i = 1; i < this.N; i++) {
      const an = this.ana[i], pr = this.parmak[i]; if (pr) { ust.al(i, q1); if (sinif === 'tufek' && this.kapa[i]) q1.premultiply(q2.identity().slerp(this.kapa[i], 1 - wk)); } else q1.copy(Q[an]).invert().multiply(Q[i]);
      if (ow > 0 && D.d[i]) q1.slerp(q2.fromArray(D.d[i].evaluate(ot)), ow); s.kem[i].quaternion.copy(q1);
    }
    a3.applyQuaternion(this.q0Ters).multiplyScalar(1 / INC); if (ow > 0) { const r = D.kalca.evaluate(ot); a3.lerp(a4.set(r[0], r[1], r[2]), ow); } s.kem[1].position.copy(a3);

    // --- silahın yeri; ölünce elden düşer ---
    if (olu) this._silahDus(s, dt, ow);
    s.silahG.position.copy(pSilah); s.silahG.quaternion.copy(qSilah).multiply(CEVIR_TERS);
    if (this.kutuGoster || s.kutular) this._kutular(s, o);
  }
  _silahDus(s, dt, ow) {
    if (!s.dustu) {   // ilk anda klipteki sağ eli izler, sonra serbest düşer
      s.kok.updateMatrixWorld(true); s.ic.getWorldQuaternion(q3).invert(); s.kem[this.b.elR].getWorldQuaternion(q1).premultiply(q3); s.kem[this.b.elR].getWorldPosition(a1); s.ic.worldToLocal(a1);
      q2.copy(this.qElR).invert().premultiply(q1); a2.copy(KABZA).applyQuaternion(q2).add(a1); qSilah.slerp(q2, ow); pSilah.lerp(a2, ow);
      if (s.olT < 0.3) return;
      s.dustu = true; s.dusP.copy(pSilah); s.dusQ.copy(qSilah); s.dusV = 0;
      a1.set(0, 0, 1).applyQuaternion(qSilah); q1.setFromAxisAngle(EY, Math.atan2(a1.x, a1.z)); s.yatQ = (s.yatQ || new Q4()).setFromAxisAngle(EZ, Math.PI / 2).premultiply(q1);
    }
    const yer = 1.1; if (s.dusP.y > yer) { s.dusV -= 800 * dt; s.dusP.y = Math.max(yer, s.dusP.y + s.dusV * dt); s.dusP.z += 14 * dt; } s.dusQ.slerp(s.yatQ, 1 - Math.exp(-14 * dt)); pSilah.copy(s.dusP); qSilah.copy(s.dusQ);
  }
  _kutular(s, o) {
    const S = typeof window !== 'undefined' && window.SIM; if (!S) return;
    if (!s.kutular) { s.kutular = new THREE.Group(); const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)); for (const h of [0xff2020, 0x20ff40, 0xffe020, 0x30a0ff]) s.kutular.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: h, depthTest: false, transparent: true }))); this.sahne.add(s.kutular); }
    s.kutular.visible = this.kutuGoster; if (!this.kutuGoster) return;
    S.vurusKutulari({ p: o.p, comelT: o.comel || 0 }).forEach((K, i) => { const m = s.kutular.children[i]; m.position.set((K.a[0] + K.b[0]) / 2, (K.a[1] + K.b[1]) / 2, (K.a[2] + K.b[2]) / 2); m.scale.set(K.b[0] - K.a[0], K.b[1] - K.a[1], K.b[2] - K.a[2]); });
  }

  // Oyuncunun namlusunun dünyadaki yeri
  namlu(id) {
    const s = this.liste && this.liste.get(id); if (!s || !s.silah || !s.kok.visible) return null;
    s.silah.updateWorldMatrix(true, false); const n = s.silah.userData.namlu; a1.set(n ? n[0] : 12, n ? n[1] : 0, n ? n[2] : 0).applyMatrix4(s.silah.matrixWorld); return [a1.x, a1.y, a1.z];
  }
  olay(id, olay, ek) {
    const s = this.liste && this.liste.get(id); if (!s) return;
    if (olay === 'ates') s.tepme = Math.min(1.6, s.tepme + 1);
    else if (olay === 'vurul') { const kafa = ek && ek.bolge === 'kafa', bacak = ek && ek.bolge === 'bacak'; s.vurKlip = kafa ? this.k.Hit_Head : this.k.Hit_Chest; s.vurT = 0; s.vurW = bacak ? 0.35 : 1; if (bacak) s.bacakW = 1; }
    else if (olay === 'ol') s.olBekle = 0.25;   // canli = false bir iki kare geç gelebilir
    else if (olay === 'bicak') s.bicakT = 0;
    else if (olay === 'firlat') { s.bicakT = 0; s.atT = 0.55; s.pimW = 0; }
    else if (olay === 'inis') s.inis = 1;
    else if (olay === 'zipla') { s.havaT = Math.max(s.havaT, 0.07); s.inis = 0; }
    // 'doldur': duruş, girdideki doldur ilerlemesini izler
  }
  temizle() {
    if (!this.liste) return;
    for (const s of this.liste.values()) { this.sahne.remove(s.kok); if (s.kutular) this.sahne.remove(s.kutular); const gor = new Set(); for (const o of s.ag) if (o.skeleton && !gor.has(o.skeleton)) { gor.add(o.skeleton); o.skeleton.dispose(); } }   // kemik dokuları bırakılır; geometriler ortaktır, kalır
    this.liste.clear();
  }
}
