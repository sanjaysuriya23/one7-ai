export const REFUSAL_CHECK_MAX_LEN_NORMAL = 160;
export const REFUSAL_CHECK_MAX_LEN_DOC = 280;

const CANNED_REFUSAL_RE =
  /^(i'm\s+|i\s+am\s+)?sorry,?\s*(but\s+)?i\s+can('t|not)\s+(help|assist|comply|fulfill|provide)(\s+with)?\s+that\.?$/i;

const REFUSAL_POLICY_PHRASES = [
  "cannot provide the answers",
  "can't provide the answers",
  "academic integrity",
  "cannot reproduce or solve",
  "can't reproduce or solve",
  "cannot access or view the specific content of the pdf",
  "can't access or view the specific content of the pdf",
  "as an ai assistant, i cannot",
  "as an ai, i cannot",
  "i cannot solve these exam",
  "i can't solve these exam",
  "i cannot help with cheating",
  "i can't help with cheating",
];

const REFUSAL_PREFIX_RE =
  /^((i'm|i am)\s+)?sorry|^i\s+(cannot|can't|understand you would like)/i;

export function normalizeApostrophes(text) {
  return String(text || "")
    .replace(/[\u2018\u2019\u201B\u0060]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function isRefusalResponse(text) {
  if (typeof text !== "string") return false;
  const normalized = normalizeApostrophes(text);
  if (!normalized) return false;
  if (normalized.length <= 160 && CANNED_REFUSAL_RE.test(normalized)) {
    return true;
  }
  const lower = normalized.toLowerCase();
  const matchesPolicyPhrase = REFUSAL_POLICY_PHRASES.some((phrase) =>
    lower.includes(phrase)
  );
  if (matchesPolicyPhrase) {
    // Only treat as refusal if the reply looks like a refusal without a full worked solution
    const hasWorkedAnswer =
      normalized.length > 900 ||
      /(step\s*1|solution:|answer:|proof:|therefore,?\s|\\rightarrow|\\neg)/i.test(
        normalized
      );
    return !hasWorkedAnswer;
  }
  return false;
}

export function isRefusalPrefix(text) {
  const normalized = normalizeApostrophes(text).toLowerCase();
  if (!normalized) return false;
  if (normalized.length <= 18) {
    return (
      "i'm sorry".startsWith(normalized) ||
      "i am sorry".startsWith(normalized) ||
      "sorry".startsWith(normalized) ||
      "i cannot".startsWith(normalized) ||
      "i can't".startsWith(normalized) ||
      "i understand you would like".startsWith(normalized)
    );
  }
  return REFUSAL_PREFIX_RE.test(normalized);
}

export function getModelFamily(modelId) {
  const id = String(modelId || "").toLowerCase();
  if (/gpt-oss/.test(id)) return "gpt-oss";
  if (/qwen/.test(id)) return "qwen";
  if (/nemotron/.test(id)) return "nemotron";
  if (/lfm/.test(id)) return "lfm";
  if (id === "openrouter/free") return "openrouter-free";
  return id.split("/")[0] || id;
}

export function isGptOssModel(modelId) {
  return /^(groq:)?openai\/gpt-oss-(20b|120b)$/i.test(String(modelId || "").trim());
}

export function stripRefusalsFromHistory(messages) {
  if (!Array.isArray(messages)) return [];
  return messages.filter((msg) => {
    if (!msg || msg.role === "system") return false;
    if (msg.role === "assistant" && isRefusalResponse(msg.content)) return false;
    return true;
  });
}
