"""Disegna le icone PNG dell'app da icone/icon.svg, con Chrome (Playwright): python3 icone/fai_icone.py
Il disegno riempie tutto il quadrato e la tazza sta nel cerchio centrale: va bene anche come icona «maskable»."""
import pathlib
from playwright.sync_api import sync_playwright

qui = pathlib.Path(__file__).resolve().parent
svg = (qui / "icon.svg").read_text(encoding="utf-8")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for nome, lato in [("icon-180.png", 180), ("icon-192.png", 192), ("icon-512.png", 512), ("icon-maskable-512.png", 512)]:
        pg = b.new_page(viewport={"width": lato, "height": lato}, device_scale_factor=1)
        pg.set_content(f'<html><body style="margin:0">{svg.replace("<svg ", f"<svg width=\"{lato}\" height=\"{lato}\" ", 1)}</body></html>')
        pg.screenshot(path=str(qui / nome), clip={"x": 0, "y": 0, "width": lato, "height": lato})
        pg.close()
        print(nome, lato)
    b.close()
