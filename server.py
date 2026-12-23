"""Runs the Traya dashboard on your computer, with GPT through the OpenAI API.

    OPENAI_API_KEY=... python3 server.py      then open http://127.0.0.1:8000/

The page is app/index.html, the same file published as the claude.ai artifact.
local/claude-shim.js is loaded in front of it and stands in for the artifact runtime:
audits go to OPENAI_MODEL (default gpt-5.6-luna), and calls, rules and
reports are saved as JSON files in data/ (gitignored: they hold customer data).
The API key is read from the environment (never from a file in this repository),
stays on this server and is never sent to the browser.
"""
import json
import os
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent
APP = ROOT / "app"
SHIM = ROOT / "local" / "claude-shim.js"
DATA = Path(os.environ.get("TRAYA_DATA_DIR", ROOT / "data"))
MODEL = os.environ.get("OPENAI_MODEL", "gpt-5.6-luna")
MAX_TOKENS = int(os.environ.get("OPENAI_MAX_TOKENS", "40000"))
# How much the model thinks before answering: none, minimal, low, medium, high or xhigh.
# Without it the model answers straight away, which is much weaker on a 99-check rubric.
REASONING = os.environ.get("OPENAI_REASONING", "medium").strip().lower()
OPENAI_URL = "https://api.openai.com/v1/chat/completions"
SEGMENT = re.compile(r"^[A-Za-z0-9_.\-]{1,200}$")
LOCK = threading.Lock()

# The framework comes from a Google Sheet shared as "Anyone with the link can view".
# Its link is kept out of the repository: put it in framework_sheet.txt (gitignored)
# or in the TRAYA_FRAMEWORK_SHEET environment variable.
SHEET_FILE = ROOT / "framework_sheet.txt"
BUILT = DATA / "framework"  # prompt.txt and rubric.json built from the sheet
REFRESH_EVERY = 30  # seconds: reloading the page fetches the sheet again after this
FRAMEWORK = {"source": "repository copy", "at": None, "error": None, "checked": 0.0}
FW_LOCK = threading.Lock()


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


def sheet_id():
    link = os.environ.get("TRAYA_FRAMEWORK_SHEET", "").strip()
    if not link and SHEET_FILE.exists():
        link = SHEET_FILE.read_text(encoding="utf-8-sig").strip()
    m = re.search(r"/spreadsheets/d/([A-Za-z0-9_-]{20,})", link) or re.fullmatch(r"([A-Za-z0-9_-]{20,})", link)
    return m.group(1) if m else None


def refresh_framework(force=False):
    """Downloads the framework sheet and rebuilds prompt.txt and rubric.json from it.

    On any failure the last good build (or the repository copy in app/) stays in use.
    """
    with FW_LOCK:
        if not force and time.time() - FRAMEWORK["checked"] < REFRESH_EVERY:
            return
        FRAMEWORK["checked"] = time.time()
        sid = sheet_id()
        if not sid:
            FRAMEWORK.update(error="no Google Sheet link set (framework_sheet.txt)")
            return
        try:
            url = f"https://docs.google.com/spreadsheets/d/{sid}/export?format=xlsx"
            with urllib.request.urlopen(url, timeout=60) as response:
                data = response.read()
            if not data.startswith(b"PK"):
                raise RuntimeError("the sheet is not shared as 'Anyone with the link can view'")
            work = DATA / "framework_build"
            work.mkdir(parents=True, exist_ok=True)
            (work / "framework.xlsx").write_bytes(data)
            # -E, not -I: isolated mode also hides packages installed with "pip install --user"
            # (where macOS puts openpyxl), so the build could not find openpyxl.
            result = subprocess.run(
                [sys.executable, "-E", "-X", "utf8", str(ROOT / "build" / "build_prompt.py"), str(work / "framework.xlsx"), str(work),
                 str(ROOT / "build" / "base_prompt_v4.txt"), str(ROOT / "build" / "bau_forms.json")],
                capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120)
            if result.returncode != 0:
                last = (result.stderr.strip().splitlines() or ["unknown error"])[-1]
                if "openpyxl" in result.stderr:
                    last = "openpyxl is not installed: run  python -m pip install openpyxl"
                raise RuntimeError(f"could not build from the sheet: {last}")
            BUILT.mkdir(parents=True, exist_ok=True)
            for name in ("prompt.txt", "rubric.json"):
                (work / name).replace(BUILT / name)
            FRAMEWORK.update(source="Google Sheet", at=time.strftime("%d %b %H:%M"), error=None)
        except Exception as exc:
            FRAMEWORK.update(error=str(exc))
        if FRAMEWORK["error"]:
            FRAMEWORK["source"] = "last copy from the Google Sheet" if framework_dir() == BUILT else "repository copy"
            print(f"Framework: {FRAMEWORK['error']} — using the {FRAMEWORK['source']}")


def framework_dir():
    """Where prompt.txt and rubric.json are served from.

    A fresh build from the sheet wins. When the sheet cannot be built, the newer of the last sheet build and the
    repository copy (app/) is used, so an update pulled from GitHub (a new scoring guide) is not hidden behind an
    older sheet build.
    """
    built = BUILT / "prompt.txt"
    if not built.exists():
        return APP
    if FRAMEWORK["error"] and (APP / "prompt.txt").stat().st_mtime > built.stat().st_mtime:
        return APP
    return BUILT


def framework_label():
    if FRAMEWORK["source"] == "Google Sheet":
        return f"framework: Google Sheet, fetched {FRAMEWORK['at']}"
    return f"framework: {FRAMEWORK['source']} (sheet not read: {FRAMEWORK['error']})"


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
            refresh_framework()
            html = (APP / "index.html").read_text(encoding="utf-8")
            html = html.replace("<head>", '<head><script src="/claude-shim.js"></script>', 1)
            html = html.replace("calls and rules are saved on this computer", f"saved on this computer · {MODEL} · reasoning {REASONING or 'none'} · {framework_label()}")
            return self.send(200, html.encode(), "text/html; charset=utf-8")
        if path in ("/prompt.txt", "/rubric.json") and (framework_dir() / path[1:]).exists():
            kind = "text/plain; charset=utf-8" if path.endswith(".txt") else "application/json"
            return self.send(200, (framework_dir() / path[1:]).read_bytes(), kind)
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
        if self.path == "/api/new-batch":
            return self.new_batch()
        if self.path != "/api/sample":
            return self.send_error(404)
        key = os.environ.get("OPENAI_API_KEY")
        if not key:
            return self.json(503, {"error": "OPENAI_API_KEY is not set: stop the server, set it, and start it again.", "code": "missing_api_key"})
        try:
            payload = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            messages = payload["messages"]
        except Exception:
            return self.json(400, {"error": "Bad request"})
        # reasoning models take max_completion_tokens (not max_tokens) and reasoning_effort
        request = {"model": MODEL, "messages": messages, "max_completion_tokens": MAX_TOKENS, "stream": True}
        if REASONING:
            request["reasoning_effort"] = REASONING
        body = json.dumps(request).encode()
        req = urllib.request.Request(OPENAI_URL, data=body, method="POST", headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        })
        try:
            upstream = urllib.request.urlopen(req, timeout=600)
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode(errors="replace")
            try:
                detail = json.loads(detail)["error"]["message"]
            except Exception:
                pass
            return self.json(exc.code, {"error": f"OpenAI: {detail}", "code": "rate_limited" if exc.code == 429 else "model_error"})
        except Exception as exc:
            return self.json(502, {"error": f"Could not reach OpenAI: {exc}", "code": "network"})
        # pass OpenAI's event stream straight through; the shim reads it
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

    # ---------- start a new batch ----------
    def new_batch(self):
        """Moves this batch's calls, reports and comparisons to data/archive/<time>/.

        Nothing is deleted: the folder can be moved back. Calibration rules (cal), the framework,
        and the framework notes (meta/state, meta/edges_*) stay, because they apply to every batch.
        """
        stamp = time.strftime("%Y-%m-%d_%H%M%S")
        dest = DATA / "archive" / stamp
        moved = 0
        try:
            with LOCK:
                for name in ("calls", "index", "reports", "reportidx", "comparisons", "meta"):
                    src = DATA / name
                    if not src.is_dir():
                        continue
                    for f in src.glob("*.json"):
                        if name == "meta" and (f.stem == "state" or f.stem.startswith("edges_")):
                            continue
                        (dest / name).mkdir(parents=True, exist_ok=True)
                        f.replace(dest / name / f.name)
                        moved += 1
            return self.json(200, {"ok": True, "moved": moved, "archive": str(dest) if moved else None})
        except Exception as exc:
            return self.json(500, {"error": f"Could not start a new batch: {exc}"})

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
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass  # the page stopped waiting


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    if not os.environ.get("OPENAI_API_KEY"):
        print("Warning: OPENAI_API_KEY is not set, so audits will fail.")
    added = seed_calibration_rules()
    if added:
        print(f"Added {added} calibration rules from calibration/calibration_rules.json")
    refresh_framework(force=True)
    if FRAMEWORK["source"] == "Google Sheet":
        print(f"Framework: read from the Google Sheet at {FRAMEWORK['at']}")
    print(f"Model: {MODEL} via the OpenAI API · reasoning {REASONING or 'none'} · saving to {DATA}")
    print(f"Dashboard: http://127.0.0.1:{port}/")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
