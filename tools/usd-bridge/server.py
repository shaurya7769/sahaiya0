"""Local USD bridge for SAHAIYA Studio.

Runs on http://127.0.0.1:8765 and turns any OpenUSD file into a GLB the browser can show:

    GET /health                      -> {"ok": true, "usd": "0.26.11"}
    GET /convert?url=<https url>     -> model/gltf-binary (cached)
    GET /info?url=<https url>        -> JSON: meshes, triangles, physics metadata
    POST /convert  (body = .usd/.usda/.usdc/.usdz bytes, ?name=file.usd) -> GLB

Only http(s) URLs on the hosts in SAHAIYA_USD_HOSTS are fetched (default: NVIDIA's public
Omniverse content bucket). It listens on localhost only.
"""

from __future__ import annotations

import json
import os
import tempfile
import traceback
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from pxr import Usd

import usd2glb

HOSTS = set(
    os.environ.get("SAHAIYA_USD_HOSTS", "omniverse-content-production.s3-us-west-2.amazonaws.com,omniverse-content-production.s3.us-west-2.amazonaws.com").split(",")
)
PORT = int(os.environ.get("SAHAIYA_USD_PORT", "8765"))


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Expose-Headers", "X-Sahaiya-Info")

    def do_OPTIONS(self):  # noqa: N802
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _json(self, code: int, body: dict):
        data = json.dumps(body).encode()
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _glb(self, path: Path, info: dict):
        data = path.read_bytes()
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "model/gltf-binary")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Sahaiya-Info", json.dumps({k: v for k, v in info.items() if k != "physics"}))
        self.end_headers()
        self.wfile.write(data)

    def _url_param(self) -> str | None:
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        url = (q.get("url") or [None])[0]
        if not url:
            self._json(400, {"error": "missing ?url="})
            return None
        p = urllib.parse.urlparse(url)
        if p.scheme not in ("http", "https") or p.netloc not in HOSTS:
            self._json(403, {"error": f"host not allowed: {p.netloc}. Set SAHAIYA_USD_HOSTS to add it."})
            return None
        return url

    def do_GET(self):  # noqa: N802
        route = urllib.parse.urlparse(self.path).path
        try:
            if route == "/health":
                return self._json(200, {"ok": True, "usd": ".".join(map(str, Usd.GetVersion()))})
            if route in ("/convert", "/info"):
                url = self._url_param()
                if not url:
                    return None
                path, info = usd2glb.convert(url)
                return self._glb(path, info) if route == "/convert" else self._json(200, info)
            return self._json(404, {"error": "not found"})
        except Exception as exc:  # report conversion problems to the studio
            traceback.print_exc()
            return self._json(500, {"error": str(exc)})

    def do_POST(self):  # noqa: N802
        if urllib.parse.urlparse(self.path).path != "/convert":
            return self._json(404, {"error": "not found"})
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        name = Path((q.get("name") or ["upload.usd"])[0]).name
        if Path(name).suffix.lower() not in (".usd", ".usda", ".usdc", ".usdz"):
            return self._json(400, {"error": "expected a .usd, .usda, .usdc or .usdz file"})
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 512 * 1024 * 1024:
            return self._json(400, {"error": "empty or too large (max 512 MB)"})
        try:
            with tempfile.TemporaryDirectory() as tmp:
                src = Path(tmp) / name
                src.write_bytes(self.rfile.read(length))
                path, info = usd2glb.convert(str(src), Path(tmp) / "out.glb")
                return self._glb(path, info)
        except Exception as exc:
            traceback.print_exc()
            return self._json(500, {"error": str(exc)})

    def log_message(self, fmt, *args):
        print("[usd-bridge]", fmt % args)


if __name__ == "__main__":
    print(f"SAHAIYA USD bridge on http://127.0.0.1:{PORT} (OpenUSD {'.'.join(map(str, Usd.GetVersion()))})")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
