-- KelexAIBot D1 Schema (Optimized with Indexes for Free Tier Row-Read Limits)

CREATE TABLE IF NOT EXISTS bot_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS access_lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope TEXT NOT NULL,
  target_id TEXT NOT NULL,
  list_type TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  added_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE(scope, target_id, list_type)
);

CREATE INDEX IF NOT EXISTS idx_access_lookup
  ON access_lists(scope, target_id, list_type);

CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  username TEXT NOT NULL DEFAULT '',
  first_name TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'translate',
  input_lang TEXT NOT NULL DEFAULT 'auto',
  output_lang TEXT NOT NULL DEFAULT 'bi',
  tone TEXT NOT NULL DEFAULT 'natural',
  translate_model TEXT NOT NULL DEFAULT 'gemma',
  chat_model TEXT NOT NULL DEFAULT 'gemma',
  audio_model TEXT NOT NULL DEFAULT 'tinyasr',
  show_model_badge INTEGER NOT NULL DEFAULT 1,
  chat_memory INTEGER NOT NULL DEFAULT 1,
  chat_tools INTEGER NOT NULL DEFAULT 1,
  active_chat_id INTEGER DEFAULT NULL,
  gemini_key_enc TEXT DEFAULT NULL,
  openrouter_key_enc TEXT DEFAULT NULL,
  pending_action TEXT DEFAULT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS groups (
  chat_id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  default_lang TEXT NOT NULL DEFAULT 'bi',
  default_model TEXT NOT NULL DEFAULT 'gemma',
  tone TEXT NOT NULL DEFAULT 'natural',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  thread_id INTEGER NOT NULL DEFAULT 0,
  session_type TEXT NOT NULL DEFAULT 'chat',
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  msg_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_user
  ON chat_sessions(user_id, thread_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session
  ON chat_messages(session_id, id DESC);

CREATE TABLE IF NOT EXISTS retry_cache (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  thread_id INTEGER DEFAULT NULL,
  reply_to_msg_id INTEGER DEFAULT NULL,
  kind TEXT NOT NULL,
  target_lang TEXT DEFAULT NULL,
  tone TEXT NOT NULL DEFAULT 'natural',
  text_payload TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_retry_cache_created
  ON retry_cache(created_at);

CREATE TABLE IF NOT EXISTS processed_updates (
  update_id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_processed_updates_created
  ON processed_updates(created_at);

CREATE TABLE IF NOT EXISTS miniapp_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  thread_id INTEGER DEFAULT NULL,
  reply_to_msg_id INTEGER DEFAULT NULL,
  file_id TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  duration INTEGER NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'audio/ogg',
  media_kind TEXT NOT NULL DEFAULT 'voice',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_miniapp_jobs_created
  ON miniapp_jobs(created_at);
