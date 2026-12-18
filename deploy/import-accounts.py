"""Idempotent HVAC account import: hashes only, no session sharing or password output."""
from pathlib import Path
import sqlite3
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1] / 'backend'))
from store import SessionStore

source,target=map(Path,sys.argv[1:3])
store=SessionStore(str(target))
if source.is_file():
    db=sqlite3.connect(source.resolve().as_uri()+'?mode=ro',uri=True)
    rows=db.execute('SELECT email,fname,lname,ipaddress,login_count,pw_hash FROM users').fetchall()
    with store._db:
        store._db.executemany('INSERT OR IGNORE INTO users(email,fname,lname,ipaddress,login_count,pw_hash) VALUES (?,?,?,?,?,?)',rows)
    print(f'Imported {len(rows)} HVAC account records; existing Synova accounts unchanged.')
    db.close()
store.close()
