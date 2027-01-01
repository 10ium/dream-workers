import { buildHtmlChunks } from "./formatter.js";

/**
 * Telegram Bot API client with 429 retry-after backoff, topic threading,
 * and safe multi-part message editing/sending.
 */

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callTelegram(token, method, payload = {}, attempt = 0) {
  const resp = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({ ok: false, description: `HTTP ${resp.status}` }));

  if (!data.ok && data.error_code === 429 && attempt < 2) {
    const retryAfter = Number(data.parameters?.retry_after || 2);
    await sleep(Math.min(retryAfter, 8) * 1000 + 300);
    return callTelegram(token, method, payload, attempt + 1);
  }
  return data;
}

export function buildThreadPayload(threadId) {
  return threadId ? { message_thread_id: threadId } : {};
}

export async function sendHtmlMessage(token, chatId, htmlText, opts = {}) {
  const payload = {
    chat_id: chatId,
    text: htmlText,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: opts.disablePreview !== false },
    ...buildThreadPayload(opts.threadId),
  };
  if (opts.replyToMessageId) {
    payload.reply_parameters = {
      message_id: opts.replyToMessageId,
      allow_sending_without_reply: true,
    };
  }
  if (opts.replyMarkup) {
    payload.reply_markup = opts.replyMarkup;
  }
  return callTelegram(token, "sendMessage", payload);
}

export async function editHtmlMessage(token, chatId, messageId, htmlText, opts = {}) {
  const payload = {
    chat_id: chatId,
    message_id: messageId,
    text: htmlText,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: opts.disablePreview !== false },
  };
  if (opts.replyMarkup) {
    payload.reply_markup = opts.replyMarkup;
  }
  const res = await callTelegram(token, "editMessageText", payload);
  if (!res.ok && String(res.description || "").includes("message is not modified")) {
    return { ok: true };
  }
  return res;
}

/**
 * Either edit a menu panel in-place or spawn a new panel message inside the same topic
 * when triggered from an AI response (keeping the AI response intact).
 */
export async function deliverPanelReply(token, cb, text, replyMarkup = undefined, spawnNew = false) {
  const chatId = cb.message.chat.id;
  if (spawnNew) {
    const tid = cb.message?.is_topic_message && cb.message?.message_thread_id ? cb.message.message_thread_id : null;
    return sendHtmlMessage(token, chatId, text, { threadId: tid, replyMarkup });
  }
  return editHtmlMessage(token, chatId, cb.message.message_id, text, { replyMarkup });
}

/**
 * Deliver potentially long content by editing an existing placeholder message for part 1
 * and sending subsequent parts cleanly in sequence with inline keyboard attached to the final part.
 */
export async function deliverLongHtml({
  token,
  chatId,
  threadId = null,
  replyToMessageId = null,
  placeholderMessageId = null,
  bodyText,
  asMarkdownHtml = false,
  headerHtml = "",
  footerHtml = "",
  replyMarkup = null,
}) {
  const chunks = buildHtmlChunks({
    bodyText,
    asMarkdownHtml,
    headerHtml,
    footerHtml,
  });

  let firstMsgId = placeholderMessageId;
  for (let i = 0; i < chunks.length; i++) {
    const isLast = i === chunks.length - 1;
    const markup = isLast ? replyMarkup : undefined;

    if (i === 0 && placeholderMessageId) {
      const editRes = await editHtmlMessage(token, chatId, placeholderMessageId, chunks[i], {
        replyMarkup: markup,
      });
      if (!editRes.ok) {
        const sent = await sendHtmlMessage(token, chatId, chunks[i], {
          threadId,
          replyToMessageId,
          replyMarkup: markup,
        });
        firstMsgId = sent?.result?.message_id || firstMsgId;
      }
    } else {
      const sent = await sendHtmlMessage(token, chatId, chunks[i], {
        threadId,
        replyToMessageId: i === 0 ? replyToMessageId : firstMsgId,
        replyMarkup: markup,
      });
      if (i === 0) firstMsgId = sent?.result?.message_id || null;
      if (!isLast) await sleep(350);
    }
  }
  return firstMsgId;
}

export async function sendTyping(token, chatId, threadId = null) {
  return callTelegram(token, "sendChatAction", {
    chat_id: chatId,
    action: "typing",
    ...buildThreadPayload(threadId),
  });
}

export async function sendLocationPin(token, chatId, lat, lon, opts = {}) {
  return callTelegram(token, "sendLocation", {
    chat_id: chatId,
    latitude: lat,
    longitude: lon,
    ...buildThreadPayload(opts.threadId),
    ...(opts.replyToMessageId
      ? { reply_parameters: { message_id: opts.replyToMessageId, allow_sending_without_reply: true } }
      : {}),
  });
}

export async function deleteMsgSafe(token, chatId, messageId) {
  if (!chatId || !messageId) return { ok: false };
  return callTelegram(token, "deleteMessage", { chat_id: chatId, message_id: messageId });
}

export async function answerCallback(token, callbackQueryId, text = "", showAlert = false) {
  return callTelegram(token, "answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text: text ? text.slice(0, 195) : undefined,
    show_alert: showAlert,
  });
}

export async function isGroupAdmin(token, chatId, userId) {
  const res = await callTelegram(token, "getChatMember", { chat_id: chatId, user_id: userId });
  if (!res.ok) return false;
  const st = res.result?.status;
  return st === "creator" || st === "administrator";
}

export async function createPrivateTopic(token, chatId, name, iconColor = 7322096) {
  return callTelegram(token, "createForumTopic", {
    chat_id: chatId,
    name: String(name || "گفتگو").slice(0, 128),
    icon_color: iconColor,
  });
}

export async function editPrivateTopic(token, chatId, threadId, name) {
  if (!threadId) return { ok: false };
  return callTelegram(token, "editForumTopic", {
    chat_id: chatId,
    message_thread_id: threadId,
    name: String(name || "گفتگو").slice(0, 128),
  });
}

export async function deletePrivateTopic(token, chatId, threadId) {
  if (!threadId) return { ok: false };
  return callTelegram(token, "deleteForumTopic", {
    chat_id: chatId,
    message_thread_id: threadId,
  });
}

export function isTopicDeletedError(res) {
  if (!res || res.ok) return false;
  const desc = String(res.description || "").toUpperCase();
  return (
    desc.includes("THREAD NOT FOUND") ||
    desc.includes("TOPIC_DELETED") ||
    desc.includes("TOPIC_ID_INVALID") ||
    desc.includes("TOPIC_NOT_FOUND") ||
    desc.includes("FORUM_TOPIC_NOT_FOUND")
  );
}
