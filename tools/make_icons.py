"""Makes the app icons from the Charlie artwork in art/.

- icon-192.png and icon-512.png: Charlie in a round sunshine-yellow badge with
  a see-through background (browser tab, desktop installs).
- icon-512-maskable.png: the same picture on a full square of yellow. Android
  crops this to the phone's icon shape (circle, squircle...), and only the
  middle 80% is sure to show, so the badge is scaled to fit inside that.

Run: .venv\\Scripts\\python tools\\make_icons.py [art\\Charlie_main.png]
"""
import base64
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "art" / "Charlie_main.png"
ART = "data:image/png;base64," + base64.b64encode(SRC.read_bytes()).decode()

YELLOW = "radial-gradient(circle at 50% 40%, #fff1b8, #ffca3a 70%)"
# How Charlie sits in the badge: picture height and how far below centre it
# sits, as % of the badge. Head, thumbs up and a strip of the rainbow keyboard.
PIC_H, PIC_DY = 110, 14


def badge(size, clip):
    return (
        f"<div style='width:{size}px;height:{size}px;position:relative;overflow:{'hidden' if clip else 'visible'};"
        f"border-radius:{'50%' if clip else '0'};background:{YELLOW if clip else 'transparent'}'>"
        f"<img src='{ART}' style='position:absolute;height:{PIC_H}%;left:50%;"
        f"top:calc(50% + {PIC_DY}%);transform:translate(-50%,-50%)'></div>"
    )


def render(page, size, out, maskable=False):
    page.set_viewport_size({"width": size, "height": size})
    if maskable:
        inner = round(size * 0.8)
        pad = (size - inner) // 2
        body = f"<body style='margin:0;background:{YELLOW};overflow:hidden'><div style='padding:{pad}px'>{badge(inner, False)}</div>"
    else:
        body = f"<body style='margin:0;background:transparent'>{badge(size, True)}"
    page.set_content(f"<html>{body}</body></html>")
    page.locator("img").evaluate("i => i.decode()")
    page.screenshot(path=str(out), omit_background=not maskable)


with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_page()
    render(page, 192, ROOT / "icons" / "icon-192.png")
    render(page, 512, ROOT / "icons" / "icon-512.png")
    render(page, 512, ROOT / "icons" / "icon-512-maskable.png", maskable=True)
    b.close()
print("icons written")
