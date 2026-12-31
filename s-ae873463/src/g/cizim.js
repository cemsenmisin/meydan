// Meydan: çizim katmanı (three.js). Dünya, gökyüzü, güneş ve gölgeler, eldeki silah, oyuncular, efektler ve görüntü işleme.
// Oyun kodu bu modülü window.CIZIM üzerinden kullanır. Eksenler oyunla aynıdır: x doğu, y kuzey, z yukarı.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { dokuYukle, gurultuDokusu, dunyaKur as dunyaYap, ISIK } from './dunya.js';
import { Silahlar } from './silah.js';
import { Kisiler } from './kisi.js';
import { Efektler } from './efekt.js';
import { Bombalar } from './bomba.js';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
const DER = Math.PI / 180;
const GUNES_YON = -112, ORTAM_TAVAN = 3.2, GUNES_GUCU = 8.2, ORTAM_GUCU = 1.7, MODELLER = ['fici', 'kova', 'testi', 'saksi'];
const ISIK_ADLARI = ['harman', 'carsi', 'burc', 'han', 'dam', 'poligon'], kisaAd = ad => ad.toLowerCase().replace(/ç/g, 'c').replace(/ş/g, 's').replace(/ı/g, 'i');   // pişmiş ışık dosyaları: kaynak/isik/<ad>.bin (arac/isik.mjs üretir)

let R, tuval, sahne, kamera, elSahne, elKamera, besteci, aoGecis, elGecis, isilti, smaa, fxaa, gunes, gunesHedef, elGunes, elOrtam, dokular, gurultu, modeller = {}, dunya = null, haritaSimdi = null;
// dogrudan: sahne ara hedef olmadan doğrudan ekrana çizilir (kenarlar dört örnekle yumuşar; ışıltı ve ek ortam gölgesi yoktur): en hızlı ve en keskin yol.
let silahlar, kisiler, efektler, bombalar, olcek = 1, isikler = {}, ayar = { dogrudan: false, ao: true, isilti: true, golge: 4096, enCokPiksel: 1.5, kenar: 'smaa' },   // kenar: kenar yumuşatma ('smaa' | 'fxaa' | 'yok')
   gunesYonu = new THREE.Vector3(-0.25, -0.62, 0.74), hazir = false;
const bilgi = { hata: '', gpu: '', kare: 0 };
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

// Gökyüzü: en parlak nokta (güneş) bulunur, görüntü yatayda kaydırılarak güneş istenen yöne getirilir.
function gokHazirla(doku) {
  const im = doku.image, W = im.width, H = im.height, d = im.data, n = d.length / (W * H);
  let en = -1, ec = 0, er = 0;
  for (let r = 0; r < H / 2; r += 2) for (let c = 0; c < W; c += 2) {
    const i = (r * W + c) * n, f = d instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat : x => x, p = f(d[i]) + f(d[i + 1]) + f(d[i + 2]);
    if (p > en) { en = p; ec = c; er = r; }
  }
  const boylam = -GUNES_YON, hedef = Math.round(((boylam / 360 + 0.5) % 1) * W), kay = ((hedef - ec) % W + W) % W;
  if (kay) { const satir = new d.constructor(W * n); for (let r = 0; r < H; r++) { const b = r * W * n; satir.set(d.subarray(b, b + W * n)); d.set(satir.subarray(0, (W - kay) * n), b + kay * n); d.set(satir.subarray((W - kay) * n), b); } }
  const enlem = (0.5 - (er + 0.5) / H) * Math.PI;
  gunesYonu.set(Math.cos(enlem) * Math.cos(GUNES_YON * DER), Math.cos(enlem) * Math.sin(GUNES_YON * DER), Math.sin(enlem)).normalize();
  // Ortam ışığı için güneşsiz kopya: güneşin kendisi ayrı bir ışıktır (gölge düşürür); gökyüzü dokusunda kalırsa gölgesiz ikinci bir güneş olur.
  // Yarım duyarlıklı artı sayılarda bit dizilimi değerle birlikte büyür; kırpma doğrudan bitler üzerinde yapılır.
  const kirp = (dizi, deger) => { const t = THREE.DataUtils.toHalfFloat(deger); for (let i = 0; i < dizi.length; i++) if ((i & 3) !== 3 && dizi[i] > t) dizi[i] = t; };
  const kopya = new Uint16Array(d); kirp(kopya, ORTAM_TAVAN); kirp(d, 30);
  const ortam = new THREE.DataTexture(kopya, W, H, doku.format, doku.type); ortam.mapping = THREE.EquirectangularReflectionMapping; ortam.colorSpace = doku.colorSpace; ortam.flipY = doku.flipY;
  ortam.minFilter = ortam.magFilter = THREE.LinearFilter; ortam.generateMipmaps = false; ortam.needsUpdate = true; doku.needsUpdate = true;
  let top = 0, say = 0; for (let r = 0; r < H / 2; r += 8) for (let c = 0; c < W; c += 8) { const i = (r * W + c) * n, f = THREE.DataUtils.fromHalfFloat; top += 0.2126 * f(kopya[i]) + 0.7152 * f(kopya[i + 1]) + 0.0722 * f(kopya[i + 2]); say++; }
  bilgi.gunes = { enlem: enlem / DER, sutun: ec, satir: er, kay, gokOrt: top / say };
  return ortam;
}

// kok: varlık klasörü (sonunda / ile).  ilerleme(oran): yükleme sürerken çağrılır.
async function baslat(t, kok, ilerleme) {
  tuval = t;
  try { R = new THREE.WebGLRenderer({ canvas: tuval, antialias: true, powerPreference: 'high-performance', stencil: false }); }
  catch (e) { bilgi.hata = String(e && e.message || e); return false; }
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.58; R.outputColorSpace = THREE.SRGBColorSpace;
  try { const u = R.getContext().getExtension('WEBGL_debug_renderer_info'); bilgi.gpu = u ? R.getContext().getParameter(u.UNMASKED_RENDERER_WEBGL) : ''; } catch (e) { /* bilgi yalnız */ }
  sahne = new THREE.Scene(); kamera = new THREE.PerspectiveCamera(74, 1, 2, 9000);
  elSahne = new THREE.Scene(); elKamera = new THREE.PerspectiveCamera(54, 1, 0.5, 400);   // eldeki silahın görüş açısı: duruşlar (silah_model.js, durus) bu açıya göre ayarlı

  let biten = 0, toplam = 1;
  const yon = new THREE.LoadingManager(); yon.onProgress = (u, b, tp) => { biten = b; toplam = tp; if (ilerleme) ilerleme(b / tp); };
  const bitti = new Promise((coz, red) => { yon.onLoad = coz; yon.onError = u => { bilgi.hata = 'yüklenemedi: ' + u; red(new Error(bilgi.hata)); }; });
  const anIstek = +new URLSearchParams(location.search).get('aniso');   // deneme düğmesi: ?aniso=1..16. Varsayılan 4: 8'e göre karede 0,5-1 ms kazandırıyor, fark yalnız çok uzaktaki zeminde seçilir
  dokular = dokuYukle(kok + 'doku/', yon, Math.min(anIstek >= 1 ? anIstek : 4, R.capabilities.getMaxAnisotropy()));
  gurultu = gurultuDokusu();
  let gok = null;
  new HDRLoader(yon).load(kok + 'gok/gok_2k.hdr', d => { gok = d; });
  const gltf = new GLTFLoader(yon);
  for (const ad of MODELLER) gltf.load(kok + 'model/' + ad + '/' + ad + '.gltf', g => { modeller[ad] = g.scene; });
  let manken = null, kol = null, kolDoku = null; gltf.load(kok + 'model/manken.glb', g => { manken = g; }); gltf.load(kok + 'model/kol.glb', g => { kol = g; });
  new THREE.TextureLoader(yon).load(kok + 'model/kol_renk.webp', d => { kolDoku = d; });
  const isikSoz = Promise.all(ISIK_ADLARI.map(ad => fetch(new URL('../../isik/' + ad + '.bin', import.meta.url)).then(y => (y.ok ? y.arrayBuffer() : null)).catch(() => null)));   // yoksa oyun düz ortam ışığıyla açılır
  await bitti;
  (await isikSoz).forEach((v, i) => { isikler[ISIK_ADLARI[i]] = v; });

  const gunessiz = gokHazirla(gok);
  gok.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(R), ortam = pm.fromEquirectangular(gunessiz).texture; pm.dispose(); gunessiz.dispose();
  sahne.background = gok; sahne.backgroundRotation.set(Math.PI / 2, 0, 0); sahne.backgroundIntensity = 1.0;
  sahne.environment = ortam; sahne.environmentRotation.set(Math.PI / 2, 0, 0); sahne.environmentIntensity = ORTAM_GUCU;
  elSahne.environment = ortam; elSahne.environmentIntensity = ORTAM_GUCU;

  gunes = new THREE.DirectionalLight(0xfff0d8, GUNES_GUCU); gunes.castShadow = true; gunesHedef = gunes.target; sahne.add(gunes, gunesHedef);
  gunes.shadow.mapSize.set(ayar.golge, ayar.golge); gunes.shadow.bias = -0.0002; gunes.shadow.normalBias = 0.7; gunes.shadow.radius = 2.4;
  elGunes = new THREE.DirectionalLight(0xfff0d8, GUNES_GUCU); elSahne.add(elGunes, elGunes.target);
  elOrtam = new THREE.HemisphereLight(0xe4ecfa, 0x9c8e78, 1.1); elSahne.add(elOrtam);

  efektler = new Efektler(sahne, elSahne, gurultu); silahlar = new Silahlar(elSahne, kol, kolDoku); kisiler = new Kisiler(sahne, manken, silahlar); bombalar = new Bombalar(sahne, silahlar);

  // Ölçüldü (M4, 1920×1080): dört örnekli (MSAA) yarım kayan hedef kare başına 4-7 ms tutuyordu. Onun yerine kenarlar son geçişte
  // yumuşatılır (SMAA ya da FXAA); ortam gölgesi ve ışıltı yarım çözünürlükte hesaplanır (tam çözünürlükte 11 ve 3-7 ms idiler).
  const hedef = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0, depthTexture: new THREE.DepthTexture(4, 4) });   // derinlik dokusu: ortam gölgesi sahnenin kendi derinliğini okur
  besteci = new EffectComposer(R, hedef);
  besteci.addPass(new RenderPass(sahne, kamera));
  aoGecis = new GTAOPass(sahne, kamera, 4, 4); aoGecis.blendIntensity = 0.9;
  aoGecis.updateGtaoMaterial({ radius: 26, distanceExponent: 1.2, thickness: 6, scale: 1.25, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  // Ortam gölgesi normalleri ayrı bir sahne çizimiyle üretiyordu (bütün dünya bir kez daha çiziliyordu). Onun yerine ana çizimin derinliği verilir,
  // normaller derinlikten hesaplanır: kare başına iki yüze yakın çizim çağrısı azalır.
  // Okunan hedef kareden kareye değişebilir (geçişler hedefleri sırayla değiştirir): ilk seferde kurulum yapılır, sonra yalnız derinlik dokusu bağlanır
  // (her karede setGBuffer çağırmak iki malzemeyi yeniden derlemeye işaretlerdi).
  { const ciz = GTAOPass.prototype.render; let kuruldu = false; aoGecis.render = function (r, yaz, oku, dt, maske) {
    const d = oku.depthTexture;
    if (d && this.depthTexture !== d) { if (!kuruldu) { this.setGBuffer(d); kuruldu = true; } else { this.depthTexture = d; this.gtaoMaterial.uniforms.tDepth.value = d; this.pdMaterial.uniforms.tDepth.value = d; this.depthRenderMaterial.uniforms.tDepth.value = d; } }
    ciz.call(this, r, yaz, oku, dt, maske); }; }
  { const boyut = GTAOPass.prototype.setSize; aoGecis.setSize = (w, h) => boyut.call(aoGecis, Math.max(2, Math.round(w / 2)), Math.max(2, Math.round(h / 2))); }   // yarım çözünürlük
  aoGecis.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 8 });
  { const eski = aoGecis.render.bind(aoGecis); aoGecis.render = (...a) => { const g = efektler.grup.visible; efektler.grup.visible = false; eski(...a); efektler.grup.visible = g; }; }   // efektler ortam gölgesine girmez
  besteci.addPass(aoGecis);
  // Sis, ortam gölgesinden sonra çizilir (yoksa arkasındaki köşelerin gölgesi sisin üstüne düşerdi). Ortam gölgesi iki ara hedefi değiştirdiği için sahnenin derinliği öteki hedefte kalır; oradan okunur.
  besteci.addPass({ enabled: true, needsSwap: false, clear: false, renderToScreen: false, setSize() { /* boyu hedeften okur */ }, dispose() { /* kaynağı yok */ },
    render(r, yaz, oku) {
      if (!bombalar.dumanVar && !efektler.onVar) return;
      const ao = aoGecis.enabled, once = r.autoClear; r.autoClear = false; r.setRenderTarget(oku);
      if (bombalar.dumanVar) bombalar.ciz(r, kamera, ao ? yaz.depthTexture : null, !ao, oku.width, oku.height);
      if (efektler.onVar) { if (ao) derinlikTasi(yaz, oku); r.setRenderTarget(oku); r.render(efektler.onSahne, kamera); }   // sisin önündeki alev, toz ve izler
      r.autoClear = once;
    } });
  elGecis = new RenderPass(elSahne, elKamera); elGecis.clear = false; elGecis.clearDepth = true; besteci.addPass(elGecis);
  isilti = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.1, 0.4, 1.6);
  { const boyut = UnrealBloomPass.prototype.setSize; isilti.setSize = (w, h) => boyut.call(isilti, Math.max(2, Math.round(w / 2)), Math.max(2, Math.round(h / 2))); }   // yarım çözünürlük
  besteci.addPass(isilti);
  besteci.addPass(new OutputPass());
  smaa = new SMAAPass(); fxaa = new FXAAPass(); besteci.addPass(smaa); besteci.addPass(fxaa);   // kenar yumuşatma renk dönüşümünden sonra çalışır; ayara göre biri açıktır
  hazir = true; ayarVer({});
  return true;
}

let zorBoy = null, sonBoy = '';   // zorBoy: kalite ölçümü sırasında kullanılan boy (tam ekran); yoksa tuvalin boyu
function boyutla() {
  if (!hazir) return;
  const w = Math.max(2, zorBoy ? zorBoy[0] : tuval.clientWidth), h = Math.max(2, zorBoy ? zorBoy[1] : tuval.clientHeight), oran = Math.max(0.5, Math.min(ayar.enCokPiksel, window.devicePixelRatio || 1) * olcek);
  const boy = w + 'x' + h + '@' + oran + (ayar.dogrudan ? 'd' : 'b'); if (boy === sonBoy) return; sonBoy = boy;   // değişmediyse ara hedefler yeniden kurulmaz
  R.setPixelRatio(oran); R.setSize(w, h, false);
  if (bombalar) bombalar.isin = 2;   // çizim yolu değişmiş olabilir: sisin öteki gölgelendiricisi de şimdi derlensin
  if (ayar.dogrudan) { besteci.setPixelRatio(1); besteci.setSize(2, 2); } else { besteci.setPixelRatio(oran); besteci.setSize(w, h); }   // doğrudan çizimde ara hedefler bellek tutmasın
  kamera.aspect = elKamera.aspect = w / h; kamera.updateProjectionMatrix(); elKamera.updateProjectionMatrix();
}
function boyZorla(w, h) { zorBoy = w > 0 && h > 0 ? [Math.round(w), Math.round(h)] : null; boyutla(); }
function olcekVer(o) { olcek = o || 1; boyutla(); }
function ayarVer(a, o) { Object.assign(ayar, a); if (o > 0) olcek = o; if (!hazir) return; aoGecis.enabled = !!ayar.ao; isilti.enabled = !!ayar.isilti; smaa.enabled = ayar.kenar === 'smaa'; fxaa.enabled = ayar.kenar === 'fxaa'; if (gunes.shadow.mapSize.x !== ayar.golge) { gunes.shadow.mapSize.set(ayar.golge, ayar.golge); if (gunes.shadow.map) { gunes.shadow.map.dispose(); gunes.shadow.map = null; } } boyutla(); }

// harita: HARITA modülünden gelen nesne. Eski dünya atılır, yenisi kurulur; güneşin gölge alanı arenaya göre ayarlanır.
function dunyaKur(harita) {
  if (dunya) { sahne.remove(dunya); dunya.traverse(q => { if (q.isMesh) q.geometry.dispose(); }); }
  haritaSimdi = harita;
  if (!harita.sinir) { const q = [Infinity, Infinity, -Infinity, -Infinity]; for (const k of harita.kutular) { q[0] = Math.min(q[0], k.a[0]); q[1] = Math.min(q[1], k.a[1]); q[2] = Math.max(q[2], k.b[0]); q[3] = Math.max(q[3], k.b[1]); } harita.sinir = q.map(x => Math.max(-9000, Math.min(9000, x))); }   // sınırı yazılmamış harita (antrenman alanı): kutulardan
  dunya = dunyaYap(harita, window.HARITA.R, dokular, gurultu, modeller, isikler[kisaAd(harita.ad)] || null); sahne.add(dunya); bilgi.isik = !!dunya.userData.isik;
  const s = harita.sinir, mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2;
  gunesHedef.position.set(mx, my, 0); gunes.position.copy(gunesYonu).multiplyScalar(2600).add(gunesHedef.position); gunesHedef.updateMatrixWorld(); gunes.updateMatrixWorld();
  const bak = new THREE.Matrix4().lookAt(gunes.position, gunesHedef.position, THREE.Object3D.DEFAULT_UP).setPosition(gunes.position).invert(), kam = gunes.shadow.camera;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const x of [s[0] - 40, s[2] + 40]) for (const y of [s[1] - 40, s[3] + 40]) for (const z of [-4, 380]) { v1.set(x, y, z).applyMatrix4(bak); x0 = Math.min(x0, v1.x); x1 = Math.max(x1, v1.x); y0 = Math.min(y0, v1.y); y1 = Math.max(y1, v1.y); z0 = Math.min(z0, v1.z); z1 = Math.max(z1, v1.z); }
  kam.left = x0; kam.right = x1; kam.bottom = y0; kam.top = y1; kam.near = Math.max(1, -z1 - 20); kam.far = -z0 + 20; kam.updateProjectionMatrix();
  efektler.temizle(); kisiler.temizle(); bombalar.temizle();
}

// Bir hedefin derinliğini aynı boydaki öteki hedefe kopyalar (ortam gölgesi geçişi hedefleri değiştirdiği için sahnenin derinliği ötekinde kalır).
function derinlikTasi(a, b) {
  const gl = R.getContext(), pa = R.properties.get(a).__webglFramebuffer, pb = R.properties.get(b).__webglFramebuffer; if (!pa || !pb || a.width !== b.width || a.height !== b.height) return;
  R.state.bindFramebuffer(gl.READ_FRAMEBUFFER, pa); R.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, pb); gl.blitFramebuffer(0, 0, a.width, a.height, 0, 0, b.width, b.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST); R.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
}
// Sisin içindeki oyuncular için derinlik: yalnız buluta yakın kişiler ayrı bir hedefe çizilir (doğrudan yolda ekranın kendi derinliği okunamaz). Ana çizimden ÖNCE yapılır:
// kare ortasında hedef değiştirmek bu ekran kartında dört örnekli görüntüyü belleğe yazıp geri okuturdu.
let kisiHedef = null, kisiMalzeme = null;
function kisiDerinlik(w, h) {
  const sis = bombalar.sisler.filter(s => s.kim && s.ag.visible); let var1 = false; const gizli = [];
  for (const s of kisiler.liste.values()) {
    if (!s.kok.visible) continue;
    const p = s.kok.position; if (sis.some(q => Math.hypot(p.x - q.u.sM.value.x, p.y - q.u.sM.value.y) < q.u.sR.value.x * 1.35 + 30)) var1 = true; else gizli.push(s.kok);
  }
  if (!var1) return null;
  if (!kisiHedef) { kisiHedef = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthTexture: new THREE.DepthTexture(w, h) }); kisiMalzeme = new THREE.MeshBasicMaterial({ colorWrite: false }); }
  if (kisiHedef.width !== w || kisiHedef.height !== h) kisiHedef.setSize(w, h);
  const arka = sahne.background, golge = R.shadowMap.autoUpdate, otekiler = [dunya, efektler.grup, bombalar.grup, ...gizli];
  for (const g of otekiler) if (g) g.visible = false;
  sahne.background = null; sahne.overrideMaterial = kisiMalzeme; R.shadowMap.autoUpdate = false; R.autoClear = true; R.setRenderTarget(kisiHedef); R.render(sahne, kamera);
  sahne.background = arka; sahne.overrideMaterial = null; R.shadowMap.autoUpdate = golge; for (const g of otekiler) if (g) g.visible = true;
  return kisiHedef.depthTexture;
}

// Göz ile güneş arasında engel var mı? (eldeki silahın gölgede kararması için) Çarpışma kutularına ışın atılır.
const isinSonuc = { t: 0, i: -1, n: [0, 0, 0] };
function gunesGorur(goz) {
  if (!haritaSimdi || !window.SIM) return 1;
  const d = [gunesYonu.x, gunesYonu.y, gunesYonu.z]; window.SIM.isin(haritaSimdi.kutular, goz, d, isinSonuc);
  return isinSonuc.i >= 0 && isinSonuc.t < 4000 ? 0 : 1;
}

let elIsik = 1, sonZaman = 0;
// g: { goz, yaw, pitch, dikeyFov, dt, el: {...} | null, oyuncular: [...], W: bomba dünyası (bomba.js), alfa: son iki tik arasındaki yer }   (el ve oyuncu alanları silah.js ve kisi.js başında)
function ciz(g) {
  if (!hazir) return;
  const dt = g.dt >= 0 ? Math.min(0.1, g.dt) : 0.016, cy = Math.cos(g.yaw * DER), sy = Math.sin(g.yaw * DER), cp = Math.cos(g.pitch * DER), sp = Math.sin(g.pitch * DER);
  kamera.position.set(g.goz[0], g.goz[1], g.goz[2]); v1.set(g.goz[0] + cy * cp, g.goz[1] + sy * cp, g.goz[2] + sp); kamera.up.set(0, 0, 1); kamera.lookAt(v1);
  if (g.yatis) kamera.rotateZ(g.yatis * DER);
  if (kamera.fov !== g.dikeyFov) { kamera.fov = g.dikeyFov; kamera.updateProjectionMatrix(); }
  // eldeki silahın ışığı: güneş yönü kamera uzayına çevrilir; gölgedeyken kısılır
  elIsik += (gunesGorur(g.goz) - elIsik) * (1 - Math.exp(-dt * 9));
  kamera.updateMatrixWorld(); v2.copy(gunesYonu).transformDirection(kamera.matrixWorldInverse);
  elGunes.position.copy(v2).multiplyScalar(100); elGunes.target.position.set(0, 0, 0); elOrtam.position.set(0, 0, 1).transformDirection(kamera.matrixWorldInverse); elGunes.intensity = GUNES_GUCU * elIsik; elSahne.environmentIntensity = ORTAM_GUCU * (0.85 + 0.15 * elIsik);
  elSahne.environmentRotation.setFromRotationMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(new THREE.Matrix4().extractRotation(kamera.matrixWorldInverse)));
  silahlar.guncelle(g.el, dt, kamera, elKamera, g);
  kisiler.guncelle(g.oyuncular || [], dt);
  efektler.guncelle(dt, kamera, R.domElement.height, g.W);
  bombalar.ucanlar(g.W, g.alfa >= 0 ? g.alfa : 1, dt); bombalar.yol(g.yol || null, kamera); bombalar.sis(g.W, kamera, haritaSimdi ? haritaSimdi.kutular : [], gunesYonu, dunya && dunya.userData.engel);
  // Doğrudan yol: sahne, ardından eldeki silah aynı hedefe. Derinlik arada silinmez (kare ortasında silmek bu ekran kartında 0,3 ms tutuyor): silah derinlik aralığının
  // en öndeki onda birine sıkıştırılır. Dünyada o aralığa düşen tek yer kameraya 2,2 birimden yakın olandır; oyuncu gövdesi hiçbir şeye o kadar yaklaşamaz.
  if (ayar.dogrudan) { const gl = R.getContext(); if (bombalar.dumanVar) bombalar.hazirla(R, kamera, kisiDerinlik, R.domElement.width, R.domElement.height); R.setRenderTarget(null); R.autoClear = true; R.render(sahne, kamera); R.autoClear = false; if (bombalar.dumanVar) bombalar.ser(R, kamera); if (efektler.onVar) R.render(efektler.onSahne, kamera); gl.depthRange(0, 0.1); try { R.render(elSahne, elKamera); } finally { gl.depthRange(0, 1); R.autoClear = true; } }
  else besteci.render(dt);
  bilgi.kare++; sonZaman += dt;
}

// Bomba patladı: görüntüsü efektlerde; is lekesi için altındaki yüzey bulunur (en çok 40 birim aşağıda).
const asagi = { t: 0, i: -1, n: [0, 0, 0] };
function patla(p, tur) {
  let z = null; if (haritaSimdi && window.SIM && tur !== 'duman') { window.SIM.isin(haritaSimdi.kutular, p, [0, 0, -1], asagi); if (asagi.t < 40) z = { p: [p[0], p[1], p[2] - asagi.t], n: [0, 0, 1] }; }
  efektler.patla(p, tur, z);
}

// Namlunun dünyadaki yeri (mermi izinin başlangıcı): eldeki silahın namlu ucu, dünya kamerasına çevrilerek.
function namluYeri() { return silahlar.namluDunya(kamera, elKamera); }

const tekPiksel = new Uint8Array(4);
const CIZIM = {
  baslat, boyutla, boyZorla, olcekVer, ayarVer, dunyaKur, ciz, namluYeri, bilgi,
  bitir: () => { const gl = R.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, tekPiksel); },   // ölçüm için: bir piksel okumak ekran kartının sıradaki bütün işi bitirmesini bekletir
  iz: (a, b, guc) => efektler.iz(a, b, guc), temizle: kisilerDe => { efektler.temizle(); bombalar.temizle(); if (kisilerDe) kisiler.temizle(); }, patla, vurus: (p, n, tur) => efektler.vurus(p, n, tur), alev: (p, yalnizIsik) => efektler.alev(p, yalnizIsik),
  rakipNamlu: id => kisiler.namlu(id), kisiOlay: (id, olay, ek) => kisiler.olay(id, olay, ek),
  get gunesYonu() { return [gunesYonu.x, gunesYonu.y, gunesYonu.z]; }, get cizici() { return R; }, get sahne() { return sahne; }, get kamera() { return kamera; }, get el() { return silahlar; }, isit() { if (R) R.compile(elSahne, elKamera); },   // eldekilerin gölgelendiricileri maç başında derlenir (yeni kaplama ilk çekişte takılmasın)
  get ic() { return { kisiler, bombalar, efektler, besteci, aoGecis, isilti, smaa, fxaa, gunes, elGecis, dunya, kisiler, ISIK }; }, THREE
};
window.CIZIM = CIZIM;
export default CIZIM;
