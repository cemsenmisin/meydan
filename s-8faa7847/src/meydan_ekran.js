// Meydan: er meydanının ekranları. Menüde rakip sayfası, sonuç, dolap; oyunda madalya, söz, tanıtım, küçük skor tablosu, basamaklar, ölüm yazısı. Yalnız DOM; kararlar oyun.js ve kariyer.js'tedir.
(function (kok) {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (ad, sinif, yazi) => { const e = document.createElement(ad); if (sinif) e.className = sinif; if (yazi !== undefined && yazi !== null) e.textContent = yazi; return e; };
  const ekle = (k, ...L) => { for (const x of L) if (x) k.appendChild(x); return k; };
  const yildizlar = (y, yeni) => { const d = el('span', 'yz'); for (let i = 0; i < 3; i++) d.appendChild(el('i', ((y >> i) & 1 ? 'dolu' : '') + (yeni && (yeni >> i) & 1 ? ' yeni' : ''), '★')); return d; };
  const ARENA = { harman: 'Harman', carsi: 'Çarşı', burc: 'Burç', han: 'Han', dam: 'Dam' }, resim = (yol, sinif) => { const i = el('img', sinif); i.src = (window.MEYDAN_KOK || 'varlik/') + yol; i.alt = ''; i.draggable = false; i.addEventListener('error', () => { i.style.visibility = 'hidden'; }); return i; };
  const macYazi = r => { const d = r.mac.duzenK && r.mac.duzenK[0] ? r.mac.duzenK[0] : r.mac.duzen; return ARENA[r.arena] + ' · ' + ({ tufek: 'tüfekle', tabanca: 'tabanca ve bıçakla', karisik: 'her tur başka silahla' })[d] + ' · ilk ' + r.mac.hedef + ' turu alan kazanır' + (r.mac.bomba ? ' · bombalı' : ''); };

  // ---- Er Meydanı sayfası: seçili rakip ya da az önceki maçın sonucu ----
  function er(kutu, K, k, v) {   // v: { secili, sonuc, sec(kod) }
    const r = K.bul(v.secili), acik = K.acikMi(k, r.no), y = k.yildiz[r.kod] || 0; kutu.textContent = '';
    if (v.sonuc) return erSonuc(kutu, K, k, v.sonuc);
    ekle(kutu, el('div', 'er-ust', (r.no + 1) + '. rakip · ' + K.BOY[r.boy] + ' boyu'), el('h2', 'er-ad', r.ad));
    const mani = el('p', 'er-mani'); ekle(mani, el('span', '', r.mani[0]), el('span', '', r.mani[1])); ekle(kutu, mani, el('p', 'er-tanit', r.tanit));
    const kaybetti = !K.yendi(k, r.no) && (k.yenik[r.kod] || 0) > 0; if (acik && kaybetti) { const p = el('p', 'er-ipucu'); ekle(p, el('b', '', 'Cazgırın öğüdü: '), document.createTextNode(r.ipucu)); kutu.appendChild(p); }
    kutu.appendChild(el('p', 'er-mac', macYazi(r)));
    const L = el('ul', 'er-is'); K.yildizYazi(r).forEach((yazi, i) => { const li = el('li', (y >> i) & 1 ? 'dolu' : ''); ekle(li, el('i', '', '★'), el('span', '', yazi)); L.appendChild(li); }); kutu.appendChild(L);
    if (!acik) kutu.appendChild(el('p', 'er-kilit', 'Önce ' + K.LISTE[r.no - 1].ad + ' yenilecek.'));
  }
  function erSonuc(kutu, K, k, s) {   // s: { r, kazandi, skor, son: KARIYER.macSonu, ist }
    const r = s.r; ekle(kutu, el('div', 'er-ust ' + (s.kazandi ? 'iyi' : 'kotu'), s.kazandi ? 'Meydan senin' : 'Bu sefer olmadı'), el('h2', 'er-ad', r.ad + (s.kazandi ? ' yenildi' : ' kazandı')));
    const b = el('div', 'er-skor'); ekle(b, el('b', '', s.skor[0] + ' : ' + s.skor[1]), yildizlar(s.son.yildiz, s.son.yeni)); ekle(kutu, b, el('p', 'er-soz', '“' + (s.kazandi ? r.yenildi : r.yendi) + '”'));
    if (s.son.unvan) kutu.appendChild(el('p', 'er-unvan', s.son.unvan === 'Başpehlivan' ? 'Altın Kemer senin. Artık Başpehlivan’sın!' : 'Yeni boyun: ' + s.son.unvan));
    for (const kod of s.son.kaplama) kutu.appendChild(odul(K, kod));
    if (!s.kazandi) { const p = el('p', 'er-ipucu'); ekle(p, el('b', '', 'Cazgırın öğüdü: '), document.createTextNode(r.ipucu)); kutu.appendChild(p); }
    const L = el('ul', 'er-is'); K.yildizYazi(r).forEach((yazi, i) => { const li = el('li', (s.son.yildiz >> i) & 1 ? 'dolu' : ''); ekle(li, el('i', '', '★'), el('span', '', yazi)); L.appendChild(li); }); kutu.appendChild(L);
    kutu.appendChild(el('p', 'er-mac', sayilar(s.ist)));
  }
  const yuzde = (a, b) => (b ? Math.round(100 * a / b) : 0), sayilar = t => 'İsabet %' + yuzde(t.isabet, t.atis) + ' · kafadan %' + yuzde(t.kafa, t.isabet) + ' · verdiğin hasar ' + Math.round(t.hasar);
  function odul(K, kod) { const q = K.KAPLAMA.find(x => x.kod === kod), d = el('div', 'odul'), y = el('div'); ekle(y, el('b', '', 'Yeni kaplama: ' + q.ad), el('span', '', q.el + '. Dolap’tan tak.')); return ekle(d, resim('kaplama/' + kod + '.webp'), y); }
  function sira(kutu, K, k, v) {   // on rakibin küçük resimleri
    kutu.textContent = '';
    for (const r of K.LISTE) { const acik = K.acikMi(k, r.no), b = el('button', acik ? '' : 'kapali'); b.type = 'button'; b.setAttribute('aria-pressed', String(r.kod === v.secili)); b.setAttribute('aria-label', r.ad + (acik ? '' : ' (kilitli)')); b.dataset.kod = r.kod; ekle(b, resim('rakip/' + r.kod + '.webp'), el('span', '', r.ad), yildizlar(k.yildiz[r.kod] || 0)); b.addEventListener('click', () => v.sec(r.kod)); kutu.appendChild(b); }
  }

  // ---- Dolap: kelebek kaplamaları ----
  function dolap(kutu, K, k, ek, sec) {
    kutu.textContent = '';
    for (const q of K.KAPLAMA) {
      const acik = k.acik.includes(q.kod), [n, h] = q.say(k, ek), b = el('button', 'kap' + (acik ? '' : ' kapali') + (acik && !k.goruldu.includes(q.kod) ? ' yeni' : '')); b.type = 'button'; b.dataset.kod = q.kod; b.setAttribute('aria-pressed', String(k.kaplama === q.kod)); b.setAttribute('aria-disabled', String(!acik));
      ekle(b, resim('kaplama/' + q.kod + '.webp'), el('b', '', q.ad), el('span', '', acik ? q.el : q.is)); if (!acik) { const c = el('i', 'cubuk'), d = el('i'); d.style.width = Math.round(100 * n / h) + '%'; c.appendChild(d); ekle(b, c, h > 1 ? el('em', '', n + ' / ' + h) : null); }
      b.addEventListener('click', () => sec(q.kod, acik)); kutu.appendChild(b);
    }
  }

  // ---- serbest kiplerin sonucu ----
  function kipSonuc(kutu, K, s) {   // s: { baslik, iyi, alt, satir: [[ad, sayı, benMi]], ist, kaplama }
    kutu.className = s.iyi ? 'kazandi' : 'kaybetti'; kutu.textContent = ''; ekle(kutu, el('b', '', s.baslik), el('span', '', s.alt));
    if (s.satir) { const t = el('div', 'ks'); s.satir.forEach(([ad, n, ben], i) => { const d = el('div', ben ? 'ben' : ''); ekle(d, el('span', '', (i + 1) + '. ' + ad), el('b', '', n)); t.appendChild(d); }); kutu.appendChild(t); }
    if (s.ist) kutu.appendChild(el('span', '', sayilar(s.ist))); for (const kod of s.kaplama || []) kutu.appendChild(odul(K, kod));
  }

  // ---- oyun içi ----
  let mZ = 0, sZ = 0;
  function madalya(L) {   // en önemli iki madalya; büyük olan önce gelir
    if (!L) { clearTimeout(mZ); $('madalya').textContent = ''; return; } if (!L.length) return; const k = $('madalya'), M = L.slice().sort((a, b) => b.buyuk - a.buyuk).slice(0, 2); k.textContent = ''; for (const x of M) k.appendChild(el('div', x.buyuk ? 'buyuk' : '', x.ad)); clearTimeout(mZ); mZ = setTimeout(() => { k.textContent = ''; }, 1700);
  }
  function soz(ad, yazi, sure) { const k = $('soz'); k.textContent = ''; ekle(k, el('b', '', ad), el('span', '', yazi)); k.hidden = false; clearTimeout(sZ); sZ = setTimeout(() => { k.hidden = true; }, sure || 2600); }
  function tanitim(r, K, soz_) {   // ilk turun bekleyişinde: cazgır rakibi meydana çağırır
    const k = $('tanitim'); k.textContent = ''; if (!r) { k.hidden = true; return; } ekle(k, el('div', 'er-ust', (r.no + 1) + '. rakip · ' + K.BOY[r.boy] + ' boyu'), el('b', '', r.ad), el('p', '', r.mani[0]), el('p', '', r.mani[1]), soz_ ? el('i', '', '“' + soz_ + '”') : null); k.hidden = false;
  }
  let tY = '';
  function tablo(L) { const y = JSON.stringify(L); if (y === tY) return; tY = y; const k = $('tablo'); k.textContent = ''; k.hidden = !L.length; for (const x of L) { const d = el('div', x.ben ? 'ben' : x.olu ? 'olu' : ''); ekle(d, el('span', '', x.ad), x.not ? el('i', '', x.not) : null, el('b', '', x.n)); k.appendChild(d); } }
  let bY = '';
  function basamak(L, no, adet) {   // L: basamakların adı; no: benim basamağım; adet: o basamakta indirdiğim
    const y = L ? no + ':' + adet : ''; if (y === bY) return; bY = y; const k = $('basamak'); k.hidden = !L; if (!L) return; k.textContent = ''; L.forEach((q, i) => { const d = el('div', i < no ? 'bitti' : i === no ? 'simdi' : ''); d.appendChild(el('span', '', q.ad)); if (q.adet > 1) { const n = el('i'); for (let j = 0; j < q.adet; j++) n.appendChild(el('u', i < no || (i === no && j < adet) ? 'dolu' : '')); d.appendChild(n); } k.appendChild(d); });
  }
  function olum(v) { const k = $('olum'); if (!v) { k.hidden = true; return; } k.textContent = ''; ekle(k, el('b', '', v.ad + ' indirdi'), el('span', '', v.silah), v.soz ? el('i', '', '“' + v.soz + '”') : null); k.hidden = false; }
  function sifirla() { clearTimeout(mZ); clearTimeout(sZ); $('madalya').textContent = ''; $('soz').hidden = $('tanitim').hidden = $('olum').hidden = true; tY = bY = '-'; tablo([]); basamak(null); }
  kok.MEYDAN_EKRAN = { er, sira, dolap, kipSonuc, madalya, soz, tanitim, tablo, basamak, olum, sifirla };
})(window);
