import {
  checkAudioFeatureAccess,
  checkChatFeatureAccess,
  getPermittedModelsForUser,
  isOwner,
  resolveModelCredentials,
} from "../access.js";
import { BOT_NAME, BOT_USERNAME, getLanguageInfo, MODELS } from "../config.js";
import { redactSecrets } from "../crypto.js";
import { listChatSessions, saveRetryCache } from "../db.js";
import { escapeHtml } from "../formatter.js";
import { editHtmlMessage, sendHtmlMessage } from "../telegram.js";

/**
 * Shared UI helpers, navigation keyboards, topic extraction, and dual error reporting.
 */

export function buildMainReplyKeyboard(isOwnerUser, chatAllowed) {
  const rows = [];
  if (chatAllowed) {
    rows.push([{ text: "💬 چت‌ها" }, { text: "➕ چت جدید" }]);
  } else {
    rows.push([{ text: "💬 فضاها" }, { text: "➕ چت جدید" }]);
  }
  rows.push([{ text: "⚙️ تنظیمات" }, { text: "📖 راهنما" }]);
  if (isOwnerUser) {
    rows.push([{ text: "🏠 خانه" }, { text: "👑 تنظیمات ادمین" }]);
  } else {
    rows.push([{ text: "🏠 خانه" }]);
  }
  return {
    keyboard: rows,
    resize_keyboard: true,
    is_persistent: true,
  };
}

export async function buildHomeDashboardPayload(db, env, settings, userRecord) {
  const owner = isOwner(userRecord.user_id, env);
  const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
  const audioPerm = await checkAudioFeatureAccess(db, env, settings, userRecord.user_id);
  const tinyPerm = await resolveModelCredentials(db, env, settings, userRecord, "tinyasr", "audio");
  const showAudio = audioPerm.allowed || tinyPerm.allowed;
  const botUsername = String(env?.BOT_USERNAME || BOT_USERNAME).trim();
  const sessions = await listChatSessions(db, userRecord.user_id, 6);
  const activeSess = sessions.find((s) => s.id === userRecord.active_chat_id) || sessions[0] || null;
  const activeType = activeSess?.session_type || userRecord.mode || "translate";

  const outLang = getLanguageInfo(userRecord.output_lang)?.fa || userRecord.output_lang;
  const trModel = MODELS[userRecord.translate_model]?.shortLabel || userRecord.translate_model;
  const chModel = MODELS[userRecord.chat_model]?.shortLabel || userRecord.chat_model;
  const auModelKey = userRecord.audio_model || settings.default_audio_model || "tinyasr";
  const auModel = MODELS[auModelKey]?.shortLabel || "TinyASR آفلاین";

  const activeModeText =
    activeType === "chat" ? "🤖 چت‌بات" : activeType === "transcribe" ? "🎙 صوت‌نگار" : "🌐 مترجم";

  const text =
    `🤖 <b>دستیار هوشمند ${BOT_NAME}</b>\n\n` +
    (activeSess
      ? `• فضای فعال فعلی: <b>${activeModeText} • ${escapeHtml(activeSess.title)}</b>\n`
      : `• حالت فعلی صفحه اصلی: <b>${activeType === "chat" ? "🤖 چت‌بات" : activeType === "transcribe" ? "🎙 صوت‌نگار" : "🌐 مترجم خودکار"}</b>\n`) +
    `• زبان خروجی ترجمه: <b>${escapeHtml(outLang)}</b>\n` +
    `• مدل ترجمه: <b>${escapeHtml(trModel)}</b>` +
    (chatPerm.allowed ? ` | چت: <b>${escapeHtml(chModel)}</b>` : "") +
    (showAudio ? ` | صوت: <b>${escapeHtml(auModel)}</b>` : "") +
    `\n\nمی‌تونی یکی از چت‌های قبلی‌ت رو باز کنی یا با <b>«➕ ساخت چت جدید»</b> یک تاپیک/چت جدید با اسم دلخواه بسازی:`;

  const rows = [];
  for (const s of sessions.slice(0, 4)) {
    const icon = s.session_type === "translate" ? "🌐" : s.session_type === "transcribe" ? "🎙" : "🤖";
    const check = activeSess && s.id === activeSess.id ? "✅ " : "";
    const lbl = `${check}${icon} ${s.title}`.slice(0, 30);
    if (s.thread_id && Number(s.thread_id) > 0) {
      rows.push([
        { text: `${lbl} ↗️`, url: `https://t.me/${botUsername}/${s.thread_id}` },
        { text: "✏️ تنظیم", callback_data: `ch:open:${s.id}` },
      ]);
    } else {
      rows.push([{ text: lbl, callback_data: `ch:open:${s.id}` }]);
    }
  }

  rows.push([
    { text: "➕ چت جدید", callback_data: "ch:new" },
    { text: "💬 همه چت‌ها", callback_data: "ch:menu" },
  ]);
  rows.push([
    { text: "⚙️ تنظیمات", callback_data: "st:menu" },
    { text: "📖 راهنما", callback_data: "nav:help" },
  ]);
  if (owner) {
    rows.push([{ text: "👑 تنظیمات ادمین", callback_data: "adm:home" }]);
  }

  return { text, reply_markup: { inline_keyboard: rows } };
}

export function getHelpHtml(isOwnerUser, chatAllowed, botUsername = "KelexAibot", audioAllowed = false) {
  let msg =
    `🤖 <b>راهنمای دستیار هوشمند ${BOT_NAME} (@${botUsername})</b>\n\n` +
    `🌐 <b>۱. بخش ترجمه (توی پیوی و گروه‌ها):</b>\n` +
    `• در <b>پیوی</b>: هر متنی بفرستی خودکار بین فارسی و انگلیسی (یا زبان تنظیم‌شده‌ات) ترجمه می‌شه!\n` +
    `• در <b>گروه</b> (و گروه‌های تاپیک‌دار): روی هر پیامی ریپلای بزن و بفرست:\n` +
    `  <code>/fa</code> ⬅️ ترجمه به فارسی\n` +
    `  <code>/en</code> ⬅️ ترجمه به انگلیسی\n` +
    `  <code>/auto</code> ⬅️ تشخیص خودکار (فارسی ⇄ انگلیسی)\n` +
    `  <code>/de</code>، <code>/ar</code>، <code>/tr</code>، <code>/fr</code>، <code>/ru</code>، <code>/ku</code>، ... ⬅️ هر کد دوحرفی زبان!\n` +
    `  <code>/to ja</code> ⬅️ ترجمه با کد زبان\n` +
    `• <b>انتخاب مدل و لحن داخل دستور:</b>\n` +
    `  مثال: <code>/fa qwen</code> یا <code>/fa flash casual</code> یا <code>/en formal</code>\n` +
    `  مدل‌های ترجمه/چت: <code>gemma</code>, <code>gpt20</code>, <code>qwen</code>, <code>gpt120</code>, <code>m2m</code>, <code>flash</code>, <code>latest</code>, <code>g36</code>, <code>lite31</code>, <code>g38</code>, <code>hydrogen</code>, <code>helium</code>, <code>carbon</code>, <code>neon</code>, <code>particle</code>, <code>ernie</code>, <code>nemotron</code>, <code>or-gemma</code>\n` +
    `  مدل‌های صوتی: <code>tinyasr</code> (آفلاین رایگان), <code>whisper</code>, <code>g36</code>, <code>lite31</code>, <code>transcribe</code>, <code>g38</code>, <code>hydrogen</code>\n` +
    `• <b>حالت Inline (بدون اد کردن بات در هیچ چتی):</b>\n` +
    `  در هر چتی تایپ کن: <code>@${botUsername} سلام چطوری</code>\n\n` +
    `⚙️ <b>تنظیمات و کلید شخصی:</b>\n` +
    `• <code>/settings</code> ⬅️ انتخاب زبان، مدل، لحن و ثبت کلید شخصی Gemini / OpenRouter\n` +
    `• <code>/id</code> ⬅️ نمایش آیدی عددی شما (و آیدی گروه)\n`;

  if (chatAllowed) {
    msg +=
      `\n💬 <b>۲. بخش چت‌بات هوشمند (Kelex Chat):</b>\n` +
      `• <code>/chat</code> ⬅️ تغییر حالت پیوی به گفتگو با هوش مصنوعی (دارای حافظه و چند چت هم‌زمان)\n` +
      `• <code>/translate</code> ⬅️ برگشت به حالت مترجم\n` +
      `• <code>/chats</code> ⬅️ ساخت چت جدید با اسم دلخواه و رفتن به چت‌های قبلی\n` +
      `• در گروه: <code>/ask سوالت</code> (یا ریپلای روی پیام چتی بات)\n` +
      `• <b>ابزارهای هوشمند رایگان:</b> تاریخ روز، آب‌وهوا، نقشه، اخبار زنده، آشپزی، ویکی‌پدیا، نرخ ارز/رمزارز و خواندن هر لینکی که بفرستی!\n`;
  }

  if (audioAllowed) {
    msg +=
      `\n🎙 <b>۳. بخش صوت‌نگار (ویس، موزیک و ویدیومسیج به متن):</b>\n` +
      `• در پیوی یا گروه روی هر ویس، فایل صوتی/موزیک یا ویدیومسیج ریپلای بزن و <code>/text</code> (یا <code>/text whisper</code> / <code>/fa</code>) بفرست، یا مستقیم فایل رو بفرست (تا ۲۰ مگابایت).\n`;
  }

  if (isOwnerUser) {
    msg +=
      `\n👑 <b>دستورات مالک:</b>\n` +
      `• <code>/admin</code> ⬅️ پنل کنترل دسترسی کاربران، گروه‌ها، تک‌تک مدل‌ها و چت‌بات\n` +
      `• داخل گروه: <code>/allowgroup</code>، <code>/blockgroup</code>، و با ریپلای: <code>/allow</code>، <code>/block</code>\n`;
  }

  return msg;
}

export function extractThreadId(msg) {
  if (!msg) return null;
  if (msg.is_topic_message && msg.message_thread_id) {
    return msg.message_thread_id;
  }
  return null;
}

export function extractMessageText(msg) {
  if (!msg) return "";
  return String(msg.text || msg.caption || "").trim();
}

export function isGroupChat(chat) {
  return Boolean(chat && (chat.type === "group" || chat.type === "supergroup"));
}

/**
 * Extract numeric user ID from forwarded message, handling Telegram's hidden_user privacy.
 */
export function extractForwardedUser(msg) {
  const fo = msg?.forward_origin;
  if (fo) {
    if (fo.type === "user" && fo.sender_user) {
      return { ok: true, id: String(fo.sender_user.id), label: fo.sender_user.first_name || fo.sender_user.username || "" };
    }
    if (fo.type === "hidden_user") {
      return { ok: false, hidden: true, name: fo.sender_user_name || "کاربر" };
    }
    if (fo.type === "chat" && fo.sender_chat) {
      return { ok: true, id: String(fo.sender_chat.id), label: fo.sender_chat.title || "", isChat: true };
    }
    if (fo.type === "channel" && fo.chat) {
      return { ok: true, id: String(fo.chat.id), label: fo.chat.title || "", isChat: true };
    }
  }
  if (msg?.forward_from) {
    return {
      ok: true,
      id: String(msg.forward_from.id),
      label: msg.forward_from.first_name || msg.forward_from.username || "",
    };
  }
  if (msg?.forward_sender_name) {
    return { ok: false, hidden: true, name: msg.forward_sender_name };
  }
  return { ok: false, hidden: false };
}

export function buildCopyButton(text) {
  const clean = String(text || "").trim();
  if (!clean || clean.length > 256) return null;
  return { text: "📋 کپی", copy_text: { text: clean } };
}

/**
 * Build inline keyboard buttons placed under translated messages.
 * Keeps the message body pure (no text footer) while showing model/lang on a clickable button.
 */
export function buildTranslationMarkup({
  isGroup,
  senderUserId,
  retryId,
  targetLang,
  mode = "translate",
  modelLabel = "",
  langLabel = "",
  copyText = "",
  showModelBadge = true,
}) {
  const copyBtn = buildCopyButton(copyText);
  if (isGroup) {
    const row = [];
    if (copyBtn) row.push(copyBtn);
    row.push({ text: "🗑 حذف", callback_data: `del:${senderUserId}` });
    const rows = [row];
    if (showModelBadge && modelLabel) {
      rows.push([{ text: `${langLabel ? `🌐 ${langLabel} • ` : "✨ "}${modelLabel}`, callback_data: "sp:st:menu" }]);
    }
    return { inline_keyboard: rows };
  }
  if (mode === "translate" && retryId) {
    const flipLang = targetLang === "fa" ? "en" : "fa";
    const flipLabel = flipLang === "fa" ? "🇮🇷 فارسی" : "🇬🇧 انگلیسی";
    const rows = [];
    const topRow = [];
    if (copyBtn) topRow.push(copyBtn);
    if (showModelBadge && modelLabel) {
      topRow.push({
        text: `${langLabel ? `🌐 ${langLabel} • ` : "✨ "}${modelLabel}`,
        callback_data: "sp:st:menu",
      });
    } else if (!copyBtn) {
      topRow.push({ text: "⚙️ تنظیمات", callback_data: "sp:st:menu" });
    }
    if (topRow.length) rows.push(topRow);
    rows.push([
      { text: flipLabel, callback_data: `qt:${retryId}:${flipLang}` },
      { text: "✨ دقیق‌تر", callback_data: `qt:${retryId}:better` },
    ]);
    rows.push([{ text: "🏠 خانه", callback_data: "sp:nav:home" }]);
    return { inline_keyboard: rows };
  }
  if (copyBtn) {
    return { inline_keyboard: [[copyBtn]] };
  }
  return undefined;
}

/**
 * Send technical diagnostics to Owner (privately if triggered inside a group)
 * or friendly model-switch retry buttons to regular users.
 */
export async function handleModelFailure({
  db,
  env,
  settings,
  userRecord,
  chat,
  threadId,
  placeholderMsgId,
  replyToMessageId,
  aiResult,
  retryKind,
  targetLang,
  tone,
  textPayload,
}) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const uid = String(userRecord.user_id);
  const owner = isOwner(uid, env);
  const inGroup = isGroupChat(chat);

  if (owner) {
    const diagText = redactSecrets((aiResult.errors || [aiResult.reason || "Unknown error"]).join("\n"), [
      env.TELEGRAM_BOT_TOKEN,
      env.OWNER_GEMINI_KEY,
      env.OWNER_OPENROUTER_KEY,
    ]);
    const ownerHtml =
      `⚠️ <b>گزارش خطای فنی (مخصوص مالک)</b>\n` +
      `مدل درخواستی: <code>${escapeHtml(aiResult.requestedModelKey || "-")}</code>\n` +
      `<pre>${escapeHtml(diagText.slice(0, 3200))}</pre>`;

    if (inGroup) {
      const shortGroup = "⚠️ اجرای این مدل با خطا مواجه شد؛ جزئیات فنی به پیوی شما ارسال شد.";
      if (placeholderMsgId) {
        await editHtmlMessage(token, chat.id, placeholderMsgId, shortGroup);
      } else {
        await sendHtmlMessage(token, chat.id, shortGroup, { threadId, replyToMessageId });
      }
      await sendHtmlMessage(token, uid, ownerHtml);
    } else if (placeholderMsgId) {
      await editHtmlMessage(token, chat.id, placeholderMsgId, ownerHtml);
    } else {
      await sendHtmlMessage(token, chat.id, ownerHtml, { threadId, replyToMessageId });
    }
    return;
  }

  // Non-owner friendly message + one-tap alternative model buttons
  const modeKey = retryKind === "chat" ? "chat" : retryKind === "audio" ? "audio" : "translate";
  const permitted = await getPermittedModelsForUser(db, env, settings, userRecord, modeKey);
  const alternatives = permitted.filter((k) => k !== aiResult.requestedModelKey).slice(0, 4);

  let reasonText = "⚠️ این مدل الان موقتاً شلوغ یا در دسترس نیست.";
  if (aiResult.accessDenied) {
    reasonText = "🔒 شما به مدل انتخاب‌شده دسترسی ندارید (یا کلید API آن ثبت نشده است).";
  }

  let markup;
  if (alternatives.length > 0 && textPayload) {
    const cacheId = await saveRetryCache(db, {
      userId: uid,
      chatId: chat.id,
      threadId,
      replyToMsgId: replyToMessageId,
      kind: retryKind,
      targetLang,
      tone,
      textPayload: textPayload.slice(0, 8000),
    });
    const rows = [];
    for (let i = 0; i < alternatives.length; i += 2) {
      const pair = alternatives.slice(i, i + 2).map((mk) => ({
        text: `🔁 ${MODELS[mk].shortLabel}`,
        callback_data: `rt:${cacheId}:${mk}`,
      }));
      rows.push(pair);
    }
    if (inGroup) {
      rows.push([{ text: "🗑 بستن", callback_data: `del:${uid}` }]);
    } else {
      rows.push([
        ...(aiResult.accessDenied ? [{ text: "🔑 ثبت کلید", callback_data: "sp:st:keys" }] : [{ text: "⚙️ تنظیمات", callback_data: "sp:st:menu" }]),
        { text: "🏠 خانه", callback_data: "sp:nav:home" },
      ]);
    }
    markup = { inline_keyboard: rows };
    reasonText += "\nمی‌تونی با یک کلیک با مدل‌های دیگه همین متن رو امتحان کنی:";
  } else {
    if (!inGroup) {
      markup = {
        inline_keyboard: [
          [
            ...(aiResult.accessDenied ? [{ text: "🔑 ثبت کلید", callback_data: "sp:st:keys" }] : [{ text: "⚙️ تنظیمات", callback_data: "sp:st:menu" }]),
            { text: "🏠 خانه", callback_data: "sp:nav:home" },
          ],
        ],
      };
    }
    reasonText += "\nدر حال حاضر مدل جایگزین دیگری برایت فعال نیست.";
  }

  if (placeholderMsgId) {
    await editHtmlMessage(token, chat.id, placeholderMsgId, reasonText, { replyMarkup: markup });
  } else {
    await sendHtmlMessage(token, chat.id, reasonText, {
      threadId,
      replyToMessageId,
      replyMarkup: markup,
    });
  }
}

/**
 * Notify Owner in DM when the bot is added to a new unapproved group.
 */
export async function notifyOwnerAboutNewGroup(env, chat, addedBy) {
  if (!env.OWNER_ID) return;
  const owners = String(env.OWNER_ID)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const title = escapeHtml(chat.title || "گروه بدون نام");
  const cid = String(chat.id);
  const byName = addedBy
    ? `${escapeHtml(addedBy.first_name || "")} (${addedBy.username ? "@" + escapeHtml(addedBy.username) : addedBy.id})`
    : "نامشخص";

  const text =
    `📢 <b>بات به یک گروه جدید اضافه شد!</b>\n\n` +
    `• نام گروه: <b>${title}</b>\n` +
    `• شناسه گروه: <code>${cid}</code>\n` +
    `• اضافه‌کننده: ${byName}\n\n` +
    `تنظیمات فعلی گروه را تایید می‌کنید؟`;

  const markup = {
    inline_keyboard: [
      [
        { text: "✅ تایید گروه", callback_data: `ag:allow:${cid}` },
        { text: "🚫 مسدود و خروج", callback_data: `ag:block:${cid}` },
      ],
    ],
  };

  for (const oid of owners) {
    await sendHtmlMessage(env.TELEGRAM_BOT_TOKEN, oid, text, { replyMarkup: markup });
  }
}
