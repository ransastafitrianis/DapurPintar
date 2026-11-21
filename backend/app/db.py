"""SQLite: database resep, pengguna, kunci enkripsi, metrik, telemetri."""
import sqlite3
from contextlib import contextmanager

from .config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',          -- 'user' | 'creator'
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  ingredients TEXT NOT NULL DEFAULT '[]',     -- JSON array
  creator_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'processing',  -- processing | ready | failed
  error TEXT,
  source_path TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  no INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  start_s REAL NOT NULL,
  end_s REAL NOT NULL,
  cook_seconds INTEGER NOT NULL DEFAULT 0,    -- "tumis 5 menit" = 300
  duration_s REAL,                            -- durasi klip hasil pemrosesan
  ref_size_bytes INTEGER,                     -- ukuran klip referensi (sebelum kompresi)
  key_hex TEXT,                               -- kunci AES-128 (32 hex)
  status TEXT NOT NULL DEFAULT 'pending',     -- pending | processing | ready | failed
  error TEXT,
  UNIQUE (recipe_id, no)
);

CREATE TABLE IF NOT EXISTS step_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  step_id INTEGER NOT NULL REFERENCES steps(id) ON DELETE CASCADE,
  height INTEGER NOT NULL,
  width INTEGER NOT NULL,
  size_bytes INTEGER NOT NULL,                -- total ukuran segmen HLS rendition ini
  bitrate_kbps REAL NOT NULL,
  psnr REAL,
  ssim REAL,
  UNIQUE (step_id, height)
);

CREATE TABLE IF NOT EXISTS telemetry (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  recipe_id INTEGER,
  mode TEXT NOT NULL,                         -- 'per_step' | 'full'
  startup_ms REAL,
  rebuffer_count INTEGER,
  bytes_downloaded INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


def init_db():
    with connect() as c:
        c.executescript(SCHEMA)


@contextmanager
def db():
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def get_db():
    """Dependency FastAPI."""
    with db() as conn:
        yield conn
