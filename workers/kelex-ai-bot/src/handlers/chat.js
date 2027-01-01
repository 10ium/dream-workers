import { checkAudioFeatureAccess, checkChatFeatureAccess } from "../access.js";
import { buildChatSystemPrompt, executeWithFallback } from "../ai.js";
import { BOT_USERNAME, MODELS, resolveModelAlias } from "../config.js";
import {
  appendChatTurn,
  clearChatMessages,
  createChatSession,
  deleteChatSession,
  getOrCreateActiveSession,
  getRecentChatMessages,
  getSessionById,
  listChatSessions,
  renameChatSession,
  updateSessionSummary,
  updateUserFields,
} from "../db.js";
import { escapeHtml } from "../formatter.js";
import {
  answerCallback,
  createPrivateTopic,
  deletePrivateTopic,
  deliverLongHtml,
  deliverPanelReply,
  editHtmlMessage,
  editPrivateTopic,
  isTopicDeletedError,
  sendHtmlMessage,
  sendLocationPin,
  sendTyping,
} from "../telegram.js";
import { gatherSmartToolContext } from "../tools.js";
import { buildCopyButton, extractThreadId, handleModelFailure, isGroupChat } from "./shared.js";

/**
 * Kelex Workspaces & Chat Mode: unified named sessions (Translator or AI Chat),
 * bot-controlled Telegram Private Topics, multi-session memory, and smart live tools.
 */

export async function buildChatsMenuPayload(db, userRecord, botUsername = BOT_USERNAME) {
  const sessions = await listChatSessions(db, userRecord.user_id, 12);
  const activeId = userRecord.active_chat_id || sessions[0]?.id;

  let text = `💬 <b>مدیریت چت‌ها و فضاهای کاری (${sessions.length})</b>\n\n`;
  if (!sessions.length) {
    text += "هنوز هیچ چت اختصاصی نداری! روی <b>«➕ ساخت چت جدید»</b> بزن، نوعش (مترجم یا چت‌بات) و اسمش رو انتخاب کن تا برات ساخته بشه.";
  } else {
    text += "روی هر چت بزن تا واردش بشی یا نوع/اسمش رو مدیریت کنی:";
  }

  const rows = [];
  rows.push([{ text: "➕ چت جدید", callback_data: "ch:new" }]);

  for (const s of sessions) {
    const isActive = s.id === activeId;
    const typeIcon = s.session_type === "translate" ? "🌐" : s.session_type === "transcribe" ? "🎙" : "🤖";
    const check = isActive ? "✅ " : "";
    const countTxt = s.session_type === "chat" ? ` (${Math.floor((s.msg_count || 0) / 2)})` : "";
    const label = `${check}${typeIcon} ${s.title}${countTxt}`.slice(0, 30);
    if (s.thread_id && Number(s.thread_id) > 0) {
      rows.push([
        { text: `${label} ↗️`, url: `https://t.me/${botUsername}/${s.thread_id}` },
        { text: "✏️ تنظیم", callback_data: `ch:open:${s.id}` },
      ]);
    } else {
      rows.push([{ text: label, callback_data: `ch:open:${s.id}` }]);
    }
  }

  const hasAnyTopic = sessions.some((s) => s.thread_id && Number(s.thread_id) > 0);
  if (hasAnyTopic) {
    rows.push([{ text: "🧹 حذف تاپیک‌های پاک‌شده", callback_data: "ch:sync" }]);
  }
  rows.push([{ text: "🏠 خانه", callback_data: "nav:home" }]);

  return { text, reply_markup: { inline_keyboard: rows } };
}

function formatTopicTitle(session) {
  const icon = session.session_type === "translate" ? "🌐" : session.session_type === "transcribe" ? "🎙" : "🤖";
  return `${icon} ${session.title}`;
}

async function pruneDeletedTopics(db, token, chatId, userRecord, targetSession = null) {
  const sessions = targetSession
    ? [targetSession]
    : await listChatSessions(db, userRecord.user_id, 20);
  const toCheck = sessions.filter((s) => s && s.thread_id && Number(s.thread_id) > 0);
  if (!toCheck.length) return 0;

  const results = await Promise.all(
    toCheck.map(async (s) => {
      try {
        const res = await editPrivateTopic(token, chatId, s.thread_id, formatTopicTitle(s));
        return { session: s, deleted: isTopicDeletedError(res) };
      } catch {
        return { session: s, deleted: false };
      }
    })
  );

  const removed = results.filter((r) => r.deleted).map((r) => r.session);
  for (const s of removed) {
    await deleteChatSession(db, s.id, userRecord.user_id);
    if (userRecord.active_chat_id === s.id) {
      userRecord.active_chat_id = null;
      await updateUserFields(db, userRecord.user_id, { active_chat_id: null });
    }
  }
  return removed.length;
}

export function buildSingleChatPayload(userRecord, session, botUsername = BOT_USERNAME, chatAllowed = true, audioAllowed = true) {
  const isTranslate = session.session_type === "translate";
  const isTranscribe = session.session_type === "transcribe";
  const typeLabel = isTranslate ? "🌐 مترجم هوشمند" : isTranscribe ? "🎙 صوت‌نگار هوشمند" : "🤖 چت‌بات هوشمند";
  const hasTopic = session.thread_id && Number(session.thread_id) > 0;
  const isActive = userRecord.active_chat_id === session.id;

  const text =
    `💬 <b>مدیریت فضای «${escapeHtml(session.title)}»</b>\n\n` +
    `• نوع فضا: <b>${typeLabel}</b>\n` +
    (hasTopic ? `• وضعیت تاپیک: <b>🧵 دارای تاپیک اختصاصی در سایدبار</b>\n` : "") +
    (!isTranslate && !isTranscribe ? `• تعداد پیام‌های حافظه: <b>${Math.floor((session.msg_count || 0) / 2)}</b>\n` : "") +
    `• پیش‌فرض صفحه اصلی: <b>${isActive ? "✅ فعال" : "غیرفعال"}</b>`;

  const rows = [];
  if (hasTopic) {
    rows.push([{ text: `🚀 ورود به تاپیک`, url: `https://t.me/${botUsername}/${session.thread_id}` }]);
  }
  const activeBtn = {
    text: isActive ? "✅ پیش‌فرض خانه" : "📌 پیش‌فرض خانه",
    callback_data: `ch:use:${session.id}`,
  };
  let nextTypeBtn = null;
  if (isTranslate) {
    if (chatAllowed) nextTypeBtn = { text: "🤖 تبدیل به چت‌بات", callback_data: `ch:type:${session.id}` };
    else if (audioAllowed) nextTypeBtn = { text: "🎙 تبدیل به صوت‌نگار", callback_data: `ch:type:${session.id}` };
  } else if (!isTranscribe) {
    nextTypeBtn = audioAllowed
      ? { text: "🎙 تبدیل به صوت‌نگار", callback_data: `ch:type:${session.id}` }
      : { text: "🌐 تبدیل به مترجم", callback_data: `ch:type:${session.id}` };
  } else {
    nextTypeBtn = { text: "🌐 تبدیل به مترجم", callback_data: `ch:type:${session.id}` };
  }
  rows.push(nextTypeBtn ? [activeBtn, nextTypeBtn] : [activeBtn]);
  rows.push([
    { text: "✏️ تغییر نام", callback_data: `ch:ren:${session.id}` },
    ...(!isTranslate && !isTranscribe ? [{ text: "🧹 پاکسازی", callback_data: `ch:clr:${session.id}` }] : []),
  ]);
  rows.push([{ text: "🗑 حذف", callback_data: `ch:del:${session.id}` }]);
  rows.push([
    { text: "🔙 چت‌ها", callback_data: "ch:menu" },
    { text: "🏠 خانه", callback_data: "nav:home" },
  ]);

  return { text, reply_markup: { inline_keyboard: rows } };
}

export function buildNewChatTypePayload(chatAllowed = true, audioAllowed = true) {
  if (!chatAllowed && !audioAllowed) {
    return buildNewChatPromptPayload("translate");
  }
  const typeRows = [
    [
      { text: "🌐 مترجم", callback_data: "ch:picktype:translate" },
      ...(chatAllowed ? [{ text: "🤖 چت‌بات", callback_data: "ch:picktype:chat" }] : []),
    ],
  ];
  if (audioAllowed) {
    typeRows.push([{ text: "🎙 صوت‌نگار", callback_data: "ch:picktype:transcribe" }]);
  }
  typeRows.push([
    { text: "🔙 چت‌ها", callback_data: "ch:menu" },
    { text: "🏠 خانه", callback_data: "nav:home" },
  ]);
  return {
    text: "🆕 <b>ساخت چت / تاپیک جدید</b>\n\nاول انتخاب کن این فضای جدید چه کاری انجام بده؟",
    reply_markup: { inline_keyboard: typeRows },
  };
}

export function buildNewChatPromptPayload(sessionType = "chat") {
  const stype = sessionType === "translate" || sessionType === "transcribe" ? sessionType : "chat";
  const label = stype === "translate" ? "مترجم" : stype === "transcribe" ? "صوت‌نگار" : "چت‌بات";
  const example = stype === "translate" ? "ترجمه مقالات" : stype === "transcribe" ? "متن ویس و موزیک" : "برنامه‌نویسی";
  return {
    text:
      `✏️ <b>نام‌گذاری فضای ${label}</b>\n\n` +
      `اسم دلخواه این چت رو تایپ کن و بفرست (همین اسم به عنوان یک تاپیک اختصاصی هم در سایدبار ساخته می‌شه):\n` +
      `مثال: <code>${example}</code>`,
    reply_markup: {
      inline_keyboard: [
        [{ text: "🎲 اسم خودکار", callback_data: `ch:newauto:${stype}` }],
        [
          { text: "🔙 تغییر نوع", callback_data: "ch:new" },
          { text: "🏠 خانه", callback_data: "nav:home" },
        ],
      ],
    },
  };
}

/**
 * Create a new named workspace in D1 AND spawn a matching Telegram Private Topic.
 */
export async function createWorkspaceSession({ db, env, userRecord, chatId, title, sessionType = "chat" }) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const botUsername = String(env?.BOT_USERNAME || BOT_USERNAME).trim();
  const stype = sessionType === "translate" || sessionType === "transcribe" ? sessionType : "chat";
  const icon = stype === "translate" ? "🌐" : stype === "transcribe" ? "🎙" : "🤖";
  const color = stype === "translate" ? 7322096 : stype === "transcribe" ? 9367192 : 16766590;
  const cleanTitle = String(title || "گفتگو").replace(/\s+/g, " ").trim().slice(0, 48);

  let createdThreadId = 0;
  try {
    const topicRes = await createPrivateTopic(token, chatId, `${icon} ${cleanTitle}`, color);
    if (topicRes?.ok && topicRes.result?.message_thread_id) {
      createdThreadId = topicRes.result.message_thread_id;
    }
  } catch {
    createdThreadId = 0;
  }

  const session = await createChatSession(db, userRecord.user_id, cleanTitle, createdThreadId, stype);
  userRecord.active_chat_id = session.id;
  userRecord.mode = stype;

  if (createdThreadId > 0) {
    const insideMsg =
      stype === "translate"
        ? `✅ فضای <b>🌐 مترجم «${escapeHtml(cleanTitle)}»</b> آماده است!\nهر پیامی داخل این تاپیک بفرستی خودکار ترجمه می‌شه.`
        : stype === "transcribe"
        ? `✅ فضای <b>🎙 صوت‌نگار «${escapeHtml(cleanTitle)}»</b> آماده است!\nهر ویس، فایل صوتی/موزیک یا ویدیومسیجی اینجا بفرستی متنش رو استخراج می‌کنم.`
        : `✅ فضای <b>🤖 چت‌بات «${escapeHtml(cleanTitle)}»</b> آماده است!\nهر سوالی اینجا بپرسی با حافظه مستقل همین تاپیک و ابزارهای زنده جواب می‌گیری.`;
    await sendHtmlMessage(token, chatId, insideMsg, {
      threadId: createdThreadId,
      replyMarkup: {
        inline_keyboard: [
          [
            { text: "⚙️ تنظیمات", callback_data: "st:menu" },
            { text: "🏠 منوی اصلی", callback_data: "nav:home" },
          ],
        ],
      },
    });
  }

  return { session, threadId: createdThreadId, botUsername };
}

export async function handleChatPrompt({
  db,
  env,
  settings,
  userRecord,
  msg,
  promptText,
  modelOverride = null,
}) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chat = msg.chat;
  const threadId = extractThreadId(msg);
  const inGroup = isGroupChat(chat);

  const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
  if (!chatPerm.allowed) {
    await sendHtmlMessage(
      token,
      chat.id,
      "🔒 بخش چت با هوش مصنوعی فعلاً فقط برای کاربران مجاز فعال است. فعلاً می‌توانی از بخش ترجمه استفاده کنی!",
      { threadId, replyToMessageId: msg.message_id }
    );
    return;
  }

  // Allow optional model override as first word in /ask <model> <question>
  let finalPrompt = String(promptText || "").trim();
  let chosenModel = modelOverride;
  if (!chosenModel && finalPrompt) {
    const firstSpace = finalPrompt.search(/\s/);
    if (firstSpace !== -1) {
      const candidate = resolveModelAlias(finalPrompt.slice(0, firstSpace));
      if (candidate && MODELS[candidate]?.supportsChat) {
        chosenModel = candidate;
        finalPrompt = finalPrompt.slice(firstSpace + 1).trim();
      }
    }
  }

  if (!finalPrompt) {
    await sendHtmlMessage(
      token,
      chat.id,
      "💡 سوالت رو بعد از دستور بنویس! مثال:\n<code>/ask هوای تهران امروز چطوره؟</code>",
      { threadId, replyToMessageId: msg.message_id }
    );
    return;
  }

  const requestedModel = chosenModel || userRecord.chat_model || settings.default_chat_model || "gemma";

  await sendTyping(token, chat.id, threadId);
  const placeholder = await sendHtmlMessage(token, chat.id, "⏳ <i>در حال بررسی و نوشتن پاسخ...</i>", {
    threadId,
    replyToMessageId: msg.message_id,
  });
  const placeholderId = placeholder?.result?.message_id || null;

  // Gather smart zero-key live tools ONLY if needed
  const { contextBlock, locationPin, usedTools } = await gatherSmartToolContext(
    finalPrompt,
    userRecord.chat_tools !== 0
  );

  // Load session & memory (in groups, scoped to group+thread via user_id=group:<chatId>; in PV, scoped to user/topic)
  let session = null;
  let historyMessages = [];
  const memoryEnabled = userRecord.chat_memory !== 0;

  if (memoryEnabled) {
    const scopeUserId = inGroup ? `group:${chat.id}` : userRecord.user_id;
    const scopeThreadId = threadId || 0;
    const explicitSession = !inGroup && scopeThreadId === 0 ? userRecord.active_chat_id : null;
    session = await getOrCreateActiveSession(db, scopeUserId, scopeThreadId, explicitSession, "chat");
    if (!inGroup && session && userRecord.active_chat_id !== session.id) {
      await updateUserFields(db, userRecord.user_id, { active_chat_id: session.id });
      userRecord.active_chat_id = session.id;
    }
    historyMessages = await getRecentChatMessages(db, session.id, 14);
  }

  const firstName = String(userRecord.first_name || "").trim();
  const username = String(userRecord.username || "").trim();
  const identityNote =
    firstName || username
      ? `[اطلاعات کاربر در شروع این گفتگو: نام=${firstName || "-"}${username ? ` | یوزرنیم=@${username}` : ""}]`
      : "";
  const isFirstTurn =
    !inGroup && identityNote && (!memoryEnabled || ((session?.msg_count || 0) === 0 && historyMessages.length === 0));
  const userContentForAi = isFirstTurn ? `${identityNote}\n\n${finalPrompt}` : finalPrompt;

  const systemPrompt = buildChatSystemPrompt(contextBlock, session?.summary || "");
  const conversation = [
    ...historyMessages.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: userContentForAi },
  ];

  const aiResult = await executeWithFallback({
    db,
    env,
    settings,
    userRecord,
    requestedModelKey: requestedModel,
    mode: "chat",
    systemPrompt,
    messages: conversation,
    opts: { maxTokens: 4096 },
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
      replyToMessageId: msg.message_id,
      aiResult,
      retryKind: "chat",
      textPayload: finalPrompt,
    });
    return;
  }

  if (session) {
    const isFresh = (session.msg_count || 0) === 0 && /^(گفتگوی اول|گفتگوی جدید)$/.test(session.title);
    const autoTitle = isFresh ? finalPrompt.replace(/\s+/g, " ").slice(0, 42) : null;
    await appendChatTurn(db, session.id, userContentForAi, aiResult.text, autoTitle);

    // Compact early at msg_count=12 so Turn 1 (with user identity) stays preserved before 14-msg window slides
    if ((session.msg_count || 0) === 12 || ((session.msg_count || 0) >= 20 && (session.msg_count || 0) % 10 === 0)) {
      const compactSnippet = conversation
        .slice(0, 8)
        .map((m) => `${m.role === "user" ? "U" : "A"}: ${m.content.slice(0, 140)}`)
        .join(" | ");
      await updateSessionSummary(
        db,
        session.id,
        `${session.summary ? session.summary.slice(0, 700) + " | " : ""}${compactSnippet}`.slice(0, 1400)
      );
    }
  }

  const usedModel = MODELS[aiResult.usedModelKey];
  let headerHtml = "";
  if (aiResult.fallbackFrom) {
    const origName = MODELS[aiResult.fallbackFrom]?.shortLabel || aiResult.fallbackFrom;
    headerHtml = `⚠️ <i>مدل ${escapeHtml(origName)} در دسترس نبود؛ پاسخ با <b>${escapeHtml(usedModel.shortLabel)}</b>:</i>`;
  }

  const badgeParts = [];
  if (usedTools.length > 0) badgeParts.push(`🔎 ${usedTools.join("، ")}`);
  if (userRecord.show_model_badge !== 0) badgeParts.push(`🤖 ${usedModel.shortLabel}`);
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
    const topRow = [];
    if (copyBtn) topRow.push(copyBtn);
    if (modelBtnLabel) topRow.push({ text: modelBtnLabel, callback_data: "sp:st:menu" });
    markup = {
      inline_keyboard: [
        ...(topRow.length ? [topRow] : []),
        [
          { text: "💬 چت‌ها", callback_data: "sp:ch:menu" },
          ...(topRow.length ? [] : [{ text: "⚙️ تنظیمات", callback_data: "sp:st:menu" }]),
          { text: "🏠 خانه", callback_data: "sp:nav:home" },
        ],
      ],
    };
  }

  const deliveredId = await deliverLongHtml({
    token,
    chatId: chat.id,
    threadId,
    replyToMessageId: msg.message_id,
    placeholderMessageId: placeholderId,
    bodyText: aiResult.text,
    asMarkdownHtml: true,
    headerHtml,
    footerHtml: "",
    replyMarkup: markup,
  });

  if (locationPin) {
    await sendLocationPin(token, chat.id, locationPin.lat, locationPin.lon, {
      threadId,
      replyToMessageId: deliveredId || msg.message_id,
    });
  }
}

export async function handleChatCallbacks(db, env, settings, userRecord, cb, parts, spawnNew = false) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const botUsername = String(env?.BOT_USERNAME || BOT_USERNAME).trim();
  const action = parts[1];
  const chatId = cb.message.chat.id;
  const msgId = cb.message.message_id;

  if (action === "menu") {
    await updateUserFields(db, userRecord.user_id, { pending_action: null });
    const payload = await buildChatsMenuPayload(db, userRecord, botUsername);
    await Promise.all([
      deliverPanelReply(token, cb, payload.text, payload.reply_markup, spawnNew),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (action === "sync") {
    const removedCount = await pruneDeletedTopics(db, token, chatId, userRecord);
    const payload = await buildChatsMenuPayload(db, userRecord, botUsername);
    const toast =
      removedCount > 0
        ? `🧹 ${removedCount} تاپیک حذف‌شده از لیست پاک شد!`
        : "✅ همه تاپیک‌ها سالم هستند.";
    await Promise.all([
      editHtmlMessage(token, chatId, msgId, payload.text, { replyMarkup: payload.reply_markup }),
      answerCallback(token, cb.id, toast),
    ]);
    return;
  }

  if (action === "open") {
    const sid = Number(parts[2]);
    await updateUserFields(db, userRecord.user_id, { pending_action: null });
    const sess = await getSessionById(db, sid, userRecord.user_id);
    if (!sess) {
      await answerCallback(token, cb.id, "این چت دیگر وجود ندارد.", true);
      return;
    }
    if (sess.thread_id && Number(sess.thread_id) > 0) {
      const removed = await pruneDeletedTopics(db, token, chatId, userRecord, sess);
      if (removed > 0) {
        const refreshed = await buildChatsMenuPayload(db, userRecord, botUsername);
        await Promise.all([
          editHtmlMessage(token, chatId, msgId, refreshed.text, { replyMarkup: refreshed.reply_markup }),
          answerCallback(token, cb.id, "🧹 این تاپیک دستی حذف شده بود؛ از لیست پاک شد!"),
        ]);
        return;
      }
    }
    const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
    const audioPerm = await checkAudioFeatureAccess(db, env, settings, userRecord.user_id);
    const payload = buildSingleChatPayload(userRecord, sess, botUsername, chatPerm.allowed, audioPerm.allowed);
    await Promise.all([
      deliverPanelReply(token, cb, payload.text, payload.reply_markup, spawnNew),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (action === "new") {
    const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
    const audioPerm = await checkAudioFeatureAccess(db, env, settings, userRecord.user_id);
    if (!chatPerm.allowed && !audioPerm.allowed) {
      await updateUserFields(db, userRecord.user_id, { pending_action: "create_chat_named:translate" });
    } else {
      await updateUserFields(db, userRecord.user_id, { pending_action: null });
    }
    const p = buildNewChatTypePayload(chatPerm.allowed, audioPerm.allowed);
    await deliverPanelReply(token, cb, p.text, p.reply_markup, spawnNew);
    await answerCallback(token, cb.id);
    return;
  }

  if (action === "picktype") {
    const stype = parts[2] === "translate" || parts[2] === "transcribe" ? parts[2] : "chat";
    if (stype === "chat") {
      const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
      if (!chatPerm.allowed) {
        await answerCallback(token, cb.id, "🔒 بخش چت‌بات فعلاً برای شما فعال نیست.", true);
        return;
      }
    }
    if (stype === "transcribe") {
      const audioPerm = await checkAudioFeatureAccess(db, env, settings, userRecord.user_id);
      if (!audioPerm.allowed) {
        await answerCallback(token, cb.id, "🔒 بخش صوت‌نگار فعلاً برای شما فعال نیست.", true);
        return;
      }
    }
    await updateUserFields(db, userRecord.user_id, { pending_action: `create_chat_named:${stype}` });
    const p = buildNewChatPromptPayload(stype);
    await deliverPanelReply(token, cb, p.text, p.reply_markup, spawnNew);
    await answerCallback(token, cb.id);
    return;
  }

  if (action === "newauto") {
    const stype = parts[2] === "translate" || parts[2] === "transcribe" ? parts[2] : "chat";
    const existing = await listChatSessions(db, userRecord.user_id, 50);
    const autoName =
      stype === "translate"
        ? `مترجم ${existing.length + 1}`
        : stype === "transcribe"
        ? `صوت‌نگار ${existing.length + 1}`
        : `گفتگوی ${existing.length + 1}`;
    await updateUserFields(db, userRecord.user_id, { pending_action: null });
    const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
    const audioPerm = await checkAudioFeatureAccess(db, env, settings, userRecord.user_id);
    const { session, threadId } = await createWorkspaceSession({
      db,
      env,
      userRecord,
      chatId,
      title: autoName,
      sessionType: stype,
    });
    const payload = buildSingleChatPayload(userRecord, session, botUsername, chatPerm.allowed, audioPerm.allowed);
    const note = threadId > 0
      ? `✅ تاپیک جدید <b>«${escapeHtml(autoName)}»</b> ساخته شد! دکمه زیر رو بزن تا واردش بشی:\n\n`
      : `✅ فضای <b>«${escapeHtml(autoName)}»</b> ساخته و فعال شد!\n\n`;
    await deliverPanelReply(token, cb, `${note}${payload.text}`, payload.reply_markup, spawnNew);
    await answerCallback(token, cb.id, "ساخته شد!");
    return;
  }

  if (action === "use") {
    const sid = Number(parts[2]);
    const sess = await getSessionById(db, sid, userRecord.user_id);
    const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
    const audioPerm = await checkAudioFeatureAccess(db, env, settings, userRecord.user_id);
    const nextMode = sess?.session_type || "chat";
    const alreadyActive = userRecord.active_chat_id === sid && userRecord.mode === nextMode;
    if (!alreadyActive) {
      await updateUserFields(db, userRecord.user_id, { mode: nextMode, active_chat_id: sid, pending_action: null });
      userRecord.active_chat_id = sid;
      userRecord.mode = nextMode;
    }
    const payload = sess
      ? buildSingleChatPayload(userRecord, sess, botUsername, chatPerm.allowed, audioPerm.allowed)
      : await buildChatsMenuPayload(db, userRecord, botUsername);
    await editHtmlMessage(token, chatId, msgId, payload.text, { replyMarkup: payload.reply_markup });
    await answerCallback(token, cb.id, alreadyActive ? "هم‌اکنون پیش‌فرض صفحه اصلی است!" : "در صفحه اصلی فعال شد!");
    return;
  }

  if (action === "type") {
    const sid = Number(parts[2]);
    const sess = await getSessionById(db, sid, userRecord.user_id);
    if (!sess) return;
    const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
    const audioPerm = await checkAudioFeatureAccess(db, env, settings, userRecord.user_id);
    let nextType = "translate";
    if (sess.session_type === "translate") {
      nextType = chatPerm.allowed ? "chat" : audioPerm.allowed ? "transcribe" : "translate";
    } else if (sess.session_type === "chat") {
      nextType = audioPerm.allowed ? "transcribe" : "translate";
    } else {
      nextType = "translate";
    }
    await db.prepare("UPDATE chat_sessions SET session_type = ? WHERE id = ? AND user_id = ?").bind(nextType, sid, String(userRecord.user_id)).run();
    sess.session_type = nextType;
    if (sess.thread_id) {
      const icon = nextType === "translate" ? "🌐" : nextType === "transcribe" ? "🎙" : "🤖";
      await editPrivateTopic(token, chatId, sess.thread_id, `${icon} ${sess.title}`).catch(() => {});
    }
    if (userRecord.active_chat_id === sid) {
      await updateUserFields(db, userRecord.user_id, { mode: nextType });
    }
    const payload = buildSingleChatPayload(userRecord, sess, botUsername, chatPerm.allowed, audioPerm.allowed);
    await editHtmlMessage(token, chatId, msgId, payload.text, { replyMarkup: payload.reply_markup });
    const toast =
      nextType === "translate"
        ? "تغییر به مترجم!"
        : nextType === "transcribe"
        ? "تغییر به صوت‌نگار!"
        : "تغییر به چت‌بات!";
    await answerCallback(token, cb.id, toast);
    return;
  }

  if (action === "ren") {
    const sid = Number(parts[2]);
    await updateUserFields(db, userRecord.user_id, { pending_action: `rename_chat:${sid}` });
    await editHtmlMessage(token, chatId, msgId, "✏️ اسم جدید این چت رو بنویس و بفرست:", {
      replyMarkup: {
        inline_keyboard: [
          [
            { text: "🔙 برگشت به چت", callback_data: `ch:open:${sid}` },
            { text: "🏠 منوی اصلی", callback_data: "nav:home" },
          ],
        ],
      },
    });
    await answerCallback(token, cb.id);
    return;
  }

  if (action === "clr") {
    const sid = Number(parts[2]);
    await clearChatMessages(db, sid);
    const sess = await getSessionById(db, sid, userRecord.user_id);
    const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
    const payload = sess
      ? buildSingleChatPayload(userRecord, sess, botUsername, chatPerm.allowed)
      : await buildChatsMenuPayload(db, userRecord, botUsername);
    await editHtmlMessage(token, chatId, msgId, payload.text, { replyMarkup: payload.reply_markup });
    await answerCallback(token, cb.id, "حافظه این چت پاک شد.");
    return;
  }

  if (action === "del") {
    const sid = Number(parts[2]);
    const sess = await getSessionById(db, sid, userRecord.user_id);
    if (sess?.thread_id) {
      await deletePrivateTopic(token, chatId, sess.thread_id).catch(() => {});
    }
    await deleteChatSession(db, sid, userRecord.user_id);
    const remaining = await listChatSessions(db, userRecord.user_id, 1);
    const nextId = remaining[0]?.id || null;
    await updateUserFields(db, userRecord.user_id, { active_chat_id: nextId });
    userRecord.active_chat_id = nextId;
    const payload = await buildChatsMenuPayload(db, userRecord, botUsername);
    await editHtmlMessage(token, chatId, msgId, payload.text, { replyMarkup: payload.reply_markup });
    await answerCallback(token, cb.id, "چت حذف شد.");
  }
}
