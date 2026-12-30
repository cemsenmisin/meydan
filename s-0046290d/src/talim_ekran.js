// Meydan: nişan taliminin ekranı. Menüdeki ders kutuları, 30 günlük çizgi, ders sonu kartı, günlük talimin özeti. Yalnız sayfaya yazar; sayılar talim.js'ten gelir.
(function (kok) {
  'use strict';
  const T = kok.TALIM, NS = 'http://www.w3.org/2000/svg', RENK = '#f0863a';
  const el = (ad, sinif, ...ic) => { const e = document.createElement(ad); if (sinif) e.className = sinif; e.append(...ic.filter(x => x !== null && x !== undefined)); return e; };
  const sv = (ad, oz, yazi) => { const e = document.createElementNS(NS, ad); for (const k in oz) e.setAttribute(k, oz[k]); if (yazi !== undefined) e.textContent = yazi; return e; };
  const vir = x => String(x).replace('.', ',');
  const yol = P => P.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join('');
  const beceriler = L => (L || []).slice(-20).map(x => T.beceri(x[2], x[1]));

  function serit(L, W, H) {   // dersin son yirmi koşusu: küçük çizgi, son nokta belirgin
    const s = sv('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' }), D = beceriler(L); if (D.length < 2) return s;
    const en = Math.max(...D), az = Math.min(...D), g = Math.max(12, en - az), P = D.map((v, i) => [3 + (W - 9) * i / (D.length - 1), H - 4 - (H - 8) * (v - az + (g - en + az) / 2) / g]), son = P[P.length - 1];
    s.append(sv('path', { d: yol(P), fill: 'none', stroke: RENK, 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: 0.85 }), sv('circle', { cx: son[0], cy: son[1], r: 2.8, fill: RENK })); return s;
  }
  const gunAdi = (g, bugun) => (g === bugun ? 'bugün' : g === bugun - 1 ? 'dün' : (bugun - g) + ' gün önce');
  function grafik(gun, bugun) {   // son 30 gün: günde bir nokta (nişan puanı)
    const G = gun.filter(x => x[0] > bugun - 30 && x[0] <= bugun), kutu = el('div', 'tl-grafik');
    if (G.length < 2) { kutu.append(el('p', '', G.length ? 'Yarın da çalışırsan ilerleme çizgin burada başlar.' : 'Her gün birkaç dakika çalış; ilerlemeni burada görürsün.')); return kutu; }
    const W = 560, H = 104, sol = 34, sag = 40, ust = 10, alt = 20, en = Math.max(100, Math.ceil(Math.max(...G.map(x => x[1])) * 1.12 / 50) * 50), X = g => sol + (W - sol - sag) * (g - bugun + 29) / 29, Y = v => ust + (H - ust - alt) * (1 - v / en);
    const s = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Nişan puanı, son 30 gün: ' + G.map(x => gunAdi(x[0], bugun) + ' ' + x[1]).join(', ') });
    for (const v of [0, en / 2, en]) s.append(sv('line', { x1: sol, x2: W - sag, y1: Y(v), y2: Y(v), stroke: 'rgba(255,255,255,.09)' }), sv('text', { x: sol - 6, y: Y(v) + 4, 'text-anchor': 'end', class: 'eks' }, Math.round(v)));
    s.append(sv('text', { x: sol, y: H - 4, class: 'eks' }, '30 gün önce'), sv('text', { x: W - sag, y: H - 4, 'text-anchor': 'end', class: 'eks' }, 'bugün'));
    const P = G.map(x => [X(x[0]), Y(x[1])]), son = P[P.length - 1]; s.append(sv('path', { d: yol(P), fill: 'none', stroke: RENK, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    s.append(sv('circle', { cx: son[0], cy: son[1], r: 4, fill: RENK, stroke: '#0e1218', 'stroke-width': 2 }), sv('text', { x: son[0] + 8, y: son[1] + 4, class: 'deg' }, G[G.length - 1][1]));
    const cizgi = sv('line', { y1: ust, y2: H - alt, stroke: 'rgba(255,255,255,.35)', visibility: 'hidden' }), nokta = sv('circle', { r: 4, fill: RENK, stroke: '#0e1218', 'stroke-width': 2, visibility: 'hidden' }), ip = el('div', 'tl-ip'); ip.hidden = true; s.append(cizgi, nokta);
    s.addEventListener('pointermove', e => { const r = s.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; let i = 0; P.forEach((p, j) => { if (Math.abs(p[0] - x) < Math.abs(P[i][0] - x)) i = j; }); for (const q of [cizgi, nokta]) q.setAttribute('visibility', 'visible'); cizgi.setAttribute('x1', P[i][0]); cizgi.setAttribute('x2', P[i][0]); nokta.setAttribute('cx', P[i][0]); nokta.setAttribute('cy', P[i][1]); ip.hidden = false; ip.textContent = gunAdi(G[i][0], bugun) + ': ' + G[i][1]; ip.style.left = (P[i][0] / W * 100) + '%'; });
    s.addEventListener('pointerleave', () => { cizgi.setAttribute('visibility', 'hidden'); nokta.setAttribute('visibility', 'hidden'); ip.hidden = true; });
    kutu.append(s, ip); return kutu;
  }

  // Menüdeki bölüm. ac(kod): dersi başlatır ('gunluk': günlük talim); kapali: maç sürerken ya da arkadaş bağlıyken basılamaz.
  function menu(yer, kayit, bugun, kapali, son, ac) {
    const n = T.nisanPuani(kayit), us = T.ustUste(kayit, bugun), calisti = kayit.gun.some(x => x[0] === bugun), zayif = T.zayif(kayit), denendi = T.SIRA.some(k => kayit.kos[k] && kayit.kos[k].length);
    const ust = el('div', 'tl-ust', el('div', 'tl-puan', el('span', '', 'Nişan puanın'), el('b', '', String(n)), el('span', '', us > 1 ? us + ' gündür üst üste' : calisti ? 'bugün çalıştın' : denendi ? 'bugün henüz çalışmadın' : 'altı dersin toplamı')), grafik(kayit.gun, bugun));
    const L = el('div', 'tl-dersler'), dugme = (kod, sinif, ...ic) => { const b = el('button', sinif, ...ic); b.type = 'button'; b.dataset.kod = kod; b.disabled = kapali; b.addEventListener('click', () => ac(kod)); L.append(b); return b; };
    dugme('gunluk', 'gunluk', el('b', '', 'Günlük talim'), el('span', '', 'sekiz ders, yaklaşık 7 dakika'), el('em', '', calisti ? 'Bir tur daha' : 'Başla')).id = 'tl-gunluk';
    T.SIRA.forEach((k, i) => {
      const G = kayit.kos[k] || [], s = G[G.length - 1], b = dugme(k, '', el('b', '', (i + 1) + '. ' + T.DERS[k].ad), el('span', '', T.DERS[k].konu), el('div', 'alt', el('i', '', 'Seviye ' + vir(kayit.sv[k] || T.ILK_SEVIYE) + (s ? ' · ' + s[2] + ' puan' : '')), serit(G, 64, 22)));
      if (denendi && k === zayif) b.append(el('u', '', G.length ? 'en zayıfın' : 'sırada')); b.title = T.DERS[k].anlat;
    });
    yer.replaceChildren(ust, L); if (son) yer.append(el('p', 'tl-son', el('b', '', son.ad + ', ' + son.puan + ' puan: '), son.ogut));
  }

  const hucre = (ad, v) => el('div', '', el('span', '', ad), el('b', '', v));
  function kart(yer, r, b) {   // b: { enIyi, L: dersin geçmişi, sira: '3 / 8' | null, kayitsiz }
    const ok = r.yeniS > r.S ? ' yukari' : r.yeniS < r.S ? ' asagi' : '';
    yer.replaceChildren(
      el('div', 'tk-bas', el('span', '', (b.sira ? 'Günlük talim ' + b.sira + ' · ' : '') + r.ad), el('span', 'tk-sv' + ok, b.kayitsiz ? 'kaydedilmedi' : 'Seviye ' + vir(r.S) + (r.yeniS !== r.S ? ' → ' + vir(r.yeniS) : ''))),
      el('div', 'tk-puan', el('b', '', String(r.puan)), el('span', '', 'puan' + (b.enIyi ? ' · bu derste en iyin' : '')), serit(b.L, 150, 40)),
      el('div', 'tk-sayi', hucre('isabet', '%' + r.isabet), hucre('kafadan', '%' + r.kafa), ...r.m.map(x => hucre(x[0], x[1]))),
      el('p', 'tk-ogut', b.kayitsiz ? 'Hiç ateş etmedin; bu koşu sayılmadı.' : r.ogut), el('p', 'tk-alt', ''));
  }
  function ozet(yer, o) {   // günlük talim bitti. o: { once, simdi, r: [sonuçlar], us }
    const fark = o.simdi - o.once, z = o.r.slice().sort((a, b) => a.beceri - b.beceri)[0], iyi = o.r.slice().sort((a, b) => b.beceri - a.beceri)[0];
    yer.replaceChildren(
      el('div', 'tk-bas', el('span', '', 'Günlük talim bitti'), el('span', 'tk-sv', o.us > 1 ? o.us + ' gündür üst üste' : '')),
      el('div', 'tk-puan', el('b', '', String(o.simdi)), el('span', '', 'nişan puanı' + (o.once > 0 && fark ? ' (' + (fark > 0 ? '+' : '−') + Math.abs(fark) + ')' : ''))),
      el('div', 'tk-liste', ...o.r.map(r => el('div', '', el('span', '', r.ad), el('b', '', String(r.puan)), el('i', '', 'seviye ' + vir(r.yeniS))))),
      el('p', 'tk-ogut', z && iyi && z !== iyi ? 'En iyin ' + iyi.ad + ', en zayıfın ' + z.ad + '. ' + z.ogut : ''), el('p', 'tk-alt', ''));
  }
  kok.TALIM_EKRAN = { menu, kart, ozet };
})(self);
