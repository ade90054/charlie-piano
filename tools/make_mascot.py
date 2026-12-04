"""Makes the app's character images from the artwork in art/.

Each pose is scaled onto the same see-through frame (368x420, sharp on 2.5x
screens), standing on the bottom edge and centred, and saved as WebP. The
artwork for the poses wasn't drawn at quite the same scale, so each has a
size factor that keeps Charlie the same size when the app switches pose.
It uses Playwright's Chromium, so no extra packages.

Run: .venv\\Scripts\\python tools\\make_mascot.py
"""
import base64
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
W, H = 368, 420
# output name: (artwork file, height as a share of the frame)
POSES = {
    "charlie": ("Charlie_main.png", 1.0),
    "charlie-talking": ("Charlie_Talking.png", 1.0),
    "charlie-thinking": ("Charlie_Thinking.png", 1.0),
    "charlie-oops": ("Charlie_Oops.png", 1.0),
    "charlie-wow": ("Charlie_WoW.png", 1.0),
}

JS = """async ([src, W, H, share]) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  const h = Math.round(H * share);
  const w = Math.round((img.width * h) / img.height);
  // Halve in steps for a clean downscale, then draw at the final size.
  let cur = img, cw = img.width, ch = img.height;
  while (ch / 2 >= h) {
    const c = new OffscreenCanvas(Math.round(cw / 2), Math.round(ch / 2));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, c.width, c.height);
    cur = c; cw = c.width; ch = c.height;
  }
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(cur, Math.round((W - w) / 2), H - h, w, h);
  return c.toDataURL('image/webp', 0.9);
}"""

out_dir = ROOT / "img"
out_dir.mkdir(exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_page()
    for name, (file, share) in POSES.items():
        src = "data:image/png;base64," + base64.b64encode((ROOT / "art" / file).read_bytes()).decode()
        url = page.evaluate(JS, [src, W, H, share])
        out = out_dir / f"{name}.webp"
        out.write_bytes(base64.b64decode(url.split(",", 1)[1]))
        print(f"{out.relative_to(ROOT)}: {out.stat().st_size // 1024} KB")
    b.close()
