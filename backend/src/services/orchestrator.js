import { buildStudyModeDirective } from "./studyMode.js";

export const SUPPORTED_MODES = new Set([
  "chat",
  "deep_research",
  "study",
  "data_analysis",
  "space",
]);

const LIVE_INFO_RE =
  /\b(latest|today|right now|current price|stock price|crypto price|breaking news|news today|recent news|weather|score today|match score|2026 release|just released|this week|this month)\b/i;

const SPACE_DIRECTIVE = `Space Artifact Mode:
- Generate ONE clean, complete, self-contained interactive HTML document inside a single fenced \`\`\`html code block so the user can open it immediately in ONE7 AI's live sandboxed Preview and save it to Space.
- Use clean neutral CSS (responsive mobile layout, readable typography, zero external CDN dependencies that might fail offline).
- Keep the brief explanatory text outside the code block to 1-2 crisp lines.`;

const DATA_ANALYSIS_DIRECTIVE = `Data Analysis Mode:
- The user attached structured tabular data (CSV/TSV/JSON) with deterministically computed exact metrics provided in \`dataAnalysisSummary\`.
- Use ONLY those verified computed numbers (sum, mean, min, max, median, missing counts, value counts, group-by totals) — NEVER invent, re-estimate, or hallucinate calculations.
- Highlight clear patterns, outliers, and actionable takeaways using clean Markdown tables or bullets.
- Whenever the user asks for a chart or visualization, output a clean self-contained \`\`\`html code block containing a crisp inline SVG chart (with readable labels and responsive viewBox, zero external scripts) so the user can open it immediately in the live Preview.`;

export function hasLiveInfoIntent(message) {
  const sample = String(message || "").trim();
  if (!sample) return false;
  return LIVE_INFO_RE.test(sample);
}

function sanitizeSkillDirective(activeSkill) {
  if (!activeSkill || typeof activeSkill !== "object") return "";
  const instructions = String(activeSkill.instructions || "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, 1500);
  if (!instructions) return "";
  const name =
    String(activeSkill.name || "Custom Skill")
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 60) || "Custom Skill";
  return `Active Skill — ${name}:\n${instructions}`;
}

export function orchestrateRequest({
  message = "",
  history = [],
  requestedMode = "chat",
  webSearch = undefined,
  hasImages = false,
  hasDataStats = false,
  stylePrefs = null,
  activeSkill = null,
} = {}) {
  const rawMode = String(requestedMode || "chat").trim().toLowerCase();
  let mode = SUPPORTED_MODES.has(rawMode) ? rawMode : "chat";

  // Automatically elevate to data_analysis when verified stats are attached in default chat mode
  if (mode === "chat" && hasDataStats) {
    mode = "data_analysis";
  }

  // Auto-detect study slash commands even from default chat mode
  const trimmedMsg = String(message || "").trim();
  if (mode === "chat" && /^\/(quiz|flashcards)\b/i.test(trimmedMsg)) {
    mode = "study";
  }

  // Smart auto-web search in chat mode unless explicitly disabled (webSearch === false)
  const autoWebSearch =
    mode === "chat" &&
    webSearch !== false &&
    webSearch !== true &&
    !hasImages &&
    hasLiveInfoIntent(trimmedMsg);

  const systemDirectives = [];
  let recommendedModelTier = "default";

  if (hasImages) {
    recommendedModelTier = "vision";
  }

  if (mode === "deep_research") {
    recommendedModelTier = "reasoning";
    systemDirectives.push(
      `Deep Research Mode:
Synthesize a thorough, objective, well-structured research report using ONLY the numbered web sources provided.
Structure your report with these clean Markdown headings:
## Executive Summary
## Key Findings
(Use inline citations like [1], [2] for factual claims. Never fabricate URLs.)
## Comparisons & Trade-offs
## Conflicting Evidence & Limitations
## Conclusion`
    );
  } else if (mode === "study") {
    recommendedModelTier = "default";
    systemDirectives.push(
      buildStudyModeDirective({ message: trimmedMsg, history, stylePrefs })
    );
  } else if (mode === "data_analysis") {
    recommendedModelTier = "reasoning";
    systemDirectives.push(DATA_ANALYSIS_DIRECTIVE);
  } else if (mode === "space") {
    recommendedModelTier = "coding";
    systemDirectives.push(SPACE_DIRECTIVE);
  }

  const skillDirective = sanitizeSkillDirective(activeSkill);
  if (skillDirective) {
    systemDirectives.push(skillDirective);
  }

  return {
    mode,
    autoWebSearch,
    systemDirectives,
    recommendedModelTier,
  };
}
