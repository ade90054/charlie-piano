"""Render icons/icon.svg to the PNG sizes the web app manifest needs.

Run: .venv\\Scripts\\python tools\\make_icons.py
"""
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SVG = (ROOT / "icons" / "icon.svg").read_text(encoding="utf-8")


def render(page, size, out, maskable=False):
    # Maskable icons need their content inside the central 80% safe zone.
    pad = size * 0.1 if maskable else 0
    inner = size - 2 * pad
    bg = "#ffca3a" if maskable else "transparent"
    page.set_viewport_size({"width": size, "height": size})
    page.set_content(
        f"<html><body style='margin:0;background:{bg}'>"
        f"<div style='padding:{pad}px;width:{inner}px;height:{inner}px'>{SVG}</div></body></html>"
    )
    page.locator("svg").evaluate(f"s => {{ s.setAttribute('width', {inner}); s.setAttribute('height', {inner}); }}")
    page.screenshot(path=str(out), omit_background=not maskable)


with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_page()
    render(page, 192, ROOT / "icons" / "icon-192.png")
    render(page, 512, ROOT / "icons" / "icon-512.png")
    render(page, 512, ROOT / "icons" / "icon-512-maskable.png", maskable=True)
    b.close()
print("icons written")
