"""L'app della console (index.html, come su GitHub Pages) con il ponte vero in un Google finto (test/fake_pannello.js),
da un indirizzo diverso da quello dell'app, come script.google.com. Prima apertura con la schermata del codice, errori
(indirizzo, codice di 5 cifre, codice sbagliato, ponte di prima, ponte che non risponde), il codice chiesto dalla console
su Google, il collegamento con il nome del dispositivo, il lavoro dall'app che finisce nel foglio, la riapertura già
collegata, l'elenco dei dispositivi da tutte e due le parti, lo scollegamento dalla console e da sé, manifest, icone,
service worker, carattere dal sito stesso, tema scuro, computer."""
import functools, http.server, json, pathlib, re, socket, subprocess, sys, threading, urllib.parse, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "test" / "screenshot"; SHOTS.mkdir(exist_ok=True)
DIR = SHOTS / "app"; DIR.mkdir(exist_ok=True)
SENZA_TOAST = "#toast{display:none!important}"
fails = []
def check(c, m):
    print(("OK   " if c else "FAIL ") + m)
    if not c: fails.append(m)
T = lambda s: re.sub(r"[  ]", " ", s)

def libera():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); n = s.getsockname()[1]; s.close(); return n
PONTE_PORT, APP_PORT = libera(), libera()
BASE = f"http://127.0.0.1:{PONTE_PORT}"
PONTE = BASE + "/macros/s/PROVA/exec"
APP = f"http://127.0.0.1:{APP_PORT}/"
OWNER = "ponte.bar@gmail.com"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1"

fake = subprocess.Popen(["node", str(ROOT / "test" / "fake_pannello.js"), str(PONTE_PORT)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
assert fake.stdout.readline().strip() == "pronto"
class Muto(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
sito = http.server.ThreadingHTTPServer(("127.0.0.1", APP_PORT), functools.partial(Muto, directory=str(ROOT)))
threading.Thread(target=sito.serve_forever, daemon=True).start()

def stato(): return json.loads(urllib.request.urlopen(BASE + "/__state").read())
def dispositivi(): return json.loads(stato()["props"].get("DISPOSITIVI", "{}"))
def attendi(pg): pg.wait_for_function("!document.querySelector('.busy')"); pg.wait_for_timeout(60)
def clic(pg, sel): pg.evaluate("document.getElementById('toast').replaceChildren()"); pg.click(sel); attendi(pg)
def toast(pg):
    try: pg.wait_for_selector("#toast .toast", timeout=3000)
    except Exception: return ""
    return T(" | ".join(pg.locator("#toast .toast").all_inner_texts()))
def testo(pg, sel): return T(pg.locator(sel).inner_text())
def link_di(cod): return APP + "#abbina=" + cod + "&ponte=" + urllib.parse.quote(PONTE, safe="")
def qr_matrice(testo):   # il QR come lo disegna la console (apps-script/qr.js)
    js = "const QR = require(process.argv[1]); console.log(JSON.stringify(QR.crea(process.argv[2]).m.map(r => Array.from(r).join(''))))"
    return json.loads(subprocess.run(["node", "-e", js, str(ROOT / "apps-script" / "qr.js"), testo], capture_output=True, text=True, check=True).stdout)
def scrivi_y4m(testo, dove, W=640, H=480):   # un video per la fotocamera finta di Chrome: il QR su uno schermo, un po' ruotato
    import math
    m = qr_matrice(testo); n = len(m) + 8; mod = min(7, (H - 60) // n)
    y = bytearray([70] * (W * H)); c, s_ = math.cos(0.12), math.sin(0.12); cx, cy, lato = W / 2, H / 2, n * mod
    for py in range(H):
        for px in range(W):
            dx, dy = px - cx, py - cy; u, v = (dx * c + dy * s_ + lato / 2) / mod, (-dx * s_ + dy * c + lato / 2) / mod
            if 0 <= u < n and 0 <= v < n:
                i, j = int(v) - 4, int(u) - 4
                y[py * W + px] = 25 if 0 <= i < len(m) and 0 <= j < len(m) and m[i][j] == "1" else 230
    with open(dove, "wb") as f:
        f.write(f"YUV4MPEG2 W{W} H{H} F10:1 Ip A1:1 C420jpeg\n".encode())
        for _ in range(5): f.write(b"FRAME\n" + bytes(y) + bytes([128]) * (W * H // 2))
def nuovo_codice(con):   # dalla console su Google: Impostazioni → Collega un dispositivo
    con.click(".tabs [data-v=impostazioni]")
    clic(con, "#cfg-app [data-act=abbina-nuovo]")
    return con.locator("#ab-codice-nuovo").inner_text().replace(" ", "").strip()

try:
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=["--no-sandbox"])
        errs = []
        def ascolta(pg, chi):
            pg.on("pageerror", lambda e: errs.append(f"{chi}: {e}"))
            pg.on("console", lambda m: errs.append(f"{chi}: {m.text}") if m.type == "error" and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)

        # la console su Google, sul computer, con l'account del ponte
        cctx = br.new_context(viewport={"width": 1280, "height": 900}, locale="it-IT", timezone_id="Europe/Rome")
        cctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
        for h in ("https://fonts.googleapis.com/**", "https://fonts.gstatic.com/**"): cctx.route(h, lambda r: r.abort())
        con = cctx.new_page(); ascolta(con, "console")
        con.goto(PONTE)
        con.wait_for_selector(".tabs button")
        con.click(".tabs [data-v=impostazioni]")
        card = testo(con, "#cfg-app")
        check(con.locator("#cfg-app").count() == 1 and con.locator("#v-imp, .hero + #cfg-app, #app > section.hero + section#cfg-app").count() >= 1, "console su Google: «App sul telefono» in cima alle Impostazioni")
        check("blfrlrnz.github.io/Barista-administration-" in card and con.locator("#cfg-app .row").count() == 0, "la card dice dove si apre l’app; ancora nessun dispositivo")

        # l'app sull'iPhone, la prima volta
        tctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=IPHONE, locale="it-IT", timezone_id="Europe/Rome", color_scheme="light")
        tel = tctx.new_page(); ascolta(tel, "iPhone")
        tel.goto(APP)
        tel.wait_for_selector("#abbina")
        check(tel.title() == "Barista Flow Admin" and tel.locator("#tabs").is_hidden(), "primo avvio dell’app: la schermata del codice, senza sezioni in basso")
        check(tel.locator("#ab-url").is_visible() and tel.locator("#ab-nome").input_value() == "iPhone", "chiede l’indirizzo del ponte; il nome del dispositivo è già «iPhone»")
        check(tel.locator("[data-act=scansiona].pri").is_visible() and "Inquadra il QR" in testo(tel, "[data-act=scansiona]") and "oppure con il codice" in testo(tel, "#abbina"), "prima il pulsante «Inquadra il QR», poi il codice a mano")
        check(tel.evaluate("document.activeElement && document.activeElement.tagName") not in ("INPUT", "TEXTAREA"), "sul telefono nessun campo si apre da solo: la tastiera non copre il QR")
        tel.screenshot(path=str(DIR / "01_primo_avvio.png"), style=SENZA_TOAST)

        tel.fill("#ab-url", "https://www.google.com/"); tel.fill("#ab-codice", "123456"); clic(tel, "[data-act=abbina-qui]")
        check("/exec" in testo(tel, "#ab-err"), "un indirizzo che non è del ponte: lo spiega")
        tel.fill("#ab-url", "https://script.google.com/macros/s/AKfycbPROVA0123456789abcdefghij/dev"); clic(tel, "[data-act=abbina-qui]")
        check("/dev" in testo(tel, "#ab-err"), "l’indirizzo di prova /dev: lo spiega")
        tel.fill("#ab-url", PONTE); tel.fill("#ab-codice", "12345"); clic(tel, "[data-act=abbina-qui]")
        check("6 cifre" in testo(tel, "#ab-err"), "codice di 5 cifre: lo spiega senza chiedere al ponte")
        tel.fill("#ab-codice", "123456"); clic(tel, "[data-act=abbina-qui]")
        check("non vale più" in testo(tel, "#ab-err"), "nessun codice chiesto nella console: il ponte dice che non vale")
        tel.fill("#ab-url", BASE + "/macros/s/VECCHIO/exec"); clic(tel, "[data-act=abbina-qui]")
        check("versione di prima" in testo(tel, "#ab-err"), "un ponte di prima: dice di aggiornare lo script")
        tel.fill("#ab-url", f"http://127.0.0.1:{libera()}/macros/s/CHIUSO/exec"); clic(tel, "[data-act=abbina-qui]")
        check("non risponde" in testo(tel, "#ab-err"), "un ponte che non risponde: lo dice")

        # il codice dalla console su Google
        codice = nuovo_codice(con)
        check(re.fullmatch(r"\d{6}", codice) is not None and "10 minuti" in testo(con, "#sheet") and "scade alle" in testo(con, "#sheet").lower(), f"console: il codice ({codice}), vale 10 minuti, con l’ora in cui scade")
        check(con.locator("#sheet .url").count() == 0 and con.locator("#ab-qr").count() == 0 and "Indirizzo per i bar" in testo(con, "#sheet"), "senza indirizzo per i bar niente QR: il foglio spiega dove salvarlo")
        con.screenshot(path=str(DIR / "02_console_codice.png"), style=SENZA_TOAST)
        sbagliato = f"{(int(codice) + 1) % 1000000:06d}"
        tel.fill("#ab-url", "  " + PONTE + "  "); tel.fill("#ab-codice", sbagliato); clic(tel, "[data-act=abbina-qui]")
        check("non è giusto" in testo(tel, "#ab-err"), "codice sbagliato: si può riprovare")
        tel.fill("#ab-codice", codice[:3] + " " + codice[3:]); tel.fill("#ab-nome", "iPhone di Lorenzo"); clic(tel, "[data-act=abbina-qui]")
        tel.wait_for_selector(".tabs button")
        check(tel.locator("#abbina").count() == 0 and tel.locator(".tabs [aria-current=page]").inner_text() == "Clienti", "codice giusto (anche con lo spazio): l’app si apre su Clienti")
        check("Collegato" in toast(tel) and "iPhone di Lorenzo collegato al ponte di " + OWNER in testo(tel, ".foot"), "in fondo: il dispositivo e l’account del ponte")
        coll = tel.evaluate("JSON.parse(localStorage.getItem('bf-admin'))")
        ds = dispositivi()
        check(coll["url"] == PONTE and re.fullmatch(r"[0-9a-f]{64}", coll["chiave"]) and coll["disp"] in ds and ds[coll["disp"]]["nome"] == "iPhone di Lorenzo", "collegamento salvato sul telefono; il ponte conosce il dispositivo per nome")
        check(coll["chiave"] not in json.dumps(stato()["props"]), "nel ponte la chiave non c’è in chiaro")
        tel.screenshot(path=str(DIR / "03_collegato.png"), style=SENZA_TOAST)
        con.wait_for_selector("#sheet .ok-banner", timeout=8000)
        check("Collegato: iPhone di Lorenzo" in testo(con, "#sheet") and con.locator("#ab-codice-nuovo").count() == 0, "console: il foglio del codice si accorge da sé che il telefono si è collegato")
        con.screenshot(path=str(DIR / "02b_console_collegato.png"), style=SENZA_TOAST)
        con.click("[data-act=abbina-fatto]"); con.wait_for_selector("#cfg-app .row")
        check(con.locator("#sheet").is_hidden() and con.locator("#cfg-app .row").count() == 1 and "iPhone di Lorenzo" in testo(con, "#cfg-app"), "console: «Fatto» e il dispositivo nuovo è nell’elenco")

        # dall'app si lavora come dalla console
        tel.click(".guida [data-act=nuovo]")
        tel.fill("#sheet [data-k=nome]", "Bar Prova"); tel.click("#sheet [data-seg=piano] [data-v='']"); clic(tel, "[data-act=crea-cliente]")
        code = tel.locator("#sheet .code").inner_text()
        check(re.fullmatch(r"BF-[A-Z2-9]{4}-[A-Z2-9]{4}", code) is not None and any(r[1] == code and r[0] == "Bar Prova" for r in stato()["sheets"]["Bar"]), f"dall’app un cliente nuovo ({code}): finisce nel foglio del ponte")
        tel.click("#sheet .sh-head [data-act=chiudi]")
        con.click("[data-act=aggiorna]:visible"); attendi(con); con.click(".tabs [data-v=clienti]")
        check("Bar Prova" in testo(con, "#app"), "la console su Google lo vede")

        # riaperta, è ancora collegata
        tel.reload(); tel.wait_for_selector(".tabs button")
        check(tel.locator("#abbina").count() == 0 and "Bar Prova" in testo(tel, "#app"), "riaprendo l’app: già collegata, con i clienti")
        tel.click(".tabs [data-v=impostazioni]")
        check("iPhone di Lorenzo (questo)" in testo(tel, "#cfg-app"), "nell’app, in Impostazioni: «(questo)» accanto al telefono")
        tel.screenshot(path=str(DIR / "04_impostazioni.png"), full_page=True, style=SENZA_TOAST)

        # un secondo dispositivo: il codice si chiede anche dall'app
        clic(tel, "#cfg-app [data-act=abbina-nuovo]")
        cod2 = tel.locator("#ab-codice-nuovo").inner_text().replace(" ", "").strip()
        check(re.fullmatch(r"\d{6}", cod2) is not None and tel.locator(f"#sheet .url").inner_text() == PONTE, "dall’app: il codice per un altro dispositivo, con l’indirizzo del ponte da copiare")
        letto = tel.evaluate("""async () => {   // il QR del foglio, disegnato su una tela e riletto
          const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(document.querySelector('#ab-qr svg').outerHTML); await img.decode();
          const c = document.createElement('canvas'); c.width = c.height = 420; const x = c.getContext('2d');
          x.fillStyle = '#fff'; x.fillRect(0, 0, 420, 420); x.drawImage(img, 20, 20, 380, 380);
          return QR.leggi(x.getImageData(0, 0, 420, 420).data, 420, 420); }""")
        check(letto == link_di(cod2), f"il QR del foglio porta all’app con codice e ponte: {letto}")
        tel.screenshot(path=str(DIR / "04b_qr.png"), style=SENZA_TOAST)
        tel.click("[data-act=abbina-fatto]"); attendi(tel)
        mctx = br.new_context(viewport={"width": 1280, "height": 860}, locale="it-IT", timezone_id="Europe/Rome", color_scheme="dark")
        mac = mctx.new_page(); ascolta(mac, "Mac")
        mac.goto(APP); mac.wait_for_selector("#abbina")
        check(mac.locator("#ab-nome").input_value() in ("Computer", "Mac", "Dispositivo"), "sul computer il nome proposto è quello del computer")
        mac.fill("#ab-url", PONTE); mac.fill("#ab-codice", cod2); mac.fill("#ab-nome", "Mac dello studio"); clic(mac, "[data-act=abbina-qui]")
        mac.wait_for_selector(".tabs button")
        check(len(dispositivi()) == 2 and "Mac dello studio" in [d["nome"] for d in dispositivi().values()], "il Mac si collega con il codice chiesto dal telefono")
        mac.screenshot(path=str(DIR / "05_computer_scuro.png"), style=SENZA_TOAST)

        # scollegato dalla console su Google: alla richiesta dopo torna alla schermata del codice
        con.click(".tabs [data-v=impostazioni]"); con.click("[data-act=aggiorna]:visible"); attendi(con)
        riga = con.locator("#cfg-app .row", has_text="Mac dello studio")
        riga.locator("[data-act=scollega-disp]").click()
        check(riga.locator("[data-act=scollega-disp]").inner_text() == "Sicuro?" and len(dispositivi()) == 2, "scollega: il primo tocco chiede conferma sul pulsante")
        riga.locator("[data-act=scollega-disp]").click(); attendi(con)
        check(len(dispositivi()) == 1 and con.locator("#cfg-app .row").count() == 1 and "Dispositivo scollegato" in toast(con), "al secondo tocco il Mac è scollegato")
        mac.click("[data-act=aggiorna]:visible"); attendi(mac)
        mac.wait_for_selector("#abbina")
        check("non è più collegato" in testo(mac, "#app") and mac.locator("#ab-url-f").is_hidden() and PONTE in testo(mac, "#abbina"), "il Mac torna alla schermata del codice, con il motivo; l’indirizzo del ponte se lo ricorda")
        check(mac.evaluate("document.activeElement && document.activeElement.id") == "ab-codice", "e il cursore è già nel campo del codice")
        mac.click("[data-act=ab-cambia]")
        check(mac.locator("#ab-url-f").is_visible(), "«Cambia» rimostra l’indirizzo del ponte")

        # il telefono si scollega da sé
        tel.click("[data-act=aggiorna]:visible"); attendi(tel)
        mio = tel.locator("#cfg-app .row", has_text="(questo)")
        mio.locator("[data-act=scollega-disp]").click(); mio.locator("[data-act=scollega-disp]").click(); attendi(tel)
        tel.wait_for_selector("#abbina")
        check(len(dispositivi()) == 0 and "scollegato dal ponte" in testo(tel, "#app") and tel.evaluate("JSON.parse(localStorage.getItem('bf-admin'))") == {"url": PONTE}, "il telefono si scollega da sé: niente chiave, resta l’indirizzo")

        # ---------- con il QR ----------
        prima = len(dispositivi())
        # inquadrato con la Fotocamera di un telefono Android: l'app si apre già con il codice e si collega
        cod = nuovo_codice(con)
        actx = br.new_context(viewport={"width": 412, "height": 900}, is_mobile=True, has_touch=True, locale="it-IT", timezone_id="Europe/Rome",
            user_agent="Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36")
        an = actx.new_page(); ascolta(an, "Android")
        an.goto(link_di(cod)); an.wait_for_selector(".tabs > button", timeout=8000)
        check(len(dispositivi()) == prima + 1 and "Telefono Android" in [d["nome"] for d in dispositivi().values()] and an.url == APP and "Collegato" in toast(an),
              "dal QR inquadrato con la Fotocamera (Android): l’app si collega da sola, e il codice sparisce dall’indirizzo")
        con.wait_for_selector("#sheet .ok-banner", timeout=8000); con.click("[data-act=abbina-fatto]"); attendi(con)
        an.goto(link_di(cod)); an.wait_for_selector(".tabs > button")
        check(len(dispositivi()) == prima + 1 and "già collegato" in toast(an), "lo stesso QR su un dispositivo già collegato: lo dice e non fa niente")
        # in Safari su iPhone: prima chiede dove serve la console (il codice vale una volta, e l'app della schermata Home ha i dati suoi)
        cod = nuovo_codice(con)
        sctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=IPHONE, locale="it-IT", timezone_id="Europe/Rome")
        saf = sctx.new_page(); ascolta(saf, "Safari")
        saf.goto(link_di(cod)); saf.wait_for_selector("#dove")
        check(len(dispositivi()) == prima + 1 and "Aggiungi alla schermata Home" in testo(saf, "#dove") and saf.url == APP, "in Safari su iPhone: prima chiede se la console serve come app o qui, senza usare il codice")
        saf.screenshot(path=str(DIR / "07_safari_dove.png"), style=SENZA_TOAST)
        clic(saf, "[data-act=collega-safari]"); saf.wait_for_selector(".tabs > button")
        check(len(dispositivi()) == prima + 2 and "Safari" in toast(saf), "«Usa la console in Safari»: collegato, e ricorda che l’app si collega a parte")
        con.wait_for_selector("#sheet .ok-banner", timeout=8000); con.click("[data-act=abbina-fatto]"); attendi(con)
        # nell'app della schermata Home, con «Inquadra il QR»: Chrome con una fotocamera finta che mostra il QR
        cod = nuovo_codice(con)
        video = SHOTS / "qr_fotocamera.y4m"; scrivi_y4m(link_di(cod), video)
        br2 = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-video-capture={video}"])
        ictx = br2.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=IPHONE, locale="it-IT", timezone_id="Europe/Rome")
        ictx.add_init_script("Object.defineProperty(navigator, 'standalone', {get: () => true})")   # aperta dall'icona della schermata Home
        app2 = ictx.new_page(); ascolta(app2, "app")
        app2.goto(APP); app2.wait_for_selector("#abbina")
        app2.fill("#ab-nome", "iPhone di Anna"); app2.click("[data-act=scansiona]")
        app2.wait_for_selector(".tabs > button", timeout=15000)
        check(len(dispositivi()) == prima + 3 and "iPhone di Anna" in [d["nome"] for d in dispositivi().values()] and app2.locator("#scanner").count() == 0, "«Inquadra il QR»: la fotocamera legge il QR e l’app si collega, con il nome scritto")
        check(app2.evaluate("document.body.classList.contains('lock')") is False and "Collegato" in toast(app2), "la fotocamera si chiude da sola")
        con.wait_for_selector("#sheet .ok-banner", timeout=8000)
        check("iPhone di Anna" in testo(con, "#sheet"), "e la console se ne accorge")
        con.click("[data-act=abbina-fatto]"); attendi(con)
        br2.close(); video.unlink()

        # il sito dell'app: manifest, icone, service worker, carattere
        head = tel.evaluate("document.head.innerHTML")
        check('rel="manifest"' in head and 'apple-touch-icon' in head and 'apple-mobile-web-app-title" content="BF Admin"' in head and "fonts.googleapis" not in head, "testa dell’app: manifest, icona per la schermata Home, nome corto, niente Google Fonts")
        codes = tel.evaluate("Promise.all(['manifest.webmanifest','sw.js','icone/icon.svg','icone/icon-180.png','icone/icon-192.png','icone/icon-512.png','icone/icon-maskable-512.png','fonts/InstrumentSans.woff2'].map(u => fetch(u).then(r => r.status)))")
        check(all(c == 200 for c in codes), f"manifest, service worker, icone e carattere ci sono: {codes}")
        man = json.loads((ROOT / "manifest.webmanifest").read_text())
        check(man["display"] == "standalone" and man["short_name"] == "BF Admin" and any(i.get("purpose") == "maskable" for i in man["icons"]), "manifest: app a schermo intero, nome corto, icona maskable")
        check(tel.evaluate("document.fonts.check('16px \"Instrument Sans\"')"), "il carattere arriva dal sito dell’app")
        tel.emulate_media(color_scheme="dark"); tel.wait_for_timeout(100)
        tel.screenshot(path=str(DIR / "06_scollegato_scuro.png"), style=SENZA_TOAST)
        check(not errs, f"nessun errore nelle pagine: {errs}")
        br.close()
finally:
    fake.terminate(); sito.shutdown()

print(f"\n{len(fails)} controlli falliti" if fails else "\nApp della console: tutto a posto")
sys.exit(1 if fails else 0)
