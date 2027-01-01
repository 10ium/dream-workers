import { DEFAULT_GLOBAL_SETTINGS, MODELS } from "./config.js";

/**
 * Data access layer for Cloudflare D1 (indexed queries, minimal row scans).
 */

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS bot_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS access_lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scope TEXT NOT NULL,
    target_id TEXT NOT NULL,
    list_type TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    added_by TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    UNIQUE(scope, target_id, list_type)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_access_lookup
    ON access_lists(scope, target_id, list_type)`,
  `CREATE TABLE IF NOT EXISTS users (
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
  )`,
  `CREATE TABLE IF NOT EXISTS groups (
    chat_id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    default_lang TEXT NOT NULL DEFAULT 'bi',
    default_model TEXT NOT NULL DEFAULT 'gemma',
    tone TEXT NOT NULL DEFAULT 'natural',
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS chat_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    thread_id INTEGER NOT NULL DEFAULT 0,
    session_type TEXT NOT NULL DEFAULT 'chat',
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    msg_count INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_chat_sessions_user
    ON chat_sessions(user_id, thread_id, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_chat_messages_session
    ON chat_messages(session_id, id DESC)`,
  `CREATE TABLE IF NOT EXISTS retry_cache (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_retry_cache_created
    ON retry_cache(created_at)`,
  `CREATE TABLE IF NOT EXISTS processed_updates (
    update_id INTEGER PRIMARY KEY,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_processed_updates_created
    ON processed_updates(created_at)`,
  `CREATE TABLE IF NOT EXISTS miniapp_jobs (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_miniapp_jobs_created
    ON miniapp_jobs(created_at)`,
];

const IDEMPOTENT_MIGRATIONS = [
  "ALTER TABLE chat_sessions ADD COLUMN session_type TEXT NOT NULL DEFAULT 'chat'",
  "ALTER TABLE users ADD COLUMN audio_model TEXT NOT NULL DEFAULT 'tinyasr'",
];

/**
 * Ensure all required D1 tables, indexes, and idempotent column migrations exist.
 */
export async function ensureDatabaseSchema(db) {
  await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
  const appliedMigrations = [];
  for (const sql of IDEMPOTENT_MIGRATIONS) {
    try {
      await db.prepare(sql).run();
      appliedMigrations.push(sql);
    } catch (err) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (!msg.includes("duplicate column")) {
        throw err;
      }
    }
  }
  return {
    statementsRun: SCHEMA_STATEMENTS.length,
    appliedMigrations,
  };
}

export async function getSetting(db, key) {
  const row = await db
    .prepare("SELECT value FROM bot_settings WHERE key = ?")
    .bind(key)
    .first();
  if (row) return row.value;
  if (key in DEFAULT_GLOBAL_SETTINGS) return DEFAULT_GLOBAL_SETTINGS[key];
  if (key.startsWith("model_policy_")) {
    const modelKey = key.slice("model_policy_".length);
    return MODELS[modelKey]?.defaultPolicy || "allowlist";
  }
  return null;
}

let _settingsCache = null;
let _settingsCacheAt = 0;
const SETTINGS_CACHE_TTL_MS = 15_000;

export function invalidateSettingsCache() {
  _settingsCache = null;
  _settingsCacheAt = 0;
}

export async function getAllSettings(db) {
  const now = Date.now();
  if (_settingsCache && now - _settingsCacheAt < SETTINGS_CACHE_TTL_MS) {
    return _settingsCache;
  }
  const { results } = await db.prepare("SELECT key, value FROM bot_settings").all();
  const map = { ...DEFAULT_GLOBAL_SETTINGS };
  for (const [k, m] of Object.entries(MODELS)) {
    map[`model_policy_${k}`] = m.defaultPolicy;
  }
  for (const row of results || []) {
    map[row.key] = row.value;
  }
  _settingsCache = map;
  _settingsCacheAt = now;
  return map;
}

export async function setSetting(db, key, value) {
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare(
      `INSERT INTO bot_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .bind(key, String(value), now)
    .run();
  invalidateSettingsCache();
}

export async function isInAccessList(db, scope, targetId, listType) {
  const row = await db
    .prepare(
      "SELECT 1 AS ok FROM access_lists WHERE scope = ? AND target_id = ? AND list_type = ? LIMIT 1"
    )
    .bind(scope, String(targetId), listType)
    .first();
  return Boolean(row);
}

export async function addAccessEntry(db, scope, targetId, listType, label = "", addedBy = "") {
  const now = Math.floor(Date.now() / 1000);
  const opposite = listType === "allow" ? "block" : "allow";
  await db.batch([
    db
      .prepare("DELETE FROM access_lists WHERE scope = ? AND target_id = ? AND list_type = ?")
      .bind(scope, String(targetId), opposite),
    db
      .prepare(
        `INSERT INTO access_lists (scope, target_id, list_type, label, added_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(scope, target_id, list_type) DO UPDATE SET label = excluded.label`
      )
      .bind(scope, String(targetId), listType, label || "", String(addedBy || ""), now),
  ]);
}

export async function removeAccessEntry(db, scope, targetId, listType = null) {
  if (listType) {
    await db
      .prepare("DELETE FROM access_lists WHERE scope = ? AND target_id = ? AND list_type = ?")
      .bind(scope, String(targetId), listType)
      .run();
  } else {
    await db
      .prepare("DELETE FROM access_lists WHERE scope = ? AND target_id = ?")
      .bind(scope, String(targetId))
      .run();
  }
}

export async function listAccessEntries(db, scope, listType = null, limit = 50) {
  if (listType) {
    const { results } = await db
      .prepare(
        "SELECT target_id, list_type, label, created_at FROM access_lists WHERE scope = ? AND list_type = ? ORDER BY created_at DESC LIMIT ?"
      )
      .bind(scope, listType, limit)
      .all();
    return results || [];
  }
  const { results } = await db
    .prepare(
      "SELECT target_id, list_type, label, created_at FROM access_lists WHERE scope = ? ORDER BY created_at DESC LIMIT ?"
    )
    .bind(scope, limit)
    .all();
  return results || [];
}

export async function getOrCreateUser(db, tgUser, defaults = {}) {
  if (!tgUser || !tgUser.id) return null;
  const uid = String(tgUser.id);
  const existing = await db.prepare("SELECT * FROM users WHERE user_id = ?").bind(uid).first();
  const now = Math.floor(Date.now() / 1000);
  const username = tgUser.username || "";
  const firstName = tgUser.first_name || "";

  if (existing) {
    if (existing.username !== username || existing.first_name !== firstName) {
      await db
        .prepare("UPDATE users SET username = ?, first_name = ?, updated_at = ? WHERE user_id = ?")
        .bind(username, firstName, now, uid)
        .run();
      existing.username = username;
      existing.first_name = firstName;
    }
    return existing;
  }

  const defTranslate = defaults.default_translate_model || "gemma";
  const defChat = defaults.default_chat_model || "gemma";
  const defAudio = defaults.default_audio_model || "tinyasr";
  await db
    .prepare(
      `INSERT INTO users (
        user_id, username, first_name, mode, input_lang, output_lang, tone,
        translate_model, chat_model, audio_model, show_model_badge, chat_memory, chat_tools, updated_at
      ) VALUES (?, ?, ?, 'translate', 'auto', 'bi', 'natural', ?, ?, ?, 1, 1, 1, ?)`
    )
    .bind(uid, username, firstName, defTranslate, defChat, defAudio, now)
    .run();
  return db.prepare("SELECT * FROM users WHERE user_id = ?").bind(uid).first();
}

export async function updateUserFields(db, userId, fields) {
  const allowed = [
    "mode",
    "input_lang",
    "output_lang",
    "tone",
    "translate_model",
    "chat_model",
    "audio_model",
    "show_model_badge",
    "chat_memory",
    "chat_tools",
    "active_chat_id",
    "gemini_key_enc",
    "openrouter_key_enc",
    "pending_action",
  ];
  const sets = [];
  const vals = [];
  for (const k of allowed) {
    if (k in fields) {
      sets.push(`${k} = ?`);
      vals.push(fields[k]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  vals.push(Math.floor(Date.now() / 1000));
  vals.push(String(userId));
  await db.prepare(`UPDATE users SET ${sets.join(", ")} WHERE user_id = ?`).bind(...vals).run();
}

export async function getOrCreateGroup(db, chat, defaults = {}) {
  const cid = String(chat.id);
  const existing = await db.prepare("SELECT * FROM groups WHERE chat_id = ?").bind(cid).first();
  const now = Math.floor(Date.now() / 1000);
  const title = chat.title || "";

  if (existing) {
    if (title && existing.title !== title) {
      await db
        .prepare("UPDATE groups SET title = ?, updated_at = ? WHERE chat_id = ?")
        .bind(title, now, cid)
        .run();
      existing.title = title;
    }
    return existing;
  }

  const defModel = defaults.default_translate_model || "gemma";
  await db
    .prepare(
      `INSERT INTO groups (chat_id, title, default_lang, default_model, tone, updated_at)
       VALUES (?, ?, 'bi', ?, 'natural', ?)`
    )
    .bind(cid, title, defModel, now)
    .run();
  return db.prepare("SELECT * FROM groups WHERE chat_id = ?").bind(cid).first();
}

export async function updateGroupFields(db, chatId, fields) {
  const allowed = ["default_lang", "default_model", "tone", "title"];
  const sets = [];
  const vals = [];
  for (const k of allowed) {
    if (k in fields) {
      sets.push(`${k} = ?`);
      vals.push(fields[k]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  vals.push(Math.floor(Date.now() / 1000));
  vals.push(String(chatId));
  await db.prepare(`UPDATE groups SET ${sets.join(", ")} WHERE chat_id = ?`).bind(...vals).run();
}

/**
 * Chat sessions and memory helpers.
 */
export async function getSessionById(db, sessionId, userId) {
  if (!sessionId) return null;
  return db
    .prepare("SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?")
    .bind(sessionId, String(userId))
    .first();
}

export async function getSessionByThread(db, userId, threadId) {
  if (!threadId) return null;
  return db
    .prepare("SELECT * FROM chat_sessions WHERE user_id = ? AND thread_id = ? ORDER BY id DESC LIMIT 1")
    .bind(String(userId), Number(threadId))
    .first();
}

export async function getOrCreateActiveSession(db, userId, threadId = 0, explicitSessionId = null, defaultType = "chat") {
  const uid = String(userId);
  const tid = Number(threadId) || 0;

  if (tid > 0) {
    const byThread = await getSessionByThread(db, uid, tid);
    if (byThread) return byThread;
    return createChatSession(db, uid, `تاپیک #${tid}`, tid, defaultType);
  }

  if (explicitSessionId) {
    const byId = await getSessionById(db, explicitSessionId, uid);
    if (byId) return byId;
  }

  const latest = await db
    .prepare("SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1")
    .bind(uid)
    .first();
  if (latest) return latest;

  return createChatSession(db, uid, "گفتگوی اول", 0, defaultType);
}

export async function createChatSession(db, userId, title = "گفتگوی جدید", threadId = 0, sessionType = "chat") {
  const now = Math.floor(Date.now() / 1000);
  const uid = String(userId);
  const tid = Number(threadId) || 0;
  const stype = sessionType === "translate" || sessionType === "transcribe" ? sessionType : "chat";
  const res = await db
    .prepare(
      `INSERT INTO chat_sessions (user_id, thread_id, session_type, title, summary, msg_count, updated_at)
       VALUES (?, ?, ?, ?, '', 0, ?)`
    )
    .bind(uid, tid, stype, title, now)
    .run();
  const id = res.meta?.last_row_id;
  if (id) {
    await updateUserFields(db, uid, { active_chat_id: id, mode: stype });
  }
  return db.prepare("SELECT * FROM chat_sessions WHERE id = ?").bind(id).first();
}

export async function listChatSessions(db, userId, limit = 15) {
  const { results } = await db
    .prepare("SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?")
    .bind(String(userId), limit)
    .all();
  return results || [];
}

export async function renameChatSession(db, sessionId, userId, title) {
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare("UPDATE chat_sessions SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .bind(title.slice(0, 60), now, sessionId, String(userId))
    .run();
}

export async function deleteChatSession(db, sessionId, userId) {
  await db.batch([
    db.prepare("DELETE FROM chat_messages WHERE session_id = ?").bind(sessionId),
    db.prepare("DELETE FROM chat_sessions WHERE id = ? AND user_id = ?").bind(sessionId, String(userId)),
  ]);
}

export async function clearChatMessages(db, sessionId) {
  const now = Math.floor(Date.now() / 1000);
  await db.batch([
    db.prepare("DELETE FROM chat_messages WHERE session_id = ?").bind(sessionId),
    db
      .prepare("UPDATE chat_sessions SET summary = '', msg_count = 0, updated_at = ? WHERE id = ?")
      .bind(now, sessionId),
  ]);
}

export async function getRecentChatMessages(db, sessionId, limit = 14) {
  const { results } = await db
    .prepare(
      "SELECT id, role, content, created_at FROM chat_messages WHERE session_id = ? ORDER BY id DESC LIMIT ?"
    )
    .bind(sessionId, limit)
    .all();
  return (results || []).reverse();
}

export async function appendChatTurn(db, sessionId, userText, assistantText, autoTitle = null) {
  const now = Math.floor(Date.now() / 1000);
  const stmts = [
    db
      .prepare("INSERT INTO chat_messages (session_id, role, content, created_at) VALUES (?, 'user', ?, ?)")
      .bind(sessionId, userText, now),
    db
      .prepare("INSERT INTO chat_messages (session_id, role, content, created_at) VALUES (?, 'assistant', ?, ?)")
      .bind(sessionId, assistantText, now + 1),
  ];
  if (autoTitle) {
    stmts.push(
      db
        .prepare("UPDATE chat_sessions SET msg_count = msg_count + 2, title = ?, updated_at = ? WHERE id = ?")
        .bind(autoTitle.slice(0, 48), now + 1, sessionId)
    );
  } else {
    stmts.push(
      db
        .prepare("UPDATE chat_sessions SET msg_count = msg_count + 2, updated_at = ? WHERE id = ?")
        .bind(now + 1, sessionId)
    );
  }
  await db.batch(stmts);
}

export async function updateSessionSummary(db, sessionId, summary) {
  await db
    .prepare("UPDATE chat_sessions SET summary = ? WHERE id = ?")
    .bind(summary.slice(0, 1500), sessionId)
    .run();
}

/**
 * Retry cache for inline one-tap model retry & quick re-translate buttons.
 */
export async function saveRetryCache(db, entry) {
  const now = Math.floor(Date.now() / 1000);
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  await db.batch([
    db.prepare("DELETE FROM retry_cache WHERE created_at < ?").bind(now - 86400),
    db
      .prepare(
        `INSERT INTO retry_cache (
          id, user_id, chat_id, thread_id, reply_to_msg_id, kind, target_lang, tone, text_payload, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        String(entry.userId),
        String(entry.chatId),
        entry.threadId || null,
        entry.replyToMsgId || null,
        entry.kind || "translate",
        entry.targetLang || null,
        entry.tone || "natural",
        entry.textPayload,
        now
      ),
  ]);
  return id;
}

export async function getRetryCache(db, id) {
  return db.prepare("SELECT * FROM retry_cache WHERE id = ?").bind(id).first();
}

/**
 * Webhook update_id idempotency guard. Returns true if newly recorded, false if duplicate.
 */
export async function markUpdateProcessed(db, updateId) {
  const now = Math.floor(Date.now() / 1000);
  const res = await db
    .prepare("INSERT OR IGNORE INTO processed_updates (update_id, created_at) VALUES (?, ?)")
    .bind(updateId, now)
    .run();
  const inserted = (res.meta?.changes || 0) > 0;
  // Prune old update IDs opportunistically
  if (inserted && updateId % 25 === 0) {
    await db.prepare("DELETE FROM processed_updates WHERE created_at < ?").bind(now - 172800).run();
  }
  return inserted;
}

/**
 * TinyASR Mini App job storage (stores only file_id metadata, never raw audio bytes or tokens).
 */
export async function createMiniAppJob(db, job) {
  const now = Math.floor(Date.now() / 1000);
  const rand = new Uint8Array(16);
  crypto.getRandomValues(rand);
  const id = Array.from(rand, (b) => b.toString(16).padStart(2, "0")).join("");

  await db
    .prepare(
      `INSERT INTO miniapp_jobs (
        id, user_id, chat_id, thread_id, reply_to_msg_id,
        file_id, file_size, duration, mime_type, media_kind, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    )
    .bind(
      id,
      String(job.userId),
      String(job.chatId),
      job.threadId || null,
      job.replyToMsgId || null,
      job.fileId,
      job.fileSize || 0,
      job.duration || 0,
      job.mimeType || "audio/ogg",
      job.mediaKind || "voice",
      now
    )
    .run();

  return id;
}

export async function getMiniAppJob(db, id) {
  if (!id) return null;
  const row = await db.prepare("SELECT * FROM miniapp_jobs WHERE id = ?").bind(String(id)).first();
  if (!row) return null;
  const ageSec = Math.floor(Date.now() / 1000) - (row.created_at || 0);
  if (ageSec > 86400) return null;
  return row;
}

export async function markMiniAppJobDone(db, id) {
  await db.prepare("UPDATE miniapp_jobs SET status = 'done' WHERE id = ?").bind(String(id)).run();
}
