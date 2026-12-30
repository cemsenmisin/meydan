// Meydan: Burç, Han ve Dam arenalarının yapı parçaları (surlar, mazgal, kapı kulesi, köprü; kemerli han avlusu, şadırvan; düz damlı evler, bacalar, kalaslar).
// Kural dunya.js ile aynıdır: görüntü kendi çarpışma kutusunun içinde kalır; z < 100 en çok 5, üstü en çok 12, dış duvarda 230 üstü en çok 40 birim taşar (arac/tasma.mjs).
// Bütün parçalar (Y, k, r, P) alır: Y geometri toplayıcı, k çarpışma kutusu, r rastgele sayı, P arenanın iç dikdörtgeni ({ ic: [x0, y0, x1, y1] }).
export function yapilar(ar) {
  const { ton, yerel, kapakTaslari, sivaDuvar, pencere, kapi, SIVA_ACIK, BOYALAR, KESME, KESME_K, DEMIR, AHSAP, BEYAZ } = ar;
  const KIREC = [1.7, 2.0, 2.7], KIREC_K = [1.36, 1.58, 2.08], PEMBE = [1.42, 1.06, 1.22], MERMER = [0.98, 0.99, 1.04], KARANLIK = [0.35, 0.34, 0.36], DERZ = [0.5, 0.5, 0.66], TAHTA = [2.2, 1.9, 1.5];
  // 'cuval' dokusunun rengiyle çarpılır. Sancakların zemini ham bezdir, tarafın rengi (batı turkuaz, doğu turuncu) yalnız kuşaktadır: büyük turuncu ya da mavi bir bez, önünde duran aynı renkli oyuncuyu saklar.
  const BAYRAK = { bati: [0.5, 1.9, 3.4], dogu: [2.7, 0.85, 0.4] }, BEZ = [2.35, 2.6, 3.5];
  const taraf = x => (x < 0 ? BAYRAK.bati : BAYRAK.dogu);

  // Kutunun görünen dört yan yüzü: fn(C, u0, u1, yüz). C yerel eksenler (u yüz boyunca, c yüzden dışarı, z yukarı). Dış duvara yaslanan yüz atlanır.
  function yuzler(Y, k, P, fn) {
    const [a, b] = [k.a, k.b], I = P.ic, yasli = (v, w) => isFinite(w) && Math.abs(v - w) < 1;
    if (!yasli(b[0], I[2])) fn(yerel(Y, 1, 1, b[0]), a[1], b[1], 0);
    if (!yasli(a[0], I[0])) fn(yerel(Y, 1, -1, a[0]), a[1], b[1], 1);
    if (!yasli(b[1], I[3])) fn(yerel(Y, 0, 1, b[1]), a[0], b[0], 2);
    if (!yasli(a[1], I[1])) fn(yerel(Y, 0, -1, a[1]), a[0], b[0], 3);
  }
  const bolGez = (u0, u1, en, fn) => { const n = Math.max(1, Math.round((u1 - u0) / en)), w = (u1 - u0) / n; for (let i = 0; i < n; i++) fn(u0 + i * w, u0 + (i + 1) * w, i, n); };
  // boydan boya taş dizisi (silme, harpuşta): u boyunca farklı uzunlukta bloklar
  function tasSira(C, r, u0, u1, c0, c1, z0, z1, renk, en, m = 23) { let s = u0; while (s < u1 - 0.5) { let w = en * (0.75 + 0.5 * r()); if (u1 - (s + w) < en * 0.5) w = u1 - s; C.K('kum', s + 0.25, s + w - 0.25, c0, c1 - r() * 0.35, z0, z1, ton(r, renk, 0.14), m, 0, r() * 7); s += w; } }
  const mazgalDelik = (C, m, z0, z1, c, g = 2.4) => { C.K('cam', m - g, m + g, c, c + 0.25, z0, z1, [0.3, 0.3, 0.3], 4); C.K('kum', m - g - 5, m - g, c, c + 1.6, z0 - 3, z1 + 3, KESME, 7); C.K('kum', m + g, m + g + 5, c, c + 1.6, z0 - 3, z1 + 3, KESME, 7); C.K('kum', m - g - 8, m + g + 8, c, c + 2, z1 + 3, z1 + 9, KESME, 55); };
  // Asılı sancak: tahta çubuk, bez, alttan iki uç, ortada açık renk kuşak
  function sancak(C, m, w, z0, z1, renk, c = 0) {
    C.K('tahta', m - w - 3, m + w + 3, c, c + 2, z1, z1 + 2.6, AHSAP); C.K('cuval', m - w, m + w, c + 0.2, c + 1, z0, z1, BEZ, 55, 40);
    for (const s of [-1, 1]) C.Q('cuval', [[m + s * w, c + 1, z0], [m, c + 1, z0], [m + s * w * 0.55, c + 1, z0 - w * 0.75], [m + s * w * 0.55, c + 1, z0 - w * 0.75]], [0, 1, 0], BEZ, 40);
    C.K('cuval', m - w, m + w, c + 1, c + 1.3, z0 + (z1 - z0) * 0.62, z0 + (z1 - z0) * 0.78, renk, 4, 40); C.K('cuval', m - w, m + w, c + 1, c + 1.3, z0 + (z1 - z0) * 0.56, z0 + (z1 - z0) * 0.59, renk, 4, 40);
  }

  // ---------- sivri kemer: yarı genişlik w, üzengi yüksekliği zs; tepe zs + 1,225 w ----------
  const kemerZ = (x, w) => { const R = 1.25 * w, t = Math.abs(x) + R - w; return Math.sqrt(Math.max(0, R * R - t * t)); };
  const kemerNokta = (m, w, zs, n) => { const L = []; for (let i = 0; i <= n; i++) { const x = -w * Math.cos(Math.PI * i / n); L.push([m + x, zs + kemerZ(x, w)]); } return L; };
  // Kemer taşları: iki renk almaşık; iç yarıçap w, kalınlık t, c0 yüzeyinden c1'e çıkar
  function kemerTas(C, r, m, w, zs, t, c0, c1, n, r1, r2) {
    const A = kemerNokta(m, w, zs, n), B = kemerNokta(m, w + t, zs, n);
    for (let i = 0; i < n; i++) { const renk = ton(r, i % 2 ? r2 : r1, 0.08);
      C.Q('kum', [[A[i][0], c1, A[i][1]], [A[i + 1][0], c1, A[i + 1][1]], [B[i + 1][0], c1, B[i + 1][1]], [B[i][0], c1, B[i][1]]], [0, 1, 0], renk);
      const mx = m - (A[i][0] + A[i + 1][0]) / 2, mz = zs - (A[i][1] + A[i + 1][1]) / 2;
      C.Q('kum', [[A[i][0], c0, A[i][1]], [A[i + 1][0], c0, A[i + 1][1]], [A[i + 1][0], c1, A[i + 1][1]], [A[i][0], c1, A[i][1]]], [mx, 0, mz], renk);
      C.Q('kum', [[B[i][0], c0, B[i][1]], [B[i + 1][0], c0, B[i + 1][1]], [B[i + 1][0], c1, B[i + 1][1]], [B[i][0], c1, B[i][1]]], [-mx, 0, -mz], renk); }
  }
  // Kemerin altını dolduran yüz (z0'dan kemere); ust verilirse kemerin üstünü (kemerden ust'e) doldurur
  function kemerYuz(C, ad, m, w, zs, z0, c, renk, n, ust, olcek) { const A = kemerNokta(m, w, zs, n); for (let i = 0; i < n; i++) C.Q(ad, ust === undefined ? [[A[i][0], c, z0], [A[i + 1][0], c, z0], [A[i + 1][0], c, A[i + 1][1]], [A[i][0], c, A[i][1]]] : [[A[i][0], c, A[i][1]], [A[i + 1][0], c, A[i + 1][1]], [A[i + 1][0], c, ust], [A[i][0], c, ust]], [0, 1, 0], renk, olcek); }
  // Kemerli gözün iç yüzü (kalınlık): c0 arka, c1 ön
  function kemerIc(C, ad, m, w, zs, z0, c0, c1, renk, n) { const A = kemerNokta(m, w, zs, n); for (let i = 0; i < n; i++) C.Q(ad, [[A[i][0], c0, A[i][1]], [A[i + 1][0], c0, A[i + 1][1]], [A[i + 1][0], c1, A[i + 1][1]], [A[i][0], c1, A[i][1]]], [m - (A[i][0] + A[i + 1][0]) / 2, 0, zs - (A[i][1] + A[i + 1][1]) / 2], renk);
    for (const s of [-1, 1]) C.Q(ad, [[m + s * w, c0, z0], [m + s * w, c1, z0], [m + s * w, c1, zs], [m + s * w, c0, zs]], [-s, 0, 0], renk); }

  // ================= Burç =================
  // Sur: taş etek, içerlek örgü, gömme ayaklar, ok delikleri, silme ve harpuşta; üstü taş döşeme.
  function sur(Y, k, r, P) {
    const { a, b } = k, H = b[2];
    yuzler(Y, k, P, (C, u0, u1) => {
      C.K('tas_duvar', u0, u1, -10, 0, 0, 16, ton(r, KIREC_K, 0.05), 23, 170, r() * 3); C.K('tas_duvar', u0, u1, -12, -2.6, 16, H - 13, ton(r, KIREC, 0.05), 4, 170, r() * 3);
      const n = Math.max(1, Math.round((u1 - u0) / 112)); for (let i = 0; i <= n; i++) { const m = u0 + (u1 - u0) * i / n, p0 = Math.max(u0, m - 12), p1 = Math.min(u1, m + 12); C.K('kum', p0, p1, -4, 0, 16, H - 13, ton(r, KESME, 0.08), 7, 0, r() * 5); if (i < n && u1 - u0 > 150) mazgalDelik(C, m + (u1 - u0) / n / 2, 34, 64, -2.6); }
      tasSira(C, r, u0, u1, -8, 0, H - 13, H - 6, KESME_K, 40, 55); tasSira(C, r, u0, u1, -26, 0, H - 6, H, KESME, 34);
    });
    const I = P.ic, ic = (v, w) => (isFinite(w) && Math.abs(v - w) < 1 ? 0 : 26);
    Y.kutu('kaldirim', [a[0] + ic(a[0], I[0]), a[1] + ic(a[1], I[1]), H - 3], [b[0] - ic(b[0], I[2]), b[1] - ic(b[1], I[3]), H - 0.35], [1.9, 1.95, 2.1], 16, r());
  }
  // Mazgal dişi ve sur üstündeki siper duvarı: taş gövde, kalın harpuşta; yüksek dişte ok deliği, uzun duvarda sancak.
  function mazgal(Y, k, r) {
    const { a, b } = k, h = b[2] - a[2], bas = 7;
    Y.kutu('tas_duvar', [a[0] + 1, a[1] + 1, a[2]], [b[0] - 1, b[1] - 1, b[2] - bas], ton(r, KIREC, 0.07), 15, r() * 3, 150);
    const L = b[1] - a[1], uz = L > 110;
    for (const [e, ic, y] of [[1, 1, b[0]], [1, -1, a[0]]]) {
      const C = yerel(Y, e, ic, y), m = (a[1] + b[1]) / 2; for (const [p0, p1] of [[a[1], a[1] + 9], [b[1] - 9, b[1]]]) C.K('kum', p0, p1, -4, 0, a[2], b[2] - bas, ton(r, KESME, 0.1), 7, 0, r() * 5);
      if (!uz && h > 80) mazgalDelik(C, m, a[2] + 34, a[2] + 62, -1);
      if (uz) sancak(C, m, 22, a[2] + 34, b[2] - 14, taraf(a[0]), -0.8);
    }
    kapakTaslari(Y, [a[0], a[1], b[2] - bas], b, r, bas, 0, KESME, 'kum', 0);
  }
  // Kapı kulesinin parçaları (iki yan ayak, eşik, üst): kesme taş köşeler, silmeler, ok delikleri; kapının iç yüzünde açık kanatlar.
  function kule(Y, k, r, P) {
    const { a, b } = k, yan = b[1] - a[1] < 59, lento = a[2] > 100, H = b[2], orta = !yan;
    Y.kutu('tas_duvar', [a[0] + 1.2, a[1] + (orta ? 0 : 1.2), a[2]], [b[0] - 1.2, b[1] - (orta ? 0 : 1.2), H - (lento || !orta ? 0 : 5)], ton(r, KIREC, 0.04), 15 + (lento ? 32 : 0), r() * 3, 170);
    if (orta && !lento) { Y.kutu('kaldirim', [a[0], a[1], H - 5], [b[0], b[1], H - 0.3], [1.9, 1.95, 2.1], 31, r()); return; }
    yuzler(Y, k, P, (C, u0, u1, y) => {
      if (orta && y > 1) return;   // eşiğin ve lentonun yan yüzleri kulenin ayaklarına gömülüdür
      if (!orta) { C.K('tas_duvar', u0, u1, -4, 0, 0, 18, ton(r, KIREC_K, 0.05), 23, 170, r()); for (const [p0, p1] of [[u0, u0 + 11], [u1 - 11, u1]]) for (let z = 18; z < H - 12; z += 16) { const uzun = (z / 16 | 0) % 2 ? 0 : 5; C.K('kum', p0 === u0 ? p0 : p0 - uzun, p0 === u0 ? p1 + uzun : p1, -3, 0, z + 0.2, Math.min(H - 12, z + 15.8), ton(r, KESME, 0.1), 7, 0, r() * 5); } }
      if (!orta) { C.K('kum', u0, u1, -3, 0.8, 92, 98, KESME_K, 55); C.K('kum', u0, u1, -3, 1.4, 172, 178, KESME_K, 55); const ic = (y === 2 && a[1] < 0) || (y === 3 && a[1] > 0); if (!ic) for (const m of y < 2 ? [(u0 + u1) / 2] : [u0 + (u1 - u0) * 0.3, u0 + (u1 - u0) * 0.7]) { mazgalDelik(C, m, 116, 152, -1.2); mazgalDelik(C, m, 36, 66, -1.2); }
        else { C.K('tahta', u0 + 16, u0 + 62, -1.1, 1.6, 98, 170, TAHTA, 55, 46); C.K('tahta', u1 - 62, u1 - 16, -1.1, 1.6, 98, 170, TAHTA, 55, 46); for (const z of [108, 134, 158]) for (const p of [u0 + 16, u1 - 62]) C.K('demir', p, p + 46, 1.6, 2.2, z, z + 3, DEMIR); } }   // açık kapı kanatları
      if (lento) { const n = 9, w = (u1 - u0) / n; for (let i = 0; i < n; i++) C.K('kum', u0 + i * w + 0.2, u0 + (i + 1) * w - 0.2, -3, 0.8, a[2], a[2] + 15, ton(r, i % 2 ? KESME : PEMBE, 0.08), 55, 0, r() * 5); sancak(C, (u0 + u1) / 2, 11, a[2] + 20, H - 14, taraf(y === 0 ? 1 : -1), -0.6); }
      tasSira(C, r, u0, u1, -6, 2.5, H - 12, H - 5, KESME_K, 30, 55); tasSira(C, r, u0, u1, -12, 0.5, H - 5, H, KESME, 30);
    });
    Y.kutu('kum', [a[0] + 10, a[1] + (orta ? 0 : 10), H - 4], [b[0] - 10, b[1] - (orta ? 0 : 10), H - 0.5], KESME_K, 16, r());
  }
  // Taş basamak: gövde ve öne çıkmayan döşeme taşı.
  function basamak(Y, k, r) {
    const { a, b } = k, kal = 5, e = b[0] - a[0] > b[1] - a[1] ? 0 : 1, L = b[e] - a[e], n = Math.max(1, Math.round(L / 40));
    if (b[2] > kal + 0.5) Y.kutu('tas_duvar', [a[0] + 0.6, a[1] + 0.6, a[2]], [b[0] - 0.6, b[1] - 0.6, b[2] - kal], ton(r, KIREC_K, 0.06), 15, r() * 3, 150);
    for (let i = 0; i < n; i++) { const p = [a[0], a[1], b[2] - kal], q = [b[0], b[1], b[2] - r() * 0.3]; p[e] = a[e] + L * i / n + 0.3; q[e] = a[e] + L * (i + 1) / n - 0.3; Y.kutu('kum', p, q, ton(r, KESME, 0.12), 31, r() * 9); }
  }
  // Ahşap köprü (kalın kutu) ya da iki dam arasına atılmış kalaslar (ince kutu).
  function kalas(Y, k, r) {
    const { a, b } = k, e = b[0] - a[0] >= b[1] - a[1] ? 0 : 1, o = 1 - e, L = b[e] - a[e], W = b[o] - a[o], kalin = b[2] - a[2] >= 12;
    const kutu = (ad, s0, s1, w0, w1, z0, z1, renk, m = 63) => { const p = [0, 0, z0], q = [0, 0, z1]; p[e] = a[e] + s0; q[e] = a[e] + s1; p[o] = a[o] + w0; q[o] = a[o] + w1; Y.kutu(ad, p, q, renk, m, r() * 9); };
    if (kalin) {
      const koyu = [1.5, 1.3, 1.05];
      for (const w of [0, W / 2 - 4, W - 8]) kutu('tahta', 0, L, w, w + 8, a[2], b[2] - 4, ton(r, koyu, 0.1));   // kirişler
      const n = Math.round(L / 15), w = L / n; for (let i = 0; i < n; i++) kutu('tahta', i * w + 0.45, (i + 1) * w - 0.45, r() * 1.2, W - r() * 1.2, b[2] - 4, b[2] - r() * 0.4, ton(r, [2.6, 2.3, 1.85], 0.24));
      for (let s = 40; s < L - 20; s += 110) for (const y of [2, W - 4]) kutu('demir', s, s + 6, y, y + 2, b[2] - 0.5, b[2] + 0.2, DEMIR, 31);
    } else {
      const n = Math.max(2, Math.round(W / 13)), w = W / n; for (let i = 0; i < n; i++) kutu('tahta', r() * 5, L - r() * 5, i * w + 0.5, (i + 1) * w - 0.5, a[2] + 3.4, b[2] - r() * 0.4, ton(r, [2.7, 2.35, 1.9], 0.26));
      const m = Math.max(2, Math.round(L / 62)); for (let i = 0; i <= m; i++) { const s = 8 + (L - 24) * i / m; kutu('tahta', s, s + 8, 1, W - 1, a[2], a[2] + 3.4, ton(r, [1.8, 1.55, 1.25], 0.12)); }
    }
  }
  // Köprü ayağı: geniş taban ve başlık, içerlek gövde.
  function ayak(Y, k, r) {
    const { a, b } = k, i = 3; Y.kutu('kum', a, [b[0], b[1], 14], ton(r, KESME_K, 0.06), 31, r()); Y.kutu('tas_duvar', [a[0] + i, a[1] + i, 14], [b[0] - i, b[1] - i, b[2] - 12], ton(r, KIREC, 0.05), 15, r(), 150); Y.kutu('kum', [a[0], a[1], b[2] - 12], b, ton(r, KESME, 0.06), 63, r());
  }
  // Burç'un dış duvarı: kale suru. Gömme ayaklar, ok delikleri, sancaklar, taşkın korkuluk ve dişler; köşelerde sivri külahlı kuleler (oyun alanının dışında).
  function surDis(Y, a, b, r, P, sira) {
    const e = (b[0] - a[0]) >= (b[1] - a[1]) ? 0 : 1, o = 1 - e, ic = ((a[o] + b[o]) / 2) < 0 ? 1 : -1, yuz = ic > 0 ? b[o] : a[o], ust = b[2], C = yerel(Y, e, ic, yuz), { K, Q } = C;
    const v0 = P.ic[e], v1 = P.ic[e + 2]; P.duvar.push({ C, v0, v1 });
    K('tas_duvar', v0, v1, -30, 0, 0, 22, ton(r, KIREC_K, 0.05), 20, 170, r()); K('kum', v0, v1, -30, 0, 22, 27, KESME, 20, 0, r());
    K('tas_duvar', v0, v1, -30, -3, 27, 248, ton(r, KIREC, 0.04), 4, 190, r());
    bolGez(v0, v1, 172, (s, t, i, n) => {
      const m = (s + t) / 2; for (const [p0, p1] of i === n - 1 ? [[s, s + 14], [t - 14, t]] : [[s, s + 14]]) { const q0 = i ? p0 - 14 : p0; for (let z = 27; z < 230; z += 23) K('kum', p0 === s ? q0 : p0, p1, -4, 0, z + 0.2, Math.min(231, z + 22.8), ton(r, KESME, 0.1), 7, 0, r() * 5); }
      if ((i + sira) % 3 === 1) sancak(C, m, 24, 112, 204, e === 1 ? taraf(ic > 0 ? -1 : 1) : (m < 0 ? BAYRAK.bati : BAYRAK.dogu), -2.4); else { mazgalDelik(C, m, 128, 176, -3, 3); }
    });
    for (let u = v0 + 8; u < v1 - 8; u += 27) { K('kum', u, u + 11, -3, 6, 226, 236, ton(r, KESME_K, 0.12)); K('kum', u, u + 11, -3, 13, 236, 246, ton(r, KESME, 0.12)); }   // konsollar
    K('tas_duvar', v0 - 40, v1 + 40, -30, 14, 246, ust - 8, ton(r, KIREC, 0.05), 55, 190, r()); tasSira(C, r, v0 - 40, v1 + 40, -30, 16, ust - 8, ust, KESME, 60, 55);
    bolGez(v0 - 30, v1 + 30, 70, (s, t) => { K('tas_duvar', s + 13, t - 13, -26, 14, ust, ust + 34, ton(r, KIREC, 0.07), 55, 150, r()); K('kum', s + 11, t - 11, -28, 16, ust + 34, ust + 40, ton(r, KESME, 0.08)); });
    if (e === 0) for (const s of [-1, 1]) {   // köşe kuleleri
      const m = s < 0 ? v0 - 44 : v1 + 44, g = 74, Hk = ust + 130, c = -g - 6, N = 12, p = (i, q, z) => [m + Math.cos(i / N * 6.2832) * g * q, c + Math.sin(i / N * 6.2832) * g * q, z];
      for (let i = 0; i < N; i++) { const mid = [Math.cos((i + 0.5) / N * 6.2832), Math.sin((i + 0.5) / N * 6.2832)], d = [mid[0], mid[1], 0];
        Q('tas_duvar', [p(i, 1, ust - 60), p(i + 1, 1, ust - 60), p(i + 1, 1, Hk), p(i, 1, Hk)], d, KIREC, 190); Q('kum', [p(i, 1.12, Hk), p(i + 1, 1.12, Hk), p(i + 1, 1.12, Hk + 16), p(i, 1.12, Hk + 16)], d, KESME); Q('kum', [p(i, 1, Hk), p(i + 1, 1, Hk), p(i + 1, 1.12, Hk), p(i, 1.12, Hk)], [0, 0, -1], KESME_K);
        Q('kiremit', [p(i, 1.2, Hk + 14), p(i + 1, 1.2, Hk + 14), [m, c, Hk + 150], [m, c, Hk + 150]], [mid[0], mid[1], 0.6], ton(r, [0.9, 0.88, 0.86], 0.1));
        if (i % 3 === 0) Q('cam', [p(i + 0.36, 1.01, Hk - 62), p(i + 0.64, 1.01, Hk - 62), p(i + 0.64, 1.01, Hk - 20), p(i + 0.36, 1.01, Hk - 20)], d, [0.3, 0.3, 0.3]); }
    }
  }

  // ================= Han =================
  // İki renkli taş örgülü duvar (çarkıfeleğin kolları): taş etek, almaşık sıralar, uzun yüzlerde kör kemer, kesme taş başlık.
  function hanDuvar(Y, k, r, P) {
    const { a, b } = k, H = b[2], bas = 8;
    Y.kutu('tas_duvar', a, [b[0], b[1], 14], ton(r, KIREC_K, 0.05), 31, r(), 150);
    Y.kutu('kum', [a[0] + 1.6, a[1] + 1.6, 14], [b[0] - 1.6, b[1] - 1.6, H - bas], DERZ, 15);   // sıraların arasından arkası değil koyu derz görünür
    const n = 7, h = (H - bas - 14) / n; for (let i = 0; i < n; i++) { const g = i % 2 ? 0.9 : 0.5; Y.kutu('kum', [a[0] + g, a[1] + g, 14 + i * h], [b[0] - g, b[1] - g, 14 + (i + 1) * h - 0.35], ton(r, i % 2 ? PEMBE : KESME, 0.05), 31, r() * 7); }
    yuzler(Y, k, P, (C, u0, u1) => { if (u1 - u0 < 60) return; for (const f of [0.27, 0.73]) { const m = u0 + (u1 - u0) * f; kemerYuz(C, 'siva_beyaz', m, 27, 54, 18, 0.35, [0.86, 0.84, 0.78], 8, undefined, 90); C.K('kum', m - 27, m + 27, -0.4, 2.2, 14, 19, KESME_K, 55); kemerTas(C, r, m, 27, 54, 8, -0.4, 2, 9, KESME, PEMBE); for (const s of [-1, 1]) C.K('kum', m + (s < 0 ? -35 : 27), m + (s < 0 ? -27 : 35), -0.4, 2, 19, 54, ton(r, KESME, 0.06), 7); } });
    kapakTaslari(Y, [a[0], a[1], H - bas], b, r, bas, 0, KESME, 'kum', 0);
  }
  // Kare sütun: kaide, almaşık taş gövde, kademeli başlık.
  function sutun(Y, k, r) {
    const { a, b } = k, z0 = a[2], H = b[2], kat = (i, za, zb, renk) => Y.kutu('kum', [a[0] + i, a[1] + i, za], [b[0] - i, b[1] - i, zb], ton(r, renk, 0.05), 31, r() * 7);
    kat(3.4, z0, H - 4, DERZ); kat(0, z0, z0 + 12, KESME_K); kat(1.2, z0 + 12, z0 + 17, KESME);
    const u = H - 26 - (z0 + 17), n = Math.max(2, Math.round(u / 15)); for (let i = 0; i < n; i++) kat(2.6, z0 + 17 + u * i / n, z0 + 17 + u * (i + 1) / n - 0.3, i % 2 ? PEMBE : KESME);
    kat(1.6, H - 26, H - 20, KESME_K); kat(0.8, H - 20, H - 12, KESME); kat(0, H - 12, H, KESME);
  }
  // Şadırvan: mermer tekne, dört yüzde kör kemerler ve lüleler, içinde su.
  function sadirvan(Y, k, r, P) {
    const { a, b } = k, H = b[2], w = 20;
    Y.kutu('siva_beyaz', [a[0] + 1.6, a[1] + 1.6, 0], [b[0] - 1.6, b[1] - 1.6, H - 7], MERMER, 15, r(), 70); Y.kutu('siva_beyaz', a, [b[0], b[1], 5], [0.86, 0.87, 0.9], 31, r(), 70);
    for (const [p, q] of [[[a[0], a[1]], [b[0], a[1] + w]], [[a[0], b[1] - w], [b[0], b[1]]], [[a[0], a[1] + w], [a[0] + w, b[1] - w]], [[b[0] - w, a[1] + w], [b[0], b[1] - w]]]) Y.kutu('siva_beyaz', [p[0], p[1], H - 7], [q[0], q[1], H], MERMER, 31, r(), 70);
    yuzler(Y, k, P, (C, u0, u1) => { bolGez(u0 + 4, u1 - 4, 34, (s, t) => { const m = (s + t) / 2; kemerYuz(C, 'siva_beyaz', m, 10, 16, 7, -1.4, [0.62, 0.72, 0.76], 6, undefined, 70); kemerTas(C, r, m, 10, 16, 3, -1.6, 0, 6, [1.9, 2.1, 3.1], [1.7, 1.9, 2.8]); C.K('demir', m - 1.2, m + 1.2, -1.6, 2.6, 15, 17.4, [0.9, 0.75, 0.4], 55); }); });
    Y.dortgen('su', [[a[0] + w, a[1] + w, H - 2.2], [b[0] - w, a[1] + w, H - 2.2], [b[0] - w, b[1] - w, H - 2.2], [a[0] + w, b[1] - w, H - 2.2]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], BEYAZ);
  }
  // Han'ın dış duvarı: altta kemerli hücre kapıları, üstte arkası karanlık revak (kemerli galeri), kiremit saçak, arkada kurşun kubbeler.
  function hanDis(Y, a, b, r, P) {
    const e = (b[0] - a[0]) >= (b[1] - a[1]) ? 0 : 1, o = 1 - e, ic = ((a[o] + b[o]) / 2) < 0 ? 1 : -1, yuz = ic > 0 ? b[o] : a[o], ust = b[2], C = yerel(Y, e, ic, yuz), { K, Q, EK } = C;
    const v0 = P.ic[e], v1 = P.ic[e + 2], KAPILAR = [[0.75, 1.55, 1.95], [1.7, 0.62, 0.5], [0.95, 1.6, 1.15], [1.9, 1.25, 0.8]]; P.duvar.push({ C, v0, v1 });
    K('kum', v0, v1, -30, 0, 0, 118, ton(r, KESME, 0.03), 4, 0, r()); K('tas_duvar', v0, v1, -30, 2.6, 0, 14, ton(r, KIREC_K, 0.05), 23, 150, r());
    const zg = 146, za = 190, ta = 250;
    bolGez(v0, v1, 120, (s, t, i, n) => {
      const m = (s + t) / 2, boya = KAPILAR[Math.floor(r() * 4)], koyu = [boya[0] * 0.55, boya[1] * 0.55, boya[2] * 0.55], wk = 40;
      // alt kat: ayaklar, kör kemer, içinde kapı ya da pencere
      for (const [p0, p1] of [[s, s + 9], [t - 9, t]]) for (let z = 14, j = 0; z < 112; z += 14, j++) K('kum', p0, p1, 0, 3.6, z + 0.2, z + 13.8, ton(r, j % 2 ? PEMBE : KESME, 0.06), 7, 0, r() * 5);
      kemerYuz(C, 'siva_beyaz', m, wk, 52, 14, 0.4, [0.9, 0.86, 0.78], 10, undefined, 100); kemerTas(C, r, m, wk, 52, 9, 0, 3, 13, KESME, PEMBE); for (const q of [-1, 1]) K('kum', m + (q < 0 ? -wk - 9 : wk), m + (q < 0 ? -wk : wk + 9), 0, 3, 14, 52, ton(r, KESME, 0.06), 7);
      if (i % 2 === 0) { K('tahta', m - 19, m - 0.3, 0.4, 2.4, 2, 74, ton(r, boya, 0.1), 7, 46); K('tahta', m + 0.3, m + 19, 0.4, 2.4, 2, 74, ton(r, boya, 0.1), 7, 46); for (const z of [10, 38, 64]) K('tahta', m - 19, m + 19, 2.4, 3.2, z, z + 5, koyu); K('demir', m + 3, m + 5, 3.2, 4.6, 36, 44, DEMIR); K('kum', m - 26, m + 26, 0.4, 4.6, 0, 3, KESME_K); for (const q of [-1, 1]) K('kum', m + (q < 0 ? -25 : 19), m + (q < 0 ? -19 : 25), 0.4, 3.6, 3, 74, KESME, 7); K('kum', m - 27, m + 27, 0.4, 4, 74, 81, KESME); }
      else pencere(C, r, m, 36, 15, 38, 0.6, 0.4, 5, boya, koyu, { tas: 1, parmak: 1 });
      // üst kat: korkuluk, kemerli göz, karanlık arka duvar
      const wg = Math.min(46, (t - s) / 2 - 13);
      K('kum', s, m - wg, -14, 0, 128, 250, ton(r, KESME, 0.05), 5, 0, r()); K('kum', m + wg, t, -14, 0, 128, 250, ton(r, KESME, 0.05), 6, 0, r()); kemerYuz(C, 'kum', m, wg, za, zg, 0, ton(r, KESME, 0.05), 10, ta); kemerIc(C, 'kum', m, wg, za, zg, -14, 0, KESME_K, 10);
      kemerTas(C, r, m, wg, za, 7, -0.5, 2.4, 11, PEMBE, KESME);
      K('siva_beyaz', m - wg - 2, m + wg + 2, -16, -14, zg, ta, [0.42, 0.4, 0.38], 4, 90); K('tahta', m - 14, m + 14, -14, -13, zg, zg + 62, [koyu[0] * 0.8, koyu[1] * 0.8, koyu[2] * 0.8], 4, 46);
      K('kum', m - wg, m + wg, -14, 0, 128, zg, ton(r, KESME, 0.06), 20); for (let q = -wg + 5; q < wg - 4; q += 9) K('kum', m + q, m + q + 4, 0, 1.6, 131, zg - 3, ton(r, PEMBE, 0.1)); K('kum', m - wg - 3, m + wg + 3, -6, 3.4, zg - 3, zg, KESME);
      // kubbe (damın gerisinde)
      const R = 47, cd = -76, zd = ust + 8, N = 12, M = 4, p = (j, q) => { const f = 1.5708 * j / M, g = q / N * 6.2832; return [m + Math.cos(f) * Math.cos(g) * R, cd + Math.cos(f) * Math.sin(g) * R, zd + Math.sin(f) * R * 0.92]; };
      for (let j = 0; j < M; j++) for (let q = 0; q < N; q++) { const g = (q + 0.5) / N * 6.2832; if (Math.sin(g) < -0.35) continue; Q('siva_beyaz', j === M - 1 ? [p(j, q), p(j, q + 1), p(M, q), p(M, q)] : [p(j, q), p(j, q + 1), p(j + 1, q + 1), p(j + 1, q)], [Math.cos(g), Math.sin(g), 0.4 + j * 0.6], [0.5, 0.56, 0.62], 120); }
      K('demir', m - 1, m + 1, cd - 1, cd + 1, zd + R * 0.9, zd + R * 0.9 + 16, [0.9, 0.7, 0.3]);
      { const ac = 0.4, cs = Math.cos(ac), sn = Math.sin(ac); EK('kiremit', [m, -14, 278], [t - s + 0.5, 92, 4], [[1, 0, 0], [0, cs, -sn], [0, sn, cs]], ton(r, [0.98, 0.95, 0.92], 0.1)); }   // saçak
    });
    tasSira(C, r, v0, v1, -4, 8, 118, 124, KESME_K, 44, 55); tasSira(C, r, v0, v1, -14, 5, 124, 128, KESME, 38, 55); tasSira(C, r, v0, v1, -30, 10, ta, ta + 7, KESME, 44, 55);
    K('kum', v0 - 60, v1 + 60, -130, -2, ta + 7, ust + 10, KESME_K, 23);
  }

  // ================= Dam =================
  // Düz damlı ev: sıvalı duvar, taş etek, köşe taşları, kapı ve pencereler, silme; üstünde kireçli kenar ve kil dam, yer yer kilim.
  function dam(Y, k, r, P) {
    const { a, b } = k, H = b[2], [siva, sr] = SIVA_ACIK[Math.floor(r() * SIVA_ACIK.length)], boya = BOYALAR[Math.floor(r() * BOYALAR.length)], koyu = [boya[0] * 0.55, boya[1] * 0.55, boya[2] * 0.55], zp = 20;
    yuzler(Y, k, P, (C, u0, u1) => {
      C.K(siva, u0, u1, -6, 0, zp, H - 9, sr, 4, 0, r()); C.K('tas_duvar', u0, u1, -6, 2.4, 0, zp, ton(r, KIREC_K, 0.06), 23, 150, r()); C.K('kum', u0, u1, 0, 3.4, zp, zp + 3.5, KESME_K, 55);
      for (const [p0, p1] of [[u0, u0 + 8], [u1 - 8, u1]]) C.K('kum', p0, p1, 0, 2, zp + 3.5, H - 9, ton(r, KESME, 0.08), 7);
      const n = Math.max(1, Math.floor((u1 - u0) / 96)), kb = Math.floor(r() * n); bolGez(u0, u1, (u1 - u0) / n, (s, t, i) => { const m = (s + t) / 2; if (t - s < 70) return; if (i === kb && u1 - u0 > 150) kapi(C, r, m, boya, koyu); else if (r() < 0.86) { const pm = r() < 0.5; pencere(C, r, m, 44 + r() * 6, 15, 42, 0.4, 0, 5, boya, koyu, { tas: 1, parmak: pm, kepenk: !pm }); } });
      tasSira(C, r, u0, u1, -10, 3.6, H - 9, H - 4, KESME_K, 46, 55); tasSira(C, r, u0, u1, -16, 0.8, H - 4, H, [1.6, 1.72, 2.6], 38);
    });
    const I = P.ic, ic = (v, w) => (isFinite(w) && Math.abs(v - w) < 1 ? 0 : 16), x0 = a[0] + ic(a[0], I[0]), y0 = a[1] + ic(a[1], I[1]), x1 = b[0] - ic(b[0], I[2]), y1 = b[1] - ic(b[1], I[3]);
    Y.kutu('siva_sari', [x0, y0, H - 3], [x1, y1, H - 0.4], [[1.75, 1.42, 1.2], [1.6, 1.5, 1.3], [1.85, 1.3, 1.05]][Math.floor(r() * 3)], 16, r(), 120);
    for (let i = 0, n = Math.round((x1 - x0) * (y1 - y0) / 52000); i < n; i++) {   // kilimler
      const w = 38 + r() * 10, h = 60 + r() * 14, yat = r() < 0.5, W = yat ? h : w, U = yat ? w : h; if (x1 - x0 < W + 30 || y1 - y0 < U + 30) continue;
      const x = x0 + 14 + r() * (x1 - x0 - W - 28), y = y0 + 14 + r() * (y1 - y0 - U - 28), c = [[2.4, 0.5, 0.45], [0.55, 1.1, 2.6], [2.2, 1.5, 0.5]][Math.floor(r() * 3)], acik = [3.1, 3.3, 4.2];
      Y.kutu('cuval', [x, y, H], [x + W, y + U, H + 0.35], acik, 31, r(), 40); Y.kutu('cuval', [x + 3, y + 3, H], [x + W - 3, y + U - 3, H + 0.55], c, 16, r(), 40); Y.kutu('cuval', [x + 10, y + 10, H], [x + W - 10, y + U - 10, H + 0.7], [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], 16, r(), 40); Y.kutu('cuval', [x + W * 0.4, y + U * 0.4, H], [x + W * 0.6, y + U * 0.6, H + 0.85], acik, 16, r(), 40);
    }
  }
  // Baca (dar) ya da dam köşkü (geniş): sıvalı gövde, silme; bacada duman delikleri, köşkte pencereler ve kutunun içinde kalan kiremit külah.
  function baca(Y, k, r) {
    const { a, b } = k, z0 = a[2], H = b[2], genis = b[0] - a[0] > 60, zg = genis ? H - 34 : H - 20, [siva, sr] = SIVA_ACIK[Math.floor(r() * 4)], boya = BOYALAR[Math.floor(r() * BOYALAR.length)], koyu = [boya[0] * 0.55, boya[1] * 0.55, boya[2] * 0.55];
    Y.kutu('tas_duvar', a, [b[0], b[1], z0 + 10], ton(r, KIREC_K, 0.05), 31, r(), 150); Y.kutu(siva, [a[0] + 1.6, a[1] + 1.6, z0 + 10], [b[0] - 1.6, b[1] - 1.6, zg], sr, 15, r()); Y.kutu('kum', [a[0], a[1], zg], [b[0], b[1], zg + 6], KESME, 63, r());
    if (!genis) { const g = b[0] - a[0], d = 7; for (const [x, y] of [[a[0] + 1, a[1] + 1], [b[0] - 1 - d, a[1] + 1], [a[0] + 1, b[1] - 1 - d], [b[0] - 1 - d, b[1] - 1 - d]]) Y.kutu('kum', [x, y, zg + 6], [x + d, y + d, H - 6], KESME_K, 15, r()); Y.kutu('kum', [a[0] + g * 0.3, a[1] + g * 0.3, zg + 6], [b[0] - g * 0.3, b[1] - g * 0.3, H - 6], KARANLIK, 15); Y.kutu('kiremit', [a[0], a[1], H - 6], b, [0.95, 0.92, 0.9], 63, r()); return; }
    for (const [e, ic, y] of [[1, 1, b[0]], [1, -1, a[0]], [0, 1, b[1]], [0, -1, a[1]]]) { const C = yerel(Y, e, ic, y), m = (a[e] + b[e]) / 2; pencere(C, r, m, z0 + 26, 13, 40, -1.2, -1.6, 4, boya, koyu, { tas: 1, kepenk: 1 });
      C.Q('kiremit', [[a[e], 0, zg + 6], [b[e], 0, zg + 6], [m, -(b[0] - a[0]) / 2, H], [m, -(b[0] - a[0]) / 2, H]], [0, 1, 1.4], ton(r, [0.96, 0.93, 0.9], 0.08)); }
  }
  const korkuluk = (Y, k, r) => sivaDuvar(Y, k.a, k.b, r, 'siva_beyaz');

  return { ic: { sur, mazgal, kule, basamak, kalas, ayak, hanDuvar, sutun, sadirvan, dam, baca, korkuluk }, dis: { sur: surDis, han: hanDis } };
}
