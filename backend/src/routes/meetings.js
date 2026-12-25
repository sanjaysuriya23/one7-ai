import { Router } from "express";
import multer from "multer";
import {
  MAX_MEETING_AUDIO_BYTES,
  analyzeMeetingTranscript,
  transcribeMeetingAudio,
} from "../services/meetingIntel.js";

const ALLOWED_AUDIO_EXT_RE = /\.(mp3|m4a|wav|webm|ogg|mp4)$/i;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MEETING_AUDIO_BYTES },
});

function handleOptionalMeetingAudio(req, res, next) {
  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  if (!contentType.includes("multipart/form-data")) return next();
  upload.single("file")(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        error: "Audio file exceeds the 24 MB maximum size.",
      });
    }
    return res.status(400).json({
      error: err?.message || "Invalid audio upload.",
    });
  });
}

const router = Router();

router.post(
  "/meetings/analyze",
  handleOptionalMeetingAudio,
  async (req, res) => {
    const file = req.file;
    const rawTranscript =
      typeof req.body?.transcript === "string" ? req.body.transcript.trim() : "";
    const title =
      typeof req.body?.title === "string" ? req.body.title.trim() : "";
    let stylePrefs = req.body?.stylePrefs || null;
    if (typeof stylePrefs === "string") {
      try {
        stylePrefs = JSON.parse(stylePrefs);
      } catch {
        stylePrefs = null;
      }
    }

    if (!file && !rawTranscript) {
      return res.status(400).json({
        error: "Provide either a meeting transcript or an audio recording.",
      });
    }

    if (file) {
      const mime = String(file.mimetype || "").toLowerCase();
      const validMime = mime.startsWith("audio/");
      const validExt = ALLOWED_AUDIO_EXT_RE.test(String(file.originalname || ""));
      if (!validMime && !validExt) {
        return res.status(400).json({
          error:
            "Unsupported audio format. Upload .mp3, .m4a, .wav, .webm, or .ogg.",
        });
      }
    }

    try {
      let transcript = rawTranscript;
      if (file) {
        transcript = await transcribeMeetingAudio({
          buffer: file.buffer,
          mimetype: file.mimetype,
          originalname: file.originalname,
        });
      }

      const { report, modelUsed } = await analyzeMeetingTranscript({
        transcript,
        title,
        languagePrefs: stylePrefs,
      });

      return res.json({ transcript, report, modelUsed });
    } catch (err) {
      const status =
        Number.isInteger(err?.status) && err.status >= 400 && err.status < 600
          ? err.status
          : 500;
      return res.status(status).json({
        error: err?.message || "Failed to analyze meeting.",
      });
    }
  }
);

export default router;
