"""SQLite storage for FoloCharge (standard library only, no extra install).
File: data/folocharge.db  (override with the FOLO_DB environment variable)."""
import os, sqlite3
from contextlib import closing

BASE = os.path.dirname(os.path.abspath(__file__))
PATH = os.environ.get('FOLO_DB') or os.path.join(BASE, 'data', 'folocharge.db')

SCHEMA = """
CREATE TABLE IF NOT EXISTS datasets(
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, filename TEXT, text TEXT NOT NULL,
  uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS acks(key TEXT PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS packs(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, chemistry TEXT DEFAULT 'NMC',
  capacity_kwh REAL DEFAULT 40, rated_cycles INTEGER DEFAULT 1500, vehicle TEXT DEFAULT '',
  installed TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS readings(
  id INTEGER PRIMARY KEY AUTOINCREMENT, pack_id INTEGER NOT NULL REFERENCES packs(id) ON DELETE CASCADE,
  day TEXT, cycle INTEGER NOT NULL, voltage REAL, temperature REAL, ir REAL, soh_measured REAL);
CREATE INDEX IF NOT EXISTS ix_readings_pack ON readings(pack_id, cycle);
"""

def conn():
    os.makedirs(os.path.dirname(PATH), exist_ok=True)
    c = sqlite3.connect(PATH)
    c.row_factory = sqlite3.Row
    c.execute('PRAGMA foreign_keys=ON')
    return c

def init():
    with closing(conn()) as c:
        c.executescript(SCHEMA); c.commit()

def rows(sql, args=()):
    with closing(conn()) as c:
        return [dict(r) for r in c.execute(sql, args).fetchall()]

def one(sql, args=()):
    r = rows(sql, args)
    return r[0] if r else None

def run(sql, args=()):
    """Execute one write statement, return the new row id."""
    with closing(conn()) as c:
        cur = c.execute(sql, args); c.commit(); return cur.lastrowid

def many(sql, seq):
    with closing(conn()) as c:
        c.executemany(sql, seq); c.commit()

def kv_get(k, default=None):
    r = one('SELECT v FROM kv WHERE k=?', (k,)); return r['v'] if r else default

def kv_set(k, v):
    run('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', (k, str(v)))
