// Il QR della console (apps-script/qr.js): crea e legge. Uso: node test/check_qr.js
// Le due matrici di riferimento vengono dall'encoder di OpenCV (versione 2 e 7, livello M, modalità byte): qr.js deve
// scrivere gli stessi moduli con la stessa maschera e saperle leggere. La prova completa con OpenCV, se c'è, è
// test/check_qr_opencv.py.
const QR = require('../apps-script/qr.js'), _ = QR._;
let errori = 0;
const check = (ok, msg) => { console.log((ok ? 'OK   ' : 'NO   ') + msg); if (!ok) errori++; };
let seme = 20261130;   // xorshift a 32 bit: numeri a caso, ma sempre gli stessi
const R = n => { seme ^= seme << 13; seme >>>= 0; seme ^= seme >>> 17; seme ^= seme << 5; seme >>>= 0; return seme % n; }, U = (a, b) => a + R(100000) / 100000 * (b - a);

// 1. Reed-Solomon: fino a ec/2 codeword sbagliati si correggono, oltre non si inventa niente
let ok = 0, tot = 0, troppi = 0;
for (let t = 0; t < 400; t++) {
  const ec = [7, 10, 16, 22, 26, 30][R(6)], dati = Array.from({length: 4 + R(110)}, () => R(256)), cod = dati.concat(_.resto(dati, _.divisore(ec)));
  const sbagli = t < 300 ? R(Math.floor(ec / 2) + 1) : Math.floor(ec / 2) + 1 + R(4), pos = new Set(), r = cod.slice();
  while (pos.size < sbagli) pos.add(R(cod.length));
  for (const p of pos) r[p] ^= 1 + R(255);
  const esito = QR.correggi(r, ec);
  if (t < 300) { tot++; if (esito && r.every((x, i) => x === cod[i])) ok++; }
  else if (esito && r.some((x, i) => x !== cod[i])) troppi++;   // corretto in un codeword sbagliato: non deve succedere spesso
}
check(ok === tot, `Reed-Solomon: corretti ${ok} blocchi su ${tot} con errori entro la metà della correzione`);
check(troppi <= 3, `con troppi errori non si inventa un blocco (${troppi} su 100)`);

// 2. tutte le versioni e i livelli: crea e decodifica dalla matrice
const nonLette = [];
for (const l of 'LMQH') for (let v = 1; v <= 40; v++) {
  const cap = Math.floor((_.codewordDati(v, 'LMQH'.indexOf(l)) * 8 - 4 - (v < 10 ? 8 : 16)) / 8);   // byte che ci stanno
  let t = l + v + (cap >= 16 ? ' caffè ☕ ' : '') + 'x'.repeat(R(40));
  while (Buffer.byteLength(t) > cap) t = t.slice(0, -1);
  const q = QR.crea(t, l, {versione: v});
  if (q.v !== v || q.n !== 17 + 4 * v || QR.decodifica(q.m, q.n) !== t) nonLette.push(l + v);
}
check(!nonLette.length, `160 versioni e livelli: creati e riletti${nonLette.length ? ' — no: ' + nonLette.join(' ') : ''}`);
check(QR.crea('a').v === 1 && QR.crea('x'.repeat(14)).v === 1 && QR.crea('x'.repeat(15)).v === 2, 'la versione più piccola che basta (14 byte nella 1-M, 15 nella 2-M)');
let lungo = ''; try { QR.crea('x'.repeat(2400)); } catch (e) { lungo = e.message; }
check(/troppo lungo/.test(lungo), 'un testo troppo lungo lo dice');

// 3. le matrici di OpenCV: stessi moduli (fuori dai bit di resto, che i lettori ignorano) e si leggono
const ORO = [{"v": 2, "t": "Barista Flow", "n": 25, "righe": ["1fd8e7f", "1058e41", "175cc5d", "174565d", "1751a5d", "104cc41", "1fd557f", "f400", "13f0f97", "15b5436", "1b6b40d", "15146ed", "12c8c7b", "1f25014", "1dc46a7", "1039d9c", "1fd73f7", "1a117", "1fd1f51", "1052b19", "17569f2", "17598cd", "174691b", "104f96f", "1fdbb39"]}, {"v": 7, "t": "https://blfrlrnz.github.io/Barista-administration-/", "n": 45, "righe": ["1fda9f0ee17f", "104b59b43a41", "17493cfe8a5d", "175ce5573b5d", "175745f2e75d", "105f071f8841", "1fd55555557f", "1e31186e00", "117ba5fe35f9", "1a1a6fd69af4", "1773d8968bf6", "19bf833d9110", "1957fe20d44a", "68a983e6b65", "1bc456630870", "7a05ccf7f3a", "156c499b187f", "eb5a751f3db", "f730850758f", "8ae037221e5", "1f007f475f4", "1137d1ddd1c", "d553758cd5a", "1f1e0f168112", "17f36bfec1fa", "68646676aae", "462f53d39da", "1f17dfaf7a03", "4c81ccb18b3", "582df11b9ab", "5d025c0a23f", "1d205c61d175", "17e41b341444", "931629e6cf5", "14a1e2bcca0", "f1db39ecc4a", "136f71fac9ff", "156113e31e", "1fdd5950f55a", "104c691a6511", "1756f3f637fb", "1746a9c59b24", "174634d48270", "104db101bcd8", "1fd9abd4ddc1"]}];
for (const o of ORO) {
  const m = o.righe.map(h => Uint8Array.from(BigInt('0x' + h).toString(2).padStart(o.n, '0'), c => +c));
  let f = 0;
  [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]].forEach(([x, y], i) => { if (m[y][x]) f |= 1 << i; });
  const mk = ((f ^ 0x5412) >> 10) & 7, q = QR.crea(o.t, 'M', {versione: o.v, maschera: mk}), s = _.schema(o.v), ord = _.ordine(o.n, s.funz);
  const resto = new Set(), nb = Math.floor(_.moduliDati(o.v) / 8) * 8;
  for (let k = nb * 2; k < ord.length; k += 2) resto.add(ord[k] + ',' + ord[k + 1]);
  let diversi = 0;
  for (let y = 0; y < o.n; y++) for (let x = 0; x < o.n; x++) if (m[y][x] !== q.m[y][x] && !resto.has(x + ',' + y)) diversi++;
  check(diversi === 0, `versione ${o.v}: gli stessi moduli di OpenCV, con la maschera ${mk} (${diversi} diversi)`);
  check(QR.decodifica(m, o.n) === o.t, `versione ${o.v}: si legge il QR di OpenCV`);
}

// 4. il QR del collegamento in foto «da fotocamera»: ruotato, in prospettiva, sfocato, con rumore e luce non uniforme
const LINK = 'https://blfrlrnz.github.io/Barista-administration-/#abbina=123456.AKfycbzLTerTG1OtVLwEjlci3QSizB2Cfkcqw30uW_G_Hx406UTH2MnVho6kavot8vr01dIUGA';
const q8 = QR.crea(LINK);
check(q8.v === 8 && q8.n === 49, `il link del collegamento sta in una versione 8 (${q8.v})`);
function foto(q, W, H, mod, ang, pr) {   // quattro angoli del QR (con il margine di 4 moduli) e poi pixel per pixel
  const N = q.n + 8, cx = W / 2 + U(-W / 16, W / 16), cy = H / 2 + U(-8, 8), c = Math.cos(ang), s = Math.sin(ang);
  const ang4 = [[0, 0], [N, 0], [N, N], [0, N]].map(([x, y], i) => { const f = 1 + (i === 1 || i === 2 ? pr : -pr) / 2; const X = (x - N / 2) * mod * f, Y = (y - N / 2) * mod * f; return [cx + X * c - Y * s, cy + X * s + Y * c]; });
  const inv = _.omografia(ang4, [[0, 0], [N, 0], [N, N], [0, N]]), g = new Float32Array(W * H), fondo = 60 + R(120);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = inv(x + 0.5, y + 0.5);
    let val = fondo;
    if (u >= 0 && v >= 0 && u < N && v < N) { const mx = Math.floor(u) - 4, my = Math.floor(v) - 4; val = mx >= 0 && my >= 0 && mx < q.n && my < q.n && q.m[my][mx] ? 35 : 225; }
    g[y * W + x] = val * (0.75 + 0.35 * x / W);
  }
  const out = new Uint8Array(W * H);   // sfocatura 3 x 3 e rumore
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s2 = 0, k = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && xx >= 0 && yy < H && xx < W) { s2 += g[yy * W + xx]; k++; } }
    out[y * W + x] = Math.max(0, Math.min(255, Math.round(s2 / k + U(-10, 10))));
  }
  return out;
}
let lette = 0;
const casi = 30;
for (let i = 0; i < casi; i++) {
  const W = 480, H = 400, ang = U(-0.5, 0.5), pr = U(0, 0.12);
  const mod = U(4, Math.min(6.5, (H - 40) / (57 * (Math.abs(Math.cos(ang)) + Math.abs(Math.sin(ang))) * (1 + pr))));   // tutto il QR nell'inquadratura
  const img = foto(q8, W, H, mod, ang, pr);
  if (QR.leggi(img, W, H) === LINK) lette++;
}
check(lette >= casi - 3, `in foto: ${lette} su ${casi} lette (ruotate fino a 28°, in prospettiva, sfocate, con rumore)`);
const rgba = new Uint8ClampedArray(240 * 240 * 4).fill(255);
check(QR.leggi(rgba, 240, 240) === null, 'in una foto senza QR: niente');

// 5. l'SVG: un quadrato per ogni modulo scuro, il margine e il fondo bianco
const svg = QR.svg('ciao', {titolo: 'QR "di prova"'});
check(/^<svg [^>]*viewBox="0 0 29 29"/.test(svg) && svg.includes('<rect width="29" height="29" fill="#fff"/>') && svg.includes('aria-label="QR di prova"'), 'SVG con margine di 4 moduli, fondo bianco e nome');

console.log(errori ? `\n${errori} controlli non passati` : '\nQR: tutto a posto');
process.exit(errori ? 1 : 0);
