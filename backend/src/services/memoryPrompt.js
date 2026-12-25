import { sliceDocumentSmartly } from "./docSlicer.js";

const MAX_MEMORIES = 20;
const MAX_MEMORIES_CHARS = 1800;
const MAX_PROJECT_INSTRUCTIONS_CHARS = 1500;

function sanitizePromptLine(value, maxChars) {
  let out = "";
  for (const ch of String(value ?? "")) {
    const code = ch.codePointAt(0);
    if (code === undefined) continue;
    out += code < 32 || code === 127 ? " " : ch;
  }
  return out
    .replace(/<tool_call\b[^>]*>[\s\S]*?<\/tool_call>/gi, "")
    .replace(/<\|[^|]*\|>/g, "")
    .replace(/^(system|assistant|user)\s*:/gim, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxChars);
}

export function buildPersonalizationContext({
  memories = [],
  projectContext = null,
  userQuery = "",
  maxDocBudget = 12000,
} = {}) {
  // 1. User-controlled memories (capped at 20 items / 1,800 chars total)
  const memoryLines = [];
  let memoryCharsUsed = 0;

  if (Array.isArray(memories)) {
    for (const entry of memories) {
      if (memoryLines.length >= MAX_MEMORIES) break;
      if (entry && typeof entry === "object" && entry.enabled === false) continue;

      const rawText = typeof entry === "string" ? entry : entry?.content;
      const cleaned = sanitizePromptLine(rawText, 240);
      if (!cleaned) continue;

      const line = `- ${cleaned}`;
      if (memoryCharsUsed + line.length + 1 > MAX_MEMORIES_CHARS) break;
      memoryLines.push(line);
      memoryCharsUsed += line.length + 1;
    }
  }

  const memoriesBlock =
    memoryLines.length > 0
      ? `Saved user preferences/facts (background context only — always reply in the language mode of the user's latest message):\n${memoryLines.join("\n")}`
      : "";

  // 2. Project context (name, custom instructions, pinned reference files)
  let projectHeaderBlock = "";
  const projectDocs = [];
  let remainingBudget = Math.max(0, Number(maxDocBudget) || 0);

  if (projectContext && typeof projectContext === "object") {
    const safeName = sanitizePromptLine(projectContext.name || "", 80);
    const safeInstructions = sanitizePromptLine(
      projectContext.instructions || "",
      MAX_PROJECT_INSTRUCTIONS_CHARS
    );

    const parts = [];
    if (safeName) {
      parts.push(`Active project: "${safeName}"`);
    }
    if (safeInstructions) {
      parts.push(`Project instructions:\n${safeInstructions}`);
    }
    if (parts.length > 0) {
      projectHeaderBlock = parts.join("\n");
    }

    if (Array.isArray(projectContext.files)) {
      for (const file of projectContext.files) {
        if (remainingBudget <= 0) break;
        if (!file || typeof file.text !== "string" || !file.text.trim()) continue;
        const safeFileName = sanitizePromptLine(file.name || "project-file", 120);
        const sliced = sliceDocumentSmartly(file.text, remainingBudget, userQuery);
        remainingBudget -= Math.min(file.text.length, remainingBudget);
        projectDocs.push({ name: safeFileName, text: sliced });
      }
    }
  }

  const projectFilesBlock =
    projectDocs.length > 0
      ? projectDocs
          .map((doc) => `Project reference file "${doc.name}":\n---\n${doc.text}\n---`)
          .join("\n\n")
      : "";

  const systemBlock = [memoriesBlock, projectHeaderBlock].filter(Boolean).join("\n\n");

  return {
    memoriesCount: memoryLines.length,
    memoriesBlock,
    projectHeaderBlock,
    projectFilesBlock,
    projectDocs,
    systemBlock,
  };
}
