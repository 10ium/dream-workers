import { checkChatFeatureAccess, isOwner } from "../access.js";
import { MODELS, MODEL_KEYS } from "../config.js";
import {
  addAccessEntry,
  getAllSettings,
  listAccessEntries,
  removeAccessEntry,
  setSetting,
  updateUserFields,
} from "../db.js";
import { escapeHtml } from "../formatter.js";
import { answerCallback, deliverPanelReply, editHtmlMessage, sendHtmlMessage } from "../telegram.js";
import { buildMainReplyKeyboard, extractForwardedUser } from "./shared.js";

/**
 * Owner-only /admin panel for 4-layer access control (Users, Groups, Chat, Per-Model),
 * global defaults, native Telegram pickers (request_users / request_chat), and forwarding parser.
 */

const POLICY_LABELS = {
  everyone: "🌍 همه (به‌جز مسدودها)",
  allowlist: "✅ فقط لیست مجاز",
  blocklist: "🚫 همه به‌جز لیست مسدود",
  owner_only: "👑 فقط خودم",
  none: "🔒 هیچ گروهی (فقط پیوی)",
};

export async function buildAdminHomePayload(db, settings) {
  const userStats = await db.prepare("SELECT COUNT(*) AS c FROM users").first();
  const groupStats = await db.prepare("SELECT COUNT(*) AS c FROM groups").first();
  const chatStats = await db.prepare("SELECT COUNT(*) AS c FROM chat_sessions").first();

  const tinyPol = settings.model_policy_tinyasr || MODELS.tinyasr.defaultPolicy;
  const tinyOn = tinyPol !== "owner_only" && settings.audio_allow_tinyasr !== "0";
  const defAudio = MODELS[settings.default_audio_model || "tinyasr"]?.shortLabel || "TinyASR آفلاین";

  const text =
    `👑 <b>تنظیمات ادمین Kelex</b>\n\n` +
    `📊 آمار: <b>${userStats?.c || 0}</b> کاربر | <b>${groupStats?.c || 0}</b> گروه | <b>${chatStats?.c || 0}</b> چت\n\n` +
    `• دسترسی کاربران: <b>${POLICY_LABELS[settings.user_mode] || settings.user_mode}</b>\n` +
    `• دسترسی گروه‌ها: <b>${POLICY_LABELS[settings.group_mode] || settings.group_mode}</b>\n` +
    `• اعضای گروه‌های مجاز: <b>${settings.group_allow_all_members === "1" ? "همه آزاد" : "تابع لیست کاربر"}</b>\n` +
    `• دسترسی چت‌بات: <b>${POLICY_LABELS[settings.chat_access_mode] || settings.chat_access_mode}</b>\n` +
    `• صوت‌نگار ابری (Gemini/Whisper): <b>${POLICY_LABELS[settings.audio_access_mode] || settings.audio_access_mode}</b> (جمنای: ${settings.audio_allow_gemini !== "0" ? "✅" : "❌"} | ویسپر: ${settings.audio_allow_whisper !== "0" ? "✅" : "❌"})\n` +
    `• مدل پیش‌فرض صوت: <b>${escapeHtml(defAudio)}</b> | TinyASR آفلاین: <b>${tinyOn ? "✅" : "❌"}</b>\n` +
    `• کلید شخصی کاربران: <b>${settings.allow_user_keys !== "0" ? "✅ آزاد" : "🔒 بسته"}</b>`;

  const rows = [
    [
      { text: "👥 کاربران", callback_data: "adm:users" },
      { text: "🏘 گروه‌ها", callback_data: "adm:groups" },
    ],
    [
      { text: "🤖 مدل‌ها", callback_data: "adm:models" },
      { text: "💬 چت‌بات", callback_data: "adm:chat" },
    ],
    [
      { text: "🎙 صوت‌نگار", callback_data: "adm:audio" },
      {
        text: `🔑 کلید کاربرا: ${settings.allow_user_keys !== "0" ? "آزاد" : "بسته"}`,
        callback_data: "adm:tkey",
      },
    ],
    [{ text: "🏠 خانه", callback_data: "nav:home" }],
  ];

  return { text, reply_markup: { inline_keyboard: rows } };
}

async function buildScopePanel(db, scope, title, modeKey, currentMode, includeGroupToggle = false, settings = {}) {
  const allows = await listAccessEntries(db, scope, "allow", 20);
  const blocks = await listAccessEntries(db, scope, "block", 20);
  const isGroup = scope === "group";

  const allowText = allows.length
    ? allows.map((e) => `  • <code>${escapeHtml(e.target_id)}</code>${e.label ? ` (${escapeHtml(e.label)})` : ""}`).join("\n")
    : "  <i>خالی</i>";
  const blockText = blocks.length
    ? blocks.map((e) => `  • <code>${escapeHtml(e.target_id)}</code>${e.label ? ` (${escapeHtml(e.label)})` : ""}`).join("\n")
    : "  <i>خالی</i>";

  const text =
    `⚙️ <b>${title}</b>\n` +
    `حالت فعلی: <b>${POLICY_LABELS[currentMode] || currentMode}</b>\n\n` +
    `✅ <b>لیست مجاز (${allows.length}):</b>\n${allowText}\n\n` +
    `🚫 <b>لیست مسدود (${blocks.length}):</b>\n${blockText}`;

  const rows = [];
  if (isGroup) {
    rows.push([
      { text: `${currentMode === "everyone" ? "✅ " : ""}🌍 همه گروه‌ها`, callback_data: `adm:set:${modeKey}:everyone` },
      { text: `${currentMode === "allowlist" ? "✅ " : ""}✅ فقط مجازها`, callback_data: `adm:set:${modeKey}:allowlist` },
      { text: `${currentMode === "none" ? "✅ " : ""}🔒 هیچ گروهی`, callback_data: `adm:set:${modeKey}:none` },
    ]);
    if (includeGroupToggle) {
      rows.push([
        {
          text: `اعضای گروه‌های مجاز: ${settings.group_allow_all_members === "1" ? "✅ همه آزاد" : "🔒 فقط لیست مجاز"}`,
          callback_data: "adm:tgrp",
        },
      ]);
    }
  } else if (scope.startsWith("model:")) {
    rows.push([
      { text: `${currentMode === "everyone" ? "✅ " : ""}🌍 همه`, callback_data: `adm:set:${modeKey}:everyone` },
      { text: `${currentMode === "allowlist" ? "✅ " : ""}✅ مجازها`, callback_data: `adm:set:${modeKey}:allowlist` },
    ]);
    rows.push([
      { text: `${currentMode === "blocklist" ? "✅ " : ""}🚫 همه جز مسدود`, callback_data: `adm:set:${modeKey}:blocklist` },
      { text: `${currentMode === "owner_only" ? "✅ " : ""}👑 فقط خودم`, callback_data: `adm:set:${modeKey}:owner_only` },
    ]);
  } else {
    rows.push([
      { text: `${currentMode === "everyone" ? "✅ " : ""}🌍 همه`, callback_data: `adm:set:${modeKey}:everyone` },
      { text: `${currentMode === "allowlist" ? "✅ " : ""}✅ مجازها`, callback_data: `adm:set:${modeKey}:allowlist` },
      { text: `${currentMode === "owner_only" ? "✅ " : ""}👑 فقط خودم`, callback_data: `adm:set:${modeKey}:owner_only` },
    ]);
  }

  if (scope === "audio") {
    const tinyPol = settings.model_policy_tinyasr || MODELS.tinyasr.defaultPolicy;
    const tinyOn = tinyPol !== "owner_only" && settings.audio_allow_tinyasr !== "0";
    rows.push([
      {
        text: `✨ جمنای صوتی: ${settings.audio_allow_gemini !== "0" ? "✅ روشن" : "❌ خاموش"}`,
        callback_data: "adm:taud:gem",
      },
      {
        text: `🆓 ویسپر کلادفلر: ${settings.audio_allow_whisper !== "0" ? "✅ روشن" : "❌ خاموش"}`,
        callback_data: "adm:taud:whi",
      },
    ]);
    rows.push([
      {
        text: `📱 TinyASR آفلاین: ${tinyOn ? "✅ آزاد" : "👑 فقط خودم"}`,
        callback_data: "adm:taud:tiny",
      },
      {
        text: `⚙️ دسترسی جزئی TinyASR`,
        callback_data: "adm:m:tinyasr",
      },
    ]);
  }
  rows.push([
    { text: `➕ افزودن به مجاز`, callback_data: `adm:add:${scope}:allow` },
    { text: `➕ افزودن به مسدود`, callback_data: `adm:add:${scope}:block` },
  ]);
  if (allows.length || blocks.length) {
    rows.push([{ text: "🗑 حذف از لیست‌ها", callback_data: `adm:rmmenu:${scope}` }]);
  }
  rows.push([
    { text: scope.startsWith("model:") ? "🔙 لیست مدل‌ها" : "🔙 پنل ادمین", callback_data: scope.startsWith("model:") ? "adm:models" : "adm:home" },
    { text: "🏠 منوی اصلی", callback_data: "nav:home" },
  ]);

  return { text, reply_markup: { inline_keyboard: rows } };
}

async function buildRemoveMenuPayload(db, scope) {
  const entries = await listAccessEntries(db, scope, null, 24);
  const text = `🗑 <b>حذف مورد از لیست (${escapeHtml(scope)}):</b>\nروی هر کدوم بزنی حذف می‌شه:`;
  const rows = entries.map((e) => [
    {
      text: `${e.list_type === "allow" ? "✅" : "🚫"} ${e.target_id} ${e.label ? `(${e.label})` : ""}`.slice(0, 40),
      callback_data: `adm:rm:${scope}:${e.list_type[0]}:${e.target_id}`.slice(0, 64),
    },
  ]);
  const backTarget =
    scope === "user"
      ? "adm:users"
      : scope === "group"
      ? "adm:groups"
      : scope === "chat"
      ? "adm:chat"
      : scope === "audio"
      ? "adm:audio"
      : `adm:m:${scope.slice(6)}`;
  rows.push([
    { text: "🔙 بازگشت", callback_data: backTarget },
    { text: "🏠 منوی اصلی", callback_data: "nav:home" },
  ]);
  return { text, reply_markup: { inline_keyboard: rows } };
}

function buildModelsAdminList(settings) {
  const text =
    "🤖 <b>مدیریت دسترسی تک‌تک مدل‌ها</b>\n\n" +
    "ترتیب دکمه‌ها دقیقاً بر اساس محل اجراست:\n" +
    "• <b>آفلاین (روی گوشی):</b> TinyASR\n" +
    "• <b>کلادفلر (رایگان ابری):</b> Gemma، GPT-OSS، Qwen، M2M، Whisper\n" +
    "• <b>گوگل جمنای (API):</b> Flash، Latest، 3.6، 3.1، 3.8، Transcribe، Gemini 4\n" +
    "• <b>اوپن‌روتر (API):</b> Particle، Ernie، Nemotron، OR Gemma\n\n" +
    "روی هر مدل بزن تا دسترسی‌اش (🌍 همه / ✅ مجازها / 🚫 همه جز مسدود / 👑 فقط خودم) را تنظیم کنی:";

  const iconFor = (k) => {
    const pol = settings[`model_policy_${k}`] || MODELS[k].defaultPolicy;
    return pol === "everyone" ? "🌍" : pol === "allowlist" ? "✅" : pol === "blocklist" ? "🚫" : "👑";
  };
  const pushPairs = (rows, keys) => {
    const valid = keys.filter((k) => MODELS[k]);
    for (let i = 0; i < valid.length; i += 2) {
      rows.push(
        valid.slice(i, i + 2).map((k) => ({
          text: `${iconFor(k)} ${MODELS[k].shortLabel}`,
          callback_data: `adm:m:${k}`,
        }))
      );
    }
  };

  const rows = [];
  // 1) Offline / On-device (no API)
  pushPairs(rows, ["tinyasr"]);
  // 2) Cloudflare Workers AI (free cloud)
  pushPairs(rows, ["gemma", "gpt20", "qwen", "gpt120", "m2m", "whisper"]);
  // 3) Google Gemini (API)
  pushPairs(rows, ["flash", "latest", "g36", "lite31", "g38", "transcribe35", "hydrogen", "helium", "carbon", "neon"]);
  // 4) OpenRouter (API)
  pushPairs(rows, ["particle", "ernie", "nemotron", "or-gemma"]);

  rows.push([
    { text: "🔙 پنل ادمین", callback_data: "adm:home" },
    { text: "🏠 منوی اصلی", callback_data: "nav:home" },
  ]);
  return { text, reply_markup: { inline_keyboard: rows } };
}

export async function handleAdminCallbacks(db, env, userRecord, cb, parts, spawnNew = false) {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!isOwner(userRecord.user_id, env)) {
    await answerCallback(token, cb.id, "⛔ این بخش فقط مخصوص مالک بات است.", true);
    return;
  }

  const chatId = cb.message.chat.id;
  const msgId = cb.message.message_id;
  const settings = await getAllSettings(db);
  const action = parts[1];

  if (action === "home") {
    const p = await buildAdminHomePayload(db, settings);
    await Promise.all([
      deliverPanelReply(token, cb, p.text, p.reply_markup, spawnNew),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (action === "users") {
    const p = await buildScopePanel(db, "user", "👥 کنترل دسترسی کاربران", "user_mode", settings.user_mode);
    await Promise.all([
      editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup }),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (action === "groups") {
    const p = await buildScopePanel(
      db,
      "group",
      "🏘 کنترل دسترسی گروه‌ها",
      "group_mode",
      settings.group_mode,
      true,
      settings
    );
    await Promise.all([
      editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup }),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (action === "chat") {
    const p = await buildScopePanel(db, "chat", "💬 کنترل دسترسی چت‌بات", "chat_access_mode", settings.chat_access_mode);
    await Promise.all([
      editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup }),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (action === "audio") {
    const p = await buildScopePanel(
      db,
      "audio",
      "🎙 کنترل دسترسی صوت‌نگار",
      "audio_access_mode",
      settings.audio_access_mode,
      false,
      settings
    );
    await Promise.all([
      editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup }),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (action === "taud") {
    if (parts[2] === "tiny") {
      // Single source of truth: sync audio_allow_tinyasr with model_policy_tinyasr
      const curPol = settings.model_policy_tinyasr || MODELS.tinyasr.defaultPolicy;
      const nextAllow = curPol === "owner_only" || settings.audio_allow_tinyasr === "0";
      await setSetting(db, "model_policy_tinyasr", nextAllow ? "everyone" : "owner_only");
      await setSetting(db, "audio_allow_tinyasr", nextAllow ? "1" : "0");
    } else {
      const key = parts[2] === "whi" ? "audio_allow_whisper" : "audio_allow_gemini";
      const next = settings[key] !== "0" ? "0" : "1";
      await setSetting(db, key, next);
    }
    const updated = await getAllSettings(db);
    const p = await buildScopePanel(
      db,
      "audio",
      "🎙 کنترل دسترسی صوت‌نگار",
      "audio_access_mode",
      updated.audio_access_mode,
      false,
      updated
    );
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id, "وضعیت به‌روز شد!");
    return;
  }

  if (action === "models") {
    const p = buildModelsAdminList(settings);
    await Promise.all([
      editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup }),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (action === "m") {
    const mKey = parts[2];
    const m = MODELS[mKey];
    if (!m) return;
    const modeKey = `model_policy_${mKey}`;
    const p = await buildScopePanel(
      db,
      `model:${mKey}`,
      `🤖 مدل ${m.label}`,
      modeKey,
      settings[modeKey] || m.defaultPolicy
    );
    await Promise.all([
      editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup }),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (action === "set") {
    const modeKey = parts[2];
    const val = parts[3];
    await setSetting(db, modeKey, val);
    const updated = await getAllSettings(db);
    let p;
    if (modeKey === "user_mode") {
      p = await buildScopePanel(db, "user", "👥 کنترل دسترسی کاربران", "user_mode", updated.user_mode);
    } else if (modeKey === "group_mode") {
      p = await buildScopePanel(db, "group", "🏘 کنترل دسترسی گروه‌ها", "group_mode", updated.group_mode, true, updated);
    } else if (modeKey === "chat_access_mode") {
      p = await buildScopePanel(db, "chat", "💬 کنترل دسترسی چت‌بات", "chat_access_mode", updated.chat_access_mode);
    } else if (modeKey === "audio_access_mode") {
      p = await buildScopePanel(
        db,
        "audio",
        "🎙 کنترل دسترسی صوت‌نگار",
        "audio_access_mode",
        updated.audio_access_mode,
        false,
        updated
      );
    } else if (modeKey.startsWith("model_policy_")) {
      const mKey = modeKey.slice("model_policy_".length);
      p = await buildScopePanel(db, `model:${mKey}`, `🤖 مدل ${MODELS[mKey]?.label}`, modeKey, updated[modeKey]);
    }
    if (p) await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id, "وضعیت ذخیره شد!");
    return;
  }

  if (action === "tgrp") {
    const next = settings.group_allow_all_members === "1" ? "0" : "1";
    await setSetting(db, "group_allow_all_members", next);
    const updated = await getAllSettings(db);
    const p = await buildScopePanel(db, "group", "🏘 کنترل دسترسی گروه‌ها", "group_mode", updated.group_mode, true, updated);
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id, "به‌روز شد!");
    return;
  }

  if (action === "tkey") {
    const next = settings.allow_user_keys !== "0" ? "0" : "1";
    await setSetting(db, "allow_user_keys", next);
    const updated = await getAllSettings(db);
    const p = await buildAdminHomePayload(db, updated);
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id, "به‌روز شد!");
    return;
  }

  if (action === "add") {
    // parts can be adm:add:user:allow or adm:add:model:gemma:allow
    const listType = parts[parts.length - 1];
    const scope = parts.slice(2, -1).join(":");
    await updateUserFields(db, userRecord.user_id, { pending_action: `adm_add:${scope}:${listType}` });

    const isGroupScope = scope === "group";
    const pickerMarkup = {
      keyboard: [
        [
          isGroupScope
            ? { text: "📌 انتخاب گروه از لیست تلگرام", request_chat: { request_id: 2001, chat_is_channel: false } }
            : { text: "👤 انتخاب کاربر از لیست تلگرام", request_users: { request_id: 1001, max_quantity: 10 } },
        ],
        [{ text: "🔙 برگشت / لغو" }],
      ],
      resize_keyboard: true,
      one_time_keyboard: true,
    };

    const instructions = isGroupScope
      ? `➕ برای افزودن گروه به لیست <b>${listType === "allow" ? "مجاز" : "مسدود"}</b>:\n• دکمه زیر رو بزن و گروه رو انتخاب کن\n• یا آیدی عددی گروه (مثلاً <code>-1001234567890</code>) رو بفرست\n• یا داخل خود گروه <code>/allowgroup</code> بزن!`
      : `➕ برای افزودن کاربر به لیست <b>${listType === "allow" ? "مجاز" : "مسدود"}</b> (بخش <code>${escapeHtml(scope)}</code>):\n• دکمه زیر رو بزن و مخاطب رو انتخاب کن (حتی اگر فورواردش بسته باشه!)\n• یا یک پیام ازش فوروارد کن\n• یا آیدی عددی‌اش رو بفرست (تکی یا چندتایی در چند خط).`;

    await sendHtmlMessage(token, chatId, instructions, { replyMarkup: pickerMarkup });
    await answerCallback(token, cb.id);
    return;
  }

  if (action === "rmmenu") {
    const scope = parts.slice(2).join(":");
    const p = await buildRemoveMenuPayload(db, scope);
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id);
    return;
  }

  if (action === "rm") {
    // adm:rm:<scope...>:<a|b>:<targetId>
    const targetId = parts[parts.length - 1];
    const ltShort = parts[parts.length - 2];
    const scope = parts.slice(2, -2).join(":");
    const listType = ltShort === "a" ? "allow" : "block";
    await removeAccessEntry(db, scope, targetId, listType);
    const p = await buildRemoveMenuPayload(db, scope);
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id, "حذف شد!");
  }
}

export async function handleAdminPendingInput(db, env, userRecord, msg) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const action = userRecord.pending_action || "";
  if (!action.startsWith("adm_add:")) return false;

  const parts = action.split(":");
  const listType = parts[parts.length - 1];
  const scope = parts.slice(1, -1).join(":");
  const backTarget =
    scope === "user"
      ? "adm:users"
      : scope === "group"
      ? "adm:groups"
      : scope === "chat"
      ? "adm:chat"
      : scope === "audio"
      ? "adm:audio"
      : `adm:m:${scope.slice(6)}`;

  const text = (msg.text || "").trim();
  if (text === "/cancel" || text === "❌ لغو" || text === "🔙 برگشت / لغو") {
    await updateUserFields(db, userRecord.user_id, { pending_action: null });
    const settings = await getAllSettings(db);
    const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
    await sendHtmlMessage(token, msg.chat.id, "✅ برگشتی به حالت عادی.", {
      replyMarkup: buildMainReplyKeyboard(true, chatPerm.allowed),
    });
    const backPayload =
      scope === "user"
        ? await buildScopePanel(db, "user", "👥 کنترل دسترسی کاربران", "user_mode", settings.user_mode)
        : scope === "group"
        ? await buildScopePanel(db, "group", "🏘 کنترل دسترسی گروه‌ها", "group_mode", settings.group_mode, true, settings)
        : scope === "chat"
        ? await buildScopePanel(db, "chat", "💬 کنترل دسترسی چت‌بات", "chat_access_mode", settings.chat_access_mode)
        : scope === "audio"
        ? await buildScopePanel(
            db,
            "audio",
            "🎙 کنترل دسترسی صوت‌نگار",
            "audio_access_mode",
            settings.audio_access_mode,
            false,
            settings
          )
        : await buildScopePanel(
            db,
            scope,
            `🤖 مدل ${MODELS[scope.slice(6)]?.label || scope}`,
            `model_policy_${scope.slice(6)}`,
            settings[`model_policy_${scope.slice(6)}`] || "allowlist"
          );
    await sendHtmlMessage(token, msg.chat.id, backPayload.text, { replyMarkup: backPayload.reply_markup });
    return true;
  }

  const added = [];

  // 1. Native Telegram User Picker (users_shared)
  if (msg.users_shared?.users?.length) {
    for (const u of msg.users_shared.users) {
      const label = [u.first_name, u.last_name].filter(Boolean).join(" ") || (u.username ? `@${u.username}` : "");
      await addAccessEntry(db, scope, u.user_id, listType, label, userRecord.user_id);
      added.push(`${u.user_id}${label ? ` (${label})` : ""}`);
    }
  }
  // 2. Native Telegram Chat Picker (chat_shared)
  else if (msg.chat_shared?.chat_id) {
    const c = msg.chat_shared;
    const label = c.title || (c.username ? `@${c.username}` : "");
    await addAccessEntry(db, scope, c.chat_id, listType, label, userRecord.user_id);
    added.push(`${c.chat_id}${label ? ` (${label})` : ""}`);
  }
  // 3. Forwarded message
  else if (msg.forward_origin || msg.forward_from || msg.forward_sender_name) {
    const fwd = extractForwardedUser(msg);
    if (!fwd.ok) {
      await sendHtmlMessage(
        token,
        msg.chat.id,
        `⚠️ کاربر <b>${escapeHtml(fwd.name || "")}</b> حریم خصوصی فورواردش رو بسته و تلگرام آیدی‌اش رو مخفی کرده!\nاز دکمه <b>«👤 انتخاب کاربر از لیست تلگرام»</b> استفاده کن یا آیدی عددی‌اش رو بفرست.`
      );
      return true;
    }
    await addAccessEntry(db, scope, fwd.id, listType, fwd.label, userRecord.user_id);
    added.push(`${fwd.id}${fwd.label ? ` (${fwd.label})` : ""}`);
  }
  // 4. Numeric IDs (one or multiple)
  else {
    const ids = text.match(/-?\d{5,20}/g) || [];
    if (!ids.length) {
      await sendHtmlMessage(
        token,
        msg.chat.id,
        "⚠️ آیدی عددی معتبری پیدا نشد. لطفاً عدد بفرست، پیام فوروارد کن، یا از دکمه انتخاب استفاده کن (لغو: /cancel)."
      );
      return true;
    }
    for (const id of ids) {
      await addAccessEntry(db, scope, id, listType, "", userRecord.user_id);
      added.push(id);
    }
  }

  await updateUserFields(db, userRecord.user_id, { pending_action: null });
  const settings = await getAllSettings(db);
  const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
  await sendHtmlMessage(
    token,
    msg.chat.id,
    `✅ با موفقیت به لیست <b>${listType === "allow" ? "مجاز" : "مسدود"}</b> (${escapeHtml(scope)}) اضافه شد:\n` +
      added.map((x) => `• <code>${escapeHtml(x)}</code>`).join("\n"),
    { replyMarkup: buildMainReplyKeyboard(true, chatPerm.allowed) }
  );
  await sendHtmlMessage(token, msg.chat.id, "برای ادامه از دکمه‌های زیر استفاده کن:", {
    replyMarkup: {
      inline_keyboard: [
        [
          { text: "🔙 برگشت به بخش قبل", callback_data: backTarget },
          { text: "👑 پنل ادمین", callback_data: "adm:home" },
        ],
        [{ text: "🏠 منوی اصلی", callback_data: "nav:home" }],
      ],
    },
  });
  return true;
}
