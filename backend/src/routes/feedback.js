import { Router } from "express";

const router = Router();
const VALID_RATINGS = new Set(["up", "down", null]);

// Lightweight non-blocking feedback endpoint (logs cleanly without requiring a DB table)
router.post("/feedback", (req, res) => {
  const { messageId, conversationId, rating, model, comment } = req.body ?? {};

  if (!messageId || typeof messageId !== "string" || !messageId.trim()) {
    return res.status(400).json({
      error: "A valid messageId string is required.",
    });
  }

  const normalizedRating = rating === undefined ? null : rating;
  if (!VALID_RATINGS.has(normalizedRating)) {
    return res.status(400).json({
      error: 'Rating must be "up", "down", or null.',
    });
  }

  const entry = {
    messageId: messageId.trim().slice(0, 120),
    conversationId:
      typeof conversationId === "string" ? conversationId.trim().slice(0, 120) : null,
    rating: normalizedRating,
    model: typeof model === "string" ? model.trim().slice(0, 120) : null,
    comment: typeof comment === "string" ? comment.trim().slice(0, 400) : null,
    receivedAt: new Date().toISOString(),
  };

  console.info("[ONE7 AI FEEDBACK]", JSON.stringify(entry));

  return res.json({
    ok: true,
    recorded: true,
    rating: entry.rating,
    messageId: entry.messageId,
  });
});

export default router;
