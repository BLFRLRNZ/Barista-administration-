"""Barista Flow Admin: la console del servizio in due forme, dallo stesso file apps-script/pannello.html.

- Nello script del ponte (apps-script/claude-ponte.gs): la pagina che Google mostra al proprietario, così su Google
  si incolla un file solo.
- Come app per telefono, iPad e computer (index.html, pubblicata con GitHub Pages): parla al ponte con la chiave del
  dispositivo, avuta una volta con il codice di 6 cifre.
"""
import hashlib, json, pathlib, re

root = pathlib.Path(__file__).resolve().parent
pan = (root / "apps-script" / "pannello.html").read_text(encoding="utf-8")
assert pan.count("<!--QR-->\n") == 1, "atteso un solo segnaposto <!--QR--> in pannello.html"
# il QR (crearlo per collegare un dispositivo, leggerlo dalla fotocamera) sta in un file suo: entra nella pagina qui
pan = pan.replace("<!--QR-->\n", "<script>\n" + (root / "apps-script" / "qr.js").read_text(encoding="utf-8") + "</script>\n")
assert pan.count("/*STATO*/null") == 1, "atteso un solo segnaposto dello stato in pannello.html"
assert pan.count("<!--APP-->\n") == 1, "atteso un solo segnaposto <!--APP--> nella testa di pannello.html"
for seg in ("/*ERRORE*/''", "/*GOOGLE*/false", "/*PONTE*/0"):   # li riempie il ponte; nell'app restano come sono
    assert pan.count(seg) == 1, f"atteso un solo segnaposto {seg} in pannello.html"
# l'ultima versione del ponte, quella di questo repository: la console la confronta con quella che risponde
_v = re.search(r"^var VERSIONE = (\d+);", (root / "apps-script" / "claude-ponte.gs").read_text(encoding="utf-8"), re.M)
assert _v and pan.count("/*ULTIMO*/0") == 1, "attesi VERSIONE nel ponte e un solo segnaposto /*ULTIMO*/0 in pannello.html"
pan = pan.replace("/*ULTIMO*/0", _v.group(1))

# 1. la pagina dentro lo script, senza la testa dell'app
pan_gs = pan.replace("<!--APP-->\n", "")
riga = lambda r: json.dumps(r, ensure_ascii=False).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
righe = ",\n".join(riga(r) for r in pan_gs.rstrip("\n").split("\n"))
gsp = root / "apps-script" / "claude-ponte.gs"
g = gsp.read_text(encoding="utf-8")
g2, n = re.subn(r"(var PANNELLO = \[\n).*?(\n\]\.join\('\\n'\);)", lambda m: m.group(1) + righe + m.group(2), g, flags=re.S)
assert n == 1, "in claude-ponte.gs manca var PANNELLO = [ … ].join('\\n');"
if g2 != g:
    gsp.write_text(g2, encoding="utf-8")
print("claude-ponte.gs:", len(g2), "byte, con il pannello di", len(pan_gs), "byte")

# 2. l'app: il carattere dal sito stesso (funziona anche senza rete), manifest, icone e service worker
FONT = re.compile(r'<link rel="preconnect" href="https://fonts\.googleapis\.com">\n'
                  r'<link rel="preconnect" href="https://fonts\.gstatic\.com" crossorigin>\n'
                  r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]*"[^>]*>\n')
app, nf = FONT.subn("", pan)
assert nf == 1, "attesi i tre link di Google Fonts in pannello.html"
TESTA = """<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Barista Flow Admin</title>
<meta name="description" content="La console del servizio di Barista Flow: clienti, abbonamenti, incassi, letture con Claude e avvisi ai bar.">
<meta name="barista-admin-versione" content="/*VERSIONE*/">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icone/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icone/icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="BF Admin">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="theme-color" content="#f1f1ec" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0c1311" media="(prefers-color-scheme: dark)">
<style>@font-face{font-family:"Instrument Sans";src:url(fonts/InstrumentSans.woff2) format("woff2");font-weight:400 700;font-style:normal;font-display:swap}</style>
<script>if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));</script>
"""
app = app.replace("<!--APP-->\n", TESTA).replace("/*STATO*/null", "null")
app = app.replace("/*VERSIONE*/", hashlib.sha256(app.encode("utf-8")).hexdigest()[:12])
(root / "index.html").write_text(app, encoding="utf-8")
print("index.html:", len(app), "byte")
