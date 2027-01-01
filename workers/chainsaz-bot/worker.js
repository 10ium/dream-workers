/**
 * Cloudflare Worker - ChainSazBot v2 (100% Free Tier - Zero KV, Zero Credit Card)
 *
 * Architecture:
 * - UserStateDO (SQLite Durable Object): per-user atomic state, queue, dedup,
 *   and exact alarm-based burst debounce for albums & rapid multi-forwards.
 * - SubsDO (SQLite Durable Object): 24h subscription links with instant
 *   read-after-write consistency and zero KV daily write limits.
 *
 * Supported Input Formats & Protocols:
 * - Core: http, socks/socks5, ss, ssr, vmess, vless, trojan, anytls,
 *         hysteria2/hy2, shadowquic, wireguard (incl. AmneziaWG v1-v3.1),
 *         ssh, masque, openvpn (.ovpn)
 * - Mihomo Mesh/Tunnel: easytier, tailscale, trusttunnel, zerotier
 * - WarpScout-Android: .conf (WG/AWG), usque config.json, mihomo.yaml,
 *                      mihomo-json, xray JSON, sing-box JSON
 * - Masque-Generator: MASQUE-To-Clash (.yaml), MASQUE-To-Throne/Hiddify (sing-box JSON),
 *                     Xray JSON (v2rayN/v2rayNG/OneXray/Happ/Streisand), usque JSON
 *
 * Supported Chain Outputs:
 * - Mihomo / FlClash: YAML with dialer-proxy + 24h Subscription URL
 * - MahsaNG: mahsa-chain:// URI (zlib-deflate base64url)
 * - Xray (v2rayN / v2rayNG / PattNG): JSON config with sockopt.dialerProxy
 * - sing-box (Hiddify / Throne / NekoBox / Exclave): JSON config with detour
 * - Raw URIs: clean multi-protocol URI list
 */

const LIMITS = {
  MAX_ENTRIES: 10,
  MAX_EXITS: 10,
  MAX_CHAINS: 50,
  MAX_FILE_BYTES: 150 * 1024, // 150 KB (for .ovpn / JSON profiles)
  BURST_DEBOUNCE_MS: 1400,    // Exact DO alarm window for albums & rapid forwards
  DEDUP_TTL_MS: 5 * 60 * 1000, // 5 minutes update_id dedup
  SUB_TTL_MS: 24 * 60 * 60 * 1000, // 24 hours subscription link
  SUB_COOLDOWN_MS: 5 * 60 * 1000,  // 5 minutes cooldown per user
};

const DEFAULT_SETTINGS = {
  template: "full",
  chainMode: "cartesian",
  loopRules: true,
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 1. Subscription endpoint (/sub/<id>) served directly from SubsDO (always fresh!)
    if (url.pathname.startsWith("/sub/")) {
      const subId = url.pathname.slice(5).trim();
      if (!/^[a-zA-Z0-9_-]{8,48}$/.test(subId)) {
        return new Response("Invalid subscription ID.", { status: 400 });
      }
      const subsStub = env.SUBS_DO.get(env.SUBS_DO.idFromName("global"));
      const subRes = await subsStub.fetch(
        new Request(`https://internal/get?id=${encodeURIComponent(subId)}`)
      );
      if (!subRes.ok) {
        return new Response("Subscription not found or expired (24h TTL).", { status: 404 });
      }
      const contentType = subRes.headers.get("Content-Type") || "text/yaml; charset=utf-8";
      const ext = subRes.headers.get("X-File-Ext") || "yaml";
      const body = await subRes.text();
      return new Response(body, {
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": `attachment; filename="chainsaz-${subId.slice(0, 10)}.${ext}"`,
          "Profile-Update-Interval": "24",
          "Cache-Control": "no-store",
        },
      });
    }

    // 2. Protected Setup endpoint (/setup?key=SETUP_SECRET)
    if (url.pathname === "/setup") {
      if (env.SETUP_SECRET) {
        const key = url.searchParams.get("key") || "";
        if (!timingSafeEqualStr(key, env.SETUP_SECRET)) {
          return new Response("Forbidden: invalid or missing ?key=", { status: 403 });
        }
      }
      const webhookUrl = `${url.origin}/webhook`;
      const whPayload = {
        url: webhookUrl,
        allowed_updates: ["message", "callback_query"],
      };
      if (env.WEBHOOK_SECRET) {
        whPayload.secret_token = env.WEBHOOK_SECRET;
      }
      const whRes = await tgApi(env.BOT_TOKEN, "setWebhook", whPayload);
      const cmdRes = await tgApi(env.BOT_TOKEN, "setMyCommands", {
        commands: [
          { command: "start", description: "منوی اصلی و شروع" },
          { command: "new", description: "شروع زنجیره‌سازی جدید" },
          { command: "next", description: "رفتن به مرحله بعد" },
          { command: "back", description: "بازگشت به مرحله قبل" },
          { command: "list", description: "مشاهده و مدیریت صف فعلی" },
          { command: "clear", description: "پاک کردن صف مرحله فعلی" },
          { command: "build", description: "ساخت خروجی نهایی" },
          { command: "settings", description: "تنظیمات تمپلیت و زنجیره‌سازی" },
          { command: "help", description: "راهنمای فرمت‌ها و کلاینت‌ها" },
          { command: "cancel", description: "لغو عملیات فعلی" },
        ],
      });
      return new Response(
        JSON.stringify(
          {
            webhook: whRes,
            commands: cmdRes,
            security: {
              setupProtected: Boolean(env.SETUP_SECRET),
              webhookSecretActive: Boolean(env.WEBHOOK_SECRET),
            },
          },
          null,
          2
        ),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    // 3. Telegram Webhook endpoint (/webhook) with secret_token verification
    if (url.pathname === "/webhook" && request.method === "POST") {
      if (env.WEBHOOK_SECRET) {
        const headerToken = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
        if (!timingSafeEqualStr(headerToken, env.WEBHOOK_SECRET)) {
          return new Response("Unauthorized", { status: 401 });
        }
      }

      let update;
      try {
        update = await request.json();
      } catch (e) {
        console.error("Webhook JSON parse error:", e);
        return new Response("Bad Request", { status: 400 });
      }

      const userId = update?.message?.from?.id ?? update?.callback_query?.from?.id;
      if (!userId) return new Response("OK");

      const doStub = env.USER_STATE_DO.get(env.USER_STATE_DO.idFromName(String(userId)));
      ctx.waitUntil(
        doStub
          .fetch("https://internal/update", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ update, origin: url.origin }),
          })
          .catch((err) => console.error("DO update error:", err))
      );
      return new Response("OK");
    }

    return new Response("ChainSazBot v2 (Durable Objects SQLite - Free Tier) is Active.");
  },
};

// ============================================================================
// Durable Object 1: SubsDO (Subscription storage with SQLite - Zero KV!)
// ============================================================================

export class SubsDO {
  constructor(state) {
    this.state = state;
    this.sql = state.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS subs (
        id TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        content_type TEXT NOT NULL,
        file_ext TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )
    `);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const now = Date.now();

    if (url.pathname === "/put" && request.method === "POST") {
      const { id, content, contentType, fileExt, ttlMs } = await request.json();
      // Periodic lazy cleanup of expired rows
      this.sql.exec("DELETE FROM subs WHERE expires_at < ?", now);
      this.sql.exec(
        "INSERT OR REPLACE INTO subs (id, content, content_type, file_ext, expires_at) VALUES (?, ?, ?, ?, ?)",
        id,
        content,
        contentType || "text/yaml; charset=utf-8",
        fileExt || "yaml",
        now + (ttlMs || LIMITS.SUB_TTL_MS)
      );
      return new Response("OK");
    }

    if (url.pathname === "/get") {
      const id = url.searchParams.get("id") || "";
      const row = this.sql
        .exec(
          "SELECT content, content_type, file_ext, expires_at FROM subs WHERE id = ?",
          id
        )
        .toArray()[0];
      if (!row || row.expires_at < now) {
        if (row) this.sql.exec("DELETE FROM subs WHERE id = ?", id);
        return new Response("Not Found", { status: 404 });
      }
      return new Response(row.content, {
        headers: {
          "Content-Type": row.content_type,
          "X-File-Ext": row.file_ext,
        },
      });
    }

    return new Response("Not Found", { status: 404 });
  }
}

// ============================================================================
// Durable Object 2: UserStateDO (Single-threaded Atomic State, Queue & Alarm)
// ============================================================================

export class UserStateDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sql = state.storage.sql;
    this.initSchema();
  }

  initSchema() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS kv_meta (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stage TEXT NOT NULL,
        msg_id INTEGER NOT NULL,
        file_name TEXT NOT NULL,
        fingerprint TEXT NOT NULL,
        proxy_json TEXT NOT NULL,
        reported INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS dedup (
        update_id INTEGER PRIMARY KEY,
        expires_at INTEGER NOT NULL
      );
    `);
  }

  getMeta(k, fallback = null) {
    const row = this.sql.exec("SELECT v FROM kv_meta WHERE k = ?", k).toArray()[0];
    if (!row) return fallback;
    try {
      return JSON.parse(row.v);
    } catch (_) {
      return fallback;
    }
  }

  setMeta(k, v) {
    this.sql.exec(
      "INSERT OR REPLACE INTO kv_meta (k, v) VALUES (?, ?)",
      k,
      JSON.stringify(v)
    );
  }

  getUserState() {
    const stored = this.getMeta("state", {});
    return {
      step: stored.step || "IDLE",
      chatId: stored.chatId || null,
      lastSubAt: stored.lastSubAt || 0,
      lastSubUrl: stored.lastSubUrl || "",
      subId: stored.subId || "",
      origin: stored.origin || "",
      pendingStage: stored.pendingStage || null,
      pendingChatId: stored.pendingChatId || null,
      pendingOverflow: stored.pendingOverflow || 0,
      pendingDuplicates: stored.pendingDuplicates || 0,
      settings: { ...DEFAULT_SETTINGS, ...(stored.settings || {}) },
    };
  }

  saveUserState(st) {
    this.setMeta("state", st);
  }

  getStageProxies(stage) {
    const rows = this.sql
      .exec("SELECT id, proxy_json, reported FROM queue WHERE stage = ? ORDER BY msg_id ASC, id ASC", stage)
      .toArray();
    return rows.map((r) => ({
      rowId: r.id,
      reported: r.reported,
      proxy: JSON.parse(r.proxy_json),
    }));
  }

  getStageCount(stage) {
    const row = this.sql
      .exec("SELECT COUNT(*) as c FROM queue WHERE stage = ?", stage)
      .toArray()[0];
    return row ? row.c : 0;
  }

  clearStage(stage) {
    this.sql.exec("DELETE FROM queue WHERE stage = ?", stage);
  }

  popLast(stage) {
    const last = this.sql
      .exec("SELECT id FROM queue WHERE stage = ? ORDER BY id DESC LIMIT 1", stage)
      .toArray()[0];
    if (last) this.sql.exec("DELETE FROM queue WHERE id = ?", last.id);
    return this.getStageCount(stage);
  }

  deleteByIndex(stage, oneBasedIndex) {
    const rows = this.sql
      .exec("SELECT id FROM queue WHERE stage = ? ORDER BY msg_id ASC, id ASC", stage)
      .toArray();
    const target = rows[oneBasedIndex - 1];
    if (!target) return false;
    this.sql.exec("DELETE FROM queue WHERE id = ?", target.id);
    return true;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== "/update" || request.method !== "POST") {
      return new Response("Not Found", { status: 404 });
    }
    const { update, origin } = await request.json();
    try {
      await this.handleUpdate(update, origin);
    } catch (err) {
      console.error("UserStateDO handleUpdate error:", err);
    }
    return new Response("OK");
  }

  async alarm() {
    const st = this.getUserState();
    const stage = st.pendingStage;
    const chatId = st.pendingChatId;
    if (!stage || !chatId) return;

    const unreportedRows = this.sql
      .exec(
        "SELECT id, proxy_json FROM queue WHERE stage = ? AND reported = 0 ORDER BY msg_id ASC, id ASC",
        stage
      )
      .toArray();

    const overflowCount = st.pendingOverflow || 0;
    const dupCount = st.pendingDuplicates || 0;

    // Reset pending burst flags atomically before async Telegram calls
    st.pendingStage = null;
    st.pendingChatId = null;
    st.pendingOverflow = 0;
    st.pendingDuplicates = 0;
    this.saveUserState(st);

    if (unreportedRows.length > 0) {
      const ids = unreportedRows.map((r) => r.id);
      this.sql.exec(`UPDATE queue SET reported = 1 WHERE id IN (${ids.join(",")})`);
    }

    const totalCount = this.getStageCount(stage);
    const limit = stage === "entry" ? LIMITS.MAX_ENTRIES : LIMITS.MAX_EXITS;

    if (unreportedRows.length === 0) {
      const notes = [];
      if (dupCount > 0) notes.push(`ℹ️ ${dupCount} کانفیگ تکراری نادیده گرفته شد.`);
      if (overflowCount > 0) notes.push(`⛔ سقف مجاز (${limit} کانفیگ) در این مرحله پر شده است.`);
      if (notes.length > 0) {
        await sendMessage(this.env.BOT_TOKEN, chatId, notes.join("\n"));
      }
      return;
    }

    const addedList = unreportedRows
      .map((r) => JSON.parse(r.proxy_json))
      .map((p) => `• <code>${escapeHtml(p.name)}</code> (${p.type})`)
      .join("\n");

    const notes = [];
    if (dupCount > 0) notes.push(`ℹ️ ${dupCount} مورد تکراری حذف شد.`);
    if (overflowCount > 0) notes.push(`⚠️ ${overflowCount} مورد مازاد نادیده گرفته شد (سقف: ${limit}).`);
    const extraNote = notes.length > 0 ? "\n" + notes.join("\n") : "";
    const batchBadge = unreportedRows.length > 1 ? " (تجمیع خودکار)" : "";
    const statusText = `✅ <b>${unreportedRows.length} کانفیگ</b>${batchBadge} به صف اضافه شد:${extraNote}\n${addedList}`;

    if (stage === "entry") {
      return sendEntryPrompt(this.env, chatId, st, totalCount, statusText);
    } else {
      return sendExitPrompt(this.env, chatId, st, this.getStageCount("entry"), totalCount, statusText);
    }
  }

  async handleUpdate(update, origin) {
    // Exact atomic update_id deduplication inside SQLite
    if (update && typeof update.update_id === "number") {
      const now = Date.now();
      this.sql.exec("DELETE FROM dedup WHERE expires_at < ?", now);
      const exists = this.sql
        .exec("SELECT update_id FROM dedup WHERE update_id = ?", update.update_id)
        .toArray()[0];
      if (exists) return;
      this.sql.exec(
        "INSERT INTO dedup (update_id, expires_at) VALUES (?, ?)",
        update.update_id,
        now + LIMITS.DEDUP_TTL_MS
      );
    }

    if (update.callback_query) {
      return this.handleCallback(update.callback_query, origin);
    }

    const msg = update.message;
    if (!msg || !msg.from) return;

    const chatId = msg.chat.id;
    const text = (msg.text || msg.caption || "").trim();
    const cmd = text.startsWith("/") ? text.split(/\s+/)[0].split("@")[0].toLowerCase() : "";

    let st = this.getUserState();
    st.chatId = chatId;
    st.origin = origin;

    if (cmd === "/start") {
      st.step = "IDLE";
      this.saveUserState(st);
      return sendMainMenu(this.env, chatId, st);
    }

    if (cmd === "/new") {
      this.clearStage("entry");
      this.clearStage("exit");
      await this.state.storage.deleteAlarm();
      st.step = "COLLECT_ENTRY";
      st.pendingStage = null;
      st.pendingOverflow = 0;
      st.pendingDuplicates = 0;
      this.saveUserState(st);
      return sendEntryPrompt(this.env, chatId, st, 0);
    }

    if (cmd === "/cancel") {
      this.clearStage("entry");
      this.clearStage("exit");
      await this.state.storage.deleteAlarm();
      st.step = "IDLE";
      st.pendingStage = null;
      st.pendingOverflow = 0;
      st.pendingDuplicates = 0;
      this.saveUserState(st);
      return sendMainMenu(this.env, chatId, st, "🚫 عملیات لغو و صف‌ها پاک شدند.");
    }

    if (cmd === "/settings") {
      return sendSettingsMenu(this.env, chatId, st, null, {
        entries: this.getStageCount("entry"),
        exits: this.getStageCount("exit"),
      });
    }

    if (cmd === "/help") {
      return sendHelp(this.env, chatId);
    }

    if (cmd === "/list") {
      return this.sendQueueSummary(chatId, st);
    }

    if (cmd === "/clear") {
      if (st.step === "COLLECT_ENTRY") {
        this.clearStage("entry");
        await this.state.storage.deleteAlarm();
        st.pendingStage = null;
        this.saveUserState(st);
        return sendEntryPrompt(this.env, chatId, st, 0, "🗑 لیست <b>سرور اول</b> پاک شد.");
      }
      if (st.step === "COLLECT_EXIT") {
        this.clearStage("exit");
        await this.state.storage.deleteAlarm();
        st.pendingStage = null;
        this.saveUserState(st);
        return sendExitPrompt(
          this.env,
          chatId,
          st,
          this.getStageCount("entry"),
          0,
          "🗑 لیست <b>سرور دوم</b> پاک شد."
        );
      }
      return sendMessage(this.env.BOT_TOKEN, chatId, "ℹ️ الان در مرحله ارسال کانفیگ نیستید.");
    }

    if (cmd === "/back") {
      if (st.step === "COLLECT_EXIT") {
        st.step = "COLLECT_ENTRY";
        this.saveUserState(st);
        return sendEntryPrompt(
          this.env,
          chatId,
          st,
          this.getStageCount("entry"),
          "⬅️ برگشتید به مرحله ۱ (سرور اول). لیست قبلی حفظ شده است."
        );
      }
      st.step = "IDLE";
      this.saveUserState(st);
      return sendMainMenu(this.env, chatId, st, "⬅️ برگشتید به منوی اصلی.");
    }

    if (cmd === "/next" || cmd === "/build") {
      const eCount = this.getStageCount("entry");
      const xCount = this.getStageCount("exit");
      if (st.step === "COLLECT_ENTRY" && cmd === "/next") {
        if (eCount === 0) {
          return sendMessage(
            this.env.BOT_TOKEN,
            chatId,
            "⚠️ لطفاً حداقل یک کانفیگ به‌عنوان «سرور اول» بفرستید تا به مرحله بعد برویم."
          );
        }
        st.step = "COLLECT_EXIT";
        this.saveUserState(st);
        return sendExitPrompt(this.env, chatId, st, eCount, xCount);
      }
      if (eCount > 0) {
        return sendBuildMenu(this.env, chatId, st, eCount, xCount);
      }
      return sendMessage(
        this.env.BOT_TOKEN,
        chatId,
        "⚠️ برای ساخت فایل نهایی باید حداقل یک «سرور اول» ثبت شده باشد.\nبرای شروع دستور /new را بزنید."
      );
    }

    // Receive config (text or file, single / album / rapid multi-forward)
    if (st.step === "COLLECT_ENTRY" || st.step === "COLLECT_EXIT") {
      const stage = st.step === "COLLECT_ENTRY" ? "entry" : "exit";
      const limit = stage === "entry" ? LIMITS.MAX_ENTRIES : LIMITS.MAX_EXITS;

      if (msg.document && msg.document.file_size > LIMITS.MAX_FILE_BYTES) {
        await reactSafe(this.env.BOT_TOKEN, chatId, msg.message_id, "👎");
        return sendMessage(
          this.env.BOT_TOKEN,
          chatId,
          `❌ حجم فایل <code>${escapeHtml(msg.document.file_name || "file")}</code> نباید بیشتر از ${Math.round(LIMITS.MAX_FILE_BYTES / 1024)} کیلوبایت باشد.`
        );
      }

      let rawContent = "";
      let fileName = "text";
      if (msg.document) {
        fileName = msg.document.file_name || "config.conf";
        rawContent = await downloadTelegramFile(this.env.BOT_TOKEN, msg.document.file_id);
      } else if (text && !cmd) {
        rawContent = text;
      }

      if (!rawContent) {
        return sendMessage(
          this.env.BOT_TOKEN,
          chatId,
          "❌ ورودی معتبر نبود. متن کانفیگ یا فایل (<code>.conf</code>, <code>.yaml</code>, <code>.json</code>, <code>.ovpn</code>, <code>.txt</code>) ارسال کنید."
        );
      }

      const parsed = parseAnyConfig(rawContent, fileName);
      if (parsed.length === 0) {
        await reactSafe(this.env.BOT_TOKEN, chatId, msg.message_id, "⚠️");
        if (!msg.media_group_id) {
          return sendMessage(
            this.env.BOT_TOKEN,
            chatId,
            "⚠️ هیچ کانفیگ معتبری شناسایی نشد. برای دیدن فرمت‌های پشتیبانی‌شده /help را بزنید."
          );
        }
        return;
      }

      // Atomic insert with smart deduplication + cap enforcement
      const existingFps = new Set(
        this.sql.exec("SELECT fingerprint FROM queue WHERE stage = ?", stage).toArray().map((r) => r.fingerprint)
      );
      let currentCount = this.getStageCount(stage);
      let addedHere = 0;
      let dupHere = 0;
      let overflowHere = 0;

      for (const proxy of parsed) {
        const fp = proxyFingerprint(proxy);
        if (existingFps.has(fp)) {
          dupHere++;
          continue;
        }
        if (currentCount >= limit) {
          overflowHere++;
          continue;
        }
        existingFps.add(fp);
        currentCount++;
        addedHere++;
        this.sql.exec(
          "INSERT INTO queue (stage, msg_id, file_name, fingerprint, proxy_json, reported) VALUES (?, ?, ?, ?, ?, 0)",
          stage,
          msg.message_id,
          fileName,
          fp,
          JSON.stringify(proxy)
        );
      }

      await reactSafe(this.env.BOT_TOKEN, chatId, msg.message_id, addedHere > 0 ? "👍" : "⚠️");

      // Re-fetch state in case another concurrent call updated pending counts
      st = this.getUserState();
      st.pendingStage = stage;
      st.pendingChatId = chatId;
      st.pendingOverflow = (st.pendingOverflow || 0) + overflowHere;
      st.pendingDuplicates = (st.pendingDuplicates || 0) + dupHere;
      this.saveUserState(st);

      // Schedule exact DO alarm debounce (1.4s after the LAST message in the burst)
      await this.state.storage.setAlarm(Date.now() + LIMITS.BURST_DEBOUNCE_MS);
      return;
    }

    return sendMainMenu(this.env, chatId, st);
  }

  async sendQueueSummary(chatId, st) {
    const entries = this.getStageProxies("entry").map((x) => x.proxy);
    const exits = this.getStageProxies("exit").map((x) => x.proxy);

    const eList = entries.length
      ? entries.map((p, i) => `${i + 1}. <code>${escapeHtml(p.name)}</code> (${p.type})`).join("\n")
      : "<i>خالی</i>";
    const xList = exits.length
      ? exits.map((p, i) => `${i + 1}. <code>${escapeHtml(p.name)}</code> (${p.type})`).join("\n")
      : "<i>خالی</i>";

    const kb = [];
    if (entries.length > 0) {
      const delRow = [];
      entries.slice(0, 5).forEach((_, idx) => {
        delRow.push({ text: `🗑 ۱-${idx + 1}`, callback_data: `DEL_E_${idx + 1}` });
      });
      kb.push(delRow);
      if (entries.length > 5) {
        kb.push(
          entries.slice(5, 10).map((_, idx) => ({
            text: `🗑 ۱-${idx + 6}`,
            callback_data: `DEL_E_${idx + 6}`,
          }))
        );
      }
    }
    if (exits.length > 0) {
      kb.push(
        exits.slice(0, 5).map((_, idx) => ({
          text: `🗑 ۲-${idx + 1}`,
          callback_data: `DEL_X_${idx + 1}`,
        }))
      );
      if (exits.length > 5) {
        kb.push(
          exits.slice(5, 10).map((_, idx) => ({
            text: `🗑 ۲-${idx + 6}`,
            callback_data: `DEL_X_${idx + 6}`,
          }))
        );
      }
    }
    kb.push([
      ...(entries.length > 0 ? [{ text: "✅ ساخت فایل", callback_data: "BUILD_MENU" }] : []),
      { text: "🏠 منو", callback_data: "MENU_MAIN" },
    ]);

    return sendMessage(
      this.env.BOT_TOKEN,
      chatId,
      `📋 <b>لیست کانفیگ‌های ذخیره‌شده:</b>\n\n📥 <b>سرور اول — مسیر اتصال (${entries.length}/${LIMITS.MAX_ENTRIES}):</b>\n${eList}\n\n📤 <b>سرور دوم — مقصد نهایی (${exits.length}/${LIMITS.MAX_EXITS}):</b>\n${xList}`,
      { inline_keyboard: kb }
    );
  }

  async handleCallback(cb, origin) {
    const chatId = cb.message?.chat?.id;
    const msgId = cb.message?.message_id;
    const data = cb.data || "";

    try {
      await tgApi(this.env.BOT_TOKEN, "answerCallbackQuery", { callback_query_id: cb.id });
    } catch (_) {}
    if (!chatId) return;

    try {
      let st = this.getUserState();
      st.chatId = chatId;
      st.origin = origin;

      if (data.startsWith("DEL_E_")) {
        const idx = parseInt(data.slice(6), 10);
        if (!Number.isNaN(idx)) this.deleteByIndex("entry", idx);
        return this.sendQueueSummary(chatId, st);
      }
      if (data.startsWith("DEL_X_")) {
        const idx = parseInt(data.slice(6), 10);
        if (!Number.isNaN(idx)) this.deleteByIndex("exit", idx);
        return this.sendQueueSummary(chatId, st);
      }

      if (data === "MENU_MAIN") {
        st.step = "IDLE";
        this.saveUserState(st);
        return sendMainMenu(this.env, chatId, st);
      }
      if (data === "START_NEW") {
        this.clearStage("entry");
        this.clearStage("exit");
        await this.state.storage.deleteAlarm();
        st.step = "COLLECT_ENTRY";
        st.pendingStage = null;
        this.saveUserState(st);
        return sendEntryPrompt(this.env, chatId, st, 0);
      }
      if (data === "GO_ENTRY") {
        st.step = "COLLECT_ENTRY";
        this.saveUserState(st);
        return sendEntryPrompt(this.env, chatId, st, this.getStageCount("entry"), "⬅️ برگشتید به مرحله ۱ (سرور اول).");
      }
      if (data === "GO_EXIT") {
        const eCount = this.getStageCount("entry");
        if (eCount === 0) return sendMessage(this.env.BOT_TOKEN, chatId, "⚠️ لطفاً اول حداقل یک کانفیگ به‌عنوان سرور اول بفرستید.");
        st.step = "COLLECT_EXIT";
        this.saveUserState(st);
        return sendExitPrompt(this.env, chatId, st, eCount, this.getStageCount("exit"));
      }
      if (data === "POP_ENTRY") {
        return sendEntryPrompt(this.env, chatId, st, this.popLast("entry"), "↩️ آخرین کانفیگ از لیست سرور اول حذف شد.");
      }
      if (data === "CLEAR_ENTRY") {
        this.clearStage("entry");
        return sendEntryPrompt(this.env, chatId, st, 0, "🗑 لیست سرور اول پاک شد.");
      }
      if (data === "POP_EXIT") {
        return sendExitPrompt(
          this.env,
          chatId,
          st,
          this.getStageCount("entry"),
          this.popLast("exit"),
          "↩️ آخرین کانفیگ از لیست سرور دوم حذف شد."
        );
      }
      if (data === "CLEAR_EXIT") {
        this.clearStage("exit");
        return sendExitPrompt(this.env, chatId, st, this.getStageCount("entry"), 0, "🗑 لیست سرور دوم پاک شد.");
      }
      if (data === "SHOW_QUEUE") return this.sendQueueSummary(chatId, st);
      if (data === "SHOW_HELP") return sendHelp(this.env, chatId);

      if (data === "OPEN_SETTINGS") {
        return sendSettingsMenu(this.env, chatId, st, null, {
          entries: this.getStageCount("entry"),
          exits: this.getStageCount("exit"),
        });
      }
      if (data === "SET_TOGGLE_TPL") {
        st.settings.template = st.settings.template === "full" ? "minimal" : "full";
        this.saveUserState(st);
        return sendSettingsMenu(this.env, chatId, st, msgId, {
          entries: this.getStageCount("entry"),
          exits: this.getStageCount("exit"),
        });
      }
      if (data === "SET_TOGGLE_CHAIN") {
        st.settings.chainMode = st.settings.chainMode === "cartesian" ? "group" : "cartesian";
        this.saveUserState(st);
        return sendSettingsMenu(this.env, chatId, st, msgId, {
          entries: this.getStageCount("entry"),
          exits: this.getStageCount("exit"),
        });
      }
      if (data === "SET_TOGGLE_LOOP") {
        st.settings.loopRules = !st.settings.loopRules;
        this.saveUserState(st);
        return sendSettingsMenu(this.env, chatId, st, msgId, {
          entries: this.getStageCount("entry"),
          exits: this.getStageCount("exit"),
        });
      }
      if (data === "BUILD_MENU") {
        const eCount = this.getStageCount("entry");
        if (eCount === 0) return sendMessage(this.env.BOT_TOKEN, chatId, "⚠️ لیست ورودی خالی است.");
        return sendBuildMenu(this.env, chatId, st, eCount, this.getStageCount("exit"));
      }

      const entries = this.getStageProxies("entry").map((x) => x.proxy);
      const exits = this.getStageProxies("exit").map((x) => x.proxy);
      const navKb = {
        inline_keyboard: [
          [{ text: "⬅️ انتخاب خروجی", callback_data: "BUILD_MENU" }],
          [{ text: "🔄 شروع جدید", callback_data: "START_NEW" }],
        ],
      };

      if (data === "OUT_MIHOMO") {
        if (entries.length === 0) return sendMessage(this.env.BOT_TOKEN, chatId, "⚠️ لیست سرور اول خالی است.");
        const yamlStr = buildMihomoYaml(entries, exits, st.settings);
        const hasExits = exits.length > 0;
        const caption =
          `✅ <b>${hasExits ? "فایل زنجیره‌شده برای Mihomo / FlClash آماده شد!" : "فایل آماده برای Mihomo / FlClash ساخته شد!"}</b>\n\n` +
          `• چیدمان فایل: <b>${st.settings.template === "full" ? "کامل (تفکیک سایت‌های ایرانی)" : "سبک و ساده"}</b>\n` +
          `• مدل اتصال: <b>${!hasExits ? "مستقیم" : st.settings.chainMode === "cartesian" ? "همه ترکیب‌ها" : "انتخاب گروهی"}</b>\n` +
          `• ضد لوپ: <b>${st.settings.loopRules ? "فعال ✅" : "غیرفعال ❌"}</b>`;
        return sendDocument(
          this.env.BOT_TOKEN,
          chatId,
          `chainsaz-${st.settings.template}.yaml`,
          yamlStr,
          caption,
          {
            inline_keyboard: [
              [{ text: "🔗 لینک اشتراک (۲۴س)", callback_data: "MAKE_SUB" }],
              [{ text: "⚙️ تنظیمات", callback_data: "OPEN_SETTINGS" }],
              [{ text: "🔄 شروع جدید", callback_data: "START_NEW" }],
            ],
          }
        );
      }

      if (data === "MAKE_SUB") {
        if (entries.length === 0) return sendMessage(this.env.BOT_TOKEN, chatId, "⚠️ صف خالی است.");
        const now = Date.now();
        if (st.lastSubAt && now - st.lastSubAt < LIMITS.SUB_COOLDOWN_MS) {
          const waitSec = Math.ceil((LIMITS.SUB_COOLDOWN_MS - (now - st.lastSubAt)) / 1000);
          return sendMessage(
            this.env.BOT_TOKEN,
            chatId,
            `⏳ هر ۵ دقیقه یک بار می‌توانید لینک ساب جدید بسازید.\nزمان باقی‌مانده: <b>${Math.floor(waitSec / 60)} دقیقه و ${waitSec % 60} ثانیه</b>\n\nلینک قبلی:\n<code>${st.lastSubUrl || "ندارد"}</code>`
          );
        }
        const yamlStr = buildMihomoYaml(entries, exits, st.settings);
        const subId = randomHex(12); // Cryptographically random, NOT derivable from userId!
        const subUrl = `${origin}/sub/${subId}`;
        const subsStub = this.env.SUBS_DO.get(this.env.SUBS_DO.idFromName("global"));
        await subsStub.fetch("https://internal/put", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: subId,
            content: yamlStr,
            contentType: "text/yaml; charset=utf-8",
            fileExt: "yaml",
            ttlMs: LIMITS.SUB_TTL_MS,
          }),
        });
        st.lastSubAt = now;
        st.lastSubUrl = subUrl;
        st.subId = subId;
        this.saveUserState(st);

        return sendMessage(
          this.env.BOT_TOKEN,
          chatId,
          `🔗 <b>لینک ساب‌اسکریپشن میهومو / FlClash آماده است!</b>\n\n<code>${subUrl}</code>\n\n⏳ اعتبار: <b>۲۴ ساعت</b> (بدون کش قدیمی؛ همیشه آخرین نسخه).`,
          {
            inline_keyboard: [
              [{ text: "📋 کپی لینک ساب", copy_text: { text: subUrl } }],
              [{ text: "🔄 شروع جدید", callback_data: "START_NEW" }],
            ],
          }
        );
      }

      if (data === "OUT_XRAY_JSON") {
        if (entries.length === 0) return sendMessage(this.env.BOT_TOKEN, chatId, "⚠️ لیست سرور اول خالی است.");
        const jsonObj = buildXrayChainJson(entries, exits);
        const jsonStr = JSON.stringify(jsonObj, null, 2);
        return sendDocument(
          this.env.BOT_TOKEN,
          chatId,
          "chainsaz-xray-chain.json",
          jsonStr,
          `🟠 <b>فایل زنجیره‌شده برای v2rayN / v2rayNG / PattNG</b>\nآماده وارد کردن مستقیم در برنامه (سرور اول به سرور دوم متصل شده است).`,
          navKb
        );
      }

      if (data === "OUT_SINGBOX_JSON") {
        if (entries.length === 0) return sendMessage(this.env.BOT_TOKEN, chatId, "⚠️ لیست سرور اول خالی است.");
        const jsonObj = buildSingboxChainJson(entries, exits);
        const jsonStr = JSON.stringify(jsonObj, null, 2);
        return sendDocument(
          this.env.BOT_TOKEN,
          chatId,
          "chainsaz-singbox-chain.json",
          jsonStr,
          `🟣 <b>فایل زنجیره‌شده برای Hiddify / Throne / NekoBox / Exclave</b>\nآماده وارد کردن مستقیم در برنامه (سرور اول به سرور دوم متصل شده است).`,
          navKb
        );
      }

      if (data === "OUT_MAHSA_CHAIN") {
        if (entries.length === 0 || exits.length === 0) {
          return sendMessage(
            this.env.BOT_TOKEN,
            chatId,
            "⚠️ برای ساخت لینک زنجیره MahsaNG باید حداقل یک «سرور اول» و یک «سرور دوم» فرستاده باشید."
          );
        }
        const validEntries = entries.map((p, i) => ({ proxy: p, uri: toUri(p, `Entry-${i + 1}`) })).filter((x) => x.uri);
        const validExits = exits.map((p, i) => ({ proxy: p, uri: toUri(p, `Exit-${i + 1}`) })).filter((x) => x.uri);
        if (validEntries.length === 0 || validExits.length === 0) {
          return sendMessage(this.env.BOT_TOKEN, chatId, "⚠️ کانفیگ‌ها قابل تبدیل به URI نبودند.");
        }
        const links = [];
        outer: for (const e of validEntries) {
          for (const x of validExits) {
            if (links.length >= LIMITS.MAX_CHAINS) break outer;
            links.push(await buildMahsaChainUri(e.proxy, x.proxy, e.uri, x.uri));
          }
        }
        const fullText = links.join("\n");
        const msgText = `⛓️ <b>لینک زنجیره MahsaNG (${links.length} ترکیب):</b>\n\n<pre>${escapeHtml(fullText)}</pre>`;
        if (msgText.length <= 3900) {
          const res = await sendMessage(this.env.BOT_TOKEN, chatId, msgText, navKb);
          if (res?.ok) return res;
        }
        return sendDocument(this.env.BOT_TOKEN, chatId, "mahsa-chains.txt", fullText, `⛓️ فایل لینک‌های زنجیره MahsaNG`, navKb);
      }

      if (data === "OUT_URI") {
        if (entries.length === 0) return sendMessage(this.env.BOT_TOKEN, chatId, "⚠️ لیست سرور اول خالی است.");
        const entryUris = entries.map((p, i) => toUri(p, `Server1-${i + 1}`)).filter(Boolean);
        const exitUris = exits.map((p, i) => toUri(p, `Server2-${i + 1}`)).filter(Boolean);
        if (entryUris.length === 0 && exitUris.length === 0) {
          return sendMessage(this.env.BOT_TOKEN, chatId, "⚠️ هیچ‌کدام از کانفیگ‌ها قابل تبدیل به لینک ساده نبودند.");
        }
        const fullText =
          exitUris.length > 0
            ? `# === سرور اول (مسیر اتصال) ===\n${entryUris.join("\n")}\n\n# === سرور دوم (مقصد نهایی) ===\n${exitUris.join("\n")}`
            : entryUris.join("\n");
        const msgText = `🔗 <b>لینک‌های ساده (آماده کپی):</b>\n\n<pre>${escapeHtml(fullText)}</pre>`;
        if (msgText.length <= 3900) {
          const res = await sendMessage(this.env.BOT_TOKEN, chatId, msgText, navKb);
          if (res?.ok) return res;
        }
        return sendDocument(this.env.BOT_TOKEN, chatId, "uris.txt", fullText, "🔗 فایل لینک‌های ساده آماده است.", navKb);
      }
    } catch (err) {
      console.error("handleCallback error:", err);
      return sendMessage(
        this.env.BOT_TOKEN,
        chatId,
        `❌ خطای غیرمنتظره:\n<code>${escapeHtml(err?.message || String(err))}</code>`
      );
    }
  }
}

// ============================================================================
// UI Menus
// ============================================================================

async function sendMainMenu(env, chatId, state, notice = "") {
  const tpl = state.settings.template === "full" ? "کامل (تفکیک سایت‌های ایرانی)" : "سبک و ساده";
  const mode = state.settings.chainMode === "cartesian" ? "همه ترکیب‌ها" : "انتخاب گروهی";
  const prefix = notice ? `${notice}\n\n` : "";
  const text =
    `${prefix}👋 <b>ربات زنجیره‌ساز کانفیگ (ChainSazBot)</b>\n\n` +
    `این ربات دو کانفیگ را به هم وصل می‌کند:\n` +
    `<b>گوشی شما ➔ سرور اول ➔ سرور دوم ➔ اینترنت</b>\n\n` +
    `⚙️ تنظیمات فعلی:\n` +
    `• چیدمان فایل: <b>${tpl}</b>\n` +
    `• مدل ترکیب: <b>${mode}</b>\n` +
    `• ضد لوپ: <b>${state.settings.loopRules ? "فعال ✅" : "غیرفعال ❌"}</b>\n\n` +
    `برای شروع روی دکمه زیر بزنید:`;
  return sendMessage(env.BOT_TOKEN, chatId, text, {
    inline_keyboard: [
      [{ text: "🚀 شروع", callback_data: "START_NEW" }],
      [
        { text: "⚙️ تنظیمات", callback_data: "OPEN_SETTINGS" },
        { text: "📖 راهنما", callback_data: "SHOW_HELP" },
      ],
    ],
  });
}

async function sendEntryPrompt(env, chatId, state, count, header = "") {
  const text =
    `${header ? header + "\n\n" : ""}` +
    `📥 <b>مرحله ۱ از ۲: ارسال «سرور اول» (مسیر اتصال)</b>\n` +
    `💡 <i>این اولین سروری است که اینترنت شما مستقیم به آن وصل می‌شود (معمولاً کانفیگی که روی اینترنت ایران کار می‌کند).</i>\n\n` +
    `📦 ثبت‌شده: <b>${count} از ${LIMITS.MAX_ENTRIES}</b>\n` +
    `متن یا فایل (تکی یا چندتا با هم) بفرستید.`;
  const kb = [];
  if (count > 0) {
    kb.push([{ text: `➡️ سرور دوم (${count})`, callback_data: "GO_EXIT" }]);
    kb.push([{ text: `⏭️ ساخت بدون زنجیره (${count})`, callback_data: "BUILD_MENU" }]);
    kb.push([
      { text: "📋 لیست", callback_data: "SHOW_QUEUE" },
      { text: "↩️ حذف آخری", callback_data: "POP_ENTRY" },
      { text: "🗑 پاک کردن", callback_data: "CLEAR_ENTRY" },
    ]);
  }
  kb.push([
    { text: "⚙️ تنظیمات", callback_data: "OPEN_SETTINGS" },
    { text: "🏠 منو", callback_data: "MENU_MAIN" },
  ]);
  return sendMessage(env.BOT_TOKEN, chatId, text, { inline_keyboard: kb });
}

async function sendExitPrompt(env, chatId, state, eCount, xCount, header = "") {
  const chains =
    state.settings.chainMode === "cartesian"
      ? Math.min(eCount * xCount, LIMITS.MAX_CHAINS)
      : xCount;
  const text =
    `${header ? header + "\n\n" : ""}` +
    `📤 <b>مرحله ۲ از ۲ (اختیاری): ارسال «سرور دوم» (مقصد نهایی)</b>\n` +
    `💡 <i>این سروری است که در نهایت شما را به سایت‌ها وصل می‌کند (مثلاً WireGuard، Proton یا سرور تمیز).</i>\n\n` +
    `• سرور اول ثبت‌شده: <b>${eCount}</b>\n` +
    `• سرور دوم ثبت‌شده: <b>${xCount} از ${LIMITS.MAX_EXITS}</b>\n\n` +
    `کانفیگ‌های سرور دوم را بفرستید یا این مرحله را رد کنید.`;
  const kb = [];
  if (xCount > 0) {
    kb.push([{ text: `✅ ساخت فایل (${chains})`, callback_data: "BUILD_MENU" }]);
    kb.push([
      { text: "📋 لیست", callback_data: "SHOW_QUEUE" },
      { text: "↩️ حذف آخری", callback_data: "POP_EXIT" },
      { text: "🗑 پاک کردن", callback_data: "CLEAR_EXIT" },
    ]);
  } else {
    kb.push([{ text: `⏭️ رد کردن (${eCount})`, callback_data: "BUILD_MENU" }]);
  }
  kb.push([
    { text: "⬅️ سرور اول", callback_data: "GO_ENTRY" },
    { text: "⚙️ تنظیمات", callback_data: "OPEN_SETTINGS" },
  ]);
  return sendMessage(env.BOT_TOKEN, chatId, text, { inline_keyboard: kb });
}

async function sendBuildMenu(env, chatId, state, eCount, xCount) {
  const hasExits = xCount > 0;
  const tpl = state.settings.template === "full" ? "کامل (تفکیک سایت‌های ایرانی)" : "سبک و ساده";
  const mode = !hasExits
    ? `مستقیم (${eCount} کانفیگ)`
    : state.settings.chainMode === "cartesian"
    ? `همه ترکیب‌ها (${Math.min(eCount * xCount, LIMITS.MAX_CHAINS)} زنجیره)`
    : `انتخاب گروهی`;
  const text =
    `⚙️ <b>آماده ساخت فایل نهایی</b>\n\n` +
    `• سرور اول: <b>${eCount}</b> | سرور دوم: <b>${xCount}</b>\n` +
    `• چیدمان فایل: <b>${tpl}</b> | مدل: <b>${mode}</b>\n\n` +
    `برنامه مورد نظرتان را انتخاب کنید:`;
  return sendMessage(env.BOT_TOKEN, chatId, text, {
    inline_keyboard: [
      [{ text: "📄 FlClash / Mihomo", callback_data: "OUT_MIHOMO" }],
      [{ text: "🟣 Hiddify / Throne / Exclave", callback_data: "OUT_SINGBOX_JSON" }],
      [{ text: "🟠 v2rayN / v2rayNG / PattNG", callback_data: "OUT_XRAY_JSON" }],
      ...(hasExits ? [[{ text: "⛓️ MahsaNG", callback_data: "OUT_MAHSA_CHAIN" }]] : []),
      [{ text: "🔗 لینک ساده (URI)", callback_data: "OUT_URI" }],
      [
        { text: hasExits ? "⬅️ سرور دوم" : "➕ سرور دوم", callback_data: "GO_EXIT" },
        { text: "⚙️ تنظیمات", callback_data: "OPEN_SETTINGS" },
      ],
    ],
  });
}

async function sendSettingsMenu(env, chatId, state, editMsgId = null, counts = { entries: 0, exits: 0 }) {
  const s = state.settings;
  const text =
    `⚙️ <b>تنظیمات ربات</b>\n\n` +
    `• <b>چیدمان فایل:</b> ${s.template === "full" ? "کامل (تفکیک سایت‌های ایرانی)" : "سبک و ساده"}\n` +
    `• <b>مدل ترکیب سرورها:</b> ${s.chainMode === "cartesian" ? "همه ترکیب‌ها (ترکیب تک‌تک)" : "انتخاب گروهی (سوییچ آزاد)"}\n` +
    `• <b>ضد لوپ خودکار:</b> ${s.loopRules ? "فعال ✅ (جلوگیری از دور زدن مسیر)" : "غیرفعال ❌"}`;
  const markup = {
    inline_keyboard: [
      [{ text: `📄 چیدمان: ${s.template === "full" ? "کامل" : "سبک"}`, callback_data: "SET_TOGGLE_TPL" }],
      [{ text: `🔗 ترکیب: ${s.chainMode === "cartesian" ? "همه ترکیب‌ها" : "گروهی"}`, callback_data: "SET_TOGGLE_CHAIN" }],
      [{ text: `🛡️ ضد لوپ: ${s.loopRules ? "فعال ✅" : "خاموش ❌"}`, callback_data: "SET_TOGGLE_LOOP" }],
      [
        { text: "🏠 منو", callback_data: "MENU_MAIN" },
        ...(counts.entries > 0 ? [{ text: "✅ ساخت فایل", callback_data: "BUILD_MENU" }] : []),
      ],
    ],
  };
  if (editMsgId) {
    return tgApi(env.BOT_TOKEN, "editMessageText", {
      chat_id: chatId,
      message_id: editMsgId,
      text,
      parse_mode: "HTML",
      reply_markup: markup,
    });
  }
  return sendMessage(env.BOT_TOKEN, chatId, text, markup);
}

async function sendHelp(env, chatId) {
  const text =
    `📖 <b>راهنمای فرمت‌ها و کلاینت‌های پشتیبانی‌شده</b>\n\n` +
    `<b>پروتکل‌های ورودی (متن یا فایل):</b>\n` +
    `• <code>http</code>, <code>socks/socks5</code>, <code>ss</code>, <code>ssr</code>, <code>vmess</code>, <code>vless</code>, <code>trojan</code>, <code>anytls</code>\n` +
    `• <code>hysteria2/hy2</code>, <code>shadowquic</code>, <code>wireguard</code> (AmneziaWG v1–v3.1), <code>ssh</code>, <code>masque</code>, <code>openvpn (.ovpn)</code>\n` +
    `• پروتکل‌های مش/تونل میهومو: <code>easytier</code>, <code>tailscale</code>, <code>trusttunnel</code>, <code>zerotier</code>\n\n` +
    `<b>خروجی ابزارها:</b>\n` +
    `• <b>WarpScout-Android</b>: فایل <code>.conf</code>، <code>usque config.json</code>، <code>mihomo.yaml</code>، <code>mihomo-json</code>، <code>xray</code> و <code>sing-box</code>\n` +
    `• <b>Masque-Generator</b>: خروجی‌های Clash/Mihomo، Throne، Hiddify، v2rayN/v2rayNG و JSON\n\n` +
    `<b>خروجی زنجیره برای کلاینت‌ها:</b>\n` +
    `• FlClash / Mihomo (YAML + ساب ۲۴ ساعته)\n` +
    `• MahsaNG (<code>mahsa-chain://</code>)\n` +
    `• Hiddify / Throne / NekoBox / Exclave (sing-box JSON)\n` +
    `• v2rayN / v2rayNG / PattNG (Xray JSON)`;
  return sendMessage(env.BOT_TOKEN, chatId, text, {
    inline_keyboard: [
      [{ text: "🚀 شروع", callback_data: "START_NEW" }],
      [{ text: "🏠 منو", callback_data: "MENU_MAIN" }],
    ],
  });
}

// ============================================================================
// Universal Config Parser (URI, WireGuard/AWG, OpenVPN, Usque/WarpScout/Masque-Generator, Mihomo YAML/JSON, Xray JSON, sing-box JSON)
// ============================================================================

function parseAnyConfig(raw, fileName = "") {
  const text = String(raw || "").trim();
  if (!text) return [];
  const results = [];

  // 1. JSON formats (Usque/WarpScout/Masque-Generator, mihomo-json, Xray, sing-box)
  if (
    (text.startsWith("{") && text.endsWith("}")) ||
    (text.startsWith("[") && text.endsWith("]"))
  ) {
    try {
      const parsedJson = JSON.parse(text);
      const fromJson = parseJsonConfigs(parsedJson, fileName);
      if (fromJson.length > 0) return fromJson.map(normalizeProxy);
    } catch (_) {}
  }

  // 2. WireGuard / AmneziaWG INI (.conf) - supports WarpScout chained dual-interface .conf too!
  if (text.includes("[Interface]") && text.includes("[Peer]")) {
    const sections = text.split(/(?=\[Interface\])/i).filter((s) => /\[Interface\]/i.test(s) && /\[Peer\]/i.test(s));
    sections.forEach((sec, idx) => {
      const wg = parseWireGuardIni(sec, sections.length > 1 ? `${cleanName(fileName) || "WARP"}-${idx === 0 ? "outer" : "inner"}` : fileName);
      if (wg) results.push(normalizeProxy(wg));
    });
    if (results.length > 0) return results;
  }

  // 3. OpenVPN (.ovpn)
  if (/\bremote\s+\S+\s+\d+/i.test(text) && (/<ca>|<cert>|<tls-auth>|<tls-crypt>|\bclient\b/i.test(text))) {
    const ovpn = parseOpenVpnConfig(text, fileName);
    if (ovpn) results.push(normalizeProxy(ovpn));
    return results;
  }

  // 4. Mihomo YAML (proxies:)
  if (/(^|\n)\s*proxies:\s*(\n|$)/i.test(text)) {
    const yamls = parseSimpleMihomoProxies(text);
    if (yamls.length > 0) return yamls.map(normalizeProxy);
  }

  // 5. URI lines (supports messy/glued links too!)
  const uriList = extractUris(text);
  for (const uri of uriList) {
    const p = parseUriToProxy(uri);
    if (p) results.push(normalizeProxy(p));
  }

  return results;
}

function parseJsonConfigs(j, fileName) {
  const out = [];
  const baseName = cleanName(fileName) || "Node";

  // Single Usque / WarpScout / Masque-Generator account JSON
  if (j && !Array.isArray(j) && j.private_key && (j.endpoint_pub_key || j.endpoint_public_key || j.public_key)) {
    const pubRaw = j.endpoint_pub_key || j.endpoint_public_key || j.public_key || "";
    const cleanPub = String(pubRaw)
      .replace(/-----BEGIN PUBLIC KEY-----/g, "")
      .replace(/-----END PUBLIC KEY-----/g, "")
      .replace(/\s+/g, "");
    const server = j.endpoint_h2_v4 || j.endpoint_v4 || j.endpoint || "162.159.199.178";
    const ipRaw = j.tunnel_ipv4 || j.ipv4 || j.ip || "172.16.0.2/32";
    const ipv6Raw = j.tunnel_ipv6 || j.ipv6 || "";
    out.push({
      name: j.name || baseName || `MASQUE-${server}`,
      type: "masque",
      server: String(server).split(":")[0],
      port: 443,
      "private-key": j.private_key,
      "public-key": cleanPub,
      ip: ensureCidr(ipRaw, false),
      ...(ipv6Raw ? { ipv6: ensureCidr(ipv6Raw, true) } : {}),
      mtu: parseInt(j.mtu || "1280", 10),
      udp: true,
      network: j.endpoint_h2_v4 ? "h2" : (j.network || "h2"),
      sni: j.sni || "consumer-masque.cloudflareclient.com",
      "remote-dns-resolve": true,
      dns: ["1.1.1.1", "1.0.0.1"],
    });
    return out;
  }

  // mihomo-json: { proxies: [...] } or array of Mihomo proxy objects
  const maybeMihomoArr = Array.isArray(j) ? j : Array.isArray(j?.proxies) ? j.proxies : null;
  if (maybeMihomoArr) {
    for (const item of maybeMihomoArr) {
      if (!item || typeof item !== "object" || !item.type) continue;
      // Distinguish Mihomo modern WireGuard (uses peers[0].server + private-key) from sing-box (uses peers[0].address + private_key)
      const isMihomoWg =
        item.type === "wireguard" &&
        (item["private-key"] !== undefined || (Array.isArray(item.peers) && item.peers[0]?.server));
      if (isMihomoWg) {
        const peer = Array.isArray(item.peers) && item.peers[0] ? item.peers[0] : {};
        const normalized = {
          ...item,
          name: item.name || `${item.type}-${item.server || peer.server || baseName}`,
          server: item.server || peer.server,
          port: item.port || peer.port || 51820,
          ...(item["public-key"] || peer["public-key"] ? { "public-key": item["public-key"] || peer["public-key"] } : {}),
          ...(item["pre-shared-key"] || peer["pre-shared-key"] ? { "pre-shared-key": item["pre-shared-key"] || peer["pre-shared-key"] } : {}),
          ...(item["persistent-keepalive"] || peer["persistent-keepalive"] ? { "persistent-keepalive": item["persistent-keepalive"] || peer["persistent-keepalive"] } : {}),
          ...(item.reserved || peer.reserved ? { reserved: item.reserved || peer.reserved } : {}),
        };
        delete normalized.peers;
        if (normalized.server) out.push(normalized);
        continue;
      }
      if (item.server || item["network-id"] || item["network-name"] || item["auth-key"]) {
        out.push({
          ...item,
          name: item.name || `${item.type}-${item.server || baseName}`,
        });
      }
    }
    if (out.length > 0) return out;
  }

  // sing-box JSON (endpoints + outbounds from WarpScout / Masque-Generator / Throne / Hiddify)
  const sbNodes = [];
  if (Array.isArray(j?.endpoints)) sbNodes.push(...j.endpoints);
  if (Array.isArray(j?.outbounds)) sbNodes.push(...j.outbounds);
  if (Array.isArray(j)) sbNodes.push(...j);

  for (const node of sbNodes) {
    if (!node || typeof node !== "object") continue;

    // Xray outbound detection (has protocol + settings)
    if (node.protocol && node.settings) {
      const xp = parseXrayOutbound(node, baseName);
      if (xp) out.push(xp);
      continue;
    }

    // sing-box outbound/endpoint detection (has type + server/peers)
    if (node.type && !["direct", "block", "dns", "selector", "urltest", "freedom", "blackhole"].includes(node.type)) {
      const sp = parseSingboxNode(node, baseName);
      if (sp) out.push(sp);
    }
  }

  return out;
}

function parseXrayOutbound(ob, fallbackName) {
  const proto = String(ob.protocol || "").toLowerCase();
  const tag = ob.tag || `${proto}-${fallbackName}`;
  const s = ob.settings || {};
  const stream = ob.streamSettings || {};

  if (proto === "vless" || proto === "vmess") {
    const vnext = s.vnext?.[0];
    const user = vnext?.users?.[0];
    if (!vnext || !user) return null;
    const p = {
      name: tag,
      type: proto,
      server: vnext.address,
      port: parseInt(vnext.port || "443", 10),
      uuid: user.id,
      udp: true,
      network: stream.network || "tcp",
      tls: stream.security === "tls" || stream.security === "reality",
      ...(proto === "vmess" ? { alterId: parseInt(user.alterId || "0", 10), cipher: user.security || "auto" } : {}),
      ...(user.flow ? { flow: user.flow } : {}),
    };
    const tlsSet = stream.tlsSettings || stream.realitySettings;
    if (tlsSet?.serverName) p.servername = tlsSet.serverName;
    if (tlsSet?.fingerprint) p["client-fingerprint"] = tlsSet.fingerprint;
    if (stream.security === "reality" && stream.realitySettings?.publicKey) {
      p["reality-opts"] = {
        "public-key": stream.realitySettings.publicKey,
        ...(stream.realitySettings.shortId ? { "short-id": stream.realitySettings.shortId } : {}),
      };
    }
    if (p.network === "ws" && stream.wsSettings) {
      p["ws-opts"] = {
        path: stream.wsSettings.path || "/",
        ...(stream.wsSettings.headers ? { headers: stream.wsSettings.headers } : {}),
      };
    }
    if (p.network === "grpc" && stream.grpcSettings?.serviceName) {
      p["grpc-opts"] = { "grpc-service-name": stream.grpcSettings.serviceName };
    }
    return p;
  }

  if (proto === "trojan" || proto === "shadowsocks") {
    const srv = s.servers?.[0];
    if (!srv) return null;
    if (proto === "trojan") {
      return {
        name: tag,
        type: "trojan",
        server: srv.address,
        port: parseInt(srv.port || "443", 10),
        password: srv.password || "",
        udp: true,
        ...(stream.tlsSettings?.serverName ? { sni: stream.tlsSettings.serverName } : {}),
      };
    }
    return {
      name: tag,
      type: "ss",
      server: srv.address,
      port: parseInt(srv.port || "443", 10),
      cipher: srv.method || "aes-128-gcm",
      password: srv.password || "",
      udp: true,
    };
  }

  if (proto === "socks" || proto === "http") {
    const srv = s.servers?.[0];
    if (!srv) return null;
    const u = srv.users?.[0];
    return {
      name: tag,
      type: proto === "socks" ? "socks5" : "http",
      server: srv.address,
      port: parseInt(srv.port || "1080", 10),
      ...(u?.user ? { username: u.user } : {}),
      ...(u?.pass ? { password: u.pass } : {}),
      ...(stream.security === "tls" ? { tls: true } : {}),
    };
  }

  if (proto === "wireguard" || proto === "amneziawg") {
    const peer = s.peers?.[0];
    if (!peer?.endpoint) return null;
    const [server, portStr] = splitHostPort(peer.endpoint, 51820);
    const addrs = Array.isArray(s.address) ? s.address : [s.address || "172.16.0.2/32"];
    const ipv4 = addrs.find((a) => !String(a).includes(":")) || "172.16.0.2/32";
    const ipv6 = addrs.find((a) => String(a).includes(":"));
    const wg = {
      name: tag,
      type: "wireguard",
      server,
      port: portStr,
      "private-key": s.secretKey || "",
      "public-key": peer.publicKey || "",
      ...(peer.preSharedKey ? { "pre-shared-key": peer.preSharedKey } : {}),
      ip: ensureCidr(ipv4, false),
      ...(ipv6 ? { ipv6: ensureCidr(ipv6, true) } : {}),
      ...(Array.isArray(s.reserved) ? { reserved: s.reserved } : {}),
      mtu: parseInt(s.mtu || "1280", 10),
      udp: true,
      "remote-dns-resolve": true,
    };
    if (s.jc !== undefined || s.s1 !== undefined || s.h1 !== undefined) {
      wg["amnezia-wg-option"] = {
        ...(s.jc !== undefined ? { jc: parseInt(s.jc, 10) } : {}),
        ...(s.jmin !== undefined ? { jmin: parseInt(s.jmin, 10) } : {}),
        ...(s.jmax !== undefined ? { jmax: parseInt(s.jmax, 10) } : {}),
        s1: parseInt(s.s1 || "0", 10),
        s2: parseInt(s.s2 || "0", 10),
        h1: s.h1 ?? 1,
        h2: s.h2 ?? 2,
        h3: s.h3 ?? 3,
        h4: s.h4 ?? 4,
      };
    }
    return wg;
  }

  if (proto === "masque") {
    const warp = stream.masqueSettings?.warp || {};
    // Support Xray (settings.address + settings.port) AND MahsaNG (settings.endpoint + settings.privateKey PEM)
    const rawEndpoint = s.endpoint || s.address || "162.159.199.178";
    const [host, epPort] = splitHostPort(Array.isArray(rawEndpoint) ? "162.159.199.178" : rawEndpoint, s.port || 443);
    const addrs = Array.isArray(warp.address)
      ? warp.address
      : Array.isArray(s.address)
      ? s.address
      : Array.isArray(s.localAddresses)
      ? s.localAddresses
      : [s.ipv4 || "172.16.0.2/32"];
    const ipv4 = addrs.find((a) => !String(a).includes(":")) || "172.16.0.2/32";
    const ipv6 = addrs.find((a) => String(a).includes(":"));
    const cleanPem = (k) => String(k || "").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
    const privKey = cleanPem(warp.privateKey || s.privateKey || s.private_key || "");
    const pubKey = cleanPem(warp.publicKey || s.publicKey || s.public_key || "");
    const alpn = stream.tlsSettings?.alpn || [];
    const network = s.transport || (alpn.includes("h3") ? "h3" : "h2");
    const dnsList = Array.isArray(s.remoteDNS) && s.remoteDNS.length > 0 ? s.remoteDNS : ["1.1.1.1", "1.0.0.1"];
    return {
      name: tag,
      type: "masque",
      server: host,
      port: parseInt(s.port || epPort || "443", 10),
      "private-key": privKey,
      ...(pubKey ? { "public-key": pubKey } : {}),
      ip: ensureCidr(ipv4, false),
      ...(ipv6 ? { ipv6: ensureCidr(ipv6, true) } : {}),
      mtu: parseInt(s.mtu || "1280", 10),
      udp: true,
      network,
      sni: stream.tlsSettings?.serverName || s.sni || "consumer-masque.cloudflareclient.com",
      "remote-dns-resolve": true,
      dns: dnsList,
    };
  }

  return null;
}

function parseSingboxNode(n, fallbackName) {
  const t = String(n.type || "").toLowerCase();
  const tag = n.tag || `${t}-${fallbackName}`;

  if (t === "wireguard") {
    const peer = n.peers?.[0];
    const server = peer?.address || n.server;
    const port = parseInt(peer?.port || n.server_port || "51820", 10);
    if (!server) return null;
    const addrs = Array.isArray(n.address)
      ? n.address
      : Array.isArray(n.local_address)
      ? n.local_address
      : ["172.16.0.2/32"];
    const ipv4 = addrs.find((a) => !String(a).includes(":")) || "172.16.0.2/32";
    const ipv6 = addrs.find((a) => String(a).includes(":"));
    return {
      name: tag,
      type: "wireguard",
      server,
      port,
      "private-key": n.private_key || "",
      "public-key": peer?.public_key || n.peer_public_key || "",
      ...(peer?.pre_shared_key || n.pre_shared_key
        ? { "pre-shared-key": peer?.pre_shared_key || n.pre_shared_key }
        : {}),
      ip: ensureCidr(ipv4, false),
      ...(ipv6 ? { ipv6: ensureCidr(ipv6, true) } : {}),
      ...(peer?.reserved || n.reserved ? { reserved: peer?.reserved || n.reserved } : {}),
      mtu: parseInt(n.mtu || "1280", 10),
      udp: true,
      "remote-dns-resolve": true,
    };
  }

  if (t === "masque") {
    // Support Hiddify v5.5.5+ (device object), Throne (peer_public_key), and Karing (profile object)
    const dev = n.device || n.profile || {};
    const epRaw = dev.endpoint_h2_v4 || dev.endpoint_v4 || dev.endpoint_h2_v6 || dev.endpoint_v6 || n.server || "";
    const [epHost, epPort] = splitHostPort(epRaw, n.server_port || n.port || 443);
    const server = n.server || n.address || epHost;
    if (!server) return null;
    const addrs = Array.isArray(n.local_address)
      ? n.local_address
      : Array.isArray(n.address)
      ? n.address
      : [dev.ipv4 || dev.ipv4_address || "172.16.0.2/32", ...(dev.ipv6 || dev.ipv6_address ? [dev.ipv6 || dev.ipv6_address] : [])];
    const ipv4 = addrs.find((a) => !String(a).includes(":")) || "172.16.0.2/32";
    const ipv6 = addrs.find((a) => String(a).includes(":"));
    const privKey = n.private_key || dev.private_key || "";
    const pubKey = n.public_key || n.peer_public_key || n.endpoint_public_key || dev.endpoint_public_key || dev.public_key || "";
    const network = n.use_l4_proxy
      ? "h3-l4proxy"
      : n.use_http2 || n.network === "h2" || dev.endpoint_h2_v4 || dev.endpoint_h2_v6
      ? "h2"
      : n.network || "h3";
    return {
      name: tag,
      type: "masque",
      server,
      port: parseInt(n.server_port || n.port || epPort || "443", 10),
      "private-key": privKey,
      ...(pubKey ? { "public-key": String(pubKey).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "") } : {}),
      ip: ensureCidr(ipv4, false),
      ...(ipv6 ? { ipv6: ensureCidr(ipv6, true) } : {}),
      mtu: parseInt(n.mtu || "1280", 10),
      udp: network !== "h3-l4proxy",
      network,
      sni: n.tls?.server_name || n.server_name || n.sni || "consumer-masque.cloudflareclient.com",
      "remote-dns-resolve": true,
      dns: ["1.1.1.1", "1.0.0.1"],
    };
  }

  if (!n.server) return null;
  if (t === "vless" || t === "vmess") {
    const p = {
      name: tag,
      type: t,
      server: n.server,
      port: parseInt(n.server_port || "443", 10),
      uuid: n.uuid || "",
      udp: true,
      network: n.transport?.type || "tcp",
      tls: Boolean(n.tls?.enabled),
      ...(t === "vmess" ? { alterId: parseInt(n.alter_id || "0", 10), cipher: n.security || "auto" } : {}),
      ...(n.flow ? { flow: n.flow } : {}),
      ...(n.tls?.server_name ? { servername: n.tls.server_name } : {}),
      ...(n.tls?.utls?.fingerprint ? { "client-fingerprint": n.tls.utls.fingerprint } : {}),
    };
    if (n.tls?.reality?.public_key) {
      p["reality-opts"] = {
        "public-key": n.tls.reality.public_key,
        ...(n.tls.reality.short_id ? { "short-id": n.tls.reality.short_id } : {}),
      };
    }
    if (p.network === "ws" && n.transport) {
      p["ws-opts"] = {
        path: n.transport.path || "/",
        ...(n.transport.headers ? { headers: n.transport.headers } : {}),
      };
    }
    if (p.network === "grpc" && n.transport?.service_name) {
      p["grpc-opts"] = { "grpc-service-name": n.transport.service_name };
    }
    return p;
  }

  if (t === "shadowsocks") {
    return {
      name: tag,
      type: "ss",
      server: n.server,
      port: parseInt(n.server_port || "443", 10),
      cipher: n.method || "aes-128-gcm",
      password: n.password || "",
      udp: true,
    };
  }

  if (t === "trojan" || t === "anytls" || t === "hysteria2") {
    return {
      name: tag,
      type: t,
      server: n.server,
      port: parseInt(n.server_port || "443", 10),
      password: n.password || "",
      udp: true,
      ...(n.tls?.server_name ? { sni: n.tls.server_name } : {}),
      ...(n.tls?.insecure ? { "skip-cert-verify": true } : {}),
      ...(n.obfs?.type ? { obfs: n.obfs.type, "obfs-password": n.obfs.password || "" } : {}),
    };
  }

  if (t === "socks" || t === "http") {
    return {
      name: tag,
      type: t === "socks" ? "socks5" : "http",
      server: n.server,
      port: parseInt(n.server_port || "1080", 10),
      ...(n.username ? { username: n.username } : {}),
      ...(n.password ? { password: n.password } : {}),
      ...(n.tls?.enabled ? { tls: true } : {}),
    };
  }

  if (t === "ssh") {
    return {
      name: tag,
      type: "ssh",
      server: n.server,
      port: parseInt(n.server_port || "22", 10),
      user: n.user || "root",
      ...(n.password ? { password: n.password } : {}),
      ...(n.private_key ? { "private-key": n.private_key } : {}),
    };
  }

  return null;
}

function parseWireGuardIni(text, fileName) {
  const lines = text.split(/\r?\n/);
  const data = {};
  let commentName = "";
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      if (!commentName && /[A-Z]{2}-[A-Z0-9]+#\d+/i.test(line)) {
        commentName = line.replace(/^#\s*/, "").trim();
      }
      continue;
    }
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    data[line.slice(0, eqIdx).trim()] = line.slice(eqIdx + 1).trim();
  }
  if (!data.PrivateKey || !data.PublicKey || !data.Endpoint) return null;
  const [server, port] = splitHostPort(data.Endpoint, 51820);
  const addrs = (data.Address || "172.16.0.2/32").split(",").map((s) => s.trim());
  const ipv4 = addrs.find((a) => !a.includes(":")) || "172.16.0.2/32";
  const ipv6 = addrs.find((a) => a.includes(":"));
  const dns = data.DNS ? data.DNS.split(",").map((s) => s.trim()) : ["1.1.1.1"];

  const proxy = {
    name: commentName || cleanName(fileName) || `WG-${server}`,
    type: "wireguard",
    server,
    port,
    ip: ensureCidr(ipv4, false),
    ...(ipv6 ? { ipv6: ensureCidr(ipv6, true) } : {}),
    "private-key": data.PrivateKey,
    "public-key": data.PublicKey,
    ...(data.PresharedKey ? { "pre-shared-key": data.PresharedKey } : {}),
    mtu: parseInt(data.MTU || "1280", 10),
    udp: true,
    "persistent-keepalive": parseInt(data.PersistentKeepalive || "25", 10),
    "remote-dns-resolve": true,
    dns,
  };

  const awgMap = {
    Jc: ["jc", "int"], Jmin: ["jmin", "int"], Jmax: ["jmax", "int"],
    S1: ["s1", "int"], S2: ["s2", "int"], S3: ["s3", "int"], S4: ["s4", "int"],
    H1: ["h1", "strOrInt"], H2: ["h2", "strOrInt"], H3: ["h3", "strOrInt"], H4: ["h4", "strOrInt"],
    I1: ["i1", "str"], I2: ["i2", "str"], I3: ["i3", "str"], I4: ["i4", "str"], I5: ["i5", "str"],
    J1: ["j1", "str"], J2: ["j2", "str"], J3: ["j3", "str"], Itime: ["itime", "int"],
    HeaderProtectionKey: ["header-protection-key", "str"],
    ContentPaddingAddition: ["content-padding-addition", "str"],
    RekeyAfterTime: ["rekey-after-time", "int"],
    RekeyTimeout: ["rekey-timeout", "int"],
    RejectAfterTime: ["reject-after-time", "int"],
    KeepaliveTimeout: ["keepalive-timeout", "int"],
    MaxHandshakeAttempts: ["max-handshake-attempts", "int"],
    RandomTrailers: ["random-trailers", "bool"],
    DisableCookies: ["disable-cookies", "bool"],
  };

  if (Object.keys(awgMap).some((k) => data[k] !== undefined)) {
    const awg = {};
    const v3Keys = ["HeaderProtectionKey", "ContentPaddingAddition", "RandomTrailers", "DisableCookies", "RekeyAfterTime"];
    if (v3Keys.some((k) => data[k] !== undefined)) awg.version = 3;
    for (const [iniKey, [yamlKey, kind]] of Object.entries(awgMap)) {
      if (data[iniKey] === undefined) continue;
      const val = data[iniKey];
      if (kind === "int") awg[yamlKey] = parseInt(val, 10);
      else if (kind === "bool") awg[yamlKey] = val.toLowerCase() === "on" || val.toLowerCase() === "true";
      else if (kind === "strOrInt") awg[yamlKey] = /^\d+$/.test(val) ? parseInt(val, 10) : val;
      else awg[yamlKey] = val;
    }
    if (awg.s1 === undefined) awg.s1 = 0;
    if (awg.s2 === undefined) awg.s2 = 0;
    if (awg.h1 === undefined) awg.h1 = 1;
    if (awg.h2 === undefined) awg.h2 = 2;
    if (awg.h3 === undefined) awg.h3 = 3;
    if (awg.h4 === undefined) awg.h4 = 4;
    proxy["amnezia-wg-option"] = awg;
  }
  return proxy;
}

function parseOpenVpnConfig(text, fileName) {
  const remoteMatch = text.match(/^\s*remote\s+(\S+)\s+(\d+)(?:\s+(udp|tcp\S*))?/im);
  if (!remoteMatch) return null;
  const protoMatch = text.match(/^\s*proto\s+(udp|tcp\S*)/im);
  const cipherMatch = text.match(/^\s*cipher\s+(\S+)/im);
  const authMatch = text.match(/^\s*auth\s+(\S+)/im);
  const keyDirMatch = text.match(/^\s*key-direction\s+(\d+)/im);

  const extractBlock = (tag) => {
    const m = text.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i"));
    return m ? m[1].trim() : "";
  };

  const ca = extractBlock("ca");
  const cert = extractBlock("cert");
  const key = extractBlock("key");
  const tlsAuth = extractBlock("tls-auth");
  const tlsCrypt = extractBlock("tls-crypt");
  const tlsCryptV2 = extractBlock("tls-crypt-v2");

  const protoRaw = (remoteMatch[3] || protoMatch?.[1] || "udp").toLowerCase();
  const proxy = {
    name: cleanName(fileName) || `OVPN-${remoteMatch[1]}`,
    type: "openvpn",
    server: remoteMatch[1],
    port: parseInt(remoteMatch[2], 10),
    proto: protoRaw.startsWith("tcp") ? "tcp" : "udp",
    ...(cipherMatch ? { cipher: cipherMatch[1] } : {}),
    ...(authMatch ? { auth: authMatch[1] } : {}),
    ...(ca ? { ca } : {}),
    // Auto-heal: Mihomo crashes if only one of cert/key is present
    ...(cert && key ? { cert, key } : {}),
    ...(tlsCryptV2
      ? { "tls-crypt-v2": tlsCryptV2 }
      : tlsCrypt
      ? { "tls-crypt": tlsCrypt }
      : tlsAuth
      ? { "tls-auth": tlsAuth, ...(keyDirMatch ? { "key-direction": keyDirMatch[1] } : {}) }
      : {}),
  };
  return proxy;
}

function parseSimpleMihomoProxies(yamlText) {
  const proxies = [];
  const blocks = yamlText.split(/\n\s*-\s+name:\s*/).slice(1);
  const subKeys = new Set([
    "amnezia-wg-option",
    "ip-stack",
    "ws-opts",
    "grpc-opts",
    "xhttp-opts",
    "reality-opts",
    "plugin-opts",
    "ss-opts",
    "smux",
    "obfs-opts",
  ]);

  for (const block of blocks) {
    const lines = ("name: " + block).split(/\r?\n/);
    const obj = {};
    let stack = []; // [{ indent, key, ref }]
    let inPeers = false;

    for (const rawLine of lines) {
      if (!rawLine.trim() || rawLine.trim().startsWith("#")) continue;
      if (/^(proxy-groups|rules|rule-providers):/.test(rawLine)) break;

      const indent = rawLine.search(/\S/);
      const trimmed = rawLine.trim();

      if (trimmed.startsWith("peers:")) {
        inPeers = true;
        stack = [];
        continue;
      }

      if (trimmed.startsWith("- ") && inPeers && stack.length === 0) {
        const clean = trimmed.slice(2);
        const ci = clean.indexOf(":");
        if (ci > 0) {
          const k = clean.slice(0, ci).trim();
          const v = parseYamlScalar(clean.slice(ci + 1).trim());
          if (["server", "port", "public-key", "pre-shared-key", "persistent-keepalive", "reserved"].includes(k)) {
            obj[k] = v;
          }
        }
        continue;
      }

      // Pop nested maps when indent drops
      while (stack.length > 0 && indent <= stack[stack.length - 1].indent) {
        stack.pop();
      }
      if (indent <= 4 && !trimmed.startsWith("- ")) inPeers = false;

      const cleanLine = trimmed.replace(/^-\s+/, "");
      const colonIdx = cleanLine.indexOf(":");
      if (colonIdx === -1) continue;

      const k = cleanLine.slice(0, colonIdx).trim();
      const rawVal = cleanLine.slice(colonIdx + 1).trim();

      if (rawVal === "" && (subKeys.has(k) || stack.length > 0)) {
        const parent = stack.length > 0 ? stack[stack.length - 1].ref : obj;
        parent[k] = {};
        stack.push({ indent, key: k, ref: parent[k] });
        continue;
      }

      const parsedVal = parseYamlScalar(rawVal);
      if (stack.length > 0) {
        stack[stack.length - 1].ref[k] = parsedVal;
      } else if (inPeers) {
        if (["server", "port", "public-key", "pre-shared-key", "persistent-keepalive", "reserved"].includes(k)) {
          obj[k] = parsedVal;
        }
      } else {
        obj[k] = parsedVal;
      }
    }

    if (obj.name && obj.type && (obj.server || obj["network-id"] || obj["network-name"] || obj["auth-key"])) {
      proxies.push(obj);
    }
  }
  return proxies;
}

function parseYamlScalar(v) {
  const s = String(v || "").replace(/^["']|["']$/g, "");
  if (s === "true") return true;
  if (s === "false") return false;
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);
  if (s.startsWith("[") && s.endsWith("]")) {
    return s
      .slice(1, -1)
      .split(",")
      .map((x) => x.trim().replace(/^["']|["']$/g, ""))
      .filter(Boolean)
      .map((x) => (/^-?\d+$/.test(x) ? parseInt(x, 10) : x));
  }
  return s;
}

function extractUris(text) {
  const protos = [
    "vless", "vmess", "trojan", "ss", "ssr", "hysteria2", "hy2",
    "anytls", "shadowquic", "trusttunnel", "wireguard", "wg",
    "masque", "ssh", "socks5", "socks", "http", "https",
  ];
  const re = new RegExp(`(?:${protos.join("|")})(?::\\/\\/|%3a\\/\\/)[^\\s"'<>]+`, "gi");
  const matches = text.match(re) || [];
  return matches.map((m) => m.replace(/%3a\/\//i, "://").replace(/[.,;)\]]+$/, ""));
}

function parseUriToProxy(uri) {
  try {
    // 1. VMess (base64 JSON)
    if (/^vmess:\/\//i.test(uri)) {
      const b64 = uri.slice(8).split("#")[0].trim();
      const j = JSON.parse(safeBase64DecodeUtf8(b64));
      if (!j.add || !j.id) return null;
      const p = {
        name: j.ps || `vmess-${j.add}`,
        type: "vmess",
        server: j.add,
        port: parseInt(j.port || "443", 10),
        uuid: j.id,
        alterId: parseInt(j.aid || "0", 10),
        cipher: j.scy || "auto",
        network: j.net || "tcp",
        tls: j.tls === "tls",
        udp: true,
        ...(j.sni ? { servername: j.sni } : {}),
        ...(j.fp ? { "client-fingerprint": j.fp } : {}),
        _rawUri: uri,
      };
      if (p.network === "ws") {
        p["ws-opts"] = {
          path: j.path || "/",
          ...(j.host ? { headers: { Host: j.host } } : {}),
        };
      } else if (p.network === "grpc" && j.path) {
        p["grpc-opts"] = { "grpc-service-name": j.path };
      }
      return p;
    }

    // 2. SSR (base64url)
    if (/^ssr:\/\//i.test(uri)) {
      const decoded = safeBase64DecodeUtf8(uri.slice(6).trim());
      const [mainPart, paramPart = ""] = decoded.split("/?");
      const parts = mainPart.split(":");
      if (parts.length < 6) return null;
      const password = safeBase64DecodeUtf8(parts[5]);
      const qp = new URLSearchParams(paramPart);
      return {
        name: qp.get("remarks") ? safeBase64DecodeUtf8(qp.get("remarks")) : `ssr-${parts[0]}`,
        type: "ssr",
        server: parts[0],
        port: parseInt(parts[1], 10),
        protocol: parts[2],
        cipher: parts[3],
        obfs: parts[4],
        password,
        ...(qp.get("protoparam") ? { "protocol-param": safeBase64DecodeUtf8(qp.get("protoparam")) } : {}),
        ...(qp.get("obfsparam") ? { "obfs-param": safeBase64DecodeUtf8(qp.get("obfsparam")) } : {}),
        _rawUri: uri,
      };
    }

    const u = new URL(uri);
    const proto = u.protocol.replace(":", "").toLowerCase();
    const name = decodeURIComponent(u.hash.replace(/^#/, "")) || `${proto}-${u.hostname}`;
    const params = Object.fromEntries(u.searchParams.entries());

    if (proto === "vless") {
      const net = params.type || "tcp";
      const p = {
        name,
        type: "vless",
        server: u.hostname,
        port: parseInt(u.port || "443", 10),
        uuid: u.username,
        network: net,
        tls: params.security === "tls" || params.security === "reality",
        udp: true,
        ...(params.sni ? { servername: params.sni } : {}),
        ...(params.fp ? { "client-fingerprint": params.fp } : {}),
        ...(net === "tcp" && params.flow ? { flow: params.flow } : {}),
        _rawUri: uri,
      };
      if (net === "ws") {
        p["ws-opts"] = {
          path: (params.path || "/").replace(/%(?![0-9A-Fa-f]{2})/g, "%25"),
          ...(params.host ? { headers: { Host: params.host } } : {}),
        };
      } else if (net === "grpc" && params.serviceName) {
        p["grpc-opts"] = { "grpc-service-name": params.serviceName };
      } else if (net === "xhttp" || net === "splithttp") {
        p.network = "xhttp";
        p["xhttp-opts"] = {
          path: params.path || "/",
          ...(params.host ? { host: params.host } : {}),
          ...(params.mode ? { mode: params.mode } : {}),
        };
      }
      if (params.security === "reality" && params.pbk) {
        p["reality-opts"] = {
          "public-key": params.pbk,
          ...(params.sid ? { "short-id": params.sid } : {}),
        };
      }
      return p;
    }

    if (proto === "trojan") {
      return {
        name,
        type: "trojan",
        server: u.hostname,
        port: parseInt(u.port || "443", 10),
        password: decodeURIComponent(u.username),
        udp: true,
        ...(params.sni ? { sni: params.sni } : {}),
        ...(params.fp ? { "client-fingerprint": params.fp } : {}),
        ...(params.insecure === "1" ? { "skip-cert-verify": true } : {}),
        _rawUri: uri,
      };
    }

    if (proto === "anytls") {
      return {
        name,
        type: "anytls",
        server: u.hostname,
        port: parseInt(u.port || "443", 10),
        password: decodeURIComponent(u.username),
        ...(params.sni ? { sni: params.sni } : {}),
        ...(params.fp ? { "client-fingerprint": params.fp } : {}),
        ...(params.insecure === "1" ? { "skip-cert-verify": true } : {}),
        udp: true,
        _rawUri: uri,
      };
    }

    if (proto === "hysteria2" || proto === "hy2") {
      return {
        name,
        type: "hysteria2",
        server: u.hostname,
        port: parseInt(u.port || "443", 10),
        password: decodeURIComponent(u.username),
        ...(params.sni ? { sni: params.sni } : {}),
        ...(params.insecure === "1" ? { "skip-cert-verify": true } : {}),
        ...(params.obfs && params["obfs-password"]
          ? { obfs: params.obfs, "obfs-password": params["obfs-password"] }
          : {}),
        ...(params.mport ? { ports: params.mport } : {}),
        alpn: ["h3"],
        _rawUri: uri,
      };
    }

    if (proto === "shadowquic") {
      return {
        name,
        type: "shadowquic",
        server: u.hostname,
        port: parseInt(u.port || "443", 10),
        username: decodeURIComponent(u.username),
        password: decodeURIComponent(u.password || ""),
        ...(params.sni ? { sni: params.sni } : {}),
        alpn: ["h3"],
        _rawUri: uri,
      };
    }

    if (proto === "trusttunnel") {
      return {
        name,
        type: "trusttunnel",
        server: u.hostname,
        port: parseInt(u.port || "443", 10),
        username: decodeURIComponent(u.username),
        password: decodeURIComponent(u.password || ""),
        ...(params.sni ? { sni: params.sni } : {}),
        udp: true,
        _rawUri: uri,
      };
    }

    if (proto === "ss") {
      let method = "", password = "";
      if (u.password) {
        method = decodeURIComponent(u.username);
        password = decodeURIComponent(u.password);
      } else {
        const decoded = safeBase64DecodeUtf8(decodeURIComponent(u.username));
        const idx = decoded.indexOf(":");
        if (idx === -1) return null;
        method = decoded.slice(0, idx);
        password = decoded.slice(idx + 1);
      }
      return {
        name,
        type: "ss",
        server: u.hostname,
        port: parseInt(u.port || "443", 10),
        cipher: method,
        password,
        udp: true,
        _rawUri: uri,
      };
    }

    if (proto === "socks" || proto === "socks5" || proto === "http" || proto === "https") {
      return {
        name,
        type: proto === "socks" || proto === "socks5" ? "socks5" : "http",
        server: u.hostname,
        port: parseInt(u.port || (proto === "https" ? "443" : proto === "http" ? "8080" : "1080"), 10),
        ...(u.username ? { username: decodeURIComponent(u.username) } : {}),
        ...(u.password ? { password: decodeURIComponent(u.password) } : {}),
        ...(proto === "https" || params.tls === "1" ? { tls: true } : {}),
        _rawUri: uri,
      };
    }

    if (proto === "ssh") {
      return {
        name,
        type: "ssh",
        server: u.hostname,
        port: parseInt(u.port || "22", 10),
        user: decodeURIComponent(u.username || "root"),
        ...(u.password ? { password: decodeURIComponent(u.password) } : {}),
        _rawUri: uri,
      };
    }

    if (proto === "wireguard" || proto === "wg") {
      const addrs = (params.address || "172.16.0.2/32").split(",").map((s) => s.trim()).filter(Boolean);
      const ipv4 = ensureCidr(addrs.find((a) => !a.includes(":")) || "172.16.0.2/32", false);
      const ipv6Raw = addrs.find((a) => a.includes(":"));
      const wgProxy = {
        name,
        type: "wireguard",
        server: u.hostname,
        port: parseInt(u.port || "51820", 10),
        "private-key": decodeURIComponent(u.username),
        "public-key": params.publickey || "",
        ip: ipv4,
        ...(ipv6Raw ? { ipv6: ensureCidr(ipv6Raw, true) } : {}),
        mtu: parseInt(params.mtu || "1280", 10),
        udp: true,
        "remote-dns-resolve": true,
        _rawUri: uri,
      };
      if (params.reserved) {
        const resArr = params.reserved.split(",").map((n) => parseInt(n.trim(), 10)).filter((n) => !Number.isNaN(n));
        if (resArr.length > 0) wgProxy.reserved = resArr;
      }
      const awgKeys = ["jc", "jmin", "jmax", "s1", "s2", "s3", "s4", "h1", "h2", "h3", "h4"];
      if (awgKeys.some((k) => params[k] !== undefined)) {
        const awg = {};
        for (const k of awgKeys) {
          if (params[k] !== undefined) awg[k] = /^\d+$/.test(params[k]) ? parseInt(params[k], 10) : params[k];
        }
        wgProxy["amnezia-wg-option"] = awg;
      }
      return wgProxy;
    }

    if (proto === "masque") {
      // Support MahsaNG, V2Box (alpn=h2), AND Shadowrocket (privateKey/publicKey/ip/h2 in query params)
      const rawAddrParam = params.address || params.ip || "172.16.0.2/32";
      const addrs = rawAddrParam.split(",").map((s) => s.trim()).filter(Boolean);
      const ipv4 = ensureCidr(addrs.find((a) => !a.includes(":")) || "172.16.0.2/32", false);
      const ipv6Raw = addrs.find((a) => a.includes(":"));
      const privKey = decodeURIComponent(u.username || params.privateKey || params.privatekey || "");
      const pubKey = params.publickey || params.publicKey || "";
      const network = params.transport || params.alpn || (params.h2 === "1" ? "h2" : "h3");
      const dnsParam = params.remoteDNS || params.dns || "";
      return {
        name,
        type: "masque",
        server: u.hostname,
        port: parseInt(u.port || "443", 10),
        "private-key": privKey,
        ...(pubKey ? { "public-key": pubKey } : {}),
        ip: ipv4,
        ...(ipv6Raw ? { ipv6: ensureCidr(ipv6Raw, true) } : {}),
        mtu: parseInt(params.mtu || "1280", 10),
        udp: true,
        network,
        sni: params.sni || "consumer-masque.cloudflareclient.com",
        "remote-dns-resolve": true,
        dns: dnsParam ? dnsParam.split(",").map((s) => s.trim()).filter(Boolean) : ["1.1.1.1", "1.0.0.1"],
        _rawUri: uri,
      };
    }
  } catch (_) {}
  return null;
}

function normalizeProxy(p) {
  if (!p || typeof p !== "object") return p;
  if (p.type === "socks") p.type = "socks5";
  if (p.type === "hy2") p.type = "hysteria2";
  if (p.type === "vless" && p.network && p.network !== "tcp") delete p.flow;
  if (p.type === "hysteria2" && p.obfs && !p["obfs-password"]) delete p.obfs;
  if (p.type === "masque" && p.network === "h3-l4proxy") p.udp = false;
  if (p.type === "openvpn" && ((p.cert && !p.key) || (!p.cert && p.key))) {
    delete p.cert;
    delete p.key;
  }
  return p;
}

function proxyFingerprint(p) {
  const cred = p.uuid || p.password || p["private-key"] || p["auth-key"] || p["network-id"] || p.username || "";
  return `${p.type}|${p.server || ""}|${p.port || ""}|${String(cred).slice(0, 24)}`;
}

// ============================================================================
// Output Builders: URI, MahsaNG, Mihomo YAML, Xray JSON, sing-box JSON
// ============================================================================

function toUri(proxy, fallbackName) {
  if (!proxy) return null;
  try {
    if (proxy._rawUri) return proxy._rawUri;
    if (!proxy.server) return null;
    const tag = encodeURIComponent(String(proxy.name || fallbackName || "Proxy"));

    if (proxy.type === "vless" && proxy.uuid) {
      const q = new URLSearchParams({ type: String(proxy.network || "tcp") });
      if (proxy["reality-opts"]?.["public-key"]) {
        q.set("security", "reality");
        q.set("pbk", String(proxy["reality-opts"]["public-key"]));
        if (proxy["reality-opts"]["short-id"]) q.set("sid", String(proxy["reality-opts"]["short-id"]));
      } else {
        q.set("security", proxy.tls ? "tls" : "none");
      }
      if (proxy.servername) q.set("sni", String(proxy.servername));
      if (proxy["client-fingerprint"]) q.set("fp", String(proxy["client-fingerprint"]));
      if (proxy.flow) q.set("flow", String(proxy.flow));
      if (proxy.network === "ws" && proxy["ws-opts"]) {
        if (proxy["ws-opts"].path) q.set("path", String(proxy["ws-opts"].path));
        if (proxy["ws-opts"].headers?.Host) q.set("host", String(proxy["ws-opts"].headers.Host));
      }
      return `vless://${encodeURIComponent(proxy.uuid)}@${proxy.server}:${proxy.port || 443}?${q}#${tag}`;
    }

    if (proxy.type === "vmess" && proxy.uuid) {
      const obj = {
        v: "2",
        ps: String(proxy.name || fallbackName || "vmess"),
        add: proxy.server,
        port: String(proxy.port || 443),
        id: proxy.uuid,
        aid: String(proxy.alterId || 0),
        scy: proxy.cipher || "auto",
        net: proxy.network || "tcp",
        tls: proxy.tls ? "tls" : "",
        sni: proxy.servername || "",
        host: proxy["ws-opts"]?.headers?.Host || "",
        path: proxy["ws-opts"]?.path || proxy["grpc-opts"]?.["grpc-service-name"] || "",
      };
      return `vmess://${safeBase64EncodeUtf8(JSON.stringify(obj))}`;
    }

    if (proxy.type === "trojan" && proxy.password) {
      const q = new URLSearchParams();
      if (proxy.sni) q.set("sni", String(proxy.sni));
      if (proxy["client-fingerprint"]) q.set("fp", String(proxy["client-fingerprint"]));
      return `trojan://${encodeURIComponent(proxy.password)}@${proxy.server}:${proxy.port || 443}${q.toString() ? "?" + q : ""}#${tag}`;
    }

    if (proxy.type === "anytls" && proxy.password) {
      const q = new URLSearchParams();
      if (proxy.sni) q.set("sni", String(proxy.sni));
      return `anytls://${encodeURIComponent(proxy.password)}@${proxy.server}:${proxy.port || 443}${q.toString() ? "?" + q : ""}#${tag}`;
    }

    if (proxy.type === "hysteria2" && proxy.password) {
      const q = new URLSearchParams();
      if (proxy.sni) q.set("sni", String(proxy.sni));
      if (proxy["skip-cert-verify"]) q.set("insecure", "1");
      if (proxy.obfs && proxy["obfs-password"]) {
        q.set("obfs", String(proxy.obfs));
        q.set("obfs-password", String(proxy["obfs-password"]));
      }
      return `hysteria2://${encodeURIComponent(proxy.password)}@${proxy.server}:${proxy.port || 443}${q.toString() ? "?" + q : ""}#${tag}`;
    }

    if (proxy.type === "ss" && proxy.cipher && proxy.password) {
      const creds = safeBase64EncodeUtf8(`${proxy.cipher}:${proxy.password}`);
      return `ss://${creds}@${proxy.server}:${proxy.port || 443}#${tag}`;
    }

    if ((proxy.type === "socks5" || proxy.type === "http") && proxy.server) {
      const scheme = proxy.type === "socks5" ? "socks5" : proxy.tls ? "https" : "http";
      const auth =
        proxy.username || proxy.password
          ? `${encodeURIComponent(proxy.username || "")}:${encodeURIComponent(proxy.password || "")}@`
          : "";
      return `${scheme}://${auth}${proxy.server}:${proxy.port || 1080}#${tag}`;
    }

    if (proxy.type === "ssh") {
      const auth = `${encodeURIComponent(proxy.user || "root")}${proxy.password ? ":" + encodeURIComponent(proxy.password) : ""}@`;
      return `ssh://${auth}${proxy.server}:${proxy.port || 22}#${tag}`;
    }

    if (proxy.type === "wireguard") {
      const priv = encodeURIComponent(String(proxy["private-key"] || ""));
      const q = new URLSearchParams();
      if (proxy["public-key"]) q.set("publickey", String(proxy["public-key"]));
      q.set("presharedkey", String(proxy["pre-shared-key"] || ""));
      const ipv4 = ensureCidr(Array.isArray(proxy.ip) ? proxy.ip[0] : (proxy.ip || "172.16.0.2/32"), false);
      const ipv6 = proxy.ipv6 ? ensureCidr(proxy.ipv6, true) : "";
      q.set("address", ipv6 ? `${ipv4},${ipv6}` : ipv4);
      q.set("mtu", String(proxy.mtu || 1280));
      q.set("reserved", Array.isArray(proxy.reserved) ? proxy.reserved.join(",") : String(proxy.reserved || "0,0,0"));
      q.set("keepalive", String(proxy["persistent-keepalive"] || 5));
      q.set("wnoise", String(proxy.wnoise || "quic"));
      q.set("wnoisecount", String(proxy.wnoisecount || 15));
      q.set("wnoisedelay", String(proxy.wnoisedelay || "1-2"));
      q.set("wpayloadsize", String(proxy.wpayloadsize || "5-10"));
      return `wireguard://${priv}@${proxy.server}:${proxy.port || 51820}?${q}#${tag}`;
    }

    if (proxy.type === "masque") {
      const priv = encodeURIComponent(String(proxy["private-key"] || ""));
      const q = new URLSearchParams({ transport: String(proxy.network || "h2") });
      const ipv4 = ensureCidr(Array.isArray(proxy.ip) ? proxy.ip[0] : (proxy.ip || "172.16.0.2/32"), false);
      const ipv6 = proxy.ipv6 ? ensureCidr(proxy.ipv6, true) : "";
      q.set("address", ipv6 ? `${ipv4},${ipv6}` : ipv4);
      q.set("mtu", String(proxy.mtu || 1280));
      q.set("sni", String(proxy.sni || "consumer-masque.cloudflareclient.com"));
      if (proxy["public-key"]) q.set("publickey", String(proxy["public-key"]));
      return `masque://${priv}@${proxy.server}:${proxy.port || 443}?${q}#${tag}`;
    }
  } catch (_) {}
  return null;
}

function buildXrayChainJson(entries, exits) {
  const outbounds = [];
  const hasExits = exits.length > 0;
  entries.forEach((p, i) => {
    const ob = proxyToXrayOutbound(p, `entry-${i + 1}`);
    if (ob) outbounds.push(ob);
  });
  if (hasExits) {
    exits.forEach((p, j) => {
      const ob = proxyToXrayOutbound(p, `exit-${j + 1}`);
      if (ob) {
        ob.streamSettings = ob.streamSettings || {};
        ob.streamSettings.sockopt = { ...(ob.streamSettings.sockopt || {}), dialerProxy: "entry-1" };
        outbounds.unshift(ob);
      }
    });
  }
  outbounds.push({ protocol: "freedom", tag: "direct", settings: {} });
  outbounds.push({ protocol: "blackhole", tag: "block", settings: {} });
  return {
    log: { loglevel: "warning" },
    inbounds: [{ port: 10808, listen: "127.0.0.1", protocol: "mixed", settings: { udp: true } }],
    outbounds,
  };
}

function proxyToXrayOutbound(p, tag) {
  if (p.type === "vless" || p.type === "vmess") {
    const ob = {
      tag,
      protocol: p.type,
      settings: {
        vnext: [{
          address: p.server,
          port: p.port || 443,
          users: [{
            id: p.uuid,
            ...(p.type === "vless" ? { encryption: "none", ...(p.flow ? { flow: p.flow } : {}) } : { alterId: p.alterId || 0, security: p.cipher || "auto" }),
          }],
        }],
      },
      streamSettings: {
        network: p.network || "tcp",
        security: p["reality-opts"] ? "reality" : p.tls ? "tls" : "none",
      },
    };
    if (p["reality-opts"]) {
      ob.streamSettings.realitySettings = {
        serverName: p.servername || "",
        fingerprint: p["client-fingerprint"] || "chrome",
        publicKey: p["reality-opts"]["public-key"],
        shortId: p["reality-opts"]["short-id"] || "",
      };
    } else if (p.tls) {
      ob.streamSettings.tlsSettings = {
        serverName: p.servername || p.server,
        fingerprint: p["client-fingerprint"] || "chrome",
      };
    }
    if (p.network === "ws" && p["ws-opts"]) {
      ob.streamSettings.wsSettings = { path: p["ws-opts"].path || "/", ...(p["ws-opts"].headers ? { headers: p["ws-opts"].headers } : {}) };
    }
    return ob;
  }
  if (p.type === "trojan") {
    return {
      tag,
      protocol: "trojan",
      settings: { servers: [{ address: p.server, port: p.port || 443, password: p.password }] },
      streamSettings: { network: "tcp", security: "tls", tlsSettings: { serverName: p.sni || p.server } },
    };
  }
  if (p.type === "ss") {
    return {
      tag,
      protocol: "shadowsocks",
      settings: { servers: [{ address: p.server, port: p.port || 443, method: p.cipher, password: p.password }] },
    };
  }
  if (p.type === "socks5" || p.type === "http") {
    return {
      tag,
      protocol: p.type === "socks5" ? "socks" : "http",
      settings: {
        servers: [{
          address: p.server,
          port: p.port || 1080,
          ...(p.username ? { users: [{ user: p.username, pass: p.password || "" }] } : {}),
        }],
      },
    };
  }
  if (p.type === "wireguard") {
    return {
      tag,
      protocol: "wireguard",
      settings: {
        secretKey: p["private-key"],
        address: [p.ip || "172.16.0.2/32", ...(p.ipv6 ? [p.ipv6] : [])],
        peers: [{ publicKey: p["public-key"], endpoint: `${p.server}:${p.port || 51820}`, ...(p["pre-shared-key"] ? { preSharedKey: p["pre-shared-key"] } : {}) }],
        remoteDNS: Array.isArray(p.dns) && p.dns.length > 0 ? p.dns : ["1.1.1.1", "1.0.0.1", "2606:4700:4700::1111", "2606:4700:4700::1001"],
        reserved: Array.isArray(p.reserved) ? p.reserved : [0, 0, 0],
        mtu: p.mtu || 1280,
      },
      streamSettings: { network: "tcp" },
    };
  }
  if (p.type === "masque") {
    const alpn = p.network === "h2" ? ["h2"] : ["h3"];
    return {
      tag,
      protocol: "masque",
      settings: {
        address: p.server,
        port: p.port || 443,
        remoteDNS: Array.isArray(p.dns) && p.dns.length > 0 ? p.dns : ["1.1.1.1", "1.0.0.1", "2606:4700:4700::1111", "2606:4700:4700::1001"],
      },
      streamSettings: {
        network: "masque",
        security: "tls",
        tlsSettings: {
          allowInsecure: false,
          alpn,
          serverName: p.sni || "consumer-masque.cloudflareclient.com",
        },
        masqueSettings: {
          warp: {
            address: [p.ip || "172.16.0.2/32", ...(p.ipv6 ? [p.ipv6] : [])],
            privateKey: p["private-key"] || "",
            publicKey: p["public-key"] || "",
          },
        },
      },
    };
  }
  return null;
}

function buildSingboxChainJson(entries, exits) {
  const outbounds = [];
  const hasExits = exits.length > 0;
  entries.forEach((p, i) => {
    const ob = proxyToSingboxOutbound(p, `entry-${i + 1}`);
    if (ob) outbounds.push(ob);
  });
  if (hasExits) {
    exits.forEach((p, j) => {
      const ob = proxyToSingboxOutbound(p, `exit-${j + 1}`);
      if (ob) {
        ob.detour = "entry-1";
        outbounds.unshift(ob);
      }
    });
  }
  // Clean Throne / NekoBox / Exclave / Hiddify chain-compatible structure
  return { outbounds };
}

function proxyToSingboxOutbound(p, tag) {
  if (p.type === "vless" || p.type === "vmess") {
    const ob = {
      type: p.type,
      tag,
      server: p.server,
      server_port: p.port || 443,
      uuid: p.uuid,
      ...(p.type === "vmess" ? { alter_id: p.alterId || 0, security: p.cipher || "auto" } : {}),
      ...(p.flow ? { flow: p.flow } : {}),
    };
    if (p.tls || p["reality-opts"]) {
      ob.tls = {
        enabled: true,
        server_name: p.servername || p.server,
        ...(p["client-fingerprint"] ? { utls: { enabled: true, fingerprint: p["client-fingerprint"] } } : {}),
        ...(p["reality-opts"] ? { reality: { enabled: true, public_key: p["reality-opts"]["public-key"], short_id: p["reality-opts"]["short-id"] || "" } } : {}),
      };
    }
    if (p.network === "ws" && p["ws-opts"]) {
      ob.transport = { type: "ws", path: p["ws-opts"].path || "/", ...(p["ws-opts"].headers ? { headers: p["ws-opts"].headers } : {}) };
    } else if (p.network === "grpc" && p["grpc-opts"]) {
      ob.transport = { type: "grpc", service_name: p["grpc-opts"]["grpc-service-name"] };
    }
    return ob;
  }
  if (p.type === "trojan" || p.type === "anytls" || p.type === "hysteria2") {
    return {
      type: p.type,
      tag,
      server: p.server,
      server_port: p.port || 443,
      password: p.password,
      tls: {
        enabled: true,
        server_name: p.sni || p.server,
        ...(p["skip-cert-verify"] ? { insecure: true } : {}),
      },
      ...(p.obfs && p["obfs-password"] ? { obfs: { type: p.obfs, password: p["obfs-password"] } } : {}),
    };
  }
  if (p.type === "ss") {
    return { type: "shadowsocks", tag, server: p.server, server_port: p.port || 443, method: p.cipher, password: p.password };
  }
  if (p.type === "socks5" || p.type === "http") {
    return {
      type: p.type === "socks5" ? "socks" : "http",
      tag,
      server: p.server,
      server_port: p.port || 1080,
      ...(p.username ? { username: p.username } : {}),
      ...(p.password ? { password: p.password } : {}),
    };
  }
  if (p.type === "ssh") {
    return {
      type: "ssh",
      tag,
      server: p.server,
      server_port: p.port || 22,
      user: p.user || "root",
      ...(p.password ? { password: p.password } : {}),
      ...(p["private-key"] ? { private_key: p["private-key"] } : {}),
    };
  }
  if (p.type === "wireguard") {
    return {
      type: "wireguard",
      tag,
      server: p.server,
      server_port: p.port || 51820,
      local_address: [p.ip || "172.16.0.2/32", ...(p.ipv6 ? [p.ipv6] : [])],
      private_key: p["private-key"],
      peer_public_key: p["public-key"],
      ...(p["pre-shared-key"] ? { pre_shared_key: p["pre-shared-key"] } : {}),
      ...(p.reserved ? { reserved: p.reserved } : {}),
      mtu: p.mtu || 1280,
    };
  }
  if (p.type === "masque") {
    return {
      type: "masque",
      tag,
      server: p.server,
      server_port: p.port || 443,
      private_key: p["private-key"],
      ...(p["public-key"] ? { public_key: p["public-key"] } : {}),
      local_address: [p.ip || "172.16.0.2/32", ...(p.ipv6 ? [p.ipv6] : [])],
      mtu: p.mtu || 1280,
      tls: { enabled: true, server_name: p.sni || "consumer-masque.cloudflareclient.com" },
    };
  }
  return null;
}

async function compressZlibBase64Url(str) {
  const stream = new Blob([str]).stream().pipeThrough(new CompressionStream("deflate"));
  const compressedBuf = await new Response(stream).arrayBuffer();
  const bytes = new Uint8Array(compressedBuf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function buildMahsaChainUri(entryProxy, exitProxy, entryUri, exitUri) {
  const payload = {
    v: 1,
    remarks: `⛓️ ${sanitizeName(exitProxy.name || "Exit")} -> ${sanitizeName(entryProxy.name || "Entry")}`,
    hop1: entryUri,
    hop2: exitUri,
  };
  return `mahsa-chain://${await compressZlibBase64Url(JSON.stringify(payload))}`;
}

function getProxyTypeEmoji(proxy) {
  const map = {
    masque: "☁️",
    vless: "⚡",
    vmess: "💎",
    trojan: "🐎",
    anytls: "🔒",
    hysteria2: "🚀",
    shadowquic: "🌀",
    trusttunnel: "🛡️",
    ss: "✈️",
    ssr: "🛩️",
    socks5: "🧦",
    http: "🌐",
    ssh: "💻",
    openvpn: "🔑",
    easytier: "🕸️",
    tailscale: "🦎",
    zerotier: "0️⃣",
  };
  if (proxy?.type === "wireguard") return proxy["amnezia-wg-option"] ? "🛡️" : "🔐";
  return map[proxy?.type] || "🌐";
}

function makeLoopRuleLine(host, target) {
  if (!host) return "";
  if (isIpv4(host)) return `  - "IP-CIDR,${host}/32,${target},no-resolve"`;
  if (isIpv6(host)) return `  - "IP-CIDR6,${host}/128,${target},no-resolve"`;
  return `  - "DOMAIN,${host},${target}"`;
}

function buildMihomoYaml(entries, exits, settings) {
  const allProxies = [];
  const entryNames = [];
  const chainedNames = [];
  const loopRules = [];
  const hasExits = Array.isArray(exits) && exits.length > 0;
  const directTarget = settings.template === "full" ? "بدون فیلترشکن 🛡️" : "DIRECT";
  const entryGroupName = "سرور اول زنجیره 🚪";

  entries.forEach((entry, i) => {
    const eName = `${getProxyTypeEmoji(entry)} ${i + 1} ${sanitizeName(entry.name)}`;
    entryNames.push(eName);
    allProxies.push({ ...entry, name: eName });
    if (settings.loopRules && entry.server) {
      const rule = makeLoopRuleLine(entry.server, directTarget);
      if (rule) loopRules.push(rule);
    }
  });

  if (hasExits) {
    if (settings.chainMode === "group") {
      exits.forEach((exit, j) => {
        const cName = `⛓️ ${j + 1} ${sanitizeName(exit.name)}`;
        chainedNames.push(cName);
        allProxies.push({ ...exit, name: cName, "dialer-proxy": entryGroupName });
        if (settings.loopRules && exit.server) {
          const rule = makeLoopRuleLine(exit.server, entryGroupName);
          if (rule) loopRules.push(rule);
        }
      });
    } else {
      outer: for (let i = 0; i < entries.length; i++) {
        const eName = entryNames[i];
        for (let j = 0; j < exits.length; j++) {
          if (chainedNames.length >= LIMITS.MAX_CHAINS) break outer;
          const exit = exits[j];
          const pairTag = entries.length > 1 ? `${i + 1}→${j + 1}` : `${j + 1}`;
          const cName = `⛓️ ${pairTag} ${sanitizeName(exit.name)}`;
          chainedNames.push(cName);
          allProxies.push({ ...exit, name: cName, "dialer-proxy": eName });
          if (i === 0 && settings.loopRules && exit.server) {
            const rule = makeLoopRuleLine(exit.server, entries.length > 1 ? directTarget : eName);
            if (rule) loopRules.push(rule);
          }
        }
      }
    }
  }

  const autoNames = hasExits ? chainedNames : entryNames;
  const manualNames = hasExits ? [...chainedNames, ...entryNames] : entryNames;
  const proxiesYaml = allProxies.map((p) => serializeProxyYaml(p)).join("\n\n");
  const autoListYaml = autoNames.map((n) => `      - "${n}"`).join("\n");
  const manualListYaml = manualNames.map((n) => `      - "${n}"`).join("\n");
  const extraGroupYaml =
    hasExits && settings.chainMode === "group"
      ? `\n  - name: "${entryGroupName}"\n    type: select\n    proxies:\n${entryNames.map((n) => `      - "${n}"`).join("\n")}\n`
      : "";
  const dedupLoopRules = Array.from(new Set(loopRules));
  const loopRulesYaml = dedupLoopRules.length > 0 ? dedupLoopRules.join("\n") + "\n" : "";

  if (settings.template === "minimal") {
    return `# Mihomo Config (Minimal)
mixed-port: 7890
allow-lan: false
mode: rule
log-level: info
ipv6: true
unified-delay: true
tcp-concurrent: true

tun:
  enable: true
  stack: mips
  auto-route: true
  auto-detect-interface: true
  strict-route: true
  mtu: 1280
  dns-hijack:
    - any:53
    - tcp://any:53

dns:
  enable: true
  listen: 0.0.0.0:1053
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  fake-ip-filter:
    - "*.lan"
    - "*.local"
    - "consumer-masque.cloudflareclient.com"
  default-nameserver: [1.1.1.1, 8.8.8.8]
  nameserver: [https://1.1.1.1/dns-query, https://8.8.8.8/dns-query]

proxies:
${proxiesYaml}

proxy-groups:
  - name: "PROXY"
    type: select
    proxies:
      - "AUTO"
${manualListYaml}
      - DIRECT

  - name: "AUTO"
    type: url-test
    url: "https://www.gstatic.com/generate_204"
    interval: 60
    tolerance: 50
    proxies:
${autoListYaml}
${extraGroupYaml}
rules:
${loopRulesYaml}  - "GEOIP,PRIVATE,DIRECT,no-resolve"
  - "MATCH,PROXY"
`;
  }

  return EMBEDDED_FULL_TEMPLATE.replace("__PROXIES__", proxiesYaml)
    .replaceAll("__MANUAL_LIST__", manualListYaml)
    .replaceAll("__CHAIN_LIST__", autoListYaml)
    .replace("__EXTRA_GROUPS__", extraGroupYaml)
    .replace("__LOOP_RULES__", loopRulesYaml);
}

function serializeProxyYaml(p) {
  const lines = [`  - name: "${p.name}"`];
  for (const [k, v] of Object.entries(p)) {
    if (k === "name" || k.startsWith("_") || v === undefined) continue;
    if (typeof v === "string" && v.includes("\n")) {
      lines.push(`    ${k}: |`);
      v.split(/\r?\n/).forEach((ln) => lines.push(`      ${ln}`));
    } else if (Array.isArray(v)) {
      lines.push(`    ${k}: [${v.map((x) => (typeof x === "number" ? x : `"${String(x).replace(/"/g, '\\"')}"`)).join(", ")}]`);
    } else if (typeof v === "object" && v !== null) {
      lines.push(`    ${k}:`);
      for (const [sk, sv] of Object.entries(v)) {
        if (typeof sv === "object" && sv !== null) {
          lines.push(`      ${sk}:`);
          for (const [ssk, ssv] of Object.entries(sv)) {
            lines.push(`        ${ssk}: ${JSON.stringify(ssv)}`);
          }
        } else if (typeof sv === "string") {
          lines.push(`      ${sk}: ${sv.includes(" ") || sv.includes(":") || sv.startsWith("<") ? `"${sv.replace(/"/g, '\\"')}"` : sv}`);
        } else {
          lines.push(`      ${sk}: ${sv}`);
        }
      }
    } else if (typeof v === "string") {
      lines.push(`    ${k}: "${v.replace(/"/g, '\\"')}"`);
    } else {
      lines.push(`    ${k}: ${v}`);
    }
  }
  return lines.join("\n");
}

// ============================================================================
// Helpers & Telegram API (with 429 retry)
// ============================================================================

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
function randomHex(byteLen) {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function safeBase64DecodeUtf8(input) {
  let s = String(input || "").trim().replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8").decode(bytes);
}
function safeBase64EncodeUtf8(input) {
  const bytes = new TextEncoder().encode(String(input || ""));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
function splitHostPort(ep, defaultPort) {
  const s = String(ep || "").trim();
  if (s.startsWith("[")) {
    const m = s.match(/^\[([^\]]+)\]:(\d+)$/);
    if (m) return [m[1], parseInt(m[2], 10)];
  }
  const idx = s.lastIndexOf(":");
  if (idx > 0 && /^\d+$/.test(s.slice(idx + 1))) {
    return [s.slice(0, idx), parseInt(s.slice(idx + 1), 10)];
  }
  return [s, defaultPort];
}
function ensureCidr(ip, isV6 = false) {
  const s = String(ip || "").trim();
  if (!s) return "";
  if (s.includes("/")) return s;
  return isV6 || s.includes(":") ? `${s}/128` : `${s}/32`;
}
function isIpv4(str) {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(String(str || ""));
}
function isIpv6(str) {
  return String(str || "").includes(":");
}
function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function cleanName(name) {
  return (name || "").replace(/\.(conf|yaml|yml|txt|json|ovpn)$/i, "").replace(/[^a-zA-Z0-9_-]/g, "");
}
function sanitizeName(name) {
  return (name || "Node").replace(/["'\n\r]/g, "").slice(0, 26);
}

async function downloadTelegramFile(token, fileId) {
  const info = await tgApi(token, "getFile", { file_id: fileId });
  if (!info?.ok || !info.result?.file_path) return "";
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${info.result.file_path}`);
  return res.ok ? await res.text() : "";
}
async function reactSafe(token, chatId, messageId, emoji) {
  try {
    await tgApi(token, "setMessageReaction", {
      chat_id: chatId,
      message_id: messageId,
      reaction: [{ type: "emoji", emoji }],
    });
  } catch (_) {}
}
async function sendMessage(token, chatId, text, replyMarkup = null) {
  const body = { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true };
  if (replyMarkup) body.reply_markup = replyMarkup;
  return tgApi(token, "sendMessage", body);
}
async function sendDocument(token, chatId, filename, content, caption = "", replyMarkup = null) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const form = new FormData();
      form.append("chat_id", String(chatId));
      form.append("document", new Blob([content], { type: "text/plain;charset=utf-8" }), filename);
      if (caption) {
        form.append("caption", caption);
        form.append("parse_mode", "HTML");
      }
      if (replyMarkup) form.append("reply_markup", JSON.stringify(replyMarkup));
      const res = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, { method: "POST", body: form });
      const data = await res.json();
      if (res.status === 429 && attempt < 3) {
        await sleep(Math.min(data?.parameters?.retry_after || 2, 10) * 1000);
        continue;
      }
      return data;
    } catch (e) {
      if (attempt === 3) return { ok: false, error: String(e) };
      await sleep(attempt * 600);
    }
  }
  return { ok: false };
}
async function tgApi(token, method, body) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.status === 429 && attempt < 3) {
        await sleep(Math.min(data?.parameters?.retry_after || 2, 10) * 1000);
        continue;
      }
      if (res.status >= 500 && attempt < 3) {
        await sleep(attempt * 500);
        continue;
      }
      return data;
    } catch (e) {
      if (attempt === 3) return { ok: false, error: String(e) };
      await sleep(attempt * 500);
    }
  }
  return { ok: false };
}

// ============================================================================
// Embedded Full Mihomo Template (Verified modern defaults: stack: mips, fallback-lazy-query: true)
// ============================================================================

const EMBEDDED_FULL_TEMPLATE = `unified-delay: true
tcp-concurrent: true
find-process-mode: strict
profile:
  store-selected: true
  store-fake-ip: true
port: 7892
socks-port: 7891
mixed-port: 7890
allow-lan: true
mode: rule
log-level: warning
external-controller: "0.0.0.0:9090"
secret: ""
ipv6: true
dns:
  enable: true
  listen: 0.0.0.0:53
  ipv6: false
  prefer-h3: false
  cache-algorithm: arc
  use-hosts: true
  use-system-hosts: true
  respect-rules: false
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  fake-ip-filter-mode: blacklist
  fake-ip-filter:
    - "geosite:private"
    - "+.lan"
    - "+.localdomain"
    - "+.invalid"
    - "+.localhost"
    - "+.test"
    - "+.local"
    - "+.home.arpa"
    - "+.arpa"
    - "+.ir"
    - "consumer-masque.cloudflareclient.com"
    - "time.*.com"
    - "time.*.gov"
    - "time.*.apple.com"
    - "ntp.*.com"
    - "+.pool.ntp.org"
    - "+.ntp.org"
    - "connectivitycheck.gstatic.com"
    - "connectivitycheck.android.com"
    - "clients3.google.com"
    - "captive.apple.com"
    - "+.msftconnecttest.com"
    - "+.msftncsi.com"
    - "www.msftncsi.com"
    - "dns.msftncsi.com"
  default-nameserver:
    - tcp://1.1.1.1
    - tcp://8.8.8.8
    - 1.1.1.1
    - 8.8.8.8
    - 9.9.9.9
  nameserver:
    - "https://freedns.controld.com/p2#نوع انتخاب پروکسی 🔀"
  fallback:
    - "https://dns.adguard-dns.com/dns-query#نوع انتخاب پروکسی 🔀"
  fallback-lazy-query: true
  fallback-filter:
    geoip: false
    ipcidr:
      - 10.10.34.34/32
      - 10.10.34.35/32
      - 10.10.34.36/32
      - 127.0.0.1/32
      - 240.0.0.0/4
  proxy-server-nameserver:
    - tcp://1.1.1.1
    - tcp://8.8.8.8
    - 1.1.1.1
    - 8.8.8.8
  direct-nameserver:
    - 78.157.42.100
    - 78.157.42.101
  direct-nameserver-follow-policy: true

sniffer:
  enable: true
  force-dns-mapping: false
  parse-pure-ip: false
  override-destination: true
  sniff:
    HTTP:
      ports: [80, 8080-8880]
      override-destination: true
    TLS:
      ports: [443, 8443]
    QUIC:
      ports: [443, 8443]

tun:
  enable: true
  stack: mips
  dns-mode: hijack
  dns-hijack:
    - any:53
    - tcp://any:53
  auto-route: true
  auto-detect-interface: true
  strict-route: true
  route-exclude-address:
    - 10.0.0.0/8
    - 172.16.0.0/12
    - 192.168.0.0/16
    - 127.0.0.0/8
    - 169.254.0.0/16
    - "::1/128"
    - "fc00::/7"
    - "fe80::/10"

rule-providers:
  telegram: { type: http, behavior: domain, url: "https://raw.githubusercontent.com/10ium/V2rayDomains2Clash/generated/telegram.yaml", interval: 86400, path: "./ruleset/telegram.yaml" }
  youtube: { type: http, behavior: domain, url: "https://raw.githubusercontent.com/10ium/V2rayDomains2Clash/generated/youtube.yaml", interval: 86400, path: "./ruleset/youtube.yaml" }
  instagram: { type: http, behavior: domain, url: "https://raw.githubusercontent.com/10ium/V2rayDomains2Clash/generated/instagram.yaml", interval: 86400, path: "./ruleset/instagram.yaml" }
  Ai: { type: http, behavior: classical, url: "https://raw.githubusercontent.com/10ium/clash_rules/refs/heads/main/Ai.yaml", interval: 86400, path: "./ruleset/Ai.yaml" }
  iran: { type: http, behavior: classical, url: "https://raw.githubusercontent.com/10ium/clash_rules/main/iran.yaml", interval: 86400, path: "./ruleset/iran.yaml" }
  ircidr: { type: http, format: yaml, behavior: ipcidr, url: "https://github.com/chocolate4u/Iran-clash-rules/releases/latest/download/ircidr.yaml", interval: 86400, path: "./ruleset/ircidr.yaml" }
  ir: { type: http, format: yaml, behavior: domain, url: "https://github.com/chocolate4u/Iran-clash-rules/releases/latest/download/ir.yaml", interval: 86400, path: "./ruleset/ir.yaml" }
  ads: { type: http, format: yaml, behavior: domain, url: "https://raw.githubusercontent.com/Chocolate4U/Iran-clash-rules/release/category-ads-all.yaml", interval: 86400, path: "./ruleset/ads.yaml" }
  local_ips: { type: http, behavior: ipcidr, url: "https://raw.githubusercontent.com/10ium/V2rayDomains2Clash/generated/local-ips.yaml", interval: 86400, path: "./ruleset/local_ips.yaml" }
  private: { type: http, behavior: domain, url: "https://raw.githubusercontent.com/10ium/V2rayDomains2Clash/generated/private.yaml", interval: 86400, path: "./ruleset/private.yaml" }

proxies:
__PROXIES__

proxy-groups:
  - name: "نوع انتخاب پروکسی 🔀"
    type: select
    proxies:
      - "خودکار (بهترین پینگ) 🤖"
      - "دستی 🤏🏻"
      - "توزیع بار چرخشی ⚖️"
      - "قطع اینترنت ⛔"
      - "بدون فیلترشکن 🛡️"

  - name: "دستی 🤏🏻"
    type: select
    lazy: true
    proxies:
__MANUAL_LIST__

  - name: "خودکار (بهترین پینگ) 🤖"
    type: url-test
    url: "https://www.gstatic.com/generate_204"
    interval: 30
    tolerance: 50
    lazy: true
    proxies:
__CHAIN_LIST__

  - name: "توزیع بار چرخشی ⚖️"
    type: load-balance
    strategy: round-robin
    url: "https://www.gstatic.com/generate_204"
    interval: 30
    lazy: true
    timeout: 1500
    proxies:
__CHAIN_LIST__
__EXTRA_GROUPS__
  - name: "سایتای ایرانی 🇮🇷"
    type: select
    proxies: ["بدون فیلترشکن 🛡️", "نوع انتخاب پروکسی 🔀"]

  - name: "تبلیغات 🆎"
    type: select
    proxies: ["اجازه ندادن 🚫", "نوع انتخاب پروکسی 🔀", "بدون فیلترشکن 🛡️"]

  - name: "بدون فیلترشکن 🛡️"
    type: select
    proxies: ["DIRECT"]
    hidden: true

  - name: "قطع اینترنت ⛔"
    type: select
    proxies: ["REJECT"]
    hidden: true

  - name: "اجازه ندادن 🚫"
    type: select
    proxies: ["REJECT"]
    hidden: true

rules:
__LOOP_RULES__  - "IP-CIDR,127.0.0.0/8,بدون فیلترشکن 🛡️,no-resolve"
  - "DOMAIN,localhost,بدون فیلترشکن 🛡️"
  - "RULE-SET,local_ips,بدون فیلترشکن 🛡️"
  - "RULE-SET,private,بدون فیلترشکن 🛡️"
  - "RULE-SET,ads,تبلیغات 🆎"
  - "RULE-SET,telegram,نوع انتخاب پروکسی 🔀"
  - "RULE-SET,youtube,نوع انتخاب پروکسی 🔀"
  - "RULE-SET,instagram,نوع انتخاب پروکسی 🔀"
  - "RULE-SET,Ai,نوع انتخاب پروکسی 🔀"
  - "RULE-SET,iran,سایتای ایرانی 🇮🇷"
  - "RULE-SET,ircidr,سایتای ایرانی 🇮🇷"
  - "RULE-SET,ir,سایتای ایرانی 🇮🇷"
  - "MATCH,نوع انتخاب پروکسی 🔀"
`;
