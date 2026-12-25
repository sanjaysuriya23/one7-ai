import { Router } from "express";
import { API_VERSION } from "../config/models.js";
import { getImageGenMode } from "../services/imageGen.js";

const router = Router();

// Lightweight health check for UptimeRobot & frontend live dot
router.get("/health", (_req, res) => {
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openrouterConfigured = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const webSearchConfigured = Boolean(process.env.TAVILY_API_KEY?.trim());
  res.json({
    status: "ok",
    app: "ONE7 AI",
    apiVersion: API_VERSION,
    keyConfigured: groqConfigured || geminiConfigured || openrouterConfigured,
    groqConfigured,
    geminiConfigured,
    openrouterConfigured,
    webSearchConfigured,
    imageGenMode: getImageGenMode(),
  });
});

export default router;
