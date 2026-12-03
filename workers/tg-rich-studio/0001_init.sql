-- Telegram Rich Studio D1 Schema
CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  blocks_json TEXT NOT NULL,
  html_cache TEXT NOT NULL DEFAULT '',
  markdown_cache TEXT NOT NULL DEFAULT '',
  inline_keyboard_json TEXT NOT NULL DEFAULT '[]',
  is_rtl INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'studio',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sent_posts (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  chat_title TEXT NOT NULL DEFAULT '',
  message_id INTEGER NOT NULL,
  thread_id INTEGER,
  title TEXT NOT NULL,
  blocks_json TEXT NOT NULL,
  html_cache TEXT NOT NULL DEFAULT '',
  inline_keyboard_json TEXT NOT NULL DEFAULT '[]',
  is_rtl INTEGER NOT NULL DEFAULT 1,
  has_custom_emoji INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS channels (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'channel',
  thread_id INTEGER,
  topic_id INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sent_posts_sent_at ON sent_posts(sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_drafts_updated_at ON drafts(updated_at DESC);
