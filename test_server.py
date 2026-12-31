"""Run with python -m unittest -v. Every test uses a disposable database."""
import io
import secrets
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pymupdf

from server import create_app

HEADERS = {"X-SupportMind": "workspace"}
SAMPLE = {"tickets": [{"name": "Demo", "subject": "Refund", "body": "Return an item",
                       "id": 1, "done": False}], "custom": []}


class WorkspaceTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "support.sqlite3"
        self.app = create_app(self.db)
        self.app.testing = True
        self.client = self.app.test_client()
        self.credentials = {"username": "demo", "password": secrets.token_hex(16)}

    def post(self, url, data=None):
        return self.client.post("/api/" + url, json=data, headers=HEADERS)

    def register(self):
        self.assertEqual(self.post("register", self.credentials).status_code, 200)

    def save(self, data=SAMPLE, revision=0, username="demo"):
        return self.client.put("/api/workspace", headers=HEADERS,
                               json=dict(data=data, revision=revision, username=username))

    def test_assets_and_database_boundary(self):
        self.assertIn(b"workspace.js", self.client.get("/").data)
        for name in ("app.js", "workspace.js", "queue.js", "engine.js", "style.css"):
            with self.client.get("/" + name) as response:
                self.assertEqual(response.status_code, 200)
        for path in ["/server.py", "/instance/desk.sqlite3", "/storage.py"]:
            self.assertEqual(self.client.get(path).status_code, 404)

    def test_authentication_required(self):
        self.assertEqual(self.client.get("/api/workspace").status_code, 401)
        self.assertEqual(self.save().status_code, 401)
        self.assertEqual(self.post("draft", {}).status_code, 401)
        self.assertEqual(self.post("pdf").status_code, 401)

    def test_cross_origin_and_missing_header(self):
        self.assertEqual(self.client.post("/api/login", json=self.credentials).status_code, 403)
        response = self.client.post("/api/register", json=self.credentials,
                                    headers={**HEADERS, "Origin": "https://example.org"})
        self.assertEqual(response.status_code, 403)

    def test_signup_validation_and_duplicates(self):
        self.assertEqual(self.post("register", {"username": "abc", "password": "short"}).status_code, 400)
        self.register()
        self.assertEqual(self.post("register", self.credentials).status_code, 409)
        self.assertNotIn(self.credentials["password"].encode(), self.db.read_bytes())

    def test_login_and_storage_across_restart(self):
        self.register()
        self.assertEqual(self.save().json, {"revision": 1})
        self.post("logout")
        self.assertEqual(self.client.get("/api/workspace").status_code, 401)
        self.client = create_app(self.db).test_client()
        wrong = {**self.credentials, "password": secrets.token_hex(12)}
        self.assertEqual(self.post("login", wrong).status_code, 401)
        self.assertEqual(self.post("login", self.credentials).json["data"], SAMPLE)

    def test_isolation_and_old_tabs(self):
        self.register()
        self.save()
        self.post("logout")
        second = self.post("register", {**self.credentials, "username": "second"})
        self.assertIsNone(second.json["data"])
        self.assertEqual(self.save().status_code, 409)
        self.assertIsNone(self.client.get("/api/workspace").json["data"])

    def test_revision_and_validation(self):
        self.register()
        self.assertEqual(self.save({"tickets": [], "custom": []}).status_code, 400)
        self.assertEqual(self.save(revision=-1).status_code, 400)
        self.assertEqual(self.save().status_code, 200)
        self.assertEqual(self.save().status_code, 409)

    def upload(self, raw):
        return self.client.post("/api/pdf", headers=HEADERS,
                                data={"document": (io.BytesIO(raw), "Policy.pdf")})

    def test_pdf_extracts_page_references_without_auto_saving(self):
        self.register()
        with pymupdf.open() as pdf:
            pdf.new_page().insert_text((50, 80), "Bicycle rental is available at reception.")
            pdf.new_page().insert_text((50, 80), "Return bicycles before sunset.")
            response = self.upload(pdf.tobytes())
        items = response.json["passages"]
        self.assertEqual(len(items), 2)
        self.assertIn("p. 2", items[1]["title"])
        self.assertIn("bicycle", items[0]["terms"])
        self.assertIsNone(self.client.get("/api/workspace").json["data"])

    def test_invalid_or_empty_pdf(self):
        self.register()
        self.assertEqual(self.upload(b"fake").status_code, 400)
        with pymupdf.open() as pdf:
            pdf.new_page()
            self.assertEqual(self.upload(pdf.tobytes()).status_code, 400)

    @patch("drafts.http.client.HTTPConnection")
    def test_model_response_and_review(self, connection):
        self.register()
        payload = {"question": "Refund?", "answer": "Contact support."}
        response = connection.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = b'{"done":true,"response":"Please contact support."}'
        self.assertEqual(self.post("draft", payload).json["reply"], "Please contact support.")
        response.read.return_value = b'{"done":true,"response":"REVIEW"}'
        self.assertEqual(self.post("draft", payload).status_code, 422)
        connection.return_value.request.side_effect = TimeoutError()
        self.assertEqual(self.post("draft", payload).status_code, 503)

    def test_draft_requires_article(self):
        self.register()
        self.assertEqual(self.post("draft", {"question": "Refund?"}).status_code, 400)


if __name__ == "__main__":
    unittest.main()
