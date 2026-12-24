import { Router } from "express";
import multer from "multer";
import {
  GROQ_BASE_URL,
  GROQ_WHISPER_FALLBACK_MODEL,
  GROQ_WHISPER_MODEL,
  MAX_AUDIO_BYTES,
  WHISPER_PROMPT,
} from "../config/models.js";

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

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES },
});

function handleSingleAudioUpload(req, res, next) {
  audioUpload.single("file")(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        error: "File is too large. Maximum allowed size is 15 MB.",
      });
    }
    return res.status(400).json({
      error: err?.message || "Invalid file upload.",
    });
  });
}

const router = Router();

// Speech-to-text via Groq Whisper (replaces broken Android WebView Web Speech API)
router.post("/transcribe", handleSingleAudioUpload, async (req, res) => {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) {
    return res.status(503).json({
      error:
        "Voice transcription is not configured yet. Please add GROQ_API_KEY on the server.",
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

    const groqRes = await fetch(`${GROQ_BASE_URL}/audio/transcriptions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqKey}`,
      },
      body: formData,
    });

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
});

export default router;
