import { analyzeLanguageMessage } from "./languageMirror.js";

export const DEFAULT_CHARACTERISTICS = Object.freeze({
  personality: "default",
  warmth: "medium",
  enthusiasm: "low",
  response_length: "balanced",
  formatting: "clean",
  emoji_usage: "low",
});

export const ALLOWED_CHARACTERISTICS = Object.freeze({
  personality: new Set(["default", "friendly", "direct", "mentor"]),
  warmth: new Set(["low", "medium", "high"]),
  enthusiasm: new Set(["low", "medium", "high"]),
  response_length: new Set(["concise", "balanced", "detailed"]),
  formatting: new Set(["clean", "structured", "minimal"]),
  emoji_usage: new Set(["none", "low", "medium"]),
});

export const DEFAULT_STYLE_PROFILE = Object.freeze({
  language_mode: "auto",
  preferred_language: "auto",
  preferred_script: "roman",
  tone: "friendly",
  formality: "casual",
  explanation_style: "step_by_step",
  technical_terms: "english",
  code_switching: true,
  ...DEFAULT_CHARACTERISTICS,
});

const ALLOWED_LANG_PREFS = new Set([
  "auto",
  "english",
  "tanglish",
  "tamil",
  "hinglish",
  "hindi",
  "manglish",
  "malayalam",
  "tenglish",
  "telugu",
]);

const ALLOWED_TONES = new Set(["casual", "balanced", "friendly", "formal"]);

function scriptForLanguage(lang) {
  switch (lang) {
    case "tamil":
      return "tamil";
    case "hindi":
      return "devanagari";
    case "malayalam":
      return "malayalam";
    case "telugu":
      return "telugu";
    default:
      return "latin";
  }
}

export function normalizeCharacteristics(raw) {
  const result = { ...DEFAULT_CHARACTERISTICS };
  if (!raw || typeof raw !== "object") return result;

  const source =
    raw.characteristics && typeof raw.characteristics === "object"
      ? { ...raw.characteristics, ...raw }
      : raw;

  for (const [key, allowed] of Object.entries(ALLOWED_CHARACTERISTICS)) {
    if (typeof source[key] === "string") {
      const normalized = source[key].trim().toLowerCase();
      if (allowed.has(normalized)) {
        result[key] = normalized;
      }
    }
  }
  return result;
}

export function resolveConversationStyle({
  latestMessage = "",
  history = [],
  userStylePrefs = null,
  memories = [],
} = {}) {
  const analysis = analyzeLanguageMessage(latestMessage, history);
  const style = { ...DEFAULT_STYLE_PROFILE };

  // 1. Apply lightweight language hint from saved Memory only when in auto mode
  if (Array.isArray(memories)) {
    const joined = memories
      .filter((m) => !(m && typeof m === "object" && m.enabled === false))
      .map((m) => (typeof m === "string" ? m : m?.content || ""))
      .join(" ")
      .toLowerCase();
    if (/prefer(s)?\s+tanglish|reply\s+in\s+tanglish/.test(joined)) {
      style.preferred_language = "tanglish";
    } else if (/prefer(s)?\s+tamil\s+script/.test(joined)) {
      style.preferred_language = "tamil";
      style.preferred_script = "tamil";
    }
  }

  let explicitEmojiOverride = false;

  // 2. Apply explicit Settings preferences (including model-independent characteristics)
  if (userStylePrefs && typeof userStylePrefs === "object") {
    const rawLang = String(
      userStylePrefs.language_mode || userStylePrefs.language || "auto"
    )
      .trim()
      .toLowerCase();
    if (ALLOWED_LANG_PREFS.has(rawLang)) {
      style.language_mode = rawLang;
      style.preferred_language = rawLang;
      if (rawLang !== "auto") {
        style.preferred_script = scriptForLanguage(rawLang);
      }
    }

    const rawTone = String(userStylePrefs.tone || "").trim().toLowerCase();
    if (ALLOWED_TONES.has(rawTone)) {
      style.tone = rawTone;
      style.formality =
        rawTone === "formal"
          ? "formal"
          : rawTone === "balanced"
            ? "neutral"
            : "casual";
    }

    const chars = normalizeCharacteristics(userStylePrefs);
    Object.assign(style, chars);
    const charSource =
      userStylePrefs.characteristics && typeof userStylePrefs.characteristics === "object"
        ? { ...userStylePrefs.characteristics, ...userStylePrefs }
        : userStylePrefs;
    explicitEmojiOverride =
      typeof charSource.emoji_usage === "string" &&
      ALLOWED_CHARACTERISTICS.emoji_usage.has(
        charSource.emoji_usage.trim().toLowerCase()
      );
  }

  // 3. Per-turn resolution priority:
  //    explicit override > detected turn signal (when language_mode is auto) > user preference > default
  if (analysis.explicitOverride) {
    style.resolved_language = analysis.explicitOverride.language;
    style.resolved_script = analysis.explicitOverride.script;
    style.override_applied = true;
  } else if (style.language_mode && style.language_mode !== "auto") {
    style.resolved_language = style.language_mode;
    style.resolved_script = scriptForLanguage(style.language_mode);
    style.override_applied = false;
  } else {
    style.resolved_language = analysis.language;
    style.resolved_script = analysis.script;
    style.override_applied = false;
  }

  // Adjust tone/formality per intent without overwriting explicit user emoji choice
  if (analysis.intent === "formal") {
    style.formality = "formal";
    if (!explicitEmojiOverride) style.emoji_usage = "none";
  } else if (analysis.intent === "academic") {
    style.explanation_style = "step_by_step";
    if (!explicitEmojiOverride) style.emoji_usage = "none";
  } else if (analysis.intent === "technical") {
    style.technical_terms = "english";
    style.explanation_style = "direct_with_example";
  } else if (analysis.intent === "short_greeting") {
    style.explanation_style = "concise_greeting";
  }

  if (analysis.needsSimplification) {
    style.explanation_style = "simple_reexplain";
  }

  return { style, analysis };
}
