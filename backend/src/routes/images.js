import { Router } from "express";
import { ImageGenError, generateImage } from "../services/imageGen.js";

const router = Router();

router.post("/generate-image", async (req, res) => {
  const { prompt, aspect } = req.body ?? {};
  try {
    const result = await generateImage(prompt, { aspect });
    return res.json(result);
  } catch (err) {
    if (err instanceof ImageGenError) {
      return res.status(err.status).json({
        error: err.message,
        code: err.code,
      });
    }
    return res.status(502).json({
      error: "Unable to generate image right now. Please try again.",
      code: "IMAGE_GEN_FAILED",
    });
  }
});

export default router;
