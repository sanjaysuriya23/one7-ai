import {
  DEFAULT_MODEL_ID,
  GROQ_BASE_URL,
  GROQ_WHISPER_FALLBACK_MODEL,
  GROQ_WHISPER_MODEL,
  WHISPER_PROMPT,
} from "../config/models.js";
import { buildAttemptSequence, getClientForProvider } from "./providers.js";

export const MAX_MEETING_AUDIO_BYTES = 24 * 1024 * 1024; // 24 MB (safely under Groq 25 MB cap)
const MAX_TRANSCRIPT_CHARS = 40000;

const AUDIO_EXT_BY_MIME = {
  "audio/webm": ".webm",
  "audio/ogg": ".ogg",
  "audio/mp4": ".m4a",
  "audio/m4a": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/aac": ".m4a",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/wave": ".wav",
};

function inferAudioFilename(mimetype, originalname = "") {
  const rawMime = String(mimetype || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (AUDIO_EXT_BY_MIME[rawMime]) {
    return `meeting${AUDIO_EXT_BY_MIME[rawMime]}`;
  }
  const lowerOrig = String(originalname || "").toLowerCase();
  for (const ext of [".mp3", ".m4a", ".wav", ".webm", ".ogg", ".mp4"]) {
    if (lowerOrig.endsWith(ext)) return `meeting${ext}`;
  }
  return "meeting.webm";
}

export async function transcribeMeetingAudio({
  buffer,
  mimetype = "audio/webm",
  originalname = "",
  language = "auto",
  fetchFn = fetch,
} = {}) {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) {
    const err = new Error(
      "Meeting audio transcription requires GROQ_API_KEY on the server."
    );
    err.status = 503;
    throw err;
  }

  if (!buffer || buffer.length === 0) {
    const err = new Error("Empty audio recording received.");
    err.status = 400;
    throw err;
  }
  if (buffer.length > MAX_MEETING_AUDIO_BYTES) {
    const err = new Error(
      "Audio file exceeds the 24 MB limit. Please trim or compress the recording."
    );
    err.status = 413;
    throw err;
  }

  const rawMime = String(mimetype || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const uploadMime = rawMime.startsWith("audio/") ? rawMime : "audio/webm";
  const safeFilename = inferAudioFilename(rawMime, originalname);
  const lang = String(language || "auto").trim().toLowerCase();

  const callWhisper = async (modelName) => {
    const formData = new FormData();
    formData.append(
      "file",
      new Blob([buffer], { type: uploadMime }),
      safeFilename
    );
    formData.append("model", modelName);
    formData.append("temperature", "0");
    formData.append("response_format", "verbose_json");
    formData.append("prompt", WHISPER_PROMPT);
    if (lang && lang !== "auto") {
      formData.append("language", lang);
    }

    const res = await fetchFn(`${GROQ_BASE_URL}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${groqKey}` },
      body: formData,
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  };

  let result = await callWhisper(GROQ_WHISPER_FALLBACK_MODEL);
  if (
    !result.ok &&
    (result.status === 429 ||
      /rate.?limit/i.test(String(result.data?.error?.message || "")))
  ) {
    result = await callWhisper(GROQ_WHISPER_MODEL);
  }

  if (!result.ok) {
    const err = new Error(
      result.data?.error?.message ||
        `Transcription failed (HTTP ${result.status}).`
    );
    err.status = result.status >= 400 && result.status < 600 ? result.status : 502;
    throw err;
  }

  const data = result.data;
  const segments = Array.isArray(data?.segments) ? data.segments : [];
  let text = "";
  if (segments.length > 0) {
    text = segments
      .filter((seg) => {
        const prob = Number(seg?.no_speech_prob);
        return !Number.isFinite(prob) || prob <= 0.78;
      })
      .map((seg) => String(seg?.text || "").trim())
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  } else {
    text = typeof data?.text === "string" ? data.text.replace(/\s+/g, " ").trim() : "";
  }

  if (!text) {
    const err = new Error("No clear speech detected in the recording.");
    err.status = 422;
    throw err;
  }
  return text;
}

export function sanitizeMeetingReport(
  rawObj,
  fallbackTitle = "Meeting Notes",
  transcript = ""
) {
  const safeTitle =
    String(rawObj?.title || fallbackTitle || "Meeting Notes")
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 100) || "Meeting Notes";

  const summary =
    String(rawObj?.summary || "")
      .trim()
      .slice(0, 2000) ||
    (transcript
      ? transcript.slice(0, 400).trim() + (transcript.length > 400 ? "…" : "")
      : "No summary could be extracted.");

  const rawDecisions = Array.isArray(rawObj?.keyDecisions)
    ? rawObj.keyDecisions
    : Array.isArray(rawObj?.decisions)
      ? rawObj.decisions
      : [];
  const keyDecisions = rawDecisions
    .map((d) => String(d || "").trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 15);

  const rawActions = Array.isArray(rawObj?.actionItems)
    ? rawObj.actionItems
    : Array.isArray(rawObj?.action_items)
      ? rawObj.action_items
      : [];
  const actionItems = rawActions
    .map((item) => {
      if (typeof item === "string") {
        const task = item.trim().slice(0, 300);
        return task ? { task, owner: "Unassigned", due: "TBD" } : null;
      }
      if (!item || typeof item !== "object") return null;
      const task = String(item.task || item.item || item.action || "")
        .trim()
        .slice(0, 300);
      if (!task) return null;
      return {
        task,
        owner:
          String(item.owner || item.assignee || "Unassigned")
            .trim()
            .slice(0, 80) || "Unassigned",
        due:
          String(item.due || item.deadline || "TBD")
            .trim()
            .slice(0, 60) || "TBD",
      };
    })
    .filter(Boolean)
    .slice(0, 20);

  const followUpDraft =
    String(rawObj?.followUpDraft || rawObj?.follow_up_draft || "")
      .trim()
      .slice(0, 2500) ||
    `Subject: Recap — ${safeTitle}\n\nHi team,\n\nThanks for joining. Here is a quick recap:\n${summary}\n\nBest regards,`;

  return {
    title: safeTitle,
    summary,
    keyDecisions,
    actionItems,
    followUpDraft,
  };
}

export function parseMeetingReportJson(
  rawText,
  fallbackTitle = "Meeting Notes",
  transcript = ""
) {
  const source = String(rawText || "").trim();
  const strippedFence = source
    .replace(/^```(?:json)?[ \t]*\r?\n/i, "")
    .replace(/\r?\n```$/, "")
    .trim();

  const candidates = [strippedFence];
  const braceStart = source.indexOf("{");
  const braceEnd = source.lastIndexOf("}");
  if (braceStart !== -1 && braceEnd > braceStart) {
    candidates.push(source.slice(braceStart, braceEnd + 1));
  }

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return sanitizeMeetingReport(parsed, fallbackTitle, transcript);
      }
    } catch {
      // Try next candidate
    }
  }

  // Graceful plain-text fallback so malformed LLM output never crashes
  return sanitizeMeetingReport(
    {
      title: fallbackTitle,
      summary: source.slice(0, 1500) || transcript.slice(0, 500),
      keyDecisions: [],
      actionItems: [],
      followUpDraft: source
        ? `Subject: Recap — ${fallbackTitle || "Meeting Notes"}\n\n${source.slice(0, 1200)}`
        : "",
    },
    fallbackTitle,
    transcript
  );
}

export async function analyzeMeetingTranscript({
  transcript,
  title = "",
  languagePrefs = null,
  providerCallFn = null,
} = {}) {
  const cleanTranscript = String(transcript || "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, MAX_TRANSCRIPT_CHARS);
  if (!cleanTranscript) {
    const err = new Error("A non-empty meeting transcript is required.");
    err.status = 400;
    throw err;
  }

  const safeTitle = String(title || "Meeting Notes")
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 100);

  const langHint =
    languagePrefs?.language_mode && languagePrefs.language_mode !== "auto"
      ? `Write the report in ${languagePrefs.language_mode} (keep technical terms in English).`
      : "Write the report clearly in the primary language of the transcript (default English).";

  const messages = [
    {
      role: "system",
      content: `You are ONE7 AI Meeting Intelligence. Extract a crisp, accurate structured report from the transcript.
${langHint}
Return STRICT VALID JSON ONLY (no markdown fences, no commentary) with this exact schema:
{
  "title": "Concise 3-7 word meeting title",
  "summary": "2-4 sentence executive summary of what was discussed",
  "keyDecisions": ["Decision 1", "Decision 2"],
  "actionItems": [
    { "task": "Specific action", "owner": "Name or Unassigned", "due": "Date or TBD" }
  ],
  "followUpDraft": "Ready-to-send follow-up email recap with Subject line"
}`,
    },
    {
      role: "user",
      content: `Meeting title hint: ${safeTitle || "Untitled Meeting"}\n\nTranscript:\n${cleanTranscript}`,
    },
  ];

  // Injectable path for deterministic unit testing
  if (typeof providerCallFn === "function") {
    const out = await providerCallFn(messages);
    const rawText = typeof out === "string" ? out : out?.content || "";
    const modelUsed = typeof out === "object" && out?.model ? out.model : "mock";
    return {
      report: parseMeetingReportJson(rawText, safeTitle, cleanTranscript),
      modelUsed,
    };
  }

  const { attempts } = buildAttemptSequence(DEFAULT_MODEL_ID, {
    hasImages: false,
    hasDocuments: true,
  });

  if (attempts.length === 0) {
    const err = new Error(
      "No AI provider API key is configured on the server."
    );
    err.status = 503;
    throw err;
  }

  let lastErr = null;
  for (const target of attempts) {
    const client = getClientForProvider(target.provider);
    if (!client) continue;

    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), 25000);
    try {
      const body = {
        model: target.upstreamModel,
        messages,
        temperature: 0.2,
        max_tokens: 1400,
      };
      if (target.provider === "groq" && target.upstreamModel === "qwen/qwen3.8-27b") {
        body.reasoning_effort = "none";
      }
      const completion = await client.chat.completions.create(body, {
        signal: abortController.signal,
      });
      const rawText = completion?.choices?.[0]?.message?.content || "";
      if (!rawText.trim()) continue;
      return {
        report: parseMeetingReportJson(rawText, safeTitle, cleanTranscript),
        modelUsed: target.fullId,
      };
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastErr || new Error("Unable to analyze meeting transcript right now.");
}
