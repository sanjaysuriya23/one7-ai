export const API_VERSION = "2026.12.25-r5";

export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export const FIRST_TOKEN_TIMEOUT_MS = 15000;
export const VISION_FIRST_TOKEN_TIMEOUT_MS = 25000;
export const SSE_KEEPALIVE_INTERVAL_MS = 4000;
export const MAX_HISTORY_MESSAGES = 14;
export const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_EXTRACTED_DOC_CHARS = 45000;
export const MAX_GROQ_DOC_CHARS = 20000;

export const GROQ_QWEN_MODEL = "groq:qwen/qwen3.8-27b";
export const GROQ_GPT_OSS_20B_MODEL = "groq:openai/gpt-oss-20b";
export const GROQ_GPT_OSS_120B_MODEL = "groq:openai/gpt-oss-120b";
export const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";

export function getGeminiModelId() {
  const configured = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return configured.startsWith("gemini:") ? configured : `gemini:${configured}`;
}

export const GROQ_WHISPER_MODEL = "whisper-large-v3";
export const GROQ_WHISPER_FALLBACK_MODEL = "whisper-large-v3-turbo";
export const WHISPER_PROMPT =
  "Casual English and Tanglish conversation. Transcribe clearly in Latin script.";

export const SYSTEM_PROMPT =
  "You are ONE7 AI, a concise, capable, and helpful AI assistant. Respond clearly using clean Markdown when appropriate.";
export const NO_TOOL_CALL_INSTRUCTION =
  "Do not output <tool_call> tags or invoke any tools/functions; respond directly in plain text/markdown only.";
export const STUDY_DOC_INSTRUCTION =
  "The user has attached their own study notes/practice problems for self-study tutoring. Always read the attached text directly and provide clear, step-by-step explanations and worked solutions. If the user asks to go one by one or doesn't specify a problem number, immediately work through Problem #1 in full detail and ask if they want to continue to #2.";

export const RATE_LIMIT_ERROR_MESSAGE =
  "This model is temporarily rate-limited. Please wait a moment or switch to another model from the selector.";
export const TOKEN_LIMIT_ERROR_MESSAGE =
  "Your token quota for this model has been reached. Please switch to another available model to continue chatting.";
export const MODEL_UNAVAILABLE_MESSAGE =
  "The selected model is temporarily unavailable or returned no content. Please try another model from the selector.";

export const MODEL_CATALOG = [
  {
    id: GROQ_GPT_OSS_120B_MODEL,
    name: "GPT-OSS 120B",
    provider: "groq",
    capabilities: { vision: false, reasoning: true, fast: true },
    contextLength: 131072,
    default: true,
  },
  {
    id: GROQ_QWEN_MODEL,
    name: "Qwen 3.8 27B",
    provider: "groq",
    capabilities: { vision: true, reasoning: true, fast: true },
    contextLength: 131072,
    default: false,
  },
  {
    id: GROQ_GPT_OSS_20B_MODEL,
    name: "GPT-OSS 20B",
    provider: "groq",
    capabilities: { vision: false, reasoning: true, fast: true },
    contextLength: 131072,
    default: false,
  },
  {
    id: "nvidia/nemotron-3.5-super-vl:free",
    name: "Nemotron 3.5 Super VL",
    provider: "openrouter",
    capabilities: { vision: true, reasoning: true, fast: false },
    contextLength: 1000000,
    default: false,
  },
  {
    id: "nvidia/nemotron-3.5-lightning:free",
    name: "Nemotron 3.5 Lightning",
    provider: "openrouter",
    capabilities: { vision: false, reasoning: false, fast: true },
    contextLength: 1000000,
    default: false,
  },
  {
    id: "recursive/flint-v1.1:free",
    name: "Flint 1.1",
    provider: "openrouter",
    capabilities: { vision: false, reasoning: true, fast: false },
    contextLength: 262144,
    default: false,
  },
  {
    id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    name: "Nemotron 3 Nano Omni",
    provider: "openrouter",
    capabilities: { vision: false, reasoning: true, fast: true },
    contextLength: 256000,
    default: false,
  },
  {
    id: "liquid/lfm-3-1.7b:free",
    name: "LFM3 1.7B",
    provider: "openrouter",
    capabilities: { vision: false, reasoning: false, fast: true },
    contextLength: 262144,
    default: false,
  },
  {
    id: "openrouter/free",
    name: "Auto Backup Router",
    provider: "openrouter",
    capabilities: { vision: true, reasoning: true, fast: false },
    contextLength: 200000,
    default: false,
  },
];

export function getLiveModelCatalog() {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    return MODEL_CATALOG;
  }
  const geminiEntry = {
    id: getGeminiModelId(),
    name: "Gemini 2.5 Flash",
    provider: "gemini",
    specialty: "Best for Tamil & Tanglish",
    capabilities: { vision: true, reasoning: true, fast: true },
    contextLength: 1000000,
    default: false,
  };
  return [geminiEntry, ...MODEL_CATALOG];
}

export const DEFAULT_MODEL_ID =
  MODEL_CATALOG.find((m) => m.default)?.id || GROQ_GPT_OSS_120B_MODEL;

export const VISION_FALLBACK_CHAIN = [
  GROQ_QWEN_MODEL,
  "nvidia/nemotron-3.5-super-vl:free",
  "openrouter/free",
];

export const DOC_FALLBACK_CHAIN = [
  GROQ_QWEN_MODEL,
  "nvidia/nemotron-3.5-super-vl:free",
  "liquid/lfm-3-1.7b:free",
  "openrouter/free",
];

export const FALLBACK_CHAIN = [
  GROQ_GPT_OSS_120B_MODEL,
  GROQ_QWEN_MODEL,
  GROQ_GPT_OSS_20B_MODEL,
  "nvidia/nemotron-3.5-super-vl:free",
  "liquid/lfm-3-1.7b:free",
  "openrouter/free",
];
