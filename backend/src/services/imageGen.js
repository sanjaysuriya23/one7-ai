const IMAGE_GEN_TIMEOUT_MS = 35000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_PROMPT_CHARS = 600;

const ASPECT_SIZES_FREE = {
  square: { width: 768, height: 768 },
  portrait: { width: 640, height: 896 },
  landscape: { width: 896, height: 640 },
};

const ASPECT_SIZES_KEYED = {
  square: { width: 1024, height: 1024 },
  portrait: { width: 768, height: 1152 },
  landscape: { width: 1152, height: 768 },
};

export function getImageGenMode() {
  return process.env.POLLINATIONS_API_KEY?.trim()
    ? "pollinations-key"
    : "pollinations-free";
}

export class ImageGenError extends Error {
  constructor(message, { status = 502, code = "IMAGE_GEN_FAILED" } = {}) {
    super(message);
    this.name = "ImageGenError";
    this.status = status;
    this.code = code;
  }
}

export async function generateImage(rawPrompt, { aspect = "square", seed } = {}) {
  const prompt = String(rawPrompt || "").replace(/\s+/g, " ").trim();
  if (!prompt) {
    throw new ImageGenError("Please enter a description for the image.", {
      status: 400,
      code: "BAD_REQUEST",
    });
  }
  if (prompt.length > MAX_PROMPT_CHARS) {
    throw new ImageGenError(
      `Image prompt is too long (max ${MAX_PROMPT_CHARS} characters).`,
      { status: 400, code: "BAD_REQUEST" }
    );
  }

  const normalizedAspect =
    aspect === "portrait" || aspect === "landscape" ? aspect : "square";
  const apiKey = process.env.POLLINATIONS_API_KEY?.trim() || "";
  const isKeyed = Boolean(apiKey);
  const { width, height } = isKeyed
    ? ASPECT_SIZES_KEYED[normalizedAspect]
    : ASPECT_SIZES_FREE[normalizedAspect];
  const resolvedSeed =
    Number.isInteger(seed) && seed >= 0
      ? seed
      : Math.floor(Math.random() * 1_000_000_000);

  const encodedPrompt = encodeURIComponent(prompt);
  const url = isKeyed
    ? `https://gen.pollinations.ai/image/${encodedPrompt}?model=flux&width=${width}&height=${height}&seed=${resolvedSeed}`
    : `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${width}&height=${height}&seed=${resolvedSeed}`;
  const provider = isKeyed ? "pollinations-key" : "pollinations-free";

  const headers = { Accept: "image/*" };
  if (isKeyed) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  let response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(IMAGE_GEN_TIMEOUT_MS),
    });
  } catch (err) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      throw new ImageGenError(
        "Image generation timed out. Try a shorter prompt or try again in a moment.",
        { status: 504, code: "IMAGE_TIMEOUT" }
      );
    }
    throw new ImageGenError(
      "Could not reach the image generator. Please try again.",
      { status: 502, code: "IMAGE_GEN_FAILED" }
    );
  }

  if (response.status === 429) {
    throw new ImageGenError(
      "Image generator is cooling down (1 free image every ~45 seconds). Try again in a moment.",
      { status: 429, code: "RATE_LIMITED" }
    );
  }

  if (!response.ok) {
    throw new ImageGenError(
      `Image generator returned HTTP ${response.status}. Please try again shortly.`,
      { status: 502, code: "IMAGE_GEN_FAILED" }
    );
  }

  const contentTypeRaw = response.headers.get("content-type") || "";
  const mimeType = contentTypeRaw.split(";")[0].trim().toLowerCase();
  if (!mimeType.startsWith("image/")) {
    throw new ImageGenError(
      "Image generator returned an invalid non-image response.",
      { status: 502, code: "INVALID_CONTENT_TYPE" }
    );
  }

  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > MAX_IMAGE_BYTES) {
    throw new ImageGenError("Generated image exceeded the 4 MB size limit.", {
      status: 502,
      code: "IMAGE_TOO_LARGE",
    });
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (buffer.length === 0) {
    throw new ImageGenError("Image generator returned an empty image.", {
      status: 502,
      code: "IMAGE_GEN_FAILED",
    });
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new ImageGenError("Generated image exceeded the 4 MB size limit.", {
      status: 502,
      code: "IMAGE_TOO_LARGE",
    });
  }

  const dataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  return { dataUrl, mimeType, provider, width, height };
}
