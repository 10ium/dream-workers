/**
 * Telegram Proxy & Config Master System v7.0.0 (Hardened, Semantic Dedup & Dashboard Edition)
 * Features:
 * - Updated protocol suite synced with VPN Core Documentation (2027-01-01):
 *   VMess, VLESS (Reality/Vision/XHTTP/vlessRoute), Trojan, SS/SS2022, SSR, Hysteria, Hysteria2,
 *   TUIC, Juicity, Snell (v1-v6), AnyTLS, Mieru, Naive, Sudoku/tsudoku, ShadowQUIC, MASQUE,
 *   SSH, WireGuard/WARP/AmneziaWG, SOCKS, HTTP/HTTPS, Cloudflare (virtual tag)
 * - Semantic connection-impact deduplication (ignores remarks, bandwidth hints, param order)
 * - Compact 64-bit hash history in KV (drastically lower storage & faster parsing)
 * - Character-based auto-chunking (safe under Telegram 4096 char limit)
 * - Base64 & URL-safe Base64 subscription decoding
 * - Fixed-window Rate Limiting (resetAt window, no infinite lockout)
 * - Strict HTML escaping (Telegram & Admin Panel XSS protection)
 * - Webhook secret token verification (env.WEBHOOK_SECRET or auto-generated in KV)
 * - Timing-safe Basic Auth (checks username + password, explicit missing password check)
 * - Cache API caching + concurrent Promise.allSettled fetching + AbortController timeouts
 * - Batched SystemLogger (single KV write per invocation)
 * - Bot UX: Refresh/More button, Inline Mode (@bot), Mixed ALL protocols, auto-delete loading msg
 * - Channel UX: Editable header/footer templates, Shamsi date & time placeholders
 * - Web Panel: Live stats dashboard, per-source live tester, labeled/priority/toggleable sources,
 *   Export/Import JSON backup, Webhook Info & Delete Webhook, mobile-friendly RTL UI, full log styles
 */

// ==========================================
// لیست کامل پروتکل‌ها (همگام با مستندات هسته‌ها)
// ==========================================
const ALL_PROTOCOLS = [
  'vless', 'vmess', 'trojan', 'ss', 'ssr', 'hysteria2', 'hysteria', 'tuic',
  'juicity', 'snell', 'anytls', 'mieru', 'naive', 'sudoku', 'shadowquic',
  'masque', 'ssh', 'wireguard', 'socks', 'http', 'cloudflare'
];

// نگاشت پیشوندها و نام‌های مستعار به پروتکل استاندارد
const PROTOCOL_ALIASES = {
  'hy2': 'hysteria2',
  'wg': 'wireguard',
  'warp': 'wireguard',
  'amneziawg': 'wireguard',
  'awg': 'wireguard',
  'socks4': 'socks',
  'socks4a': 'socks',
  'socks5': 'socks',
  'socks5h': 'socks',
  'https': 'http',
  'mierus': 'mieru',
  'tsudoku': 'sudoku',
  'naive+https': 'naive',
  'naive+quic': 'naive'
};

// مرتب‌سازی پیشوندها از طولانی‌تر به کوتاه‌تر برای تشخیص دقیق (مثل https قبل از http و hysteria2 قبل از hysteria)
const SORTED_PROTOCOL_PREFIXES = [...ALL_PROTOCOLS, ...Object.keys(PROTOCOL_ALIASES)]
  .filter(p => p !== 'cloudflare')
  .sort((a, b) => b.length - a.length);

// حالت پیش‌فرض پروتکل‌ها
const DEFAULT_PROTOCOLS_STATE = {};
ALL_PROTOCOLS.forEach(p => {
  DEFAULT_PROTOCOLS_STATE[p] = {
    enabled: ['vless', 'vmess', 'trojan', 'hysteria2', 'wireguard', 'cloudflare'].includes(p),
    qty: 2
  };
});

// تنظیمات پیش‌فرض سیستم
const DEFAULT_SETTINGS = {
  bot_mode_enabled: true,
  channel_mode_enabled: true,
  channel_id: "",
  admin_chat_id: "",
  rl_enabled: false,
  rl_time: 60, // دقیقه
  rl_reqs: 5,
  post_qty: 10,
  cache_ttl_min: 5, // دقیقه کش سورس‌ها در Cache API
  fetch_timeout_ms: 10000, // تایم‌اوت درخواست‌های خروجی
  channel_proxy_header: "🚀 <b>پروکسی‌های جدید تلگرام</b>\n📅 {date} | 🕒 {time}",
  channel_proxy_footer: "🔗 برای اتصال روی هر لینک ضربه بزنید.",
  channel_config_header: "🌐 <b>کانفیگ‌های جدید</b>\n📅 {date} | 🕒 {time}",
  channel_config_footer: "👇 <i>برای کپی روی متن بالا کلیک کنید</i>",
  sources: [
    {
      label: "VpnClashFa TG Proxies",
      url: "https://raw.githubusercontent.com/10ium/VpnClashFaCollector/main/sub/all/tg.txt",
      priority: "high",
      enabled: true
    }
  ],
  config_sources: [
    {
      label: "VpnClashFa Ping Passed",
      url: "https://raw.githubusercontent.com/10ium/VpnClashFaCollector/main/sub/tested/ping_passed.txt",
      priority: "high",
      enabled: true
    }
  ],
  protocols: DEFAULT_PROTOCOLS_STATE
};

const MAX_TELEGRAM_TEXT_LEN = 3800; // حاشیه امن زیر سقف 4096 تلگرام
const MAX_PROXY_HISTORY = 3000;
const MAX_CONFIG_HISTORY = 5000;
const MAX_LOGS = 80;
const CACHE_BASE_URL = "https://cache.internal/tg-proxy-assistant/v7";

// ==========================================
// توابع کمکی عمومی (امنیت، زمان، هش، Escaping)
// ==========================================

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (ab[i] || 0) ^ (bb[i] || 0);
  }
  return diff === 0;
}

function getShamsiDateTime() {
  const now = new Date();
  let date = "";
  let time = "";
  try {
    date = new Intl.DateTimeFormat("fa-IR", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(now);
    time = new Intl.DateTimeFormat("fa-IR", {
      timeZone: "Asia/Tehran",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(now);
  } catch {
    const iso = now.toISOString();
    date = iso.slice(0, 10);
    time = iso.slice(11, 16);
  }
  return { date, time, full: `${date} - ${time}` };
}

function formatTemplate(template, fallback) {
  const base = (typeof template === "string" && template.trim()) ? template : fallback;
  const { date, time } = getShamsiDateTime();
  return base.replace(/\{date\}/g, date).replace(/\{time\}/g, time);
}

// هش سریع و قطعی ۶۴-بیتی (Dual FNV-1a) برای ذخیره فشرده و بدون برخورد تاریخچه در KV
function shortHash(input) {
  const str = String(input || "");
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c + i) & 0xffff;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const p2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `${p1}${p2}`;
}

function safeDecodeBase64(str) {
  try {
    let normalized = String(str || "").trim().replace(/-/g, "+").replace(/_/g, "/");
    normalized = normalized.replace(/\s+/g, "");
    if (!normalized) return null;
    while (normalized.length % 4 !== 0) normalized += "=";
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    return null;
  }
}

function maybeDecodeBase64Subscription(rawText) {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return { text: "", isBase64: false };
  // اگر خودش لینک پروتکل یا پروکسی دارد، متن ساده است
  if (/(tg:\/\/|https?:\/\/t\.me\/|[a-z0-9+.-]+:\/\/)/i.test(trimmed)) {
    return { text: trimmed, isBase64: false };
  }
  const compact = trimmed.replace(/\s+/g, "");
  if (compact.length < 16 || !/^[A-Za-z0-9+/=_-]+$/.test(compact)) {
    return { text: trimmed, isBase64: false };
  }
  const decoded = safeDecodeBase64(compact);
  if (decoded && /(tg:\/\/|https?:\/\/t\.me\/|[a-z0-9+.-]+:\/\/)/i.test(decoded)) {
    return { text: decoded, isBase64: true };
  }
  return { text: trimmed, isBase64: false };
}

function normalizeSourceList(list, fallbackLabel = "Source") {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  list.forEach((item, idx) => {
    if (typeof item === "string") {
      const url = item.trim();
      if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) return;
      seen.add(url);
      out.push({
        label: `${fallbackLabel} ${idx + 1}`,
        url,
        priority: "normal",
        enabled: true
      });
    } else if (item && typeof item === "object") {
      const url = String(item.url || "").trim();
      if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) return;
      seen.add(url);
      out.push({
        label: String(item.label || `${fallbackLabel} ${idx + 1}`).trim().slice(0, 60),
        url,
        priority: item.priority === "high" ? "high" : "normal",
        enabled: item.enabled !== false
      });
    }
  });
  return out;
}

function getEnabledSourcesSorted(list) {
  return normalizeSourceList(list)
    .filter(s => s.enabled)
    .sort((a, b) => (a.priority === "high" ? 0 : 1) - (b.priority === "high" ? 0 : 1));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), Math.max(1000, timeoutMs));
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(id);
  }
}

function cleanLink(link) {
  return String(link || "").trim().replace(/[()\[\]\s!.,;'"]+$/, "");
}

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

// تکه‌تکه‌کردن هوشمند بر اساس طول واقعی کاراکترهای پیام (نه فقط تعداد آیتم)
function buildChunkedMessages(items, header, footer, formatter, maxLen = MAX_TELEGRAM_TEXT_LEN) {
  const messages = [];
  const head = header ? `${header}\n\n` : "";
  const foot = footer ? `\n\n${footer}` : "";
  const overhead = head.length + foot.length;

  let chunkItems = [];
  let chunkLines = [];
  let chunkLen = 0;

  for (const item of items) {
    const line = formatter(item);
    const extra = chunkLines.length > 0 ? 2 : 0; // حداکثر فاصله بین خطوط
    if (chunkLines.length > 0 && (overhead + chunkLen + extra + line.length) > maxLen) {
      messages.push({ chunkItems, chunkLines });
      chunkItems = [];
      chunkLines = [];
      chunkLen = 0;
    }
    chunkItems.push(item);
    chunkLines.push(line);
    chunkLen += line.length + extra;
  }
  if (chunkItems.length > 0) {
    messages.push({ chunkItems, chunkLines });
  }
  return messages;
}

// ==========================================
// کلاس لاگر با بافر (کاهش شدید KV Write)
// ==========================================
class SystemLogger {
  constructor(env, ctx, settings = null) {
    this.env = env;
    this.ctx = ctx;
    this.settings = settings;
    this.buffer = [];
    this.alerts = [];
  }

  log(level, message, notifyAdmin = false) {
    const normalizedLevel = ["INFO", "WARN", "ERROR", "CRITICAL"].includes(level) ? level : "INFO";
    const { full } = getShamsiDateTime();
    this.buffer.push({
      ts: full,
      level: normalizedLevel,
      msg: String(message || "").slice(0, 500)
    });

    if ((notifyAdmin || normalizedLevel === "CRITICAL") && this.settings && this.settings.admin_chat_id && this.env.BOT_TOKEN) {
      this.alerts.push(`⚠️ <b>هشدار سیستم (${escapeHtml(normalizedLevel)})</b>\n\n${escapeHtml(message)}`);
    }
  }

  async flush() {
    const tasks = [];
    if (this.env.PROXY_KV && this.buffer.length > 0) {
      tasks.push(this._flushLogsToKV());
    }
    if (this.alerts.length > 0 && this.settings && this.settings.admin_chat_id && this.env.BOT_TOKEN) {
      const merged = this.alerts.slice(0, 5).join("\n\n---\n\n");
      tasks.push(sendTelegramMessage(this.env.BOT_TOKEN, this.settings.admin_chat_id, merged));
    }
    this.buffer = [];
    this.alerts = [];
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  }

  async _flushLogsToKV() {
    const batch = this.buffer.slice();
    try {
      let logs = await this.env.PROXY_KV.get("system_logs", { type: "json" });
      if (!Array.isArray(logs)) logs = [];
      const merged = [...batch.reverse(), ...logs].slice(0, MAX_LOGS);
      await this.env.PROXY_KV.put("system_logs", JSON.stringify(merged));
    } catch (e) {
      if (e && e.message && e.message.toLowerCase().includes("limit") && this.settings && this.settings.admin_chat_id && this.env.BOT_TOKEN) {
        await sendTelegramMessage(
          this.env.BOT_TOKEN,
          this.settings.admin_chat_id,
          "🚨 <b>هشدار بحرانی:</b> محدودیت نوشتن دیتابیس کلادفلر (KV Limits) پر شده است!"
        );
      }
    }
  }

  async clear() {
    this.buffer = [];
    if (this.env.PROXY_KV) await this.env.PROXY_KV.delete("system_logs");
  }
}

// ==========================================
// تشخیص پروتکل و نرمال‌سازی هوشمند (Deduplication)
// ==========================================

function detectCanonicalProtocol(line) {
  const lower = String(line || "").trim().toLowerCase();
  for (const prefix of SORTED_PROTOCOL_PREFIXES) {
    if (lower.startsWith(`${prefix}://`)) {
      return PROTOCOL_ALIASES[prefix] || prefix;
    }
  }
  return null;
}

function fixWireguardConfig(link) {
  if (!/^(wireguard|wg|warp|amneziawg|awg):\/\//i.test(link)) return link;
  try {
    const match = link.match(/^(wireguard|wg|warp|amneziawg|awg):\/\//i);
    if (!match) return link;
    const originalProto = match[0];
    const dummyUrlStr = link.replace(originalProto, "http://");
    const url = new URL(dummyUrlStr);

    let pubKey =
      url.searchParams.get("public-key") ||
      url.searchParams.get("peer_public_key") ||
      url.searchParams.get("publicKey") ||
      url.searchParams.get("publickey");
    let privKey =
      url.username ||
      url.searchParams.get("privateKey") ||
      url.searchParams.get("private-key") ||
      url.searchParams.get("privatekey");

    if (!pubKey || !privKey) {
      for (const [k, v] of url.searchParams.entries()) {
        const lowerK = k.toLowerCase().replace(/[-_]/g, "");
        if (!pubKey && lowerK === "publickey") pubKey = v;
        if (!privKey && lowerK === "privatekey") privKey = v;
      }
    }

    if (!pubKey) {
      pubKey = "bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=";
      url.searchParams.set("publicKey", pubKey);
    }

    return url.toString().replace(/^http:\/\//i, originalProto);
  } catch {
    return link;
  }
}

function isBehindCloudflare(link) {
  const cfSuffixes = [
    ".workers.dev",
    ".pages.dev",
    ".trycloudflare.com",
    ".cfargotunnel.com",
    ".cloudflare.com",
    ".cloudflare.net",
    ".cloudflareclient.com"
  ];
  const checkDomain = (d) => {
    if (!d) return false;
    const lowerD = String(d).toLowerCase().trim().replace(/\.$/, "");
    if (!lowerD) return false;
    return cfSuffixes.some(s => lowerD === s.slice(1) || lowerD.endsWith(s));
  };

  try {
    const lower = link.toLowerCase();
    if (lower.startsWith("vmess://")) {
      const decoded = safeDecodeBase64(link.slice(8).split("#")[0]);
      if (!decoded) return false;
      const data = JSON.parse(decoded);
      return checkDomain(data.add) || checkDomain(data.host) || checkDomain(data.sni);
    }
    if (lower.startsWith("ssr://") || lower.startsWith("ss://")) {
      // برای ss/ssr فقط اگر host یا plugin host روی کلادفلر باشد
      const dummy = link.replace(/^[a-z0-9+.-]+:\/\//i, "http://");
      const parsed = new URL(dummy);
      const plugin = parsed.searchParams.get("plugin") || "";
      return checkDomain(parsed.hostname) || checkDomain(parsed.searchParams.get("sni")) ||
        cfSuffixes.some(s => plugin.toLowerCase().includes(s));
    }
    const dummyUrlStr = link.replace(/^[a-z0-9+.-]+:\/\//i, "http://");
    const parsed = new URL(dummyUrlStr);
    return (
      checkDomain(parsed.hostname) ||
      checkDomain(parsed.searchParams.get("sni")) ||
      checkDomain(parsed.searchParams.get("host")) ||
      checkDomain(parsed.searchParams.get("peer")) ||
      checkDomain(parsed.searchParams.get("authority"))
    );
  } catch {
    return false;
  }
}

// استخراج دقیق فیلدهای موثر در اتصال (بدون پارامترهای تزئینی مثل #remark, up/down, spx)
function extractCanonicalConfigObject(rawLink) {
  const link = String(rawLink || "").trim();
  const proto = detectCanonicalProtocol(link);
  if (!proto) return null;

  const setIf = (obj, k, v) => {
    if (v === undefined || v === null) return;
    const s = String(v).trim();
    if (s !== "") obj[k] = s;
  };

  const getLowerParam = (params, ...keys) => {
    for (const k of keys) {
      const direct = params.get(k);
      if (direct !== null && direct !== "") return direct;
    }
    const lowerMap = new Map();
    for (const [k, v] of params.entries()) {
      lowerMap.set(k.toLowerCase().replace(/[-_]/g, ""), v);
    }
    for (const k of keys) {
      const hit = lowerMap.get(k.toLowerCase().replace(/[-_]/g, ""));
      if (hit !== undefined && hit !== "") return hit;
    }
    return "";
  };

  try {
    // 1) VMess JSON Base64
    if (proto === "vmess") {
      const b64Part = link.slice(8).split("#")[0];
      const decoded = safeDecodeBase64(b64Part);
      if (decoded) {
        const d = JSON.parse(decoded);
        const obj = { proto: "vmess" };
        setIf(obj, "server", String(d.add || "").toLowerCase());
        setIf(obj, "port", String(parseInt(d.port, 10) || 443));
        setIf(obj, "uuid", d.id);
        setIf(obj, "aid", String(parseInt(d.aid, 10) || 0));
        setIf(obj, "cipher", String(d.scy || "auto").toLowerCase());
        setIf(obj, "net", String(d.net || "tcp").toLowerCase());
        setIf(obj, "type", String(d.type || "none").toLowerCase());
        setIf(obj, "host", String(d.host || "").toLowerCase());
        setIf(obj, "path", d.path || (obj.net === "ws" ? "/" : ""));
        setIf(obj, "tls", String(d.tls || "").toLowerCase());
        setIf(obj, "sni", String(d.sni || "").toLowerCase());
        setIf(obj, "alpn", d.alpn);
        setIf(obj, "fp", String(d.fp || "").toLowerCase());
        return obj;
      }
    }

    // 2) SSR Base64
    if (proto === "ssr") {
      const decoded = safeDecodeBase64(link.slice(6).split("#")[0]);
      if (decoded) {
        const [mainPart, queryPart = ""] = decoded.split("/?");
        const parts = mainPart.split(":");
        if (parts.length >= 6) {
          const obj = {
            proto: "ssr",
            server: parts[0].toLowerCase(),
            port: String(parseInt(parts[1], 10) || 0),
            ssr_proto: parts[2].toLowerCase(),
            method: parts[3].toLowerCase(),
            obfs: parts[4].toLowerCase(),
            password: safeDecodeBase64(parts[5]) || parts[5]
          };
          const q = new URLSearchParams(queryPart);
          const obfsParam = safeDecodeBase64(q.get("obfsparam") || "");
          const protoParam = safeDecodeBase64(q.get("protoparam") || "");
          setIf(obj, "obfsparam", obfsParam);
          setIf(obj, "protoparam", protoParam);
          // remarks و group عمداً نادیده گرفته می‌شوند
          return obj;
        }
      }
    }

    // 3) Shadowsocks (SIP002 & Legacy)
    if (proto === "ss") {
      const withoutHash = link.slice(5).split("#")[0];
      const [body, query = ""] = withoutHash.split("?");
      const params = new URLSearchParams(query);
      let userinfo = "";
      let hostPort = "";
      if (body.includes("@")) {
        const atIdx = body.lastIndexOf("@");
        userinfo = body.slice(0, atIdx);
        hostPort = body.slice(atIdx + 1);
        const maybeCred = safeDecodeBase64(userinfo);
        if (maybeCred && maybeCred.includes(":")) userinfo = maybeCred;
        else userinfo = decodeURIComponent(userinfo);
      } else {
        const decodedLegacy = safeDecodeBase64(body);
        if (decodedLegacy && decodedLegacy.includes("@")) {
          const atIdx = decodedLegacy.lastIndexOf("@");
          userinfo = decodedLegacy.slice(0, atIdx);
          hostPort = decodedLegacy.slice(atIdx + 1);
        }
      }
      if (hostPort) {
        const parsedHost = new URL(`http://${hostPort}`);
        const colonIdx = userinfo.indexOf(":");
        const method = colonIdx > -1 ? userinfo.slice(0, colonIdx).toLowerCase() : "";
        const password = colonIdx > -1 ? userinfo.slice(colonIdx + 1) : userinfo;
        const obj = {
          proto: "ss",
          server: parsedHost.hostname.toLowerCase(),
          port: parsedHost.port || "80"
        };
        setIf(obj, "method", method);
        setIf(obj, "password", password);
        setIf(obj, "plugin", params.get("plugin"));
        setIf(obj, "uot", getLowerParam(params, "uot"));
        return obj;
      }
    }

    // 4) استاندارد URI (VLESS, Trojan, Hy2, Hy1, TUIC, WireGuard, Snell, AnyTLS, ...)
    const stripped = link.replace(/^[a-z0-9+.-]+:\/\//i, "http://");
    const url = new URL(stripped);
    const p = url.searchParams;

    const obj = {
      proto,
      server: url.hostname.toLowerCase(),
      port: url.port || (proto === "http" ? "80" : "443")
    };

    const user = decodeURIComponent(url.username || "");
    const pass = decodeURIComponent(url.password || "");

    if (proto === "vless") {
      setIf(obj, "uuid", user.toLowerCase()); // پسوند :abcd برای vlessRoute حفظ می‌شود
      setIf(obj, "flow", getLowerParam(p, "flow").toLowerCase());
      setIf(obj, "encryption", (getLowerParam(p, "encryption") || "none").toLowerCase());
      const sec = (getLowerParam(p, "security") || "none").toLowerCase();
      setIf(obj, "security", sec);
      setIf(obj, "sni", getLowerParam(p, "sni", "peer", "serverName").toLowerCase());
      setIf(obj, "pbk", getLowerParam(p, "pbk", "publicKey", "public-key"));
      setIf(obj, "sid", getLowerParam(p, "sid", "shortId", "short-id").toLowerCase());
      setIf(obj, "fp", getLowerParam(p, "fp", "fingerprint").toLowerCase());
      const net = (getLowerParam(p, "type", "net") || "tcp").toLowerCase();
      setIf(obj, "net", net);
      setIf(obj, "path", decodeURIComponent(getLowerParam(p, "path") || (net === "ws" ? "/" : "")));
      setIf(obj, "host", getLowerParam(p, "host", "authority").toLowerCase());
      setIf(obj, "serviceName", getLowerParam(p, "serviceName", "service_name", "grpc-service-name"));
      setIf(obj, "mode", getLowerParam(p, "mode").toLowerCase());
      setIf(obj, "headerType", getLowerParam(p, "headerType").toLowerCase());
      setIf(obj, "alpn", getLowerParam(p, "alpn").toLowerCase());
      setIf(obj, "extra", getLowerParam(p, "extra"));
      // spx و #remark عمداً نادیده گرفته می‌شوند
      return obj;
    }

    if (proto === "trojan") {
      setIf(obj, "password", user || pass);
      setIf(obj, "sni", getLowerParam(p, "sni", "peer", "serverName").toLowerCase());
      setIf(obj, "security", (getLowerParam(p, "security") || "tls").toLowerCase());
      const net = (getLowerParam(p, "type", "net") || "tcp").toLowerCase();
      setIf(obj, "net", net);
      setIf(obj, "path", decodeURIComponent(getLowerParam(p, "path") || (net === "ws" ? "/" : "")));
      setIf(obj, "host", getLowerParam(p, "host").toLowerCase());
      setIf(obj, "serviceName", getLowerParam(p, "serviceName", "service_name"));
      setIf(obj, "alpn", getLowerParam(p, "alpn").toLowerCase());
      setIf(obj, "fp", getLowerParam(p, "fp", "fingerprint").toLowerCase());
      return obj;
    }

    if (proto === "hysteria2") {
      setIf(obj, "password", user ? (pass ? `${user}:${pass}` : user) : getLowerParam(p, "auth", "password"));
      setIf(obj, "sni", getLowerParam(p, "sni", "peer").toLowerCase());
      setIf(obj, "obfs", getLowerParam(p, "obfs").toLowerCase());
      setIf(obj, "obfsPass", getLowerParam(p, "obfs-password", "obfspassword"));
      setIf(obj, "ports", getLowerParam(p, "mport", "ports"));
      setIf(obj, "alpn", getLowerParam(p, "alpn").toLowerCase());
      // up, down و #remark نادیده گرفته می‌شوند
      return obj;
    }

    if (proto === "hysteria") {
      setIf(obj, "auth", getLowerParam(p, "auth") || user);
      setIf(obj, "hy_proto", (getLowerParam(p, "protocol") || "udp").toLowerCase());
      setIf(obj, "sni", getLowerParam(p, "peer", "sni").toLowerCase());
      setIf(obj, "obfs", getLowerParam(p, "obfs").toLowerCase());
      setIf(obj, "obfsParam", getLowerParam(p, "obfsParam"));
      setIf(obj, "alpn", getLowerParam(p, "alpn").toLowerCase());
      return obj;
    }

    if (proto === "tuic") {
      setIf(obj, "uuid", user.toLowerCase());
      setIf(obj, "password", pass || getLowerParam(p, "password"));
      setIf(obj, "version", getLowerParam(p, "version") || "5");
      setIf(obj, "sni", getLowerParam(p, "sni").toLowerCase());
      setIf(obj, "alpn", getLowerParam(p, "alpn").toLowerCase());
      // congestion_control, udp_relay_mode, reduce_rtt نادیده گرفته می‌شوند
      return obj;
    }

    if (proto === "wireguard") {
      setIf(obj, "privateKey", user || getLowerParam(p, "privateKey", "private-key", "secretKey"));
      setIf(obj, "publicKey", getLowerParam(p, "publicKey", "public-key", "peer_public_key"));
      setIf(obj, "psk", getLowerParam(p, "presharedKey", "preshared-key", "psk"));
      const reservedRaw = getLowerParam(p, "reserved");
      if (reservedRaw) {
        setIf(obj, "reserved", decodeURIComponent(reservedRaw).replace(/\s+/g, ""));
      }
      // پارامترهای استتار AmneziaWG در صورت وجود
      for (const awg of ["jc", "jmin", "jmax", "s1", "s2", "h1", "h2", "h3", "h4"]) {
        setIf(obj, awg, getLowerParam(p, awg));
      }
      // mtu و #remark نادیده گرفته می‌شوند
      return obj;
    }

    if (proto === "snell") {
      const version = getLowerParam(p, "version") || "4";
      setIf(obj, "psk", user || getLowerParam(p, "psk"));
      setIf(obj, "version", version);
      setIf(obj, "mode", getLowerParam(p, "mode").toLowerCase());
      setIf(obj, "userkey", getLowerParam(p, "userkey"));
      if (version !== "6") {
        setIf(obj, "obfs", getLowerParam(p, "obfs", "obfs-mode").toLowerCase());
        setIf(obj, "obfsHost", getLowerParam(p, "obfs-host", "host").toLowerCase());
      }
      return obj;
    }

    // سایر پروتکل‌ها (AnyTLS, Juicity, Mieru, Naive, Sudoku, ShadowQUIC, MASQUE, SSH, SOCKS, HTTP)
    setIf(obj, "user", user);
    setIf(obj, "pass", pass);
    setIf(obj, "path", decodeURIComponent(url.pathname && url.pathname !== "/" ? url.pathname : getLowerParam(p, "path")));
    for (const key of ["sni", "alpn", "host", "type", "security", "pbk", "sid", "mode", "transport", "key", "psk", "obfs", "fingerprint", "fp"]) {
      setIf(obj, key, getLowerParam(p, key));
    }
    return obj;
  } catch {
    // fallback: حذف remark (#...)
    return { proto, raw: link.split("#")[0].trim() };
  }
}

function getConfigFingerprint(link) {
  const obj = extractCanonicalConfigObject(link);
  if (!obj) return shortHash(String(link || "").split("#")[0].trim());
  const sortedKeys = Object.keys(obj).sort();
  const canonical = {};
  for (const k of sortedKeys) canonical[k] = obj[k];
  return shortHash(JSON.stringify(canonical));
}

function getProxyFingerprint(link) {
  try {
    const dummy = String(link || "").trim()
      .replace(/^tg:\/\//i, "http://tg.local/")
      .replace(/^https?:\/\/t\.me\//i, "http://tg.local/");
    const url = new URL(dummy);
    const server = (url.searchParams.get("server") || "").toLowerCase().trim();
    const port = (url.searchParams.get("port") || "").trim();
    const secret = decodeURIComponent(url.searchParams.get("secret") || "").toLowerCase().trim();
    if (server && port && secret) {
      return shortHash(`tgproxy|${server}|${port}|${secret}`);
    }
  } catch {}
  return shortHash(cleanLink(link));
}

function normalizeHistoryToHashes(historyArr, type) {
  if (!Array.isArray(historyArr)) return [];
  return historyArr.map(item => {
    const s = String(item || "");
    if (/^[0-9a-f]{16}$/.test(s)) return s; // از قبل هش است
    return type === "proxy" ? getProxyFingerprint(s) : getConfigFingerprint(s);
  });
}

// بررسی سازگاری پروکسی MTProto با تلگرام دسکتاپ/ویندوز
// - ساده ۳۲ کاراکتر هگز
// - dd + ۳۲ کاراکتر هگز
// - ee + ۳۲ کاراکتر هگز + دامنه معتبر هگز (Fake-TLS که در نسخه‌های مدرن تلگرام دسکتاپ پشتیبانی می‌شود)
function isWindowsCompatible(link) {
  try {
    const secretMatch = String(link || "").match(/[?&]secret=([a-zA-Z0-9%_\-]+)/i);
    if (!secretMatch) return false;
    let secret = decodeURIComponent(secretMatch[1]).toLowerCase().trim();
    if (secret.startsWith("dd")) {
      return /^[0-9a-f]{32}$/.test(secret.slice(2));
    }
    if (secret.startsWith("ee")) {
      const rest = secret.slice(2);
      return rest.length >= 34 && rest.length % 2 === 0 && /^[0-9a-f]+$/.test(rest);
    }
    return /^[0-9a-f]{32}$/.test(secret);
  } catch {
    return false;
  }
}

// ==========================================
// دریافت همزمان + کش Edge API کلادفلر
// ==========================================

async function fetchSourceTextWithCache(url, cacheTtlMin = 5, timeoutMs = 10000, bypassCache = false) {
  const start = Date.now();
  const canUseCache = typeof caches !== "undefined" && caches.default && cacheTtlMin > 0 && !bypassCache;
  const cacheKey = new Request(`${CACHE_BASE_URL}/${shortHash(url)}`);

  if (canUseCache) {
    try {
      const cached = await caches.default.match(cacheKey);
      if (cached) {
        const text = await cached.text();
        return { ok: true, status: 200, text, fromCache: true, latencyMs: Date.now() - start };
      }
    } catch {}
  }

  try {
    const res = await fetchWithTimeout(url, {
      headers: { "User-Agent": "TG-Proxy-Assistant/7.0" }
    }, timeoutMs);

    if (!res.ok) {
      return { ok: false, status: res.status, text: "", fromCache: false, latencyMs: Date.now() - start, error: `HTTP ${res.status}` };
    }

    const text = await res.text();
    if (canUseCache && text.length > 0 && text.length < 5_000_000) {
      try {
        const cacheResp = new Response(text, {
          headers: {
            "Content-Type": "text/plain;charset=UTF-8",
            "Cache-Control": `public, max-age=${Math.max(60, Math.floor(cacheTtlMin * 60))}`
          }
        });
        await caches.default.put(cacheKey, cacheResp);
      } catch {}
    }

    return { ok: true, status: res.status, text, fromCache: false, latencyMs: Date.now() - start };
  } catch (e) {
    const errMsg = e && e.name === "AbortError" ? `Timeout (${timeoutMs}ms)` : (e ? e.message : "Fetch error");
    return { ok: false, status: 0, text: "", fromCache: false, latencyMs: Date.now() - start, error: errMsg };
  }
}

async function fetchAndFilterProxies(sourcesList, settings, logger, bypassCache = false) {
  const sources = getEnabledSourcesSorted(sourcesList);
  const timeoutMs = settings.fetch_timeout_ms || 10000;
  const cacheTtlMin = settings.cache_ttl_min ?? 5;

  const standard = [];
  const windows = [];
  const seenHashes = new Set();
  const stats = { totalSources: sources.length, okSources: 0, fromCache: 0 };

  const results = await Promise.allSettled(
    sources.map(src => fetchSourceTextWithCache(src.url, cacheTtlMin, timeoutMs, bypassCache).then(r => ({ src, r })))
  );

  for (const settled of results) {
    if (settled.status !== "fulfilled") {
      if (logger) logger.log("ERROR", `خطا در دریافت سورس پروکسی: ${settled.reason}`);
      continue;
    }
    const { src, r } = settled.value;
    if (!r.ok) {
      if (logger) logger.log("WARN", `سورس پروکسی ناموفق (${src.label}): ${r.error}`);
      continue;
    }
    stats.okSources++;
    if (r.fromCache) stats.fromCache++;

    const { text } = maybeDecodeBase64Subscription(r.text);
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (line.startsWith("tg://proxy") || line.startsWith("https://t.me/proxy") || line.startsWith("http://t.me/proxy")) {
        const cleaned = cleanLink(line);
        const fp = getProxyFingerprint(cleaned);
        if (seenHashes.has(fp)) continue;
        seenHashes.add(fp);
        if (isWindowsCompatible(cleaned)) windows.push(cleaned);
        else standard.push(cleaned);
      }
    }
  }

  return { standard, windows, stats };
}

async function fetchAndFilterConfigs(sourcesList, settings, logger, bypassCache = false) {
  const sources = getEnabledSourcesSorted(sourcesList);
  const timeoutMs = settings.fetch_timeout_ms || 10000;
  const cacheTtlMin = settings.cache_ttl_min ?? 5;

  const configsByProtocol = {};
  const seenGlobal = new Set();
  const seenCF = new Set();
  ALL_PROTOCOLS.forEach(p => { configsByProtocol[p] = []; });

  const stats = { totalSources: sources.length, okSources: 0, fromCache: 0, base64Sources: 0, dedupSkipped: 0 };

  const results = await Promise.allSettled(
    sources.map(src => fetchSourceTextWithCache(src.url, cacheTtlMin, timeoutMs, bypassCache).then(r => ({ src, r })))
  );

  for (const settled of results) {
    if (settled.status !== "fulfilled") {
      if (logger) logger.log("ERROR", `خطا در دریافت سورس کانفیگ: ${settled.reason}`);
      continue;
    }
    const { src, r } = settled.value;
    if (!r.ok) {
      if (logger) logger.log("WARN", `سورس کانفیگ ناموفق (${src.label}): ${r.error}`);
      continue;
    }
    stats.okSources++;
    if (r.fromCache) stats.fromCache++;

    const { text, isBase64 } = maybeDecodeBase64Subscription(r.text);
    if (isBase64) stats.base64Sources++;

    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    for (let line of lines) {
      const proto = detectCanonicalProtocol(line);
      if (!proto) continue;

      if (proto === "wireguard") {
        line = fixWireguardConfig(line);
      }

      const fp = getConfigFingerprint(line);
      if (seenGlobal.has(fp)) {
        stats.dedupSkipped++;
        continue;
      }
      seenGlobal.add(fp);
      configsByProtocol[proto].push(line);

      if (isBehindCloudflare(line) && !seenCF.has(fp)) {
        seenCF.add(fp);
        configsByProtocol.cloudflare.push(line);
      }
    }
  }

  return { configsByProtocol, stats };
}

// ==========================================
// تنظیمات و مدیریت امنیت (Auth & Webhook Secret)
// ==========================================

function checkAuth(request, env) {
  if (!env.ADMIN_PASSWORD) {
    return { ok: false, reason: "ADMIN_PASSWORD_MISSING" };
  }
  const authHeader = request.headers.get("Authorization");
  if (!authHeader) return { ok: false, reason: "NO_HEADER" };
  const spaceIdx = authHeader.indexOf(" ");
  if (spaceIdx === -1) return { ok: false, reason: "BAD_HEADER" };
  const scheme = authHeader.slice(0, spaceIdx);
  const encoded = authHeader.slice(spaceIdx + 1).trim();
  if (scheme !== "Basic") return { ok: false, reason: "BAD_SCHEME" };
  try {
    const decoded = atob(encoded);
    const colonIdx = decoded.indexOf(":");
    if (colonIdx === -1) return { ok: false, reason: "BAD_CREDS" };
    const user = decoded.slice(0, colonIdx);
    const pass = decoded.slice(colonIdx + 1);
    const expectedUser = env.ADMIN_USERNAME || "admin";
    const userOk = timingSafeEqualStr(user, expectedUser);
    const passOk = timingSafeEqualStr(pass, String(env.ADMIN_PASSWORD));
    return { ok: userOk && passOk, reason: userOk && passOk ? "OK" : "INVALID_CREDS" };
  } catch {
    return { ok: false, reason: "DECODE_ERROR" };
  }
}

async function getWebhookSecret(env) {
  if (env.WEBHOOK_SECRET) return String(env.WEBHOOK_SECRET);
  if (!env.PROXY_KV) return null;
  return await env.PROXY_KV.get("webhook_secret");
}

async function getOrCreateWebhookSecret(env) {
  if (env.WEBHOOK_SECRET) return String(env.WEBHOOK_SECRET);
  if (!env.PROXY_KV) return null;
  let existing = await env.PROXY_KV.get("webhook_secret");
  if (!existing) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    existing = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
    await env.PROXY_KV.put("webhook_secret", existing);
  }
  return existing;
}

async function getSettings(kv) {
  const base = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  if (!kv) return base;
  const data = await kv.get("app_settings");
  if (!data) return base;
  try {
    const parsed = JSON.parse(data);
    const mergedProtocols = { ...base.protocols };
    if (parsed.protocols && typeof parsed.protocols === "object") {
      for (const p of ALL_PROTOCOLS) {
        if (parsed.protocols[p]) {
          mergedProtocols[p] = {
            enabled: Boolean(parsed.protocols[p].enabled),
            qty: Math.max(0, parseInt(parsed.protocols[p].qty, 10) || 0)
          };
        }
      }
    }
    return {
      ...base,
      ...parsed,
      sources: normalizeSourceList(parsed.sources, "Proxy Source"),
      config_sources: normalizeSourceList(parsed.config_sources, "Config Source"),
      protocols: mergedProtocols
    };
  } catch {
    return base;
  }
}

// آمار سبک ربات (فقط هنگام تحویل واقعی پروکسی/کانفیگ آپدیت می‌شود)
async function bumpBotStats(env, kind, count = 1) {
  if (!env.PROXY_KV) return;
  try {
    const raw = await env.PROXY_KV.get("bot_stats", { type: "json" });
    const stats = raw && typeof raw === "object"
      ? raw
      : { total_requests: 0, proxy_requests: 0, config_requests: 0, inline_requests: 0, last_request: "" };
    stats.total_requests = (stats.total_requests || 0) + 1;
    if (kind === "proxy") stats.proxy_requests = (stats.proxy_requests || 0) + count;
    if (kind === "config") stats.config_requests = (stats.config_requests || 0) + count;
    if (kind === "inline") stats.inline_requests = (stats.inline_requests || 0) + 1;
    stats.last_request = getShamsiDateTime().full;
    await env.PROXY_KV.put("bot_stats", JSON.stringify(stats));
  } catch {}
}

// محدودیت پنجره ثابت (Fixed-Window Rate Limit)
async function checkRateLimit(env, chatId, settings) {
  if (!settings.rl_enabled || !env.PROXY_KV) return { allowed: true };
  const windowSec = Math.max(60, (parseInt(settings.rl_time, 10) || 60) * 60);
  const maxReqs = Math.max(1, parseInt(settings.rl_reqs, 10) || 5);
  const nowSec = Math.floor(Date.now() / 1000);
  const rlKey = `rl_${chatId}`;

  const data = await env.PROXY_KV.get(rlKey, { type: "json" });
  if (!data || !data.resetAt || nowSec >= data.resetAt) {
    const resetAt = nowSec + windowSec;
    await env.PROXY_KV.put(rlKey, JSON.stringify({ count: 1, resetAt }), { expirationTtl: windowSec });
    return { allowed: true, remaining: maxReqs - 1 };
  }

  if (data.count >= maxReqs) {
    const remainMin = Math.max(1, Math.ceil((data.resetAt - nowSec) / 60));
    return { allowed: false, remainMin };
  }

  const ttlLeft = Math.max(60, data.resetAt - nowSec);
  await env.PROXY_KV.put(rlKey, JSON.stringify({ count: data.count + 1, resetAt: data.resetAt }), { expirationTtl: ttlLeft });
  return { allowed: true, remaining: maxReqs - (data.count + 1) };
}

// ==========================================
// منطق اصلی Worker (Fetch & Scheduled)
// ==========================================

export default {
  async scheduled(event, env, ctx) {
    const settings = await getSettings(env.PROXY_KV);
    const logger = new SystemLogger(env, ctx, settings);
    try {
      await processAutoPost(env, settings, logger);
    } catch (e) {
      logger.log("CRITICAL", `خطای بحرانی در Cron: ${e ? e.message : e}`, true);
    } finally {
      ctx.waitUntil(logger.flush());
    }
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const settings = await getSettings(env.PROXY_KV);
    const logger = new SystemLogger(env, ctx, settings);

    // مسیر عمومی وب‌هوک تلگرام (با بررسی secret_token)
    if (request.method === "POST" && url.pathname === "/webhook") {
      try {
        const expectedSecret = await getWebhookSecret(env);
        if (expectedSecret) {
          const gotSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
          if (!timingSafeEqualStr(gotSecret, expectedSecret)) {
            return new Response("Forbidden", { status: 403 });
          }
        }
        const update = await request.json();
        ctx.waitUntil((async () => {
          try {
            await handleTelegramUpdate(update, env, settings, logger);
          } catch (err) {
            logger.log("ERROR", `خطای پردازش آپدیت تلگرام: ${err ? err.message : err}`);
          } finally {
            await logger.flush();
          }
        })());
        return new Response("OK", { status: 200 });
      } catch (e) {
        logger.log("CRITICAL", `خطای هندل وب‌هوک: ${e ? e.message : e}`);
        ctx.waitUntil(logger.flush());
        return new Response("Bad Request", { status: 400 });
      }
    }

    // احراز هویت پنل ادمین
    const auth = checkAuth(request, env);
    if (!auth.ok) {
      if (auth.reason === "ADMIN_PASSWORD_MISSING") {
        return new Response("ADMIN_PASSWORD is not configured in Worker Variables/Secrets.", { status: 503 });
      }
      return new Response("Unauthorized", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="TG-Proxy Assistant Admin"' }
      });
    }

    const jsonRes = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json;charset=UTF-8" }
      });

    // دریافت لاگ‌ها و وضعیت سلامت
    if (url.pathname === "/api/logs" && request.method === "GET") {
      const logs = env.PROXY_KV ? (await env.PROXY_KV.get("system_logs", { type: "json" }) || []) : [];
      const health = {
        bot_token: Boolean(env.BOT_TOKEN),
        kv_bound: Boolean(env.PROXY_KV),
        admin_pass: Boolean(env.ADMIN_PASSWORD),
        webhook_secret: Boolean(await getWebhookSecret(env))
      };
      return jsonRes({ logs, health });
    }

    // آمار زنده داشبورد
    if (url.pathname === "/api/stats" && request.method === "GET") {
      const [proxiesRes, configsRes, sentProxies, sentConfigs, botStats] = await Promise.all([
        fetchAndFilterProxies(settings.sources, settings, null, false),
        fetchAndFilterConfigs(settings.config_sources, settings, null, false),
        env.PROXY_KV ? env.PROXY_KV.get("sent_proxies", { type: "json" }) : null,
        env.PROXY_KV ? env.PROXY_KV.get("sent_configs", { type: "json" }) : null,
        env.PROXY_KV ? env.PROXY_KV.get("bot_stats", { type: "json" }) : null
      ]);

      const protocolCounts = {};
      let totalUniqueConfigs = 0;
      for (const p of ALL_PROTOCOLS) {
        const count = (configsRes.configsByProtocol[p] || []).length;
        protocolCounts[p] = count;
        if (p !== "cloudflare") totalUniqueConfigs += count;
      }

      return jsonRes({
        proxy_sources_enabled: getEnabledSourcesSorted(settings.sources).length,
        config_sources_enabled: getEnabledSourcesSorted(settings.config_sources).length,
        proxies_windows: proxiesRes.windows.length,
        proxies_standard: proxiesRes.standard.length,
        total_configs: totalUniqueConfigs,
        cloudflare_configs: protocolCounts.cloudflare || 0,
        dedup_skipped: configsRes.stats.dedupSkipped,
        base64_sources: configsRes.stats.base64Sources,
        cache_hits: proxiesRes.stats.fromCache + configsRes.stats.fromCache,
        protocol_counts: protocolCounts,
        sent_proxies_count: Array.isArray(sentProxies) ? sentProxies.length : 0,
        sent_configs_count: Array.isArray(sentConfigs) ? sentConfigs.length : 0,
        bot_stats: botStats || { total_requests: 0, proxy_requests: 0, config_requests: 0, inline_requests: 0, last_request: "-" }
      });
    }

    // تست تک‌به‌تک سورس‌ها
    if (url.pathname === "/api/test-sources" && request.method === "POST") {
      const testOne = async (src, kind) => {
        const r = await fetchSourceTextWithCache(src.url, 0, settings.fetch_timeout_ms || 10000, true);
        if (!r.ok) {
          return { kind, label: src.label, url: src.url, enabled: src.enabled, priority: src.priority, ok: false, status: r.status, latencyMs: r.latencyMs, count: 0, isBase64: false, error: r.error };
        }
        const { text, isBase64 } = maybeDecodeBase64Subscription(r.text);
        const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        let count = 0;
        if (kind === "proxy") {
          for (const l of lines) {
            if (l.startsWith("tg://proxy") || l.startsWith("https://t.me/proxy") || l.startsWith("http://t.me/proxy")) count++;
          }
        } else {
          for (const l of lines) {
            if (detectCanonicalProtocol(l)) count++;
          }
        }
        return { kind, label: src.label, url: src.url, enabled: src.enabled, priority: src.priority, ok: true, status: r.status, latencyMs: r.latencyMs, count, isBase64, error: null };
      };

      const allJobs = [
        ...normalizeSourceList(settings.sources, "Proxy").map(s => testOne(s, "proxy")),
        ...normalizeSourceList(settings.config_sources, "Config").map(s => testOne(s, "config"))
      ];
      const results = await Promise.all(allJobs);
      return jsonRes({ results });
    }

    // پاکسازی لاگ (فقط POST)
    if (url.pathname === "/api/clear-logs" && request.method === "POST") {
      await logger.clear();
      return jsonRes({ success: true });
    }

    // پاکسازی تاریخچه تکراری‌ها (فقط POST، با انتخاب scope)
    if (url.pathname === "/api/clear-history" && request.method === "POST") {
      let scope = "all";
      try {
        const body = await request.json();
        if (body && ["all", "proxies", "configs"].includes(body.scope)) scope = body.scope;
      } catch {}
      if (env.PROXY_KV) {
        if (scope === "all" || scope === "proxies") await env.PROXY_KV.delete("sent_proxies");
        if (scope === "all" || scope === "configs") await env.PROXY_KV.delete("sent_configs");
      }
      logger.log("WARN", `تاریخچه جلوگیری از تکرار (${scope}) پاکسازی شد.`);
      await logger.flush();
      return jsonRes({ success: true, scope });
    }

    // پاکسازی کش مرور موقت سورس‌ها
    if (url.pathname === "/api/clear-cache" && request.method === "POST") {
      if (typeof caches !== "undefined" && caches.default) {
        const allUrls = [
          ...normalizeSourceList(settings.sources),
          ...normalizeSourceList(settings.config_sources)
        ].map(s => s.url);
        await Promise.allSettled(
          allUrls.map(u => caches.default.delete(new Request(`${CACHE_BASE_URL}/${shortHash(u)}`)))
        );
      }
      logger.log("INFO", "کش موقت سورس‌ها پاکسازی شد.");
      await logger.flush();
      return jsonRes({ success: true });
    }

    // خواندن و ذخیره تنظیمات
    if (url.pathname === "/api/settings") {
      if (request.method === "GET") {
        return jsonRes(settings);
      }
      if (request.method === "POST") {
        const incoming = await request.json();
        const merged = sanitizeSettingsInput(settings, incoming);
        if (env.PROXY_KV) {
          await env.PROXY_KV.put("app_settings", JSON.stringify(merged));
        }
        logger.log("INFO", "تنظیمات سیستم توسط ادمین ذخیره شد.");
        await logger.flush();
        return jsonRes({ success: true });
      }
    }

    // خروجی بکاپ JSON تنظیمات
    if (url.pathname === "/api/export-settings" && request.method === "GET") {
      return new Response(JSON.stringify(settings, null, 2), {
        headers: {
          "Content-Type": "application/json;charset=UTF-8",
          "Content-Disposition": 'attachment; filename="tg-proxy-assistant-backup.json"'
        }
      });
    }

    // ورود بکاپ JSON تنظیمات
    if (url.pathname === "/api/import-settings" && request.method === "POST") {
      try {
        const imported = await request.json();
        const merged = sanitizeSettingsInput(DEFAULT_SETTINGS, imported);
        if (env.PROXY_KV) {
          await env.PROXY_KV.put("app_settings", JSON.stringify(merged));
        }
        logger.log("INFO", "تنظیمات از فایل بکاپ بازیابی شد.");
        await logger.flush();
        return jsonRes({ success: true });
      } catch (e) {
        return jsonRes({ success: false, error: e ? e.message : "Invalid JSON" }, 400);
      }
    }

    // اتصال وب‌هوک با secret_token (فقط POST)
    if (url.pathname === "/api/setup-webhook" && request.method === "POST") {
      if (!env.BOT_TOKEN) return jsonRes({ ok: false, description: "BOT_TOKEN تنظیم نشده است." }, 400);
      const secret = await getOrCreateWebhookSecret(env);
      const webhookUrl = `https://${url.hostname}/webhook`;
      const payload = { url: webhookUrl, allowed_updates: ["message", "callback_query", "inline_query"] };
      if (secret) payload.secret_token = secret;
      try {
        const res = await fetchWithTimeout(`https://api.telegram.org/bot${env.BOT_TOKEN}/setWebhook`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }, 10000);
        const result = await res.json();
        if (result.ok) logger.log("INFO", "وب‌هوک تلگرام با secret_token امن متصل شد.");
        else logger.log("CRITICAL", `خطا در اتصال وب‌هوک: ${result.description}`, true);
        await logger.flush();
        return jsonRes(result);
      } catch (e) {
        return jsonRes({ ok: false, description: e ? e.message : "Network error" }, 502);
      }
    }

    // حذف وب‌هوک (فقط POST)
    if (url.pathname === "/api/delete-webhook" && request.method === "POST") {
      if (!env.BOT_TOKEN) return jsonRes({ ok: false, description: "BOT_TOKEN تنظیم نشده است." }, 400);
      try {
        const res = await fetchWithTimeout(`https://api.telegram.org/bot${env.BOT_TOKEN}/deleteWebhook`, {
          method: "POST"
        }, 10000);
        const result = await res.json();
        if (result.ok) logger.log("WARN", "وب‌هوک تلگرام توسط ادمین حذف شد.");
        await logger.flush();
        return jsonRes(result);
      } catch (e) {
        return jsonRes({ ok: false, description: e ? e.message : "Network error" }, 502);
      }
    }

    // دریافت وضعیت وب‌هوک
    if (url.pathname === "/api/webhook-info" && request.method === "GET") {
      if (!env.BOT_TOKEN) return jsonRes({ ok: false, description: "BOT_TOKEN تنظیم نشده است." }, 400);
      try {
        const res = await fetchWithTimeout(`https://api.telegram.org/bot${env.BOT_TOKEN}/getWebhookInfo`, {}, 10000);
        const result = await res.json();
        return jsonRes(result);
      } catch (e) {
        return jsonRes({ ok: false, description: e ? e.message : "Network error" }, 502);
      }
    }

    // پنل وب
    if (url.pathname === "/" && request.method === "GET") {
      return new Response(generateHTML(), {
        headers: { "Content-Type": "text/html;charset=UTF-8" }
      });
    }

    return new Response("Not Found", { status: 404 });
  }
};

function sanitizeSettingsInput(baseSettings, incoming) {
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const mergedProtocols = {};
  for (const p of ALL_PROTOCOLS) {
    const prev = baseSettings.protocols[p] || { enabled: false, qty: 0 };
    const next = src.protocols && src.protocols[p];
    mergedProtocols[p] = next
      ? { enabled: Boolean(next.enabled), qty: Math.max(0, Math.min(500, parseInt(next.qty, 10) || 0)) }
      : prev;
  }

  return {
    bot_mode_enabled: src.bot_mode_enabled !== undefined ? Boolean(src.bot_mode_enabled) : baseSettings.bot_mode_enabled,
    channel_mode_enabled: src.channel_mode_enabled !== undefined ? Boolean(src.channel_mode_enabled) : baseSettings.channel_mode_enabled,
    rl_enabled: src.rl_enabled !== undefined ? Boolean(src.rl_enabled) : baseSettings.rl_enabled,
    admin_chat_id: String(src.admin_chat_id ?? baseSettings.admin_chat_id).trim(),
    channel_id: String(src.channel_id ?? baseSettings.channel_id).trim(),
    post_qty: Math.max(1, Math.min(200, parseInt(src.post_qty ?? baseSettings.post_qty, 10) || 10)),
    rl_time: Math.max(1, Math.min(1440, parseInt(src.rl_time ?? baseSettings.rl_time, 10) || 60)),
    rl_reqs: Math.max(1, Math.min(200, parseInt(src.rl_reqs ?? baseSettings.rl_reqs, 10) || 5)),
    cache_ttl_min: Math.max(0, Math.min(120, parseInt(src.cache_ttl_min ?? baseSettings.cache_ttl_min, 10) || 0)),
    fetch_timeout_ms: Math.max(2000, Math.min(25000, parseInt(src.fetch_timeout_ms ?? baseSettings.fetch_timeout_ms, 10) || 10000)),
    channel_proxy_header: String(src.channel_proxy_header ?? baseSettings.channel_proxy_header).slice(0, 1000),
    channel_proxy_footer: String(src.channel_proxy_footer ?? baseSettings.channel_proxy_footer).slice(0, 1000),
    channel_config_header: String(src.channel_config_header ?? baseSettings.channel_config_header).slice(0, 1000),
    channel_config_footer: String(src.channel_config_footer ?? baseSettings.channel_config_footer).slice(0, 1000),
    sources: src.sources !== undefined ? normalizeSourceList(src.sources, "Proxy Source") : baseSettings.sources,
    config_sources: src.config_sources !== undefined ? normalizeSourceList(src.config_sources, "Config Source") : baseSettings.config_sources,
    protocols: mergedProtocols
  };
}

// ==========================================
// منطق ربات تلگرام (Webhook + Inline Mode)
// ==========================================

function getMainMenuKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "🚀 دریافت پروکسی تلگرام", callback_data: "menu_proxies" }],
      [{ text: "🌐 دریافت کانفیگ VPN", callback_data: "menu_configs" }]
    ]
  };
}

async function handleTelegramUpdate(update, env, settings, logger) {
  if (!settings.bot_mode_enabled) return;

  // حالت اینلاین (@bot ...)
  if (update.inline_query) {
    await handleInlineQuery(update.inline_query, env, settings, logger);
    return;
  }

  if (update.message && update.message.text && update.message.text.startsWith("/start")) {
    const chatId = update.message.chat.id;
    await sendTelegramMessage(
      env.BOT_TOKEN,
      chatId,
      "سلام! به ربات هوشمند پروکسی و کانفیگ خوش آمدید.\nلطفاً سرویس مورد نظر خود را انتخاب کنید:\n\n💡 <i>نکته: می‌توانید در هر چتی اسم ربات را با @ تایپ کنید تا به‌صورت سریع از حالت Inline استفاده کنید.</i>",
      getMainMenuKeyboard()
    );
    return;
  }

  if (update.callback_query) {
    const cb = update.callback_query;
    const chatId = cb.message ? cb.message.chat.id : cb.from.id;
    const data = String(cb.data || "");
    const msgId = cb.message ? cb.message.message_id : null;

    if (data.startsWith("get_proxy_") || data.startsWith("cfg_get_")) {
      const rl = await checkRateLimit(env, chatId, settings);
      if (!rl.allowed) {
        await answerCallbackQuery(env.BOT_TOKEN, cb.id, `⚠️ محدودیت ضداسپم! لطفاً ${rl.remainMin} دقیقه دیگر تلاش کنید.`, true);
        return;
      }
    }

    await answerCallbackQuery(env.BOT_TOKEN, cb.id);

    if (data === "menu_proxies") {
      const keyboard = {
        inline_keyboard: [
          [
            { text: "💻 ویندوز / دسکتاپ", callback_data: "get_proxy_win" },
            { text: "📱 عادی / موبایل", callback_data: "get_proxy_reg" }
          ],
          [{ text: "🔀 ترکیبی (میکس)", callback_data: "get_proxy_mix" }],
          [{ text: "🔙 بازگشت", callback_data: "menu_back" }]
        ]
      };
      await editTelegramMessage(env.BOT_TOKEN, chatId, msgId, "نوع پروکسی را انتخاب کنید (۲۰ عدد):", keyboard);
    } else if (data.startsWith("get_proxy_")) {
      const type = data.replace("get_proxy_", "");
      await sendProxiesToUser(chatId, type, env, settings, logger);
    } else if (data === "menu_configs") {
      const activeProtocols = ALL_PROTOCOLS.filter(p => settings.protocols[p] && settings.protocols[p].enabled);
      const inline_keyboard = [];
      if (activeProtocols.length > 0) {
        inline_keyboard.push([{ text: "🔀 مخلوط همه پروتکل‌های فعال", callback_data: "cfg_sel_all" }]);
      }
      let row = [];
      activeProtocols.forEach((p, index) => {
        const btnText = p === "cloudflare" ? "☁️ کلادفلر (ویژه)" : p.toUpperCase();
        row.push({ text: btnText, callback_data: `cfg_sel_${p}` });
        if (row.length === 2 || index === activeProtocols.length - 1) {
          inline_keyboard.push(row);
          row = [];
        }
      });
      inline_keyboard.push([{ text: "🔙 بازگشت", callback_data: "menu_back" }]);

      const text = activeProtocols.length === 0
        ? "هیچ پروتکلی در سیستم فعال نیست."
        : "پروتکل مورد نظر را انتخاب کنید:";
      await editTelegramMessage(env.BOT_TOKEN, chatId, msgId, text, { inline_keyboard });
    } else if (data.startsWith("cfg_sel_")) {
      const proto = data.replace("cfg_sel_", "");
      const protoName = proto === "all"
        ? "مخلوط همه پروتکل‌ها"
        : (proto === "cloudflare" ? "کلادفلر" : proto.toUpperCase());
      const keyboard = {
        inline_keyboard: [
          [{ text: "۵ عدد", callback_data: `cfg_get_${proto}_5` }, { text: "۱۰ عدد", callback_data: `cfg_get_${proto}_10` }],
          [{ text: "۲۰ عدد (فایل)", callback_data: `cfg_get_${proto}_20` }, { text: "۵۰ عدد (فایل)", callback_data: `cfg_get_${proto}_50` }],
          [{ text: "۱۰۰ عدد (فایل)", callback_data: `cfg_get_${proto}_100` }, { text: "۵۰۰ عدد (فایل)", callback_data: `cfg_get_${proto}_500` }],
          [{ text: "حداکثر (فایل)", callback_data: `cfg_get_${proto}_max` }],
          [{ text: "🔙 بازگشت", callback_data: "menu_configs" }]
        ]
      };
      await editTelegramMessage(env.BOT_TOKEN, chatId, msgId, `تعداد کانفیگ ${escapeHtml(protoName)} را انتخاب کنید:`, keyboard);
    } else if (data.startsWith("cfg_get_")) {
      const parts = data.split("_");
      const proto = parts[2];
      const qtyParam = parts[3];
      const qty = qtyParam === "max" ? Infinity : Math.max(1, parseInt(qtyParam, 10) || 10);
      await sendConfigsToUser(chatId, proto, qty, env, settings, logger);
    } else if (data === "menu_back") {
      await editTelegramMessage(
        env.BOT_TOKEN,
        chatId,
        msgId,
        "سلام! به ربات هوشمند پروکسی و کانفیگ خوش آمدید.\nلطفاً سرویس مورد نظر خود را انتخاب کنید:",
        getMainMenuKeyboard()
      );
    }
  }
}

async function handleInlineQuery(inlineQuery, env, settings, logger) {
  const q = String(inlineQuery.query || "").trim().toLowerCase();
  const results = [];

  const wantProxy = !q || q.includes("proxy") || q.includes("پروکسی") || q.includes("win") || q.includes("ویندوز");
  if (wantProxy) {
    const { standard, windows } = await fetchAndFilterProxies(settings.sources, settings, logger, false);
    if (windows.length > 0) {
      const wList = [...windows];
      shuffleArray(wList);
      const picked = wList.slice(0, 10);
      results.push({
        type: "article",
        id: `proxy_win_${Date.now()}`,
        title: `💻 ${picked.length} پروکسی ویندوز / دسکتاپ`,
        description: "ارسال سریع پروکسی‌های سازگار با تلگرام دسکتاپ و موبایل",
        input_message_content: {
          message_text: `💻 <b>پروکسی‌های دسکتاپ</b>\n\n${picked.map(l => `<a href="${escapeHtml(cleanLink(l))}">پروکسی ویندوز</a>`).join("\n")}`,
          parse_mode: "HTML",
          disable_web_page_preview: true
        }
      });
    }
    const mixed = [...windows.slice(0, 5), ...standard.slice(0, 5)];
    if (mixed.length > 0) {
      shuffleArray(mixed);
      results.push({
        type: "article",
        id: `proxy_mix_${Date.now()}`,
        title: `🚀 ${mixed.length} پروکسی ترکیبی تلگرام`,
        description: "ترکیبی از پروکسی‌های دسکتاپ و موبایل",
        input_message_content: {
          message_text: `🚀 <b>پروکسی‌های تلگرام</b>\n\n${mixed.map(l => `<a href="${escapeHtml(cleanLink(l))}">${isWindowsCompatible(l) ? "پروکسی ویندوز" : "پروکسی عادی"}</a>`).join("\n")}`,
          parse_mode: "HTML",
          disable_web_page_preview: true
        }
      });
    }
  }

  const { configsByProtocol } = await fetchAndFilterConfigs(settings.config_sources, settings, logger, false);
  const activeProtocols = ALL_PROTOCOLS.filter(p => settings.protocols[p] && settings.protocols[p].enabled);

  // نتیجه مخلوط همه پروتکل‌ها
  if (!q || q === "all" || q === "mix" || q.includes("میکس") || q.includes("مخلوط")) {
    const mixedConfigs = pickMixedConfigs(configsByProtocol, activeProtocols, 5);
    if (mixedConfigs.length > 0) {
      results.push({
        type: "article",
        id: `cfg_all_${Date.now()}`,
        title: `🔀 ${mixedConfigs.length} کانفیگ مخلوط (همه پروتکل‌ها)`,
        description: "ارسال سریع ۵ کانفیگ ترکیبی یکتا",
        input_message_content: {
          message_text: `🌐 <b>کانفیگ‌های مخلوط</b>\n\n<code>${mixedConfigs.map(escapeHtml).join("\n\n")}</code>`,
          parse_mode: "HTML",
          disable_web_page_preview: true
        }
      });
    }
  }

  // فیلتر بر اساس پروتکل جستجوشده
  for (const p of activeProtocols) {
    if (results.length >= 15) break;
    if (q && !p.includes(q) && !(p === "cloudflare" && (q.includes("cf") || q.includes("کلاد")))) continue;
    const pool = configsByProtocol[p] || [];
    if (pool.length === 0) continue;
    const copy = [...pool];
    shuffleArray(copy);
    const picked = copy.slice(0, 5);
    const label = p === "cloudflare" ? "☁️ کلادفلر" : p.toUpperCase();
    results.push({
      type: "article",
      id: `cfg_${p}_${Date.now()}`,
      title: `${label} (${picked.length} کانفیگ)`,
      description: `موجود: ${pool.length} کانفیگ یکتا`,
      input_message_content: {
        message_text: `🌐 <b>کانفیگ‌های ${escapeHtml(label)}</b>\n\n<code>${picked.map(escapeHtml).join("\n\n")}</code>`,
        parse_mode: "HTML",
        disable_web_page_preview: true
      }
    });
  }

  await bumpBotStats(env, "inline", 1);
  try {
    await fetchWithTimeout(`https://api.telegram.org/bot${env.BOT_TOKEN}/answerInlineQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inline_query_id: inlineQuery.id,
        results: results.slice(0, 20),
        cache_time: 60,
        is_personal: true
      })
    }, 8000);
  } catch (e) {
    logger.log("WARN", `خطا در پاسخ InlineQuery: ${e ? e.message : e}`);
  }
}

function pickMixedConfigs(configsByProtocol, activeProtocols, total) {
  const realProtos = activeProtocols.filter(p => p !== "cloudflare" && (configsByProtocol[p] || []).length > 0);
  if (realProtos.length === 0) {
    const cfPool = [...(configsByProtocol.cloudflare || [])];
    shuffleArray(cfPool);
    return cfPool.slice(0, total);
  }
  const pools = realProtos.map(p => {
    const arr = [...configsByProtocol[p]];
    shuffleArray(arr);
    return arr;
  });
  const out = [];
  const seen = new Set();
  let round = 0;
  let addedInRound = true;
  while (out.length < total && addedInRound) {
    addedInRound = false;
    for (const pool of pools) {
      if (out.length >= total) break;
      if (round < pool.length) {
        const item = pool[round];
        const fp = getConfigFingerprint(item);
        if (!seen.has(fp)) {
          seen.add(fp);
          out.push(item);
          addedInRound = true;
        }
      }
    }
    round++;
  }
  return out;
}

async function sendProxiesToUser(chatId, type, env, settings, logger) {
  const loadingMsg = await sendTelegramMessage(env.BOT_TOKEN, chatId, "⏳ در حال استخراج و بررسی پروکسی...");
  const { standard, windows } = await fetchAndFilterProxies(settings.sources, settings, logger, false);

  const REQ_AMOUNT = 20;
  let selection = [];

  if (type === "win") {
    shuffleArray(windows);
    selection = windows.slice(0, REQ_AMOUNT);
  } else if (type === "reg") {
    shuffleArray(standard);
    selection = standard.slice(0, REQ_AMOUNT);
  } else {
    shuffleArray(windows);
    shuffleArray(standard);
    const half = Math.floor(REQ_AMOUNT / 2);
    selection = [...windows.slice(0, half), ...standard.slice(0, half)];
    if (selection.length < REQ_AMOUNT) {
      selection = selection.concat(windows.slice(half, half + (REQ_AMOUNT - selection.length)));
    }
    shuffleArray(selection);
  }

  if (loadingMsg && loadingMsg.message_id) {
    await deleteTelegramMessage(env.BOT_TOKEN, chatId, loadingMsg.message_id);
  }

  const actionKeyboard = {
    inline_keyboard: [
      [
        { text: "🔄 دریافت مجدد", callback_data: `get_proxy_${type}` },
        { text: "🔙 منوی اصلی", callback_data: "menu_back" }
      ]
    ]
  };

  if (selection.length === 0) {
    await sendTelegramMessage(env.BOT_TOKEN, chatId, "❌ پروکسی یافت نشد.", actionKeyboard);
    return;
  }

  const lines = selection.map(l => {
    const label = isWindowsCompatible(l) ? "پروکسی ویندوز" : "پروکسی عادی";
    return `<a href="${escapeHtml(cleanLink(l))}">${label}</a>`;
  });
  await sendTelegramMessage(
    env.BOT_TOKEN,
    chatId,
    `✅ <b>لیست پروکسی‌های شما (${selection.length} عدد):</b>\n\n${lines.join("\n")}`,
    actionKeyboard
  );
  await bumpBotStats(env, "proxy", selection.length);
}

async function sendConfigsToUser(chatId, proto, qty, env, settings, logger) {
  const loadingMsg = await sendTelegramMessage(env.BOT_TOKEN, chatId, "⏳ در حال استخراج هوشمند کانفیگ...");
  const { configsByProtocol } = await fetchAndFilterConfigs(settings.config_sources, settings, logger, false);

  let selection = [];
  if (proto === "all") {
    const activeProtocols = ALL_PROTOCOLS.filter(p => settings.protocols[p] && settings.protocols[p].enabled);
    const target = qty === Infinity ? 1000 : qty;
    selection = pickMixedConfigs(configsByProtocol, activeProtocols, target);
  } else {
    const available = [...(configsByProtocol[proto] || [])];
    shuffleArray(available);
    selection = available.slice(0, qty === Infinity ? available.length : qty);
  }

  if (loadingMsg && loadingMsg.message_id) {
    await deleteTelegramMessage(env.BOT_TOKEN, chatId, loadingMsg.message_id);
  }

  const protoDisplay = proto === "all" ? "Mixed" : (proto === "cloudflare" ? "Cloudflare" : proto.toUpperCase());
  const qtyCallback = qty === Infinity ? "max" : String(qty);
  const actionKeyboard = {
    inline_keyboard: [
      [
        { text: "🔄 دریافت مجدد", callback_data: `cfg_get_${proto}_${qtyCallback}` },
        { text: "🔙 انتخاب پروتکل", callback_data: "menu_configs" }
      ]
    ]
  };

  if (selection.length === 0) {
    await sendTelegramMessage(env.BOT_TOKEN, chatId, "❌ کانفیگی با این مشخصات یافت نشد.", actionKeyboard);
    return;
  }

  if (selection.length > 10) {
    const fileContent = selection.join("\n");
    const filenameStr = qty === Infinity ? "MAX" : String(selection.length);
    const filename = `${protoDisplay}_Configs_${filenameStr}_${Date.now()}.txt`;
    const caption = `✅ تعداد <b>${selection.length}</b> کانفیگ یکتای ${escapeHtml(protoDisplay)}`;
    const ok = await sendTelegramDocument(env.BOT_TOKEN, chatId, caption, filename, fileContent, actionKeyboard);
    if (!ok) await sendTelegramMessage(env.BOT_TOKEN, chatId, "❌ خطا در ارسال فایل تلگرام.", actionKeyboard);
  } else {
    const text = `✅ <b>لیست کانفیگ‌های ${escapeHtml(protoDisplay)} (${selection.length} عدد):</b>\n\n<code>${selection.map(escapeHtml).join("\n\n")}</code>\n\n👇 <i>برای کپی روی متن کلیک کنید</i>`;
    // اگر از سقف طول پیام رد شد به صورت فایل بفرست
    if (text.length > MAX_TELEGRAM_TEXT_LEN) {
      const filename = `${protoDisplay}_Configs_${selection.length}_${Date.now()}.txt`;
      const ok = await sendTelegramDocument(env.BOT_TOKEN, chatId, `✅ تعداد ${selection.length} کانفیگ ${escapeHtml(protoDisplay)}`, filename, selection.join("\n"), actionKeyboard);
      if (!ok) await sendTelegramMessage(env.BOT_TOKEN, chatId, "❌ خطا در ارسال فایل تلگرام.", actionKeyboard);
    } else {
      await sendTelegramMessage(env.BOT_TOKEN, chatId, text, actionKeyboard);
    }
  }
  await bumpBotStats(env, "config", selection.length);
}

// ==========================================
// ارسال خودکار کانال (Cron + Hash Dedup + Char Chunking)
// ==========================================

async function processAutoPost(env, settings, logger) {
  if (!env.PROXY_KV || !env.BOT_TOKEN) {
    logger.log("ERROR", "KV یا توکن ربات تنظیم نشده است.");
    return;
  }
  if (!settings.channel_mode_enabled || !settings.channel_id) return;

  await processProxiesForChannel(env, settings, logger);
  await processConfigsForChannel(env, settings, logger);
}

async function processProxiesForChannel(env, settings, logger) {
  const { standard, windows } = await fetchAndFilterProxies(settings.sources, settings, logger, false);
  const rawHistory = await env.PROXY_KV.get("sent_proxies", { type: "json" });
  const sentHashes = normalizeHistoryToHashes(rawHistory || [], "proxy");
  const sentSet = new Set(sentHashes);

  const newStandard = standard.filter(p => !sentSet.has(getProxyFingerprint(p)));
  const newWindows = windows.filter(p => !sentSet.has(getProxyFingerprint(p)));
  if (newStandard.length === 0 && newWindows.length === 0) return;

  shuffleArray(newStandard);
  shuffleArray(newWindows);

  const totalToSend = Math.max(1, parseInt(settings.post_qty, 10) || 10);
  const targetHalf = Math.floor(totalToSend / 2);
  let selectedWindows = newWindows.slice(0, targetHalf);
  const remaining = totalToSend - selectedWindows.length;
  const selectedStandard = newStandard.slice(0, remaining);

  if (selectedStandard.length < remaining) {
    const extra = remaining - selectedStandard.length;
    selectedWindows = selectedWindows.concat(newWindows.slice(targetHalf, targetHalf + extra));
  }

  const finalSelection = [...selectedWindows, ...selectedStandard];
  if (finalSelection.length === 0) return;

  const header = formatTemplate(settings.channel_proxy_header, DEFAULT_SETTINGS.channel_proxy_header);
  const footer = formatTemplate(settings.channel_proxy_footer, DEFAULT_SETTINGS.channel_proxy_footer);
  const chunks = buildChunkedMessages(
    finalSelection,
    header,
    footer,
    link => `<a href="${escapeHtml(cleanLink(link))}">${isWindowsCompatible(link) ? "پروکسی ویندوز" : "پروکسی عادی"}</a>`,
    MAX_TELEGRAM_TEXT_LEN
  );

  const newlySentHashes = [];
  for (const { chunkItems, chunkLines } of chunks) {
    const msgText = `${header ? header + "\n\n" : ""}${chunkLines.join("\n")}${footer ? "\n\n" + footer : ""}`;
    const sent = await sendTelegramMessage(env.BOT_TOKEN, settings.channel_id, msgText);
    if (sent) {
      chunkItems.forEach(item => newlySentHashes.push(getProxyFingerprint(item)));
    }
    await new Promise(r => setTimeout(r, 450));
  }

  if (newlySentHashes.length > 0) {
    const updated = [...sentHashes, ...newlySentHashes].slice(-MAX_PROXY_HISTORY);
    await env.PROXY_KV.put("sent_proxies", JSON.stringify(updated));
    logger.log("INFO", `ارسال پروکسی به کانال: ${newlySentHashes.length} عدد.`);
  } else {
    logger.log("ERROR", "خطا در ارسال پروکسی به کانال (دسترسی ادمین ربات یا آیدی کانال را بررسی کنید).");
  }
}

async function processConfigsForChannel(env, settings, logger) {
  const { configsByProtocol } = await fetchAndFilterConfigs(settings.config_sources, settings, logger, false);
  const rawHistory = await env.PROXY_KV.get("sent_configs", { type: "json" });
  const sentHashes = normalizeHistoryToHashes(rawHistory || [], "config");
  const sentSet = new Set(sentHashes);

  const pickedFps = new Set();
  const finalSelection = [];

  for (const proto of ALL_PROTOCOLS) {
    const cfg = settings.protocols[proto];
    if (!cfg || !cfg.enabled) continue;
    const qtyRequired = Math.max(0, parseInt(cfg.qty, 10) || 0);
    if (qtyRequired <= 0) continue;

    const available = (configsByProtocol[proto] || []).filter(c => {
      const fp = getConfigFingerprint(c);
      return !sentSet.has(fp) && !pickedFps.has(fp);
    });
    shuffleArray(available);
    for (const item of available.slice(0, qtyRequired)) {
      pickedFps.add(getConfigFingerprint(item));
      finalSelection.push(item);
    }
  }

  if (finalSelection.length === 0) return;

  const header = formatTemplate(settings.channel_config_header, DEFAULT_SETTINGS.channel_config_header);
  const footer = formatTemplate(settings.channel_config_footer, DEFAULT_SETTINGS.channel_config_footer);
  // تکه‌تکه‌کردن هوشمند بر اساس طول واقعی کاراکترها (با احتساب تگ code و Escape)
  const chunks = buildChunkedMessages(
    finalSelection,
    `${header}\n<code>`,
    `</code>\n${footer}`,
    link => escapeHtml(link),
    MAX_TELEGRAM_TEXT_LEN
  );

  const newlySentHashes = [];
  for (const { chunkItems, chunkLines } of chunks) {
    const msgText = `${header ? header + "\n\n" : ""}<code>${chunkLines.join("\n\n")}</code>${footer ? "\n\n" + footer : ""}`;
    const sent = await sendTelegramMessage(env.BOT_TOKEN, settings.channel_id, msgText);
    if (sent) {
      chunkItems.forEach(item => newlySentHashes.push(getConfigFingerprint(item)));
    }
    await new Promise(r => setTimeout(r, 450));
  }

  if (newlySentHashes.length > 0) {
    const updated = [...sentHashes, ...newlySentHashes].slice(-MAX_CONFIG_HISTORY);
    await env.PROXY_KV.put("sent_configs", JSON.stringify(updated));
    logger.log("INFO", `ارسال کانفیگ یکتا به کانال: ${newlySentHashes.length} عدد.`);
  } else {
    logger.log("ERROR", "خطا در ارسال کانفیگ به کانال (ربات ادمین نیست یا آیدی کانال اشتباه است).");
  }
}

// ==========================================
// توابع ارتباط با Telegram Bot API
// ==========================================

async function sendTelegramMessage(token, chatId, text, keyboard = null) {
  try {
    const body = {
      chat_id: chatId,
      text: String(text || ""),
      parse_mode: "HTML",
      disable_web_page_preview: true
    };
    if (keyboard) body.reply_markup = keyboard;
    const res = await fetchWithTimeout(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }, 10000);
    if (!res.ok) return null;
    const json = await res.json();
    return json.ok ? json.result : null;
  } catch {
    return null;
  }
}

async function editTelegramMessage(token, chatId, msgId, text, keyboard = null) {
  if (!msgId) return false;
  try {
    const body = {
      chat_id: chatId,
      message_id: msgId,
      text: String(text || ""),
      parse_mode: "HTML",
      disable_web_page_preview: true
    };
    if (keyboard) body.reply_markup = keyboard;
    const res = await fetchWithTimeout(`https://api.telegram.org/bot${token}/editMessageText`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }, 10000);
    return res.ok;
  } catch {
    return false;
  }
}

async function deleteTelegramMessage(token, chatId, msgId) {
  if (!msgId) return false;
  try {
    const res = await fetchWithTimeout(`https://api.telegram.org/bot${token}/deleteMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, message_id: msgId })
    }, 8000);
    return res.ok;
  } catch {
    return false;
  }
}

async function answerCallbackQuery(token, callbackQueryId, text = "", showAlert = false) {
  try {
    const body = { callback_query_id: callbackQueryId };
    if (text) {
      body.text = text;
      body.show_alert = Boolean(showAlert);
    }
    await fetchWithTimeout(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }, 8000);
  } catch {}
}

async function sendTelegramDocument(token, chatId, caption, filename, fileContent, keyboard = null) {
  try {
    const formData = new FormData();
    formData.append("chat_id", String(chatId));
    formData.append("caption", caption);
    formData.append("parse_mode", "HTML");
    if (keyboard) formData.append("reply_markup", JSON.stringify(keyboard));
    formData.append("document", new Blob([fileContent], { type: "text/plain" }), filename);

    const res = await fetchWithTimeout(`https://api.telegram.org/bot${token}/sendDocument`, {
      method: "POST",
      body: formData
    }, 15000);
    return res.ok;
  } catch {
    return false;
  }
}

// ==========================================
// پنل وب مدیریت (RTL, Mobile Friendly, XSS-Safe)
// ==========================================

function generateHTML() {
  const protocolsJson = JSON.stringify(ALL_PROTOCOLS);
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>دستیار پروکسی و کانفیگ v7.0</title>
  <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>⚡</text></svg>">
  <style>
    :root {
      --bg: #0b1220; --card: #131c31; --surface: #0f172a; --text: #f1f5f9;
      --muted: #94a3b8; --primary: #3b82f6; --success: #10b981; --danger: #ef4444;
      --warning: #f59e0b; --border: #24324d;
    }
    * { box-sizing: border-box; font-family: "Vazirmatn", "IRANSans", system-ui, -apple-system, sans-serif; }
    body { background: var(--bg); color: var(--text); margin: 0; padding: 14px; display: flex; justify-content: center; min-height: 100vh; }
    .container { max-width: 1020px; width: 100%; display: flex; flex-direction: column; gap: 16px; }
    .card { background: var(--card); border-radius: 14px; padding: 18px; border: 1px solid var(--border); box-shadow: 0 8px 24px rgba(0,0,0,0.25); }
    h1 { font-size: 20px; margin: 0 0 10px 0; color: #fff; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    h2 { font-size: 16px; margin: 0 0 12px 0; color: #93c5fd; }
    h3 { font-size: 14px; margin: 0 0 10px 0; color: #cbd5e1; }
    .sub { font-size: 12px; color: var(--muted); }
    .ver { background: rgba(59,130,246,0.18); color: #93c5fd; border: 1px solid rgba(59,130,246,0.4); font-size: 11px; padding: 2px 8px; border-radius: 999px; }
    .form-group { margin-bottom: 12px; }
    label { display: block; margin-bottom: 6px; font-weight: 600; font-size: 13px; color: #e2e8f0; }
    input[type="text"], input[type="number"], select, textarea {
      width: 100%; padding: 10px 12px; border-radius: 9px; border: 1px solid var(--border);
      background: var(--surface); color: #fff; font-size: 13px; outline: none; transition: border-color 0.2s;
    }
    input:focus, select:focus, textarea:focus { border-color: var(--primary); }
    textarea { min-height: 76px; resize: vertical; }
    .ltr { direction: ltr; font-family: ui-monospace, SFMono-Regular, monospace; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
    @media (max-width: 720px) { .grid-2, .grid-4 { grid-template-columns: 1fr 1fr; } }
    @media (max-width: 480px) { .grid-2, .grid-4 { grid-template-columns: 1fr; } body { padding: 8px; } .card { padding: 14px; } }
    .stat-box { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 4px; }
    .stat-val { font-size: 20px; font-weight: 800; color: #fff; }
    .stat-lbl { font-size: 12px; color: var(--muted); }
    .toggle-row { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
    .toggle-label { display: inline-flex; align-items: center; gap: 8px; background: var(--surface); padding: 9px 13px; border-radius: 9px; border: 1px solid var(--border); cursor: pointer; font-size: 13px; }
    input[type="checkbox"] { width: 17px; height: 17px; accent-color: var(--primary); }
    .btn-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    button { background: var(--primary); color: #fff; border: none; padding: 10px 15px; border-radius: 9px; cursor: pointer; font-size: 13px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; transition: filter 0.15s; }
    button:hover { filter: brightness(1.1); }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-sm { padding: 6px 10px; font-size: 12px; border-radius: 7px; }
    .btn-success { background: var(--success); color: #052e16; }
    .btn-danger { background: var(--danger); }
    .btn-warning { background: var(--warning); color: #1c1917; }
    .btn-ghost { background: var(--surface); border: 1px solid var(--border); color: #e2e8f0; }
    .divider { height: 1px; background: var(--border); margin: 18px 0; }
    .health-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; margin-bottom: 12px; }
    .health-item { background: var(--surface); border: 1px solid var(--border); padding: 9px 12px; border-radius: 8px; display: flex; justify-content: space-between; font-size: 13px; }
    .ok { color: var(--success); font-weight: 700; }
    .err { color: var(--danger); font-weight: 700; }
    .proto-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 8px; }
    .proto-item { background: var(--surface); border: 1px solid var(--border); border-radius: 9px; padding: 8px 10px; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .proto-item label { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; }
    .proto-item input[type="number"] { width: 58px; padding: 5px 6px; text-align: center; }
    .src-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px; }
    .src-row { display: grid; grid-template-columns: auto 150px 1fr 110px auto; gap: 6px; align-items: center; background: var(--surface); padding: 8px; border-radius: 9px; border: 1px solid var(--border); }
    @media (max-width: 720px) { .src-row { grid-template-columns: auto 1fr; } .src-row input.ltr { grid-column: 1 / -1; } }
    .log-box { background: #020617; border: 1px solid var(--border); border-radius: 9px; padding: 12px; max-height: 290px; overflow-y: auto; font-size: 12px; }
    .log-entry { padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,0.06); display: flex; gap: 8px; flex-wrap: wrap; align-items: baseline; }
    .log-ts { color: #64748b; font-size: 11px; direction: ltr; }
    .log-lvl { font-weight: 800; padding: 1px 6px; border-radius: 4px; font-size: 11px; }
    .lvl-INFO { color: #34d399; background: rgba(16,185,129,0.14); }
    .lvl-WARN { color: #fbbf24; background: rgba(245,158,11,0.14); }
    .lvl-ERROR { color: #fb7185; background: rgba(244,63,94,0.18); }
    .lvl-CRITICAL { color: #fff; background: #dc2626; }
    .badge { font-size: 10px; padding: 1px 5px; border-radius: 4px; background: var(--warning); color: #000; font-weight: 800; }
    .test-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
    .test-table th, .test-table td { border-bottom: 1px solid var(--border); padding: 7px; text-align: right; }
    .test-table th { color: #93c5fd; }
    .wh-info { background: var(--surface); border: 1px solid var(--border); border-radius: 9px; padding: 10px; font-size: 12px; margin-top: 10px; direction: ltr; text-align: left; white-space: pre-wrap; word-break: break-all; display: none; }
    #toast { position: fixed; top: 16px; left: 50%; transform: translateX(-50%); padding: 11px 18px; border-radius: 10px; display: none; z-index: 9999; font-weight: 700; font-size: 13px; box-shadow: 0 10px 25px rgba(0,0,0,0.4); }
  </style>
</head>
<body>
  <div id="toast"></div>
  <div class="container">

    <div class="card">
      <h1>⚡ دستیار هوشمند پروکسی و کانفیگ <span class="ver">v7.0.0</span></h1>
      <div class="sub">حذف هوشمند تکراری‌ها بر اساس متغیرهای اتصال، کش خودکار کلادفلر، امنیت وب‌هوک و مدیریت چندسورس اولویت‌دار.</div>
      <div class="divider"></div>
      <div class="health-grid">
        <div class="health-item">توکن ربات <span id="st-token">...</span></div>
        <div class="health-item">دیتابیس KV <span id="st-kv">...</span></div>
        <div class="health-item">رمز مدیریت <span id="st-pass">...</span></div>
        <div class="health-item">توکن امن وب‌هوک <span id="st-whsec">...</span></div>
      </div>
      <div class="btn-row">
        <button class="btn-success btn-sm" onclick="setupWebhook()">🔗 اتصال وب‌هوک امن</button>
        <button class="btn-ghost btn-sm" onclick="loadWebhookInfo()">📡 وضعیت وب‌هوک</button>
        <button class="btn-danger btn-sm" onclick="deleteWebhook()">🧹 حذف وب‌هوک</button>
        <button class="btn-warning btn-sm" onclick="clearCache()">♻️ پاکسازی کش سورس‌ها</button>
      </div>
      <div class="wh-info" id="wh-info"></div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <h2 style="margin:0;">📊 آمار زنده سیستم</h2>
        <button class="btn-ghost btn-sm" onclick="loadStats()">🔄 بروزرسانی آمار</button>
      </div>
      <div class="grid-4">
        <div class="stat-box"><span class="stat-val" id="stat-proxies">-</span><span class="stat-lbl">پروکسی آماده (ویندوز / عادی)</span></div>
        <div class="stat-box"><span class="stat-val" id="stat-configs">-</span><span class="stat-lbl">کانفیگ یکتا (کل / کلادفلر)</span></div>
        <div class="stat-box"><span class="stat-val" id="stat-dedup">-</span><span class="stat-lbl">تکراریِ حذف‌شده هوشمند</span></div>
        <div class="stat-box"><span class="stat-val" id="stat-bot">-</span><span class="stat-lbl">درخواست‌های ربات / اینلاین</span></div>
      </div>
      <div class="sub" style="margin-top:8px;" id="stat-extra">تاریخچه هش: ...</div>
    </div>

    <div class="card">
      <h2>⚙️ تنظیمات اصلی، ربات و کانال</h2>
      <div class="toggle-row">
        <label class="toggle-label"><input type="checkbox" id="bot_mode_enabled"> 🤖 ربات پاسخگو</label>
        <label class="toggle-label"><input type="checkbox" id="channel_mode_enabled"> 📢 ارسال خودکار کانال</label>
        <label class="toggle-label" style="border-color:rgba(239,68,68,0.5);"><input type="checkbox" id="rl_enabled"> 🛡️ ضداسپم (پنجره ثابت)</label>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label>آیدی کانال (مثال: @MyChannel یا -100...)</label>
          <input type="text" id="channel_id" class="ltr" placeholder="@MyChannel">
        </div>
        <div class="form-group">
          <label>چت‌آیدی ادمین (دریافت هشدار بحرانی)</label>
          <input type="text" id="admin_chat_id" class="ltr" placeholder="123456789">
        </div>
        <div class="form-group">
          <label>تعداد پروکسی در هر ارسال کانال</label>
          <input type="number" id="post_qty" min="1" max="200">
        </div>
        <div class="form-group">
          <label>مدت کش سورس‌ها (دقیقه، 0 = غیرفعال)</label>
          <input type="number" id="cache_ttl_min" min="0" max="120">
        </div>
        <div class="form-group">
          <label>زمان پنجره ضداسپم (دقیقه)</label>
          <input type="number" id="rl_time" min="1" max="1440">
        </div>
        <div class="form-group">
          <label>سقف درخواست در هر پنجره ضداسپم</label>
          <input type="number" id="rl_reqs" min="1" max="200">
        </div>
      </div>

      <div class="divider"></div>
      <h3>📝 قالب هدر و فوتر پست‌های کانال (متغیرهای {date} و {time})</h3>
      <div class="grid-2">
        <div class="form-group">
          <label>هدر پست پروکسی</label>
          <textarea id="channel_proxy_header"></textarea>
        </div>
        <div class="form-group">
          <label>فوتر پست پروکسی</label>
          <textarea id="channel_proxy_footer"></textarea>
        </div>
        <div class="form-group">
          <label>هدر پست کانفیگ</label>
          <textarea id="channel_config_header"></textarea>
        </div>
        <div class="form-group">
          <label>فوتر پست کانفیگ</label>
          <textarea id="channel_config_footer"></textarea>
        </div>
      </div>

      <div class="divider"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <h3 style="margin:0;">🚀 سورس‌های پروکسی تلگرام</h3>
        <button class="btn-ghost btn-sm" onclick="addSourceRow('proxy')">➕ افزودن سورس پروکسی</button>
      </div>
      <div class="src-list" id="proxy-sources-list"></div>

      <div class="divider"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <h3 style="margin:0;">🌐 سورس‌های کانفیگ VPN (پشتیبانی از متن ساده و Base64)</h3>
        <div class="btn-row">
          <button class="btn-ghost btn-sm" onclick="addSourceRow('config')">➕ افزودن سورس کانفیگ</button>
          <button class="btn-warning btn-sm" id="btn-test-src" onclick="testAllSources()">🧪 بررسی تک‌به‌تک سورس‌ها</button>
        </div>
      </div>
      <div class="src-list" id="config-sources-list"></div>
      <div id="source-test-result" style="overflow-x:auto;"></div>

      <div class="divider"></div>
      <h3>🔌 پروتکل‌های فعال و تعداد ارسالی در هر نوبت کانال (۲۱ پروتکل به‌روز)</h3>
      <div class="proto-grid" id="protocols-grid"></div>

      <div class="divider"></div>
      <div class="btn-row">
        <button onclick="saveSettings()">💾 ذخیره همه تنظیمات</button>
        <button class="btn-ghost" onclick="exportSettings()">⬇️ دانلود بکاپ JSON</button>
        <label class="btn-ghost" style="margin:0;padding:10px 15px;border-radius:9px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;">
          ⬆️ بازیابی از بکاپ JSON
          <input type="file" id="import-file" accept=".json,application/json" style="display:none;" onchange="importSettings(this)">
        </label>
      </div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <h2 style="margin:0;">📜 لاگ‌های سرور</h2>
        <div class="btn-row">
          <button class="btn-warning btn-sm" onclick="loadLogs()">🔄 رفرش</button>
          <button class="btn-danger btn-sm" onclick="clearLogs()">🗑 پاکسازی لاگ</button>
          <button class="btn-ghost btn-sm" onclick="clearHistory('proxies')">ریست هش پروکسی</button>
          <button class="btn-ghost btn-sm" onclick="clearHistory('configs')">ریست هش کانفیگ</button>
        </div>
      </div>
      <div class="log-box" id="log-viewer"></div>
    </div>

  </div>

  <script>
    const ALL_PROTOCOLS = ${protocolsJson};
    const esc = (s) => String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

    const toast = (msg, isErr = false) => {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.style.display = 'block';
      el.style.background = isErr ? 'var(--danger)' : 'var(--success)';
      el.style.color = isErr ? '#fff' : '#052e16';
      setTimeout(() => { el.style.display = 'none'; }, 3200);
    };

    const setHealth = (id, ok) => {
      const el = document.getElementById(id);
      el.textContent = ok ? '✅ OK' : '❌ ERR';
      el.className = ok ? 'ok' : 'err';
    };

    function renderSourceList(kind, items) {
      const container = document.getElementById(kind === 'proxy' ? 'proxy-sources-list' : 'config-sources-list');
      container.innerHTML = '';
      (items || []).forEach((s) => addSourceRow(kind, s));
    }

    function addSourceRow(kind, data = { label: '', url: '', priority: 'normal', enabled: true }) {
      const container = document.getElementById(kind === 'proxy' ? 'proxy-sources-list' : 'config-sources-list');
      const row = document.createElement('div');
      row.className = 'src-row';

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'src-en';
      chk.checked = data.enabled !== false;

      const lbl = document.createElement('input');
      lbl.type = 'text';
      lbl.className = 'src-lbl';
      lbl.placeholder = 'نام سورس';
      lbl.value = data.label || '';

      const url = document.createElement('input');
      url.type = 'text';
      url.className = 'src-url ltr';
      url.placeholder = 'https://...';
      url.value = data.url || '';

      const pri = document.createElement('select');
      pri.className = 'src-pri';
      pri.innerHTML = '<option value="high">اولویت بالا</option><option value="normal">معمولی</option>';
      pri.value = data.priority === 'high' ? 'high' : 'normal';

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn-danger btn-sm';
      del.textContent = 'حذف';
      del.onclick = () => row.remove();

      row.append(chk, lbl, url, pri, del);
      container.appendChild(row);
    }

    function collectSources(kind) {
      const container = document.getElementById(kind === 'proxy' ? 'proxy-sources-list' : 'config-sources-list');
      return Array.from(container.querySelectorAll('.src-row')).map((row, idx) => ({
        enabled: row.querySelector('.src-en').checked,
        label: row.querySelector('.src-lbl').value.trim() || (kind === 'proxy' ? 'Proxy ' : 'Config ') + (idx + 1),
        url: row.querySelector('.src-url').value.trim(),
        priority: row.querySelector('.src-pri').value
      })).filter(s => s.url);
    }

    function initProtocolsGrid() {
      const grid = document.getElementById('protocols-grid');
      grid.innerHTML = ALL_PROTOCOLS.map(p => {
        const badge = p === 'cloudflare' ? '<span class="badge">ویژه</span>' : '';
        const border = p === 'cloudflare' ? 'style="border-color:rgba(245,158,11,0.6);"' : '';
        return '<div class="proto-item" ' + border + '>'
          + '<label><input type="checkbox" id="chk_' + p + '"> ' + badge + ' ' + p.toUpperCase() + '</label>'
          + '<input type="number" id="qty_' + p + '" min="0" max="500" placeholder="0">'
          + '</div>';
      }).join('');
    }

    function renderLogs(logs) {
      const viewer = document.getElementById('log-viewer');
      viewer.innerHTML = '';
      if (!logs || logs.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'text-align:center;color:#64748b;padding:20px;';
        empty.textContent = 'لاگی ثبت نشده است.';
        viewer.appendChild(empty);
        return;
      }
      logs.forEach(l => {
        const entry = document.createElement('div');
        entry.className = 'log-entry';

        const ts = document.createElement('span');
        ts.className = 'log-ts';
        ts.textContent = '[' + String(l.ts || '-') + ']';

        const lvlName = ['INFO', 'WARN', 'ERROR', 'CRITICAL'].includes(l.level) ? l.level : 'INFO';
        const lvl = document.createElement('span');
        lvl.className = 'log-lvl lvl-' + lvlName;
        lvl.textContent = lvlName;

        const msg = document.createElement('span');
        msg.textContent = String(l.msg || '');

        entry.append(ts, lvl, msg);
        viewer.appendChild(entry);
      });
    }

    async function loadLogs() {
      try {
        const res = await fetch('/api/logs');
        if (!res.ok) return;
        const data = await res.json();
        setHealth('st-token', data.health.bot_token);
        setHealth('st-kv', data.health.kv_bound);
        setHealth('st-pass', data.health.admin_pass);
        setHealth('st-whsec', data.health.webhook_secret);
        renderLogs(data.logs);
      } catch (e) { console.error(e); }
    }

    async function loadStats() {
      try {
        const res = await fetch('/api/stats');
        if (!res.ok) return;
        const s = await res.json();
        document.getElementById('stat-proxies').textContent = s.proxies_windows + ' / ' + s.proxies_standard;
        document.getElementById('stat-configs').textContent = s.total_configs + ' / ' + s.cloudflare_configs;
        document.getElementById('stat-dedup').textContent = s.dedup_skipped;
        document.getElementById('stat-bot').textContent = (s.bot_stats.total_requests || 0) + ' / ' + (s.bot_stats.inline_requests || 0);
        document.getElementById('stat-extra').textContent =
          'هش پروکسی‌های ارسال‌شده: ' + s.sent_proxies_count +
          ' | هش کانفیگ‌های ارسال‌شده: ' + s.sent_configs_count +
          ' | سورس‌های Base64: ' + s.base64_sources +
          ' | پاسخ از کش: ' + s.cache_hits;
      } catch (e) { console.error(e); }
    }

    async function loadData() {
      try {
        initProtocolsGrid();
        const res = await fetch('/api/settings');
        const s = await res.json();
        document.getElementById('bot_mode_enabled').checked = !!s.bot_mode_enabled;
        document.getElementById('channel_mode_enabled').checked = !!s.channel_mode_enabled;
        document.getElementById('rl_enabled').checked = !!s.rl_enabled;
        document.getElementById('channel_id').value = s.channel_id || '';
        document.getElementById('admin_chat_id').value = s.admin_chat_id || '';
        document.getElementById('post_qty').value = s.post_qty || 10;
        document.getElementById('cache_ttl_min').value = s.cache_ttl_min ?? 5;
        document.getElementById('rl_time').value = s.rl_time || 60;
        document.getElementById('rl_reqs').value = s.rl_reqs || 5;
        document.getElementById('channel_proxy_header').value = s.channel_proxy_header || '';
        document.getElementById('channel_proxy_footer').value = s.channel_proxy_footer || '';
        document.getElementById('channel_config_header').value = s.channel_config_header || '';
        document.getElementById('channel_config_footer').value = s.channel_config_footer || '';
        renderSourceList('proxy', s.sources || []);
        renderSourceList('config', s.config_sources || []);
        if (s.protocols) {
          ALL_PROTOCOLS.forEach(p => {
            if (s.protocols[p]) {
              document.getElementById('chk_' + p).checked = !!s.protocols[p].enabled;
              document.getElementById('qty_' + p).value = s.protocols[p].qty ?? 0;
            }
          });
        }
        await Promise.all([loadLogs(), loadStats()]);
      } catch (e) { toast('خطا در بارگذاری اطلاعات', true); }
    }

    async function saveSettings() {
      const protocols = {};
      ALL_PROTOCOLS.forEach(p => {
        protocols[p] = {
          enabled: document.getElementById('chk_' + p).checked,
          qty: parseInt(document.getElementById('qty_' + p).value, 10) || 0
        };
      });
      const payload = {
        bot_mode_enabled: document.getElementById('bot_mode_enabled').checked,
        channel_mode_enabled: document.getElementById('channel_mode_enabled').checked,
        rl_enabled: document.getElementById('rl_enabled').checked,
        channel_id: document.getElementById('channel_id').value.trim(),
        admin_chat_id: document.getElementById('admin_chat_id').value.trim(),
        post_qty: parseInt(document.getElementById('post_qty').value, 10) || 10,
        cache_ttl_min: parseInt(document.getElementById('cache_ttl_min').value, 10) || 0,
        rl_time: parseInt(document.getElementById('rl_time').value, 10) || 60,
        rl_reqs: parseInt(document.getElementById('rl_reqs').value, 10) || 5,
        channel_proxy_header: document.getElementById('channel_proxy_header').value,
        channel_proxy_footer: document.getElementById('channel_proxy_footer').value,
        channel_config_header: document.getElementById('channel_config_header').value,
        channel_config_footer: document.getElementById('channel_config_footer').value,
        sources: collectSources('proxy'),
        config_sources: collectSources('config'),
        protocols
      };
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) { toast('تنظیمات با موفقیت ذخیره شد'); loadLogs(); }
      else toast('خطا در ذخیره تنظیمات', true);
    }

    async function testAllSources() {
      const btn = document.getElementById('btn-test-src');
      const box = document.getElementById('source-test-result');
      btn.disabled = true;
      btn.textContent = 'در حال بررسی...';
      try {
        const res = await fetch('/api/test-sources', { method: 'POST' });
        const data = await res.json();
        const rows = (data.results || []).map(r => {
          const st = r.ok ? '<span class="ok">سالم (' + r.status + ')</span>' : '<span class="err">خطا: ' + esc(r.error) + '</span>';
          const b64 = r.isBase64 ? 'Base64' : 'متن';
          return '<tr>'
            + '<td>' + (r.kind === 'proxy' ? 'پروکسی' : 'کانفیگ') + '</td>'
            + '<td>' + esc(r.label) + '</td>'
            + '<td>' + st + '</td>'
            + '<td>' + r.count + ' (' + b64 + ')</td>'
            + '<td>' + r.latencyMs + ' ms</td>'
            + '</tr>';
        }).join('');
        box.innerHTML = '<table class="test-table"><thead><tr><th>نوع</th><th>نام</th><th>وضعیت</th><th>تعداد معتبر</th><th>سرعت</th></tr></thead><tbody>' + rows + '</tbody></table>';
      } catch {
        toast('خطا در تست سورس‌ها', true);
      } finally {
        btn.disabled = false;
        btn.textContent = '🧪 بررسی تک‌به‌تک سورس‌ها';
      }
    }

    async function setupWebhook() {
      const res = await fetch('/api/setup-webhook', { method: 'POST' });
      const data = await res.json();
      if (data.ok) toast('وب‌هوک با کلید امن متصل شد');
      else toast('خطا: ' + (data.description || 'نامشخص'), true);
      loadLogs();
    }

    async function deleteWebhook() {
      if (!confirm('وب‌هوک تلگرام حذف شود؟')) return;
      const res = await fetch('/api/delete-webhook', { method: 'POST' });
      const data = await res.json();
      if (data.ok) toast('وب‌هوک حذف شد');
      else toast('خطا: ' + (data.description || 'نامشخص'), true);
      loadLogs();
    }

    async function loadWebhookInfo() {
      const box = document.getElementById('wh-info');
      const res = await fetch('/api/webhook-info');
      const data = await res.json();
      box.style.display = 'block';
      box.textContent = JSON.stringify(data, null, 2);
    }

    async function clearCache() {
      const res = await fetch('/api/clear-cache', { method: 'POST' });
      if (res.ok) { toast('کش سورس‌ها پاک شد'); loadStats(); loadLogs(); }
    }

    async function clearLogs() {
      const res = await fetch('/api/clear-logs', { method: 'POST' });
      if (res.ok) { toast('لاگ‌ها پاک شدند'); loadLogs(); }
    }

    async function clearHistory(scope) {
      if (!confirm('تاریخچه هش‌های ' + (scope === 'proxies' ? 'پروکسی' : 'کانفیگ') + ' پاک شود؟')) return;
      const res = await fetch('/api/clear-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope })
      });
      if (res.ok) { toast('تاریخچه پاک شد'); loadStats(); loadLogs(); }
    }

    function exportSettings() {
      window.location.href = '/api/export-settings';
    }

    async function importSettings(input) {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const res = await fetch('/api/import-settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: text
        });
        if (res.ok) { toast('بکاپ با موفقیت بازیابی شد'); loadData(); }
        else toast('فایل بکاپ نامعتبر است', true);
      } catch {
        toast('خطا در خواندن فایل بکاپ', true);
      } finally {
        input.value = '';
      }
    }

    window.onload = loadData;
    setInterval(loadLogs, 30000);
  </script>
</body>
</html>`;
}
