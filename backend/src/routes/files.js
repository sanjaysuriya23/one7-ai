import path from "node:path";
import { Router } from "express";
import mammoth from "mammoth";
import multer from "multer";
import { PDFParse } from "pdf-parse";
import { MAX_EXTRACTED_DOC_CHARS, MAX_FILE_BYTES } from "../config/models.js";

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

const fileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES },
});

function handleSingleFileUpload(req, res, next) {
  fileUpload.single("file")(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        error: "File is too large. Maximum allowed size is 10 MB.",
      });
    }
    return res.status(400).json({
      error: err?.message || "Invalid file upload.",
    });
  });
}

const router = Router();

// Extract text from PDF, DOCX, text/code files, or prepare base64 dataUrl for images
router.post("/extract-file", handleSingleFileUpload, async (req, res) => {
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
        error:
          "Image is too large for vision analysis. Please choose an image under 6 MB.",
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
    let cleaned = extractedText
      .replace(/\0/g, "")
      .replace(/\r\n/g, "\n")
      .trim();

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
});

export default router;
