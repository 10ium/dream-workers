import { checkAudioFeatureAccess, resolveModelCredentials } from "../access.js";
import { executeAudioTranscription } from "../ai.js";
import { MODELS } from "../config.js";
import { createMiniAppJob, saveRetryCache } from "../db.js";
import { escapeHtml } from "../formatter.js";
import { callTelegram, deliverLongHtml, editHtmlMessage, sendHtmlMessage, sendTyping } from "../telegram.js";
import { buildCopyButton, extractThreadId, handleModelFailure, isGroupChat } from "./shared.js";

const MAX_TG_FILE_BYTES = 20 * 1024 * 1024;

/**
 * Extract voice, audio/music, video_note, video, or audio/video document metadata from a Telegram message.
 */
export function extractAudioMedia(msg) {
  if (!msg) return null;
  if (msg.voice) {
    return {
      kind: "voice",
      fileId: msg.voice.file_id,
      fileSize: msg.voice.file_size || 0,
      duration: msg.voice.duration || 0,
      mimeType: msg.voice.mime_type || "audio/ogg",
      title: "",
    };
  }
  if (msg.audio) {
    return {
      kind: "audio",
      fileId: msg.audio.file_id,
      fileSize: msg.audio.file_size || 0,
      duration: msg.audio.duration || 0,
      mimeType: msg.audio.mime_type || "audio/mpeg",
      title: msg.audio.title || msg.audio.file_name || "",
    };
  }
  if (msg.video_note) {
    return {
      kind: "video_note",
      fileId: msg.video_note.file_id,
      fileSize: msg.video_note.file_size || 0,
      duration: msg.video_note.duration || 0,
      mimeType: "video/mp4",
      title: "",
    };
  }
  if (msg.video) {
    return {
      kind: "video",
      fileId: msg.video.file_id,
      fileSize: msg.video.file_size || 0,
      duration: msg.video.duration || 0,
      mimeType: msg.video.mime_type || "video/mp4",
      title: msg.video.file_name || "",
    };
  }
  if (msg.document?.mime_type) {
    const mt = String(msg.document.mime_type).toLowerCase();
    if (mt.startsWith("audio/") || mt.startsWith("video/")) {
      return {
        kind: mt.startsWith("video/") ? "video" : "audio",
        fileId: msg.document.file_id,
        fileSize: msg.document.file_size || 0,
        duration: 0,
        mimeType: mt,
        title: msg.document.file_name || "",
      };
    }
  }
  return null;
}

export async function buildTinyAsrWebAppButton({ db, env, userRecord, chat, threadId, targetMsg, media }) {
  if (!media || isGroupChat(chat)) return null;
  if (media.kind === "video" || media.kind === "video_note") return null;
  const baseUrl = String(env?.PUBLIC_BASE_URL || "").replace(/\/+$/, "");
  if (!baseUrl.startsWith("https://")) return null;
  try {
    const jobId = await createMiniAppJob(db, {
      userId: userRecord.user_id,
      chatId: chat.id,
      threadId,
      replyToMsgId: targetMsg.message_id,
      fileId: media.fileId,
      fileSize: media.fileSize,
      duration: media.duration,
      mimeType: media.mimeType,
      mediaKind: media.kind,
    });
    return {
      text: "📱 تبدیل به متن",
      web_app: { url: `${baseUrl}/miniapp?job=${jobId}` },
    };
  } catch {
    return null;
  }
}

export async function handleAudioTranscription({
  db,
  env,
  settings,
  userRecord,
  msg,
  mediaMsg = null,
  modelOverride = null,
  targetLang = null,
  userNote = "",
}) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chat = msg.chat;
  const threadId = extractThreadId(msg);
  const inGroup = isGroupChat(chat);
  const targetMsg = mediaMsg || msg;
  const media = extractAudioMedia(targetMsg);

  if (!media) {
    await sendHtmlMessage(
      token,
      chat.id,
      "🎙 برای استخراج متن، روی یک <b>ویس، فایل صوتی/موزیک، یا ویدیومسیج</b> ریپلای بزن و <code>/text</code> (یا <code>/fa</code>) بفرست، یا فایل رو مستقیم برام بفرست.",
      { threadId, replyToMessageId: msg.message_id }
    );
    return;
  }

  const tinyCreds = await resolveModelCredentials(db, env, settings, userRecord, "tinyasr", "audio");
  const tinyAsrEnabled = tinyCreds.allowed;
  const tinyBtn =
    !inGroup && tinyAsrEnabled
      ? await buildTinyAsrWebAppButton({ db, env, userRecord, chat, threadId, targetMsg, media })
      : null;

  const selectedAudioModel =
    modelOverride && MODELS[modelOverride]?.supportsAudio
      ? modelOverride
      : userRecord.audio_model || settings.default_audio_model || "tinyasr";

  // When TinyASR is the active/requested model and we're in PV on voice/audio, serve it directly (zero API quota!)
  if (selectedAudioModel === "tinyasr" && tinyBtn) {
    await sendHtmlMessage(
      token,
      chat.id,
      "🎙 برای تبدیل رایگان و آفلاین این صوت به متن (مدل دوزبانه فارسی-انگلیسی روی دستگاه خودت، بدون نیاز به API) روی دکمه زیر بزن:",
      {
        threadId,
        replyToMessageId: targetMsg.message_id,
        replyMarkup: {
          inline_keyboard: [
            [tinyBtn],
            [{ text: "🎙 تغییر مدل صوت", callback_data: "sp:st:modelmenu:au" }],
          ],
        },
      }
    );
    return;
  }

  const audioPerm = await checkAudioFeatureAccess(db, env, settings, userRecord.user_id);
  if (!audioPerm.allowed) {
    if (tinyBtn) {
      await sendHtmlMessage(
        token,
        chat.id,
        "🎙 برای تبدیل رایگان و آفلاین این ویس به متن (بدون نیاز به API، روی دستگاه خودت) روی دکمه زیر بزن:",
        {
          threadId,
          replyToMessageId: targetMsg.message_id,
          replyMarkup: { inline_keyboard: [[tinyBtn]] },
        }
      );
      return;
    }
    await sendHtmlMessage(
      token,
      chat.id,
      "🔒 بخش <b>صوت‌نگار</b> (استخراج متن ویس، موزیک و ویدیومسیج) فعلاً برای شما فعال نیست.",
      { threadId, replyToMessageId: msg.message_id }
    );
    return;
  }

  if (media.fileSize > MAX_TG_FILE_BYTES) {
    const mb = (media.fileSize / (1024 * 1024)).toFixed(1);
    await sendHtmlMessage(
      token,
      chat.id,
      `⚠️ حجم این فایل (<b>${mb} MB</b>) از سقف مجاز ربات‌های تلگرام (<b>۲۰ مگابایت</b>) بیشتر است.`,
      { threadId, replyToMessageId: targetMsg.message_id }
    );
    return;
  }

  await sendTyping(token, chat.id, threadId);
  const kindFa =
    media.kind === "audio"
      ? "موزیک/فایل صوتی"
      : media.kind === "video_note" || media.kind === "video"
      ? "ویدیومسیج/ویدیو"
      : "ویس";
  const placeholder = await sendHtmlMessage(token, chat.id, `🎙 <i>در حال دریافت ${kindFa} و استخراج متن...</i>`, {
    threadId,
    replyToMessageId: targetMsg.message_id,
  });
  const placeholderId = placeholder?.result?.message_id || null;

  let audioBytes;
  try {
    const fileRes = await callTelegram(token, "getFile", { file_id: media.fileId });
    const filePath = fileRes?.result?.file_path;
    if (!fileRes?.ok || !filePath) {
      throw new Error(fileRes?.description || "Telegram getFile failed.");
    }
    const dlResp = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
    if (!dlResp.ok) {
      throw new Error(`Telegram file download HTTP ${dlResp.status}`);
    }
    audioBytes = await dlResp.arrayBuffer();
  } catch (err) {
    const errTxt = `❌ خطا در دریافت فایل از تلگرام: <code>${escapeHtml(err?.message || String(err))}</code>`;
    if (placeholderId) await editHtmlMessage(token, chat.id, placeholderId, errTxt);
    else await sendHtmlMessage(token, chat.id, errTxt, { threadId, replyToMessageId: targetMsg.message_id });
    return;
  }

  const aiResult = await executeAudioTranscription({
    db,
    env,
    settings,
    userRecord,
    requestedModelKey: modelOverride,
    audioBytes,
    mimeType: media.mimeType,
    mediaKind: media.kind,
    targetLang,
    userNote,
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
      replyToMessageId: targetMsg.message_id,
      aiResult,
      retryKind: "audio",
      textPayload: "",
    });
    return;
  }

  const usedModel = MODELS[aiResult.usedModelKey];
  let headerHtml = "";
  if (aiResult.fallbackFrom) {
    const origName = MODELS[aiResult.fallbackFrom]?.shortLabel || aiResult.fallbackFrom;
    headerHtml = `⚠️ <i>مدل ${escapeHtml(origName)} در دسترس نبود؛ با <b>${escapeHtml(usedModel.shortLabel)}</b> استخراج شد:</i>`;
  }

  const badgeParts = [];
  if (userRecord.show_model_badge !== 0) badgeParts.push(`🎙 ${usedModel.shortLabel}`);
  if (aiResult.elapsedSec) badgeParts.push(`⏱ ${aiResult.elapsedSec}s`);
  const modelBtnLabel = badgeParts.join(" • ");
  const copyBtn = buildCopyButton(aiResult.text);

  let markup;
  if (inGroup) {
    const row = [];
    if (copyBtn) row.push(copyBtn);
    row.push({ text: "🗑 حذف", callback_data: `del:${userRecord.user_id}` });
    markup = {
      inline_keyboard: [
        row,
        ...(modelBtnLabel ? [[{ text: modelBtnLabel, callback_data: "sp:st:menu" }]] : []),
      ],
    };
  } else {
    const retryId = await saveRetryCache(db, {
      userId: userRecord.user_id,
      chatId: chat.id,
      threadId,
      replyToMsgId: targetMsg.message_id,
      kind: "translate",
      targetLang: "fa",
      tone: userRecord.tone || "natural",
      textPayload: aiResult.text.slice(0, 8000),
    });
    const topRow = [];
    if (copyBtn) topRow.push(copyBtn);
    if (modelBtnLabel) topRow.push({ text: modelBtnLabel, callback_data: "sp:st:menu" });
    markup = {
      inline_keyboard: [
        ...(topRow.length ? [topRow] : []),
        [
          { text: "🇮🇷 ترجمه فارسی", callback_data: `qt:${retryId}:fa` },
          { text: "🇬🇧 ترجمه انگلیسی", callback_data: `qt:${retryId}:en` },
        ],
        ...(tinyBtn ? [[tinyBtn]] : []),
        [{ text: "🏠 خانه", callback_data: "sp:nav:home" }],
      ],
    };
  }

  await deliverLongHtml({
    token,
    chatId: chat.id,
    threadId,
    replyToMessageId: targetMsg.message_id,
    placeholderMessageId: placeholderId,
    bodyText: aiResult.text,
    asMarkdownHtml: false,
    headerHtml,
    footerHtml: "",
    replyMarkup: markup,
  });
}
