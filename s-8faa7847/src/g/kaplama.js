// Meydan: kelebek bıçağın kaplamaları. Hepsi Anadolu el sanatlarından, hepsi burada gölgelendiriciyle çizilir (doku dosyası yok).
// Uzay: p.x sap boyunca (-3.8 uç .. 2.8 pim), p.y sabın eni (-0.3 sırt .. 0.37 dış kenar), inç. Her desen k* değişkenlerini yazar:
// kR renk, kM metallik, kP pürüz, kE ışıma, kH yükseklik (kabartma). kL: paletin aşınma ve kenar tonu (bütün kaplamalarda ortak kalır).
import * as THREE from 'three';
import { KEL } from './silah_model.js';
export const KAP_ZAMAN = { value: 0 };   // kor ve gece için; Silahlar.guncelle ilerletir
const ORTAK = `
  varying vec3 vM, vMn; uniform float kZaman;
  float kH1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec2 kH2(vec2 p) { float n = kH1(p); return vec2(n, kH1(p + n + 3.1)); }
  float kG(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(kH1(i), kH1(i + vec2(1, 0)), f.x), mix(kH1(i + vec2(0, 1)), kH1(i + vec2(1, 1)), f.x), f.y); }
  float kGG(vec2 p) { return kG(p) * 0.55 + kG(p * 2.1 + 5.2) * 0.3 + kG(p * 4.3 + 9.7) * 0.15; }
  vec3 kVo(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, n = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = kH2(i + g); float d = length(g + o - f); if (d < a) { b = a; a = d; n = o.x; } else if (d < b) b = d; } return vec3(a, b - a, n); }
  float kC(float d, float w) { float a = fwidth(d) + 1e-4; return 1.0 - smoothstep(w - a, w + a, d); }
  float kIc(float d) { float a = fwidth(d) + 1e-4; return 1.0 - smoothstep(-a, a, d); }
  vec3 kPar(float t) { return 0.5 + 0.5 * cos(6.2832 * (t + vec3(0.0, 0.33, 0.67))); }
  vec3 kKab(vec3 N, vec3 P, float h, float g) { vec3 a = dFdx(P), b = dFdy(P), r1 = cross(b, N), r2 = cross(N, a); float d = dot(a, r1); vec3 q = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2) * g; return normalize(abs(d) * N - q); }
`;
// p: vec2(boy, en); kenar: sabın dar yüzü mü (0/1)
const SAP = {
  bakir: `vec3 v = kVo(p * 4.3), w = kVo(p * 4.3 + vec2(-0.16, 0.20)); float isk = clamp((v.x - w.x) * 3.2, -1.0, 1.0); float kn = max(kC(abs(p.y - 0.33), 0.05), kC(abs(p.y + 0.26), 0.05)); kn = max(kn, kenar); float pas = smoothstep(0.60, 0.74, kGG(p * vec2(1.3, 2.6) + 1.7)) * smoothstep(0.22, 0.04, v.y);
    kR = vec3(0.90, 0.36, 0.17) * (0.80 + 0.55 * isk + 0.25 * v.z); kR = mix(kR, vec3(0.30, 0.09, 0.04), smoothstep(0.10, 0.0, v.y) * 0.7); kR = mix(kR, vec3(0.10, 0.46, 0.38), pas * 0.75); kR = mix(kR, vec3(0.86, 0.87, 0.88), kn); kM = 0.55 * (1.0 - pas); kP = mix(0.34, 0.24, kn) + pas * 0.4;`,
  kilim: `vec2 q = (floor(p * 17.0) + 0.5) / 17.0; float a = abs(fract(q.x / 1.3) - 0.5) * 1.3, b = abs(q.y - 0.035), d = a + b * 1.25; float k = floor(d / 0.118); float sira = mod(floor(q.x / 1.3), 2.0);
    vec3 kir = vec3(0.60, 0.035, 0.03), lac = vec3(0.015, 0.045, 0.20), krem = vec3(0.80, 0.68, 0.46), har = vec3(0.78, 0.36, 0.04); kR = k < 1.0 ? krem : k < 2.0 ? mix(lac, kir, sira) : k < 3.0 ? har : k < 4.0 ? mix(kir, lac, sira) : k < 5.0 ? krem : mix(lac, kir, sira);
    float su = step(0.255, q.y) + step(q.y, -0.2); if (su > 0.5) kR = mod(floor(p.x * 17.0 / 2.0), 2.0) < 0.5 ? krem : lac; kR *= 0.82 + 0.3 * kG(p * 40.0); kM = 0.0; kP = 0.96; `,
  sedef: `float d = kGG(vec2(p.x * 1.1, p.y * 9.0)); vec3 cev = mix(vec3(0.055, 0.020, 0.010), vec3(0.15, 0.062, 0.028), d); float x = mod(p.x + 0.1, 1.16) - 0.58, y = p.y - 0.035;
    float bak = abs(x) * 0.80 + abs(y) - 0.225, ic = abs(x) * 0.80 + abs(y) - 0.085; float s = kIc(bak) - kIc(ic - 0.03) + kIc(ic); vec2 u = vec2(abs(abs(x) - 0.58), abs(y)); s = max(s, kIc(length(vec2(u.x, u.y - 0.155)) - 0.062)); s = max(s, kIc(length(u) - 0.075)); s = max(s, kC(abs(abs(y) - 0.262), 0.014)); s = clamp(s, 0.0, 1.0);
    float t = kGG(p * 5.0) * 1.2 + dot(kBak, vec3(0.9, 0.5, 0.3)) * 1.1 + floor((p.x + 0.1) / 1.16) * 0.21; vec3 sed = mix(vec3(0.86, 0.85, 0.80), kPar(t) * vec3(0.85, 1.0, 0.95), 0.42); kR = mix(cev, sed, s); kM = s * 0.25; kP = mix(0.42, 0.13, s); kH = s * 0.006;`,
  ebru: `vec2 q = p * vec2(1.5, 2.6); q += 0.55 * vec2(kGG(q * 1.1 + 2.0), kGG(q * 1.2 + 7.0)); q.x += 0.34 * sin(q.y * 3.6 + sin(q.x * 2.1)); float a = fract(q.x * 1.25 + 0.35 * sin(q.y * 5.0)); float n = floor(q.x * 1.25 + 0.35 * sin(q.y * 5.0)), h = kH1(vec2(n, 3.0));
    vec3 z = h < 0.3 ? vec3(0.015, 0.19, 0.26) : h < 0.55 ? vec3(0.72, 0.62, 0.44) : h < 0.8 ? vec3(0.05, 0.42, 0.40) : vec3(0.72, 0.30, 0.06); kR = mix(z, vec3(0.90, 0.83, 0.68), kC(abs(a - 0.5), 0.055)); kR = mix(kR, vec3(0.012, 0.03, 0.06), kC(min(a, 1.0 - a), 0.04));
    vec2 l = vec2(mod(p.x + 0.55, 2.05) - 1.02, p.y - 0.035); float sap = kC(abs(l.y - 0.03 * sin(l.x * 7.0)), 0.022) * step(l.x, 0.0) * step(-0.62, l.x); kR = mix(kR, vec3(0.03, 0.24, 0.08), sap); vec2 yp = vec2(l.x + 0.42, abs(l.y) - 0.09); kR = mix(kR, vec3(0.03, 0.27, 0.09), kIc(length(yp * vec2(1.0, 2.6)) - 0.17));
    float g = l.x + 0.03, e = mix(0.235, 0.075, clamp(g / 0.52, 0.0, 1.0)); float la = max(abs(l.y) - e * sqrt(clamp(g * 7.0, 0.0, 1.0)), max(-g, g - 0.36 - 0.17 * abs(cos(l.y * 14.0)))); kR = mix(kR, mix(vec3(0.70, 0.02, 0.03), vec3(0.98, 0.30, 0.12), kC(abs(abs(l.y) - 0.07), 0.018)), kIc(la)); kM = 0.0; kP = 0.22;`,
  nazar: `float x = mod(p.x + 0.12, 0.92) - 0.46, y = p.y - 0.035, r = length(vec2(x, y)); float cam = kGG(p * 3.0 + 4.0); kR = mix(vec3(0.004, 0.022, 0.30), vec3(0.01, 0.10, 0.62), cam * cam); kR = mix(kR, vec3(0.90, 0.93, 0.96), kIc(r - 0.242)); kR = mix(kR, vec3(0.10, 0.52, 0.92), kIc(r - 0.165)); kR = mix(kR, vec3(0.004, 0.006, 0.02), kIc(r - 0.085)); kR = mix(kR, vec3(1.0), kIc(length(vec2(x + 0.035, y - 0.035)) - 0.02));
    kR = mix(kR, vec3(0.16, 0.45, 0.95), kIc(length(vec2(abs(x) - 0.46, y - 0.12)) - 0.03) + kIc(length(vec2(abs(x) - 0.46, y + 0.12)) - 0.03)); kM = 0.0; kP = 0.05; kH = 0.03 * smoothstep(0.26, 0.0, r);`,
  kor: `vec2 q = p + 0.10 * vec2(kG(p * 6.0), kG(p * 6.0 + 9.0)); vec3 v = kVo(q * vec2(2.3, 2.9)), u = kVo(q * 6.0 + 3.0); float ca = smoothstep(0.17, 0.0, v.y), ci = smoothstep(0.08, 0.0, u.y) * 0.5; float isi = kGG(p * 1.3 + vec2(kZaman * 0.13, 0.0)), nab = 0.72 + 0.28 * sin(kZaman * 1.7 + p.x * 1.3); float c = clamp(ca + ci * smoothstep(0.35, 0.7, isi), 0.0, 1.0) * smoothstep(0.18, 0.62, isi);
    kR = mix(vec3(0.028, 0.022, 0.020), vec3(0.085, 0.075, 0.07), v.z * kG(p * 14.0)); kM = 0.15; kP = 0.85; kE = (vec3(1.0, 0.16, 0.015) * c + vec3(1.0, 0.62, 0.16) * c * c * c) * 2.6 * nab; kH = -ca * 0.03 + kG(p * 11.0) * 0.012;`,
  gece: `kR = mix(vec3(0.006, 0.010, 0.055), vec3(0.075, 0.022, 0.19), smoothstep(0.38, 0.72, kGG(p * vec2(0.8, 1.6) + 3.0))); float par = 0.0; for (int i = 0; i < 2; i++) { float s = i == 0 ? 1.55 : 3.6; vec2 k = p * s + float(i) * 7.31, h = floor(k), f = fract(k) - 0.5, o = (kH2(h) - 0.5) * 0.45; float n = kH1(h + 1.7); if (n > (i == 0 ? 0.45 : 0.62)) { vec2 g = abs(f - o); float b = i == 0 ? 0.20 : 0.17; par += kIc(sqrt(g.x + 1e-4) + sqrt(g.y + 1e-4) - sqrt(b)) * (0.8 + 0.2 * sin(kZaman * 1.5 + n * 40.0)); } } { vec2 k = p * 9.0, h = floor(k); float n = kH1(h + 0.3); par += step(0.80, n) * kIc(length(fract(k) - 0.5 - (kH2(h) - 0.5) * 0.5) - 0.10) * 0.7; }
    vec2 l = p - vec2(1.45, 0.035); float ay = kIc(length(l) - 0.235) * (1.0 - kIc(length(l - vec2(0.115, 0.03)) - 0.19)); par = clamp(par * (1.0 - kIc(length(l) - 0.36)), 0.0, 1.0); float su = kC(abs(abs(p.y - 0.035) - 0.292), 0.014); kR = mix(kR, vec3(0.95, 0.80, 0.48), max(max(par, ay), su)); kM = 0.35 * (par + ay) + su; kP = 0.14; kE = vec3(1.0, 0.86, 0.58) * (par * 0.5 + ay * 0.45);`,
  oltu: `kR = vec3(0.008, 0.008, 0.010) + 0.012 * kGG(p * 5.0); float y = p.y - 0.035, f = p.x * 5.2, da = sin(f) * 0.115; float s = kC(abs(y - da), 0.016); float t = mod(f, 3.14159) - 1.5708; float yon = mod(floor(f / 3.14159), 2.0) < 0.5 ? 1.0 : -1.0; vec2 l = vec2(t / 5.2, (y + 0.055 * yon) * yon); s = max(s, kIc(length(vec2(l.x * 0.72, l.y * 1.55)) + 0.35 * abs(l.x) * l.x - 0.082)); s = max(s, kIc(length(vec2(abs(l.x) - 0.2, l.y + 0.03)) - 0.024)); s = max(s, kC(abs(abs(y) - 0.258), 0.013)); s = max(s, kIc(length(vec2(mod(p.x, 0.302) - 0.151, abs(y) - 0.215)) - 0.013));
    kR = mix(kR, vec3(0.82, 0.84, 0.87), s); kM = s; kP = mix(0.09, 0.22, s); kH = s * 0.007;`,
  telkari: `float n = floor(p.x / 0.5); vec2 g = vec2(p.x - (n + 0.5) * 0.5, p.y - 0.035); float d = abs(length(g) - 0.212) - 0.021; d = min(d, abs(length(vec2(abs(g.x) - 0.095, g.y)) - 0.082) - 0.015); d = min(d, abs(length(vec2(g.x, abs(g.y) - 0.095)) - 0.082) - 0.015); d = min(d, length(g) - 0.034); d = min(d, length(vec2(0.25 - abs(g.x), abs(g.y) - 0.175)) - 0.048); d = min(d, length(vec2(0.25 - abs(g.x), g.y)) - 0.034); d = min(d, 0.034 - abs(abs(g.y) - 0.288) > 0.0 ? -0.02 : 1.0); if (p.x > 2.3 || p.x < -3.42) d = -0.05; if (kenar < 0.5 && d > 0.004) discard;
    kR = vec3(0.90, 0.92, 0.97) * (0.55 + 0.55 * smoothstep(0.004, -0.017, d)); kM = 0.55; kP = 0.30;`,
  kemer: `float y = p.y - 0.035, x = mod(p.x + 0.35, 1.32) - 0.66; vec2 e = vec2(x * 0.80, y); float tas = length(e) - 0.170, bon = length(e) - 0.243, an = atan(e.y, e.x); vec2 bk = vec2(bon, (fract(an / 6.2832 * 16.0) - 0.5) * 0.094); float bo = kIc(length(bk) - 0.034);
    float gx = abs(x) - 0.475, r = length(vec2(gx, y)), a = atan(y, gx) / 6.2832; float dis_ = 1.0 - kIc(bon - 0.04), oy = kC(abs(fract(r / 0.105 - a * sign(x)) - 0.5) * 0.105, 0.017) * kIc(r - 0.165) * dis_; oy = max(oy, kC(abs(r - 0.18), 0.014) * dis_); float su = kC(abs(abs(y) - 0.262), 0.015);
    kR = vec3(1.0, 0.63, 0.16) * (0.92 + 0.22 * sin(p.x * 2.2 + p.y * 5.0)); kR = mix(kR, vec3(0.34, 0.12, 0.015), clamp(oy + su, 0.0, 1.0) * 0.85); kR = mix(kR, vec3(1.0, 0.78, 0.34) * (1.05 - 0.5 * smoothstep(0.0, 0.034, length(bk - vec2(-0.008, 0.008)))), bo); kM = 0.55; kP = 0.24;
    float it = kIc(tas), yz = abs(fract(an / 6.2832 * 8.0) - 0.5) * 2.0, ort = kIc(length(e) - 0.082); vec3 yak = mix(vec3(0.30, 0.0, 0.01), vec3(0.88, 0.02, 0.04), mix(yz, 0.85, ort)); yak += vec3(1.0, 0.55, 0.5) * smoothstep(0.045, 0.01, length(e - vec2(-0.045, 0.05))); kR = mix(kR, yak, it); kR = mix(kR, vec3(0.30, 0.10, 0.01), kC(abs(tas), 0.012)); kM = mix(kM, 0.0, it); kP = mix(kP, 0.06, it); kE = vec3(0.5, 0.0, 0.01) * it * 0.25;`
};
// Namlu: b = (pimden uca 0..5.75, en -0.8..0.15). Yazılmayan kaplamada bugünkü çelik kalır.
const NAMLU = {
  bakir: `kR = mix(kR, vec3(0.80, 0.36, 0.18) * kLn, smoothstep(2.6, 0.4, b.x) * 0.85);`,
  kilim: `float z = abs(fract(b.x / 0.42) - 0.5) * 0.42; kR = mix(kR, vec3(0.45, 0.03, 0.03), kC(abs(b.y + 0.03 - z * 0.45), 0.022) * step(0.9, b.x) * step(b.x, 3.9));`,
  ebru: `vec2 q = b * vec2(1.6, 5.0); q += 0.8 * vec2(kGG(q), kGG(q + 4.0)); kR *= mix(0.55, 1.12, smoothstep(0.35, 0.65, 0.5 + 0.5 * sin((q.y + q.x * 0.5) * 9.0)));`,
  nazar: `kR = mix(kR, vec3(0.05, 0.16, 0.55) * kLn, smoothstep(2.4, 0.5, b.x) * 0.8);`,
  kor: `kR *= 0.16; kP = 0.6; float a = smoothstep(-0.30, -0.78, b.y); kE = vec3(1.0, 0.13, 0.015) * a * a * (1.5 + 0.5 * sin(kZaman * 1.7 + b.x)) * smoothstep(0.7, 1.2, b.x);`,
  gece: `kR = mix(vec3(0.03, 0.045, 0.16), vec3(0.14, 0.09, 0.32), smoothstep(0.5, 5.5, b.x)) * kLn * 1.5; kP *= 0.75;`,
  oltu: `kR = mix(kR * 0.22, kR, smoothstep(-0.36, -0.46, b.y));`,
  kemer: `float r = length(vec2(mod(b.x, 0.5) - 0.25, b.y + 0.14)), a = atan(b.y + 0.14, mod(b.x, 0.5) - 0.25) / 6.2832; float o = kC(abs(fract(r / 0.075 - a) - 0.5) * 0.075, 0.013) * kIc(r - 0.15); o = max(o, kC(abs(b.y + 0.36), 0.013)); o *= step(0.85, b.x) * smoothstep(4.5, 4.1, b.x); kR = mix(kR, vec3(1.0, 0.64, 0.18), o); kP = mix(kP, 0.2, o);`
};
function malzeme(M, kod, tur) {   // tur: 0 üst sap, 1 alt sap, 2 namlu
  const m = M.parlak.clone(), kod2 = tur === 2 ? NAMLU[kod] : SAP[kod], k = tur === 0 ? [0, -KEL.d, 1] : tur === 1 ? [KEL.px, 0, -1] : [0, 0, 1]; m.customProgramCacheKey = () => 'kaplama-' + kod + (tur === 2 ? '-n' : '-s'); m.envMapIntensity = tur === 2 ? 1 : 1.15; if (kod === 'telkari' && tur < 2) m.side = THREE.DoubleSide;
  m.onBeforeCompile = sh => {
    sh.uniforms.kZaman = KAP_ZAMAN; sh.uniforms.kYer = { value: new THREE.Vector3(...k) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vM, vMn; uniform vec3 kYer;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = vec3(position.x + kYer.x, position.y, (position.z + kYer.y) * kYer.z); vMn = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ORTAK)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float kLn = 0.5 + 0.8 * dot(diffuseColor.rgb, vec3(0.333)), kM = -1.0, kP = -1.0, kH = 0.0; vec3 kR = diffuseColor.rgb, kE = vec3(0.0), kBak = normalize(vViewPosition) + normalize(vNormal);
        ${tur === 2 ? 'vec2 b = vM.xz; ' + kod2 : 'float kenar = step(0.72, abs(normalize(vMn).z)); vec2 p = kenar > 0.5 ? vec2(vM.x, vM.y * 1.6) : vM.xz; ' + kod2 + ' kR *= kLn;'} diffuseColor.rgb = kR;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (kP >= 0.0) roughnessFactor = kP;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (kM >= 0.0) metalnessFactor = kM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (kH != 0.0) normal = kKab(normal, -vViewPosition, kH, 1.0);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += kE;');
  };
  return m;
}
// Kaplamanın üç malzemesi (bir kez kurulur). 'cini' ve bilinmeyen kod: bıçağın kendi malzemeleri.
export function kaplamaAl(M, kod) {
  if (!SAP[kod]) return [M.cini, M.ciniAlt, M.parlak]; const D = M.kaplama || (M.kaplama = {}); return D[kod] || (D[kod] = [malzeme(M, kod, 0), malzeme(M, kod, 1), NAMLU[kod] ? malzeme(M, kod, 2) : M.parlak]);
}
