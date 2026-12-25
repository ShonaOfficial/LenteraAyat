-- Skema database Cloudflare D1 untuk Lentera Ayat (prefix la_* agar tidak bentrok dengan tabel lama)
-- Tabel juga dibuat otomatis oleh worker/index.js saat pertama kali dipanggil.

CREATE TABLE IF NOT EXISTS la_users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  picture TEXT DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS la_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES la_users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_la_sessions_user ON la_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_la_sessions_expires ON la_sessions(expires_at);

CREATE TABLE IF NOT EXISTS la_user_progress (
  user_id TEXT PRIMARY KEY,
  bookmarks_json TEXT NOT NULL DEFAULT '[]',
  last_read_json TEXT,
  tasbih_json TEXT,
  murotal_json TEXT,
  prefs_json TEXT,
  murotal_seconds INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES la_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS la_custom_dzikir (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  arab TEXT NOT NULL,
  latin TEXT NOT NULL DEFAULT '',
  arti TEXT NOT NULL DEFAULT '',
  target INTEGER NOT NULL DEFAULT 33,
  created_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES la_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS la_global_stats (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  total_dzikir INTEGER NOT NULL DEFAULT 0,
  total_murotal_seconds INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO la_global_stats (id, total_dzikir, total_murotal_seconds)
VALUES (1, 0, 0);

CREATE TABLE IF NOT EXISTS la_dzikir_submissions (
  id TEXT PRIMARY KEY,
  source_item_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'doa',
  category TEXT NOT NULL DEFAULT 'Doa Harian',
  title TEXT NOT NULL,
  arab TEXT NOT NULL DEFAULT '',
  latin TEXT NOT NULL DEFAULT '',
  arti TEXT NOT NULL DEFAULT '',
  target INTEGER NOT NULL DEFAULT 33,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT '',
  author_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  admin_note TEXT NOT NULL DEFAULT '',
  delete_reason TEXT NOT NULL DEFAULT '',
  approved_doa_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (author_id) REFERENCES la_users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_la_submissions_author ON la_dzikir_submissions(author_id);
CREATE INDEX IF NOT EXISTS idx_la_submissions_status ON la_dzikir_submissions(status);
