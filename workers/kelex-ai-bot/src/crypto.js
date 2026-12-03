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
export async function encryptSecret(plaintext, masterSecret) {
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
export async function decryptSecret(ciphertext, masterSecret) {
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
export function redactSecrets(input, extraSecrets = []) {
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
export function timingSafeEqualStr(a, b) {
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
