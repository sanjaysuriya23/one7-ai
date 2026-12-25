import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import {
  DEFAULT_OPENROUTER_MODEL,
  DOC_FALLBACK_CHAIN,
  FALLBACK_CHAIN,
  GEMINI_BASE_URL,
  GROQ_BASE_URL,
  MODEL_UNAVAILABLE_MESSAGE,
  OPENROUTER_BASE_URL,
  RATE_LIMIT_ERROR_MESSAGE,
  TOKEN_LIMIT_ERROR_MESSAGE,
  VISION_FALLBACK_CHAIN,
  getGeminiModelId,
} from "../config/models.js";
import { isGptOssModel } from "./refusalGuard.js";

let cachedOpenRouterClient = null;
let cachedOpenRouterKey = null;
let cachedGroqClient = null;
let cachedGroqKey = null;
let cachedGeminiClient = null;
let cachedGeminiKey = null;
let cachedSupabaseAdmin = null;
let cachedSupabaseAdminSig = null;

export function getOpenRouterClient() {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedOpenRouterClient || cachedOpenRouterKey !== apiKey) {
    cachedOpenRouterClient = new OpenAI({
      baseURL: OPENROUTER_BASE_URL,
      apiKey,
    });
    cachedOpenRouterKey = apiKey;
  }
  return cachedOpenRouterClient;
}

export function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedGroqClient || cachedGroqKey !== apiKey) {
    cachedGroqClient = new OpenAI({
      baseURL: GROQ_BASE_URL,
      apiKey,
    });
    cachedGroqKey = apiKey;
  }
  return cachedGroqClient;
}

export function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiClient = new OpenAI({
      baseURL: GEMINI_BASE_URL,
      apiKey,
    });
    cachedGeminiKey = apiKey;
  }
  return cachedGeminiClient;
}

export function getSupabaseAdminClient() {
  const url =
    process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  const sig = `${url}|${serviceKey.slice(0, 8)}`;
  if (!cachedSupabaseAdmin || cachedSupabaseAdminSig !== sig) {
    cachedSupabaseAdmin = createClient(url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedSupabaseAdminSig = sig;
  }
  return cachedSupabaseAdmin;
}

export function resolveProviderAndModel(rawModel) {
  const modelId = String(rawModel || "").trim();
  if (modelId.startsWith("groq:")) {
    return {
      provider: "groq",
      fullId: modelId,
      upstreamModel: modelId.slice("groq:".length),
    };
  }
  if (modelId.startsWith("gemini:")) {
    return {
      provider: "gemini",
      fullId: modelId,
      upstreamModel: modelId.slice("gemini:".length),
    };
  }
  if (modelId.startsWith("openrouter:")) {
    const clean = modelId.slice("openrouter:".length);
    return {
      provider: "openrouter",
      fullId: clean,
      upstreamModel: clean,
    };
  }
  return {
    provider: "openrouter",
    fullId: modelId || DEFAULT_OPENROUTER_MODEL,
    upstreamModel: modelId || DEFAULT_OPENROUTER_MODEL,
  };
}

export function getClientForProvider(provider) {
  if (provider === "groq") return getGroqClient();
  if (provider === "gemini") return getGeminiClient();
  return getOpenRouterClient();
}

export function buildAttemptSequence(
  requestedModel,
  { hasImages = false, hasDocuments = false } = {}
) {
  const attempts = [];
  const seen = new Set();

  const addAttempt = (id) => {
    const resolved = resolveProviderAndModel(id);
    if (seen.has(resolved.fullId)) return;
    if (!getClientForProvider(resolved.provider)) return;
    seen.add(resolved.fullId);
    attempts.push(resolved);
  };

  const geminiId = process.env.GEMINI_API_KEY?.trim() ? getGeminiModelId() : null;

  if (hasImages) {
    // Dedicated vision-only chain: Groq vision -> Gemini (if set) -> OpenRouter vision
    addAttempt(VISION_FALLBACK_CHAIN[0]);
    if (geminiId) addAttempt(geminiId);
    for (const visionModel of VISION_FALLBACK_CHAIN.slice(1)) {
      addAttempt(visionModel);
    }
    const primary = attempts[0] || resolveProviderAndModel(VISION_FALLBACK_CHAIN[0]);
    return { primary, attempts };
  }

  // Skip gpt-oss models on uploaded study PDFs / documents to prevent false-positive refusals
  if (hasDocuments && isGptOssModel(requestedModel)) {
    addAttempt(DOC_FALLBACK_CHAIN[0]);
    if (geminiId) addAttempt(geminiId);
    for (const docModel of DOC_FALLBACK_CHAIN.slice(1)) {
      addAttempt(docModel);
    }
    const primary = attempts[0] || resolveProviderAndModel(DOC_FALLBACK_CHAIN[0]);
    return { primary, attempts };
  }

  // Order: requested -> remaining Groq -> Gemini (if configured) -> OpenRouter free pool
  const primary = resolveProviderAndModel(requestedModel);
  addAttempt(primary.fullId);
  for (const fallback of FALLBACK_CHAIN) {
    const resolved = resolveProviderAndModel(fallback);
    if (resolved.provider === "groq") addAttempt(fallback);
  }
  if (geminiId) addAttempt(geminiId);
  for (const fallback of FALLBACK_CHAIN) {
    const resolved = resolveProviderAndModel(fallback);
    if (resolved.provider !== "groq") addAttempt(fallback);
  }

  return { primary, attempts };
}

export function parseResetSeconds(error) {
  const retryAfter =
    error?.headers?.["retry-after"] ??
    error?.headers?.get?.("retry-after") ??
    error?.response?.headers?.get?.("retry-after");
  if (retryAfter !== undefined && retryAfter !== null) {
    const numeric = Number(retryAfter);
    if (Number.isFinite(numeric) && numeric > 0) {
      return Math.ceil(numeric);
    }
  }

  const msg = String(error?.message || error?.error?.message || "");
  const match =
    /try again in\s+(\d+(?:\.\d+)?)\s*(s|sec|second|m|min|minute|h|hr|hour)/i.exec(
      msg
    );
  if (match) {
    const value = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (unit.startsWith("h")) return Math.ceil(value * 3600);
    if (unit.startsWith("m")) return Math.ceil(value * 60);
    return Math.ceil(value);
  }
  return 60;
}

export function classifyError(error) {
  const status = Number(error?.status ?? error?.code ?? error?.error?.code);
  const message = String(error?.message || error?.error?.message || "");
  const lower = message.toLowerCase();

  if (
    error?.code === "TOKEN_LIMIT_REACHED" ||
    /token.*limit|quota.*exceed|insufficient_quota|tokens per/i.test(lower)
  ) {
    return {
      code: "TOKEN_LIMIT_REACHED",
      status: 429,
      resetInSeconds: parseResetSeconds(error),
      message: TOKEN_LIMIT_ERROR_MESSAGE,
      retryable: true,
    };
  }

  if (status === 429 || /\b429\b|rate.?limit/i.test(lower)) {
    return {
      code: "RATE_LIMITED",
      status: 429,
      resetInSeconds: parseResetSeconds(error),
      message: RATE_LIMIT_ERROR_MESSAGE,
      retryable: true,
    };
  }

  const isTimeout =
    error?.code === "ETIMEDOUT" ||
    error?.name === "TimeoutError" ||
    error?.name === "APIConnectionTimeoutError" ||
    /timeout|timed out/i.test(lower);

  const isEmpty = error?.code === "EMPTY_COMPLETION";
  const isRefusal = error?.code === "FALSE_POSITIVE_REFUSAL";
  const isPayloadTooLarge =
    status === 413 ||
    /request too large|payload too large|tokens per minute/i.test(lower);

  if (
    isTimeout ||
    isEmpty ||
    isRefusal ||
    isPayloadTooLarge ||
    status === 404 ||
    status === 408 ||
    (status >= 500 && status < 600) ||
    /provider returned error|temporarily unavailable|overloaded|model.*not found|does not exist/i.test(
      lower
    )
  ) {
    return {
      code: "MODEL_UNAVAILABLE",
      status: isTimeout ? 504 : 503,
      resetInSeconds: 0,
      message: MODEL_UNAVAILABLE_MESSAGE,
      retryable: true,
    };
  }

  return {
    code: "MODEL_UNAVAILABLE",
    status:
      Number.isInteger(status) && status >= 400 && status < 600 ? status : 500,
    resetInSeconds: 0,
    message: message || MODEL_UNAVAILABLE_MESSAGE,
    retryable: false,
  };
}
