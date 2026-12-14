#!/usr/bin/env python3
"""Optional last-resort proxy. The site itself is static.

The emulator is WebAssembly in the browser. The public archives do not
send CORS headers, and the copyrighted ROM, cassette, and CP/M disk are
not copied into this tree, so a plain static host cannot one-click them.
Drop the files on the page instead. Run this only when you want
/fetch?url= to pull an allow-listed archive URL for you.
"""

import errno
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOSTS = {
    "cpmarchives.classiccmp.org",
    "electrickery.hosting.philpem.me.uk",
    "www.tim-mann.org",
}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/fetch":
            return super().do_GET()
        query = urllib.parse.parse_qs(parsed.query)
        raw = (query.get("url") or [""])[0]
        target = urllib.parse.urlparse(raw)
        if target.scheme not in ("http", "https") or target.hostname not in HOSTS:
            self.send_error(403, "host is not an allow-listed archive")
            return
        req = urllib.request.Request(raw, headers={"User-Agent": "TRS80Desk/1.0 (educational emulator)"})
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                body = resp.read()
                ctype = resp.headers.get("Content-Type", "application/octet-stream")
        except Exception as exc:
            self.send_error(502, str(exc))
            return
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    ThreadingHTTPServer.allow_reuse_address = True
    httpd = None
    port = 8765
    last = None
    for port in range(8765, 8785):
        try:
            httpd = ThreadingHTTPServer(("0.0.0.0", port), Handler)
            break
        except OSError as exc:
            last = exc
            if exc.errno != errno.EADDRINUSE:
                raise
            httpd = None
    if httpd is None:
        raise SystemExit(f"No free port from 8765 through 8784 ({last}).")
    print(f"TRS-80 Desk at http://127.0.0.1:{port}/", flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
    main()
