#!/usr/bin/env python3
"""Local dev server: like `python3 -m http.server`, but tells the browser not to
cache, so a normal refresh always picks up the latest HTML, CSS and JS.

    python3 serve.py          # http://localhost:5173
    python3 serve.py 8000     # another port
"""

import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
    print(f"Serving on http://localhost:{port} (no caching)")
    ThreadingHTTPServer(("", port), NoCacheHandler).serve_forever()
