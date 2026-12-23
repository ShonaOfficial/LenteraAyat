-- Skema database Cloudflare D1 untuk Lentera Ayat (Cloudflare Pages Functions)
-- Jalankan sekali di D1 Database Anda (binding name: DB)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  picture TEXT DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS user_progress (
  user_id TEXT PRIMARY KEY,
  bookmarks_json TEXT NOT NULL DEFAULT '[]',
  last_read_json TEXT,
  tasbih_json TEXT,
  murotal_json TEXT,
  prefs_json TEXT,
  murotal_seconds INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS custom_dzikir (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  arab TEXT NOT NULL,
  latin TEXT NOT NULL DEFAULT '',
  arti TEXT NOT NULL DEFAULT '',
  target INTEGER NOT NULL DEFAULT 33,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS global_stats (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  total_dzikir INTEGER NOT NULL DEFAULT 0,
  total_murotal_seconds INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO global_stats (id, total_dzikir, total_murotal_seconds)
VALUES (1, 0, 0);
