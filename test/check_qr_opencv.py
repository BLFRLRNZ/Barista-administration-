"""Il QR della console contro OpenCV, se è installato (python3 -c "import cv2"). Uso: python3 test/check_qr_opencv.py

1. Stesso testo, versione, livello e maschera: qr.js scrive gli stessi moduli dell'encoder di OpenCV (versioni 1-40,
   tranne la 21, dove l'encoder di OpenCV sbaglia: non la rilegge nemmeno lui).
2. OpenCV legge il QR del collegamento creato da qr.js.
3. Foto sintetiche «da fotocamera» (rotazione, prospettiva, sfocatura, rumore, luce, JPEG): quante ne legge qr.js e
   quante OpenCV. qr.js deve leggerne almeno quante OpenCV.
"""
import json, math, os, random, subprocess, sys, tempfile
import cv2
import numpy as np

QRJS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps-script', 'qr.js')
LINK = 'https://blfrlrnz.github.io/Barista-administration-/#abbina=123456.AKfycbzLTerTG1OtVLwEjlci3QSizB2Cfkcqw30uW_G_Hx406UTH2MnVho6kavot8vr01dIUGA'
errori = 0


def check(ok, msg):
    global errori
    print(('OK   ' if ok else 'NO   ') + msg)
    errori += 0 if ok else 1


def node(codice, dati):
    """esegue codice JS con QR e DATI a disposizione; quello che stampa in JSON torna indietro"""
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f:
        json.dump(dati, f)
    js = 'const QR = require(%s), DATI = require(%s);\n%s' % (json.dumps(QRJS), json.dumps(f.name), codice)
    out = subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout
    os.unlink(f.name)
    return json.loads(out)


def matrice(m):
    ys, xs = np.where(m < 128)
    return (m[ys.min():ys.max() + 1, xs.min():xs.max() + 1] < 128).astype(int)


# 1. stessi moduli
casi = []
random.seed(5)
for v in [v for v in range(1, 41) if v != 21]:
    for liv in (0, 1, 3):
        p = cv2.QRCodeEncoder_Params()
        p.version, p.correction_level, p.mode = v, liv, cv2.QRCODE_ENCODER_MODE_BYTE
        t = ''.join(random.choice('abcdefghij0123456789') for _ in range(random.randint(3, 7)))   # ci sta anche nella 1-H
        casi.append({'v': v, 'l': 'LMQH'[liv], 't': t, 'm': matrice(cv2.QRCodeEncoder.create(p).encode(t)).tolist()})
diversi = node('''
const out = [];
for (const c of DATI) {
  const n = c.m.length, P = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
  let f = 0; P.forEach(([x, y], i) => { if (c.m[y][x]) f |= 1 << i; });
  const q = QR.crea(c.t, c.l, {versione: c.v, maschera: ((f ^ 0x5412) >> 10) & 7}), s = QR._.schema(c.v), ord = QR._.ordine(n, s.funz);
  const resto = new Set(); for (let k = Math.floor(QR._.moduliDati(c.v) / 8) * 16; k < ord.length; k += 2) resto.add(ord[k] + ',' + ord[k + 1]);
  let d = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.m[y][x] !== q.m[y][x] && !resto.has(x + ',' + y)) d++;
  if (d || QR.decodifica(c.m.map(r => Uint8Array.from(r)), n) !== c.t) out.push(c.l + c.v + ':' + d);
}
console.log(JSON.stringify(out));''', casi)
check(not diversi, '%d QR di OpenCV (versioni 1-40, livelli L, M, H): stessi moduli e riletti%s' % (len(casi), ' — no: ' + ' '.join(diversi) if diversi else ''))

# 2. OpenCV legge il link creato da qr.js
q = node('const q = QR.crea(DATI); console.log(JSON.stringify(q.m.map(r => Array.from(r))));', LINK)
m = np.array(q, dtype=np.uint8)
img = cv2.copyMakeBorder(np.where(m == 1, 0, 255).astype(np.uint8), 4, 4, 4, 4, cv2.BORDER_CONSTANT, value=255)
letti = [cv2.QRCodeDetector().detectAndDecode(cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_NEAREST))[0] == LINK for s in (3, 5, 8)]
check(all(letti), 'OpenCV legge il QR del collegamento a 3, 5 e 8 pixel per modulo')

# 3. foto sintetiche
random.seed(11)
np.random.seed(11)
base = cv2.copyMakeBorder(np.where(m == 1, 30, 235).astype(np.uint8), 4, 4, 4, 4, cv2.BORDER_CONSTANT, value=235)
cartella, elenco, cv_ok = tempfile.mkdtemp(), [], 0
W, H = 800, 600
while len(elenco) < 120:
    mod = random.uniform(3.5, 9)
    qq = cv2.resize(base, None, fx=mod, fy=mod, interpolation=cv2.INTER_NEAREST)
    s = qq.shape[0]
    ang, persp = math.radians(random.uniform(-30, 30)), random.uniform(0, 0.15)
    if s * (abs(math.cos(ang)) + abs(math.sin(ang))) * (1 + persp) > H - 30:
        continue
    cx, cy = W / 2 + random.uniform(-60, 60), H / 2 + random.uniform(-20, 20)
    src = np.float32([[0, 0], [s, 0], [s, s], [0, s]])
    dst = []
    for i, (x, y) in enumerate(src):
        f = 1 + (persp if i in (1, 2) else -persp) / 2
        x, y = (x - s / 2) * f, (y - s / 2) * f
        dst.append([cx + x * math.cos(ang) - y * math.sin(ang), cy + x * math.sin(ang) + y * math.cos(ang)])
    P = cv2.getPerspectiveTransform(src, np.float32(dst))
    foto = cv2.warpPerspective(qq, P, (W, H), borderValue=0)
    dentro = cv2.warpPerspective(np.full_like(qq, 255), P, (W, H)) > 0
    foto = np.where(dentro, foto, random.randint(40, 200)).astype(np.float32)
    gy, gx = np.mgrid[0:H, 0:W]
    foto = foto * (random.uniform(0.6, 1.1) + random.uniform(-0.3, 0.3) * gx / W + random.uniform(-0.3, 0.3) * gy / H)
    foto = cv2.GaussianBlur(foto, (0, 0), random.uniform(0.3, 1.4)) + np.random.normal(0, random.uniform(2, 10), foto.shape)
    _, jpg = cv2.imencode('.jpg', np.clip(foto, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, random.randint(50, 90)])
    foto = cv2.imdecode(jpg, 0)
    nome = os.path.join(cartella, '%03d.raw' % len(elenco))
    foto.tofile(nome)
    elenco.append(nome)
    cv_ok += cv2.QRCodeDetector().detectAndDecode(foto)[0] == LINK
noi = node('''
const fs = require('fs'); let ok = 0;
for (const f of DATI.f) { const g = new Uint8Array(fs.readFileSync(f)); if (QR.leggi(g, DATI.w, DATI.h) === DATI.t) ok++; }
console.log(JSON.stringify(ok));''', {'f': elenco, 'w': W, 'h': H, 't': LINK})
check(noi >= cv_ok and noi >= 0.8 * len(elenco), 'foto «da fotocamera»: qr.js ne legge %d su %d, OpenCV %d' % (noi, len(elenco), cv_ok))

print('\n%d controlli non passati' % errori if errori else '\nQR contro OpenCV: tutto a posto')
sys.exit(1 if errori else 0)
