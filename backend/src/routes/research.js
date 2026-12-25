import { Router } from "express";
import { steerResearchRun } from "../services/deepResearch.js";

const router = Router();

router.post("/research/:id/steer", (req, res) => {
  const { id } = req.params;
  const instruction =
    typeof req.body?.instruction === "string"
      ? req.body.instruction.replace(/\s+/g, " ").trim()
      : "";

  if (!instruction) {
    return res.status(400).json({
      error: "A non-empty instruction is required.",
    });
  }
  if (instruction.length > 300) {
    return res.status(400).json({
      error: "Refinement instruction must be 300 characters or fewer.",
    });
  }

  try {
    const result = steerResearchRun(id, instruction);
    if (!result) {
      return res.status(404).json({
        error: "That research run is no longer active.",
      });
    }
    return res.json(result);
  } catch (err) {
    const status =
      Number.isInteger(err?.status) && err.status >= 400 && err.status < 600
        ? err.status
        : 400;
    return res.status(status).json({
      error: err?.message || "Could not queue refinement.",
    });
  }
});

export default router;
