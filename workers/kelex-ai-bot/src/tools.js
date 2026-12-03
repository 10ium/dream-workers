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

export function getLiveDateContext() {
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
export async function gatherSmartToolContext(userText, enabled = true) {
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
