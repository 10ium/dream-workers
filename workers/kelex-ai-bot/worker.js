// === src/config.js ===
/**
 * Core configuration: supported AI models, ISO 639-1 languages, tones, and defaults.
 */

const BOT_NAME = "Kelex";
const BOT_USERNAME = "KelexAibot";

/**
 * Default global settings seeded into D1 on first access.
 * Safe-by-default: allowlist protects owner quotas until owner opens access.
 */
const DEFAULT_GLOBAL_SETTINGS = {
  user_mode: "allowlist",           // allowlist | everyone | owner_only
  group_mode: "allowlist",          // allowlist | everyone | none
  group_allow_all_members: "1",     // 1 = all non-blocked members in allowed groups can use bot
  chat_access_mode: "allowlist",    // allowlist | everyone | owner_only
  audio_access_mode: "allowlist",   // allowlist | everyone | owner_only
  audio_allow_gemini: "1",          // 1 = Gemini audio/video transcription enabled
  audio_allow_whisper: "1",         // 1 = Cloudflare Whisper audio transcription enabled
  audio_allow_tinyasr: "1",         // 1 = Offline on-device TinyASR Mini App enabled for everyone
  allow_user_keys: "1",             // 1 = users can store encrypted personal Gemini/OpenRouter keys
  default_translate_model: "gemma",
  default_chat_model: "gemma",
  default_audio_model: "tinyasr",
};

/**
 * Supported AI models across Cloudflare Workers AI, Google Gemini, and OpenRouter.
 */
const MODELS = {
  gemma: {
    key: "gemma",
    aliases: ["gemma", "gemma4", "g4"],
    label: "Gemma 4 26B",
    shortLabel: "Gemma 4",
    provider: "cf",
    modelId: "@cf/google/gemma-4-26b-a4b-it",
    supportsTranslate: true,
    supportsChat: true,
    supportsTone: true,
    defaultPolicy: "everyone",
    fallbackOrder: ["gpt20", "flash", "qwen", "m2m"],
  },
  gpt20: {
    key: "gpt20",
    aliases: ["gpt20", "gpt", "oss20"],
    label: "GPT-OSS 20B",
    shortLabel: "GPT-OSS 20B",
    provider: "cf",
    modelId: "@cf/openai/gpt-oss-20b",
    supportsTranslate: true,
    supportsChat: true,
    supportsTone: true,
    defaultPolicy: "everyone",
    fallbackOrder: ["gemma", "flash", "qwen", "m2m"],
  },
  qwen: {
    key: "qwen",
    aliases: ["qwen", "qwen3", "qwen3.8"],
    label: "Qwen 3.8 27B",
    shortLabel: "Qwen 3.8",
    provider: "cf",
    modelId: "@cf/qwen/qwen3.8-27b",
    supportsTranslate: true,
    supportsChat: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["gemma", "gpt20", "flash"],
  },
  gpt120: {
    key: "gpt120",
    aliases: ["gpt120", "oss120"],
    label: "GPT-OSS 120B",
    shortLabel: "GPT-OSS 120B",
    provider: "cf",
    modelId: "@cf/openai/gpt-oss-120b",
    supportsTranslate: true,
    supportsChat: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["gpt20", "gemma", "flash"],
  },
  m2m: {
    key: "m2m",
    aliases: ["m2m", "m2m100"],
    label: "M2M100 (کلاسیک)",
    shortLabel: "M2M100",
    provider: "cf",
    modelId: "@cf/meta/m2m100-1.2b",
    supportsTranslate: true,
    supportsChat: false,
    supportsTone: false,
    defaultPolicy: "everyone",
    fallbackOrder: ["gemma", "gpt20"],
  },
  flash: {
    key: "flash",
    aliases: ["flash", "lite", "flash-lite", "gemini"],
    label: "Gemini 3.5 Flash-Lite",
    shortLabel: "Gemini Flash-Lite",
    provider: "gemini",
    modelId: "gemini-3.5-flash-lite",
    apiKind: "interactions",
    supportsTranslate: true,
    supportsChat: true,
    supportsAudio: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["gemma", "gpt20", "particle"],
    audioFallbackOrder: ["latest", "whisper"],
  },
  hydrogen: {
    key: "hydrogen",
    aliases: ["hydrogen", "h", "pro", "gemini4"],
    label: "Gemini 4 Hydrogen",
    shortLabel: "Gemini 4 Hydrogen",
    provider: "gemini",
    modelId: "gemini-4-hydrogen",
    apiKind: "interactions",
    supportsTranslate: true,
    supportsChat: true,
    supportsAudio: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["flash", "gemma", "gpt20"],
    audioFallbackOrder: ["latest", "flash", "whisper"],
  },
  helium: {
    key: "helium",
    aliases: ["helium", "he", "g4he"],
    label: "Gemini 4 Helium",
    shortLabel: "Gemini 4 Helium",
    provider: "gemini",
    modelId: "gemini-4-helium",
    apiKind: "interactions",
    supportsTranslate: true,
    supportsChat: true,
    supportsAudio: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["hydrogen", "g36", "flash", "gemma"],
    audioFallbackOrder: ["g36", "lite31", "whisper"],
  },
  carbon: {
    key: "carbon",
    aliases: ["carbon", "cb", "g4c"],
    label: "Gemini 4 Carbon",
    shortLabel: "Gemini 4 Carbon",
    provider: "gemini",
    modelId: "gemini-4-carbon",
    apiKind: "interactions",
    supportsTranslate: true,
    supportsChat: true,
    supportsAudio: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["hydrogen", "g36", "flash", "gemma"],
    audioFallbackOrder: ["g36", "lite31", "whisper"],
  },
  neon: {
    key: "neon",
    aliases: ["neon", "ne", "g4n"],
    label: "Gemini 4 Neon",
    shortLabel: "Gemini 4 Neon",
    provider: "gemini",
    modelId: "gemini-4-neon",
    apiKind: "interactions",
    supportsTranslate: true,
    supportsChat: true,
    supportsAudio: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["hydrogen", "g36", "flash", "gemma"],
    audioFallbackOrder: ["g36", "lite31", "whisper"],
  },
  latest: {
    key: "latest",
    aliases: ["latest", "flash-latest", "glatest"],
    label: "Gemini Flash Latest",
    shortLabel: "Gemini Latest",
    provider: "gemini",
    modelId: "gemini-flash-latest",
    apiKind: "generateContent",
    supportsTranslate: true,
    supportsChat: true,
    supportsAudio: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["g36", "lite31", "flash", "gemma"],
    audioFallbackOrder: ["g36", "lite31", "whisper"],
  },
  g36: {
    key: "g36",
    aliases: ["g36", "3.6", "36", "flash36"],
    label: "Gemini 3.6 Flash",
    shortLabel: "Gemini 3.6",
    provider: "gemini",
    modelId: "gemini-3.6-flash",
    apiKind: "generateContent",
    supportsTranslate: true,
    supportsChat: true,
    supportsAudio: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["lite31", "flash", "gemma", "gpt20"],
    audioFallbackOrder: ["lite31", "latest", "whisper"],
  },
  lite31: {
    key: "lite31",
    aliases: ["lite31", "3.1", "31", "g31"],
    label: "Gemini 3.1 Flash Lite",
    shortLabel: "Gemini 3.1 Lite",
    provider: "gemini",
    modelId: "gemini-3.1-flash-lite",
    apiKind: "generateContent",
    supportsTranslate: true,
    supportsChat: true,
    supportsAudio: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["flash", "gemma", "gpt20"],
    audioFallbackOrder: ["g36", "latest", "whisper"],
  },
  transcribe35: {
    key: "transcribe35",
    aliases: ["transcribe", "tr35", "3.5t", "verbatim"],
    label: "Gemini 3.5 Transcribe",
    shortLabel: "Gemini Transcribe",
    provider: "gemini",
    modelId: "gemini-3.5-transcribe",
    apiKind: "transcribe",
    supportsTranslate: false,
    supportsChat: false,
    supportsAudio: true,
    supportsTone: false,
    defaultPolicy: "allowlist",
    fallbackOrder: [],
    audioFallbackOrder: ["g36", "lite31", "whisper"],
  },
  g38: {
    key: "g38",
    aliases: ["g38", "3.8", "38", "flash38"],
    label: "Gemini 3.8 Flash",
    shortLabel: "Gemini 3.8",
    provider: "gemini",
    modelId: "gemini-3.8-flash",
    apiKind: "generateContent",
    supportsTranslate: true,
    supportsChat: true,
    supportsAudio: true,
    supportsTone: true,
    defaultPolicy: "owner_only",
    fallbackOrder: ["g36", "lite31", "gemma"],
    audioFallbackOrder: ["g36", "lite31", "whisper"],
  },
  tinyasr: {
    key: "tinyasr",
    aliases: ["tinyasr", "tiny", "offline", "local", "fa-en"],
    label: "TinyASR (آفلاین فارسی-انگلیسی)",
    shortLabel: "TinyASR آفلاین",
    provider: "local",
    modelId: "tinyasr-fa-tzf7",
    supportsTranslate: false,
    supportsChat: false,
    supportsAudio: true,
    supportsTone: false,
    defaultPolicy: "everyone",
    fallbackOrder: [],
    audioFallbackOrder: ["whisper", "g36", "lite31"],
  },
  whisper: {
    key: "whisper",
    aliases: ["whisper", "wh", "w3"],
    label: "Whisper v3 Turbo (رایگان)",
    shortLabel: "Whisper v3",
    provider: "cf",
    modelId: "@cf/openai/whisper-large-v3-turbo",
    supportsTranslate: false,
    supportsChat: false,
    supportsAudio: true,
    supportsTone: false,
    defaultPolicy: "everyone",
    fallbackOrder: [],
    audioFallbackOrder: ["g36", "lite31", "latest"],
  },
  particle: {
    key: "particle",
    aliases: ["particle", "p1"],
    label: "OpenRouter Particle-1",
    shortLabel: "Particle-1",
    provider: "openrouter",
    modelId: "particle-ai/particle-1:free",
    supportsTranslate: true,
    supportsChat: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["ernie", "or-gemma", "gemma"],
  },
  ernie: {
    key: "ernie",
    aliases: ["ernie", "baidu"],
    label: "OpenRouter Ernie 5.5 Flash",
    shortLabel: "Ernie 5.5",
    provider: "openrouter",
    modelId: "baidu/ernie-5.5-flash-preview:free",
    supportsTranslate: true,
    supportsChat: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["particle", "or-gemma", "gemma"],
  },
  nemotron: {
    key: "nemotron",
    aliases: ["nemotron", "ultra", "nemo"],
    label: "OpenRouter Nemotron 3 Ultra",
    shortLabel: "Nemotron Ultra",
    provider: "openrouter",
    modelId: "nvidia/nemotron-3-ultra-550b-a55b:free",
    supportsTranslate: true,
    supportsChat: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["particle", "or-gemma", "gemma"],
  },
  "or-gemma": {
    key: "or-gemma",
    aliases: ["or-gemma", "orgemma"],
    label: "OpenRouter Gemma 4 26B",
    shortLabel: "OR Gemma 4",
    provider: "openrouter",
    modelId: "google/gemma-4-26b-a4b-it:free",
    supportsTranslate: true,
    supportsChat: true,
    supportsTone: true,
    defaultPolicy: "allowlist",
    fallbackOrder: ["gemma", "particle", "flash"],
  },
};

const MODEL_KEYS = Object.keys(MODELS);

/**
 * Resolve any short model alias (case-insensitive) to a canonical model key.
 */
function resolveModelAlias(token) {
  if (!token) return null;
  const clean = token.trim().toLowerCase();
  for (const key of MODEL_KEYS) {
    if (key === clean || MODELS[key].aliases.includes(clean)) {
      return key;
    }
  }
  return null;
}

/**
 * Tone options for translation.
 */
const TONES = {
  natural: {
    key: "natural",
    aliases: ["natural", "normal", "default", "عادی", "معمولی", "n"],
    labelFa: "عادی و روان",
    instruction: "Use a natural, smooth, accurate modern tone appropriate for everyday communication.",
  },
  formal: {
    key: "formal",
    aliases: ["formal", "polite", "official", "رسمی", "اداری", "f"],
    labelFa: "رسمی و اداری",
    instruction: "Use a polite, formal, professional register suitable for emails, articles, and official writing.",
  },
  casual: {
    key: "casual",
    aliases: ["casual", "friendly", "colloquial", "محاوره", "محاوره‌ای", "خودمونی", "c"],
    labelFa: "محاوره‌ای و خودمونی",
    instruction: "Use a warm, colloquial, everyday conversational tone (for Persian, use natural spoken Tehrani Persian like 'می‌شه', 'بفرست', 'چطوری' rather than bookish phrasing).",
  },
};

function resolveToneAlias(token) {
  if (!token) return null;
  const clean = token.trim().toLowerCase();
  for (const [key, tone] of Object.entries(TONES)) {
    if (key === clean || tone.aliases.includes(clean)) {
      return key;
    }
  }
  return null;
}

/**
 * Popular languages shown in UI buttons + comprehensive ISO 639-1 map (100+ languages).
 */
const POPULAR_LANGUAGES = [
  { code: "bi", label: "🔄 هوشمند (فارسی ⇄ انگلیسی)", enName: "Auto Persian/English Toggle" },
  { code: "fa", label: "🇮🇷 فارسی", enName: "Persian" },
  { code: "en", label: "🇬🇧 انگلیسی", enName: "English" },
  { code: "ar", label: "🇸🇦 عربی", enName: "Arabic" },
  { code: "tr", label: "🇹🇷 ترکی استانبولی", enName: "Turkish" },
  { code: "de", label: "🇩🇪 آلمانی", enName: "German" },
  { code: "fr", label: "🇫🇷 فرانسوی", enName: "French" },
  { code: "es", label: "🇪🇸 اسپانیایی", enName: "Spanish" },
  { code: "ru", label: "🇷🇺 روسی", enName: "Russian" },
  { code: "ku", label: "☀️ کردی", enName: "Kurdish" },
  { code: "ja", label: "🇯🇵 ژاپنی", enName: "Japanese" },
  { code: "ko", label: "🇰🇷 کره‌ای", enName: "Korean" },
  { code: "zh", label: "🇨🇳 چینی", enName: "Chinese" },
  { code: "it", label: "🇮🇹 ایتالیایی", enName: "Italian" },
  { code: "pt", label: "🇵🇹 پرتغالی", enName: "Portuguese" },
  { code: "hi", label: "🇮🇳 هندی", enName: "Hindi" },
  { code: "nl", label: "🇳🇱 هلندی", enName: "Dutch" },
  { code: "az", label: "🇦🇿 آذربایجانی", enName: "Azerbaijani" },
];

const ISO_LANGUAGES = {
  af: ["Afrikaans", "آفریکانس"],
  sq: ["Albanian", "آلبانیایی"],
  am: ["Amharic", "امهری"],
  ar: ["Arabic", "عربی"],
  hy: ["Armenian", "ارمنی"],
  az: ["Azerbaijani", "آذربایجانی"],
  eu: ["Basque", "باسکی"],
  be: ["Belarusian", "بلاروسی"],
  bn: ["Bengali", "بنگالی"],
  bs: ["Bosnian", "بوسنیایی"],
  bg: ["Bulgarian", "بلغاری"],
  my: ["Burmese", "برمه‌ای"],
  ca: ["Catalan", "کاتالانی"],
  zh: ["Chinese (Simplified)", "چینی"],
  hr: ["Croatian", "کرواسی"],
  cs: ["Czech", "چکی"],
  da: ["Danish", "دانمارکی"],
  nl: ["Dutch", "هلندی"],
  en: ["English", "انگلیسی"],
  eo: ["Esperanto", "اسپرانتو"],
  et: ["Estonian", "استونیایی"],
  fi: ["Finnish", "فنلاندی"],
  fr: ["French", "فرانسوی"],
  gl: ["Galician", "گالیسیایی"],
  ka: ["Georgian", "گرجی"],
  de: ["German", "آلمانی"],
  el: ["Greek", "یونانی"],
  gu: ["Gujarati", "گجراتی"],
  ht: ["Haitian Creole", "هائیتیایی"],
  ha: ["Hausa", "هوسا"],
  he: ["Hebrew", "عبری"],
  hi: ["Hindi", "هندی"],
  hu: ["Hungarian", "مجاری"],
  is: ["Icelandic", "ایسلندی"],
  ig: ["Igbo", "ایگبو"],
  id: ["Indonesian", "اندونزیایی"],
  ga: ["Irish", "ایرلندی"],
  it: ["Italian", "ایتالیایی"],
  ja: ["Japanese", "ژاپنی"],
  jv: ["Javanese", "جاوه‌ای"],
  kn: ["Kannada", "کانادا"],
  kk: ["Kazakh", "قزاقی"],
  km: ["Khmer", "خمری"],
  ko: ["Korean", "کره‌ای"],
  ku: ["Kurdish (Sorani/Kurmanji)", "کردی"],
  ky: ["Kyrgyz", "قرقیزی"],
  lo: ["Lao", "لائوسی"],
  la: ["Latin", "لاتین"],
  lv: ["Latvian", "لتونیایی"],
  lt: ["Lithuanian", "لیتوانیایی"],
  lb: ["Luxembourgish", "لوکزامبورگی"],
  mk: ["Macedonian", "مقدونی"],
  mg: ["Malagasy", "مالاگاسی"],
  ms: ["Malay", "مالایی"],
  ml: ["Malayalam", "مالایالم"],
  mt: ["Maltese", "مالتی"],
  mi: ["Maori", "مائوری"],
  mr: ["Marathi", "مراتی"],
  mn: ["Mongolian", "مغولی"],
  ne: ["Nepali", "نپالی"],
  no: ["Norwegian", "نروژی"],
  or: ["Odia", "اودیا"],
  ps: ["Pashto", "پشتو"],
  fa: ["Persian (Farsi)", "فارسی"],
  pl: ["Polish", "لهستانی"],
  pt: ["Portuguese", "پرتغالی"],
  pa: ["Punjabi", "پنجابی"],
  ro: ["Romanian", "رومانیایی"],
  ru: ["Russian", "روسی"],
  sm: ["Samoan", "ساموآیی"],
  gd: ["Scottish Gaelic", "گیلیک اسکاتلندی"],
  sr: ["Serbian", "صربی"],
  sn: ["Shona", "شونا"],
  sd: ["Sindhi", "سندی"],
  si: ["Sinhala", "سینهالی"],
  sk: ["Slovak", "اسلواکی"],
  sl: ["Slovenian", "اسلوونیایی"],
  so: ["Somali", "سومالیایی"],
  es: ["Spanish", "اسپانیایی"],
  su: ["Sundanese", "سوندایی"],
  sw: ["Swahili", "سواحیلی"],
  sv: ["Swedish", "سوئدی"],
  tg: ["Tajik", "تاجیکی"],
  ta: ["Tamil", "تامیل"],
  tt: ["Tatar", "تاتاری"],
  te: ["Telugu", "تلوگو"],
  th: ["Thai", "تایلندی"],
  ti: ["Tigrinya", "تیگرینیا"],
  tr: ["Turkish", "ترکی استانبولی"],
  tk: ["Turkmen", "ترکمنی"],
  uk: ["Ukrainian", "اوکراینی"],
  ur: ["Urdu", "اردو"],
  ug: ["Uyghur", "اویغوری"],
  uz: ["Uzbek", "ازبکی"],
  vi: ["Vietnamese", "ویتنامی"],
  cy: ["Welsh", "ولزی"],
  xh: ["Xhosa", "خوسایی"],
  yi: ["Yiddish", "یدیش"],
  yo: ["Yoruba", "یوروبا"],
  zu: ["Zulu", "زولو"],
};

function getLanguageInfo(code) {
  if (!code) return null;
  const clean = code.trim().toLowerCase();
  if (clean === "auto") return { code: "auto", en: "Auto-detect", fa: "تشخیص خودکار" };
  if (clean === "bi") return { code: "bi", en: "Auto Persian/English Toggle", fa: "هوشمند (فارسی ⇄ انگلیسی)" };
  const entry = ISO_LANGUAGES[clean];
  if (!entry) return null;
  return { code: clean, en: entry[0], fa: entry[1] };
}

/**
 * Determine target language when using Smart Bidirectional Toggle ('bi').
 * Persian-script messages (with Persian chars) translate to English; otherwise Persian.
 */
function resolveSmartTargetLang(text, preferredOut = "bi") {
  if (preferredOut && preferredOut !== "bi" && preferredOut !== "auto") {
    return preferredOut;
  }
  // Detect Persian-specific or heavy Arabic/Persian script characters
  const persianCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const latinCount = (text.match(/[A-Za-z]/g) || []).length;
  if (persianCount > latinCount && persianCount >= 2) {
    return "en";
  }
  return "fa";
}

// === src/crypto.js ===
/**
 * Cryptography & secret redaction helpers using Web Crypto API (AES-256-GCM).
 */

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

/**
 * Derive a 256-bit AES-GCM CryptoKey from the Worker's ENCRYPTION_SECRET.
 */
async function deriveAesKey(secret) {
  const secretBytes = TEXT_ENCODER.encode(secret || "fallback-ephemeral-dev-key-do-not-use-prod");
  const hash = await crypto.subtle.digest("SHA-256", secretBytes);
  return crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function toBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encrypt a plaintext secret (e.g., user Gemini/OpenRouter API key) using AES-256-GCM.
 */
async function encryptSecret(plaintext, masterSecret) {
  if (!plaintext) return null;
  const key = await deriveAesKey(masterSecret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    TEXT_ENCODER.encode(plaintext)
  );
  return `${toBase64(iv)}.${toBase64(new Uint8Array(encrypted))}`;
}

/**
 * Decrypt an AES-256-GCM ciphertext stored in D1.
 */
async function decryptSecret(ciphertext, masterSecret) {
  if (!ciphertext || !ciphertext.includes(".")) return null;
  const [ivB64, dataB64] = ciphertext.split(".");
  const key = await deriveAesKey(masterSecret);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(ivB64) },
    key,
    fromBase64(dataB64)
  );
  return TEXT_DECODER.decode(plainBuf);
}

/**
 * Redact known API tokens/secrets from error strings before sending logs or owner diagnostics.
 */
function redactSecrets(input, extraSecrets = []) {
  let text = String(input || "");
  text = text.replace(/\b\d{8,12}:[A-Za-z0-9_-]{25,}\b/g, "[BOT_TOKEN_REDACTED]");
  text = text.replace(/\bAQ\.[A-Za-z0-9_-]{20,}\b/g, "[GEMINI_KEY_REDACTED]");
  text = text.replace(/\bAIza[A-Za-z0-9_-]{20,}\b/g, "[GEMINI_KEY_REDACTED]");
  text = text.replace(/\bsk-or-v1-[A-Za-z0-9]{20,}\b/g, "[OPENROUTER_KEY_REDACTED]");
  for (const s of extraSecrets) {
    if (s && typeof s === "string" && s.length > 6) {
      text = text.split(s).join("[SECRET_REDACTED]");
    }
  }
  return text;
}

/**
 * Constant-time string comparison for webhook secret verification.
 */
function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const ab = TEXT_ENCODER.encode(a);
  const bb = TEXT_ENCODER.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

// === src/db.js ===
/**
 * Data access layer for Cloudflare D1 (indexed queries, minimal row scans).
 */

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS bot_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS access_lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scope TEXT NOT NULL,
    target_id TEXT NOT NULL,
    list_type TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    added_by TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    UNIQUE(scope, target_id, list_type)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_access_lookup
    ON access_lists(scope, target_id, list_type)`,
  `CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    username TEXT NOT NULL DEFAULT '',
    first_name TEXT NOT NULL DEFAULT '',
    mode TEXT NOT NULL DEFAULT 'translate',
    input_lang TEXT NOT NULL DEFAULT 'auto',
    output_lang TEXT NOT NULL DEFAULT 'bi',
    tone TEXT NOT NULL DEFAULT 'natural',
    translate_model TEXT NOT NULL DEFAULT 'gemma',
    chat_model TEXT NOT NULL DEFAULT 'gemma',
    audio_model TEXT NOT NULL DEFAULT 'tinyasr',
    show_model_badge INTEGER NOT NULL DEFAULT 1,
    chat_memory INTEGER NOT NULL DEFAULT 1,
    chat_tools INTEGER NOT NULL DEFAULT 1,
    active_chat_id INTEGER DEFAULT NULL,
    gemini_key_enc TEXT DEFAULT NULL,
    openrouter_key_enc TEXT DEFAULT NULL,
    pending_action TEXT DEFAULT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS groups (
    chat_id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    default_lang TEXT NOT NULL DEFAULT 'bi',
    default_model TEXT NOT NULL DEFAULT 'gemma',
    tone TEXT NOT NULL DEFAULT 'natural',
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS chat_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    thread_id INTEGER NOT NULL DEFAULT 0,
    session_type TEXT NOT NULL DEFAULT 'chat',
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    msg_count INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_chat_sessions_user
    ON chat_sessions(user_id, thread_id, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_chat_messages_session
    ON chat_messages(session_id, id DESC)`,
  `CREATE TABLE IF NOT EXISTS retry_cache (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    chat_id TEXT NOT NULL,
    thread_id INTEGER DEFAULT NULL,
    reply_to_msg_id INTEGER DEFAULT NULL,
    kind TEXT NOT NULL,
    target_lang TEXT DEFAULT NULL,
    tone TEXT NOT NULL DEFAULT 'natural',
    text_payload TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_retry_cache_created
    ON retry_cache(created_at)`,
  `CREATE TABLE IF NOT EXISTS processed_updates (
    update_id INTEGER PRIMARY KEY,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_processed_updates_created
    ON processed_updates(created_at)`,
  `CREATE TABLE IF NOT EXISTS miniapp_jobs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    chat_id TEXT NOT NULL,
    thread_id INTEGER DEFAULT NULL,
    reply_to_msg_id INTEGER DEFAULT NULL,
    file_id TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    duration INTEGER NOT NULL DEFAULT 0,
    mime_type TEXT NOT NULL DEFAULT 'audio/ogg',
    media_kind TEXT NOT NULL DEFAULT 'voice',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_miniapp_jobs_created
    ON miniapp_jobs(created_at)`,
];

const IDEMPOTENT_MIGRATIONS = [
  "ALTER TABLE chat_sessions ADD COLUMN session_type TEXT NOT NULL DEFAULT 'chat'",
  "ALTER TABLE users ADD COLUMN audio_model TEXT NOT NULL DEFAULT 'tinyasr'",
];

/**
 * Ensure all required D1 tables, indexes, and idempotent column migrations exist.
 */
async function ensureDatabaseSchema(db) {
  await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
  const appliedMigrations = [];
  for (const sql of IDEMPOTENT_MIGRATIONS) {
    try {
      await db.prepare(sql).run();
      appliedMigrations.push(sql);
    } catch (err) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (!msg.includes("duplicate column")) {
        throw err;
      }
    }
  }
  return {
    statementsRun: SCHEMA_STATEMENTS.length,
    appliedMigrations,
  };
}

async function getSetting(db, key) {
  const row = await db
    .prepare("SELECT value FROM bot_settings WHERE key = ?")
    .bind(key)
    .first();
  if (row) return row.value;
  if (key in DEFAULT_GLOBAL_SETTINGS) return DEFAULT_GLOBAL_SETTINGS[key];
  if (key.startsWith("model_policy_")) {
    const modelKey = key.slice("model_policy_".length);
    return MODELS[modelKey]?.defaultPolicy || "allowlist";
  }
  return null;
}

let _settingsCache = null;
let _settingsCacheAt = 0;
const SETTINGS_CACHE_TTL_MS = 15_000;

function invalidateSettingsCache() {
  _settingsCache = null;
  _settingsCacheAt = 0;
}

async function getAllSettings(db) {
  const now = Date.now();
  if (_settingsCache && now - _settingsCacheAt < SETTINGS_CACHE_TTL_MS) {
    return _settingsCache;
  }
  const { results } = await db.prepare("SELECT key, value FROM bot_settings").all();
  const map = { ...DEFAULT_GLOBAL_SETTINGS };
  for (const [k, m] of Object.entries(MODELS)) {
    map[`model_policy_${k}`] = m.defaultPolicy;
  }
  for (const row of results || []) {
    map[row.key] = row.value;
  }
  _settingsCache = map;
  _settingsCacheAt = now;
  return map;
}

async function setSetting(db, key, value) {
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare(
      `INSERT INTO bot_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .bind(key, String(value), now)
    .run();
  invalidateSettingsCache();
}

async function isInAccessList(db, scope, targetId, listType) {
  const row = await db
    .prepare(
      "SELECT 1 AS ok FROM access_lists WHERE scope = ? AND target_id = ? AND list_type = ? LIMIT 1"
    )
    .bind(scope, String(targetId), listType)
    .first();
  return Boolean(row);
}

async function addAccessEntry(db, scope, targetId, listType, label = "", addedBy = "") {
  const now = Math.floor(Date.now() / 1000);
  const opposite = listType === "allow" ? "block" : "allow";
  await db.batch([
    db
      .prepare("DELETE FROM access_lists WHERE scope = ? AND target_id = ? AND list_type = ?")
      .bind(scope, String(targetId), opposite),
    db
      .prepare(
        `INSERT INTO access_lists (scope, target_id, list_type, label, added_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(scope, target_id, list_type) DO UPDATE SET label = excluded.label`
      )
      .bind(scope, String(targetId), listType, label || "", String(addedBy || ""), now),
  ]);
}

async function removeAccessEntry(db, scope, targetId, listType = null) {
  if (listType) {
    await db
      .prepare("DELETE FROM access_lists WHERE scope = ? AND target_id = ? AND list_type = ?")
      .bind(scope, String(targetId), listType)
      .run();
  } else {
    await db
      .prepare("DELETE FROM access_lists WHERE scope = ? AND target_id = ?")
      .bind(scope, String(targetId))
      .run();
  }
}

async function listAccessEntries(db, scope, listType = null, limit = 50) {
  if (listType) {
    const { results } = await db
      .prepare(
        "SELECT target_id, list_type, label, created_at FROM access_lists WHERE scope = ? AND list_type = ? ORDER BY created_at DESC LIMIT ?"
      )
      .bind(scope, listType, limit)
      .all();
    return results || [];
  }
  const { results } = await db
    .prepare(
      "SELECT target_id, list_type, label, created_at FROM access_lists WHERE scope = ? ORDER BY created_at DESC LIMIT ?"
    )
    .bind(scope, limit)
    .all();
  return results || [];
}

async function getOrCreateUser(db, tgUser, defaults = {}) {
  if (!tgUser || !tgUser.id) return null;
  const uid = String(tgUser.id);
  const existing = await db.prepare("SELECT * FROM users WHERE user_id = ?").bind(uid).first();
  const now = Math.floor(Date.now() / 1000);
  const username = tgUser.username || "";
  const firstName = tgUser.first_name || "";

  if (existing) {
    if (existing.username !== username || existing.first_name !== firstName) {
      await db
        .prepare("UPDATE users SET username = ?, first_name = ?, updated_at = ? WHERE user_id = ?")
        .bind(username, firstName, now, uid)
        .run();
      existing.username = username;
      existing.first_name = firstName;
    }
    return existing;
  }

  const defTranslate = defaults.default_translate_model || "gemma";
  const defChat = defaults.default_chat_model || "gemma";
  const defAudio = defaults.default_audio_model || "tinyasr";
  await db
    .prepare(
      `INSERT INTO users (
        user_id, username, first_name, mode, input_lang, output_lang, tone,
        translate_model, chat_model, audio_model, show_model_badge, chat_memory, chat_tools, updated_at
      ) VALUES (?, ?, ?, 'translate', 'auto', 'bi', 'natural', ?, ?, ?, 1, 1, 1, ?)`
    )
    .bind(uid, username, firstName, defTranslate, defChat, defAudio, now)
    .run();
  return db.prepare("SELECT * FROM users WHERE user_id = ?").bind(uid).first();
}

async function updateUserFields(db, userId, fields) {
  const allowed = [
    "mode",
    "input_lang",
    "output_lang",
    "tone",
    "translate_model",
    "chat_model",
    "audio_model",
    "show_model_badge",
    "chat_memory",
    "chat_tools",
    "active_chat_id",
    "gemini_key_enc",
    "openrouter_key_enc",
    "pending_action",
  ];
  const sets = [];
  const vals = [];
  for (const k of allowed) {
    if (k in fields) {
      sets.push(`${k} = ?`);
      vals.push(fields[k]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  vals.push(Math.floor(Date.now() / 1000));
  vals.push(String(userId));
  await db.prepare(`UPDATE users SET ${sets.join(", ")} WHERE user_id = ?`).bind(...vals).run();
}

async function getOrCreateGroup(db, chat, defaults = {}) {
  const cid = String(chat.id);
  const existing = await db.prepare("SELECT * FROM groups WHERE chat_id = ?").bind(cid).first();
  const now = Math.floor(Date.now() / 1000);
  const title = chat.title || "";

  if (existing) {
    if (title && existing.title !== title) {
      await db
        .prepare("UPDATE groups SET title = ?, updated_at = ? WHERE chat_id = ?")
        .bind(title, now, cid)
        .run();
      existing.title = title;
    }
    return existing;
  }

  const defModel = defaults.default_translate_model || "gemma";
  await db
    .prepare(
      `INSERT INTO groups (chat_id, title, default_lang, default_model, tone, updated_at)
       VALUES (?, ?, 'bi', ?, 'natural', ?)`
    )
    .bind(cid, title, defModel, now)
    .run();
  return db.prepare("SELECT * FROM groups WHERE chat_id = ?").bind(cid).first();
}

async function updateGroupFields(db, chatId, fields) {
  const allowed = ["default_lang", "default_model", "tone", "title"];
  const sets = [];
  const vals = [];
  for (const k of allowed) {
    if (k in fields) {
      sets.push(`${k} = ?`);
      vals.push(fields[k]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  vals.push(Math.floor(Date.now() / 1000));
  vals.push(String(chatId));
  await db.prepare(`UPDATE groups SET ${sets.join(", ")} WHERE chat_id = ?`).bind(...vals).run();
}

/**
 * Chat sessions and memory helpers.
 */
async function getSessionById(db, sessionId, userId) {
  if (!sessionId) return null;
  return db
    .prepare("SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?")
    .bind(sessionId, String(userId))
    .first();
}

async function getSessionByThread(db, userId, threadId) {
  if (!threadId) return null;
  return db
    .prepare("SELECT * FROM chat_sessions WHERE user_id = ? AND thread_id = ? ORDER BY id DESC LIMIT 1")
    .bind(String(userId), Number(threadId))
    .first();
}

async function getOrCreateActiveSession(db, userId, threadId = 0, explicitSessionId = null, defaultType = "chat") {
  const uid = String(userId);
  const tid = Number(threadId) || 0;

  if (tid > 0) {
    const byThread = await getSessionByThread(db, uid, tid);
    if (byThread) return byThread;
    return createChatSession(db, uid, `تاپیک #${tid}`, tid, defaultType);
  }

  if (explicitSessionId) {
    const byId = await getSessionById(db, explicitSessionId, uid);
    if (byId) return byId;
  }

  const latest = await db
    .prepare("SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1")
    .bind(uid)
    .first();
  if (latest) return latest;

  return createChatSession(db, uid, "گفتگوی اول", 0, defaultType);
}

async function createChatSession(db, userId, title = "گفتگوی جدید", threadId = 0, sessionType = "chat") {
  const now = Math.floor(Date.now() / 1000);
  const uid = String(userId);
  const tid = Number(threadId) || 0;
  const stype = sessionType === "translate" || sessionType === "transcribe" ? sessionType : "chat";
  const res = await db
    .prepare(
      `INSERT INTO chat_sessions (user_id, thread_id, session_type, title, summary, msg_count, updated_at)
       VALUES (?, ?, ?, ?, '', 0, ?)`
    )
    .bind(uid, tid, stype, title, now)
    .run();
  const id = res.meta?.last_row_id;
  if (id) {
    await updateUserFields(db, uid, { active_chat_id: id, mode: stype });
  }
  return db.prepare("SELECT * FROM chat_sessions WHERE id = ?").bind(id).first();
}

async function listChatSessions(db, userId, limit = 15) {
  const { results } = await db
    .prepare("SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?")
    .bind(String(userId), limit)
    .all();
  return results || [];
}

async function renameChatSession(db, sessionId, userId, title) {
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare("UPDATE chat_sessions SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .bind(title.slice(0, 60), now, sessionId, String(userId))
    .run();
}

async function deleteChatSession(db, sessionId, userId) {
  await db.batch([
    db.prepare("DELETE FROM chat_messages WHERE session_id = ?").bind(sessionId),
    db.prepare("DELETE FROM chat_sessions WHERE id = ? AND user_id = ?").bind(sessionId, String(userId)),
  ]);
}

async function clearChatMessages(db, sessionId) {
  const now = Math.floor(Date.now() / 1000);
  await db.batch([
    db.prepare("DELETE FROM chat_messages WHERE session_id = ?").bind(sessionId),
    db
      .prepare("UPDATE chat_sessions SET summary = '', msg_count = 0, updated_at = ? WHERE id = ?")
      .bind(now, sessionId),
  ]);
}

async function getRecentChatMessages(db, sessionId, limit = 14) {
  const { results } = await db
    .prepare(
      "SELECT id, role, content, created_at FROM chat_messages WHERE session_id = ? ORDER BY id DESC LIMIT ?"
    )
    .bind(sessionId, limit)
    .all();
  return (results || []).reverse();
}

async function appendChatTurn(db, sessionId, userText, assistantText, autoTitle = null) {
  const now = Math.floor(Date.now() / 1000);
  const stmts = [
    db
      .prepare("INSERT INTO chat_messages (session_id, role, content, created_at) VALUES (?, 'user', ?, ?)")
      .bind(sessionId, userText, now),
    db
      .prepare("INSERT INTO chat_messages (session_id, role, content, created_at) VALUES (?, 'assistant', ?, ?)")
      .bind(sessionId, assistantText, now + 1),
  ];
  if (autoTitle) {
    stmts.push(
      db
        .prepare("UPDATE chat_sessions SET msg_count = msg_count + 2, title = ?, updated_at = ? WHERE id = ?")
        .bind(autoTitle.slice(0, 48), now + 1, sessionId)
    );
  } else {
    stmts.push(
      db
        .prepare("UPDATE chat_sessions SET msg_count = msg_count + 2, updated_at = ? WHERE id = ?")
        .bind(now + 1, sessionId)
    );
  }
  await db.batch(stmts);
}

async function updateSessionSummary(db, sessionId, summary) {
  await db
    .prepare("UPDATE chat_sessions SET summary = ? WHERE id = ?")
    .bind(summary.slice(0, 1500), sessionId)
    .run();
}

/**
 * Retry cache for inline one-tap model retry & quick re-translate buttons.
 */
async function saveRetryCache(db, entry) {
  const now = Math.floor(Date.now() / 1000);
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  await db.batch([
    db.prepare("DELETE FROM retry_cache WHERE created_at < ?").bind(now - 86400),
    db
      .prepare(
        `INSERT INTO retry_cache (
          id, user_id, chat_id, thread_id, reply_to_msg_id, kind, target_lang, tone, text_payload, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        String(entry.userId),
        String(entry.chatId),
        entry.threadId || null,
        entry.replyToMsgId || null,
        entry.kind || "translate",
        entry.targetLang || null,
        entry.tone || "natural",
        entry.textPayload,
        now
      ),
  ]);
  return id;
}

async function getRetryCache(db, id) {
  return db.prepare("SELECT * FROM retry_cache WHERE id = ?").bind(id).first();
}

/**
 * Webhook update_id idempotency guard. Returns true if newly recorded, false if duplicate.
 */
async function markUpdateProcessed(db, updateId) {
  const now = Math.floor(Date.now() / 1000);
  const res = await db
    .prepare("INSERT OR IGNORE INTO processed_updates (update_id, created_at) VALUES (?, ?)")
    .bind(updateId, now)
    .run();
  const inserted = (res.meta?.changes || 0) > 0;
  // Prune old update IDs opportunistically
  if (inserted && updateId % 25 === 0) {
    await db.prepare("DELETE FROM processed_updates WHERE created_at < ?").bind(now - 172800).run();
  }
  return inserted;
}

/**
 * TinyASR Mini App job storage (stores only file_id metadata, never raw audio bytes or tokens).
 */
async function createMiniAppJob(db, job) {
  const now = Math.floor(Date.now() / 1000);
  const rand = new Uint8Array(16);
  crypto.getRandomValues(rand);
  const id = Array.from(rand, (b) => b.toString(16).padStart(2, "0")).join("");

  await db
    .prepare(
      `INSERT INTO miniapp_jobs (
        id, user_id, chat_id, thread_id, reply_to_msg_id,
        file_id, file_size, duration, mime_type, media_kind, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    )
    .bind(
      id,
      String(job.userId),
      String(job.chatId),
      job.threadId || null,
      job.replyToMsgId || null,
      job.fileId,
      job.fileSize || 0,
      job.duration || 0,
      job.mimeType || "audio/ogg",
      job.mediaKind || "voice",
      now
    )
    .run();

  return id;
}

async function getMiniAppJob(db, id) {
  if (!id) return null;
  const row = await db.prepare("SELECT * FROM miniapp_jobs WHERE id = ?").bind(String(id)).first();
  if (!row) return null;
  const ageSec = Math.floor(Date.now() / 1000) - (row.created_at || 0);
  if (ageSec > 86400) return null;
  return row;
}

async function markMiniAppJobDone(db, id) {
  await db.prepare("UPDATE miniapp_jobs SET status = 'done' WHERE id = ?").bind(String(id)).run();
}

// === src/access.js ===
/**
 * 4-layer access control engine:
 * 1. Owner (Super Admin) always has full unconditional access.
 * 2. Group access (in groups): everyone | allowlist | none (plus blocklist).
 * 3. User access (global): everyone | allowlist | owner_only (plus blocklist).
 * 4. Feature & Per-model access: chat_access_mode + model_policy_<key> + BYOK unlock.
 */

function isOwner(userId, env) {
  if (!env.OWNER_ID || !userId) return false;
  const owners = String(env.OWNER_ID)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return owners.includes(String(userId));
}

async function checkBaseAccess(db, env, settings, userId, chat) {
  if (isOwner(userId, env)) {
    return { allowed: true, isOwner: true, reason: "owner" };
  }

  const uid = String(userId);
  const isGroup = chat && (chat.type === "group" || chat.type === "supergroup");

  // Always check user global blocklist first
  if (await isInAccessList(db, "user", uid, "block")) {
    return { allowed: false, isOwner: false, reason: "user_blocked" };
  }

  if (isGroup) {
    const cid = String(chat.id);
    if (await isInAccessList(db, "group", cid, "block")) {
      return { allowed: false, isOwner: false, reason: "group_blocked" };
    }

    const gMode = settings.group_mode || "allowlist";
    if (gMode === "none") {
      return { allowed: false, isOwner: false, reason: "groups_disabled" };
    }

    let groupApproved = gMode === "everyone";
    if (gMode === "allowlist") {
      groupApproved = await isInAccessList(db, "group", cid, "allow");
    }

    if (!groupApproved) {
      return { allowed: false, isOwner: false, reason: "group_not_allowed" };
    }

    // In approved groups, check whether all non-blocked members are allowed
    if (settings.group_allow_all_members === "1") {
      return { allowed: true, isOwner: false, reason: "group_member" };
    }
  }

  const uMode = settings.user_mode || "allowlist";
  if (uMode === "owner_only") {
    return { allowed: false, isOwner: false, reason: "owner_only" };
  }
  if (uMode === "allowlist") {
    const inAllow = await isInAccessList(db, "user", uid, "allow");
    if (!inAllow) {
      return { allowed: false, isOwner: false, reason: "user_not_allowed" };
    }
  }

  return { allowed: true, isOwner: false, reason: "allowed" };
}

async function checkChatFeatureAccess(db, env, settings, userId) {
  if (isOwner(userId, env)) return { allowed: true, reason: "owner" };
  const uid = String(userId);
  if (await isInAccessList(db, "chat", uid, "block")) {
    return { allowed: false, reason: "chat_blocked" };
  }
  const mode = settings.chat_access_mode || "allowlist";
  if (mode === "owner_only") return { allowed: false, reason: "chat_owner_only" };
  if (mode === "allowlist") {
    const ok = await isInAccessList(db, "chat", uid, "allow");
    if (!ok) return { allowed: false, reason: "chat_not_allowed" };
  }
  return { allowed: true, reason: "allowed" };
}

async function checkAudioFeatureAccess(db, env, settings, userId) {
  if (isOwner(userId, env)) return { allowed: true, reason: "owner" };
  const uid = String(userId);
  if (await isInAccessList(db, "audio", uid, "block")) {
    return { allowed: false, reason: "audio_blocked" };
  }
  const mode = settings.audio_access_mode || "allowlist";
  if (mode === "owner_only") return { allowed: false, reason: "audio_owner_only" };
  if (mode === "allowlist") {
    const ok = await isInAccessList(db, "audio", uid, "allow");
    if (!ok) return { allowed: false, reason: "audio_not_allowed" };
  }
  return { allowed: true, reason: "allowed" };
}

/**
 * Determine whether a user can use a specific model and which credentials to use.
 * Returns { allowed, reason, apiKey, keySource: 'cf'|'owner'|'user' }.
 */
async function resolveModelCredentials(db, env, settings, userRecord, modelKey, mode = null) {
  const model = MODELS[modelKey];
  if (!model) return { allowed: false, reason: "unknown_model" };

  if (mode === "audio") {
    if (model.provider === "cf" && settings.audio_allow_whisper === "0") {
      return { allowed: false, reason: "whisper_disabled" };
    }
    if (model.provider === "gemini" && settings.audio_allow_gemini === "0") {
      return { allowed: false, reason: "gemini_audio_disabled" };
    }
    if (model.provider === "local" && settings.audio_allow_tinyasr === "0") {
      return { allowed: false, reason: "tinyasr_disabled" };
    }
  }

  const uid = String(userRecord.user_id);
  const owner = isOwner(uid, env);

  // Decrypt user's personal BYOK key if present and allowed
  let userPersonalKey = null;
  if (settings.allow_user_keys !== "0" || owner) {
    if (model.provider === "gemini" && userRecord.gemini_key_enc) {
      try {
        userPersonalKey = await decryptSecret(userRecord.gemini_key_enc, env.ENCRYPTION_SECRET);
      } catch {
        userPersonalKey = null;
      }
    } else if (model.provider === "openrouter" && userRecord.openrouter_key_enc) {
      try {
        userPersonalKey = await decryptSecret(userRecord.openrouter_key_enc, env.ENCRYPTION_SECRET);
      } catch {
        userPersonalKey = null;
      }
    }
  }

  const ownerKey =
    model.provider === "gemini"
      ? env.OWNER_GEMINI_KEY || ""
      : model.provider === "openrouter"
      ? env.OWNER_OPENROUTER_KEY || ""
      : "";

  if (owner) {
    if (model.provider === "cf") {
      return { allowed: true, reason: "owner", apiKey: null, keySource: "cf" };
    }
    if (model.provider === "local") {
      return { allowed: true, reason: "owner", apiKey: null, keySource: "local" };
    }
    const key = userPersonalKey || ownerKey;
    if (!key) return { allowed: false, reason: "missing_owner_key" };
    return { allowed: true, reason: "owner", apiKey: key, keySource: userPersonalKey ? "user" : "owner" };
  }

  // User personal key (BYOK) unlocks that provider's models on their own quota
  if (userPersonalKey) {
    return { allowed: true, reason: "personal_key", apiKey: userPersonalKey, keySource: "user" };
  }

  // Otherwise check admin's per-model access policy
  const scope = `model:${modelKey}`;
  if (await isInAccessList(db, scope, uid, "block")) {
    return { allowed: false, reason: "model_blocked" };
  }

  const policy = settings[`model_policy_${modelKey}`] || model.defaultPolicy;
  if (policy === "owner_only") {
    return { allowed: false, reason: "model_owner_only" };
  }
  if (policy === "allowlist") {
    const ok = await isInAccessList(db, scope, uid, "allow");
    if (!ok) {
      return { allowed: false, reason: "model_not_allowed" };
    }
  }

  if (model.provider === "cf") {
    return { allowed: true, reason: "policy", apiKey: null, keySource: "cf" };
  }
  if (model.provider === "local") {
    return { allowed: true, reason: "policy", apiKey: null, keySource: "local" };
  }
  if (!ownerKey) {
    return { allowed: false, reason: "missing_provider_key" };
  }
  return { allowed: true, reason: "policy", apiKey: ownerKey, keySource: "owner" };
}

/**
 * List all models currently accessible by this user for translate or chat.
 */
async function getPermittedModelsForUser(db, env, settings, userRecord, mode = "translate") {
  const candidates = MODEL_KEYS.filter((key) => {
    const m = MODELS[key];
    if (mode === "chat" && !m.supportsChat) return false;
    if (mode === "translate" && !m.supportsTranslate) return false;
    if (mode === "audio" && !m.supportsAudio) return false;
    return true;
  });
  const results = await Promise.all(
    candidates.map(async (key) => ({
      key,
      ok: (await resolveModelCredentials(db, env, settings, userRecord, key, mode)).allowed,
    }))
  );
  return results.filter((r) => r.ok).map((r) => r.key);
}

// === src/ai.js ===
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
async function executeWithFallback({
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

function buildTranslationPrompt(sourceLangCode, targetLangCode, toneKey = "natural") {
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

function buildChatSystemPrompt(liveContextBlock, summary = "") {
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
async function validateProviderKey(provider, apiKey) {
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

function arrayBufferToBase64(buffer) {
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
async function executeAudioTranscription({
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

// === src/formatter.js ===
/**
 * Telegram HTML conversion and smart hierarchical message splitter.
 * Telegram Bot API caps text messages at 4,096 UTF-16 code units.
 */

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Convert common Markdown output from LLMs into safe Telegram HTML.
 * Protects fenced code blocks and inline code before formatting text.
 */
function markdownToTelegramHtml(rawText) {
  const text = String(rawText || "").replace(/\r\n/g, "\n");
  const placeholders = [];

  // 1. Extract fenced code blocks ```lang\n...\n```
  let processed = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = placeholders.length;
    const escaped = escapeHtml(code.replace(/\n$/, ""));
    const cls = lang ? ` class="language-${escapeHtml(lang)}"` : "";
    placeholders.push(`<pre><code${cls}>${escaped}</code></pre>`);
    return `\u0000BLOCK_${idx}\u0000`;
  });

  // 2. Extract inline code `...`
  processed = processed.replace(/`([^`\n]+)`/g, (_, code) => {
    const idx = placeholders.length;
    placeholders.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000BLOCK_${idx}\u0000`;
  });

  // 3. Escape remaining HTML entities
  processed = escapeHtml(processed);

  // 4. Headings (# Title -> bold line)
  processed = processed.replace(/^#{1,6}\s+(.+)$/gm, "<b>$1</b>");

  // 5. Links [text](https://...)
  processed = processed.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');

  // 6. Bold **text** or __text__
  processed = processed.replace(/\*\*([^\n*][\s\S]*?[^\n*]?)\*\*/g, "<b>$1</b>");
  processed = processed.replace(/__([^\n_][\s\S]*?[^\n_]?)__/g, "<b>$1</b>");

  // 7. Italic *text* (avoid touching bullet points "* item")
  processed = processed.replace(/(^|[^\w*])\*([^\s*][^\n*]*?[^\s*]?)\*(?=[^\w*]|$)/gm, "$1<i>$2</i>");

  // 8. Bullet normalization
  processed = processed.replace(/^\s*[-*]\s+/gm, "• ");

  // 9. Restore code placeholders
  processed = processed.replace(/\u0000BLOCK_(\d+)\u0000/g, (_, i) => placeholders[Number(i)] || "");

  return processed.trim();
}

/**
 * Find the nicest split index inside text[0..limit], preferring natural boundaries
 * within the trailing portion of the chunk so chunks stay well-filled and tidy.
 */
function findBestSplitIndex(text, limit) {
  if (text.length <= limit) return text.length;
  const minPrefer = Math.floor(limit * 0.55);

  // 1. Paragraph break (\n\n)
  const para = text.lastIndexOf("\n\n", limit);
  if (para >= minPrefer) return para + 2;

  // 2. Line break (\n)
  const line = text.lastIndexOf("\n", limit);
  if (line >= minPrefer) return line + 1;

  // 3. Sentence boundaries (English & Persian punctuation)
  const slice = text.slice(0, limit);
  const sentenceRegex = /([.!?؟۔…]+(?:\s|$))/g;
  let lastSentenceEnd = -1;
  let match;
  while ((match = sentenceRegex.exec(slice)) !== null) {
    const end = match.index + match[0].length;
    if (end >= minPrefer) lastSentenceEnd = end;
  }
  if (lastSentenceEnd >= minPrefer) return lastSentenceEnd;

  // 4. Clause pauses (comma, semicolon)
  const pauseRegex = /([،,;؛]\s+)/g;
  let lastPauseEnd = -1;
  while ((match = pauseRegex.exec(slice)) !== null) {
    const end = match.index + match[0].length;
    if (end >= minPrefer) lastPauseEnd = end;
  }
  if (lastPauseEnd >= minPrefer) return lastPauseEnd;

  // 5. Word space
  const space = text.lastIndexOf(" ", limit);
  if (space >= Math.floor(limit * 0.35)) return space + 1;

  // 6. Hard split without breaking UTF-16 surrogate pairs (emojis)
  let cut = limit;
  const code = text.charCodeAt(cut - 1);
  if (code >= 0xd800 && code <= 0xdbff) {
    cut -= 1;
  }
  return Math.max(1, cut);
}

/**
 * Split plain text cleanly into chunks <= maxLen, preserving paragraphs and sentences.
 */
function splitPlainText(text, maxLen = 3700) {
  const cleaned = String(text || "").trim();
  if (!cleaned) return [""];
  if (cleaned.length <= maxLen) return [cleaned];

  const chunks = [];
  let remaining = cleaned;

  while (remaining.length > maxLen) {
    const idx = findBestSplitIndex(remaining, maxLen);
    const part = remaining.slice(0, idx).trim();
    if (part) chunks.push(part);
    remaining = remaining.slice(idx).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

/**
 * Split long AI output safely into Telegram HTML messages (<= 4096 chars each),
 * optionally adding header/footer on part 1 and pagination markers for multi-part replies.
 */
function buildHtmlChunks({
  bodyText,
  asMarkdownHtml = false,
  headerHtml = "",
  footerHtml = "",
  maxChunkChars = 3700,
}) {
  const plainParts = splitPlainText(bodyText, maxChunkChars);
  const total = plainParts.length;

  return plainParts.map((part, i) => {
    const converted = asMarkdownHtml ? markdownToTelegramHtml(part) : escapeHtml(part);
    const pieces = [];
    if (i === 0 && headerHtml) pieces.push(headerHtml);
    if (total > 1) {
      pieces.push(`<i>📄 بخش ${i + 1} از ${total}</i>`);
    }
    pieces.push(converted);
    if (i === total - 1 && footerHtml) pieces.push(footerHtml);
    let combined = pieces.join("\n\n");

    // Safety guard: if HTML entity expansion pushed length near 4096, fall back to plain escaped text
    if (combined.length > 4050) {
      const safeBody = escapeHtml(part).slice(0, 3600);
      const fallbackPieces = [];
      if (i === 0 && headerHtml) fallbackPieces.push(headerHtml);
      if (total > 1) fallbackPieces.push(`<i>📄 بخش ${i + 1} از ${total}</i>`);
      fallbackPieces.push(safeBody);
      if (i === total - 1 && footerHtml) fallbackPieces.push(footerHtml);
      combined = fallbackPieces.join("\n\n");
    }
    return combined;
  });
}

// === src/telegram.js ===
/**
 * Telegram Bot API client with 429 retry-after backoff, topic threading,
 * and safe multi-part message editing/sending.
 */

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callTelegram(token, method, payload = {}, attempt = 0) {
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

function buildThreadPayload(threadId) {
  return threadId ? { message_thread_id: threadId } : {};
}

async function sendHtmlMessage(token, chatId, htmlText, opts = {}) {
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

async function editHtmlMessage(token, chatId, messageId, htmlText, opts = {}) {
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
async function deliverPanelReply(token, cb, text, replyMarkup = undefined, spawnNew = false) {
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
async function deliverLongHtml({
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

async function sendTyping(token, chatId, threadId = null) {
  return callTelegram(token, "sendChatAction", {
    chat_id: chatId,
    action: "typing",
    ...buildThreadPayload(threadId),
  });
}

async function sendLocationPin(token, chatId, lat, lon, opts = {}) {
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

async function deleteMsgSafe(token, chatId, messageId) {
  if (!chatId || !messageId) return { ok: false };
  return callTelegram(token, "deleteMessage", { chat_id: chatId, message_id: messageId });
}

async function answerCallback(token, callbackQueryId, text = "", showAlert = false) {
  return callTelegram(token, "answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text: text ? text.slice(0, 195) : undefined,
    show_alert: showAlert,
  });
}

async function isGroupAdmin(token, chatId, userId) {
  const res = await callTelegram(token, "getChatMember", { chat_id: chatId, user_id: userId });
  if (!res.ok) return false;
  const st = res.result?.status;
  return st === "creator" || st === "administrator";
}

async function createPrivateTopic(token, chatId, name, iconColor = 7322096) {
  return callTelegram(token, "createForumTopic", {
    chat_id: chatId,
    name: String(name || "گفتگو").slice(0, 128),
    icon_color: iconColor,
  });
}

async function editPrivateTopic(token, chatId, threadId, name) {
  if (!threadId) return { ok: false };
  return callTelegram(token, "editForumTopic", {
    chat_id: chatId,
    message_thread_id: threadId,
    name: String(name || "گفتگو").slice(0, 128),
  });
}

async function deletePrivateTopic(token, chatId, threadId) {
  if (!threadId) return { ok: false };
  return callTelegram(token, "deleteForumTopic", {
    chat_id: chatId,
    message_thread_id: threadId,
  });
}

function isTopicDeletedError(res) {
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

// === src/handlers/shared.js ===
/**
 * Shared UI helpers, navigation keyboards, topic extraction, and dual error reporting.
 */

function buildMainReplyKeyboard(isOwnerUser, chatAllowed) {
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

async function buildHomeDashboardPayload(db, env, settings, userRecord) {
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

function getHelpHtml(isOwnerUser, chatAllowed, botUsername = "KelexAibot", audioAllowed = false) {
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

function extractThreadId(msg) {
  if (!msg) return null;
  if (msg.is_topic_message && msg.message_thread_id) {
    return msg.message_thread_id;
  }
  return null;
}

function extractMessageText(msg) {
  if (!msg) return "";
  return String(msg.text || msg.caption || "").trim();
}

function isGroupChat(chat) {
  return Boolean(chat && (chat.type === "group" || chat.type === "supergroup"));
}

/**
 * Extract numeric user ID from forwarded message, handling Telegram's hidden_user privacy.
 */
function extractForwardedUser(msg) {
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

function buildCopyButton(text) {
  const clean = String(text || "").trim();
  if (!clean || clean.length > 256) return null;
  return { text: "📋 کپی", copy_text: { text: clean } };
}

/**
 * Build inline keyboard buttons placed under translated messages.
 * Keeps the message body pure (no text footer) while showing model/lang on a clickable button.
 */
function buildTranslationMarkup({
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
async function handleModelFailure({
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
async function notifyOwnerAboutNewGroup(env, chat, addedBy) {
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

// === src/handlers/admin.js ===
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

async function buildAdminHomePayload(db, settings) {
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

async function handleAdminCallbacks(db, env, userRecord, cb, parts, spawnNew = false) {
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

async function handleAdminPendingInput(db, env, userRecord, msg) {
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

// === src/handlers/audio.js ===
const MAX_TG_FILE_BYTES = 20 * 1024 * 1024;

/**
 * Extract voice, audio/music, video_note, video, or audio/video document metadata from a Telegram message.
 */
function extractAudioMedia(msg) {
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

async function buildTinyAsrWebAppButton({ db, env, userRecord, chat, threadId, targetMsg, media }) {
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

async function handleAudioTranscription({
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

// === src/tools.js ===
/**
 * Smart zero-API-key live tools for Kelex Chat.
 * Only activates when user intent clearly matches a specific live capability,
 * avoiding extra network calls or token bloat on ordinary conversations.
 */

const FETCH_TIMEOUT_MS = 7000;

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "User-Agent": "KelexAIBot/1.0 (+https://t.me/KelexAibot)",
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function getLiveDateContext() {
  const now = new Date();
  const tehranFa = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: "Asia/Tehran",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);
  const utcEn = now.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  return `Current date/time: Tehran=${tehranFa} | ${utcEn}`;
}

function extractUrls(text) {
  const matches = String(text || "").match(/https?:\/\/[^\s<>"')\]]+/gi) || [];
  return [...new Set(matches)].slice(0, 2);
}

function stripHtmlToText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function fetchUrlContext(urls) {
  const results = [];
  for (const url of urls) {
    let extracted = "";
    try {
      const resp = await fetchWithTimeout(`https://r.jina.ai/${url}`, {
        headers: {
          Accept: "text/plain",
          "User-Agent": "Mozilla/5.0 (compatible; KelexAIBot/1.0)",
        },
      });
      if (resp.ok) {
        extracted = (await resp.text()).trim();
      }
    } catch {
      // fall through to direct fetch
    }

    if (!extracted) {
      try {
        const direct = await fetchWithTimeout(url, {
          headers: {
            Accept: "text/html, text/plain, application/json",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
          },
        });
        if (direct.ok) {
          const ct = direct.headers.get("content-type") || "";
          const raw = await direct.text();
          extracted = ct.includes("html") ? stripHtmlToText(raw) : raw.trim();
        }
      } catch {
        // ignore failing URL reads cleanly
      }
    }

    if (extracted) {
      results.push(`Source URL (${url}):\n${extracted.slice(0, 2600)}`);
    }
  }
  return results.join("\n\n");
}

const PERSIAN_FILLERS = [
  "هر", "اطلاعاتی", "اطلاعات", "راجب", "راجع", "درباره", "درمورد", "مورد", "داری", "داره",
  "بدید", "بده", "بگید", "بگو", "بهم", "لطفاً", "لطفا", "میخوام", "میخواهم", "می‌خوام", "می‌خواهم",
  "میشه", "میشود", "ببینم", "چطوره", "چجوریه", "چنده", "چند", "چقدره", "چقدر", "درجه",
  "است", "هست", "هستش", "چیه", "کیه", "کجاست", "کجاس", "رو", "را", "از", "تا", "و", "یا",
  "اینکه", "یه", "یک", "کامل", "دقیق", "فعلی", "لحظه‌ای", "امروز", "فردا", "پس‌فردا",
  "پسفردا", "الان", "آیا", "توی", "تو", "در", "به", "این", "اون", "بر", "برای", "هم",
  "سلام", "ممنون", "مرسی",
  "tell", "me", "about", "give", "all", "info", "information", "please", "what", "is", "how", "the", "in", "for", "of"
];

const FILLER_SET = new Set(PERSIAN_FILLERS.map((w) => w.toLowerCase()));

function cleanQueryPhrase(text, domainWordsRegex = null) {
  let s = String(text || "")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/^\/\w+(?:@\w+)?\s*/i, "");
  if (domainWordsRegex) {
    s = s.replace(domainWordsRegex, " ");
  }
  s = s.replace(/[؟?!.,،؛:()«»"']/g, " ").replace(/\s+/g, " ").trim();
  const kept = s.split(" ").filter((w) => w && !FILLER_SET.has(w.toLowerCase()));
  return kept.join(" ").trim();
}

function buildLocationCandidates(cleaned) {
  const words = cleaned.split(" ").filter((w) => w.length >= 2);
  if (!words.length) return [];
  const candidates = [];
  if (words.length <= 3) candidates.push(words.join(" "));
  if (words.length >= 2) candidates.push(words.slice(-2).join(" "));
  candidates.push(words[words.length - 1]);
  for (let i = words.length - 1; i >= 0; i--) {
    candidates.push(words[i]);
  }
  return [...new Set(candidates)];
}

const WEATHER_CODE_FA = {
  0: "آسمان صاف",
  1: "کمی ابری",
  2: "نیمه‌ابری",
  3: "ابری",
  45: "مه‌آلود",
  48: "مه و یخ‌بندان",
  51: "نم‌نم باران خفیف",
  53: "نم‌نم باران",
  55: "باران ریز شدید",
  61: "باران خفیف",
  63: "باران متوسط",
  65: "باران شدید",
  71: "برف خفیف",
  73: "برف متوسط",
  75: "برف سنگین",
  80: "رگبار خفیف",
  81: "رگبار متوسط",
  82: "رگبار شدید",
  95: "رعدوبرق",
};

async function resolveGeoForWeather(candidates) {
  for (const cand of candidates) {
    try {
      const geoResp = await fetchWithTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cand)}&count=1&language=fa`
      );
      if (geoResp.ok) {
        const geo = await geoResp.json();
        const loc = geo.results?.[0];
        if (loc) return loc;
      }
    } catch {
      // try next candidate
    }
  }
  // Fallback to Photon OSM for smaller towns/villages
  for (const cand of candidates.slice(0, 2)) {
    try {
      const pResp = await fetchWithTimeout(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(cand)}&limit=1`
      );
      if (pResp.ok) {
        const pData = await pResp.json();
        const feat = pData.features?.[0];
        if (feat?.geometry?.coordinates) {
          const [lon, lat] = feat.geometry.coordinates;
          const props = feat.properties || {};
          return {
            name: props.name || cand,
            country: props.country || props.state || "",
            latitude: lat,
            longitude: lon,
          };
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

async function fetchWeatherContext(text) {
  const cleaned = cleanQueryPhrase(
    text,
    /(آب\s*و\s*هوا[یش]?|آب‌وهوا[یش]?|اب\s*و\s*هوا[یش]?|ابوهوا[یش]?|هوا[یش]?|دما[ی]?|باران|بارون|برف|پیش‌بینی|پیش\s*بینی|وضعیت|شهر|استان|weather|forecast|temperature|temp|today|tomorrow)/gi
  );
  const candidates = cleaned ? buildLocationCandidates(cleaned) : ["Tehran"];
  const loc = await resolveGeoForWeather(candidates);
  if (!loc) return "";

  try {
    const wResp = await fetchWithTimeout(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
        `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=4`
    );
    if (!wResp.ok) return "";
    const w = await wResp.json();
    const cur = w.current || {};
    const daily = w.daily || {};
    const cond = WEATHER_CODE_FA[cur.weather_code] || `کد ${cur.weather_code}`;

    const forecastLines = (daily.time || []).map((d, i) => {
      const dc = WEATHER_CODE_FA[daily.weather_code?.[i]] || "";
      return `${d}: min ${daily.temperature_2m_min?.[i]}°C / max ${daily.temperature_2m_max?.[i]}°C, rain ${daily.precipitation_probability_max?.[i] ?? 0}% ${dc}`;
    });

    return [
      `Live Weather for ${loc.name} (${loc.country || ""}):`,
      `Now: ${cur.temperature_2m}°C (feels ${cur.apparent_temperature}°C), humidity ${cur.relative_humidity_2m}%, wind ${cur.wind_speed_10m} km/h, ${cond}`,
      `Forecast:\n${forecastLines.join("\n")}`,
    ].join("\n");
  } catch {
    return "";
  }
}

async function fetchMapContext(text) {
  const query = cleanQueryPhrase(
    text,
    /(نقشه|لوکیشن|مکان|آدرس|مختصات|کجاست|کجاس|مسیر|پیدا\s*کن|نشان\s*بده|نشون\s*بده|map|location|coordinates|where|find)/gi
  );
  if (!query) return { context: "", locationPin: null };

  const candidates = buildLocationCandidates(query);
  for (const cand of candidates) {
    try {
      const resp = await fetchWithTimeout(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(cand)}&limit=3`
      );
      if (!resp.ok) continue;
      const data = await resp.json();
      const feats = data.features || [];
      if (!feats.length) continue;

      const lines = feats.map((f, i) => {
        const p = f.properties || {};
        const [lon, lat] = f.geometry?.coordinates || [];
        const parts = [p.name, p.city, p.state, p.country].filter(Boolean).join(", ");
        return `${i + 1}. ${parts || cand} (${lat?.toFixed(5)}, ${lon?.toFixed(5)}) - https://maps.google.com/?q=${lat},${lon}`;
      });

      const top = feats[0];
      const [lon, lat] = top.geometry?.coordinates || [];
      const p = top.properties || {};
      const title = [p.name, p.city, p.country].filter(Boolean).join(", ") || cand;

      return {
        context: `Live OpenStreetMap results for "${cand}":\n${lines.join("\n")}`,
        locationPin: typeof lat === "number" && typeof lon === "number" ? { lat, lon, title } : null,
      };
    } catch {
      // try next candidate
    }
  }
  return { context: "", locationPin: null };
}

function decodeXmlEntities(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function parseRssItems(xml, limit = 6) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = m[1];
    const title = decodeXmlEntities((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "");
    const pubDate = decodeXmlEntities((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || "");
    const source = decodeXmlEntities((block.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || "");
    if (title) {
      items.push(`- ${title}${source ? ` (${source})` : ""}${pubDate ? ` [${pubDate.slice(0, 16)}]` : ""}`);
    }
  }
  return items;
}

async function fetchNewsContext(text) {
  const topic = cleanQueryPhrase(
    text,
    /(اخبار|خبرهای|خبر|تازه‌ها|تازه\s*ها|امروز|جدید|چیه|چی\s*شده|درباره|راجع\s*به|مربوط\s*به|بگو|بده|news|latest|headlines|about|today)/gi
  );
  const hasPersian = /[\u0600-\u06FF]/.test(text);
  const hl = hasPersian ? "hl=fa&gl=IR&ceid=IR:fa" : "hl=en-US&gl=US&ceid=US:en";
  const browserUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

  const rssCandidates = [
    topic
      ? `https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&${hl}`
      : `https://news.google.com/rss?${hl}`,
    hasPersian ? "https://feeds.bbci.co.uk/persian/rss.xml" : "https://feeds.bbci.co.uk/news/rss.xml",
  ];

  for (const url of rssCandidates) {
    try {
      const resp = await fetchWithTimeout(url, {
        headers: { "User-Agent": browserUa, Accept: "application/rss+xml, application/xml, text/xml" },
      });
      if (!resp.ok) continue;
      const xml = await resp.text();
      const items = parseRssItems(xml, 6);
      if (items.length) {
        return `Live News headlines${topic ? ` (query: "${topic}")` : ""}:\n${items.join("\n")}`;
      }
    } catch {
      // try next news feed
    }
  }

  // Fallback to Hacker News Algolia JSON API (always accessible from Cloudflare edge)
  try {
    const hnUrl = topic
      ? `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(topic)}&tags=story&hitsPerPage=5`
      : `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=5`;
    const resp = await fetchWithTimeout(hnUrl);
    if (resp.ok) {
      const data = await resp.json();
      const hits = (data.hits || [])
        .filter((h) => h.title)
        .map((h) => `- ${h.title} (${h.created_at?.slice(0, 10) || ""})`);
      if (hits.length) {
        return `Live Tech/World headlines:\n${hits.join("\n")}`;
      }
    }
  } catch {
    // ignore
  }
  return "";
}

const PERSIAN_DISH_MAP = [
  [/قورمه\s*سبزی|قرمه\s*سبزی/i, { wiki: "قورمه‌سبزی" }],
  [/فسنج[او]ن/i, { wiki: "خورش فسنجان" }],
  [/قیمه/i, { wiki: "خورش قیمه" }],
  [/ته\s*چین|ته‌چین/i, { wiki: "ته‌چین" }],
  [/کشک\s*بادمجان/i, { wiki: "کشک بادمجان" }],
  [/آبگوشت|ابگوشت|دیزی/i, { wiki: "آبگوشت" }],
  [/زرشک\s*پلو/i, { wiki: "زرشک‌پلو" }],
  [/کوکو\s*سبزی/i, { wiki: "کوکوی سبزی" }],
  [/آش\s*رشته|اش\s*رشته/i, { wiki: "آش رشته" }],
  [/میرزا\s*قاسمی/i, { wiki: "میرزاقاسمی" }],
  [/کباب/i, { meal: "kebab", wiki: "کباب" }],
  [/پیتزا/i, { meal: "pizza" }],
  [/پاستا|ماکارونی|اسپاگتی/i, { meal: "pasta" }],
  [/لازانیا/i, { meal: "lasagna" }],
  [/همبرگر|برگر/i, { meal: "burger" }],
  [/سوشی/i, { meal: "sushi" }],
  [/استیک/i, { meal: "steak" }],
  [/تیرامیسو/i, { meal: "tiramisu" }],
  [/پنکیک/i, { meal: "pancake" }],
  [/چیز\s*کیک|چیزکیک/i, { meal: "cheesecake" }],
  [/شاورما/i, { meal: "shawarma" }],
  [/بریانی/i, { meal: "biryani" }],
  [/املت/i, { meal: "omelette" }],
  [/سوپ/i, { meal: "soup" }],
  [/مرغ/i, { meal: "chicken" }],
  [/ماهی/i, { meal: "salmon" }],
  [/سالاد/i, { meal: "salad" }],
  [/کیک/i, { meal: "cake" }],
  [/کوکی/i, { meal: "cookie" }],
];

async function queryMediaWikiSummary(query, lang = "fa") {
  const cleanQ = String(query || "").trim();
  if (!cleanQ || cleanQ.length < 2) return null;
  try {
    const sResp = await fetchWithTimeout(
      `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        cleanQ
      )}&format=json&srlimit=2`
    );
    if (!sResp.ok) return null;
    const sData = await sResp.json();
    const top = sData.query?.search?.[0];
    if (!top?.title) return null;

    const exResp = await fetchWithTimeout(
      `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=${encodeURIComponent(
        top.title
      )}&format=json`
    );
    if (exResp.ok) {
      const exData = await exResp.json();
      const pages = exData.query?.pages || {};
      const page = Object.values(pages)[0];
      if (page?.extract && page.extract.trim()) {
        return { title: page.title || top.title, extract: page.extract.trim() };
      }
    }

    const sumResp = await fetchWithTimeout(
      `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(top.title)}`
    );
    if (sumResp.ok) {
      const sum = await sumResp.json();
      if (sum.extract) {
        return { title: sum.title || top.title, extract: sum.extract.trim() };
      }
    }
  } catch {
    // ignore Wikipedia errors
  }
  return null;
}

async function fetchRecipeContext(text) {
  const query = cleanQueryPhrase(
    text,
    /(دستور|پخت|آشپزی|اشپزی|طرز\s*تهیه|تهیه|غذا|مواد\s*لازم|چطور\s*بپزم|بپزم|چی\s*بپزم|درست\s*کنم|recipe|how\s*to\s*cook|cook|make)/gi
  );
  const latinDish = (query.match(/[A-Za-z][A-Za-z\s-]{2,}/) || [""])[0].trim();
  const mapped = PERSIAN_DISH_MAP.find(([rx]) => rx.test(query || text))?.[1] || null;
  const searchTerm = latinDish || mapped?.meal || "";

  if (searchTerm) {
    const candidates = [searchTerm, ...searchTerm.split(/\s+/).filter((w) => w.length >= 3).reverse()];
    for (const term of [...new Set(candidates)]) {
      try {
        const resp = await fetchWithTimeout(
          `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(term)}`
        );
        if (!resp.ok) continue;
        const data = await resp.json();
        const meal = data.meals?.[0];
        if (!meal) continue;

        const ingredients = [];
        for (let i = 1; i <= 15; i++) {
          const ing = (meal[`strIngredient${i}`] || "").trim();
          const meas = (meal[`strMeasure${i}`] || "").trim();
          if (ing) ingredients.push(`${meas} ${ing}`.trim());
        }
        return [
          `Recipe Reference (${meal.strMeal} - ${meal.strArea || ""} ${meal.strCategory || ""}):`,
          `Ingredients: ${ingredients.join(", ")}`,
          `Instructions: ${(meal.strInstructions || "").slice(0, 1200)}`,
        ].join("\n");
      } catch {
        // try shorter term
      }
    }
  }

  const wikiQuery = mapped?.wiki || query;
  if (wikiQuery && wikiQuery.length >= 2) {
    const wikiRes = await queryMediaWikiSummary(wikiQuery, /[\u0600-\u06FF]/.test(wikiQuery) ? "fa" : "en");
    if (wikiRes) {
      return `Dish Reference from Wikipedia (${wikiRes.title}):\n${wikiRes.extract.slice(0, 1100)}`;
    }
  }
  return "";
}

async function fetchNobitexUsdtToman() {
  try {
    const resp = await fetchWithTimeout("https://apiv2.nobitex.ir/v3/orderbook/USDTIRT");
    if (!resp.ok) return null;
    const d = await resp.json();
    const rial = Number(d?.lastTradePrice || d?.bids?.[0]?.[0] || 0);
    if (!rial || !Number.isFinite(rial)) return null;
    const toman = Math.round(rial / 10);
    return `${toman.toLocaleString("en-US")} Toman (${rial.toLocaleString("en-US")} IRR)`;
  } catch {
    return null;
  }
}

async function fetchRatesContext(text) {
  const parts = [];
  const wantsCrypto =
    /(بیت\s*کوین|بیت‌کوین|اتریوم|تتر|(?:^|\s)(?:تون|تون\s*کوین)(?=\s|[؟?!.]|$)|سولانا|دوج\s*کوین|ریپل|کاردانو|رمزارز|کریپتو|ارز\s*دیجیتال|bitcoin|btc|ethereum|eth|usdt|tether|toncoin|\bton\b|solana|\bsol\b|doge|xrp|crypto)/i.test(
      text
    );
  const wantsForex =
    /(دلار|یورو|پوند|لیر|درهم|طلا|سکه|تومان|تومن|نرخ\s*ارز|تبدیل\s*ارز|forex|usd|eur|gbp|try|aed|jpy|exchange\s*rate)/i.test(
      text
    );

  let usdtToman = null;
  if (wantsCrypto || wantsForex) {
    usdtToman = await fetchNobitexUsdtToman();
  }

  if (wantsCrypto) {
    let gotUsdCrypto = false;
    try {
      const resp = await fetchWithTimeout(
        "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,tether,the-open-network,solana,ripple,dogecoin&vs_currencies=usd&include_24hr_change=true"
      );
      if (resp.ok) {
        const d = await resp.json();
        const lines = Object.entries(d).map(
          ([k, v]) => `${k}: $${v.usd} (24h: ${v.usd_24h_change ? v.usd_24h_change.toFixed(2) : 0}%)`
        );
        if (lines.length) {
          parts.push(`Live Crypto (CoinGecko USD):\n${lines.join(" | ")}`);
          gotUsdCrypto = true;
        }
      }
    } catch {
      // fallback to CoinLore
    }

    if (!gotUsdCrypto) {
      try {
        const resp = await fetchWithTimeout("https://api.coinlore.net/api/ticker/?id=90,80,518,48543,58,2");
        if (resp.ok) {
          const arr = await resp.json();
          if (Array.isArray(arr) && arr.length) {
            const lines = arr.map((c) => `${c.symbol}: $${c.price_usd} (24h: ${c.percent_change_24h || 0}%)`);
            parts.push(`Live Crypto (CoinLore USD):\n${lines.join(" | ")}`);
          }
        }
      } catch {
        // ignore
      }
    }

    if (usdtToman) {
      parts.push(`Live Iran Tether Market (Nobitex): 1 USDT = ${usdtToman}`);
    }
  }

  if (wantsForex) {
    try {
      const resp = await fetchWithTimeout(
        "https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,TRY,JPY,CHF,CAD,AUD"
      );
      if (resp.ok) {
        const d = await resp.json();
        const rates = Object.entries(d.rates || {})
          .map(([k, v]) => `1 USD = ${v} ${k}`)
          .join(" | ");
        if (rates) {
          parts.push(`Official ECB Forex (${d.date}): ${rates}`);
        }
      }
    } catch {
      // ignore
    }
    if (!wantsCrypto && usdtToman) {
      parts.push(`Iran Open-Market USD Proxy (Nobitex USDT): 1 USDT ≈ ${usdtToman}`);
    }
  }

  return parts.join("\n");
}

async function fetchWikipediaContext(text) {
  const query = cleanQueryPhrase(
    text,
    /(کیست|چیست|کیه|چیه|تاریخچه|معرفی|بیوگرافی|زندگینامه|توضیح\s*بده|توضیحی\s*بده|ویکی‌پدیا|ویکی\s*پدیا|ویکی|who\s+is|what\s+is|biography\s+of|history\s+of|wikipedia|wiki|tell\s+me\s+about)/gi
  );
  if (!query || query.length < 2) return "";
  const lang = /[\u0600-\u06FF]/.test(query) ? "fa" : "en";
  const res = await queryMediaWikiSummary(query, lang);
  if (!res) return "";
  return `Wikipedia (${res.title}):\n${res.extract.slice(0, 1200)}`;
}

/**
 * Detect relevant live tools from user message and return compact grounded context + optional map pin.
 */
async function gatherSmartToolContext(userText, enabled = true) {
  const dateLine = getLiveDateContext();
  if (!enabled) {
    return { contextBlock: dateLine, locationPin: null, usedTools: [] };
  }

  const text = String(userText || "").trim();
  const usedTools = [];
  const chunks = [dateLine];
  let locationPin = null;

  const urls = extractUrls(text);
  const lower = text.toLowerCase();

  const tasks = [];

  if (urls.length > 0) {
    tasks.push(
      fetchUrlContext(urls).then((res) => {
        if (res) {
          usedTools.push("لینک‌خوان");
          chunks.push(res);
        }
      })
    );
  }

  const isWeather =
    lower.startsWith("/weather") ||
    /(آب\s*و\s*هوا|آب‌وهوا|اب\s*و\s*هوا|ابوهوا|هوای\s+\S+|هواش|پیش‌بینی\s*هوا|پیش\s*بینی\s*هوا|دمای\s+\S+|weather|forecast)/i.test(text);
  if (isWeather) {
    tasks.push(
      fetchWeatherContext(text).then((res) => {
        if (res) {
          usedTools.push("آب‌وهوا");
          chunks.push(res);
        } else {
          chunks.push("Weather lookup ran for user's query, but no matching city could be resolved. Ask the user to mention the exact city name.");
        }
      })
    );
  }

  const isMap =
    lower.startsWith("/map") ||
    /(نقشه\s+\S+|لوکیشن\s+\S+|\S+\s+کجاست|\S+\s+کجاس|مختصات\s+\S+|روی\s+نقشه|where\s+is\s+\S+|location\s+of)/i.test(text);
  if (isMap) {
    tasks.push(
      fetchMapContext(text).then(({ context, locationPin: pin }) => {
        if (context) {
          usedTools.push("نقشه");
          chunks.push(context);
        }
        if (pin) locationPin = pin;
      })
    );
  }

  const isNews =
    lower.startsWith("/news") ||
    /(اخبار|خبرهای|خبر\s*(?:فوری|روز|جدید|درباره|امروز)|تازه‌ترین\s*خبر|چه\s*خبر|latest\s+news|headlines)/i.test(text);
  if (isNews) {
    tasks.push(
      fetchNewsContext(text).then((res) => {
        if (res) {
          usedTools.push("اخبار");
          chunks.push(res);
        }
      })
    );
  }

  const isRecipe =
    lower.startsWith("/recipe") ||
    /(طرز\s*تهیه|دستور\s*(?:پخت|تهیه|غذا|آشپزی|کیک|شیرینی|دسر)|مواد\s*لازم|چطور\s*(?:بپزم|درست\s*کنم)|آشپزی|اشپزی|recipe)/i.test(
      text
    );
  if (isRecipe) {
    tasks.push(
      fetchRecipeContext(text).then((res) => {
        if (res) {
          usedTools.push("آشپزی");
          chunks.push(res);
        }
      })
    );
  }

  const isRates =
    lower.startsWith("/price") ||
    /(بیت\s*کوین|بیت‌کوین|اتریوم|تتر|(?:^|\s)تون\s*کوین(?=\s|[؟?!.]|$)|سولانا|دوج\s*کوین|ریپل|کاردانو|رمزارز|کریپتو|ارز\s*دیجیتال|نرخ\s*ارز|تبدیل\s*ارز|قیمت\s*(?:روز\s*)?(?:دلار|یورو|پوند|لیر|درهم|طلا|سکه|ارز|تتر|بیت|اتریوم|تون|سولانا)|(?:دلار|یورو|پوند|لیر|درهم|تتر|بیت|اتریوم)\s*(?:چند\s*دلاره|چند\s*تومنه|چنده|چقدره|چقدر)|btc|eth|usdt|tether|toncoin|solana|dogecoin|crypto|forex|exchange\s*rate)/i.test(
      text
    );
  if (isRates) {
    tasks.push(
      fetchRatesContext(text).then((res) => {
        if (res) {
          usedTools.push("ارز/رمزارز");
          chunks.push(res);
        }
      })
    );
  }

  const hasConversationalChie = /(نظرت|منظورت|مشکلش|علتش|دلیلش|حالت|اسمت|کارت|ساعت|تاریخ|قضیه|معنیش|تفاوتش)\s*چیه/i.test(text);
  const isWiki =
    lower.startsWith("/wiki") ||
    (!isWeather &&
      !isMap &&
      !isNews &&
      !isRecipe &&
      !isRates &&
      urls.length === 0 &&
      (/(ویکی‌پدیا|ویکی\s*پدیا|(?:^|\s)(?:کیست|چیست|کیه)(?=\s|[؟?!.]|$)|تاریخچه\s+\S+|بیوگرافی\s+\S+|زندگینامه\s+\S+|معرفی\s+\S+|(?:درباره|راجع\s*به|راجب)\s+\S+\s+(?:توضیح|اطلاعات|بگو)|who\s+is\s+|what\s+is\s+)/i.test(
        text
      ) ||
        (!hasConversationalChie && /(?:^|\s)\S+\s+چیه(?=\s|[؟?!.]|$)/i.test(text))));
  if (isWiki) {
    tasks.push(
      fetchWikipediaContext(text).then((res) => {
        if (res) {
          usedTools.push("ویکی‌پدیا");
          chunks.push(res);
        }
      })
    );
  }

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }

  return {
    contextBlock: chunks.join("\n\n"),
    locationPin,
    usedTools,
  };
}

// === src/handlers/chat.js ===
/**
 * Kelex Workspaces & Chat Mode: unified named sessions (Translator or AI Chat),
 * bot-controlled Telegram Private Topics, multi-session memory, and smart live tools.
 */

async function buildChatsMenuPayload(db, userRecord, botUsername = BOT_USERNAME) {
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

function buildSingleChatPayload(userRecord, session, botUsername = BOT_USERNAME, chatAllowed = true, audioAllowed = true) {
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

function buildNewChatTypePayload(chatAllowed = true, audioAllowed = true) {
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

function buildNewChatPromptPayload(sessionType = "chat") {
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
async function createWorkspaceSession({ db, env, userRecord, chatId, title, sessionType = "chat" }) {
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

async function handleChatPrompt({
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

async function handleChatCallbacks(db, env, settings, userRecord, cb, parts, spawnNew = false) {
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

// === src/handlers/commands.js ===
/**
 * Parse translation slash command (/fa, /en, /auto, /to, or any /<iso2>) with optional model & tone modifiers.
 */
function parseTranslateCommand(rawText, hasReply = false, botUsername = BOT_USERNAME) {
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
async function executeTranslation({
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
    modelLabel: usedModel.shortLabel,
    langLabel: langInfo?.fa || targetLang,
    copyText: aiResult.text,
    showModelBadge: userRecord.show_model_badge !== 0,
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
    footerHtml: "",
    replyMarkup: markup,
  });
}

async function handleTranslateCommandMessage(ctx) {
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

// === src/handlers/settings.js ===
/**
 * User personal settings (/settings) and encrypted BYOK key registration.
 */

async function buildSettingsMainPayload(db, env, settings, userRecord) {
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

async function handleSettingsCallbacks(db, env, settings, userRecord, cb, parts, spawnNew = false) {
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

function buildGroupSettingsPayload(groupRecord) {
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

async function handleGroupSettingsCallbacks(db, env, settings, userRecord, cb, parts) {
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

async function handlePendingUserInput(db, env, userRecord, msg) {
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

// === src/handlers/inline.js ===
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
function parseInlineQuery(rawQuery) {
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

async function handleInlineQuery(db, env, iq) {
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

async function handleCallbackQuery(db, env, cb) {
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

// === src/handlers/miniapp.js ===
/**
 * Telegram Mini App for on-device offline voice-to-text using TinyASR (WebAssembly)
 * and the bilingual Persian + English code-switching model (fa.tzf.gz / TZF7).
 *
 * Security:
 * - Bot token NEVER leaves the Worker.
 * - Both /miniapp/audio and /miniapp/result verify Telegram WebApp initData HMAC-SHA256
 *   and ensure initData.user.id matches the job's owner user_id.
 */

const enc = new TextEncoder();

async function hmacSha256(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return new Uint8Array(sig);
}

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyTelegramInitData(initData, botToken) {
  if (!initData || !botToken) return { valid: false, reason: "missing_init_data" };
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get("hash");
    if (!hash) return { valid: false, reason: "missing_hash" };

    const authDate = Number(params.get("auth_date") || 0);
    if (!authDate || Math.floor(Date.now() / 1000) - authDate > 86400) {
      return { valid: false, reason: "expired_init_data" };
    }

    const pairs = [];
    for (const [k, v] of params.entries()) {
      if (k !== "hash") pairs.push(`${k}=${v}`);
    }
    pairs.sort();
    const dataCheckString = pairs.join("\n");

    const secretKey = await hmacSha256(enc.encode("WebAppData"), botToken);
    const expectedHex = toHex(await hmacSha256(secretKey, dataCheckString));
    if (!timingSafeEqualStr(expectedHex, hash.toLowerCase())) {
      return { valid: false, reason: "invalid_signature" };
    }

    const userRaw = params.get("user");
    const user = userRaw ? JSON.parse(userRaw) : null;
    if (!user?.id) return { valid: false, reason: "missing_user" };

    return { valid: true, user };
  } catch {
    return { valid: false, reason: "parse_error" };
  }
}

function renderMiniAppHtml(jobId) {
  const safeJob = String(jobId || "").replace(/[^a-f0-9]/gi, "");
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<title>تبدیل ویس به متن — TinyASR</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
  :root {
    --bg: var(--tg-theme-bg-color, #0f172a);
    --card: var(--tg-theme-secondary-bg-color, #1e293b);
    --text: var(--tg-theme-text-color, #f1f5f9);
    --hint: var(--tg-theme-hint-color, #94a3b8);
    --btn: var(--tg-theme-button-color, #38bdf8);
    --btn-text: var(--tg-theme-button-text-color, #0f172a);
    --ok: #22c55e;
    --err: #ef4444;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Vazirmatn", "Segoe UI", Tahoma, sans-serif;
    background: var(--bg);
    color: var(--text);
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 18px;
  }
  .card {
    width: 100%;
    max-width: 420px;
    background: var(--card);
    border-radius: 20px;
    padding: 24px 20px;
    box-shadow: 0 12px 32px rgba(0,0,0,0.22);
    text-align: center;
  }
  .icon { font-size: 42px; margin-bottom: 10px; }
  h1 { font-size: 18px; font-weight: 700; margin-bottom: 6px; }
  .sub { font-size: 13px; color: var(--hint); margin-bottom: 20px; line-height: 1.6; }
  .status { font-size: 14px; font-weight: 600; margin-bottom: 10px; min-height: 22px; }
  .bar-wrap {
    width: 100%;
    height: 10px;
    background: rgba(148,163,184,0.22);
    border-radius: 999px;
    overflow: hidden;
    margin-bottom: 8px;
  }
  .bar {
    height: 100%;
    width: 0%;
    background: linear-gradient(90deg, #0ea5e9, #38bdf8, #22c55e);
    border-radius: 999px;
    transition: width 0.25s ease;
  }
  .meta { font-size: 12px; color: var(--hint); min-height: 18px; }
  .preview {
    display: none;
    margin-top: 14px;
    padding: 12px;
    background: rgba(15,23,42,0.45);
    border-radius: 12px;
    font-size: 13px;
    line-height: 1.7;
    text-align: right;
    max-height: 140px;
    overflow-y: auto;
    white-space: pre-wrap;
  }
  .err { color: var(--err); font-size: 13px; margin-top: 12px; line-height: 1.6; }
  button {
    display: none;
    margin-top: 16px;
    width: 100%;
    padding: 12px;
    border: none;
    border-radius: 12px;
    background: var(--btn);
    color: var(--btn-text);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
  }
</style>
</head>
<body>
<div class="card">
  <div class="icon">🎙</div>
  <h1>تبدیل ویس به متن</h1>
  <div class="sub">مدل دوزبانه فارسی و انگلیسی TinyASR<br>اجرای کاملاً رایگان و آفلاین روی دستگاه شما</div>
  <div id="status" class="status">در حال آماده‌سازی...</div>
  <div class="bar-wrap"><div id="bar" class="bar"></div></div>
  <div id="meta" class="meta"></div>
  <div id="preview" class="preview"></div>
  <div id="err" class="err"></div>
  <button id="retryBtn" onclick="location.reload()">تلاش مجدد</button>
</div>

<script>
const JOB_ID = "${safeJob}";
const CACHE_NAME = "kelex-tinyasr-v1";
const WASM_URLS = [
  "https://dkaraush.github.io/tinyasr/web/tinyasr.wasm"
];
const VAD_URLS = [
  "https://dkaraush.github.io/tinyasr/models/silero_vad.onnx.gz",
  "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/silero_vad.onnx.gz"
];
// Persian v2 (TZF7): ZWNJ-preserving + colloquial + native English code-switching
const MODEL_URLS = [
  "https://dkaraush.github.io/tinyasr/models/fa.tzf.gz",
  "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/fa.tzf.gz"
];

const tg = window.Telegram && window.Telegram.WebApp;
if (tg) { tg.ready(); tg.expand(); }

const statusEl = document.getElementById("status");
const barEl = document.getElementById("bar");
const metaEl = document.getElementById("meta");
const previewEl = document.getElementById("preview");
const errEl = document.getElementById("err");
const retryBtn = document.getElementById("retryBtn");

function setProgress(pct, label, meta = "") {
  statusEl.textContent = label;
  barEl.style.width = Math.max(0, Math.min(100, pct)) + "%";
  metaEl.textContent = meta;
}

function showError(msg) {
  errEl.textContent = msg;
  retryBtn.style.display = "block";
}

window.addEventListener("error", (ev) => {
  showError("❌ خطای اجرایی: " + (ev.message || "نامشخص"));
});
window.addEventListener("unhandledrejection", (ev) => {
  const r = ev.reason;
  showError("❌ خطا: " + (r && r.message ? r.message : String(r || "نامشخص")));
});

async function gunzip(buf) {
  const b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

async function fetchCachedWithProgress(urls, cacheKey, label, basePct, spanPct) {
  const hasCache = typeof caches !== "undefined";
  if (hasCache) {
    try {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(cacheKey);
      if (hit) {
        setProgress(basePct + spanPct, label, "بارگذاری فوری از حافظه مرورگر");
        return await hit.arrayBuffer();
      }
    } catch {}
  }

  let lastErr = null;
  for (const url of urls) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const total = Number(resp.headers.get("content-length") || 0);
      if (!resp.body || !total) {
        const buf = await resp.arrayBuffer();
        if (hasCache) {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(cacheKey, new Response(buf.slice(0)));
          } catch {}
        }
        return buf;
      }
      const reader = resp.body.getReader();
      const chunks = [];
      let loaded = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        const frac = Math.min(1, loaded / total);
        const mbDone = (loaded / (1024 * 1024)).toFixed(1);
        const mbAll = (total / (1024 * 1024)).toFixed(1);
        setProgress(basePct + frac * spanPct, label, mbDone + " / " + mbAll + " مگابایت (فقط بار اول)");
      }
      const out = new Uint8Array(loaded);
      let off = 0;
      for (const c of chunks) { out.set(c, off); off += c.length; }
      if (hasCache) {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(cacheKey, new Response(out.buffer.slice(0)));
        } catch {}
      }
      return out.buffer;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("خطا در دانلود فایل");
}

async function decodeTo16kMono(arrayBuf) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
  const duration = decoded.duration;
  const targetRate = 16000;
  const frameCount = Math.ceil(duration * targetRate);
  const offline = new OfflineAudioContext(1, frameCount, targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  try { await ctx.close(); } catch {}
  return rendered.getChannelData(0);
}

function createWasmRunner(wasmBuf) {
  const mod = new WebAssembly.Module(wasmBuf);
  const inst = new WebAssembly.Instance(mod, { env: { now: () => performance.now() / 1000 } });
  const x = inst.exports;
  const MEM = x.memory;
  const mem = () => new Uint8Array(MEM.buffer);
  const put = (b) => { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; };
  const cstr = (s) => put(new TextEncoder().encode(s + "\\0"));
  const free = ([p, n]) => x.tinyasr_dealloc(p, n);
  const str = (p) => {
    if (!p) return "";
    const m = mem();
    let e = p;
    while (m[e]) e++;
    return new TextDecoder().decode(m.slice(p, e));
  };
  const withPcm = (a, fn) => {
    const p = x.tinyasr_alloc(a.length * 4);
    new Float32Array(MEM.buffer, p, a.length).set(a);
    try { return fn(p); } finally { x.tinyasr_dealloc(p, a.length * 4); }
  };
  return { x, put, cstr, free, str, withPcm };
}

async function main() {
  try {
    if (!JOB_ID) throw new Error("شناسه فایل ویس نامعتبر است.");
    const t0 = performance.now();
    const initData = (tg && tg.initData) || "";

    setProgress(2, "در حال دانلود موتور صوتی (بار اول)...");
    const [wasmBuf, vadGz, modelGz] = await Promise.all([
      fetchCachedWithProgress(WASM_URLS, "/_tinyasr/tinyasr.wasm", "دانلود موتور صوتی...", 2, 8),
      fetchCachedWithProgress(VAD_URLS, "/_tinyasr/silero_vad.onnx.gz", "دانلود تشخیص صدا...", 10, 6),
      fetchCachedWithProgress(MODEL_URLS, "/_tinyasr/fa.tzf.gz", "دانلود مدل فارسی-انگلیسی (بار اول)...", 16, 44),
    ]);

    setProgress(62, "در حال دریافت فایل ویس از سرور...");
    const audioResp = await fetch("/miniapp/audio?job=" + encodeURIComponent(JOB_ID), {
      headers: { "X-Telegram-Init-Data": initData },
    });
    if (!audioResp.ok) {
      const txt = await audioResp.text().catch(() => "");
      throw new Error("خطا در دریافت ویس (" + audioResp.status + "): " + txt.slice(0, 120));
    }
    const rawAudio = await audioResp.arrayBuffer();

    setProgress(68, "در حال آماده‌سازی صدا (16kHz مونو)...");
    const pcm = await decodeTo16kMono(rawAudio);
    const totalSec = pcm.length / 16000;

    setProgress(74, "در حال بارگذاری مدل در حافظه...");
    const vadBuf = await gunzip(vadGz);
    const modelBuf = await gunzip(modelGz);
    const r = createWasmRunner(wasmBuf);
    const a = r.put(new Uint8Array(modelBuf));
    const v = r.put(new Uint8Array(vadBuf));
    const errPtr = r.x.tinyasr_alloc(256);
    const modelPtr = r.x.tinyasr_load(a[0], a[1], v[0], v[1], errPtr, 256);
    r.free(a); r.free(v);
    const loadErr = r.str(errPtr);
    r.x.tinyasr_dealloc(errPtr, 256);
    if (!modelPtr) throw new Error(loadErr || "بارگذاری مدل TinyASR ناموفق بود.");

    setProgress(78, "در حال تبدیل ویس به متن...", totalSec.toFixed(1) + " ثانیه صدا");
    const langPtr = r.cstr("fa");
    const fErr = r.x.tinyasr_alloc(512);
    const filePtr = r.x.tinyasr_file_new(modelPtr, langPtr[0], 1, fErr, 512);
    r.free(langPtr);
    const startErr = r.str(fErr);
    r.x.tinyasr_dealloc(fErr, 512);
    if (!filePtr) throw new Error(startErr || "شروع پردازش صوت ناموفق بود.");

    const words = [];
    const drain = () => {
      for (let p; (p = r.x.tinyasr_file_next(filePtr));) {
        const ws = JSON.parse(r.str(p) || "[]");
        for (const w of ws) words.push(w);
        const doneSec = r.x.tinyasr_file_position(filePtr);
        const frac = totalSec > 0 ? Math.min(1, doneSec / totalSec) : 1;
        setProgress(78 + frac * 17, "در حال تبدیل ویس به متن...", Math.round(frac * 100) + "%");
      }
    };

    const chunk = 80000;
    for (let off = 0; off < pcm.length; off += chunk) {
      const sub = pcm.subarray(off, Math.min(off + chunk, pcm.length));
      r.withPcm(sub, (p) => r.x.tinyasr_file_push(filePtr, p, sub.length));
      drain();
      await new Promise((res) => setTimeout(res, 0));
    }
    r.x.tinyasr_file_finish(filePtr);
    drain();
    r.x.tinyasr_file_free(filePtr);

    let transcript = "";
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (typeof w === "string") {
        transcript += (i && transcript && !transcript.endsWith("\\n") ? " " : "") + w;
      } else if (w && typeof w.text === "string") {
        if (w.text === "\\n" || w.text === "\\n\\n") transcript += w.text;
        else transcript += (i && !w.join && transcript && !transcript.endsWith("\\n") ? " " : "") + w.text;
      }
    }
    transcript = transcript.trim();
    const elapsedSec = ((performance.now() - t0) / 1000).toFixed(1);

    if (!transcript) {
      throw new Error("متن یا گفتار واضحی در این ویس تشخیص داده نشد.");
    }

    previewEl.textContent = transcript;
    previewEl.style.display = "block";
    setProgress(97, "در حال ارسال متن به چت...");

    const sendResp = await fetch("/miniapp/result", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
      body: JSON.stringify({ job: JOB_ID, text: transcript, elapsedSec }),
    });
    if (!sendResp.ok) {
      const txt = await sendResp.text().catch(() => "");
      throw new Error("خطا در ارسال نتیجه (" + sendResp.status + "): " + txt.slice(0, 120));
    }

    setProgress(100, "✅ متن با موفقیت به چت ارسال شد!", elapsedSec + " ثانیه");
    setTimeout(() => { if (tg) tg.close(); }, 600);
  } catch (e) {
    showError("❌ " + (e && e.message ? e.message : String(e)));
  }
}

main();
</script>
</body>
</html>`;
}

async function handleMiniAppRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const db = env.DB;
  const token = env.TELEGRAM_BOT_TOKEN;

  if (request.method === "GET" && path === "/miniapp") {
    const jobId = url.searchParams.get("job") || "";
    return new Response(renderMiniAppHtml(jobId), {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  if (request.method === "GET" && path === "/miniapp/audio") {
    const jobId = url.searchParams.get("job") || "";
    const initData = request.headers.get("X-Telegram-Init-Data") || "";
    const auth = await verifyTelegramInitData(initData, token);
    if (!auth.valid) {
      return new Response(`Unauthorized: ${auth.reason}`, { status: 403 });
    }
    const job = await getMiniAppJob(db, jobId);
    if (!job) return new Response("Job not found or expired", { status: 404 });
    if (String(job.user_id) !== String(auth.user.id)) {
      return new Response("Forbidden", { status: 403 });
    }

    const fileRes = await callTelegram(token, "getFile", { file_id: job.file_id });
    const filePath = fileRes?.result?.file_path;
    if (!fileRes?.ok || !filePath) {
      return new Response("Failed to locate file on Telegram", { status: 502 });
    }
    const dlResp = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
    if (!dlResp.ok) {
      return new Response("Failed to download file from Telegram", { status: 502 });
    }
    return new Response(dlResp.body, {
      status: 200,
      headers: {
        "Content-Type": job.mime_type || "audio/ogg",
        "Cache-Control": "no-store",
      },
    });
  }

  if (request.method === "POST" && path === "/miniapp/result") {
    const body = await request.json().catch(() => null);
    if (!body?.job || !body?.text) {
      return new Response("Invalid payload", { status: 400 });
    }
    const initData = request.headers.get("X-Telegram-Init-Data") || body.initData || "";
    const auth = await verifyTelegramInitData(initData, token);
    if (!auth.valid) {
      return new Response(`Unauthorized: ${auth.reason}`, { status: 403 });
    }
    const job = await getMiniAppJob(db, body.job);
    if (!job) return new Response("Job not found or expired", { status: 404 });
    if (String(job.user_id) !== String(auth.user.id)) {
      return new Response("Forbidden", { status: 403 });
    }
    if (job.status === "done") {
      return Response.json({ ok: true, alreadySent: true });
    }

    const text = String(body.text).trim().slice(0, 12000);
    const elapsedSec = body.elapsedSec ? String(body.elapsedSec).slice(0, 10) : "";
    const modelBtnLabel = elapsedSec ? `📱 TinyASR • ⏱ ${elapsedSec}s` : "📱 TinyASR (آفلاین)";
    const copyBtn = buildCopyButton(text);

    const retryId = await saveRetryCache(db, {
      userId: job.user_id,
      chatId: job.chat_id,
      threadId: job.thread_id,
      replyToMsgId: job.reply_to_msg_id,
      kind: "translate",
      targetLang: "fa",
      tone: "natural",
      textPayload: text.slice(0, 8000),
    });

    const topRow = [...(copyBtn ? [copyBtn] : []), { text: modelBtnLabel, callback_data: "sp:st:menu" }];
    const markup = {
      inline_keyboard: [
        topRow,
        [
          { text: "🇮🇷 ترجمه فارسی", callback_data: `qt:${retryId}:fa` },
          { text: "🇬🇧 ترجمه انگلیسی", callback_data: `qt:${retryId}:en` },
        ],
        [{ text: "🏠 خانه", callback_data: "sp:nav:home" }],
      ],
    };

    await deliverLongHtml({
      token,
      chatId: job.chat_id,
      threadId: job.thread_id,
      replyToMessageId: job.reply_to_msg_id,
      bodyText: text,
      asMarkdownHtml: false,
      footerHtml: "",
      replyMarkup: markup,
    });

    await markMiniAppJobDone(db, job.id);
    return Response.json({ ok: true });
  }

  return new Response("Not Found", { status: 404 });
}

// === src/index.js ===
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
