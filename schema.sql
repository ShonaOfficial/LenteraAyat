-- Skema database Cloudflare D1 untuk Lentera Ayat (prefix la_* agar tidak bentrok dengan tabel lama)
-- Tabel juga dibuat otomatis oleh worker/index.js saat pertama kali dipanggil.

CREATE TABLE IF NOT EXISTS la_users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  picture TEXT DEFAULT '',
  picture_customized INTEGER NOT NULL DEFAULT 0,
  name_customized INTEGER NOT NULL DEFAULT 0,
  social_settings_json TEXT NOT NULL DEFAULT '{}',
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
  arab TEXT NOT NULL DEFAULT '',
  latin TEXT NOT NULL DEFAULT '',
  arti TEXT NOT NULL DEFAULT '',
  target INTEGER NOT NULL DEFAULT 33,
  kind TEXT NOT NULL DEFAULT 'dzikir',
  visibility TEXT NOT NULL DEFAULT 'private',
  created_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES la_users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_la_custom_dzikir_visibility ON la_custom_dzikir(visibility, created_at);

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

CREATE TABLE IF NOT EXISTS la_social_likes (
  item_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (item_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_la_social_likes_item ON la_social_likes(item_id);

CREATE TABLE IF NOT EXISTS la_social_shares (
  item_id TEXT PRIMARY KEY,
  share_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS la_social_comments (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  item_kind TEXT NOT NULL DEFAULT 'doa',
  parent_id TEXT NOT NULL DEFAULT '',
  root_id TEXT NOT NULL DEFAULT '',
  reply_to_user_id TEXT NOT NULL DEFAULT '',
  reply_to_name TEXT NOT NULL DEFAULT '',
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT '',
  author_picture TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_la_social_comments_item ON la_social_comments(item_id, created_at);

CREATE TABLE IF NOT EXISTS la_comment_reports (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  item_kind TEXT NOT NULL DEFAULT 'doa',
  comment_content TEXT NOT NULL DEFAULT '',
  comment_author_id TEXT NOT NULL DEFAULT '',
  comment_author_name TEXT NOT NULL DEFAULT '',
  reporter_id TEXT NOT NULL,
  reporter_name TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL DEFAULT 0,
  resolved_at INTEGER NOT NULL DEFAULT 0,
  UNIQUE (comment_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_la_comment_reports_status ON la_comment_reports(status, created_at);

CREATE TABLE IF NOT EXISTS la_social_comment_likes (
  comment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_la_comment_likes_comment ON la_social_comment_likes(comment_id);

CREATE TABLE IF NOT EXISTS la_direct_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0,
  read_at INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_la_dm_conv ON la_direct_messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_la_dm_recipient ON la_direct_messages(recipient_id, read_at);

CREATE TABLE IF NOT EXISTS la_conversation_settings (
  conversation_id TEXT PRIMARY KEY,
  auto_delete TEXT NOT NULL DEFAULT 'default',
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS la_notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  actor_id TEXT NOT NULL DEFAULT '',
  actor_name TEXT NOT NULL DEFAULT '',
  actor_picture TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  target_kind TEXT NOT NULL DEFAULT '',
  target_item_id TEXT NOT NULL DEFAULT '',
  target_peer_id TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_la_notifications_user ON la_notifications(user_id, created_at);

CREATE TABLE IF NOT EXISTS la_user_moderation (
  user_id TEXT PRIMARY KEY,
  comment_ban_until INTEGER NOT NULL DEFAULT 0,
  dm_ban_until INTEGER NOT NULL DEFAULT 0,
  ban_reason TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS la_user_name_changes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  old_name TEXT NOT NULL DEFAULT '',
  new_name TEXT NOT NULL DEFAULT '',
  changed_by TEXT NOT NULL DEFAULT 'user',
  created_at INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_la_name_changes_user ON la_user_name_changes(user_id, created_at);

CREATE TABLE IF NOT EXISTS la_profile_reports (
  id TEXT PRIMARY KEY,
  reported_user_id TEXT NOT NULL,
  reported_user_name TEXT NOT NULL DEFAULT '',
  reported_user_email TEXT NOT NULL DEFAULT '',
  reported_user_picture TEXT NOT NULL DEFAULT '',
  reporter_id TEXT NOT NULL,
  reporter_name TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL DEFAULT 0,
  resolved_at INTEGER NOT NULL DEFAULT 0,
  UNIQUE (reported_user_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_la_profile_reports_status ON la_profile_reports(status, created_at);

CREATE TABLE IF NOT EXISTS la_user_blocks (
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (blocker_id, blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_la_user_blocks_blocked ON la_user_blocks(blocked_id);

CREATE TABLE IF NOT EXISTS la_friendships (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL,
  addressee_id TEXT NOT NULL,
  pair_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_la_friendships_requester ON la_friendships(requester_id, status);
CREATE INDEX IF NOT EXISTS idx_la_friendships_addressee ON la_friendships(addressee_id, status);

CREATE TABLE IF NOT EXISTS la_profile_posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  item_kind TEXT NOT NULL DEFAULT 'doa',
  item_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  arab TEXT NOT NULL DEFAULT '',
  latin TEXT NOT NULL DEFAULT '',
  arti TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  surah_no INTEGER NOT NULL DEFAULT 0,
  ayat_no INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (author_id) REFERENCES la_users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_la_profile_posts_author ON la_profile_posts(author_id, created_at);

CREATE TABLE IF NOT EXISTS la_profile_photos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'avatar',
  url TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'public',
  created_at INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES la_users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_la_profile_photos_user ON la_profile_photos(user_id, created_at);

