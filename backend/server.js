import "dotenv/config";
import path from "node:path";
import { pathToFileURL } from "node:url";
import cors from "cors";
import express from "express";
import accountRouter from "./src/routes/account.js";
import chatRouter from "./src/routes/chat.js";
import feedbackRouter from "./src/routes/feedback.js";
import filesRouter from "./src/routes/files.js";
import healthRouter from "./src/routes/health.js";
import imagesRouter from "./src/routes/images.js";
import meetingsRouter from "./src/routes/meetings.js";
import modelsRouter from "./src/routes/models.js";
import researchRouter from "./src/routes/research.js";
import voiceRouter from "./src/routes/voice.js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json({ limit: "12mb" }));

app.use("/api", healthRouter);
app.use("/api", modelsRouter);
app.use("/api", accountRouter);
app.use("/api", voiceRouter);
app.use("/api", filesRouter);
app.use("/api", imagesRouter);
app.use("/api", meetingsRouter);
app.use("/api", researchRouter);
app.use("/api", feedbackRouter);
app.use("/api", chatRouter);

export { app };
export default app;

const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  app.listen(PORT, () => {
    console.log(`ONE7 AI backend listening on http://localhost:${PORT}`);
  });
}
