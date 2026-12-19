import "dotenv/config";
import cors from "cors";
import express from "express";
import OpenAI from "openai";

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const SYSTEM_PROMPT =
  "You are ONE7 AI, a concise, capable, and helpful AI assistant. Respond clearly using clean Markdown when appropriate.";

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

  const selectedModel = model || process.env.DEFAULT_MODEL || "openrouter/free";
  const resolvedSystemPrompt =
    typeof systemPrompt === "string" && systemPrompt.trim()
      ? systemPrompt.trim()
      : SYSTEM_PROMPT;
  const numericTemperature =
    typeof temperature === "number"
      ? temperature
      : typeof temperature === "string" && temperature.trim() !== ""
        ? Number(temperature)
        : NaN;
  const resolvedTemperature = Number.isFinite(numericTemperature)
    ? Math.min(2, Math.max(0, numericTemperature))
    : 0.7;

  const upstreamMessages = [
    { role: "system", content: resolvedSystemPrompt },
    ...messages.filter((msg) => msg && msg.role !== "system"),
  ];

  const controller = new AbortController();

  res.once("close", () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    const stream = await client.chat.completions.create(
      {
        model: selectedModel,
        messages: upstreamMessages,
        temperature: resolvedTemperature,
        stream: true,
      },
      { signal: controller.signal }
    );

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    for await (const chunk of stream) {
      if (controller.signal.aborted || res.writableEnded) {
        break;
      }

      const content = chunk.choices?.[0]?.delta?.content;
      if (content) {
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    if (!controller.signal.aborted && !res.writableEnded) {
      res.write("data: [DONE]\n\n");
      res.end();
    }
  } catch (error) {
    if (controller.signal.aborted || error?.name === "AbortError") {
      return;
    }

    const message = error?.message || "Failed to stream response from OpenRouter.";
    if (!res.headersSent) {
      const status =
        Number.isInteger(error?.status) && error.status >= 400 && error.status < 600
          ? error.status
          : 500;
      return res.status(status).json({ error: message });
    }

    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  }
});

app.listen(PORT, () => {
  console.log(`ONE7 AI backend listening on http://localhost:${PORT}`);
});
