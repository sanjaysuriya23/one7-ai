import "dotenv/config";
import path from "node:path";
import cors from "cors";
import express from "express";
import mammoth from "mammoth";
import multer from "multer";
import OpenAI from "openai";
import { PDFParse } from "pdf-parse";
import { createClient } from "@supabase/supabase-js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
const FIRST_TOKEN_TIMEOUT_MS = 15000;
const VISION_FIRST_TOKEN_TIMEOUT_MS = 25000;
const MAX_HISTORY_MESSAGES = 14;
const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const API_VERSION = "2026.12.23-r1";
const MAX_EXTRACTED_DOC_CHARS = 45000;
const MAX_GROQ_DOC_CHARS = 20000;
const STUDY_DOC_INSTRUCTION =
  "The user has attached their own study notes/practice problems for self-study tutoring. Always read the attached text directly and provide clear, step-by-step explanations and worked solutions. If the user asks to go one by one or doesn't specify a problem number, immediately work through Problem #1 in full detail and ask if they want to continue to #2.";
const REFUSAL_CHECK_MAX_LEN_NORMAL = 160;
const REFUSAL_CHECK_MAX_LEN_DOC = 280;
const CANNED_REFUSAL_RE =
  /^(i'm\s+|i\s+am\s+)?sorry,?\s*(but\s+)?i\s+can('t|not)\s+(help|assist|comply|fulfill|provide)(\s+with)?\s+that\.?$/i;
const REFUSAL_POLICY_PHRASES = [
  "cannot provide the answers",
  "can't provide the answers",
  "academic integrity",
  "cannot reproduce or solve",
  "can't reproduce or solve",
  "cannot access or view the specific content of the pdf",
  "can't access or view the specific content of the pdf",
  "as an ai assistant, i cannot",
  "as an ai, i cannot",
  "i cannot solve these exam",
  "i can't solve these exam",
  "i cannot help with cheating",
  "i can't help with cheating",
];
const REFUSAL_PREFIX_RE =
  /^((i'm|i am)\s+)?sorry|^i\s+(cannot|can't|understand you would like)/i;
const TANGLISH_WORD_RE =
  /\b(da|dei|machan|macha|thala|nanba|innaiku|enna|illa|illai|pannu|panna|sollu|poda|podi|vada|va|po|epdi|eppadi|iruka|irukku|sari|seri|theva|onnum|nandri|vanakkam|romba|konjam|aama|ama|vendam|venum|yenna|yaen|paaru|theriyuma|theriyala|nallaa|nalla|pesu|kudu|vaa|thambi|anna|akka)\b/i;
const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/;
const LANGUAGE_DIRECTIVES = {
  tanglish:
    'The user wrote in Tanglish (Tamil written in English/Latin letters). Reply naturally in casual, accurate Tanglish using ONLY English/Latin letters — NEVER use Tamil Unicode script (தமிழ்). Keep it friendly, witty, and human; treat playful slang like "poda dei", "enna da", or "super da" as friendly banter, never refuse it. Avoid robotic closers like "Have a great day!" or "Feel free to drop by."',
  english:
    "The user's latest message is in English. Reply in clear, natural, friendly English — do NOT switch to Tamil script even if earlier messages used Tanglish. Be direct and conversational, never robotic.",
  tamil_script:
    "The user wrote in Tamil script. Reply naturally in clear Tamil script.",
};
const GROQ_WHISPER_MODEL = "whisper-large-v3";
const GROQ_WHISPER_FALLBACK_MODEL = "whisper-large-v3-turbo";
const WHISPER_PROMPT =
  "Casual English and Tanglish conversation. Transcribe clearly in Latin script.";
const GROQ_QWEN_MODEL = "groq:qwen/qwen3.8-27b";
const GROQ_GPT_OSS_120B_MODEL = "groq:openai/gpt-oss-120b";
const VISION_FALLBACK_CHAIN = [
  GROQ_QWEN_MODEL,
  "nvidia/nemotron-3.5-super-vl:free",
  "openrouter/free",
];
const DOC_FALLBACK_CHAIN = [
  GROQ_QWEN_MODEL,
  "nvidia/nemotron-3.5-super-vl:free",
  "liquid/lfm-3-1.7b:free",
  "openrouter/free",
];
const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
const FALLBACK_CHAIN = [
  GROQ_QWEN_MODEL,
  GROQ_GPT_OSS_120B_MODEL,
  "nvidia/nemotron-3.5-super-vl:free",
  "liquid/lfm-3-1.7b:free",
  "openrouter/free",
];

function detectLatestLanguageMode(text) {
  const sample = String(text || "").trim();
  if (!sample) return "english";
  if (TAMIL_SCRIPT_RE.test(sample)) return "tamil_script";
  if (TANGLISH_WORD_RE.test(sample)) return "tanglish";
  return "english";
}

function mergeConsecutiveSameRoleMessages(messagesList) {
  const merged = [];
  for (const msg of messagesList) {
    if (!msg) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.role === msg.role) {
      if (typeof prev.content === "string" && typeof msg.content === "string") {
        prev.content = `${prev.content}\n${msg.content}`.trim();
      } else if (Array.isArray(msg.content) && typeof prev.content === "string") {
        const textPart = msg.content.find((p) => p.type === "text");
        if (textPart) {
          textPart.text = `${prev.content}\n${textPart.text}`.trim();
          prev.content = msg.content;
        } else {
          prev.content = [{ type: "text", text: prev.content }, ...msg.content];
        }
      } else {
        merged.push(msg);
      }
    } else {
      merged.push({ ...msg });
    }
  }
  return merged;
}

function normalizeApostrophes(text) {
  return String(text || "")
    .replace(/[\u2018\u2019\u201B\u0060]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function isRefusalResponse(text) {
  if (typeof text !== "string") return false;
  const normalized = normalizeApostrophes(text);
  if (!normalized) return false;
  if (normalized.length <= 160 && CANNED_REFUSAL_RE.test(normalized)) {
    return true;
  }
  const lower = normalized.toLowerCase();
  const matchesPolicyPhrase = REFUSAL_POLICY_PHRASES.some((phrase) =>
    lower.includes(phrase)
  );
  if (matchesPolicyPhrase) {
    // Only treat as refusal if the reply looks like a refusal without a full worked solution
    const hasWorkedAnswer =
      normalized.length > 900 ||
      /(step\s*1|solution:|answer:|proof:|therefore,?\s|\\rightarrow|\\neg)/i.test(
        normalized
      );
    return !hasWorkedAnswer;
  }
  return false;
}

function isRefusalPrefix(text) {
  const normalized = normalizeApostrophes(text).toLowerCase();
  if (!normalized) return false;
  if (normalized.length <= 18) {
    return (
      "i'm sorry".startsWith(normalized) ||
      "i am sorry".startsWith(normalized) ||
      "sorry".startsWith(normalized) ||
      "i cannot".startsWith(normalized) ||
      "i can't".startsWith(normalized) ||
      "i understand you would like".startsWith(normalized)
    );
  }
  return REFUSAL_PREFIX_RE.test(normalized);
}

function getModelFamily(modelId) {
  const id = String(modelId || "").toLowerCase();
  if (/gpt-oss/.test(id)) return "gpt-oss";
  if (/qwen/.test(id)) return "qwen";
  if (/nemotron/.test(id)) return "nemotron";
  if (/lfm/.test(id)) return "lfm";
  if (id === "openrouter/free") return "openrouter-free";
  return id.split("/")[0] || id;
}

function isGptOssModel(modelId) {
  return /^(groq:)?openai\/gpt-oss-(20b|120b)$/i.test(String(modelId || "").trim());
}

function sliceDocumentSmartly(text, budget, userQuery = "") {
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
const TEXT_FILE_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".xml",
  ".html",
  ".css",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".py",
  ".java",
  ".c",
  ".cpp",
  ".sql",
  ".log",
]);
const IMAGE_MIME_BY_EXT = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};
const ALLOWED_IMAGE_MIMES = new Set(Object.values(IMAGE_MIME_BY_EXT));
const AUDIO_EXT_BY_MIME = {
  "audio/webm": ".webm",
  "audio/ogg": ".ogg",
  "audio/mp4": ".m4a",
  "audio/m4a": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/aac": ".m4a",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/wave": ".wav",
};
const PHANTOM_WHISPER_PHRASES = new Set([
  "thank you",
  "thanks for watching",
  "thank you for watching",
  "bye",
  "bye bye",
  "you",
  "okay",
  "subtitles by the amara org community",
]);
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
app.use(express.json({ limit: "12mb" }));

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES },
});

const fileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES },
});

function handleSingleUpload(uploader, fieldName, maxMb) {
  return (req, res, next) => {
    uploader.single(fieldName)(req, res, (err) => {
      if (!err) return next();
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
          error: `File is too large. Maximum allowed size is ${maxMb} MB.`,
        });
      }
      return res.status(400).json({
        error: err?.message || "Invalid file upload.",
      });
    });
  };
}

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

function buildAttemptSequence(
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

  if (hasImages) {
    // Dedicated vision-only chain — never route image requests to text-only models
    for (const visionModel of VISION_FALLBACK_CHAIN) {
      addAttempt(visionModel);
    }
    const primary = attempts[0] || resolveProviderAndModel(VISION_FALLBACK_CHAIN[0]);
    return { primary, attempts };
  }

  // Skip gpt-oss models on uploaded study PDFs / documents to prevent false-positive refusals
  if (hasDocuments && isGptOssModel(requestedModel)) {
    for (const docModel of DOC_FALLBACK_CHAIN) {
      addAttempt(docModel);
    }
    const primary = attempts[0] || resolveProviderAndModel(DOC_FALLBACK_CHAIN[0]);
    return { primary, attempts };
  }

  const primary = resolveProviderAndModel(requestedModel);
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
  const isRefusal = error?.code === "FALSE_POSITIVE_REFUSAL";
  const isPayloadTooLarge =
    status === 413 || /request too large|payload too large|tokens per minute/i.test(lower);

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
    apiVersion: API_VERSION,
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

// Speech-to-text via Groq Whisper (replaces broken Android WebView Web Speech API)
app.post(
  "/api/transcribe",
  handleSingleUpload(audioUpload, "file", 15),
  async (req, res) => {
    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (!groqKey) {
      return res.status(503).json({
        error: "Voice transcription is not configured yet. Please add GROQ_API_KEY on the server.",
      });
    }

    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      return res.status(400).json({
        error: "No audio recording was received. Please try speaking again.",
      });
    }

    const rawMime = String(file.mimetype || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    const ext = AUDIO_EXT_BY_MIME[rawMime] || ".webm";
    const uploadMime = rawMime.startsWith("audio/") ? rawMime : "audio/webm";
    const safeFilename = `audio${ext}`;
    const rawLanguage = String(req.body?.language ?? "en")
      .trim()
      .toLowerCase();

    const callGroqWhisper = async (modelName) => {
      const formData = new FormData();
      formData.append(
        "file",
        new Blob([file.buffer], { type: uploadMime }),
        safeFilename
      );
      formData.append("model", modelName);
      formData.append("temperature", "0");
      formData.append("response_format", "verbose_json");
      formData.append("prompt", WHISPER_PROMPT);
      if (rawLanguage && rawLanguage !== "auto") {
        formData.append("language", rawLanguage);
      }

      const groqRes = await fetch(
        `${GROQ_BASE_URL}/audio/transcriptions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${groqKey}`,
          },
          body: formData,
        }
      );

      let data = null;
      try {
        data = await groqRes.json();
      } catch {
        data = null;
      }

      return { ok: groqRes.ok, status: groqRes.status, data };
    };

    try {
      let whisperResult = await callGroqWhisper(GROQ_WHISPER_MODEL);
      if (
        !whisperResult.ok &&
        (whisperResult.status === 429 ||
          /rate.?limit/i.test(String(whisperResult.data?.error?.message || "")))
      ) {
        console.warn(
          `[ONE7 AI] ${GROQ_WHISPER_MODEL} rate-limited (${whisperResult.status}), retrying with ${GROQ_WHISPER_FALLBACK_MODEL}`
        );
        whisperResult = await callGroqWhisper(GROQ_WHISPER_FALLBACK_MODEL);
      }

      if (!whisperResult.ok) {
        const message =
          whisperResult.data?.error?.message ||
          `Transcription failed (HTTP ${whisperResult.status}). Please try again.`;
        console.warn(
          `[ONE7 AI] Whisper transcription error (${whisperResult.status}): ${message}`
        );
        return res
          .status(
            whisperResult.status >= 400 && whisperResult.status < 600
              ? whisperResult.status
              : 502
          )
          .json({ error: message });
      }

      const data = whisperResult.data;
      const duration = Number(data?.duration) || 0;
      const segments = Array.isArray(data?.segments) ? data.segments : [];

      let cleanedText = "";
      let avgNoSpeechProb = 0;

      if (segments.length > 0) {
        const keptSegments = segments.filter((seg) => {
          const prob = Number(seg?.no_speech_prob);
          return !Number.isFinite(prob) || prob <= 0.72;
        });
        const probs = segments
          .map((seg) => Number(seg?.no_speech_prob))
          .filter((p) => Number.isFinite(p));
        if (probs.length > 0) {
          avgNoSpeechProb = probs.reduce((a, b) => a + b, 0) / probs.length;
        }
        cleanedText = keptSegments
          .map((seg) => String(seg?.text || "").trim())
          .filter(Boolean)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
      } else {
        cleanedText =
          typeof data?.text === "string"
            ? data.text.replace(/\s+/g, " ").trim()
            : "";
      }

      const normalizedPhantom = cleanedText
        .toLowerCase()
        .replace(/[.!?,;:]+/g, "")
        .replace(/\s+/g, " ")
        .trim();

      if (
        normalizedPhantom &&
        PHANTOM_WHISPER_PHRASES.has(normalizedPhantom) &&
        (duration < 1.5 || avgNoSpeechProb > 0.6)
      ) {
        cleanedText = "";
      }

      if (!cleanedText) {
        return res.status(422).json({
          error: "Didn't catch that — please speak clearly and try again.",
        });
      }

      return res.json({ text: cleanedText });
    } catch (error) {
      return res.status(502).json({
        error: error?.message || "Unable to reach the transcription service.",
      });
    }
  }
);

// Extract text from PDF, DOCX, text/code files, or prepare base64 dataUrl for images
app.post(
  "/api/extract-file",
  handleSingleUpload(fileUpload, "file", 10),
  async (req, res) => {
    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      return res.status(400).json({
        error: "No file was received. Please choose a file and try again.",
      });
    }

    const rawName = path.basename(String(file.originalname || "file")).trim();
    const safeName = rawName.slice(0, 120) || "attachment";
    const ext = path.extname(safeName).toLowerCase();
    const rawMime = String(file.mimetype || "")
      .split(";")[0]
      .trim()
      .toLowerCase();

    // Image branch (.png, .jpg, .jpeg, .webp)
    const imageMime =
      IMAGE_MIME_BY_EXT[ext] || (ALLOWED_IMAGE_MIMES.has(rawMime) ? rawMime : null);
    if (imageMime) {
      if (file.size > 6 * 1024 * 1024) {
        return res.status(413).json({
          error: "Image is too large for vision analysis. Please choose an image under 6 MB.",
        });
      }
      const dataUrl = `data:${imageMime};base64,${file.buffer.toString("base64")}`;
      return res.json({
        type: "image",
        name: safeName,
        size: file.size,
        mimeType: imageMime,
        dataUrl,
      });
    }

    try {
      let extractedText = "";
      const hasPdfMagic =
        file.buffer.length >= 5 &&
        file.buffer.subarray(0, 5).toString("ascii") === "%PDF-";
      const isPdf =
        ext === ".pdf" || rawMime === "application/pdf" || hasPdfMagic;

      if (isPdf) {
        const parser = new PDFParse({ data: file.buffer });
        try {
          const parsed = await parser.getText();
          extractedText = String(parsed?.text || "");
        } finally {
          await parser.destroy?.().catch(() => {});
        }
      } else if (
        ext === ".docx" ||
        rawMime ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ) {
        const result = await mammoth.extractRawText({ buffer: file.buffer });
        extractedText = String(result?.value || "");
      } else if (TEXT_FILE_EXTENSIONS.has(ext) || rawMime.startsWith("text/")) {
        extractedText = file.buffer.toString("utf8");
      } else {
        return res.status(400).json({
          error:
            "Unsupported file type. Upload a PDF, DOCX, text/code file, or PNG/JPG/WebP image.",
        });
      }

      // Clean null bytes while preserving newlines/indentation for code files
      let cleaned = extractedText.replace(/\0/g, "").replace(/\r\n/g, "\n").trim();

      if (!cleaned) {
        return res.status(422).json({
          error: isPdf
            ? "No readable text found in this PDF (it may be scanned images). Try uploading a screenshot of the question instead."
            : "This file appears to be empty.",
        });
      }

      let truncated = false;
      if (cleaned.length > MAX_EXTRACTED_DOC_CHARS) {
        cleaned = `${cleaned.slice(0, MAX_EXTRACTED_DOC_CHARS).trimEnd()}\n\n[Note: Document truncated to the first ${MAX_EXTRACTED_DOC_CHARS.toLocaleString("en-US")} characters.]`;
        truncated = true;
      }

      return res.json({
        type: "document",
        name: safeName,
        size: file.size,
        text: cleaned,
        charCount: cleaned.length,
        truncated,
      });
    } catch (error) {
      return res.status(422).json({
        error:
          error?.message ||
          "Could not read text from this file. Please try another file.",
      });
    }
  }
);

app.post("/api/chat", async (req, res) => {
  const {
    messages,
    model,
    systemPrompt,
    temperature,
    nickname,
    attachments,
    documentContext,
  } = req.body ?? {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({
      error: "A non-empty messages array is required.",
      code: "BAD_REQUEST",
      resetInSeconds: 0,
    });
  }

  // Keep only the last 20 non-system messages and strip poisoned refusals from history
  const rawRecent = messages
    .filter((msg) => {
      if (!msg || msg.role === "system") return false;
      if (msg.role === "assistant" && isRefusalResponse(msg.content)) return false;
      return true;
    })
    .slice(-MAX_HISTORY_MESSAGES);

  const lastMessageRaw = rawRecent[rawRecent.length - 1];
  const rawAttachments = Array.isArray(attachments)
    ? attachments
    : Array.isArray(lastMessageRaw?.attachments)
      ? lastMessageRaw.attachments
      : [];

  // Collect all unique uploaded study documents across active chat turns
  const activeDocs = [];
  const seenDocKeys = new Set();
  const pushDoc = (doc) => {
    if (!doc || typeof doc.text !== "string" || !doc.text.trim()) return;
    if (doc.type && doc.type !== "document") return;
    const safeName =
      String(doc.name || "attachment").replace(/["\r\n]/g, "").trim().slice(0, 120) ||
      "attachment";
    const dedupeKey = `${safeName}:${doc.text.length}:${doc.text.slice(0, 80)}`;
    if (seenDocKeys.has(dedupeKey)) return;
    seenDocKeys.add(dedupeKey);
    activeDocs.push({ name: safeName, text: doc.text });
  };

  if (Array.isArray(documentContext)) {
    for (const doc of documentContext) pushDoc(doc);
  }
  for (const msg of rawRecent) {
    if (Array.isArray(msg?.attachments)) {
      for (const att of msg.attachments) pushDoc(att);
    }
  }
  for (const att of rawAttachments) pushDoc(att);

  const hasDocuments = activeDocs.length > 0;

  const imgAttachments = rawAttachments.filter(
    (att) =>
      att &&
      att.type === "image" &&
      typeof att.dataUrl === "string" &&
      /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(att.dataUrl)
  );
  const hasImages = imgAttachments.length > 0;

  const defaultRequested = getGroqClient()
    ? GROQ_QWEN_MODEL
    : process.env.DEFAULT_MODEL || DEFAULT_OPENROUTER_MODEL;
  const requestedModel = model || defaultRequested;

  const { primary, attempts } = buildAttemptSequence(requestedModel, {
    hasImages,
    hasDocuments,
  });

  if (hasDocuments && isGptOssModel(requestedModel) && attempts.length > 0) {
    console.warn(
      `[ONE7 AI] Bypassing ${requestedModel} for uploaded study document -> routing to ${attempts[0].fullId}`
    );
  }

  if (attempts.length === 0) {
    return res.status(503).json({
      error: hasImages
        ? "No vision-capable AI provider API key is configured. Please add GROQ_API_KEY or OPENROUTER_API_KEY on the server."
        : "No AI provider API key is configured. Please add GROQ_API_KEY or OPENROUTER_API_KEY in backend/.env or Render environment variables.",
      code: "MODEL_UNAVAILABLE",
      resetInSeconds: 0,
    });
  }

  const lastUserQuery =
    [...rawRecent].reverse().find((m) => m.role === "user")?.content || "";
  const languageMode = detectLatestLanguageMode(lastUserQuery);
  const languageInstruction = LANGUAGE_DIRECTIVES[languageMode] || LANGUAGE_DIRECTIVES.english;
  const customPrompt =
    typeof systemPrompt === "string" && systemPrompt.trim()
      ? systemPrompt.trim()
      : SYSTEM_PROMPT;
  const cleanNickname = sanitizeNickname(nickname);
  const nicknameInstruction = cleanNickname
    ? `\n\nThe user's nickname is "${cleanNickname}". Address the user naturally using their nickname "${cleanNickname}" in your response (once naturally, without repeating it awkwardly).`
    : "";
  const studyInstruction = hasDocuments ? `\n\n${STUDY_DOC_INSTRUCTION}` : "";
  const fullSystemPrompt = `Current date and time: ${formatIstDateTime()}\n\n${languageInstruction}\n\n${NO_TOOL_CALL_INSTRUCTION}${nicknameInstruction}${studyInstruction}\n\n${customPrompt}`;

  const numericTemperature =
    typeof temperature === "number"
      ? temperature
      : typeof temperature === "string" && temperature.trim() !== ""
        ? Number(temperature)
        : NaN;
  const resolvedTemperature = Number.isFinite(numericTemperature)
    ? Math.min(2, Math.max(0, numericTemperature))
    : 0.7;

  const buildUpstreamMessages = (maxDocCharsBudget) => {
    const injectedDocKeys = new Set();
    let remainingDocChars = maxDocCharsBudget;

    const formatDocsBlock = (docs) => {
      const blocks = [];
      for (const doc of docs) {
        if (remainingDocChars <= 0) break;
        const safeName =
          String(doc.name || "attachment").replace(/["\r\n]/g, "").trim().slice(0, 120) ||
          "attachment";
        const key = `${safeName}:${doc.text.length}:${doc.text.slice(0, 80)}`;
        if (injectedDocKeys.has(key)) continue;
        injectedDocKeys.add(key);

        const snippet = sliceDocumentSmartly(doc.text, remainingDocChars, lastUserQuery);
        remainingDocChars -= Math.min(doc.text.length, remainingDocChars);
        blocks.push(`Attached file "${safeName}":\n---\n${snippet}\n---`);
      }
      if (blocks.length === 0) return "";
      return `User-uploaded study notes/practice problems for self-study tutoring:\n\n${blocks.join("\n\n")}`;
    };

    const messagesList = rawRecent.map((msg, idx) => {
      const baseRole = msg.role === "assistant" ? "assistant" : "user";
      const baseContent = typeof msg.content === "string" ? msg.content : "";
      const isLast = idx === rawRecent.length - 1;

      if (baseRole !== "user") {
        return { role: baseRole, content: baseContent };
      }

      const turnDocs = Array.isArray(msg?.attachments)
        ? msg.attachments.filter(
            (att) =>
              att &&
              att.type === "document" &&
              typeof att.text === "string" &&
              att.text.trim().length > 0
          )
        : [];
      const docBlock = turnDocs.length > 0 ? formatDocsBlock(turnDocs) : "";

      let textContent = baseContent.trim();
      if (docBlock) {
        textContent = textContent
          ? `${docBlock}\n\nUser request:\n${textContent}`
          : `${docBlock}\n\nUser request:\nAnalyze this file and summarize the key points.`;
      }

      if (isLast && hasImages) {
        const promptText =
          textContent || "Analyze this image and describe the key details clearly.";
        return {
          role: "user",
          content: [
            { type: "text", text: promptText },
            ...imgAttachments.slice(0, 4).map((img) => ({
              type: "image_url",
              image_url: { url: img.dataUrl },
            })),
          ],
        };
      }

      return { role: "user", content: textContent };
    });

    // Ensure any document passed via documentContext (or dropped by message slicing) is still included
    const remainingDocs = activeDocs.filter((doc) => {
      const key = `${doc.name}:${doc.text.length}:${doc.text.slice(0, 80)}`;
      return !injectedDocKeys.has(key);
    });
    if (remainingDocs.length > 0) {
      const fallbackDocBlock = formatDocsBlock(remainingDocs);
      if (fallbackDocBlock) {
        messagesList.unshift({
          role: "user",
          content: fallbackDocBlock,
        });
      }
    }

    return [
      { role: "system", content: fullSystemPrompt },
      ...mergeConsecutiveSameRoleMessages(messagesList),
    ];
  };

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

    const timeoutMs = hasImages ? VISION_FIRST_TOKEN_TIMEOUT_MS : FIRST_TOKEN_TIMEOUT_MS;
    const firstTokenTimer = setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, timeoutMs);

    let metaSent = false;
    let emittedContentChars = 0;

    try {
      const isGroqGptOss =
        target.provider === "groq" && isGptOssModel(target.upstreamModel);
      const isGroqQwen =
        target.provider === "groq" &&
        target.upstreamModel === "qwen/qwen3.8-27b";
      const docCharBudget =
        target.provider === "groq" ? MAX_GROQ_DOC_CHARS : MAX_EXTRACTED_DOC_CHARS;
      const requestBody = {
        model: target.upstreamModel,
        messages: buildUpstreamMessages(docCharBudget),
        temperature: resolvedTemperature,
        stream: true,
      };
      if (isGroqQwen) {
        requestBody.reasoning_effort = "none";
      } else if (isGroqGptOss) {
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
          (isGroqGptOss || isGroqQwen) &&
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

      // Smart refusal guard enabled on ALL chats (zero-latency flush as soon as token #1 diverges)
      const refusalMaxLen = hasDocuments
        ? REFUSAL_CHECK_MAX_LEN_DOC
        : REFUSAL_CHECK_MAX_LEN_NORMAL;
      let refusalBuffer = "";
      let refusalBufferFlushed = false;

      const writeContentChunk = (textChunk) => {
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
        res.write(`data: ${JSON.stringify({ content: textChunk })}\n\n`);
        emittedContentChars += textChunk.length;
        tokensSent = true;
      };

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
          if (!refusalBufferFlushed) {
            refusalBuffer += content;
            const normalizedBuf = normalizeApostrophes(refusalBuffer);
            const mightBeRefusal = isRefusalPrefix(normalizedBuf);
            if (!mightBeRefusal) {
              // Flush immediately on normal answers — zero streaming lag
              refusalBufferFlushed = true;
              writeContentChunk(refusalBuffer);
              refusalBuffer = "";
            } else if (normalizedBuf.length >= refusalMaxLen) {
              if (isRefusalResponse(refusalBuffer)) {
                console.warn(
                  `[ONE7 AI] Caught refusal prefix on ${target.fullId} — switching model family`
                );
                const refusalErr = new Error(
                  "Model produced a false-positive refusal on uploaded study notes."
                );
                refusalErr.code = "FALSE_POSITIVE_REFUSAL";
                refusalErr.status = 503;
                throw refusalErr;
              }
              refusalBufferFlushed = true;
              writeContentChunk(refusalBuffer);
              refusalBuffer = "";
            }
          } else {
            writeContentChunk(content);
          }
        }
      }

      if (controller.signal.aborted || res.writableEnded) {
        return;
      }

      // Catch short or policy refusals (straight or curly apostrophes) before emitting anything
      if (!refusalBufferFlushed && refusalBuffer) {
        if (isRefusalResponse(refusalBuffer)) {
          console.warn(
            `[ONE7 AI] Caught refusal on ${target.fullId} — switching model family`
          );
          const refusalErr = new Error(
            "Model produced a false-positive refusal on uploaded study notes."
          );
          refusalErr.code = "FALSE_POSITIVE_REFUSAL";
          refusalErr.status = 503;
          throw refusalErr;
        }
        writeContentChunk(refusalBuffer);
        refusalBuffer = "";
      }

      // Never silently finish with zero visible content characters!
      if (emittedContentChars === 0) {
        console.warn(
          `[ONE7 AI] Empty completion (0 chars) from ${target.fullId} — failing over`
        );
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
          `Model timed out after ${Math.round(timeoutMs / 1000)}s.`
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
  const refusedFamilies = new Set();

  for (let i = 0; i < attempts.length; i += 1) {
    const target = attempts[i];
    if (refusedFamilies.has(getModelFamily(target.fullId))) {
      continue;
    }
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
      if (error?.code === "FALSE_POSITIVE_REFUSAL") {
        refusedFamilies.add(getModelFamily(target.fullId));
      }
      if (hasImages) {
        const safeErrMsg = String(
          error?.error?.message || error?.message || "Unknown vision error"
        )
          .replace(/data:image\/[^"'\s)]+/gi, "[image-data-omitted]")
          .slice(0, 280);
        console.warn(
          `[ONE7 AI] Vision error on ${target.fullId} (status=${error?.status ?? info.status}): ${safeErrMsg}`
        );
      }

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
