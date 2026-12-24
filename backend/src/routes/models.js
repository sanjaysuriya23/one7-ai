import { Router } from "express";
import {
  API_VERSION,
  DEFAULT_MODEL_ID,
  DEFAULT_OPENROUTER_MODEL,
  FALLBACK_CHAIN,
  FIRST_TOKEN_TIMEOUT_MS,
  MODEL_CATALOG,
  VISION_FALLBACK_CHAIN,
} from "../config/models.js";

const router = Router();

// Live model catalog for dynamic frontend loading
router.get("/models", (_req, res) => {
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const openrouterConfigured = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  res.json({
    status: "ok",
    apiVersion: API_VERSION,
    defaultModel: groqConfigured ? DEFAULT_MODEL_ID : DEFAULT_OPENROUTER_MODEL,
    models: MODEL_CATALOG,
    fallbacks: FALLBACK_CHAIN,
    visionFallbacks: VISION_FALLBACK_CHAIN,
  });
});

// Lightweight provider/model availability summary
router.get("/models/health", (_req, res) => {
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const openrouterConfigured = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  res.json({
    status: "ok",
    groqConfigured,
    openrouterConfigured,
    defaultModel: groqConfigured ? DEFAULT_MODEL_ID : DEFAULT_OPENROUTER_MODEL,
    fallbacks: FALLBACK_CHAIN,
    firstTokenTimeoutMs: FIRST_TOKEN_TIMEOUT_MS,
  });
});

export default router;
