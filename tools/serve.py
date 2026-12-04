"""Local web server for trying the app, with caching turned off.

Python's plain http.server lets the browser keep old copies of the JS files,
so after a change the page can still run the previous version. This one tells
the browser to check for a new copy every time.

Run: .venv\\Scripts\\python tools\\serve.py   (then open http://localhost:8020)
"""
import functools
import http.server
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8020


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


NoCache.extensions_map = {**NoCache.extensions_map, ".js": "text/javascript", ".webmanifest": "application/manifest+json"}
handler = functools.partial(NoCache, directory=str(ROOT))
with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler) as srv:
    print(f"Serving Charlie - Piano Man at http://localhost:{PORT}")
    srv.serve_forever()
