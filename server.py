"""SupportMind's optional single-machine workspace server."""
import http.client
import re
import secrets
import sqlite3
from datetime import timedelta
from pathlib import Path

from flask import Flask, abort, request, send_from_directory, session

import documents
import drafts
import storage

ROOT = Path(__file__).resolve().parent


def create_app(database=None):
    app = Flask(__name__, static_folder=None)
    db = Path(database) if database else ROOT / "instance" / "desk.sqlite3"
    db.parent.mkdir(exist_ok=True, parents=True)
    storage.initialize(db)
    app.config.update(
        SECRET_KEY=secrets.token_bytes(32),
        SESSION_COOKIE_NAME="supportmind_local",
        SESSION_COOKIE_SAMESITE="Strict",
        SESSION_COOKIE_HTTPONLY=True,
        PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
        MAX_CONTENT_LENGTH=6 * 1024 * 1024,
        MAX_FORM_PARTS=3,
        TRUSTED_HOSTS=["localhost", "127.0.0.1"],
    )

    @app.before_request
    def guard():
        if request.method not in ("GET", "HEAD"):
            if request.headers.get("X-SupportMind") != "workspace":
                abort(403)
            if request.headers.get("Origin", request.host_url.rstrip("/")) != request.host_url.rstrip("/"):
                abort(403)
        if request.path.startswith("/api/") and request.endpoint not in ("login", "register"):
            if "uid" not in session:
                return {"error": "Sign in to your local workspace."}, 401

    @app.after_request
    def headers(response):
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; frame-ancestors 'none'; form-action 'self'; "
            "base-uri 'none'; object-src 'none'"
        )
        return response

    @app.get("/")
    def home():
        return (ROOT / "index.html").read_text(encoding="utf-8").replace(
            "<!-- workspace -->", '<script defer src="workspace.js"></script>')

    @app.get("/<filename>")
    def asset(filename):
        if filename not in {"style.css", "engine.js", "queue.js", "workspace.js", "app.js"}:
            abort(404)
        return send_from_directory(ROOT, filename)

    def body():
        value = request.get_json(silent=True)
        if not isinstance(value, dict):
            abort(400)
        return value

    def sign_in(new):
        data = body()
        username, password = data.get("username"), data.get("password")
        if not isinstance(username, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{3,32}", username):
            return {"error": "Use 3–32 letters, numbers, underscores or hyphens."}, 400
        if not isinstance(password, str) or not 12 <= len(password) <= 128:
            return {"error": "Use a password of 12–128 characters."}, 400
        username = username.lower()
        try:
            action = storage.register if new else storage.authenticate
            uid = action(db, username, password)
        except sqlite3.IntegrityError:
            return {"error": "Username unavailable."}, 409
        if uid is None:
            return {"error": "Check your username and password."}, 401
        session.clear()
        session.permanent = True
        session["uid"] = uid
        return storage.load(db, uid)

    @app.post("/api/register")
    def register():
        return sign_in(True)

    @app.post("/api/login")
    def login():
        return sign_in(False)

    @app.post("/api/logout")
    def logout():
        session.clear()
        return {"ok": True}

    @app.get("/api/workspace")
    def workspace():
        return storage.load(db, session["uid"])

    @app.put("/api/workspace")
    def update():
        value = body()
        if value.get("username") != storage.load(db, session["uid"])["username"]:
            return {"error": "Account changed in another tab. Reload."}, 409
        try:
            saved = storage.save(db, session["uid"], value.get("revision"), value.get("data"))
        except ValueError:
            return {"error": "Workspace contains invalid or oversized fields."}, 400
        if not saved:
            return {"error": "Another tab saved changes. Copy your edits and reload."}, 409
        return {"revision": value["revision"] + 1}

    @app.post("/api/pdf")
    def pdf():
        file = request.files.get("document")
        if not file:
            return {"error": "Choose a PDF."}, 400
        try:
            return {"passages": documents.excerpts(file.read(), file.filename)}
        except ValueError as exc:
            return {"error": str(exc)}, 400
        except (RuntimeError, documents.pymupdf.FileDataError):
            return {"error": "Could not read the PDF."}, 400

    @app.post("/api/draft")
    def draft():
        data = body()
        question, answer = data.get("question"), data.get("answer")
        if not all(isinstance(s, str) and 0 < len(s.strip()) <= 2800 for s in (question, answer)):
            return {"error": "A ticket and an approved answer are required."}, 400
        try:
            text = drafts.generate(question, answer)
        except (OSError, ValueError, http.client.HTTPException):
            return {"error": "Local model unavailable. Your original draft is unchanged."}, 503
        if not text:
            return {"error": "The answer needs human review."}, 422
        return {"reply": text}

    @app.errorhandler(413)
    def too_large(_):
        return {"error": "Upload too large. Choose a PDF up to 5 MB."}, 413

    return app


if __name__ == "__main__":
    create_app().run(host="127.0.0.1", port=5078, debug=False)
