import { sanitizeHttpUrl, runWebSearch as defaultRunWebSearch } from "./webSearch.js";

const MAX_SUBQUERIES = 3;
const MAX_UNIQUE_SOURCES = 9;
const MAX_SNIPPET_CHARS = 280;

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
      // Fall through to line parsing / deterministic fallback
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
        domain: String(src.domain || "").trim() || new URL(normalizedUrl).hostname.replace(/^www\./i, ""),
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
    emit = () => {},
    searchFn = defaultRunWebSearch,
    plannerFn = null,
    signal = null,
    maxSources = MAX_UNIQUE_SOURCES,
  } = {}
) {
  const cleanTopic = String(topic || "").replace(/\s+/g, " ").trim().slice(0, 260);
  if (!cleanTopic) {
    return { subqueries: [], sources: [] };
  }

  emit({
    type: "tool.started",
    tool: "deep_research",
    step: "Planning research…",
  });

  const subqueries = await planResearchSubqueries(cleanTopic, { plannerFn });
  if (signal?.aborted) {
    emit({ type: "tool.completed", tool: "deep_research" });
    return { subqueries, sources: [] };
  }

  const batches = [];
  for (let i = 0; i < subqueries.length; i += 1) {
    if (signal?.aborted) break;
    const subquery = subqueries[i];
    emit({
      type: "tool.progress",
      tool: "deep_research",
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
      step: "Synthesizing research report…",
    });
  }

  emit({ type: "tool.completed", tool: "deep_research" });
  return { subqueries, sources };
}
