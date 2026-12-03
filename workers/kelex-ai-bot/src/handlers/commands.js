import {
  BOT_USERNAME,
  getLanguageInfo,
  ISO_LANGUAGES,
  MODELS,
  resolveModelAlias,
  resolveSmartTargetLang,
  resolveToneAlias,
  TONES,
} from "../config.js";
import { buildTranslationPrompt, executeWithFallback } from "../ai.js";
import { getOrCreateGroup, saveRetryCache } from "../db.js";
import { escapeHtml } from "../formatter.js";
import { deliverLongHtml, sendHtmlMessage, sendTyping } from "../telegram.js";
import { extractAudioMedia, handleAudioTranscription } from "./audio.js";
import {
  buildTranslationMarkup,
  extractMessageText,
  extractThreadId,
  handleModelFailure,
  isGroupChat,
} from "./shared.js";

/**
 * Parse translation slash command (/fa, /en, /auto, /to, or any /<iso2>) with optional model & tone modifiers.
 */
export function parseTranslateCommand(rawText, hasReply = false, botUsername = BOT_USERNAME) {
  const text = String(rawText || "").trim();
  if (!text.startsWith("/")) return null;

  const firstSpace = text.search(/\s/);
  const head = firstSpace === -1 ? text : text.slice(0, firstSpace);
  const rest = firstSpace === -1 ? "" : text.slice(firstSpace + 1).trim();

  // Strip @BotUsername if present
  const [cmdRaw, targetBot] = head.slice(1).split("@");
  const expectedBot = String(botUsername || BOT_USERNAME).toLowerCase();
  if (targetBot && targetBot.toLowerCase() !== expectedBot) {
    return null; // Command addressed to a different bot in the group
  }
  const cmd = cmdRaw.toLowerCase();

  let targetLang = null;
  let remaining = rest;

  if (cmd === "auto" || cmd === "t") {
    targetLang = "bi";
  } else if (cmd === "to") {
    const parts = remaining.split(/\s+/).filter(Boolean);
    const langCandidate = parts[0]?.toLowerCase();
    if (!langCandidate || (!ISO_LANGUAGES[langCandidate] && langCandidate !== "bi")) {
      return { kind: "to_usage" };
    }
    targetLang = langCandidate;
    remaining = parts.slice(1).join(" ");
  } else if (ISO_LANGUAGES[cmd]) {
    targetLang = cmd;
  } else {
    return null;
  }

  let modelOverride = null;
  let toneOverride = null;
  const tokens = remaining ? remaining.split(/\s+/).filter(Boolean) : [];
  let consumed = 0;

  // Consume optional model/tone modifiers safely without eating actual sentence words
  for (let i = 0; i < Math.min(tokens.length, 2); i++) {
    const tok = tokens[i];
    const mKey = resolveModelAlias(tok);
    const tKey = resolveToneAlias(tok);
    const hasMoreAfter = i + 1 < tokens.length;

    if (mKey && !modelOverride && (hasReply || hasMoreAfter)) {
      modelOverride = mKey;
      consumed++;
      continue;
    }
    if (tKey && !toneOverride && (hasReply || hasMoreAfter)) {
      toneOverride = tKey;
      consumed++;
      continue;
    }
    break;
  }

  const inlineText = tokens.slice(consumed).join(" ").trim();
  return {
    kind: "translate",
    targetLang,
    modelOverride,
    toneOverride,
    inlineText,
  };
}

/**
 * Execute translation for either a command or direct PV text and deliver formatted output.
 */
export async function executeTranslation({
  db,
  env,
  settings,
  userRecord,
  msg,
  sourceText,
  targetLangPref = null,
  sourceLangPref = null,
  modelOverride = null,
  toneOverride = null,
}) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chat = msg.chat;
  const threadId = extractThreadId(msg);
  const inGroup = isGroupChat(chat);
  const replyTargetId = msg.reply_to_message?.message_id || msg.message_id;

  let groupRecord = null;
  if (inGroup) {
    groupRecord = await getOrCreateGroup(db, chat, settings);
  }

  const preferredOut =
    targetLangPref || (inGroup ? groupRecord?.default_lang || "bi" : userRecord.output_lang || "bi");
  const targetLang = resolveSmartTargetLang(sourceText, preferredOut);
  const sourceLang = sourceLangPref || (inGroup ? "auto" : userRecord.input_lang || "auto");
  const requestedModel =
    modelOverride || (inGroup ? groupRecord?.default_model || "gemma" : userRecord.translate_model || "gemma");
  const toneKey = toneOverride || (inGroup ? groupRecord?.tone || "natural" : userRecord.tone || "natural");

  await sendTyping(token, chat.id, threadId);
  const langInfo = getLanguageInfo(targetLang);
  const placeholder = await sendHtmlMessage(
    token,
    chat.id,
    `⏳ در حال ترجمه به <b>${escapeHtml(langInfo?.fa || targetLang)}</b>...`,
    { threadId, replyToMessageId: replyTargetId }
  );
  const placeholderId = placeholder?.result?.message_id || null;

  const systemPrompt = buildTranslationPrompt(sourceLang, targetLang, toneKey);
  const aiResult = await executeWithFallback({
    db,
    env,
    settings,
    userRecord,
    requestedModelKey: requestedModel,
    mode: "translate",
    systemPrompt,
    messages: [{ role: "user", content: sourceText }],
    opts: {
      sourceLangCode: sourceLang,
      targetLangCode: targetLang,
      maxTokens: 4096,
    },
  });

  if (!aiResult.ok) {
    await handleModelFailure({
      db,
      env,
      settings,
      userRecord,
      chat,
      threadId,
      placeholderMsgId: placeholderId,
      replyToMessageId: replyTargetId,
      aiResult,
      retryKind: "translate",
      targetLang,
      tone: toneKey,
      textPayload: sourceText,
    });
    return;
  }

  const usedModel = MODELS[aiResult.usedModelKey];
  let headerHtml = "";
  if (aiResult.fallbackFrom) {
    const origName = MODELS[aiResult.fallbackFrom]?.shortLabel || aiResult.fallbackFrom;
    headerHtml = `⚠️ <i>مدل ${escapeHtml(origName)} در دسترس نبود؛ با <b>${escapeHtml(usedModel.shortLabel)}</b> ترجمه شد:</i>`;
  }

  let footerHtml = "";
  if (userRecord.show_model_badge !== 0) {
    const toneNote = toneKey !== "natural" && usedModel.supportsTone ? ` • ${TONES[toneKey]?.labelFa}` : "";
    footerHtml = `<i>🌐 ${escapeHtml(langInfo?.fa || targetLang)} • ✨ ${escapeHtml(usedModel.shortLabel)}${escapeHtml(toneNote)}</i>`;
  }

  let retryId = null;
  if (!inGroup) {
    retryId = await saveRetryCache(db, {
      userId: userRecord.user_id,
      chatId: chat.id,
      threadId,
      replyToMsgId: replyTargetId,
      kind: "translate",
      targetLang,
      tone: toneKey,
      textPayload: sourceText.slice(0, 8000),
    });
  }

  const markup = buildTranslationMarkup({
    isGroup: inGroup,
    senderUserId: userRecord.user_id,
    retryId,
    targetLang,
    mode: "translate",
  });

  await deliverLongHtml({
    token,
    chatId: chat.id,
    threadId,
    replyToMessageId: replyTargetId,
    placeholderMessageId: placeholderId,
    bodyText: aiResult.text,
    asMarkdownHtml: false,
    headerHtml,
    footerHtml,
    replyMarkup: markup,
  });
}

export async function handleTranslateCommandMessage(ctx) {
  const { db, env, settings, userRecord, msg, parsed } = ctx;
  const chatId = msg.chat.id;
  const threadId = extractThreadId(msg);

  if (parsed.kind === "to_usage") {
    await sendHtmlMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      "ℹ️ روش استفاده از <code>/to</code>:\nروی یک پیام ریپلای بزن و کد دوحرفی زبان رو بنویس، مثلاً:\n<code>/to de</code> (آلمانی)\n<code>/to ar qwen</code> (عربی با مدل Qwen)\nیا مستقیماً بزن: <code>/de</code>، <code>/fr</code>، <code>/tr</code>، <code>/ru</code>",
      { threadId, replyToMessageId: msg.message_id }
    );
    return;
  }

  const replyText = extractMessageText(msg.reply_to_message);
  const sourceText = replyText || parsed.inlineText;

  if (!sourceText) {
    const replyMedia = extractAudioMedia(msg.reply_to_message);
    if (replyMedia) {
      const audioModel = parsed.modelOverride && MODELS[parsed.modelOverride]?.supportsAudio ? parsed.modelOverride : null;
      await handleAudioTranscription({
        db,
        env,
        settings,
        userRecord,
        msg,
        mediaMsg: msg.reply_to_message,
        modelOverride: audioModel,
        targetLang: parsed.targetLang === "bi" ? "fa" : parsed.targetLang,
      });
      return;
    }
    await sendHtmlMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      "💡 برای ترجمه، یا روی پیام موردنظر <b>ریپلای</b> کن و دستور رو بفرست، یا متنت رو جلوی دستور بنویس.\nمثال: <code>/fa Hello world</code>",
      { threadId, replyToMessageId: msg.message_id }
    );
    return;
  }

  await executeTranslation({
    db,
    env,
    settings,
    userRecord,
    msg,
    sourceText,
    targetLangPref: parsed.targetLang,
    modelOverride: parsed.modelOverride,
    toneOverride: parsed.toneOverride,
  });
}
