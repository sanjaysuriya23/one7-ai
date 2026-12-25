import crypto from "node:crypto";
import { sanitizeHttpUrl, runWebSearch as defaultRunWebSearch } from "./webSearch.js";

const MAX_SUBQUERIES = 3;
const MAX_UNIQUE_SOURCES = 9;
const MAX_SNIPPET_CHARS = 280;
const RESEARCH_RUN_TTL_MS = 10 * 60 * 1000; // 10-minute safety TTL for Render RAM

// Lightweight in-memory live steering registry (always cleaned up in finally)
export const activeResearchRuns = new Map();

function pruneExpiredRuns() {
  const now = Date.now();
  for (const [id, run] of activeResearchRuns.entries()) {
    if (now - run.createdAt > RESEARCH_RUN_TTL_MS) {
      activeResearchRuns.delete(id);
    }
  }
}

export function getActiveResearchRunCount() {
  pruneExpiredRuns();
  return activeResearchRuns.size;
}

export function steerResearchRun(researchId, rawInstruction) {
  pruneExpiredRuns();
  const id = String(researchId || "").trim();
  const run = activeResearchRuns.get(id);
  if (!run) return null;

  const instruction = String(rawInstruction || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
  if (!instruction) {
    const err = new Error("Refinement instruction cannot be empty.");
    err.status = 400;
    throw err;
  }

  run.steeringQueue.push(instruction);
  run.updatedRequirements.push(instruction);
  return { ok: true, queuedCount: run.steeringQueue.length };
}

function fallbackSubqueries(topic) {
  const clean = String(topic || "").replace(/\s+/g, " ").trim().slice(0, 140);
  if (!clean) return [];
  return [
    `${clean} overview key facts`,
    `${clean} comparison pros cons trade-offs`,
    `${clean} limitations recent developments`,
  ];
}

function parsePlannedQueries(rawText, fallback) {
  const text = String(rawText || "").trim();
  const jsonMatch = /\[[\s\S]*?\]/.exec(text);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .map((q) => String(q || "").replace(/\s+/g, " ").trim().slice(0, 160))
          .filter((q) => q.length >= 4);
        const unique = [...new Set(cleaned)].slice(0, MAX_SUBQUERIES);
        if (unique.length >= 2) return unique;
      }
    } catch {
      // Fall through to deterministic fallback
    }
  }
  return fallback;
}

export async function planResearchSubqueries(
  topic,
  { plannerFn = null } = {}
) {
  const fallback = fallbackSubqueries(topic);
  if (!topic || !plannerFn) return fallback;

  try {
    const raw = await plannerFn(topic);
    return parsePlannedQueries(raw, fallback);
  } catch {
    return fallback;
  }
}

export function deduplicateAndRankSources(
  batches = [],
  { maxSources = MAX_UNIQUE_SOURCES, maxSnippetChars = MAX_SNIPPET_CHARS } = {}
) {
  const byUrl = new Map();

  for (const batch of batches) {
    const sources = Array.isArray(batch) ? batch : [];
    for (let i = 0; i < sources.length; i += 1) {
      const src = sources[i];
      const normalizedUrl = sanitizeHttpUrl(src?.url);
      if (!normalizedUrl) continue;

      const key = normalizedUrl.replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
      const score = Math.max(1, 5 - i);
      const existing = byUrl.get(key);
      if (existing) {
        existing.score += score;
        if ((src.snippet || "").length > (existing.snippet || "").length) {
          existing.snippet = String(src.snippet).slice(0, maxSnippetChars);
        }
        continue;
      }

      const rawSnippet = String(src.snippet || "").replace(/\s+/g, " ").trim();
      byUrl.set(key, {
        title: String(src.title || src.domain || normalizedUrl).slice(0, 140),
        url: normalizedUrl,
        domain:
          String(src.domain || "").trim() ||
          new URL(normalizedUrl).hostname.replace(/^www\./i, ""),
        snippet:
          rawSnippet.length > maxSnippetChars
            ? `${rawSnippet.slice(0, maxSnippetChars).trimEnd()}…`
            : rawSnippet,
        score,
      });
    }
  }

  return Array.from(byUrl.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSources)
    .map((item, idx) => ({
      id: idx + 1,
      title: item.title,
      url: item.url,
      domain: item.domain,
      snippet: item.snippet,
    }));
}

export async function runDeepResearch(
  topic,
  {
    researchId: providedId,
    emit = () => {},
    searchFn = defaultRunWebSearch,
    plannerFn = null,
    signal = null,
    maxSources = MAX_UNIQUE_SOURCES,
  } = {}
) {
  const cleanTopic = String(topic || "").replace(/\s+/g, " ").trim().slice(0, 260);
  if (!cleanTopic) {
    return { researchId: null, subqueries: [], sources: [], updatedRequirements: [] };
  }

  pruneExpiredRuns();
  const researchId =
    providedId ||
    (typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `res-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const runState = {
    id: researchId,
    createdAt: Date.now(),
    steeringQueue: [],
    updatedRequirements: [],
  };
  activeResearchRuns.set(researchId, runState);

  const batches = [];
  let subqueries = [];

  const drainSteeringQueue = async () => {
    if (runState.steeringQueue.length === 0 || signal?.aborted) return;
    const items = runState.steeringQueue.splice(0, runState.steeringQueue.length);
    const combinedRefinement = items.join("; ").slice(0, 240);
    emit({
      type: "tool.progress",
      tool: "deep_research",
      researchId,
      step: "Updating plan with your refinement…",
    });

    try {
      const refinementQuery = `${cleanTopic} ${combinedRefinement}`.slice(0, 220);
      const result = await searchFn(refinementQuery, { maxResults: 4 });
      if (Array.isArray(result?.sources) && result.sources.length > 0) {
        batches.push(result.sources);
      }
    } catch {
      // Keep previously gathered sources intact
    }
  };

  try {
    emit({
      type: "tool.started",
      tool: "deep_research",
      researchId,
      step: "Planning research…",
    });

    subqueries = await planResearchSubqueries(cleanTopic, { plannerFn });
    if (signal?.aborted) {
      return {
        researchId,
        subqueries,
        sources: [],
        updatedRequirements: [...runState.updatedRequirements],
      };
    }

    for (let i = 0; i < subqueries.length; i += 1) {
      if (signal?.aborted) break;
      await drainSteeringQueue();
      if (signal?.aborted) break;

      const subquery = subqueries[i];
      emit({
        type: "tool.progress",
        tool: "deep_research",
        researchId,
        step: `Searching (${i + 1}/${subqueries.length}): ${subquery}`,
      });

      try {
        const result = await searchFn(subquery, { maxResults: 4 });
        if (Array.isArray(result?.sources) && result.sources.length > 0) {
          batches.push(result.sources);
        }
      } catch {
        // Keep remaining sub-queries resilient
      }
    }

    // Drain any refinement submitted during the final search
    await drainSteeringQueue();

    const sources = deduplicateAndRankSources(batches, { maxSources });

    if (!signal?.aborted && sources.length > 0) {
      emit({
        type: "citations",
        sources,
      });
    }

    if (!signal?.aborted) {
      emit({
        type: "tool.progress",
        tool: "deep_research",
        researchId,
        step: "Synthesizing research report…",
      });
    }

    return {
      researchId,
      subqueries,
      sources,
      updatedRequirements: [...runState.updatedRequirements],
    };
  } finally {
    activeResearchRuns.delete(researchId);
    emit({ type: "tool.completed", tool: "deep_research", researchId });
  }
}
