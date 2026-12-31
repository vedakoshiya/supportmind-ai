"""Opt-in real HTTP checks with a temporary account, a PDF and a live local model."""
import secrets
import tempfile
import threading
from contextlib import contextmanager
from pathlib import Path

import httpx
import pymupdf

from launch import bind, create_app, local_model, ready


@contextmanager
def serve():
    with tempfile.TemporaryDirectory() as tmp, bind(create_app(Path(tmp) / "smoke.db")) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


def check():
    with local_model() as port, serve() as url, httpx.Client(
        base_url=url, headers={"X-SupportMind": "workspace", "Origin": url},
        trust_env=False, timeout=100
    ) as client:
        assert 'src="workspace.js"' in client.get("/").raise_for_status().text
        assert client.get("/api/workspace").status_code == 401
        credentials = dict(username="trial", password=secrets.token_urlsafe(24))
        client.post("/api/register", json=credentials).raise_for_status()
        client.post("/api/logout").raise_for_status()
        assert client.get("/api/workspace").status_code == 401
        client.post("/api/login", json=credentials).raise_for_status()
        print("PASS registration, logout and login on", url, flush=True)
        with pymupdf.open() as pdf:
            pdf.new_page().insert_text((50, 80), "Go to Settings, select Billing and choose Download invoice.")
            raw = pdf.tobytes()
        uploaded = client.post("/api/pdf", files={"document": ("Policy.pdf", raw, "application/pdf")})
        article = uploaded.raise_for_status().json()["passages"][0]
        assert "Billing" in article["answer"] and "p. 1" in article["title"]
        ticket = dict(name="Sample", subject="Invoice", body="Where can I get my invoice?", id=1, done=False)
        data = {"tickets": [ticket], "custom": [article]}
        client.put("/api/workspace", json=dict(username="trial", revision=0, data=data)).raise_for_status()
        assert client.get("/api/workspace").json()["data"] == data
        print("PASS PDF upload, page reference, save and reload", flush=True)
        assert ready(port), "Ollama is unavailable"
        reply = client.post("/api/draft", json=dict(question=ticket["body"], answer=article["answer"]))
        print("Model response:", reply.json(), flush=True)
        text = reply.raise_for_status().json()["reply"].lower()
        assert all(term in text for term in ("billing", "invoice", "settings"))
        print("PASS real model included the required steps")


if __name__ == "__main__":
    check()
