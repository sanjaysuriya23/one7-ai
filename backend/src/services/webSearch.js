const TAVILY_SEARCH_URL = "https://api.tavily.com/search";
const TAVILY_TIMEOUT_MS = 8000;
const FALLBACK_TIMEOUT_MS = 6000;
const MAX_SNIPPET_CHARS = 350;
const USER_AGENT = "ONE7-AI/1.0 (https://one7-ai.vercel.app)";

function stripHtml(text) {
  return String(text || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return parsed.toString();
  } catch {
    return "";
  }
}

function extractDomain(safeUrl) {
  try {
    return new URL(safeUrl).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

function truncateSnippet(rawText, maxChars = MAX_SNIPPET_CHARS) {
  const clean = stripHtml(rawText);
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars).trimEnd()}…`;
}

export function normalizeSearchResults(rawItems, maxResults = 5) {
  const results = [];
  const seenUrls = new Set();

  for (const item of Array.isArray(rawItems) ? rawItems : []) {
    if (results.length >= maxResults) break;
    const url = sanitizeHttpUrl(item?.url);
    if (!url || seenUrls.has(url)) continue;
    const title = stripHtml(item?.title || extractDomain(url)).slice(0, 140);
    const snippet = truncateSnippet(item?.snippet || item?.content || "");
    if (!title && !snippet) continue;
    seenUrls.add(url);
    results.push({
      id: results.length + 1,
      title: title || extractDomain(url),
      url,
      domain: extractDomain(url),
      snippet,
    });
  }

  return results;
}

async function searchWithTavily(query, maxResults, apiKey) {
  const response = await fetch(TAVILY_SEARCH_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      search_depth: "basic",
      max_results: maxResults,
      include_answer: false,
    }),
    signal: AbortSignal.timeout(TAVILY_TIMEOUT_MS),
  });

  // Credit limit exhausted — do not retry Tavily
  if (response.status === 432 || response.status === 433) {
    console.warn(
      `[ONE7 AI] Tavily credit limit exhausted (HTTP ${response.status}) — falling back to zero-key search`
    );
    return { exhausted: true, results: [] };
  }

  if (!response.ok) {
    console.warn(`[ONE7 AI] Tavily search failed (HTTP ${response.status})`);
    return { exhausted: false, results: [] };
  }

  const data = await response.json();
  const normalized = normalizeSearchResults(data?.results, maxResults);
  return { exhausted: false, results: normalized };
}

async function searchWithDuckDuckGo(query, maxResults) {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(FALLBACK_TIMEOUT_MS),
  });
  if (!response.ok) return [];
  const data = await response.json();
  const items = [];

  if (data?.AbstractURL && data?.AbstractText) {
    items.push({
      title: data.Heading || query,
      url: data.AbstractURL,
      snippet: data.AbstractText,
    });
  }

  const pushTopic = (topic) => {
    if (!topic) return;
    if (Array.isArray(topic.Topics)) {
      for (const nested of topic.Topics) pushTopic(nested);
      return;
    }
    if (topic.FirstURL && topic.Text) {
      items.push({
        title: topic.Text.split(" - ")[0] || query,
        url: topic.FirstURL,
        snippet: topic.Text,
      });
    }
  };

  if (Array.isArray(data?.RelatedTopics)) {
    for (const topic of data.RelatedTopics) {
      if (items.length >= maxResults * 2) break;
      pushTopic(topic);
    }
  }

  return normalizeSearchResults(items, maxResults);
}

async function searchWithWikipedia(query, maxResults) {
  const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=${maxResults}&namespace=0&format=json`;
  const response = await fetch(searchUrl, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(FALLBACK_TIMEOUT_MS),
  });
  if (!response.ok) return [];
  const payload = await response.json();
  if (!Array.isArray(payload) || payload.length < 4) return [];

  const titles = Array.isArray(payload[1]) ? payload[1] : [];
  const descriptions = Array.isArray(payload[2]) ? payload[2] : [];
  const urls = Array.isArray(payload[3]) ? payload[3] : [];

  const items = [];
  for (let i = 0; i < titles.length && items.length < maxResults; i += 1) {
    items.push({
      title: titles[i],
      url: urls[i],
      snippet: descriptions[i] || `Wikipedia article for ${titles[i]}.`,
    });
  }

  // Enrich top Wikipedia hit with REST summary extract if snippet is sparse
  if (items.length > 0 && (!items[0].snippet || items[0].snippet.length < 80)) {
    try {
      const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(items[0].title)}`;
      const sumRes = await fetch(summaryUrl, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(FALLBACK_TIMEOUT_MS),
      });
      if (sumRes.ok) {
        const sumData = await sumRes.json();
        if (sumData?.extract) {
          items[0].snippet = sumData.extract;
        }
      }
    } catch {
      // Keep opensearch snippet
    }
  }

  return normalizeSearchResults(items, maxResults);
}

export async function runWebSearch(rawQuery, { maxResults = 5 } = {}) {
  const query = String(rawQuery || "").replace(/\s+/g, " ").trim().slice(0, 260);
  if (!query) {
    return { query: "", provider: "fallback", sources: [] };
  }

  const limit = Math.min(8, Math.max(1, Number(maxResults) || 5));
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();

  if (tavilyKey) {
    try {
      const tavily = await searchWithTavily(query, limit, tavilyKey);
      if (tavily.results.length > 0) {
        return { query, provider: "tavily", sources: tavily.results };
      }
    } catch (err) {
      console.warn(
        `[ONE7 AI] Tavily search error — falling back: ${err?.message || "unknown error"}`
      );
    }
  }

  // Zero-key fallback: DuckDuckGo Instant Answer + Wikipedia OpenSearch/Summary
  const [ddgSettled, wikiSettled] = await Promise.allSettled([
    searchWithDuckDuckGo(query, limit),
    searchWithWikipedia(query, limit),
  ]);

  const combinedRaw = [
    ...(ddgSettled.status === "fulfilled" ? ddgSettled.value : []),
    ...(wikiSettled.status === "fulfilled" ? wikiSettled.value : []),
  ];
  const sources = normalizeSearchResults(combinedRaw, limit);

  return { query, provider: "fallback", sources };
}

export function formatSourcesForPrompt(sources) {
  if (!Array.isArray(sources) || sources.length === 0) return "";
  const lines = sources.map(
    (src) =>
      `[${src.id}] ${src.title} (${src.domain}): ${src.snippet || "No excerpt available."}`
  );
  return [
    "Web search results (use these facts to answer accurately; cite inline using [1], [2], etc., and NEVER fabricate URLs or links):",
    ...lines,
  ].join("\n");
}
