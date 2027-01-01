import { checkAudioFeatureAccess, checkBaseAccess, checkChatFeatureAccess, isOwner } from "./access.js";
import { buildChatSystemPrompt, buildTranslationPrompt, executeWithFallback } from "./ai.js";
import { BOT_NAME, BOT_USERNAME, MODELS, resolveModelAlias } from "./config.js";
import { decryptSecret, encryptSecret, redactSecrets, timingSafeEqualStr } from "./crypto.js";
import {
  addAccessEntry,
  ensureDatabaseSchema,
  getAllSettings,
  getOrCreateGroup,
  getOrCreateUser,
  getSessionById,
  getSessionByThread,
  markUpdateProcessed,
  renameChatSession,
  updateUserFields,
} from "./db.js";
import { buildHtmlChunks, escapeHtml } from "./formatter.js";
import { buildAdminHomePayload, handleAdminPendingInput } from "./handlers/admin.js";
import { extractAudioMedia, handleAudioTranscription } from "./handlers/audio.js";
import {
  buildChatsMenuPayload,
  buildNewChatTypePayload,
  buildSingleChatPayload,
  createWorkspaceSession,
  handleChatPrompt,
} from "./handlers/chat.js";
import { executeTranslation, handleTranslateCommandMessage, parseTranslateCommand } from "./handlers/commands.js";
import { handleCallbackQuery, handleInlineQuery } from "./handlers/inline.js";
import { handleMiniAppRequest } from "./handlers/miniapp.js";
import { buildGroupSettingsPayload, buildSettingsMainPayload, handlePendingUserInput } from "./handlers/settings.js";
import {
  buildHomeDashboardPayload,
  buildMainReplyKeyboard,
  extractMessageText,
  extractThreadId,
  getHelpHtml,
  isGroupChat,
  notifyOwnerAboutNewGroup,
} from "./handlers/shared.js";
import { callTelegram, editPrivateTopic, isGroupAdmin, sendHtmlMessage } from "./telegram.js";
import { gatherSmartToolContext } from "./tools.js";

/**
 * Kelex (@KelexAibot) Cloudflare Worker Entrypoint.
 */

function getBotUsername(env) {
  return String(env?.BOT_USERNAME || BOT_USERNAME).trim();
}

function getBotId(env) {
  return String(env?.TELEGRAM_BOT_TOKEN || "").split(":")[0] || "";
}

const BOTTOM_MENU_COMMANDS = {
  "🌐 مترجم": "translate",
  "🤖 چت‌بات": "chat",
  "💬 چت‌ها": "chats",
  "💬 فضاها": "chats",
  "💬 چت‌های من": "chats",
  "💬 فضاهای ترجمه": "chats",
  "➕ چت جدید": "newchat",
  "⚙️ تنظیمات": "settings",
  "🏠 خانه": "start",
  "🏠 منوی اصلی": "start",
  "📖 راهنما": "help",
  "👑 تنظیمات ادمین": "admin",
  "👑 پنل ادمین": "admin",
  "👑 مدیریت": "admin",
};

function stripCommandBotSuffix(text, botUsername = BOT_USERNAME) {
  const trimmed = text.trim();
  if (trimmed in BOTTOM_MENU_COMMANDS) {
    return BOTTOM_MENU_COMMANDS[trimmed];
  }
  const head = trimmed.split(/\s+/)[0] || "";
  if (!head.startsWith("/")) return "";
  const [cmd, targetBot] = head.slice(1).split("@");
  if (targetBot && targetBot.toLowerCase() !== botUsername.toLowerCase()) {
    return "";
  }
  return cmd.toLowerCase();
}

async function handleMessage(db, env, msg) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const from = msg.from;
  if (!from || from.is_bot) return;

  const chat = msg.chat;
  const threadId = extractThreadId(msg);
  const inGroup = isGroupChat(chat);
  const settings = await getAllSettings(db);
  const userRecord = await getOrCreateUser(db, from, settings);
  const owner = isOwner(from.id, env);

  const botUsername = getBotUsername(env);
  const botId = getBotId(env);

  // Handle Owner-only group management shortcuts directly inside groups
  const rawText = extractMessageText(msg);
  const cmd = stripCommandBotSuffix(rawText, botUsername);

  if (owner && inGroup) {
    if (cmd === "allowgroup") {
      await addAccessEntry(db, "group", chat.id, "allow", chat.title || "", from.id);
      await sendHtmlMessage(token, chat.id, "✅ این گروه به لیست گروه‌های مجاز اضافه شد.", {
        threadId,
        replyToMessageId: msg.message_id,
      });
      return;
    }
    if (cmd === "blockgroup") {
      await addAccessEntry(db, "group", chat.id, "block", chat.title || "", from.id);
      await sendHtmlMessage(token, chat.id, "🚫 این گروه مسدود شد.", {
        threadId,
        replyToMessageId: msg.message_id,
      });
      return;
    }
    if (cmd === "allow" && msg.reply_to_message?.from) {
      const tu = msg.reply_to_message.from;
      const lbl = tu.first_name || tu.username || "";
      await addAccessEntry(db, "user", tu.id, "allow", lbl, from.id);
      await sendHtmlMessage(token, chat.id, `✅ کاربر <b>${escapeHtml(lbl || String(tu.id))}</b> به لیست مجاز اضافه شد.`, {
        threadId,
        replyToMessageId: msg.message_id,
      });
      return;
    }
    if (cmd === "block" && msg.reply_to_message?.from) {
      const tu = msg.reply_to_message.from;
      const lbl = tu.first_name || tu.username || "";
      await addAccessEntry(db, "user", tu.id, "block", lbl, from.id);
      await sendHtmlMessage(token, chat.id, `🚫 کاربر <b>${escapeHtml(lbl || String(tu.id))}</b> مسدود شد.`, {
        threadId,
        replyToMessageId: msg.message_id,
      });
      return;
    }
  }

  // Check 4-layer base access (Owner -> Group -> User)
  const access = await checkBaseAccess(db, env, settings, from.id, chat);
  if (!access.allowed) {
    // In groups, stay silent if unauthorized so we don't spam unauthorized chats; in PV notify politely
    if (!inGroup) {
      await sendHtmlMessage(
        token,
        chat.id,
        `🔒 دسترسی شما فعلاً باز نیست.\nآیدی عددی شما: <code>${from.id}</code>\nدر صورت نیاز این آیدی را برای مالک ربات بفرست.`
      );
    }
    return;
  }

  if (inGroup) {
    await getOrCreateGroup(db, chat, settings);
  }

  // Handle pending interactive inputs in PV, EXCEPT when user sends a command or bottom menu button (escapes cleanly)
  const isEscapeCmd = Boolean(cmd && cmd !== "cancel") || rawText.startsWith("/");
  if (!inGroup && userRecord.pending_action) {
    if (isEscapeCmd && cmd !== "cancel") {
      await updateUserFields(db, userRecord.user_id, { pending_action: null });
      userRecord.pending_action = null;
    } else {
      if (owner && (await handleAdminPendingInput(db, env, userRecord, msg))) return;
      if (userRecord.pending_action === "create_chat_named" || userRecord.pending_action.startsWith("create_chat_named:")) {
        if (rawText === "/cancel") {
          await updateUserFields(db, userRecord.user_id, { pending_action: null });
          const p = await buildChatsMenuPayload(db, userRecord, botUsername);
          await sendHtmlMessage(token, chat.id, p.text, { threadId, replyMarkup: p.reply_markup });
          return;
        }
        const chatTitle = rawText.replace(/\s+/g, " ").trim().slice(0, 48);
        if (!chatTitle) {
          await sendHtmlMessage(token, chat.id, "✏️ لطفاً یک اسم کوتاه متنی برای چت بفرست (یا /cancel بزن).", {
            threadId,
          });
          return;
        }
        const rawType = userRecord.pending_action.split(":")[1];
        let stype = rawType === "translate" || rawType === "transcribe" ? rawType : "chat";
        const cp = await checkChatFeatureAccess(db, env, settings, from.id);
        const ap = await checkAudioFeatureAccess(db, env, settings, from.id);
        if (stype === "chat" && !cp.allowed) {
          stype = "translate";
        }
        if (stype === "transcribe" && !ap.allowed) {
          stype = "translate";
        }
        await updateUserFields(db, userRecord.user_id, { pending_action: null });
        const { session, threadId: newTid } = await createWorkspaceSession({
          db,
          env,
          userRecord,
          chatId: chat.id,
          title: chatTitle,
          sessionType: stype,
        });
        const sp = buildSingleChatPayload(userRecord, session, botUsername, cp.allowed, ap.allowed);
        const typeLabel =
          stype === "translate" ? "🌐 مترجم" : stype === "transcribe" ? "🎙 صوت‌نگار" : "🤖 چت‌بات";
        const note =
          newTid > 0
            ? `✅ فضای <b>${typeLabel} «${escapeHtml(chatTitle)}»</b> و تاپیک اختصاصی‌اش ساخته شد!\nبرای ورود مستقیم دکمه زیر رو بزن:\n\n`
            : `✅ فضای <b>${typeLabel} «${escapeHtml(chatTitle)}»</b> ساخته و فعال شد!\n\n`;
        await sendHtmlMessage(token, chat.id, `${note}${sp.text}`, {
          threadId,
          replyMarkup: sp.reply_markup,
        });
        return;
      }
      if (userRecord.pending_action.startsWith("rename_chat:")) {
        if (rawText === "/cancel") {
          await updateUserFields(db, userRecord.user_id, { pending_action: null });
          const p = await buildChatsMenuPayload(db, userRecord, botUsername);
          await sendHtmlMessage(token, chat.id, p.text, { threadId, replyMarkup: p.reply_markup });
          return;
        }
        const sid = Number(userRecord.pending_action.split(":")[1]);
        const cleanName = rawText.replace(/\s+/g, " ").trim().slice(0, 48);
        if (!cleanName) {
          await sendHtmlMessage(token, chat.id, "✏️ لطفاً نام جدید را به صورت متن بفرست (یا /cancel بزن).", {
            threadId,
          });
          return;
        }
        await renameChatSession(db, sid, userRecord.user_id, cleanName);
        await updateUserFields(db, userRecord.user_id, { pending_action: null });
        const sess = await getSessionById(db, sid, userRecord.user_id);
        if (sess?.thread_id) {
          const icon = sess.session_type === "translate" ? "🌐" : sess.session_type === "transcribe" ? "🎙" : "🤖";
          await editPrivateTopic(token, chat.id, sess.thread_id, `${icon} ${cleanName}`).catch(() => {});
        }
        const cp = await checkChatFeatureAccess(db, env, settings, from.id);
        const ap = await checkAudioFeatureAccess(db, env, settings, from.id);
        const sp = sess
          ? buildSingleChatPayload(userRecord, sess, botUsername, cp.allowed, ap.allowed)
          : await buildChatsMenuPayload(db, userRecord, botUsername);
        await sendHtmlMessage(token, chat.id, `✅ نام چت به <b>«${escapeHtml(cleanName)}»</b> تغییر یافت.\n\n${sp.text}`, {
          threadId,
          replyMarkup: sp.reply_markup,
        });
        return;
      }
      if (await handlePendingUserInput(db, env, userRecord, msg)) return;
    }
  }

  const chatPerm = await checkChatFeatureAccess(db, env, settings, from.id);
  const audioPerm = await checkAudioFeatureAccess(db, env, settings, from.id);

  if (cmd === "id") {
    const idLines = [`🆔 آیدی عددی شما: <code>${from.id}</code>`];
    if (inGroup) idLines.push(`🏘 آیدی این گروه: <code>${chat.id}</code>`);
    if (threadId) idLines.push(`🧵 شناسه تاپیک فعلی: <code>${threadId}</code>`);
    await sendHtmlMessage(token, chat.id, idLines.join("\n"), {
      threadId,
      replyToMessageId: msg.message_id,
    });
    return;
  }

  // /start opens full Home Dashboard + persistent quick bottom menu
  if (cmd === "start") {
    if (inGroup) {
      await sendHtmlMessage(
        token,
        chat.id,
        `👋 سلام! من <b>${BOT_NAME}</b> هستم. برای ترجمه روی هر پیامی ریپلای کن و <code>/fa</code> یا <code>/en</code> بزن!`,
        { threadId, replyToMessageId: msg.message_id }
      );
      return;
    }
    const dash = await buildHomeDashboardPayload(db, env, settings, userRecord);
    if (rawText.startsWith("/")) {
      await sendHtmlMessage(token, chat.id, "✨ خوش آمدی! منوی سریع پایین برات فعال شد.", {
        threadId,
        replyMarkup: buildMainReplyKeyboard(owner, chatPerm.allowed),
      });
    }
    await sendHtmlMessage(token, chat.id, dash.text, { threadId, replyMarkup: dash.reply_markup });
    return;
  }

  if (cmd === "help") {
    await sendHtmlMessage(token, chat.id, getHelpHtml(owner, chatPerm.allowed, botUsername, audioPerm.allowed), {
      threadId,
      replyToMessageId: inGroup ? msg.message_id : undefined,
      replyMarkup: !inGroup
        ? {
            inline_keyboard: [
              [
                { text: "⚙️ تنظیمات", callback_data: "st:menu" },
                { text: "💬 چت‌ها و فضاها", callback_data: "ch:menu" },
              ],
              [{ text: "🏠 برگشت به منوی اصلی", callback_data: "nav:home" }],
            ],
          }
        : undefined,
    });
    return;
  }

  if (cmd === "settings" || cmd === "groupsettings") {
    if (inGroup) {
      const adm = owner || (await isGroupAdmin(token, chat.id, from.id));
      if (!adm) {
        await sendHtmlMessage(
          token,
          chat.id,
          `⚙️ برای تنظیمات شخصی خودت به پیوی بات پیام بده: @${botUsername}`,
          { threadId, replyToMessageId: msg.message_id }
        );
        return;
      }
      const grp = await getOrCreateGroup(db, chat, settings);
      grp.requested_by = from.id;
      const gp = buildGroupSettingsPayload(grp);
      await sendHtmlMessage(token, chat.id, gp.text, {
        threadId,
        replyToMessageId: msg.message_id,
        replyMarkup: gp.reply_markup,
      });
      return;
    }
    const p = await buildSettingsMainPayload(db, env, settings, userRecord);
    await sendHtmlMessage(token, chat.id, p.text, { threadId, replyMarkup: p.reply_markup });
    return;
  }

  if (cmd === "newchat" && !inGroup) {
    await updateUserFields(db, userRecord.user_id, {
      pending_action: !chatPerm.allowed && !audioPerm.allowed ? "create_chat_named:translate" : null,
    });
    const np = buildNewChatTypePayload(chatPerm.allowed, audioPerm.allowed);
    await sendHtmlMessage(token, chat.id, np.text, { threadId, replyMarkup: np.reply_markup });
    return;
  }

  if (cmd === "admin") {
    if (!owner) {
      if (!inGroup) await sendHtmlMessage(token, chat.id, "⛔ این بخش فقط مخصوص مالک بات است.");
      return;
    }
    if (inGroup) {
      const p = await buildAdminHomePayload(db, settings);
      await sendHtmlMessage(token, from.id, p.text, { replyMarkup: p.reply_markup });
      await sendHtmlMessage(token, chat.id, "👑 پنل مدیریت به پیوی شما ارسال شد.", {
        threadId,
        replyToMessageId: msg.message_id,
      });
      return;
    }
    const p = await buildAdminHomePayload(db, settings);
    await sendHtmlMessage(token, chat.id, p.text, { replyMarkup: p.reply_markup });
    return;
  }

  if (cmd === "chat" && !inGroup) {
    if (!chatPerm.allowed) {
      await sendHtmlMessage(token, chat.id, "🔒 بخش چت‌بات فعلاً برای شما فعال نیست.");
      return;
    }
    await updateUserFields(db, userRecord.user_id, { mode: "chat" });
    userRecord.mode = "chat";
    const rest = rawText.startsWith("/") ? rawText.replace(/^\/\S+\s*/, "").trim() : "";
    if (rest) {
      await handleChatPrompt({ db, env, settings, userRecord, msg, promptText: rest });
    } else {
      const p = await buildChatsMenuPayload(db, userRecord, botUsername);
      await sendHtmlMessage(token, chat.id, `🤖 <b>حالت چت‌بات فعال شد!</b> الان در همان گفتگوی فعال قبلی صحبت می‌کنی، یا از زیر فضای جدید بساز:\n\n${p.text}`, {
        threadId,
        replyMarkup: p.reply_markup,
      });
    }
    return;
  }

  if (cmd === "translate" && !inGroup) {
    await updateUserFields(db, userRecord.user_id, { mode: "translate" });
    await sendHtmlMessage(
      token,
      chat.id,
      "🌐 حالت <b>مترجم هوشمند</b> فعال شد! حالا هر متنی بفرستی خودکار بین فارسی و انگلیسی (یا زبان دلخواهت) ترجمه می‌شه.",
      {
        threadId,
        replyMarkup: {
          inline_keyboard: [
            [
              { text: "⚙️ تنظیمات زبان/مدل", callback_data: "st:menu" },
              { text: "🏠 منوی اصلی", callback_data: "nav:home" },
            ],
          ],
        },
      }
    );
    return;
  }

  if (cmd === "chats" && !inGroup) {
    const p = await buildChatsMenuPayload(db, userRecord, botUsername);
    await sendHtmlMessage(token, chat.id, p.text, { threadId, replyMarkup: p.reply_markup });
    return;
  }

  if (cmd === "text") {
    let rest = rawText.replace(/^\/\S+\s*/, "").trim();
    let modelOverride = null;
    if (rest) {
      const firstSpace = rest.search(/\s/);
      const firstTok = firstSpace === -1 ? rest : rest.slice(0, firstSpace);
      const mKey = resolveModelAlias(firstTok);
      if (mKey && MODELS[mKey]?.supportsAudio) {
        modelOverride = mKey;
        rest = firstSpace === -1 ? "" : rest.slice(firstSpace + 1).trim();
      }
    }
    const targetMediaMsg = extractAudioMedia(msg.reply_to_message)
      ? msg.reply_to_message
      : extractAudioMedia(msg)
      ? msg
      : null;
    await handleAudioTranscription({
      db,
      env,
      settings,
      userRecord,
      msg,
      mediaMsg: targetMediaMsg,
      modelOverride,
      userNote: rest,
    });
    return;
  }

  if (cmd === "ask" || cmd === "weather" || cmd === "map" || cmd === "news" || cmd === "recipe" || cmd === "wiki" || cmd === "price") {
    const body = cmd === "ask" ? rawText.replace(/^\/\S+\s*/, "").trim() : rawText;
    await handleChatPrompt({ db, env, settings, userRecord, msg, promptText: body });
    return;
  }

  // Translation slash commands (/fa, /en, /auto, /to, /<iso2>)
  const parsedTr = parseTranslateCommand(rawText, Boolean(extractMessageText(msg.reply_to_message)), botUsername);
  if (parsedTr) {
    await handleTranslateCommandMessage({ db, env, settings, userRecord, msg, parsed: parsedTr });
    return;
  }

  // Group non-command handling:
  // If someone replies directly to a bot message in a group, respond intelligently in context
  if (inGroup) {
    const repliedToThisBot =
      (botId && String(msg.reply_to_message?.from?.id || "") === botId) ||
      msg.reply_to_message?.from?.username?.toLowerCase() === botUsername.toLowerCase();
    if (repliedToThisBot && rawText) {
      if (chatPerm.allowed) {
        await handleChatPrompt({ db, env, settings, userRecord, msg, promptText: rawText });
      }
    }
    return;
  }

  // Private chat free-form message (routes by Private Topic session_type, media, or active workspace)
  let effectiveMode = userRecord.mode || "translate";
  if (threadId && threadId > 0) {
    const topicSess = await getSessionByThread(db, userRecord.user_id, threadId);
    if (topicSess) {
      effectiveMode = topicSess.session_type || "chat";
    }
  } else if (userRecord.active_chat_id) {
    const activeSess = await getSessionById(db, userRecord.active_chat_id, userRecord.user_id);
    if (activeSess) {
      effectiveMode = activeSess.session_type || effectiveMode;
    }
  }

  const pvMedia = extractAudioMedia(msg);
  if (pvMedia) {
    await handleAudioTranscription({
      db,
      env,
      settings,
      userRecord,
      msg,
      mediaMsg: msg,
      userNote: rawText,
    });
    return;
  }

  if (!rawText) {
    await sendHtmlMessage(token, chat.id, "💡 متن، کپشن، ویس، فایل صوتی/موزیک و ویدیومسیج پشتیبانی می‌شه!", {
      threadId,
    });
    return;
  }

  if (effectiveMode === "transcribe") {
    await sendHtmlMessage(
      token,
      chat.id,
      "🎙 در این فضای <b>«صوت‌نگار»</b> کافیه ویس، موزیک، فایل صوتی یا ویدیومسیج بفرستی تا متنش رو استخراج کنم!\n(برای ترجمه متن، می‌تونی از <code>/fa</code> یا <code>/en</code> استفاده کنی)",
      { threadId, replyToMessageId: msg.message_id }
    );
    return;
  }

  if (effectiveMode === "chat" && chatPerm.allowed) {
    await handleChatPrompt({ db, env, settings, userRecord, msg, promptText: rawText });
  } else {
    await executeTranslation({ db, env, settings, userRecord, msg, sourceText: rawText });
  }
}

async function processUpdate(env, update) {
  const db = env.DB;
  if (!update || typeof update.update_id !== "number") return;

  const isFresh = await markUpdateProcessed(db, update.update_id);
  if (!isFresh) return;

  try {
    if (update.my_chat_member) {
      const mcm = update.my_chat_member;
      const newStatus = mcm.new_chat_member?.status;
      if (
        isGroupChat(mcm.chat) &&
        (newStatus === "member" || newStatus === "administrator") &&
        !isOwner(mcm.from?.id, env)
      ) {
        const settings = await getAllSettings(db);
        if (settings.group_mode === "allowlist") {
          await notifyOwnerAboutNewGroup(env, mcm.chat, mcm.from);
        }
      }
      return;
    }

    if (update.inline_query) {
      await handleInlineQuery(db, env, update.inline_query);
      return;
    }

    if (update.callback_query) {
      await handleCallbackQuery(db, env, update.callback_query);
      return;
    }

    const msg = update.message || update.edited_message;
    if (msg) {
      await handleMessage(db, env, msg);
    }
  } catch (err) {
    // Report unexpected Worker errors privately to the Owner
    if (env.OWNER_ID && env.TELEGRAM_BOT_TOKEN) {
      const safeErr = redactSecrets(err?.stack || err?.message || String(err), [
        env.TELEGRAM_BOT_TOKEN,
        env.OWNER_GEMINI_KEY,
        env.OWNER_OPENROUTER_KEY,
        env.WEBHOOK_SECRET,
        env.ENCRYPTION_SECRET,
      ]);
      const owners = String(env.OWNER_ID).split(",").map((s) => s.trim()).filter(Boolean);
      for (const oid of owners) {
        await sendHtmlMessage(
          env.TELEGRAM_BOT_TOKEN,
          oid,
          `🚨 <b>خطای داخلی ورکر Kelex</b>\nUpdate: <code>${update.update_id}</code>\n<pre>${escapeHtml(
            safeErr.slice(0, 3200)
          )}</pre>`
        ).catch(() => {});
      }
    }
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      let dbOk = false;
      try {
        await env.DB.prepare("SELECT 1").first();
        dbOk = true;
      } catch {
        dbOk = false;
      }
      return Response.json({
        ok: true,
        bot: BOT_NAME,
        username: BOT_USERNAME,
        db: dbOk ? "connected" : "error",
        ai: Boolean(env.AI),
        ownerConfigured: Boolean(env.OWNER_ID),
      });
    }

    if ((request.method === "GET" || request.method === "POST") && url.pathname === "/setup") {
      if (env.WEBHOOK_SECRET) {
        const providedSecret =
          url.searchParams.get("secret") ||
          request.headers.get("X-Telegram-Bot-Api-Secret-Token") ||
          "";
        if (!timingSafeEqualStr(providedSecret, env.WEBHOOK_SECRET)) {
          return Response.json(
            { ok: false, error: "Unauthorized: invalid or missing secret." },
            { status: 403 }
          );
        }
      }

      const result = {
        ok: false,
        bot: BOT_NAME,
        username: getBotUsername(env),
        db: { ok: false },
        webhook: { ok: false },
        hasWebhookSecret: Boolean(env.WEBHOOK_SECRET),
      };

      if (!env.DB) {
        result.db.error = "D1 binding 'DB' is not configured.";
        return Response.json(result, { status: 500 });
      }

      try {
        const schemaRes = await ensureDatabaseSchema(env.DB);
        result.db = {
          ok: true,
          statementsRun: schemaRes.statementsRun,
          appliedMigrations: schemaRes.appliedMigrations.length,
        };
      } catch (err) {
        result.db = {
          ok: false,
          error: redactSecrets(String(err?.message || err || "Schema setup failed"), [
            env.TELEGRAM_BOT_TOKEN,
            env.WEBHOOK_SECRET,
          ]),
        };
        return Response.json(result, { status: 500 });
      }

      if (!env.TELEGRAM_BOT_TOKEN) {
        result.webhook = {
          ok: false,
          error: "TELEGRAM_BOT_TOKEN is not configured.",
        };
        return Response.json(result, { status: 400 });
      }

      const webhookUrl = `${url.origin}/webhook`;
      const webhookPayload = {
        url: webhookUrl,
        allowed_updates: ["message", "edited_message", "callback_query", "inline_query", "my_chat_member"],
        drop_pending_updates: false,
      };
      if (env.WEBHOOK_SECRET) {
        webhookPayload.secret_token = env.WEBHOOK_SECRET;
      }

      try {
        const tgRes = await callTelegram(env.TELEGRAM_BOT_TOKEN, "setWebhook", webhookPayload);
        result.webhook = {
          ok: Boolean(tgRes?.ok),
          url: webhookUrl,
          secretTokenSet: Boolean(env.WEBHOOK_SECRET),
          description: tgRes?.description || (tgRes?.ok ? "Webhook was set" : "Failed to set webhook"),
        };
        result.ok = result.db.ok && result.webhook.ok;
        if (!env.WEBHOOK_SECRET) {
          result.note = "WEBHOOK_SECRET is not set; consider adding it for extra security.";
        }
        return Response.json(result, { status: result.ok ? 200 : 502 });
      } catch (err) {
        result.webhook = {
          ok: false,
          url: webhookUrl,
          error: redactSecrets(String(err?.message || err || "setWebhook failed"), [
            env.TELEGRAM_BOT_TOKEN,
            env.WEBHOOK_SECRET,
          ]),
        };
        return Response.json(result, { status: 502 });
      }
    }

    if (url.pathname === "/miniapp" || url.pathname === "/miniapp/audio" || url.pathname === "/miniapp/result") {
      return handleMiniAppRequest(request, env);
    }

    if (request.method === "POST" && url.pathname === "/webhook") {
      if (!env.WEBHOOK_SECRET) {
        return new Response("Missing webhook secret", { status: 500 });
      }
      const headerSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
      if (!timingSafeEqualStr(headerSecret, env.WEBHOOK_SECRET)) {
        return new Response("Unauthorized", { status: 403 });
      }

      let update;
      try {
        update = await request.json();
      } catch {
        return new Response("Invalid JSON", { status: 400 });
      }

      ctx.waitUntil(processUpdate({ ...env, PUBLIC_BASE_URL: url.origin }, update));
      return new Response("OK", { status: 200 });
    }

    if (request.method === "POST" && url.pathname === "/diag") {
      if (!env.WEBHOOK_SECRET) {
        return new Response("Missing webhook secret", { status: 500 });
      }
      const headerSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
      if (!timingSafeEqualStr(headerSecret, env.WEBHOOK_SECRET)) {
        return new Response("Unauthorized", { status: 403 });
      }
      const body = await request.json().catch(() => ({}));
      const modelKeys = Array.isArray(body.models) ? body.models : ["gemma", "gpt20", "qwen", "m2m", "flash", "particle"];
      const sampleText = body.text || "Break a leg at your presentation today! Check https://example.com/@user";
      const settings = await getAllSettings(env.DB);
      const fakeOwner = {
        user_id: String(env.OWNER_ID || "diag_owner").split(",")[0].trim() || "diag_owner",
        show_model_badge: 1,
      };
      const fakeEnv = env.OWNER_ID ? env : { ...env, OWNER_ID: fakeOwner.user_id };

      const enc = await encryptSecret("diag-secret-value", env.ENCRYPTION_SECRET);
      const dec = await decryptSecret(enc, env.ENCRYPTION_SECRET);

      const modelResults = {};
      for (const mk of modelKeys) {
        const t0 = Date.now();
        const res = await executeWithFallback({
          db: env.DB,
          env: fakeEnv,
          settings,
          userRecord: fakeOwner,
          requestedModelKey: mk,
          mode: "translate",
          systemPrompt: buildTranslationPrompt("auto", "fa", "natural"),
          messages: [{ role: "user", content: sampleText }],
          opts: { targetLangCode: "fa", maxTokens: 512 },
        });
        modelResults[mk] = {
          ok: res.ok,
          usedModelKey: res.usedModelKey || null,
          fallbackFrom: res.fallbackFrom || null,
          ms: Date.now() - t0,
          output: res.ok ? res.text.slice(0, 200) : null,
          errors: res.errors || null,
        };
      }

      const toolsRes = await gatherSmartToolContext(
        body.toolQuery || "هوای تهران امروز چطوره و برج میلاد کجاست؟",
        true
      );
      const multiTools = [];
      if (Array.isArray(body.toolQueries)) {
        for (const q of body.toolQueries.slice(0, 8)) {
          const r = await gatherSmartToolContext(q, true);
          multiTools.push({
            query: q,
            usedTools: r.usedTools,
            hasLocationPin: Boolean(r.locationPin),
            preview: r.contextBlock.slice(0, 220),
          });
        }
      }
      const chunks = buildHtmlChunks({
        bodyText: "بخش تست طولانی. ".repeat(350),
        asMarkdownHtml: false,
      });

      return Response.json({
        ok: true,
        cryptoRoundtrip: dec === "diag-secret-value",
        chunksCount: chunks.length,
        maxChunkLen: Math.max(...chunks.map((c) => c.length)),
        toolsTriggered: toolsRes.usedTools,
        toolsPreview: toolsRes.contextBlock.slice(0, 260),
        hasLocationPin: Boolean(toolsRes.locationPin),
        multiTools,
        modelResults,
      });
    }

    return new Response("Not Found", { status: 404 });
  },
};
