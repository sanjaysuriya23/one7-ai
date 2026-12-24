export function sanitizeNickname(value) {
  if (typeof value !== "string") return "";
  let cleaned = "";
  for (const ch of value) {
    const code = ch.codePointAt(0);
    if (code === undefined) continue;
    cleaned += code < 32 || code === 127 ? " " : ch;
  }
  return cleaned
    .replace(/<[^>]*>/g, "")
    .replace(/["'<>`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
}

export function sliceDocumentSmartly(text, budget, userQuery = "") {
  if (!text || text.length <= budget) return text;

  const query = String(userQuery || "");
  const patterns = [
    /\bunit\s*[-–:]?\s*(\d+|[ivx]+)\b/i,
    /\bpart\s*[-–:]?\s*([abc])\b/i,
    /\bq(?:uestion)?\.?\s*(\d+)\b/i,
  ];

  let matchTerm = null;
  for (const re of patterns) {
    const m = re.exec(query);
    if (m) {
      matchTerm = m[0];
      break;
    }
  }

  if (matchTerm) {
    const searchRe = new RegExp(
      matchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*"),
      "i"
    );
    const found = searchRe.exec(text);
    if (found && found.index > 1800) {
      const introLen = Math.min(2000, Math.floor(budget * 0.15));
      const sliceBudget = budget - introLen - 80;
      const start = Math.max(introLen, found.index - 400);
      const end = Math.min(text.length, start + sliceBudget);
      return `${text.slice(0, introLen).trimEnd()}\n\n[... excerpt skipped to matching section "${matchTerm}" ...]\n\n${text.slice(start, end).trimEnd()}\n\n[Note: Excerpt trimmed for context limit.]`;
    }
  }

  return `${text.slice(0, budget).trimEnd()}\n\n[Note: Excerpt trimmed for context limit.]`;
}

export function mergeConsecutiveSameRoleMessages(messagesList) {
  const merged = [];
  for (const msg of messagesList) {
    if (!msg) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.role === msg.role) {
      if (typeof prev.content === "string" && typeof msg.content === "string") {
        prev.content = `${prev.content}\n${msg.content}`.trim();
      } else if (Array.isArray(msg.content) && typeof prev.content === "string") {
        const clonedParts = msg.content.map((part) => ({ ...part }));
        const textPart = clonedParts.find((p) => p.type === "text");
        if (textPart) {
          textPart.text = `${prev.content}\n${textPart.text}`.trim();
          prev.content = clonedParts;
        } else {
          prev.content = [{ type: "text", text: prev.content }, ...clonedParts];
        }
      } else {
        merged.push({ ...msg });
      }
    } else {
      merged.push({ ...msg });
    }
  }
  return merged;
}
