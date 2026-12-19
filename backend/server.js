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

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    app: "ONE7 AI",
    keyConfigured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
  });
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
