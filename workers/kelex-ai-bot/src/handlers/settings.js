import {
  checkAudioFeatureAccess,
  checkChatFeatureAccess,
  getPermittedModelsForUser,
  isOwner,
  resolveModelCredentials,
} from "../access.js";
import { validateProviderKey } from "../ai.js";
import { getLanguageInfo, MODELS, MODEL_KEYS, POPULAR_LANGUAGES, TONES } from "../config.js";
import { encryptSecret } from "../crypto.js";
import { getOrCreateGroup, updateGroupFields, updateUserFields } from "../db.js";
import { escapeHtml } from "../formatter.js";
import { answerCallback, deleteMsgSafe, deliverPanelReply, editHtmlMessage, isGroupAdmin, sendHtmlMessage } from "../telegram.js";

/**
 * User personal settings (/settings) and encrypted BYOK key registration.
 */

export async function buildSettingsMainPayload(db, env, settings, userRecord) {
  const inInfo = getLanguageInfo(userRecord.input_lang);
  const outInfo = getLanguageInfo(userRecord.output_lang);
  const toneInfo = TONES[userRecord.tone] || TONES.natural;
  const trModel = MODELS[userRecord.translate_model] || MODELS.gemma;
  const chModel = MODELS[userRecord.chat_model] || MODELS.gemma;
  const auModelKey = userRecord.audio_model || settings.default_audio_model || "tinyasr";
  const auModel = MODELS[auModelKey] || MODELS.tinyasr;
  const chatPerm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
  const audioPerm = await checkAudioFeatureAccess(db, env, settings, userRecord.user_id);
  const tinyPerm = await resolveModelCredentials(db, env, settings, userRecord, "tinyasr", "audio");
  const showAudioSetting = audioPerm.allowed || tinyPerm.allowed;

  const modeLabel = userRecord.mode === "chat" ? "🤖 چت با هوش مصنوعی" : userRecord.mode === "transcribe" ? "🎙 صوت‌نگار" : "🌐 مترجم";
  const badgeLabel = userRecord.show_model_badge !== 0 ? "✅ روشن" : "❌ خاموش";
  const memLabel = userRecord.chat_memory !== 0 ? "✅ روشن" : "❌ خاموش";
  const toolLabel = userRecord.chat_tools !== 0 ? "✅ روشن" : "❌ خاموش";
  const hasGemini = userRecord.gemini_key_enc ? "✅ ثبت‌شده" : "❌ ندارد";
  const hasOr = userRecord.openrouter_key_enc ? "✅ ثبت‌شده" : "❌ ندارد";

  const text =
    `⚙️ <b>تنظیمات شخصی شما در Kelex</b>\n\n` +
    `• حالت فعلی در پیوی: <b>${modeLabel}</b>\n` +
    `• زبان ورودی: <b>${escapeHtml(inInfo?.fa || userRecord.input_lang)}</b>\n` +
    `• زبان خروجی: <b>${escapeHtml(outInfo?.fa || userRecord.output_lang)}</b>\n` +
    `• لحن ترجمه: <b>${escapeHtml(toneInfo.labelFa)}</b>\n` +
    `• مدل ترجمه: <b>${escapeHtml(trModel.label)}</b>\n` +
    `• مدل چت‌بات: <b>${escapeHtml(chModel.label)}</b>\n` +
    (showAudioSetting ? `• مدل صوت‌نگار: <b>${escapeHtml(auModel.label)}</b>\n` : "") +
    `• نمایش نام مدل زیر پاسخ: <b>${badgeLabel}</b>\n` +
    (chatPerm.allowed
      ? `• حافظه چت‌بات: <b>${memLabel}</b> | ابزارهای زنده: <b>${toolLabel}</b>\n`
      : "") +
    `• کلید شخصی Gemini: <b>${hasGemini}</b> | OpenRouter: <b>${hasOr}</b>`;

  const rows = [];
  if (chatPerm.allowed) {
    rows.push([
      {
        text: userRecord.mode === "chat" ? "🌐 تغییر به حالت مترجم" : "🤖 تغییر به حالت چت‌بات",
        callback_data: `st:mode:${userRecord.mode === "chat" ? "translate" : "chat"}`,
      },
    ]);
  }
  rows.push([
    { text: "📥 زبان مبدا", callback_data: "st:langmenu:in" },
    { text: "📤 زبان مقصد", callback_data: "st:langmenu:out" },
  ]);
  rows.push([
    { text: `🎭 لحن: ${toneInfo.labelFa}`, callback_data: "st:tonemenu" },
    { text: `🏷 نام مدل: ${userRecord.show_model_badge !== 0 ? "روشن" : "خاموش"}`, callback_data: "st:toggle:badge" },
  ]);
  rows.push([
    { text: "🌐 مدل ترجمه", callback_data: "st:modelmenu:tr" },
    ...(chatPerm.allowed ? [{ text: "🤖 مدل چت", callback_data: "st:modelmenu:ch" }] : []),
  ]);
  if (showAudioSetting) {
    rows.push([{ text: "🎙 مدل صوت", callback_data: "st:modelmenu:au" }]);
  }
  if (chatPerm.allowed) {
    rows.push([
      { text: `🧠 حافظه: ${userRecord.chat_memory !== 0 ? "روشن" : "خاموش"}`, callback_data: "st:toggle:mem" },
      { text: `🔎 ابزارها: ${userRecord.chat_tools !== 0 ? "روشن" : "خاموش"}`, callback_data: "st:toggle:tools" },
    ]);
  }
  if (settings.allow_user_keys !== "0" || isOwner(userRecord.user_id, env)) {
    rows.push([{ text: "🔑 کلیدهای API", callback_data: "st:keys" }]);
  }
  rows.push([{ text: "🏠 خانه", callback_data: "nav:home" }]);

  return { text, reply_markup: { inline_keyboard: rows } };
}

function buildLangMenuPayload(dir, currentVal) {
  const isOut = dir === "out";
  const text = isOut
    ? "📤 <b>زبان خروجی پیش‌فرض</b> را انتخاب کن (بقیه زبان‌ها با دستور مثل <code>/de</code> یا <code>/ja</code> همیشه در دسترس‌اند):"
    : "📥 <b>زبان ورودی</b> را انتخاب کن (روی «تشخیص خودکار» خودش زبان متن رو می‌فهمه):";

  const rows = [];
  if (!isOut) {
    rows.push([
      {
        text: `${currentVal === "auto" ? "✅ " : ""}✨ تشخیص خودکار (Auto)`,
        callback_data: "st:setlang:in:auto",
      },
    ]);
  }
  const items = isOut ? POPULAR_LANGUAGES : POPULAR_LANGUAGES.filter((l) => l.code !== "bi");
  for (let i = 0; i < items.length; i += 2) {
    const pair = items.slice(i, i + 2).map((l) => ({
      text: `${currentVal === l.code ? "✅ " : ""}${l.label}`,
      callback_data: `st:setlang:${dir}:${l.code}`,
    }));
    rows.push(pair);
  }
  rows.push([
    { text: "🔙 بازگشت", callback_data: "st:menu" },
    { text: "🏠 منوی اصلی", callback_data: "nav:home" },
  ]);
  return { text, reply_markup: { inline_keyboard: rows } };
}

async function buildModelPickerPayload(db, env, settings, userRecord, target) {
  const isChat = target === "ch";
  const isAudio = target === "au";
  const modeKey = isAudio ? "audio" : isChat ? "chat" : "translate";
  const current = isAudio
    ? userRecord.audio_model || settings.default_audio_model || "tinyasr"
    : isChat
    ? userRecord.chat_model
    : userRecord.translate_model;
  const permitted = new Set(await getPermittedModelsForUser(db, env, settings, userRecord, modeKey));

  const text = isAudio
    ? "🎙 <b>انتخاب مدل پیش‌فرض صوت‌نگار:</b>\n• <b>TinyASR آفلاین</b>: پیش‌فرض، رایگان و دوزبانه (فارسی/انگلیسی) روی گوشی شما، بدون مصرف سهمیه API.\n• مدل‌های <b>Gemini</b> برای موزیک و ویدیومسیج عالی‌اند؛ <b>Whisper</b> هم رایگان ابری است."
    : isChat
    ? "🤖 <b>انتخاب مدل پیش‌فرض چت‌بات:</b>\nمدل‌هایی که 🔒 دارند برای شما بسته هستند یا نیاز به کلید شخصی دارند."
    : "🧠 <b>انتخاب مدل پیش‌فرض ترجمه:</b>\nمدل‌هایی که 🔒 دارند برای شما بسته هستند یا نیاز به کلید شخصی دارند.";

  const rows = [];
  const candidates = MODEL_KEYS.filter((k) =>
    isAudio ? MODELS[k].supportsAudio : isChat ? MODELS[k].supportsChat : MODELS[k].supportsTranslate
  );
  for (let i = 0; i < candidates.length; i += 2) {
    const pair = candidates.slice(i, i + 2).map((k) => {
      const m = MODELS[k];
      const ok = permitted.has(k);
      const mark = k === current ? "✅ " : ok ? "" : "🔒 ";
      return {
        text: `${mark}${m.shortLabel}`,
        callback_data: `st:setmodel:${target}:${k}`,
      };
    });
    rows.push(pair);
  }
  rows.push([
    { text: "🔙 بازگشت", callback_data: "st:menu" },
    { text: "🏠 منوی اصلی", callback_data: "nav:home" },
  ]);
  return { text, reply_markup: { inline_keyboard: rows } };
}

function buildKeysMenuPayload(userRecord) {
  const gStat = userRecord.gemini_key_enc ? "✅ ثبت‌شده (رمزنگاری‌شده)" : "❌ ثبت نشده";
  const oStat = userRecord.openrouter_key_enc ? "✅ ثبت‌شده (رمزنگاری‌شده)" : "❌ ثبت نشده";

  const text =
    `🔑 <b>کلیدهای API شخصی شما</b>\n\n` +
    `اگر کلید شخصی خودت رو ثبت کنی، مدل‌های همان سرویس با <b>سهمیه خودت</b> برات باز می‌شن و کلیدت با رمزنگاری <code>AES-256-GCM</code> قفل می‌شه (پیام حاوی کلید هم بلافاصله از چت پاک می‌شه).\n\n` +
    `• Gemini: <b>${gStat}</b>\n` +
    `• OpenRouter: <b>${oStat}</b>`;

  const rows = [
    [
      { text: "➕ ثبت/تغییر کلید Gemini", callback_data: "st:addkey:gemini" },
      ...(userRecord.gemini_key_enc ? [{ text: "🗑 حذف Gemini", callback_data: "st:delkey:gemini" }] : []),
    ],
    [
      { text: "➕ ثبت/تغییر کلید OpenRouter", callback_data: "st:addkey:openrouter" },
      ...(userRecord.openrouter_key_enc ? [{ text: "🗑 حذف OpenRouter", callback_data: "st:delkey:openrouter" }] : []),
    ],
    [
      { text: "🔙 بازگشت", callback_data: "st:menu" },
      { text: "🏠 منوی اصلی", callback_data: "nav:home" },
    ],
  ];
  return { text, reply_markup: { inline_keyboard: rows } };
}

export async function handleSettingsCallbacks(db, env, settings, userRecord, cb, parts, spawnNew = false) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chatId = cb.message.chat.id;
  const msgId = cb.message.message_id;
  const sub = parts[1];

  if (sub === "menu") {
    const p = await buildSettingsMainPayload(db, env, settings, userRecord);
    await Promise.all([
      deliverPanelReply(token, cb, p.text, p.reply_markup, spawnNew),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (sub === "mode") {
    const newMode = parts[2] === "chat" ? "chat" : "translate";
    if (newMode === "chat") {
      const perm = await checkChatFeatureAccess(db, env, settings, userRecord.user_id);
      if (!perm.allowed) {
        await answerCallback(token, cb.id, "بخش چت‌بات فعلاً برای شما فعال نیست.", true);
        return;
      }
    }
    await updateUserFields(db, userRecord.user_id, { mode: newMode });
    userRecord.mode = newMode;
    const p = await buildSettingsMainPayload(db, env, settings, userRecord);
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id, newMode === "chat" ? "حالت چت‌بات فعال شد!" : "حالت مترجم فعال شد!");
    return;
  }

  if (sub === "langmenu") {
    const dir = parts[2] === "in" ? "in" : "out";
    const cur = dir === "in" ? userRecord.input_lang : userRecord.output_lang;
    const p = buildLangMenuPayload(dir, cur);
    await Promise.all([
      editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup }),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (sub === "setlang") {
    const dir = parts[2];
    const code = parts[3];
    if (dir === "in") {
      await updateUserFields(db, userRecord.user_id, { input_lang: code });
      userRecord.input_lang = code;
    } else {
      await updateUserFields(db, userRecord.user_id, { output_lang: code });
      userRecord.output_lang = code;
    }
    const p = await buildSettingsMainPayload(db, env, settings, userRecord);
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id, "زبان ذخیره شد!");
    return;
  }

  if (sub === "tonemenu") {
    const rows = Object.values(TONES).map((t) => [
      {
        text: `${userRecord.tone === t.key ? "✅ " : ""}${t.labelFa}`,
        callback_data: `st:settone:${t.key}`,
      },
    ]);
    rows.push([
      { text: "🔙 بازگشت", callback_data: "st:menu" },
      { text: "🏠 منوی اصلی", callback_data: "nav:home" },
    ]);
    await editHtmlMessage(token, chatId, msgId, "🎭 <b>لحن ترجمه پیش‌فرض</b> را انتخاب کن:", {
      replyMarkup: { inline_keyboard: rows },
    });
    await answerCallback(token, cb.id);
    return;
  }

  if (sub === "settone") {
    const toneKey = TONES[parts[2]] ? parts[2] : "natural";
    await updateUserFields(db, userRecord.user_id, { tone: toneKey });
    userRecord.tone = toneKey;
    const p = await buildSettingsMainPayload(db, env, settings, userRecord);
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id, "لحن ترجمه ذخیره شد!");
    return;
  }

  if (sub === "modelmenu") {
    const target = parts[2] === "au" ? "au" : parts[2] === "ch" ? "ch" : "tr";
    const p = await buildModelPickerPayload(db, env, settings, userRecord, target);
    await Promise.all([
      deliverPanelReply(token, cb, p.text, p.reply_markup, spawnNew),
      answerCallback(token, cb.id),
    ]);
    return;
  }

  if (sub === "setmodel") {
    const target = parts[2] === "au" ? "au" : parts[2] === "ch" ? "ch" : "tr";
    const modelKey = parts[3];
    const permitted = await getPermittedModelsForUser(
      db,
      env,
      settings,
      userRecord,
      target === "au" ? "audio" : target === "ch" ? "chat" : "translate"
    );
    if (!permitted.includes(modelKey)) {
      await answerCallback(
        token,
        cb.id,
        "🔒 به این مدل دسترسی ندارید. اگر کلید Gemini/OpenRouter شخصی دارید اول از بخش کلیدها ثبتش کنید.",
        true
      );
      return;
    }
    const field =
      target === "au"
        ? { audio_model: modelKey }
        : target === "ch"
        ? { chat_model: modelKey }
        : { translate_model: modelKey };
    await updateUserFields(db, userRecord.user_id, field);
    Object.assign(userRecord, field);
    const p = await buildSettingsMainPayload(db, env, settings, userRecord);
    await Promise.all([
      editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup }),
      answerCallback(token, cb.id, `مدل ${MODELS[modelKey].shortLabel} انتخاب شد!`),
    ]);
    return;
  }

  if (sub === "toggle") {
    const what = parts[2];
    if (what === "badge") {
      const next = userRecord.show_model_badge !== 0 ? 0 : 1;
      await updateUserFields(db, userRecord.user_id, { show_model_badge: next });
      userRecord.show_model_badge = next;
    } else if (what === "mem") {
      const next = userRecord.chat_memory !== 0 ? 0 : 1;
      await updateUserFields(db, userRecord.user_id, { chat_memory: next });
      userRecord.chat_memory = next;
    } else if (what === "tools") {
      const next = userRecord.chat_tools !== 0 ? 0 : 1;
      await updateUserFields(db, userRecord.user_id, { chat_tools: next });
      userRecord.chat_tools = next;
    }
    const p = await buildSettingsMainPayload(db, env, settings, userRecord);
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id, "تنظیم به‌روز شد!");
    return;
  }

  if (sub === "keys") {
    const p = buildKeysMenuPayload(userRecord);
    await deliverPanelReply(token, cb, p.text, p.reply_markup, spawnNew);
    await answerCallback(token, cb.id);
    return;
  }

  if (sub === "addkey") {
    const provider = parts[2] === "openrouter" ? "openrouter" : "gemini";
    if (settings.allow_user_keys === "0" && !isOwner(userRecord.user_id, env)) {
      await answerCallback(token, cb.id, "ثبت کلید شخصی توسط ادمین بسته شده است.", true);
      return;
    }
    await updateUserFields(db, userRecord.user_id, { pending_action: `save_key:${provider}` });
    const guide =
      provider === "gemini"
        ? "🔑 کلید رایگان <b>Google Gemini API</b> خودت رو بفرست (معمولاً از <code>aistudio.google.com</code> گرفته می‌شه).\n\nبلافاصله تستش می‌کنم، پیام رو برای امنیت پاک می‌کنم و رمزنگاری‌شده ذخیره می‌کنم."
        : "🔑 کلید <b>OpenRouter API</b> خودت رو بفرست (معمولاً با <code>sk-or-v1-...</code> شروع می‌شه).\n\nبلافاصله تستش می‌کنم، پیام رو برای امنیت پاک می‌کنم و رمزنگاری‌شده ذخیره می‌کنم.";
    await editHtmlMessage(token, chatId, msgId, guide, {
      replyMarkup: {
        inline_keyboard: [
          [
            { text: "🔙 برگشت", callback_data: "st:cancelkeys" },
            { text: "🏠 منوی اصلی", callback_data: "nav:home" },
          ],
        ],
      },
    });
    await answerCallback(token, cb.id);
    return;
  }

  if (sub === "cancelkeys") {
    await updateUserFields(db, userRecord.user_id, { pending_action: null });
    const p = buildKeysMenuPayload(userRecord);
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id);
    return;
  }

  if (sub === "delkey") {
    const provider = parts[2] === "openrouter" ? "openrouter" : "gemini";
    const field = provider === "gemini" ? { gemini_key_enc: null } : { openrouter_key_enc: null };
    await updateUserFields(db, userRecord.user_id, field);
    Object.assign(userRecord, field);
    const p = buildKeysMenuPayload(userRecord);
    await editHtmlMessage(token, chatId, msgId, p.text, { replyMarkup: p.reply_markup });
    await answerCallback(token, cb.id, "کلید شخصی با موفقیت حذف شد.");
  }
}

export function buildGroupSettingsPayload(groupRecord) {
  const curLang = groupRecord.default_lang || "bi";
  const curModel = groupRecord.default_model || "gemma";
  const curTone = groupRecord.tone || "natural";
  const langInfo = getLanguageInfo(curLang);
  const modelInfo = MODELS[curModel] || MODELS.gemma;
  const toneInfo = TONES[curTone] || TONES.natural;

  const text =
    `⚙️ <b>تنظیمات پیش‌فرض این گروه</b>\n\n` +
    `• زبان پیش‌فرض (برای دستور <code>/auto</code>): <b>${escapeHtml(langInfo?.fa || curLang)}</b>\n` +
    `• مدل پیش‌فرض گروه: <b>${escapeHtml(modelInfo.shortLabel)}</b>\n` +
    `• لحن پیش‌فرض: <b>${escapeHtml(toneInfo.labelFa)}</b>`;

  return {
    text,
    reply_markup: {
      inline_keyboard: [
        [
          { text: `${curLang === "bi" ? "✅ " : ""}🔄 هوشمند (fa⇄en)`, callback_data: "gs:lang:bi" },
          { text: `${curLang === "fa" ? "✅ " : ""}🇮🇷 فارسی`, callback_data: "gs:lang:fa" },
          { text: `${curLang === "en" ? "✅ " : ""}🇬🇧 انگلیسی`, callback_data: "gs:lang:en" },
        ],
        [
          { text: `${curModel === "gemma" ? "✅ " : ""}✨ Gemma 4`, callback_data: "gs:mod:gemma" },
          { text: `${curModel === "gpt20" ? "✅ " : ""}⚡ GPT-OSS 20B`, callback_data: "gs:mod:gpt20" },
        ],
        [
          { text: `${curModel === "qwen" ? "✅ " : ""}🌐 Qwen 3.8`, callback_data: "gs:mod:qwen" },
          { text: `${curModel === "gpt120" ? "✅ " : ""}🧠 GPT-OSS 120B`, callback_data: "gs:mod:gpt120" },
        ],
        [
          { text: `${curModel === "m2m" ? "✅ " : ""}📘 M2M100`, callback_data: "gs:mod:m2m" },
          { text: `${curModel === "flash" ? "✅ " : ""}💎 Gemini Flash-Lite`, callback_data: "gs:mod:flash" },
        ],
        [
          { text: `${curTone === "natural" ? "✅ " : ""}🎭 عادی`, callback_data: "gs:tone:natural" },
          { text: `${curTone === "formal" ? "✅ " : ""}👔 رسمی`, callback_data: "gs:tone:formal" },
          { text: `${curTone === "casual" ? "✅ " : ""}😎 محاوره`, callback_data: "gs:tone:casual" },
        ],
        [{ text: "🗑 بستن", callback_data: `del:${groupRecord.requested_by || 0}` }],
      ],
    },
  };
}

export async function handleGroupSettingsCallbacks(db, env, settings, userRecord, cb, parts) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chat = cb.message.chat;
  const allowed = isOwner(cb.from.id, env) || (await isGroupAdmin(token, chat.id, cb.from.id));
  if (!allowed) {
    await answerCallback(token, cb.id, "⛔ فقط ادمین‌های گروه مجازند.", true);
    return;
  }
  const field = parts[1];
  const val = parts[2];
  if (field === "lang") await updateGroupFields(db, chat.id, { default_lang: val });
  else if (field === "mod") await updateGroupFields(db, chat.id, { default_model: val });
  else if (field === "tone") await updateGroupFields(db, chat.id, { tone: val });

  const grp = await getOrCreateGroup(db, chat, settings);
  grp.requested_by = cb.from.id;
  const p = buildGroupSettingsPayload(grp);
  await editHtmlMessage(token, chat.id, cb.message.message_id, p.text, { replyMarkup: p.reply_markup });
  await answerCallback(token, cb.id, "تنظیمات گروه ذخیره شد!");
}

export async function handlePendingUserInput(db, env, userRecord, msg) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const action = userRecord.pending_action || "";
  const text = (msg.text || "").trim();

  if (text.toLowerCase() === "/cancel") {
    await updateUserFields(db, userRecord.user_id, { pending_action: null });
    await sendHtmlMessage(token, msg.chat.id, "✅ عملیات لغو شد.");
    return true;
  }

  if (action.startsWith("save_key:")) {
    const keyNavMarkup = {
      inline_keyboard: [
        [
          { text: "🔙 برگشت", callback_data: "st:cancelkeys" },
          { text: "🏠 منوی اصلی", callback_data: "nav:home" },
        ],
      ],
    };
    if (!text) {
      await sendHtmlMessage(token, msg.chat.id, "⚠️ لطفاً کلید متنی را بفرست یا دکمه برگشت را بزن.", {
        replyMarkup: keyNavMarkup,
      });
      return true;
    }
    const provider = action.split(":")[1];
    // Immediately delete the raw key message from Telegram PV for security
    await deleteMsgSafe(token, msg.chat.id, msg.message_id);

    const checking = await sendHtmlMessage(token, msg.chat.id, "⏳ در حال تست صحت کلید و رمزنگاری...");
    const checkId = checking?.result?.message_id;

    const validation = await validateProviderKey(provider, text);
    if (!validation.valid) {
      const errText = `❌ این کلید معتبر نیست یا خطا داد:\n<code>${escapeHtml(validation.error || "")}</code>\n\nدوباره کلید درست بفرست یا برگشت رو بزن.`;
      if (checkId) await editHtmlMessage(token, msg.chat.id, checkId, errText, { replyMarkup: keyNavMarkup });
      else await sendHtmlMessage(token, msg.chat.id, errText, { replyMarkup: keyNavMarkup });
      return true;
    }

    const encrypted = await encryptSecret(text, env.ENCRYPTION_SECRET);
    const field =
      provider === "gemini"
        ? { gemini_key_enc: encrypted, pending_action: null }
        : { openrouter_key_enc: encrypted, pending_action: null };
    await updateUserFields(db, userRecord.user_id, field);

    const okText =
      provider === "gemini"
        ? "✅ کلید شخصی <b>Gemini</b> با موفقیت تست، رمزنگاری و ذخیره شد! پیام حاوی کلیدت هم برای امنیت از چت پاک شد. الان مدل‌های Gemini با سهمیه خودت فعالن!"
        : "✅ کلید شخصی <b>OpenRouter</b> با موفقیت تست، رمزنگاری و ذخیره شد! پیام حاوی کلیدت هم برای امنیت از چت پاک شد.";
    const doneMarkup = {
      inline_keyboard: [
        [
          { text: "🔙 برگشت به کلیدها", callback_data: "st:keys" },
          { text: "⚙️ تنظیمات", callback_data: "st:menu" },
        ],
        [{ text: "🏠 منوی اصلی", callback_data: "nav:home" }],
      ],
    };
    if (checkId) await editHtmlMessage(token, msg.chat.id, checkId, okText, { replyMarkup: doneMarkup });
    else await sendHtmlMessage(token, msg.chat.id, okText, { replyMarkup: doneMarkup });
    return true;
  }

  return false;
}
