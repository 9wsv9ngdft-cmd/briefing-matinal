#!/usr/bin/env python3
"""Petit serveur local (zéro dépendance) pour tester Briefing Matinal sur Mac avec flux RSS en direct."""

import json
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "scripts"))

import update_feeds  # noqa: E402


class BriefingHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        if self.path.startswith("/api/feeds"):
            payload = update_feeds.build_feeds_payload()
            if not payload["items"]:
                fallback = ROOT / "data" / "feeds.json"
                body = fallback.read_bytes()
            else:
                body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


if __name__ == "__main__":
    port = 8080
    print(f"Briefing Matinal disponible sur http://localhost:{port}")
    ThreadingHTTPServer(("127.0.0.1", port), BriefingHandler).serve_forever()
