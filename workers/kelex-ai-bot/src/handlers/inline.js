import { checkAudioFeatureAccess, checkBaseAccess, checkChatFeatureAccess, getPermittedModelsForUser, isOwner } from "../access.js";
import { buildChatSystemPrompt, buildTranslationPrompt, executeWithFallback } from "../ai.js";
import { BOT_USERNAME, ISO_LANGUAGES, MODELS, resolveModelAlias, resolveSmartTargetLang, resolveToneAlias } from "../config.js";
import { addAccessEntry, getAllSettings, getOrCreateUser, getRetryCache, updateUserFields } from "../db.js";
import { escapeHtml } from "../formatter.js";
import {
  answerCallback,
  callTelegram,
  deleteMsgSafe,
  deliverLongHtml,
  deliverPanelReply,
  editHtmlMessage,
  isGroupAdmin,
  sendHtmlMessage,
} from "../telegram.js";
import { gatherSmartToolContext } from "../tools.js";
import { handleAdminCallbacks } from "./admin.js";
import { handleChatCallbacks } from "./chat.js";
import { handleGroupSettingsCallbacks, handleSettingsCallbacks } from "./settings.js";
import { buildHomeDashboardPayload, buildTranslationMarkup, getHelpHtml, handleModelFailure, isGroupChat } from "./shared.js";

/**
 * Callback queries (inline buttons) and Inline Mode (@KelexAibot ...) handlers.
 */

const COMMON_EN_2LETTER = new Set([
  "am", "an", "as", "at", "be", "by", "do", "go", "he", "hi", "if",
  "in", "is", "it", "me", "my", "no", "of", "on", "or", "so", "to", "up", "us", "we",
]);

/**
 * Parse inline query supporting:
 * - Default auto translation: "سلام خوبی"
 * - Language prefix with or without colon: "tr: سلام" or "tr سلام"
 * - Model & tone modifiers: "tr qwen casual سلام"
 * - Chat / question mode: "? سوال" or "ask: سوال" or "ask qwen سوال"
 */
export function parseInlineQuery(rawQuery) {
  const cleaned = String(rawQuery || "")
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .trim();
  if (!cleaned) return null;

  // Chat mode: "? ..." or "ask: ..." or "ask ..."
  const askMatch = cleaned.match(/^(?:\?+|ask\b:?)\s*([\s\S]+)$/i);
  if (askMatch) {
    let rest = askMatch[1].trim();
    let modelOverride = null;
    const sp = rest.search(/\s/);
    if (sp !== -1) {
      const mKey = resolveModelAlias(rest.slice(0, sp));
      if (mKey && MODELS[mKey]?.supportsChat) {
        modelOverride = mKey;
        rest = rest.slice(sp + 1).trim();
      }
    }
    if (!rest) return null;
    return { kind: "chat", modelOverride, text: rest };
  }

  let targetLangPref = "bi";
  let rest = cleaned;
  let hadLangColon = false;

  const colonLang = cleaned.match(/^([a-z]{2})\s*:\s*([\s\S]+)$/i);
  if (colonLang) {
    const code = colonLang[1].toLowerCase();
    if (ISO_LANGUAGES[code] || code === "bi") {
      targetLangPref = code;
      rest = colonLang[2].trim();
      hadLangColon = true;
    }
  } else {
    const spaceLang = cleaned.match(/^([a-z]{2})\s+([\s\S]+)$/i);
    if (spaceLang) {
      const code = spaceLang[1].toLowerCase();
      const tail = spaceLang[2].trim();
      const tailHasNonLatin = /[^\x00-\x7F]/.test(tail);
      if (ISO_LANGUAGES[code] && (!COMMON_EN_2LETTER.has(code) || tailHasNonLatin)) {
        targetLangPref = code;
        rest = tail;
      }
    }
  }

  let modelOverride = null;
  let toneOverride = null;
  const tokens = rest.split(/\s+/).filter(Boolean);
  let consumed = 0;

  for (let i = 0; i < Math.min(tokens.length, 2); i++) {
    const tok = tokens[i].replace(/:$/, "");
    const mKey = resolveModelAlias(tok);
    const tKey = resolveToneAlias(tok);
    const hasMoreAfter = i + 1 < tokens.length;

    if (mKey && MODELS[mKey]?.supportsTranslate && !modelOverride && (hasMoreAfter || hadLangColon)) {
      modelOverride = mKey;
      consumed++;
      continue;
    }
    if (tKey && !toneOverride && (hasMoreAfter || hadLangColon)) {
      toneOverride = tKey;
      consumed++;
      continue;
    }
    break;
  }

  const finalText = tokens.slice(consumed).join(" ").trim();
  if (!finalText) return null;

  return {
    kind: "translate",
    targetLangPref,
    modelOverride,
    toneOverride,
    text: finalText,
  };
}

export async function handleInlineQuery(db, env, iq) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const parsed = parseInlineQuery(iq.query);
  if (!parsed) {
    await callTelegram(token, "answerInlineQuery", {
      inline_query_id: iq.id,
      results: [],
      cache_time: 5,
      is_personal: true,
    });
    return;
  }

  const settings = await getAllSettings(db);
  const userRecord = await getOrCreateUser(db, iq.from, settings);
  const access = await checkBaseAccess(db, env, settings, iq.from.id, null);

  if (!access.allowed) {
    await callTelegram(token, "answerInlineQuery", {
      inline_query_id: iq.id,
      results: [
        {
          type: "article",
          id: "denied",
          title: "🔒 دسترسی برای شما فعال نیست",
          description: "برای استفاده از Kelex باید در لیست مجاز باشید.",
          input_message_content: { message_text: "🔒 دسترسی من به این ربات فعال نیست." },
        },
      ],
      cache_time: 10,
      is_personal: true,
    });
    return;
  }

  if (parsed.kind === "chat") {
    const chatPerm = await checkChatFeatureAccess(db, env, settings, iq.from.id);
    if (!chatPerm.allowed) {
      await callTelegram(token, "answerInlineQuery", {
        inline_query_id: iq.id,
        results: [
          {
            type: "article",
            id: "chat_denied",
            title: "🔒 بخش چت‌بات برای شما فعال نیست",
            description: "فعلاً می‌تونید از ترجمه اینلاین استفاده کنید.",
            input_message_content: { message_text: parsed.text.slice(0, 4000) },
          },
        ],
        cache_time: 5,
        is_personal: true,
      });
      return;
    }

    const permittedChat = await getPermittedModelsForUser(db, env, settings, userRecord, "chat");
    const chatModel =
      parsed.modelOverride && permittedChat.includes(parsed.modelOverride)
        ? parsed.modelOverride
        : permittedChat.includes(userRecord.chat_model)
        ? userRecord.chat_model
        : permittedChat[0] || "gemma";

    const { contextBlock } = await gatherSmartToolContext(parsed.text, userRecord.chat_tools !== 0);
    const res = await executeWithFallback({
      db,
      env,
      settings,
      userRecord,
      requestedModelKey: chatModel,
      mode: "chat",
      systemPrompt: buildChatSystemPrompt(contextBlock),
      messages: [{ role: "user", content: parsed.text }],
      opts: { maxTokens: 2048 },
    });

    if (!res.ok) {
      await callTelegram(token, "answerInlineQuery", {
        inline_query_id: iq.id,
        results: [
          {
            type: "article",
            id: "chat_err",
            title: "⚠️ خطا در پاسخ چت‌بات",
            description: "دوباره امتحان کن یا داخل پیوی بات بپرس.",
            input_message_content: { message_text: parsed.text.slice(0, 4000) },
          },
        ],
        cache_time: 2,
        is_personal: true,
      });
      return;
    }

    const ans = res.text.slice(0, 4050);
    const mName = MODELS[res.usedModelKey]?.shortLabel || res.usedModelKey;
    await callTelegram(token, "answerInlineQuery", {
      inline_query_id: iq.id,
      results: [
        {
          type: "article",
          id: `ch_${Date.now()}`,
          title: `🤖 پاسخ Kelex (${mName})`,
          description: ans.slice(0, 140),
          input_message_content: { message_text: escapeHtml(ans), parse_mode: "HTML" },
        },
      ],
      cache_time: 5,
      is_personal: true,
    });
    return;
  }

  const targetLang = resolveSmartTargetLang(parsed.text, parsed.targetLangPref);
  const permitted = await getPermittedModelsForUser(db, env, settings, userRecord, "translate");
  const chosenModel =
    parsed.modelOverride && permitted.includes(parsed.modelOverride)
      ? parsed.modelOverride
      : permitted.includes(userRecord.translate_model)
      ? userRecord.translate_model
      : permitted.includes("g36")
      ? "g36"
      : permitted.includes("gemma")
      ? "gemma"
      : permitted[0];

  if (!chosenModel) {
    await callTelegram(token, "answerInlineQuery", { inline_query_id: iq.id, results: [], cache_time: 5 });
    return;
  }

  const toneKey = parsed.toneOverride || userRecord.tone || "natural";
  const res = await executeWithFallback({
    db,
    env,
    settings,
    userRecord,
    requestedModelKey: chosenModel,
    mode: "translate",
    systemPrompt: buildTranslationPrompt("auto", targetLang, toneKey),
    messages: [{ role: "user", content: parsed.text }],
    opts: { targetLangCode: targetLang, maxTokens: 2048 },
  });

  if (!res.ok) {
    await callTelegram(token, "answerInlineQuery", {
      inline_query_id: iq.id,
      results: [
        {
          type: "article",
          id: "err",
          title: "⚠️ خطا در ترجمه لحظه‌ای",
          description: "لطفاً دوباره امتحان کن یا داخل پیوی بات بفرست.",
          input_message_content: { message_text: parsed.text.slice(0, 4000) },
        },
      ],
      cache_time: 2,
      is_personal: true,
    });
    return;
  }

  const translated = res.text.slice(0, 4050);
  const modelName = MODELS[res.usedModelKey]?.shortLabel || res.usedModelKey;
  await callTelegram(token, "answerInlineQuery", {
    inline_query_id: iq.id,
    results: [
      {
        type: "article",
        id: `tr_${Date.now()}`,
        title: `🌐 ترجمه (${targetLang.toUpperCase()} • ${modelName})`,
        description: translated.slice(0, 140),
        input_message_content: {
          message_text: escapeHtml(translated),
          parse_mode: "HTML",
        },
      },
    ],
    cache_time: 10,
    is_personal: true,
  });
}

export async function handleCallbackQuery(db, env, cb) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const data = String(cb.data || "");
  const parts = data.split(":");
  const prefix = parts[0];

  const settings = await getAllSettings(db);
  const userRecord = await getOrCreateUser(db, cb.from, settings);

  // Group notification approval buttons (Owner only)
  if (prefix === "ag") {
    if (!isOwner(cb.from.id, env)) {
      await answerCallback(token, cb.id, "⛔ فقط مالک بات مجاز است.", true);
      return;
    }
    const action = parts[1];
    const targetChatId = parts[2];
    if (action === "allow") {
      await addAccessEntry(db, "group", targetChatId, "allow", "", cb.from.id);
      await editHtmlMessage(
        token,
        cb.message.chat.id,
        cb.message.message_id,
        `✅ گروه <code>${escapeHtml(targetChatId)}</code> تایید و به لیست مجاز اضافه شد!`
      );
      await answerCallback(token, cb.id, "گروه تایید شد!");
    } else if (action === "block") {
      await addAccessEntry(db, "group", targetChatId, "block", "", cb.from.id);
      await callTelegram(token, "leaveChat", { chat_id: targetChatId });
      await editHtmlMessage(
        token,
        cb.message.chat.id,
        cb.message.message_id,
        `🚫 گروه <code>${escapeHtml(targetChatId)}</code> مسدود شد و بات از آن خارج گردید.`
      );
      await answerCallback(token, cb.id, "گروه مسدود شد و بات خارج شد.");
    }
    return;
  }

  // Delete button under group replies
  if (prefix === "del") {
    const allowedSender = parts[1];
    const chat = cb.message.chat;
    const canDelete =
      String(cb.from.id) === String(allowedSender) ||
      isOwner(cb.from.id, env) ||
      (isGroupChat(chat) && (await isGroupAdmin(token, chat.id, cb.from.id)));
    if (!canDelete) {
      await answerCallback(token, cb.id, "فقط فرستنده پیام یا ادمین گروه می‌تونه پاکش کنه.", true);
      return;
    }
    await deleteMsgSafe(token, chat.id, cb.message.message_id);
    await answerCallback(token, cb.id, "حذف شد.");
    return;
  }

  // Retry with another model ('rt:<cacheId>:<modelKey>') or quick re-translate ('qt:<cacheId>:<lang|better>')
  if (prefix === "rt" || prefix === "qt") {
    const cacheId = parts[1];
    const param = parts[2];
    const cached = await getRetryCache(db, cacheId);
    if (!cached) {
      await answerCallback(token, cb.id, "⏳ زمان این دکمه منقضی شده؛ لطفاً متن را دوباره بفرست.", true);
      return;
    }

    const isBetter = prefix === "qt" && param === "better";
    let modelKey = prefix === "rt" ? param : userRecord.translate_model || "gemma";
    if (isBetter) {
      const permitted = await getPermittedModelsForUser(db, env, settings, userRecord, "translate");
      const preferredOrder = ["hydrogen", "flash", "qwen", "gpt120", "gpt20", "gemma"];
      modelKey = preferredOrder.find((k) => permitted.includes(k)) || modelKey;
    }

    const targetLang =
      prefix === "qt" && !isBetter ? param : cached.target_lang || resolveSmartTargetLang(cached.text_payload, "bi");

    await answerCallback(token, cb.id, `در حال اجرا با ${MODELS[modelKey]?.shortLabel || modelKey}...`);
    const isQtNew = prefix === "qt";
    let targetMsgId = cb.message.message_id;
    if (isQtNew) {
      const pendingMsg = await sendHtmlMessage(token, cb.message.chat.id, "⏳ <i>در حال ترجمه مجدد...</i>", {
        threadId: cached.thread_id || null,
        replyToMessageId: cached.reply_to_msg_id || cb.message.message_id,
      });
      targetMsgId = pendingMsg?.result?.message_id || null;
    } else {
      await editHtmlMessage(token, cb.message.chat.id, cb.message.message_id, "⏳ <i>در حال انجام...</i>");
    }

    const mode = cached.kind === "chat" ? "chat" : "translate";
    const sysPrompt =
      mode === "chat"
        ? buildChatSystemPrompt("User retried a previous prompt.")
        : buildTranslationPrompt("auto", targetLang, cached.tone || "natural");

    const res = await executeWithFallback({
      db,
      env,
      settings,
      userRecord,
      requestedModelKey: modelKey,
      mode,
      systemPrompt: sysPrompt,
      messages: [{ role: "user", content: cached.text_payload }],
      opts: { targetLangCode: targetLang, maxTokens: 4096 },
    });

    if (!res.ok) {
      await handleModelFailure({
        db,
        env,
        settings,
        userRecord,
        chat: cb.message.chat,
        threadId: cached.thread_id,
        placeholderMsgId: targetMsgId,
        replyToMessageId: cached.reply_to_msg_id,
        aiResult: res,
        retryKind: mode,
        targetLang,
        tone: cached.tone,
        textPayload: cached.text_payload,
      });
      return;
    }

    const usedModel = MODELS[res.usedModelKey];
    const headerHtml = res.fallbackFrom
      ? `⚠️ <i>با مدل جایگزین <b>${escapeHtml(usedModel.shortLabel)}</b> انجام شد:</i>`
      : "";
    const langFa = ISO_LANGUAGES[targetLang]?.[1] || targetLang;

    const markup = buildTranslationMarkup({
      isGroup: isGroupChat(cb.message.chat),
      senderUserId: cb.from.id,
      retryId: cacheId,
      targetLang,
      mode,
      modelLabel: usedModel.shortLabel,
      langLabel: mode === "translate" ? langFa : "",
      copyText: res.text,
      showModelBadge: userRecord.show_model_badge !== 0,
    });

    await deliverLongHtml({
      token,
      chatId: cb.message.chat.id,
      threadId: cached.thread_id,
      replyToMessageId: cached.reply_to_msg_id,
      placeholderMessageId: targetMsgId,
      bodyText: res.text,
      asMarkdownHtml: mode === "chat",
      headerHtml,
      footerHtml: "",
      replyMarkup: markup,
    });
    return;
  }

  // Ensure base access for menu callbacks
  const baseAccess = await checkBaseAccess(db, env, settings, cb.from.id, cb.message?.chat);
  if (!baseAccess.allowed) {
    await answerCallback(token, cb.id, "🔒 دسترسی برای شما فعال نیست.", true);
    return;
  }

  const spawnNew = data.startsWith("sp:");
  const activeParts = spawnNew ? parts.slice(1) : parts;
  const activePrefix = activeParts[0];

  if (activePrefix === "nav") {
    const dest = activeParts[1];
    await updateUserFields(db, userRecord.user_id, { pending_action: null });
    if (dest === "mode") {
      const nextMode = activeParts[2] === "chat" ? "chat" : "translate";
      if (nextMode === "chat") {
        const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
        if (!chatPerm.allowed) {
          await answerCallback(token, cb.id, "🔒 بخش چت‌بات فعلاً برای شما فعال نیست.", true);
          return;
        }
      }
      await updateUserFields(db, userRecord.user_id, { mode: nextMode });
      userRecord.mode = nextMode;
      const p = await buildHomeDashboardPayload(db, env, settings, userRecord);
      await deliverPanelReply(token, cb, p.text, p.reply_markup, spawnNew);
      await answerCallback(token, cb.id, nextMode === "chat" ? "حالت چت‌بات فعال شد!" : "حالت مترجم فعال شد!");
      return;
    }
    if (dest === "home") {
      const p = await buildHomeDashboardPayload(db, env, settings, userRecord);
      await deliverPanelReply(token, cb, p.text, p.reply_markup, spawnNew);
      await answerCallback(token, cb.id);
      return;
    }
    if (dest === "help") {
      const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
      const audioPerm = await checkAudioFeatureAccess(db, env, settings, userRecord.user_id);
      const botUser = String(env?.BOT_USERNAME || BOT_USERNAME).trim();
      await deliverPanelReply(
        token,
        cb,
        getHelpHtml(isOwner(userRecord.user_id, env), chatPerm.allowed, botUser, audioPerm.allowed),
        {
          inline_keyboard: [
            [
              { text: "💬 چت‌ها", callback_data: "ch:menu" },
              { text: "⚙️ تنظیمات", callback_data: "st:menu" },
            ],
            [{ text: "🏠 خانه", callback_data: "nav:home" }],
          ],
        },
        spawnNew
      );
      await answerCallback(token, cb.id);
      return;
    }
  }

  if (activePrefix === "st") {
    await handleSettingsCallbacks(db, env, settings, userRecord, cb, activeParts, spawnNew);
  } else if (activePrefix === "gs") {
    await handleGroupSettingsCallbacks(db, env, settings, userRecord, cb, activeParts);
  } else if (activePrefix === "ch") {
    await handleChatCallbacks(db, env, settings, userRecord, cb, activeParts, spawnNew);
  } else if (activePrefix === "adm") {
    await handleAdminCallbacks(db, env, userRecord, cb, activeParts, spawnNew);
  }
}
