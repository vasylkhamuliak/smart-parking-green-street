from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import secrets
import webbrowser

import cv2

from measure import check_pairs, validate
from storage import require, save

HERE = Path(__file__).resolve().parent


def server(frames, plan, port):
    token = secrets.token_hex(32)
    host = f"127.0.0.1:{port}"
    page = (HERE / "page.html").read_bytes()
    fonts = HERE.parents[1] / "apps/web/public/fonts"
    assets = {
        f"/{face}-{lang}.woff2": (fonts / f"{face}-{lang}.woff2").read_bytes()
        for face in ("Golos", "NotoSerifDisplay")
        for lang in ("latin", "cyrillic")
    }

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def respond(self, status, content=b"", mime="application/json"):
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'none'; connect-src 'self'; "
                "font-src 'self'; img-src blob:; style-src 'unsafe-inline'; "
                "script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
            )
            self.end_headers()
            self.wfile.write(content)

        def handle_request(self):
            try:
                require(self.headers.get("Host") == host)
                if self.path == "/" and self.command == "GET":
                    return self.respond(200, page, "text/html; charset=utf-8")
                if self.path in assets and self.command == "GET":
                    return self.respond(200, assets[self.path], "font/woff2")
                require(secrets.compare_digest(self.headers.get("X-Key", ""), token))
                _, route, idx = self.path.split("/")
                require(idx.isdecimal() and int(idx) < len(frames))
                image, path = frames[int(idx)]
                require(not path.is_symlink())
                if self.command == "POST":
                    require(
                        self.headers.get("Origin") == "http://" + host
                        and route in ("labels", "check")
                    )
                    size = int(self.headers["Content-Length"])
                    require(0 < size <= 500000)
                    labels = json.loads(self.rfile.read(size))
                    if route == "check":
                        _, residual = check_pairs(labels["pairs"], image, plan)
                        return self.respond(
                            200, json.dumps(dict(residual=residual)).encode()
                        )
                    validate(labels, image, plan)
                    save(path, labels)
                    return self.respond(204)
                if route == "image":
                    return self.respond(
                        200, cv2.imencode(".png", image)[1].tobytes(), "image/png"
                    )
                require(route == "labels")
                labels = json.loads(path.read_bytes()) if path.exists() else None
                if labels is not None:
                    validate(labels, image, plan)
                self.respond(
                    200,
                    json.dumps(
                        dict(plan=plan, labels=labels, count=len(frames))
                    ).encode(),
                )
            except Exception:
                self.respond(400)

        do_GET = do_POST = handle_request

    return ThreadingHTTPServer(("127.0.0.1", port), Handler), f"http://{host}/#{token}"


def serve(frames, plan, port):
    http, url = server(frames, plan, port)
    with http:
        require(webbrowser.open(url))
        http.serve_forever()
