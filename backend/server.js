import "dotenv/config";
import cors from "cors";
import express from "express";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
const FIRST_TOKEN_TIMEOUT_MS = 15000;
const MAX_HISTORY_MESSAGES = 20;
const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
const FALLBACK_CHAIN = [
  "nvidia/nemotron-3.5-super-vl:free",
  "liquid/lfm-3-1.7b:free",
  "openrouter/free",
];
const SYSTEM_PROMPT =
  "You are ONE7 AI, a concise, capable, and helpful AI assistant. Respond clearly using clean Markdown when appropriate.";
const NO_TOOL_CALL_INSTRUCTION =
  "Do not output <tool_call> tags or invoke any tools/functions; respond directly in plain text/markdown only.";

const RATE_LIMIT_ERROR_MESSAGE =
  "This model is temporarily rate-limited. Please wait a moment or switch to another model from the selector.";
const TOKEN_LIMIT_ERROR_MESSAGE =
  "Your token quota for this model has been reached. Please switch to another available model to continue chatting.";
const MODEL_UNAVAILABLE_MESSAGE =
  "The selected model is temporarily unavailable or returned no content. Please try another model from the selector.";

app.use(cors());
app.use(express.json({ limit: "2mb" }));

let cachedOpenRouterClient = null;
let cachedOpenRouterKey = null;
let cachedGroqClient = null;
let cachedGroqKey = null;
let cachedSupabaseAdmin = null;
let cachedSupabaseAdminSig = null;

function getOpenRouterClient() {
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

function getGroqClient() {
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

function getSupabaseAdminClient() {
  const url = process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim();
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

function resolveProviderAndModel(rawModel) {
  const modelId = String(rawModel || "").trim();
  if (modelId.startsWith("groq:")) {
    return {
      provider: "groq",
      fullId: modelId,
      upstreamModel: modelId.slice("groq:".length),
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

function getClientForProvider(provider) {
  return provider === "groq" ? getGroqClient() : getOpenRouterClient();
}

function buildAttemptSequence(requestedModel) {
  const primary = resolveProviderAndModel(requestedModel);
  const attempts = [];
  const seen = new Set();

  const addAttempt = (id) => {
    const resolved = resolveProviderAndModel(id);
    if (seen.has(resolved.fullId)) return;
    if (!getClientForProvider(resolved.provider)) return;
    seen.add(resolved.fullId);
    attempts.push(resolved);
  };

  addAttempt(primary.fullId);
  for (const fallback of FALLBACK_CHAIN) {
    addAttempt(fallback);
  }

  return { primary, attempts };
}

function sanitizeNickname(value) {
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

function parseResetSeconds(error) {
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
  const match = /try again in\s+(\d+(?:\.\d+)?)\s*(s|sec|second|m|min|minute|h|hr|hour)/i.exec(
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

function classifyError(error) {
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

  if (
    isTimeout ||
    isEmpty ||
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
    status: Number.isInteger(status) && status >= 400 && status < 600 ? status : 500,
    resetInSeconds: 0,
    message: message || MODEL_UNAVAILABLE_MESSAGE,
    retryable: false,
  };
}

// Lightweight health check for UptimeRobot & frontend live dot
app.get("/api/health", (_req, res) => {
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const openrouterConfigured = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  res.json({
    status: "ok",
    app: "ONE7 AI",
    keyConfigured: groqConfigured || openrouterConfigured,
    groqConfigured,
    openrouterConfigured,
  });
});

// Lightweight provider/model availability summary
app.get("/api/models/health", (_req, res) => {
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const openrouterConfigured = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  res.json({
    status: "ok",
    groqConfigured,
    openrouterConfigured,
    defaultModel: groqConfigured ? "groq:openai/gpt-oss-20b" : DEFAULT_OPENROUTER_MODEL,
    fallbacks: FALLBACK_CHAIN,
    firstTokenTimeoutMs: FIRST_TOKEN_TIMEOUT_MS,
  });
});

// Delete authenticated user's account & chats (requires SUPABASE_SERVICE_ROLE_KEY)
app.delete("/api/account", async (req, res) => {
  const authHeader = String(req.headers.authorization || "");
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length).trim()
    : "";

  if (!token) {
    return res.status(401).json({
      error: "Missing authentication token. Please sign in again.",
      code: "UNAUTHORIZED",
    });
  }

  const supabaseAdmin = getSupabaseAdminClient();
  if (!supabaseAdmin) {
    return res.status(503).json({
      error:
        "Account deletion is not configured on the backend yet. Please add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Render environment variables.",
      code: "ADMIN_NOT_CONFIGURED",
    });
  }

  try {
    const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
    if (userError || !userData?.user?.id) {
      return res.status(401).json({
        error: "Your session has expired or is invalid. Please sign in again.",
        code: "UNAUTHORIZED",
      });
    }

    const userId = userData.user.id;

    // Delete conversations (messages cascade via foreign key constraint)
    const { error: convDeleteError } = await supabaseAdmin
      .from("conversations")
      .delete()
      .eq("user_id", userId);

    if (convDeleteError) {
      console.warn("[ONE7 AI] Failed deleting conversations for user:", convDeleteError.message);
    }

    const { error: deleteUserError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (deleteUserError) {
      return res.status(500).json({
        error: deleteUserError.message || "Failed to delete Supabase user account.",
        code: "DELETE_FAILED",
      });
    }

    return res.json({ deleted: true, userId });
  } catch (error) {
    return res.status(500).json({
      error: error?.message || "Unexpected error while deleting account.",
      code: "DELETE_FAILED",
    });
  }
});

app.post("/api/chat", async (req, res) => {
  const { messages, model, systemPrompt, temperature, nickname } = req.body ?? {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({
      error: "A non-empty messages array is required.",
      code: "BAD_REQUEST",
      resetInSeconds: 0,
    });
  }

  const defaultRequested = getGroqClient()
    ? "groq:openai/gpt-oss-20b"
    : process.env.DEFAULT_MODEL || DEFAULT_OPENROUTER_MODEL;
  const requestedModel = model || defaultRequested;

  const { primary, attempts } = buildAttemptSequence(requestedModel);

  if (attempts.length === 0) {
    return res.status(503).json({
      error:
        "No AI provider API key is configured. Please add GROQ_API_KEY or OPENROUTER_API_KEY in backend/.env or Render environment variables.",
      code: "MODEL_UNAVAILABLE",
      resetInSeconds: 0,
    });
  }

  const customPrompt =
    typeof systemPrompt === "string" && systemPrompt.trim()
      ? systemPrompt.trim()
      : SYSTEM_PROMPT;
  const cleanNickname = sanitizeNickname(nickname);
  const nicknameInstruction = cleanNickname
    ? `\n\nThe user's nickname is "${cleanNickname}". Address the user naturally using their nickname "${cleanNickname}" in your response (once naturally, without repeating it awkwardly).`
    : "";
  const fullSystemPrompt = `Current date and time: ${formatIstDateTime()}\n\n${NO_TOOL_CALL_INSTRUCTION}${nicknameInstruction}\n\n${customPrompt}`;

  const numericTemperature =
    typeof temperature === "number"
      ? temperature
      : typeof temperature === "string" && temperature.trim() !== ""
        ? Number(temperature)
        : NaN;
  const resolvedTemperature = Number.isFinite(numericTemperature)
    ? Math.min(2, Math.max(0, numericTemperature))
    : 0.7;

  // Keep only the last 20 non-system messages for speed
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

  const streamAttempt = async (target, fallbackFrom = null) => {
    const client = getClientForProvider(target.provider);
    if (!client) {
      const missingKeyErr = new Error(`${target.provider.toUpperCase()} API key is not configured.`);
      missingKeyErr.status = 503;
      throw missingKeyErr;
    }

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
    let emittedContentChars = 0;

    try {
      const isGroqGptOss =
        target.provider === "groq" &&
        /^openai\/gpt-oss-(20b|120b)$/i.test(target.upstreamModel);
      const requestBody = {
        model: target.upstreamModel,
        messages: upstreamMessages,
        temperature: resolvedTemperature,
        stream: true,
      };
      if (isGroqGptOss) {
        requestBody.reasoning_effort = "low";
      }

      let stream;
      try {
        stream = await client.chat.completions.create(requestBody, {
          signal: attemptController.signal,
        });
      } catch (createErr) {
        const errMsg = String(createErr?.message || createErr?.error?.message || "");
        if (
          isGroqGptOss &&
          Number(createErr?.status) === 400 &&
          /reasoning_effort/i.test(errMsg)
        ) {
          const { reasoning_effort: _ignored, ...bodyWithoutEffort } = requestBody;
          stream = await client.chat.completions.create(bodyWithoutEffort, {
            signal: attemptController.signal,
          });
        } else {
          throw createErr;
        }
      }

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

        // Capture visible text content only (ignore reasoning-only delta tokens)
        const content = chunk.choices?.[0]?.delta?.content;
        if (typeof content === "string" && content.length > 0) {
          clearTimeout(firstTokenTimer);
          if (!res.headersSent) {
            openSseStream();
          }
          if (fallbackFrom && !metaSent) {
            res.write(
              `data: ${JSON.stringify({
                meta: {
                  fallbackFrom,
                  modelUsed: target.fullId,
                  provider: target.provider,
                },
              })}\n\n`
            );
            metaSent = true;
          }
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
          emittedContentChars += content.length;
          tokensSent = true;
        }
      }

      if (controller.signal.aborted || res.writableEnded) {
        return;
      }

      // Never silently finish with zero visible content characters!
      if (emittedContentChars === 0) {
        const emptyErr = new Error("Model returned an empty completion.");
        emptyErr.code = "EMPTY_COMPLETION";
        emptyErr.status = 503;
        throw emptyErr;
      }

      res.write("data: [DONE]\n\n");
      res.end();
    } catch (err) {
      if (timedOut && !controller.signal.aborted) {
        const timeoutErr = new Error(
          `Model timed out after ${Math.round(FIRST_TOKEN_TIMEOUT_MS / 1000)}s.`
        );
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

  let lastError = null;

  for (let i = 0; i < attempts.length; i += 1) {
    const target = attempts[i];
    const fallbackFrom = target.fullId !== primary.fullId ? primary.fullId : null;

    if (fallbackFrom) {
      console.warn(
        `[ONE7 AI] Failing over from ${primary.fullId} -> ${target.fullId} (${target.provider})`
      );
    }

    try {
      await streamAttempt(target, fallbackFrom);
      return;
    } catch (error) {
      if (controller.signal.aborted || error?.name === "AbortError") {
        return;
      }

      lastError = error;
      const info = classifyError(error);

      // Once visible tokens have started streaming, we cannot switch models cleanly
      if (tokensSent || !info.retryable || i === attempts.length - 1) {
        const payload = {
          error: info.message,
          code: info.code,
          resetInSeconds: info.resetInSeconds,
          model: target.fullId,
        };

        if (!res.headersSent) {
          return res.status(info.status).json(payload);
        }

        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
          res.end();
        }
        return;
      }
    }
  }

  const finalInfo = classifyError(lastError);
  if (!res.headersSent) {
    return res.status(finalInfo.status).json({
      error: finalInfo.message,
      code: finalInfo.code,
      resetInSeconds: finalInfo.resetInSeconds,
    });
  }
  if (!res.writableEnded) {
    res.write(
      `data: ${JSON.stringify({
        error: finalInfo.message,
        code: finalInfo.code,
        resetInSeconds: finalInfo.resetInSeconds,
      })}\n\n`
    );
    res.end();
  }
});

app.listen(PORT, () => {
  console.log(`ONE7 AI backend listening on http://localhost:${PORT}`);
});
