/* QR della console: lo crea (nella pagina su Google e nell'app, per collegare un dispositivo) e lo legge dalla
   fotocamera (nell'app, con «Inquadra il QR»). Testo in modalità byte (UTF-8). Nessuna libreria: le stesse tabelle
   servono a scrivere e a leggere, con il metodo della norma ISO/IEC 18004.
   Non si incolla su Google: build.py lo mette dentro la pagina della console. Prove: test/check_qr.js.
   Niente template fra apici inversi qui dentro: Google, prima di servire la pagina, toglie i commenti con un lettore
   che non li conosce (vedi pannello.html). */
var QR = (function () {
  'use strict';

  /* ---------- campo GF(256), polinomio 0x11D ---------- */
  var ESP = new Uint8Array(512), LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { ESP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; }
    for (i = 255; i < 512; i++) ESP[i] = ESP[i - 255];
  })();
  function mul(a, b) { return a && b ? ESP[LOG[a] + LOG[b]] : 0; }
  function div(a, b) { return a ? ESP[(LOG[a] + 255 - LOG[b]) % 255] : 0; }
  function pot(a, p) { return p === 0 ? 1 : a ? ESP[(LOG[a] * p) % 255] : 0; }
  function pop(x) { var n = 0; while (x) { n += x & 1; x >>>= 1; } return n; }

  /* ---------- tabelle: per livello di correzione (L, M, Q, H) e versione (1-40) ---------- */
  var LIVELLI = {L: 0, M: 1, Q: 2, H: 3}, BIT_LIVELLO = [1, 0, 3, 2];
  var ECC = [   // codeword di correzione per blocco
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]];
  var BLOCCHI = [   // blocchi di correzione
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]];
  function moduliDati(v) {   // moduli per dati e correzione, senza gli schemi fissi
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  function codewordDati(v, l) { return Math.floor(moduliDati(v) / 8) - ECC[l][v] * BLOCCHI[l][v]; }
  function blocchi(v, l) {   // il blocco i ha lung - ec + (i < corti ? 0 : 1) codeword di dati
    var nb = BLOCCHI[l][v], raw = Math.floor(moduliDati(v) / 8);
    return {nb: nb, ec: ECC[l][v], raw: raw, corti: nb - raw % nb, lung: Math.floor(raw / nb)};
  }
  function posAllineamento(v) {
    if (v === 1) return [];
    var n = Math.floor(v / 7) + 2, lato = v * 4 + 17, passo = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, r = [6];
    for (var p = lato - 7; r.length < n; p -= passo) r.splice(1, 0, p);
    return r;
  }

  /* ---------- schemi fissi, formato e versione ---------- */
  function schema(v) {   // per una versione: quali moduli sono fissi (funz) e il loro colore (scuro)
    var n = v * 4 + 17, scuro = [], funz = [], i, j, dx, dy;
    for (i = 0; i < n; i++) { scuro.push(new Uint8Array(n)); funz.push(new Uint8Array(n)); }
    function metti(x, y, s) { scuro[y][x] = s ? 1 : 0; funz[y][x] = 1; }
    for (i = 0; i < n; i++) { metti(6, i, i % 2 === 0); metti(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) {
      for (dy = -4; dy <= 4; dy++) for (dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), x = c[0] + dx, y = c[1] + dy;
        if (x >= 0 && x < n && y >= 0 && y < n) metti(x, y, d !== 2 && d !== 4);
      }
    });
    var pa = posAllineamento(v), k = pa.length;
    for (i = 0; i < k; i++) for (j = 0; j < k; j++) {
      if (i === 0 && j === 0 || i === 0 && j === k - 1 || i === k - 1 && j === 0) continue;
      for (dy = -2; dy <= 2; dy++) for (dx = -2; dx <= 2; dx++) metti(pa[i] + dx, pa[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    postiFormato(n).forEach(function (copia) { copia.forEach(function (p) { metti(p[0], p[1], 0); }); });
    metti(8, n - 8, 1);   // sempre scuro
    if (v >= 7) postiVersione(n).forEach(function (copia) { copia.forEach(function (p) { metti(p[0], p[1], 0); }); });
    return {n: n, scuro: scuro, funz: funz};
  }
  function postiFormato(n) {   // per ogni bit (dal meno significativo): [x, y] nella prima e nella seconda copia
    var a = [], b = [];
    for (var i = 0; i < 15; i++) {
      a.push(i <= 5 ? [8, i] : i === 6 ? [8, 7] : i === 7 ? [8, 8] : i === 8 ? [7, 8] : [14 - i, 8]);
      b.push(i < 8 ? [n - 1 - i, 8] : [8, n - 15 + i]);
    }
    return [a, b];
  }
  function postiVersione(n) {
    var a = [], b = [];
    for (var i = 0; i < 18; i++) { var p = n - 11 + i % 3, q = Math.floor(i / 3); a.push([p, q]); b.push([q, p]); }
    return [a, b];
  }
  function bitsFormato(l, mk) {
    var d = BIT_LIVELLO[l] << 3 | mk, r = d;
    for (var i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    return (d << 10 | r) ^ 0x5412;
  }
  function bitsVersione(v) {
    var r = v;
    for (var i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
    return v << 12 | r;
  }
  function scrivi(m, posti, bits) { posti.forEach(function (copia) { copia.forEach(function (p, i) { m[p[1]][p[0]] = bits >>> i & 1; }); }); }
  function ordine(n, funz) {   // le posizioni dei dati, a zig-zag a due colonne dal basso a destra: [x0, y0, x1, y1, …]
    var r = [];
    for (var destra = n - 1; destra >= 1; destra -= 2) {
      if (destra === 6) destra = 5;
      for (var vert = 0; vert < n; vert++) for (var j = 0; j < 2; j++) {
        var x = destra - j, y = ((destra + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (!funz[y][x]) r.push(x, y);
      }
    }
    return r;
  }
  var MASCHERE = [
    function (x, y) { return (x + y) % 2 === 0; }, function (x, y) { return y % 2 === 0; },
    function (x) { return x % 3 === 0; }, function (x, y) { return (x + y) % 3 === 0; },
    function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; }, function (x, y) { return x * y % 2 + x * y % 3 === 0; },
    function (x, y) { return (x * y % 2 + x * y % 3) % 2 === 0; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2 === 0; }];

  /* ---------- Reed-Solomon ---------- */
  function divisore(g) {
    var r = [], radice = 1, i, j;
    for (i = 0; i < g - 1; i++) r.push(0);
    r.push(1);
    for (i = 0; i < g; i++) {
      for (j = 0; j < r.length; j++) { r[j] = mul(r[j], radice); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
      radice = mul(radice, 2);
    }
    return r;
  }
  function resto(dati, d) {
    var r = d.map(function () { return 0; });
    dati.forEach(function (b) {
      var f = b ^ r.shift();
      r.push(0);
      d.forEach(function (c, i) { r[i] ^= mul(c, f); });
    });
    return r;
  }
  // corregge sul posto i codeword di un blocco (dati e correzione); false se gli errori sono troppi
  function correggi(c, ec) {
    var N = c.length, S = [], i, j, k, s, nulle = true;
    for (j = 0; j < ec; j++) { s = 0; for (i = 0; i < N; i++) s = mul(s, ESP[j]) ^ c[i]; S.push(s); if (s) nulle = false; }
    if (nulle) return true;
    var C = [1], B = [1], L = 0, m = 1, b = 1;   // Berlekamp-Massey: il polinomio che localizza gli errori
    for (var n = 0; n < ec; n++) {
      var d = S[n];
      for (i = 1; i <= L; i++) d ^= mul(C[i] || 0, S[n - i]);
      if (d === 0) { m++; continue; }
      var f = div(d, b), T = C.slice();
      while (C.length < B.length + m) C.push(0);
      for (i = 0; i < B.length; i++) C[i + m] ^= mul(f, B[i]);
      if (2 * L <= n) { L = n + 1 - L; B = T; b = d; m = 1; } else m++;
    }
    if (2 * L > ec) return false;
    var pos = [];   // Chien: le posizioni sbagliate
    for (i = 0; i < N; i++) {
      var xi = ESP[(255 - (N - 1 - i) % 255) % 255], v = 0;
      for (k = C.length - 1; k >= 0; k--) v = mul(v, xi) ^ C[k];
      if (v === 0) pos.push(i);
    }
    if (pos.length !== L) return false;
    var Om = [];   // Forney: quanto vale ogni errore
    for (i = 0; i < ec; i++) { v = 0; for (k = 0; k <= i && k < C.length; k++) v ^= mul(C[k], S[i - k]); Om.push(v); }
    for (j = 0; j < pos.length; j++) {
      var e = (N - 1 - pos[j]) % 255, X = ESP[e], Xi = ESP[(255 - e) % 255], om = 0, dl = 0;
      for (k = Om.length - 1; k >= 0; k--) om = mul(om, Xi) ^ Om[k];
      for (k = 1; k < C.length; k += 2) dl ^= mul(C[k], pot(Xi, k - 1));
      if (!dl) return false;
      c[pos[j]] ^= mul(X, div(om, dl));
    }
    for (j = 0; j < ec; j++) { s = 0; for (i = 0; i < N; i++) s = mul(s, ESP[j]) ^ c[i]; if (s) return false; }
    return true;
  }

  /* ---------- creare ---------- */
  function utf8(s) { return Array.prototype.slice.call(new TextEncoder().encode(String(s))); }
  function penalita(m, n) {   // le quattro regole della norma, per scegliere la maschera
    var p = 0, scuri = 0, x, y, k;
    var P1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], P2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    function at(xx, yy) { return xx < 0 || yy < 0 || xx >= n || yy >= n ? 0 : m[yy][xx]; }
    for (var dir = 0; dir < 2; dir++) for (var a = 0; a < n; a++) {
      var corsa = 0, prima = -1;
      for (var c = 0; c < n; c++) {
        var col = dir ? m[c][a] : m[a][c];
        if (col === prima) corsa++; else { if (corsa >= 5) p += corsa - 2; corsa = 1; prima = col; }
        var ok1 = true, ok2 = true;
        for (k = 0; k < 11 && (ok1 || ok2); k++) {
          var val = dir ? at(a, c + k) : at(c + k, a);
          if (val !== P1[k]) ok1 = false;
          if (val !== P2[k]) ok2 = false;
        }
        if (ok1) p += 40;
        if (ok2) p += 40;
      }
      if (corsa >= 5) p += corsa - 2;
    }
    for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { var q = m[y][x]; if (q === m[y][x + 1] && q === m[y + 1][x] && q === m[y + 1][x + 1]) p += 3; }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) scuri += m[y][x];
    var tot = n * n;
    return p + (Math.ceil(Math.abs(scuri * 20 - tot * 10) / tot) - 1) * 10;
  }
  // il QR di un testo: {n, v, m} con m[y][x] = 1 per i moduli scuri (per le prove: versione e maschera imposte)
  function crea(testo, livello, opz) {
    opz = opz || {};
    var l = LIVELLI[livello || 'M'], byte = utf8(testo), v, i, j;
    for (v = opz.versione || 1; v <= 40; v++) if (4 + (v < 10 ? 8 : 16) + byte.length * 8 <= codewordDati(v, l) * 8) break;
    if (v > 40) throw new Error('Testo troppo lungo per un QR.');
    var bits = [];
    function metti(val, n) { for (var k = n - 1; k >= 0; k--) bits.push(val >>> k & 1); }
    metti(4, 4); metti(byte.length, v < 10 ? 8 : 16);
    byte.forEach(function (b) { metti(b, 8); });
    var cap = codewordDati(v, l) * 8;
    metti(0, Math.min(4, cap - bits.length));
    metti(0, (8 - bits.length % 8) % 8);
    var dati = [];
    for (i = 0; i < bits.length; i += 8) { var b = 0; for (j = 0; j < 8; j++) b = b << 1 | bits[i + j]; dati.push(b); }
    for (var pad = 0xEC; dati.length < cap / 8; pad ^= 0xEC ^ 0x11) dati.push(pad);
    // correzione e intreccio dei blocchi
    var bl = blocchi(v, l), div = divisore(bl.ec), parti = [], tutto = [];
    for (i = 0, j = 0; i < bl.nb; i++) {
      var d = dati.slice(j, j + bl.lung - bl.ec + (i < bl.corti ? 0 : 1));
      j += d.length;
      var e = resto(d, div);
      if (i < bl.corti) d.push(0);
      parti.push(d.concat(e));
    }
    for (i = 0; i < parti[0].length; i++) parti.forEach(function (p, k) { if (i !== bl.lung - bl.ec || k >= bl.corti) tutto.push(p[i]); });
    var s = schema(v), n = s.n, ord = ordine(n, s.funz), base = s.scuro.map(function (r) { return r.slice(); });
    for (i = 0, j = 0; j < ord.length; j += 2, i++) base[ord[j + 1]][ord[j]] = i < tutto.length * 8 ? tutto[i >>> 3] >>> (7 - (i & 7)) & 1 : 0;
    var meglio = null;
    for (var mk = 0; mk < 8; mk++) {
      if (opz.maschera != null && mk !== opz.maschera) continue;
      var m = base.map(function (r) { return r.slice(); }), f = MASCHERE[mk];
      for (j = 0; j < ord.length; j += 2) if (f(ord[j], ord[j + 1])) m[ord[j + 1]][ord[j]] ^= 1;
      scrivi(m, postiFormato(n), bitsFormato(l, mk));
      if (v >= 7) scrivi(m, postiVersione(n), bitsVersione(v));
      var pe = penalita(m, n);
      if (!meglio || pe < meglio.p) meglio = {p: pe, m: m, mk: mk};
    }
    return {n: n, v: v, m: meglio.m, maschera: meglio.mk};
  }
  // come SVG, con il margine bianco di quattro moduli che serve per leggerlo
  function svg(testo, opz) {
    opz = opz || {};
    var q = crea(testo, opz.livello), b = 4, N = q.n + 2 * b, d = '';
    for (var y = 0; y < q.n; y++) for (var x = 0; x < q.n;) {
      if (!q.m[y][x]) { x++; continue; }
      var k = x;
      while (k < q.n && q.m[y][k]) k++;
      d += 'M' + (x + b) + ' ' + (y + b) + 'h' + (k - x) + 'v1h' + (x - k) + 'z';
      x = k;
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + N + ' ' + N + '" shape-rendering="crispEdges" focusable="false"' +
      (opz.titolo ? ' role="img" aria-label="' + String(opz.titolo).replace(/[&<>"]/g, '') + '"' : ' aria-hidden="true"') +
      '><rect width="' + N + '" height="' + N + '" fill="#fff"/><path fill="#000" d="' + d + '"/></svg>';
  }

  /* ---------- leggere ---------- */
  function grigio(px, w, h) {   // RGBA (ImageData) o già in grigi
    if (px.length === w * h) return px;
    var g = new Uint8Array(w * h);
    for (var i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
    return g;
  }
  // bianco e nero con una soglia locale (Bradley): scuro un punto più scuro della media dei vicini
  function binarizza(g, w, h) {
    var W = w + 1, I = new Float64Array(W * (h + 1)), x, y;
    for (y = 0; y < h; y++) { var s = 0; for (x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + s; } }
    var r = Math.max(6, Math.round(Math.min(w, h) / 14)), out = new Uint8Array(w * h);
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (x = 0; x < w; x++) {
        var x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        var somma = I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0];
        out[y * w + x] = g[y * w + x] * (x1 - x0) * (y1 - y0) * 100 < somma * 88 ? 1 : 0;
      }
    }
    return out;
  }
  // i tre mirini: righe con scuro, chiaro, scuro, chiaro, scuro in proporzione 1:1:3:1:1, confermate in verticale
  function cercaMirini(bn, w, h) {
    var centri = [];
    function nero(x, y) { return bn[y * w + x] === 1; }
    function croce(s) {
      var t = s[0] + s[1] + s[2] + s[3] + s[4];
      if (t < 7) return false;
      var m = t / 7, v = m / 2;
      return Math.abs(m - s[0]) < v && Math.abs(m - s[1]) < v && Math.abs(3 * m - s[2]) < 3 * v && Math.abs(m - s[3]) < v && Math.abs(m - s[4]) < v;
    }
    function daFine(s, fine) { return fine - s[4] - s[3] - s[2] / 2; }
    function conferma(lungo, fisso, cent, max, tot, vert) {   // conta le corse lungo una colonna (vert) o una riga
      var s = [0, 0, 0, 0, 0], lim = vert ? h : w, i = cent;
      function n(k) { return vert ? nero(fisso, k) : nero(k, fisso); }
      while (i >= 0 && n(i)) { s[2]++; i--; }
      if (i < 0) return NaN;
      while (i >= 0 && !n(i) && s[1] <= max) { s[1]++; i--; }
      if (i < 0 || s[1] > max) return NaN;
      while (i >= 0 && n(i) && s[0] <= max) { s[0]++; i--; }
      if (s[0] > max) return NaN;
      i = cent + 1;
      while (i < lim && n(i)) { s[2]++; i++; }
      if (i === lim) return NaN;
      while (i < lim && !n(i) && s[3] < max) { s[3]++; i++; }
      if (i === lim || s[3] >= max) return NaN;
      while (i < lim && n(i) && s[4] < max) { s[4]++; i++; }
      if (s[4] >= max) return NaN;
      var t = s[0] + s[1] + s[2] + s[3] + s[4];
      if (5 * Math.abs(t - tot) >= 2 * tot) return NaN;
      return croce(s) ? daFine(s, i) : NaN;
    }
    function possibile(s, y, x) {
      var tot = s[0] + s[1] + s[2] + s[3] + s[4], cx = daFine(s, x);
      var cy = conferma(0, Math.floor(cx), y, s[2], tot, true);
      if (isNaN(cy)) return false;
      cx = conferma(0, Math.floor(cy), Math.floor(cx), s[2], tot, false);
      if (isNaN(cx)) return false;
      var mod = tot / 7;
      for (var i = 0; i < centri.length; i++) {
        var c = centri[i];
        if (Math.abs(cy - c.y) <= mod && Math.abs(cx - c.x) <= mod && (Math.abs(mod - c.mod) <= 1 || Math.abs(mod - c.mod) <= c.mod)) {
          var k = c.n + 1;
          c.x = (c.n * c.x + cx) / k; c.y = (c.n * c.y + cy) / k; c.mod = (c.n * c.mod + mod) / k; c.n = k;
          return true;
        }
      }
      centri.push({x: cx, y: cy, mod: mod, n: 1});
      return true;
    }
    var passo = Math.max(1, Math.floor(h / 360));
    for (var y = passo - 1; y < h; y += passo) {
      var s = [0, 0, 0, 0, 0], st = 0;
      for (var x = 0; x < w; x++) {
        if (nero(x, y)) { if (st & 1) st++; s[st]++; }
        else if (!(st & 1)) {
          if (st === 4) {
            if (croce(s) && possibile(s, y, x)) { s = [0, 0, 0, 0, 0]; st = 0; }
            else { s = [s[2], s[3], s[4], 1, 0]; st = 3; }
          } else s[++st]++;
        } else s[st]++;
      }
      if (croce(s)) possibile(s, y, w);
    }
    return centri;
  }
  function d2(a, b) { var x = a.x - b.x, y = a.y - b.y; return x * x + y * y; }
  // le terne più probabili: tre mirini simili ai vertici di un triangolo rettangolo isoscele
  function terne(c) {
    var buoni = c.filter(function (p) { return p.n >= 2; }), L = (buoni.length >= 3 ? buoni : c).slice().sort(function (a, b) { return b.n - a.n; }).slice(0, 12), r = [];
    for (var i = 0; i < L.length; i++) for (var j = i + 1; j < L.length; j++) for (var k = j + 1; k < L.length; k++) {
      var t = [L[i], L[j], L[k]], mods = t.map(function (p) { return p.mod; }), mx = Math.max.apply(null, mods), mn = Math.min.apply(null, mods);
      if (mx > mn * 1.5) continue;
      var d = [d2(t[0], t[1]), d2(t[1], t[2]), d2(t[0], t[2])].sort(function (a, b) { return a - b; });
      if (Math.sqrt(d[0]) < 10 * mn) continue;   // fra due mirini ci sono almeno 14 moduli
      r.push({s: Math.abs(d[0] - d[1]) / d[1] + Math.abs(d[2] - d[0] - d[1]) / d[2] + (mx - mn) / mn / 2, t: t});
    }
    return r.sort(function (a, b) { return a.s - b.s; }).slice(0, 6).map(function (x) { return x.t; });
  }
  function ordina(t) {   // in alto a sinistra quello opposto al lato più lungo; poi in senso orario
    var ab = d2(t[0], t[1]), bc = d2(t[1], t[2]), ac = d2(t[0], t[2]), tl, p, q;
    if (bc >= ab && bc >= ac) { tl = t[0]; p = t[1]; q = t[2]; }
    else if (ac >= ab && ac >= bc) { tl = t[1]; p = t[0]; q = t[2]; }
    else { tl = t[2]; p = t[0]; q = t[1]; }
    if ((p.x - tl.x) * (q.y - tl.y) - (p.y - tl.y) * (q.x - tl.x) < 0) { var z = p; p = q; q = z; }
    return {tl: tl, tr: p, bl: q};
  }
  // il segno di allineamento in basso a destra (5 x 5 moduli: scuro, chiaro, scuro al centro), cercato nella griglia dei
  // moduli che danno i tre mirini: spostando la griglia di qualche modulo, dove il disegno combacia meglio
  function cercaAllineamento(bn, w, h, H0, n) {
    var c = n - 6.5, meglio = null;
    for (var dv = -4; dv <= 4; dv += 0.25) for (var du = -4; du <= 4; du += 0.25) {
      var s = 0;
      for (var y = -2; y <= 2; y++) for (var x = -2; x <= 2; x++) {
        var p = H0(c + du + x, c + dv + y), px = Math.round(p[0]), py = Math.round(p[1]);
        if ((px >= 0 && py >= 0 && px < w && py < h ? bn[py * w + px] : 0) === (Math.max(Math.abs(x), Math.abs(y)) !== 1 ? 1 : 0)) s++;
      }
      var d = du * du + dv * dv;
      if (!meglio || s > meglio.s || s === meglio.s && d < meglio.d) meglio = {s: s, d: d, du: du, dv: dv};
    }
    if (meglio.s < 22) return null;
    var q = H0(c + meglio.du, c + meglio.dv);
    return {x: q[0], y: q[1]};
  }
  function omografia(src, dst) {   // da quattro coppie di punti: la prospettiva che porta i moduli sull'immagine
    var A = [], B = [], i, c, r, k;
    for (i = 0; i < 4; i++) {
      var x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1];
      A.push([x, y, 1, 0, 0, 0, -x * u, -y * u]); B.push(u);
      A.push([0, 0, 0, x, y, 1, -x * v, -y * v]); B.push(v);
    }
    for (c = 0; c < 8; c++) {
      var p = c;
      for (r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      var t = A[c]; A[c] = A[p]; A[p] = t; t = B[c]; B[c] = B[p]; B[p] = t;
      if (Math.abs(A[c][c]) < 1e-12) return null;
      for (r = 0; r < 8; r++) if (r !== c) { var f = A[r][c] / A[c][c]; for (k = c; k < 8; k++) A[r][k] -= f * A[c][k]; B[r] -= f * B[c]; }
    }
    var H = B.map(function (b, j) { return b / A[j][j]; });
    return function (x, y) { var d = H[6] * x + H[7] * y + 1; return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d]; };
  }
  function testo(dati, v) {   // i segmenti: byte, alfanumerico, numerico (ECI saltato: si legge in UTF-8)
    var p = 0, tot = dati.length * 8, out = [], ALFA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:', fuori = false;
    function bit(n) { var r = 0; for (var i = 0; i < n; i++) { if (p >= tot) { fuori = true; return 0; } r = r << 1 | (dati[p >>> 3] >>> (7 - (p & 7)) & 1); p++; } return r; }
    function cifre(x, n) { var s = String(x); while (s.length < n) s = '0' + s; for (var i = 0; i < n; i++) out.push(s.charCodeAt(i)); }
    while (p + 4 <= tot) {
      var modo = bit(4), n, i, x;
      if (modo === 0) break;
      if (modo === 4) { n = bit(v < 10 ? 8 : 16); for (i = 0; i < n && !fuori; i++) out.push(bit(8)); }
      else if (modo === 2) {
        n = bit(v < 10 ? 9 : v < 27 ? 11 : 13);
        for (; n >= 2 && !fuori; n -= 2) { x = bit(11); if (x >= 2025) return null; out.push(ALFA.charCodeAt(Math.floor(x / 45)), ALFA.charCodeAt(x % 45)); }
        if (n === 1) { x = bit(6); if (x >= 45) return null; out.push(ALFA.charCodeAt(x)); }
      } else if (modo === 1) {
        n = bit(v < 10 ? 10 : v < 27 ? 12 : 14);
        for (; n >= 3 && !fuori; n -= 3) { x = bit(10); if (x > 999) return null; cifre(x, 3); }
        if (n === 2) { x = bit(7); if (x > 99) return null; cifre(x, 2); } else if (n === 1) { x = bit(4); if (x > 9) return null; cifre(x, 1); }
      } else if (modo === 7) { x = bit(8); if ((x & 0xC0) === 0x80) bit(8); else if ((x & 0xE0) === 0xC0) bit(16); }
      else return null;
      if (fuori) return null;
    }
    return new TextDecoder('utf-8').decode(new Uint8Array(out));
  }
  // dalla matrice dei moduli (m[y][x], 1 = scuro) al testo, correggendo gli errori; null se non è un QR leggibile
  function decodifica(m, n) {
    var fmt = {dist: 99}, i, j, b;
    postiFormato(n).forEach(function (copia) {
      var x = 0;
      copia.forEach(function (p, k) { if (m[p[1]][p[0]]) x |= 1 << k; });
      for (var l = 0; l < 4; l++) for (var mk = 0; mk < 8; mk++) { var d = pop(x ^ bitsFormato(l, mk)); if (d < fmt.dist) fmt = {dist: d, l: l, mk: mk}; }
    });
    if (fmt.dist > 3) return null;
    var v = (n - 17) / 4;
    if (v >= 7) {
      var ver = {dist: 99};
      postiVersione(n).forEach(function (copia) {
        var x = 0;
        copia.forEach(function (p, k) { if (m[p[1]][p[0]]) x |= 1 << k; });
        for (var k = 7; k <= 40; k++) { var d = pop(x ^ bitsVersione(k)); if (d < ver.dist) ver = {dist: d, v: k}; }
      });
      if (ver.dist <= 3 && ver.v !== v) return null;   // la dimensione stimata è sbagliata
    }
    var s = schema(v), ord = ordine(n, s.funz), f = MASCHERE[fmt.mk], bl = blocchi(v, fmt.l), cw = new Array(bl.raw);
    for (i = 0; i < bl.raw; i++) cw[i] = 0;
    for (i = 0, j = 0; i < bl.raw * 8; i++, j += 2) {
      var x = ord[j], y = ord[j + 1];
      cw[i >>> 3] |= (m[y][x] ^ (f(x, y) ? 1 : 0)) << (7 - (i & 7));
    }
    var pieni = [], k = 0;
    for (j = 0; j < bl.nb; j++) pieni.push(new Array(bl.lung + 1));
    for (i = 0; i <= bl.lung; i++) for (j = 0; j < bl.nb; j++) { if (i === bl.lung - bl.ec && j < bl.corti) continue; pieni[j][i] = cw[k++]; }
    var dati = [];
    for (j = 0; j < bl.nb; j++) {
      b = pieni[j];
      if (j < bl.corti) b = b.slice(0, bl.lung - bl.ec).concat(b.slice(bl.lung - bl.ec + 1));
      if (!correggi(b, bl.ec)) return null;
      for (i = 0; i < b.length - bl.ec; i++) dati.push(b[i]);
    }
    return testo(dati, v);
  }
  // un modulo misurato lungo la retta da p verso q: dal centro del mirino al suo bordo esterno, nei due versi, sono
  // 7 moduli. Con il QR ruotato è più giusto della misura in orizzontale, che si allunga.
  function moduloVerso(bn, w, h, p, q) {
    var dx = q.x - p.x, dy = q.y - p.y, L = Math.sqrt(dx * dx + dy * dy);
    dx /= L; dy /= L;
    function bordo(sx, sy) {   // scuro (il centro), chiaro, scuro, e il primo chiaro dopo
      for (var t = 0, st = 0; t < 8 * p.mod; t += 0.5) {
        var x = Math.round(p.x + sx * t), y = Math.round(p.y + sy * t);
        if (x < 0 || y < 0 || x >= w || y >= h) return NaN;
        var nero = bn[y * w + x] === 1;
        if (st === 0 && !nero) st = 1; else if (st === 1 && nero) st = 2; else if (st === 2 && !nero) return t;
      }
      return NaN;
    }
    var a = bordo(dx, dy), b = bordo(-dx, -dy);
    return a + b > 0 ? (a + b) / 7 : NaN;
  }
  function media(l, riserva) { l = l.filter(function (x) { return x > 0; }); return l.length ? l.reduce(function (a, b) { return a + b; }) / l.length : riserva; }
  var PUNTI = [[0, 0], [-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]];
  function prova(bn, w, h, o) {   // con tre mirini in ordine: le dimensioni vicine alla stima, finché una si legge
    var m0 = (o.tl.mod + o.tr.mod + o.bl.mod) / 3;
    var mTR = media([moduloVerso(bn, w, h, o.tl, o.tr), moduloVerso(bn, w, h, o.tr, o.tl)], m0), mBL = media([moduloVerso(bn, w, h, o.tl, o.bl), moduloVerso(bn, w, h, o.bl, o.tl)], m0);
    var mod = (mTR + mBL) / 2, stima = (Math.sqrt(d2(o.tl, o.tr)) / mTR + Math.sqrt(d2(o.tl, o.bl)) / mBL) / 2 + 7, dims = [];
    for (var n = 21; n <= 177; n += 4) dims.push(n);
    dims.sort(function (a, b) { return Math.abs(a - stima) - Math.abs(b - stima); });
    for (var t = 0; t < 3; t++) {
      n = dims[t];
      if (Math.abs(n - stima) > 8) break;
      var brx = o.tr.x - o.tl.x + o.bl.x, bry = o.tr.y - o.tl.y + o.bl.y, al = null;
      if (n >= 25) {
        var H0 = omografia([[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5], [n - 3.5, n - 3.5]], [[o.tl.x, o.tl.y], [o.tr.x, o.tr.y], [o.bl.x, o.bl.y], [brx, bry]]);
        if (H0) al = cercaAllineamento(bn, w, h, H0, n);
      }
      var tentativi = al ? [[[n - 6.5, n - 6.5], [al.x, al.y]], [[n - 3.5, n - 3.5], [brx, bry]]] : [[[n - 3.5, n - 3.5], [brx, bry]]];
      for (var a = 0; a < tentativi.length; a++) {
        var H = omografia([[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5], tentativi[a][0]], [[o.tl.x, o.tl.y], [o.tr.x, o.tr.y], [o.bl.x, o.bl.y], tentativi[a][1]]);
        if (!H) continue;
        var m = [];
        for (var y = 0; y < n; y++) {
          var riga = new Uint8Array(n);
          for (var x = 0; x < n; x++) {   // cinque punti nel modulo: vince la maggioranza
            var voti = 0;
            for (var q = 0; q < 5; q++) {
              var p = H(x + 0.5 + PUNTI[q][0], y + 0.5 + PUNTI[q][1]), px = Math.round(p[0]), py = Math.round(p[1]);
              if (px >= 0 && py >= 0 && px < w && py < h && bn[py * w + px]) voti++;
            }
            riga[x] = voti >= 3 ? 1 : 0;
          }
          m.push(riga);
        }
        var r = decodifica(m, n);
        if (r != null) return r;
      }
    }
    return null;
  }
  // il testo di un QR in un'immagine (RGBA come ImageData, o in grigi), o null
  function leggi(px, w, h) {
    var bn = binarizza(grigio(px, w, h), w, h), c = cercaMirini(bn, w, h);
    if (c.length < 3) return null;
    var T = terne(c);
    for (var i = 0; i < T.length; i++) { var r = prova(bn, w, h, ordina(T[i])); if (r != null) return r; }
    return null;
  }

  return {crea: crea, svg: svg, leggi: leggi, decodifica: decodifica, correggi: correggi, _: {schema: schema, ordine: ordine, moduliDati: moduliDati, blocchi: blocchi, divisore: divisore, resto: resto, codewordDati: codewordDati, grigio: grigio, binarizza: binarizza, cercaMirini: cercaMirini, terne: terne, ordina: ordina, prova: prova, cercaAllineamento: cercaAllineamento, omografia: omografia, PUNTI: PUNTI, moduloVerso: moduloVerso, media: media}};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = QR;
