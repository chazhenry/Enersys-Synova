"""Reuse HVAC-Sim's account schema, password/session policy and rate limiting."""
import os
import sqlite3
import threading
from pathlib import Path
from auth_store import AuthStoreMixin, AUTH_SCHEMA


class SessionStore(AuthStoreMixin):
    def __init__(self, path=None):
        path = path or os.environ.get('SYNOVA_DB', str(Path(__file__).parent / 'synova.db'))
        if path != ':memory:':
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        self._db.execute('PRAGMA foreign_keys=ON')
        self._db.executescript(AUTH_SCHEMA)
        self._db.executescript('''
            CREATE TABLE IF NOT EXISTS chat_replies (
              id TEXT PRIMARY KEY, user_id INTEGER, prompt TEXT, reply TEXT, provider TEXT, created_at REAL);
            CREATE TABLE IF NOT EXISTS feedback (
              reply_id TEXT, user_id INTEGER, rating INTEGER, note TEXT,
              PRIMARY KEY(reply_id,user_id));
            CREATE TABLE IF NOT EXISTS visits (
              id INTEGER PRIMARY KEY, user_id INTEGER, event TEXT, app_version TEXT, created_at REAL);
        ''')

    def close(self):
        self._db.close()
