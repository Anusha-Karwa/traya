"""Runs the Traya dashboard on your computer, with GPT through OpenRouter.

    OPENROUTER_API_KEY=... python3 server.py      then open http://127.0.0.1:8000/

The page is app/index.html, the same file published as the claude.ai artifact.
local/claude-shim.js is loaded in front of it and stands in for the artifact runtime:
audits go to OPENROUTER_MODEL (default openai/gpt-5.6-luna), and calls, rules and
reports are saved as JSON files in data/ (gitignored: they hold customer data).
The API key stays on this server and is never sent to the browser.
"""
import json
import os
import re
import threading
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent
APP = ROOT / "app"
SHIM = ROOT / "local" / "claude-shim.js"
DATA = Path(os.environ.get("TRAYA_DATA_DIR", ROOT / "data"))
MODEL = os.environ.get("OPENROUTER_MODEL", "openai/gpt-5.6-luna")
MAX_TOKENS = int(os.environ.get("OPENROUTER_MAX_TOKENS", "40000"))
# How much the model thinks before answering: none, minimal, low, medium, high or xhigh.
# Without it the model answers straight away, which is much weaker on a 99-check rubric.
REASONING = os.environ.get("OPENROUTER_REASONING", "medium").strip().lower()
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
SEGMENT = re.compile(r"^[A-Za-z0-9_.\-]{1,200}$")
LOCK = threading.Lock()


def db_path(parts):
    """Maps collection/doc/... to data/collection/doc.json, refusing anything else."""
    if not parts or not all(SEGMENT.match(p) and p not in (".", "..") for p in parts):
        raise ValueError("Invalid database path")
    return DATA.joinpath(*parts)


def seed_calibration_rules():
    """Copies the repository's calibration rules into a new data/ folder.

    The claude.ai version kept its CAL rules in its own database; calibration/calibration_rules.json
    is the export of those rules. Without them the prompt goes out with no calibration rules and
    the audits differ from the claude.ai results. Rules already in data/cal are never overwritten.
    """
    source = ROOT / "calibration" / "calibration_rules.json"
    target = DATA / "cal"
    if not source.exists():
        return 0
    added = 0
    for rule in json.loads(source.read_text(encoding="utf-8")):
        rid = rule.get("id", "")
        if not SEGMENT.match(rid):
            continue
        file = target / f"{rid}.json"
        if not file.exists():
            target.mkdir(parents=True, exist_ok=True)
            file.write_text(json.dumps(rule, ensure_ascii=False), encoding="utf-8")
            added += 1
    return added


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(APP), **kwargs)

    def log_message(self, fmt, *args):
        if "/api/db/" not in self.path:
            super().log_message(fmt, *args)

    # ---------- page ----------
    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in ("/", "/index.html"):
            html = (APP / "index.html").read_text(encoding="utf-8")
            html = html.replace("<head>", '<head><script src="/claude-shim.js"></script>', 1)
            html = html.replace("calls and rules are saved on this computer", f"saved on this computer · {MODEL} · reasoning {REASONING or 'none'}")
            return self.send(200, html.encode(), "text/html; charset=utf-8")
        if path == "/claude-shim.js":
            return self.send(200, SHIM.read_bytes(), "text/javascript; charset=utf-8")
        if path.startswith("/api/db/"):
            return self.db("GET")
        super().do_GET()

    def do_PUT(self):
        self.db("PUT") if self.path.startswith("/api/db/") else self.send_error(404)

    def do_DELETE(self):
        self.db("DELETE") if self.path.startswith("/api/db/") else self.send_error(404)

    def do_POST(self):
        if self.path != "/api/sample":
            return self.send_error(404)
        key = os.environ.get("OPENROUTER_API_KEY")
        if not key:
            return self.json(503, {"error": "OPENROUTER_API_KEY is not set: stop the server, set it, and start it again.", "code": "missing_api_key"})
        try:
            payload = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            messages = payload["messages"]
        except Exception:
            return self.json(400, {"error": "Bad request"})
        request = {"model": MODEL, "messages": messages, "max_tokens": MAX_TOKENS, "stream": True}
        if REASONING and REASONING != "none":
            request["reasoning"] = {"effort": REASONING, "exclude": True}
        body = json.dumps(request).encode()
        req = urllib.request.Request(OPENROUTER_URL, data=body, method="POST", headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "X-Title": "Presale Auto-QA dashboard",
        })
        try:
            upstream = urllib.request.urlopen(req, timeout=600)
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode(errors="replace")
            try:
                detail = json.loads(detail)["error"]["message"]
            except Exception:
                pass
            return self.json(exc.code, {"error": f"OpenRouter: {detail}", "code": "rate_limited" if exc.code == 429 else "model_error"})
        except Exception as exc:
            return self.json(502, {"error": f"Could not reach OpenRouter: {exc}", "code": "network"})
        # pass OpenRouter's event stream straight through; the shim reads it
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        try:
            with upstream:
                for line in upstream:
                    self.wfile.write(line)
                    if line.strip() == b"":
                        self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass  # the page stopped the request

    # ---------- database ----------
    def db(self, method):
        try:
            parts = [unquote(p) for p in self.path.split("?", 1)[0][len("/api/db/"):].split("/") if p]
            target = db_path(parts)
            if len(parts) % 2 == 1:  # a collection
                if method != "GET":
                    return self.json(405, {"error": "Only reading a whole collection is supported"})
                docs = []
                if target.is_dir():
                    for f in sorted(target.glob("*.json")):
                        try:
                            docs.append({"id": f.stem, "data": json.loads(f.read_text(encoding="utf-8"))})
                        except ValueError:
                            pass
                return self.json(200, {"docs": docs})
            file = target.with_name(target.name + ".json")
            if method == "GET":
                data = json.loads(file.read_text(encoding="utf-8")) if file.exists() else None
                return self.json(200, {"data": data})
            if method == "DELETE":
                with LOCK:
                    file.unlink(missing_ok=True)
                return self.json(200, {"ok": True})
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            data = body.get("data")
            with LOCK:
                if body.get("merge") and file.exists():
                    data = {**json.loads(file.read_text(encoding="utf-8")), **data}
                file.parent.mkdir(parents=True, exist_ok=True)
                tmp = file.with_suffix(".tmp")
                tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
                tmp.replace(file)
            return self.json(200, {"ok": True})
        except ValueError as exc:
            return self.json(400, {"error": str(exc)})
        except Exception as exc:
            return self.json(500, {"error": f"Could not save: {exc}"})

    # ---------- replies ----------
    def json(self, status, payload):
        self.send(status, json.dumps(payload).encode(), "application/json")

    def send(self, status, data, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    if not os.environ.get("OPENROUTER_API_KEY"):
        print("Warning: OPENROUTER_API_KEY is not set, so audits will fail.")
    added = seed_calibration_rules()
    if added:
        print(f"Added {added} calibration rules from calibration/calibration_rules.json")
    print(f"Model: {MODEL} via OpenRouter · reasoning {REASONING or 'none'} · saving to {DATA}")
    print(f"Dashboard: http://127.0.0.1:{port}/")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
