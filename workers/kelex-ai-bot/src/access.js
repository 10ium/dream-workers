import { MODELS, MODEL_KEYS } from "./config.js";
import { decryptSecret } from "./crypto.js";
import { isInAccessList } from "./db.js";

/**
 * 4-layer access control engine:
 * 1. Owner (Super Admin) always has full unconditional access.
 * 2. Group access (in groups): everyone | allowlist | none (plus blocklist).
 * 3. User access (global): everyone | allowlist | owner_only (plus blocklist).
 * 4. Feature & Per-model access: chat_access_mode + model_policy_<key> + BYOK unlock.
 */

export function isOwner(userId, env) {
  if (!env.OWNER_ID || !userId) return false;
  const owners = String(env.OWNER_ID)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return owners.includes(String(userId));
}

export async function checkBaseAccess(db, env, settings, userId, chat) {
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

export async function checkChatFeatureAccess(db, env, settings, userId) {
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

export async function checkAudioFeatureAccess(db, env, settings, userId) {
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
export async function resolveModelCredentials(db, env, settings, userRecord, modelKey, mode = null) {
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
export async function getPermittedModelsForUser(db, env, settings, userRecord, mode = "translate") {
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
