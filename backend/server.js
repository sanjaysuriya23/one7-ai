import "dotenv/config";
import cors from "cors";
import express from "express";
import OpenAI from "openai";

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const FALLBACK_MODEL = "openrouter/free";
const MAX_HISTORY_MESSAGES = 20;
const FIRST_TOKEN_TIMEOUT_MS = 35000;
const SYSTEM_PROMPT =
  "You are ONE7 AI, a concise, capable, and helpful AI assistant. Respond clearly using clean Markdown when appropriate.";
const RATE_LIMIT_ERROR_MESSAGE =
  "This free model is currently rate-limited (per-minute or daily cap). Please wait a moment and try again, or switch to another free model from the dropdown.";
const TIMEOUT_ERROR_MESSAGE =
  "The selected model took too long to respond and timed out. Please try again or switch to another free model from the dropdown.";

app.use(cors());
app.use(express.json({ limit: "2mb" }));

let cachedClient = null;
let cachedApiKey = null;

function getOpenRouterClient() {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new OpenAI({
      baseURL: "https://openrouter.ai/api/v1",
      apiKey,
    });
    cachedApiKey = apiKey;
  }

  return cachedClient;
}

function formatIstDateTime(date = new Date()) {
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

function isTimeoutError(error) {
  return (
    error?.code === "ETIMEDOUT" ||
    error?.name === "TimeoutError" ||
    error?.name === "APIConnectionTimeoutError" ||
    /timeout|timed out/i.test(String(error?.message || ""))
  );
}

function isRetryableProviderError(error) {
  if (isTimeoutError(error)) {
    return true;
  }
  const status = Number(error?.status ?? error?.code ?? error?.error?.code);
  if (status === 429 || status === 408 || (status >= 500 && status < 600)) {
    return true;
  }

  const message = String(error?.message || error?.error?.message || "");
  return /\b429\b|\b408\b|rate.?limit|provider returned error|temporarily unavailable|overloaded/i.test(
    message
  );
}

const MODELS_CACHE_TTL_MS = 10 * 60 * 1000;
const UTILITY_MODEL_PATTERN =
  /embed|rerank|guard|moderat|whisper|tts|lyria|audio-only|ocr/i;
let cachedFreeModels = null;
let cachedFreeModelsAt = 0;

function formatContextLabel(length) {
  const num = Number(length);
  if (!Number.isFinite(num) || num <= 0) return "";
  if (num >= 1_000_000) return `${Math.round(num / 1_000_000)}M`;
  if (num >= 1000) return `${Math.round(num / 1000)}K`;
  return String(num);
}

function formatProviderName(modelId) {
  const raw = String(modelId || "")
    .replace(/^~/, "")
    .split("/")[0];
  if (!raw) return "OpenRouter";
  const map = {
    openrouter: "OpenRouter",
    "z-ai": "Z.ai",
    nvidia: "NVIDIA",
    google: "Google",
    recursive: "Recursive",
    liquid: "LiquidAI",
    "prime-intellect": "Prime Intellect",
    scaledown: "ScaleDown",
    "meta-llama": "Meta",
    deepseek: "DeepSeek",
    qwen: "Qwen",
    mistralai: "Mistral",
  };
  return map[raw.toLowerCase()] || raw;
}

function normalizeLiveModel(entry) {
  const id = String(entry?.id || "").trim();
  const contextLength = Number(entry?.context_length) || 0;
  const cleanName = String(entry?.name || id)
    .replace(/^[^:]+:\s*/, "")
    .replace(/\s*\(free\)\s*$/i, "")
    .trim();
  const context = formatContextLabel(contextLength);
  return {
    id,
    label: context ? `${cleanName} (${context})` : cleanName,
    shortLabel: cleanName,
    provider: formatProviderName(id),
    contextLength,
    context,
    group: "Live Free Models",
  };
}

function isFreeChatModel(entry) {
  const id = String(entry?.id || "").trim();
  if (!id || UTILITY_MODEL_PATTERN.test(id)) return false;
  if (id === "openrouter/free" || id.endsWith(":free")) return true;
  const promptPrice = Number(entry?.pricing?.prompt);
  const completionPrice = Number(entry?.pricing?.completion);
  return (
    Number.isFinite(promptPrice) &&
    Number.isFinite(completionPrice) &&
    promptPrice === 0 &&
    completionPrice === 0
  );
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    app: "ONE7 AI",
    keyConfigured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
  });
});

app.get("/api/models", async (_req, res) => {
  const now = Date.now();
  if (cachedFreeModels && now - cachedFreeModelsAt < MODELS_CACHE_TTL_MS) {
    return res.json({
      models: cachedFreeModels,
      source: "cache",
      updatedAt: cachedFreeModelsAt,
    });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const response = await fetch("https://openrouter.ai/api/v1/models", {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      throw new Error(`OpenRouter responded with HTTP ${response.status}`);
    }

    const payload = await response.json();
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    const models = rows
      .filter(isFreeChatModel)
      .map(normalizeLiveModel)
      .sort((a, b) => (b.contextLength || 0) - (a.contextLength || 0));

    cachedFreeModels = models;
    cachedFreeModelsAt = now;

    return res.json({
      models,
      source: "live",
      updatedAt: now,
    });
  } catch (error) {
    if (cachedFreeModels) {
      return res.json({
        models: cachedFreeModels,
        source: "stale-cache",
        updatedAt: cachedFreeModelsAt,
      });
    }
    return res.status(502).json({
      error: error?.message || "Unable to fetch live free models from OpenRouter.",
    });
  }
});

app.post("/api/chat", async (req, res) => {
  const { messages, model, systemPrompt, temperature } = req.body ?? {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "A non-empty messages array is required." });
  }

  const client = getOpenRouterClient();
  if (!client) {
    return res.status(503).json({
      error: "OPENROUTER_API_KEY is not configured in backend/.env.",
    });
  }

  const selectedModel = model || process.env.DEFAULT_MODEL || FALLBACK_MODEL;
  const customPrompt =
    typeof systemPrompt === "string" && systemPrompt.trim()
      ? systemPrompt.trim()
      : SYSTEM_PROMPT;
  const fullSystemPrompt = `Current date and time: ${formatIstDateTime()}\n\nDo not output <tool_call> tags or invoke any tools/functions; respond directly in plain text/markdown only.\n\n${customPrompt}`;

  const numericTemperature =
    typeof temperature === "number"
      ? temperature
      : typeof temperature === "string" && temperature.trim() !== ""
        ? Number(temperature)
        : NaN;
  const resolvedTemperature = Number.isFinite(numericTemperature)
    ? Math.min(2, Math.max(0, numericTemperature))
    : 0.7;

  // Keep only the last 20 non-system messages so free-tier prompts stay fast
  const recentMessages = messages
    .filter((msg) => msg && msg.role !== "system")
    .slice(-MAX_HISTORY_MESSAGES);

  const upstreamMessages = [
    { role: "system", content: fullSystemPrompt },
    ...recentMessages,
  ];

  const controller = new AbortController();
  let tokensSent = false;

  res.once("close", () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  const openSseStream = () => {
    if (res.headersSent) return;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
  };

  const streamModel = async (targetModel, fallbackFrom = null) => {
    const attemptController = new AbortController();
    let timedOut = false;

    const onClientAbort = () => attemptController.abort();
    if (controller.signal.aborted) {
      attemptController.abort();
    } else {
      controller.signal.addEventListener("abort", onClientAbort, { once: true });
    }

    const firstTokenTimer = setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, FIRST_TOKEN_TIMEOUT_MS);

    let metaSent = false;

    try {
      const stream = await client.chat.completions.create(
        {
          model: targetModel,
          messages: upstreamMessages,
          temperature: resolvedTemperature,
          stream: true,
        },
        { signal: attemptController.signal }
      );

      for await (const chunk of stream) {
        if (controller.signal.aborted || res.writableEnded) {
          break;
        }

        if (chunk?.error) {
          const streamErr = new Error(
            chunk.error.message || "Provider returned error"
          );
          streamErr.status = chunk.error.code;
          throw streamErr;
        }

        const content = chunk.choices?.[0]?.delta?.content;
        if (content) {
          clearTimeout(firstTokenTimer);
          if (!res.headersSent) {
            openSseStream();
          }
          if (fallbackFrom && !metaSent) {
            res.write(
              `data: ${JSON.stringify({
                meta: { fallbackFrom, modelUsed: targetModel },
              })}\n\n`
            );
            metaSent = true;
          }
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
          tokensSent = true;
        }
      }

      if (!controller.signal.aborted && !res.writableEnded) {
        if (!res.headersSent) {
          openSseStream();
        }
        if (fallbackFrom && !metaSent) {
          res.write(
            `data: ${JSON.stringify({
              meta: { fallbackFrom, modelUsed: targetModel },
            })}\n\n`
          );
        }
        res.write("data: [DONE]\n\n");
        res.end();
      }
    } catch (err) {
      if (timedOut && !controller.signal.aborted) {
        const timeoutErr = new Error(TIMEOUT_ERROR_MESSAGE);
        timeoutErr.code = "ETIMEDOUT";
        timeoutErr.status = 504;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(firstTokenTimer);
      controller.signal.removeEventListener("abort", onClientAbort);
    }
  };

  const sendErrorResponse = (error) => {
    const timedOut = isTimeoutError(error);
    const retryable = isRetryableProviderError(error);
    const message = timedOut
      ? TIMEOUT_ERROR_MESSAGE
      : retryable
        ? RATE_LIMIT_ERROR_MESSAGE
        : error?.message || "Failed to stream response from OpenRouter.";

    if (!res.headersSent) {
      const status = timedOut
        ? 504
        : retryable
          ? 429
          : Number.isInteger(error?.status) && error.status >= 400 && error.status < 600
            ? error.status
            : 500;
      return res.status(status).json({ error: message });
    }

    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  };

  try {
    await streamModel(selectedModel);
  } catch (error) {
    if (controller.signal.aborted || error?.name === "AbortError") {
      return;
    }

    if (
      !tokensSent &&
      selectedModel !== FALLBACK_MODEL &&
      isRetryableProviderError(error)
    ) {
      console.warn(
        `[ONE7 AI] ${selectedModel} failed (${error?.message || "provider error"}); falling back to ${FALLBACK_MODEL}`
      );

      try {
        await streamModel(FALLBACK_MODEL, selectedModel);
        return;
      } catch (fallbackError) {
        if (controller.signal.aborted || fallbackError?.name === "AbortError") {
          return;
        }
        return sendErrorResponse(fallbackError);
      }
    }

    return sendErrorResponse(error);
  }
});

app.listen(PORT, () => {
  console.log(`ONE7 AI backend listening on http://localhost:${PORT}`);
});
