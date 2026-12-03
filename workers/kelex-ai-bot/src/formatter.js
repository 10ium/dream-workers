/**
 * Telegram HTML conversion and smart hierarchical message splitter.
 * Telegram Bot API caps text messages at 4,096 UTF-16 code units.
 */

export function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Convert common Markdown output from LLMs into safe Telegram HTML.
 * Protects fenced code blocks and inline code before formatting text.
 */
export function markdownToTelegramHtml(rawText) {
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
export function splitPlainText(text, maxLen = 3700) {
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
export function buildHtmlChunks({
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
