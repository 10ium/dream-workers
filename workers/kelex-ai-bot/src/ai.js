import { getLanguageInfo, MODELS, TONES } from "./config.js";
import { getPermittedModelsForUser, resolveModelCredentials } from "./access.js";
import { redactSecrets } from "./crypto.js";

/**
 * Unified AI execution engine for Cloudflare Workers AI, Google Gemini, and OpenRouter.
 * Includes automatic permitted fallback and explicit diagnostic reporting.
 */

function extractGeminiInteractionsText(data) {
  let out = "";
  for (const step of data.steps || []) {
    if (step.type === "model_output") {
      for (const c of step.content || []) {
        if (c.type === "text" && c.text) out += c.text;
      }
    }
  }
  if (!out && data.outputs) {
    for (const o of data.outputs) {
      if (o.text) out += o.text;
    }
  }
  return out.trim();
}

function extractOpenAiCompatText(data) {
  const msg = data?.choices?.[0]?.message || {};
  return String(msg.content || "").trim();
}

function extractGptOssText(result) {
  if (typeof result?.response === "string" && result.response.trim()) {
    return result.response.trim();
  }
  if (Array.isArray(result?.output)) {
    let out = "";
    for (const item of result.output) {
      if (item.type === "message") {
        for (const c of item.content || []) {
          if (c.text) out += c.text;
        }
      }
    }
    if (out.trim()) return out.trim();
  }
  if (Array.isArray(result?.choices)) {
    return extractOpenAiCompatText(result);
  }
  return "";
}

async function callCloudflareModel(env, model, systemPrompt, messages, opts = {}) {
  if (!env.AI) {
    throw new Error("Cloudflare Workers AI binding (env.AI) is not configured.");
  }

  if (model.key === "m2m") {
    if (!opts.targetLangCode) {
      throw new Error("M2M100 only supports direct translation.");
    }
    const text = messages[messages.length - 1]?.content || "";
    const payload = { text, target_lang: opts.targetLangCode };
    if (opts.sourceLangCode && opts.sourceLangCode !== "auto") {
      payload.source_lang = opts.sourceLangCode;
    } else {
      // M2M100 handles source hint best when Persian vs English is obvious
      const persianCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
      const latinCount = (text.match(/[A-Za-z]/g) || []).length;
      payload.source_lang = persianCount > latinCount ? "fa" : "en";
    }
    const res = await env.AI.run(model.modelId, payload);
    const translated = (res?.translated_text || "").trim();
    if (!translated) throw new Error("Empty response from M2M100.");
    return translated;
  }

  if (model.key === "gpt20" || model.key === "gpt120") {
    const formattedInput =
      messages.length === 1
        ? messages[0].content
        : messages
            .map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${m.content}`)
            .join("\n\n");
    const res = await env.AI.run(model.modelId, {
      instructions: systemPrompt,
      input: formattedInput,
      reasoning: { effort: "low" },
    });
    const out = extractGptOssText(res);
    if (!out) throw new Error(`Empty response from ${model.label}.`);
    return out;
  }

  // Gemma 4 & Qwen 3.8 require enable_thinking: false for fast, clean direct output
  const res = await env.AI.run(model.modelId, {
    messages: [{ role: "system", content: systemPrompt }, ...messages],
    chat_template_kwargs: { enable_thinking: false },
    max_tokens: opts.maxTokens || 2048,
  });
  const out = extractOpenAiCompatText(res) || String(res?.response || "").trim();
  if (!out) throw new Error(`Empty response from ${model.label}.`);
  return out;
}

async function callGeminiModel(apiKey, model, systemPrompt, messages, opts = {}) {
  if (model.apiKind === "interactions") {
    const inputText =
      messages.length === 1
        ? messages[0].content
        : messages
            .map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${m.content}`)
            .join("\n\n");
    const payload = {
      model: model.modelId,
      system_instruction: systemPrompt,
      input: inputText,
      generation_config: {
        thinking_level: "low",
        max_output_tokens: opts.maxTokens || 4096,
      },
      store: false,
    };
    const resp = await fetch("https://generativelanguage.googleapis.com/v1/interactions", {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
        "Api-Revision": "2026-05-20",
      },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Gemini HTTP ${resp.status}: ${errText.slice(0, 300)}`);
    }
    const data = await resp.json();
    const out = extractGeminiInteractionsText(data);
    if (!out) throw new Error(`Empty Gemini response from ${model.modelId}`);
    return out;
  }

  // generateContent (used for gemini-flash-latest)
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
  const payload = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents,
    generationConfig: { maxOutputTokens: opts.maxTokens || 4096 },
  };
  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model.modelId}:generateContent`,
    {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini HTTP ${resp.status}: ${errText.slice(0, 300)}`);
  }
  const data = await resp.json();
  const out = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || "")
    .join("")
    .trim();
  if (!out) throw new Error(`Empty Gemini response from ${model.modelId}`);
  return out;
}

async function callOpenRouterModel(apiKey, model, systemPrompt, messages, opts = {}) {
  const payload = {
    model: model.modelId,
    messages: [{ role: "system", content: systemPrompt }, ...messages],
    max_tokens: opts.maxTokens || 2048,
  };
  if (model.key === "particle") {
    payload.reasoning = { effort: "none" };
  }
  const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://t.me/KelexAibot",
      "X-Title": "KelexAIBot",
    },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`OpenRouter HTTP ${resp.status}: ${errText.slice(0, 300)}`);
  }
  const data = await resp.json();
  const out = extractOpenAiCompatText(data);
  if (!out) throw new Error(`Empty OpenRouter response from ${model.modelId}`);
  return out;
}

async function invokeSingleModel(env, creds, model, systemPrompt, messages, opts = {}) {
  if (model.provider === "cf") {
    return callCloudflareModel(env, model, systemPrompt, messages, opts);
  }
  if (model.provider === "gemini") {
    return callGeminiModel(creds.apiKey, model, systemPrompt, messages, opts);
  }
  if (model.provider === "openrouter") {
    return callOpenRouterModel(creds.apiKey, model, systemPrompt, messages, opts);
  }
  throw new Error(`Unsupported provider: ${model.provider}`);
}

/**
 * Run AI with automatic fallback through permitted alternative models if the primary fails.
 */
export async function executeWithFallback({
  db,
  env,
  settings,
  userRecord,
  requestedModelKey,
  mode,
  systemPrompt,
  messages,
  opts = {},
}) {
  const primary = MODELS[requestedModelKey] ? requestedModelKey : "gemma";
  const candidates = [primary, ...(MODELS[primary]?.fallbackOrder || [])];
  const tried = new Set();
  const errors = [];

  for (const candidateKey of candidates) {
    if (tried.has(candidateKey)) continue;
    tried.add(candidateKey);

    let activeKey = candidateKey;
    // M2M100 cannot handle Kurdish or chat mode; route cleanly to Gemma 4
    if (activeKey === "m2m" && (mode === "chat" || opts.targetLangCode === "ku")) {
      activeKey = "gemma";
    }

    const model = MODELS[activeKey];
    if (!model) continue;
    if (mode === "chat" && !model.supportsChat) continue;

    const creds = await resolveModelCredentials(db, env, settings, userRecord, activeKey);
    if (!creds.allowed) {
      if (candidateKey === primary) {
        return {
          ok: false,
          accessDenied: true,
          reason: creds.reason,
          requestedModelKey: primary,
          errors: [`Access denied for ${primary}: ${creds.reason}`],
        };
      }
      continue;
    }

    try {
      const output = await invokeSingleModel(env, creds, model, systemPrompt, messages, opts);
      return {
        ok: true,
        text: output,
        requestedModelKey: primary,
        usedModelKey: activeKey,
        fallbackFrom: activeKey !== primary ? primary : null,
        primaryError: errors[0] || null,
      };
    } catch (err) {
      const safeErr = redactSecrets(err?.message || String(err), [
        env.TELEGRAM_BOT_TOKEN,
        env.OWNER_GEMINI_KEY,
        env.OWNER_OPENROUTER_KEY,
        creds.apiKey,
      ]);
      errors.push(`${model.shortLabel}: ${safeErr}`);
    }
  }

  return {
    ok: false,
    accessDenied: false,
    requestedModelKey: primary,
    errors,
  };
}

export function buildTranslationPrompt(sourceLangCode, targetLangCode, toneKey = "natural") {
  const target = getLanguageInfo(targetLangCode) || { en: targetLangCode };
  const source = getLanguageInfo(sourceLangCode);
  const tone = TONES[toneKey] || TONES.natural;

  const sourceDesc =
    source && source.code !== "auto"
      ? `The source text is in ${source.en}.`
      : "Detect the source language automatically.";

  return [
    `You are Kelex, an expert multilingual translator.`,
    `${sourceDesc}`,
    `Translate ALL words and idioms of the user's text accurately and completely into ${target.en}.`,
    `${tone.instruction}`,
    `Strict rules:`,
    `- Output ONLY the translated text without any introduction, quotes, notes, or explanations.`,
    `- Translate every ordinary word into ${target.en} (never leave stray source-language verbs/nouns untranslated and never mix foreign scripts like Cyrillic).`,
    `- Preserve URLs, @mentions, #hashtags, email addresses, numbers, emojis, and code blocks unchanged.`,
    `- Keep paragraph structure and line breaks intact.`,
  ].join("\n");
}

export function buildChatSystemPrompt(liveContextBlock, summary = "") {
  const parts = [
    `You are Kelex, a fast, accurate, helpful AI assistant equipped with built-in live tools (Tehran date/time, Weather, Maps/OpenStreetMap, Live News, Wikipedia, Recipes, Crypto/Forex rates, and Web URL reader).`,
    `Respond in the same language as the user's message (Persian if they write in Persian) with clear, well-structured answers.`,
    `Rely on the Live Context below for live facts, weather, rates, news, Wikipedia, recipes, or webpage content. Never say you lack internet/tools when Live Context provides data; if a specific live metric is absent, clearly state what was found vs missing.`,
    `If the user's name or @username appears in the first turn of the chat, remember it naturally if asked, without repeating their name or username in every reply.`,
    `Live Context:\n${liveContextBlock}`,
  ];
  if (summary) {
    parts.push(`Earlier conversation summary:\n${summary}`);
  }
  return parts.join("\n\n");
}

/**
 * Validate a user-supplied Gemini or OpenRouter API key before encrypting & saving it.
 */
export async function validateProviderKey(provider, apiKey) {
  const clean = String(apiKey || "").trim();
  if (provider === "gemini") {
    try {
      const resp = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=5", {
        headers: { "x-goog-api-key": clean },
      });
      if (!resp.ok) {
        const body = await resp.text();
        return { valid: false, error: `HTTP ${resp.status}: ${body.slice(0, 150)}` };
      }
      return { valid: true };
    } catch (e) {
      return { valid: false, error: String(e?.message || e) };
    }
  }

  if (provider === "openrouter") {
    try {
      const resp = await fetch("https://openrouter.ai/api/v1/auth/key", {
        headers: { Authorization: `Bearer ${clean}` },
      });
      if (!resp.ok) {
        const body = await resp.text();
        return { valid: false, error: `HTTP ${resp.status}: ${body.slice(0, 150)}` };
      }
      return { valid: true };
    } catch (e) {
      return { valid: false, error: String(e?.message || e) };
    }
  }

  return { valid: false, error: "Unsupported provider" };
}

export function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function buildAudioPrompt({ mediaKind, targetLangName = null, userNote = "" }) {
  const isMusic = mediaKind === "audio";
  const isVideo = mediaKind === "video" || mediaKind === "video_note";
  const kindDesc = isMusic
    ? "This is an audio/music file (it may contain singing, lyrics, spoken segments, or instrumental music)."
    : isVideo
    ? "This is a video message or short video clip with spoken audio."
    : "This is a spoken voice message.";

  const lines = [
    `You are Kelex, an expert audio transcription and lyric extraction assistant.`,
    kindDesc,
    isMusic
      ? `Extract ALL spoken words and sung lyrics cleanly and accurately in their original language, organized into neat readable lines/verses. If parts are purely instrumental with no words, note [موسیقی بی‌کلام] briefly.`
      : `Transcribe all spoken words accurately in their original language with clean punctuation and paragraphing. Preserve English/technical terms inside Persian speech accurately.`,
    `Do NOT invent words you cannot hear. Output clean text without meta-commentary.`,
  ];

  if (targetLangName) {
    lines.push(
      `After the original transcript/lyrics, add a clear separator "---" and provide a natural, accurate translation into ${targetLangName}.`
    );
  }
  if (userNote) {
    lines.push(`Additional user request: ${userNote}`);
  }
  return lines.join("\n");
}

async function uploadToGeminiFiles(apiKey, audioBytes, mimeType) {
  const resp = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "X-Goog-Upload-Protocol": "raw",
      "X-Goog-Upload-Command": "upload, finalize",
      "Content-Type": mimeType || "audio/ogg",
    },
    body: audioBytes,
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini Files upload HTTP ${resp.status}: ${errText.slice(0, 250)}`);
  }
  const data = await resp.json();
  const uri = data?.file?.uri;
  const name = data?.file?.name;
  if (!uri) throw new Error("Gemini Files upload returned no file URI");
  return { uri, name };
}

async function callGeminiAudio(apiKey, model, audioBytes, mimeType, promptText) {
  const isTranscribeApi = model.apiKind === "transcribe";
  const INLINE_LIMIT = isTranscribeApi ? 18 * 1024 * 1024 : 7 * 1024 * 1024;
  let mediaPart;
  let uploadedName = null;

  try {
    if (audioBytes.byteLength <= INLINE_LIMIT) {
      mediaPart = {
        inlineData: {
          mimeType: mimeType || "audio/ogg",
          data: arrayBufferToBase64(audioBytes),
        },
      };
    } else {
      const uploaded = await uploadToGeminiFiles(apiKey, audioBytes, mimeType);
      uploadedName = uploaded.name;
      mediaPart = {
        fileData: {
          mimeType: mimeType || "audio/ogg",
          fileUri: uploaded.uri,
        },
      };
    }

    const payload = isTranscribeApi
      ? {
          contents: [{ role: "user", parts: [mediaPart] }],
          generationConfig: {
            audioTranscriptionConfig: { mode: "VERBATIM" },
          },
        }
      : {
          contents: [
            {
              role: "user",
              parts: [mediaPart, { text: promptText }],
            },
          ],
          generationConfig: { maxOutputTokens: 4096 },
        };

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model.modelId}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Gemini Audio HTTP ${resp.status}: ${errText.slice(0, 300)}`);
    }
    const data = await resp.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    let out = "";
    if (isTranscribeApi) {
      const chunks = [];
      for (const p of parts) {
        const at = String(p.audioTranscription?.text || p.audio_transcription?.text || "").trim();
        const pt = String(p.text || "").trim();
        if (at && !chunks.includes(at)) chunks.push(at);
        if (pt && !chunks.includes(pt)) chunks.push(pt);
      }
      out = chunks.join("\n").trim();
    } else {
      out = parts.map((p) => p.text || "").join("").trim();
    }
    if (!out) throw new Error(`Empty Gemini audio response from ${model.modelId}`);
    return out;
  } finally {
    if (uploadedName) {
      await fetch(`https://generativelanguage.googleapis.com/v1beta/${uploadedName}`, {
        method: "DELETE",
        headers: { "x-goog-api-key": apiKey },
      }).catch(() => {});
    }
  }
}

/**
 * Transcribe voice, audio/music, or video messages using permitted Gemini or Cloudflare Whisper models.
 */
export async function executeAudioTranscription({
  db,
  env,
  settings,
  userRecord,
  requestedModelKey = null,
  audioBytes,
  mimeType = "audio/ogg",
  mediaKind = "voice",
  targetLang = null,
  userNote = "",
}) {
  const t0 = Date.now();
  const isVideo = mediaKind === "video" || mediaKind === "video_note";
  const permitted = await getPermittedModelsForUser(db, env, settings, userRecord, "audio");

  let primary =
    requestedModelKey && MODELS[requestedModelKey]?.supportsAudio
      ? requestedModelKey
      : userRecord.audio_model || settings.default_audio_model || "tinyasr";

  // Local on-device Mini App (TinyASR) runs client-side; skip to cloud fallback when invoked server-side
  if (primary === "tinyasr") {
    const cloudAlt = permitted.find((k) => MODELS[k]?.provider !== "local" && (!isVideo || (MODELS[k]?.provider === "gemini" && k !== "transcribe35")));
    if (cloudAlt) primary = cloudAlt;
  } else if (isVideo && (primary === "whisper" || primary === "transcribe35")) {
    const geminiAlt = permitted.find((k) => MODELS[k]?.provider === "gemini" && k !== "transcribe35");
    if (geminiAlt) primary = geminiAlt;
  } else if (!requestedModelKey && !permitted.includes(primary) && permitted.length > 0) {
    const cloudAlt = permitted.find((k) => MODELS[k]?.provider !== "local");
    if (cloudAlt) primary = cloudAlt;
  }

  const candidates = [primary, ...(MODELS[primary]?.audioFallbackOrder || [])];
  const tried = new Set();
  const errors = [];
  const targetLangName = targetLang ? getLanguageInfo(targetLang)?.en || targetLang : null;
  const promptText = buildAudioPrompt({ mediaKind, targetLangName, userNote });

  for (const candidateKey of candidates) {
    if (tried.has(candidateKey)) continue;
    tried.add(candidateKey);

    const model = MODELS[candidateKey];
    if (!model || !model.supportsAudio) continue;
    if (model.provider === "local") continue;
    if (isVideo && (model.provider === "cf" || model.apiKind === "transcribe")) {
      errors.push(`${model.shortLabel}: Video messages require multimodal Gemini`);
      continue;
    }

    const creds = await resolveModelCredentials(db, env, settings, userRecord, candidateKey, "audio");
    if (!creds.allowed) {
      if (candidateKey === primary && permitted.length === 0) {
        return {
          ok: false,
          accessDenied: true,
          reason: creds.reason,
          requestedModelKey: primary,
          errors: [`Access denied for ${primary}: ${creds.reason}`],
        };
      }
      continue;
    }

    try {
      let text = "";
      if (model.provider === "cf") {
        if (!env.AI) throw new Error("Cloudflare Workers AI binding (env.AI) is not configured.");
        const res = await env.AI.run(model.modelId, { audio: arrayBufferToBase64(audioBytes) });
        text = String(res?.text || "").trim();
        if (!text) throw new Error("Empty Whisper transcription.");
      } else {
        text = await callGeminiAudio(creds.apiKey, model, audioBytes, mimeType, promptText);
      }

      if (targetLang && (model.provider === "cf" || model.apiKind === "transcribe")) {
        const tr = await executeWithFallback({
          db,
          env,
          settings,
          userRecord,
          requestedModelKey: userRecord.translate_model || "gemma",
          mode: "translate",
          systemPrompt: buildTranslationPrompt("auto", targetLang, userRecord.tone || "natural"),
          messages: [{ role: "user", content: text }],
          opts: { targetLangCode: targetLang, maxTokens: 4096 },
        });
        if (tr.ok) {
          text = `${text}\n\n---\n${tr.text}`;
        }
      }

      return {
        ok: true,
        text,
        elapsedSec: ((Date.now() - t0) / 1000).toFixed(1),
        requestedModelKey: primary,
        usedModelKey: candidateKey,
        fallbackFrom: candidateKey !== primary ? primary : null,
      };
    } catch (err) {
      const safeErr = redactSecrets(err?.message || String(err), [
        env.TELEGRAM_BOT_TOKEN,
        env.OWNER_GEMINI_KEY,
        env.OWNER_OPENROUTER_KEY,
        creds.apiKey,
      ]);
      errors.push(`${model.shortLabel}: ${safeErr}`);
    }
  }

  return {
    ok: false,
    accessDenied: errors.length === 0,
    requestedModelKey: primary,
    errors: errors.length ? errors : ["هیچ مدل صوتی فعالی برای شما در دسترس نیست."],
  };
}
