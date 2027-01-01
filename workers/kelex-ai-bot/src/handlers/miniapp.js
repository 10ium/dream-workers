import { timingSafeEqualStr } from "../crypto.js";
import { getMiniAppJob, markMiniAppJobDone, saveRetryCache } from "../db.js";
import { escapeHtml } from "../formatter.js";
import { callTelegram, deliverLongHtml } from "../telegram.js";
import { buildCopyButton } from "./shared.js";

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

export async function verifyTelegramInitData(initData, botToken) {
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

export function renderMiniAppHtml(jobId) {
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
  // Pad 0.8s leading silence + 0.6s trailing silence so Silero VAD never clips the opening words
  const leadSec = 0.8;
  const trailSec = 0.6;
  const frameCount = Math.ceil((duration + leadSec + trailSec) * targetRate);
  const offline = new OfflineAudioContext(1, frameCount, targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(leadSec);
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

export async function handleMiniAppRequest(request, env) {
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
