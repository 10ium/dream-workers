/**
 * Core configuration: supported AI models, ISO 639-1 languages, tones, and defaults.
 */

export const BOT_NAME = "Kelex";
export const BOT_USERNAME = "KelexAibot";

/**
 * Default global settings seeded into D1 on first access.
 * Safe-by-default: allowlist protects owner quotas until owner opens access.
 */
export const DEFAULT_GLOBAL_SETTINGS = {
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
export const MODELS = {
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

export const MODEL_KEYS = Object.keys(MODELS);

/**
 * Resolve any short model alias (case-insensitive) to a canonical model key.
 */
export function resolveModelAlias(token) {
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
export const TONES = {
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

export function resolveToneAlias(token) {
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
export const POPULAR_LANGUAGES = [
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

export const ISO_LANGUAGES = {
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

export function getLanguageInfo(code) {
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
export function resolveSmartTargetLang(text, preferredOut = "bi") {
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
