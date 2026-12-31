"""Per-account snapshots with optimistic concurrency control."""
import json
import sqlite3
from contextlib import closing

from werkzeug.security import check_password_hash, generate_password_hash


def initialize(path):
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS accounts(
            id INTEGER PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            revision INTEGER NOT NULL DEFAULT 0,
            workspace TEXT
        )""")


def register(path, username, password):
    digest = generate_password_hash(password, method="scrypt")
    with closing(sqlite3.connect(path)) as db, db:
        return db.execute(
            "INSERT INTO accounts(username,password_hash) VALUES(?,?)",
            (username, digest)
        ).lastrowid


def authenticate(path, username, password):
    with closing(sqlite3.connect(path)) as db:
        row = db.execute("SELECT id,password_hash FROM accounts WHERE username=?",
                         (username,)).fetchone()
    if row and check_password_hash(row[1], password):
        return row[0]
    return None


def load(path, user_id):
    with closing(sqlite3.connect(path)) as db:
        row = db.execute("SELECT username,revision,workspace FROM accounts WHERE id=?",
                         (user_id,)).fetchone()
    if row:
        return dict(username=row[0], revision=row[1],
                    data=json.loads(row[2]) if row[2] else None)


def valid_workspace(data):
    def fields(item, limits):
        return isinstance(item, dict) and all(
            isinstance(item.get(key), str) and 0 < len(item[key].strip())
            and len(item[key]) <= size for key, size in limits.items())

    if not isinstance(data, dict) or set(data) != {"tickets", "custom"}:
        return False
    tickets, articles = data["tickets"], data["custom"]
    if not isinstance(tickets, list) or not 1 <= len(tickets) <= 500:
        return False
    if not isinstance(articles, list) or len(articles) > 200:
        return False
    seen = set()
    for t in tickets:
        if not fields(t, {"name": 60, "subject": 120, "body": 2500}):
            return False
        if type(t.get("id")) is not int or t["id"] in seen or not 0 < t["id"] < 2**53:
            return False
        seen.add(t["id"])
        if type(t.get("done")) is not bool:
            return False
        if not isinstance(t.get("draft", ""), str) or len(t.get("draft", "")) > 8000:
            return False
    return all(fields(a, {"title": 100, "terms": 240, "answer": 2500}) for a in articles)


def save(path, user_id, revision, data):
    if type(revision) is not int or not 0 <= revision < 2**53 or not valid_workspace(data):
        raise ValueError("Invalid snapshot")
    with closing(sqlite3.connect(path)) as db, db:
        result = db.execute(
            "UPDATE accounts SET workspace=?,revision=revision+1 WHERE id=? AND revision=?",
            (json.dumps(data, allow_nan=False), user_id, revision))
        return result.rowcount == 1
