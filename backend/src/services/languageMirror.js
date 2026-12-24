const TANGLISH_WORD_RE =
  /\b(da|dei|machan|macha|thala|nanba|innaiku|enna|illa|illai|pannu|panna|sollu|poda|podi|vada|va|po|epdi|eppadi|iruka|irukku|sari|seri|theva|onnum|nandri|vanakkam|romba|konjam|aama|ama|vendam|venum|yenna|yaen|paaru|theriyuma|theriyala|nallaa|nalla|pesu|kudu|vaa|thambi|anna|akka)\b/i;

const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/;

export const LANGUAGE_DIRECTIVES = {
  tanglish:
    'The user wrote in Tanglish (Tamil written in English/Latin letters). Reply naturally in casual, accurate Tanglish using ONLY English/Latin letters — NEVER use Tamil Unicode script (தமிழ்). Keep it friendly, witty, and human; treat playful slang like "poda dei", "enna da", or "super da" as friendly banter, never refuse it. Avoid robotic closers like "Have a great day!" or "Feel free to drop by."',
  english:
    "The user's latest message is in English. Reply in clear, natural, friendly English — do NOT switch to Tamil script even if earlier messages used Tanglish. Be direct and conversational, never robotic.",
  tamil_script:
    "The user wrote in Tamil script. Reply naturally in clear Tamil script.",
};

export function detectLatestLanguageMode(text) {
  const sample = String(text || "").trim();
  if (!sample) return "english";
  if (TAMIL_SCRIPT_RE.test(sample)) return "tamil_script";
  if (TANGLISH_WORD_RE.test(sample)) return "tanglish";
  return "english";
}

export function getLanguageDirective(text) {
  const mode = detectLatestLanguageMode(text);
  return {
    mode,
    directive: LANGUAGE_DIRECTIVES[mode] || LANGUAGE_DIRECTIVES.english,
  };
}

export function formatIstDateTime(date = new Date()) {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);

  return `${formatted.replace(" at ", ", ")} IST`;
}
