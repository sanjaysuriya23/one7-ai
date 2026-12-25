import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ImageGenError, generateImage, getImageGenMode } from "../src/services/imageGen.js";
import { app } from "../server.js";
import { detectMemorableFact } from "../../frontend/src/features/memory/memoryDetect.js";

describe("imageGen.generateImage", () => {
  it("uses zero-key image.pollinations.ai fallback when POLLINATIONS_API_KEY is unset", async () => {
    const originalFetch = global.fetch;
    const originalKey = process.env.POLLINATIONS_API_KEY;
    delete process.env.POLLINATIONS_API_KEY;
    let capturedUrl = "";
    let capturedAuth = null;

    global.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedAuth = init?.headers?.Authorization ?? null;
      return new Response(Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
        status: 200,
        headers: { "Content-Type": "image/png" },
      });
    };

    try {
      assert.equal(getImageGenMode(), "pollinations-free");
      const res = await generateImage("minimal monochrome mountain", { aspect: "square", seed: 42 });
      assert.ok(capturedUrl.startsWith("https://image.pollinations.ai/prompt/"));
      assert.ok(capturedUrl.includes("width=768&height=768"));
      assert.equal(capturedAuth, null);
      assert.equal(res.provider, "pollinations-free");
      assert.equal(res.mimeType, "image/png");
      assert.ok(res.dataUrl.startsWith("data:image/png;base64,"));
    } finally {
      global.fetch = originalFetch;
      if (originalKey === undefined) delete process.env.POLLINATIONS_API_KEY;
      else process.env.POLLINATIONS_API_KEY = originalKey;
    }
  });

  it("uses keyed gen.pollinations.ai with Bearer auth when POLLINATIONS_API_KEY is set", async () => {
    const originalFetch = global.fetch;
    const originalKey = process.env.POLLINATIONS_API_KEY;
    process.env.POLLINATIONS_API_KEY = "plln_test_secret";
    let capturedUrl = "";
    let capturedAuth = "";

    global.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedAuth = init?.headers?.Authorization || "";
      return new Response(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), {
        status: 200,
        headers: { "Content-Type": "image/jpeg" },
      });
    };

    try {
      assert.equal(getImageGenMode(), "pollinations-key");
      const res = await generateImage("cyberpunk cityscape", { aspect: "landscape", seed: 7 });
      assert.ok(capturedUrl.startsWith("https://gen.pollinations.ai/image/"));
      assert.ok(capturedUrl.includes("model=flux"));
      assert.ok(capturedUrl.includes("width=1152&height=768"));
      assert.equal(capturedAuth, "Bearer plln_test_secret");
      assert.equal(res.provider, "pollinations-key");
      assert.equal(res.mimeType, "image/jpeg");
    } finally {
      global.fetch = originalFetch;
      if (originalKey === undefined) delete process.env.POLLINATIONS_API_KEY;
      else process.env.POLLINATIONS_API_KEY = originalKey;
    }
  });

  it("returns friendly cooldown message on HTTP 429 and rejects non-image content", async () => {
    const originalFetch = global.fetch;
    const originalKey = process.env.POLLINATIONS_API_KEY;
    delete process.env.POLLINATIONS_API_KEY;

    try {
      global.fetch = async () => new Response("rate limit", { status: 429 });
      await assert.rejects(
        () => generateImage("a cat"),
        (err) => {
          assert.ok(err instanceof ImageGenError);
          assert.equal(err.status, 429);
          assert.ok(err.message.includes("cooling down"));
          return true;
        }
      );

      global.fetch = async () =>
        new Response("<html>error</html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        });
      await assert.rejects(
        () => generateImage("a cat"),
        (err) => {
          assert.ok(err instanceof ImageGenError);
          assert.equal(err.code, "INVALID_CONTENT_TYPE");
          return true;
        }
      );
    } finally {
      global.fetch = originalFetch;
      if (originalKey === undefined) delete process.env.POLLINATIONS_API_KEY;
      else process.env.POLLINATIONS_API_KEY = originalKey;
    }
  });

  it("exposes imageGenMode on GET /api/health", async () => {
    const server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    try {
      const { port } = server.address();
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(
        body.imageGenMode === "pollinations-free" || body.imageGenMode === "pollinations-key"
      );
    } finally {
      await new Promise((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    }
  });
});

describe("memoryDetect.detectMemorableFact", () => {
  it("matches clear personal preferences and facts", () => {
    assert.ok(detectMemorableFact("My name is Suriya"));
    assert.ok(detectMemorableFact("Please call me Sunny"));
    assert.ok(detectMemorableFact("I prefer concise bullet points"));
    assert.ok(detectMemorableFact("I am studying Computer Science Engineering"));
    assert.ok(detectMemorableFact("I use Android Studio and VS Code"));
    assert.ok(detectMemorableFact("Always reply in Tanglish for casual chats"));
  });

  it("ignores normal coding, math, and question prompts", () => {
    assert.equal(detectMemorableFact("Why is my Python code failing?"), null);
    assert.equal(detectMemorableFact("Explain recursion with an example"), null);
    assert.equal(detectMemorableFact("What is 2 + 2?"), null);
    assert.equal(detectMemorableFact("const x = 10;"), null);
    assert.equal(detectMemorableFact("/remember I like Python"), null);
  });
});
