export const CONTEXT_WINDOW_SIZE = 14;
export const RECENT_WINDOW_AFTER_SUMMARY = 12;
export const MAX_SUMMARY_WORDS = 350;

function trimToWords(text, maxWords = MAX_SUMMARY_WORDS) {
  const words = String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return `${words.slice(0, maxWords).join(" ")}…`;
}

function truncateLine(text, maxChars = 140) {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return cleaned.length > maxChars
    ? `${cleaned.slice(0, maxChars).trimEnd()}…`
    : cleaned;
}

export function buildCompactSummary(olderMessages = [], maxWords = MAX_SUMMARY_WORDS) {
  if (!Array.isArray(olderMessages) || olderMessages.length === 0) return "";
  const bullets = [];
  for (const msg of olderMessages) {
    if (!msg || typeof msg.content !== "string") continue;
    const roleLabel = msg.role === "assistant" ? "Assistant" : "User";
    const snippet = truncateLine(msg.content, 120);
    if (!snippet) continue;
    bullets.push(`- ${roleLabel}: ${snippet}`);
    if (bullets.length >= 16) break;
  }
  return trimToWords(bullets.join("\n"), maxWords);
}

export async function manageConversationContext(
  messages = [],
  {
    conversationSummary = "",
    maxHistory = CONTEXT_WINDOW_SIZE,
    recentKeep = RECENT_WINDOW_AFTER_SUMMARY,
    maxSummaryWords = MAX_SUMMARY_WORDS,
    summarizeFn = null,
    timeoutMs = 3500,
  } = {}
) {
  const list = Array.isArray(messages) ? messages : [];
  const providedSummary =
    typeof conversationSummary === "string"
      ? trimToWords(conversationSummary, maxSummaryWords)
      : "";

  if (list.length <= maxHistory) {
    return {
      recentMessages: list,
      summary: providedSummary,
      summarizedCount: 0,
      strategy: providedSummary ? "provided-summary" : "full-window",
    };
  }

  const splitIndex = Math.max(0, list.length - recentKeep);
  const olderMessages = list.slice(0, splitIndex);
  const recentMessages = list.slice(splitIndex);

  if (providedSummary) {
    return {
      recentMessages,
      summary: providedSummary,
      summarizedCount: olderMessages.length,
      strategy: "provided-summary",
    };
  }

  if (typeof summarizeFn === "function") {
    try {
      let timerId;
      const aiSummary = await Promise.race([
        summarizeFn(olderMessages),
        new Promise((_, reject) => {
          timerId = setTimeout(() => reject(new Error("SUMMARY_TIMEOUT")), timeoutMs);
        }),
      ]).finally(() => clearTimeout(timerId));

      const cleaned = trimToWords(aiSummary, maxSummaryWords);
      if (cleaned) {
        return {
          recentMessages,
          summary: cleaned,
          summarizedCount: olderMessages.length,
          strategy: "ai-summary",
        };
      }
    } catch {
      // Fall through cleanly to deterministic bullet summary
    }
  }

  const fallbackSummary = buildCompactSummary(olderMessages, maxSummaryWords);
  if (fallbackSummary) {
    return {
      recentMessages,
      summary: fallbackSummary,
      summarizedCount: olderMessages.length,
      strategy: "compact-bullets",
    };
  }

  return {
    recentMessages: list.slice(-maxHistory),
    summary: "",
    summarizedCount: 0,
    strategy: "sliding-window",
  };
}
