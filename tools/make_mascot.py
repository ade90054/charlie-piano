"""Makes the app's character image from the artwork in art/.

The artwork is large; the app never shows Charlie more than ~160px tall, so
this scales it to 420px tall (sharp on 2.5x screens) and saves it as WebP with
its transparent background. It uses Playwright's Chromium, so no extra packages.

Run: .venv\\Scripts\\python tools\\make_mascot.py [art\\Charlie_main.png]
"""
import base64
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "art" / "Charlie_main.png"
OUT = ROOT / "img" / "charlie.webp"
HEIGHT = 420

JS = """async ([src, h]) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  // Halve in steps for a clean downscale, then draw at the final size.
  let cur = img, w = img.width, ht = img.height;
  while (ht / 2 >= h) {
    const c = new OffscreenCanvas(Math.round(w / 2), Math.round(ht / 2));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, c.width, c.height);
    cur = c; w = c.width; ht = c.height;
  }
  const c = document.createElement('canvas');
  c.height = h;
  c.width = Math.round((img.width * h) / img.height);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(cur, 0, 0, c.width, c.height);
  return [c.toDataURL('image/webp', 0.9), c.width, c.height];
}"""

data = "data:image/png;base64," + base64.b64encode(SRC.read_bytes()).decode()
with sync_playwright() as p:
    b = p.chromium.launch()
    url, w, h = b.new_page().evaluate(JS, [data, HEIGHT])
    b.close()
OUT.parent.mkdir(exist_ok=True)
OUT.write_bytes(base64.b64decode(url.split(",", 1)[1]))
print(f"{OUT.relative_to(ROOT)}: {w}x{h}, {OUT.stat().st_size // 1024} KB")
