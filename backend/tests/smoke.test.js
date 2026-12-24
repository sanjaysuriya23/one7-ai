import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { API_VERSION, DEFAULT_MODEL_ID, MAX_GROQ_DOC_CHARS } from "../src/config/models.js";
import {
  mergeConsecutiveSameRoleMessages,
  sliceDocumentSmartly,
} from "../src/services/docSlicer.js";
import {
  MAX_SUMMARY_WORDS,
  manageConversationContext,
} from "../src/services/contextManager.js";
import { detectLatestLanguageMode } from "../src/services/languageMirror.js";
import { isRefusalResponse } from "../src/services/refusalGuard.js";
import { app } from "../server.js";

describe("refusalGuard.isRefusalResponse", () => {
  it("detects straight and curly apostrophe GPT-OSS refusals", () => {
    assert.equal(isRefusalResponse("I'm sorry, but I can't help with that."), true);
    assert.equal(
      isRefusalResponse("I\u2019m sorry, but I can\u2019t help with that."),
      true
    );
    assert.equal(isRefusalResponse("Sorry, I cannot assist with that"), true);
    assert.equal(isRefusalResponse("I'm sorry, I can't comply with that."), true);
  });

  it("detects Qwen multi-paragraph academic/PDF refusals", () => {
    assert.equal(
      isRefusalResponse(
        "I understand you would like solutions from your uploaded PDF, but due to academic integrity guidelines, I cannot provide the answers directly."
      ),
      true
    );
    assert.equal(
      isRefusalResponse(
        "As an AI assistant, I cannot access or view the specific content of the PDF you mentioned."
      ),
      true
    );
  });

  it("does not flag normal worked answers or apologies inside real explanations", () => {
    assert.equal(
      isRefusalResponse(
        "Sure! Step 1: Rewrite the proposition in symbolic form: $p \\rightarrow q$."
      ),
      false
    );
    assert.equal(
      isRefusalResponse(
        "I'm sorry for the confusion earlier — here is the full solution:\nStep 1: Apply De Morgan's law."
      ),
      false
    );
    assert.equal(
      isRefusalResponse(
        "While I cannot provide the answers to unuploaded sheets, here is the worked answer:\nAnswer: " +
          "Step 1: Substitute x = 2 into the equation. ".repeat(30)
      ),
      false
    );
  });
});

describe("languageMirror.detectLatestLanguageMode", () => {
  it("classifies Tanglish phrases", () => {
    assert.equal(detectLatestLanguageMode("Innaiku date enna"), "tanglish");
    assert.equal(detectLatestLanguageMode("Poda dei"), "tanglish");
    assert.equal(detectLatestLanguageMode("Super da"), "tanglish");
  });

  it("classifies English phrases", () => {
    assert.equal(detectLatestLanguageMode("What can you do bro"), "english");
    assert.equal(detectLatestLanguageMode("Explain recursion with an example"), "english");
  });

  it("classifies Tamil Unicode script", () => {
    assert.equal(detectLatestLanguageMode("வணக்கம்"), "tamil_script");
    assert.equal(detectLatestLanguageMode("இன்று தேதி என்ன?"), "tamil_script");
  });
});

describe("docSlicer.sliceDocumentSmartly", () => {
  it("respects Groq 20,000-char cap and prioritizes matching Unit/Question sections", () => {
    const intro = "MA23303 Discrete Mathematics Syllabus Intro\n".repeat(40);
    const filler = "General filler paragraph for Unit 1 content. ".repeat(650);
    const unit2Target = "\n\nUNIT 2: Predicate Logic and Quantifiers\nQuestion 3: Prove equivalence.";
    const trailing = "\nMore trailing notes. ".repeat(200);
    const fullDoc = `${intro}${filler}${unit2Target}${trailing}`;

    assert.ok(fullDoc.length > MAX_GROQ_DOC_CHARS);

    const sliced = sliceDocumentSmartly(fullDoc, MAX_GROQ_DOC_CHARS, "Explain Unit 2 Q3");
    assert.ok(sliced.includes("MA23303 Discrete Mathematics Syllabus Intro"));
    assert.ok(sliced.includes("UNIT 2: Predicate Logic and Quantifiers"));
    // Header + marker overhead stays tightly bounded near MAX_GROQ_DOC_CHARS
    assert.ok(sliced.length <= MAX_GROQ_DOC_CHARS + 200);
  });
});

describe("docSlicer.mergeConsecutiveSameRoleMessages", () => {
  it("merges adjacent user messages and preserves multimodal image arrays", () => {
    const mergedText = mergeConsecutiveSameRoleMessages([
      { role: "user", content: "First question" },
      { role: "user", content: "Second detail" },
      { role: "assistant", content: "Sure!" },
    ]);
    assert.equal(mergedText.length, 2);
    assert.equal(mergedText[0].role, "user");
    assert.equal(mergedText[0].content, "First question\nSecond detail");
    assert.equal(mergedText[1].role, "assistant");

    const mergedMultimodal = mergeConsecutiveSameRoleMessages([
      { role: "user", content: "Context notes" },
      {
        role: "user",
        content: [
          { type: "text", text: "What is in this diagram?" },
          { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
        ],
      },
    ]);
    assert.equal(mergedMultimodal.length, 1);
    assert.ok(Array.isArray(mergedMultimodal[0].content));
    assert.equal(
      mergedMultimodal[0].content[0].text,
      "Context notes\nWhat is in this diagram?"
    );
    assert.equal(mergedMultimodal[0].content[1].type, "image_url");
  });
});

describe("contextManager.manageConversationContext", () => {
  it("keeps full window when <= 14 messages and compacts older messages when > 14", async () => {
    const shortHistory = Array.from({ length: 8 }, (_, idx) => ({
      role: idx % 2 === 0 ? "user" : "assistant",
      content: `Turn ${idx + 1}`,
    }));
    const shortResult = await manageConversationContext(shortHistory);
    assert.equal(shortResult.recentMessages.length, 8);
    assert.equal(shortResult.summarizedCount, 0);
    assert.equal(shortResult.summary, "");

    const longHistory = Array.from({ length: 18 }, (_, idx) => ({
      role: idx % 2 === 0 ? "user" : "assistant",
      content: `Message ${idx + 1}: important study topic details.`,
    }));
    const longResult = await manageConversationContext(longHistory);
    assert.equal(longResult.recentMessages.length, 12);
    assert.equal(longResult.summarizedCount, 6);
    assert.ok(longResult.summary.includes("Message 1"));
    assert.ok(longResult.summary.split(/\s+/).length <= MAX_SUMMARY_WORDS + 1);
  });

  it("falls back gracefully if summarizeFn throws or times out", async () => {
    const longHistory = Array.from({ length: 16 }, (_, idx) => ({
      role: idx % 2 === 0 ? "user" : "assistant",
      content: `Question ${idx + 1}`,
    }));
    const res = await manageConversationContext(longHistory, {
      summarizeFn: async () => {
        throw new Error("429 rate limited");
      },
    });
    assert.equal(res.recentMessages.length, 12);
    assert.equal(res.strategy, "compact-bullets");
    assert.ok(res.summary.includes("Question 1"));
  });
});

describe("Express HTTP smoke tests", () => {
  it("serves GET /api/health, GET /api/models (with capabilities), and POST /api/feedback", async () => {
    const server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const address = server.address();
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
      const healthBody = await healthRes.json();
      assert.equal(healthBody.status, "ok");
      assert.equal(healthBody.apiVersion, API_VERSION);

      const modelsRes = await fetch(`${baseUrl}/api/models`);
      assert.equal(modelsRes.status, 200);
      const modelsBody = await modelsRes.json();
      assert.equal(modelsBody.status, "ok");
      assert.ok(Array.isArray(modelsBody.models) && modelsBody.models.length > 0);
      const defaultEntry = modelsBody.models.find((m) => m.id === DEFAULT_MODEL_ID);
      assert.ok(defaultEntry, "defaultModel must exist in model catalog");
      assert.equal(typeof defaultEntry.capabilities?.vision, "boolean");
      assert.equal(typeof defaultEntry.capabilities?.fast, "boolean");
      assert.equal(typeof defaultEntry.capabilities?.reasoning, "boolean");
      assert.equal(typeof modelsBody.defaultModel, "string");
      assert.ok(modelsBody.defaultModel.length > 0);

      // Feedback validation + success
      const badFbRes = await fetch(`${baseUrl}/api/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: "msg-1", rating: "invalid" }),
      });
      assert.equal(badFbRes.status, 400);

      const okFbRes = await fetch(`${baseUrl}/api/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: "msg-1",
          conversationId: "conv-1",
          rating: "up",
          model: DEFAULT_MODEL_ID,
        }),
      });
      assert.equal(okFbRes.status, 200);
      const fbBody = await okFbRes.json();
      assert.equal(fbBody.ok, true);
      assert.equal(fbBody.recorded, true);
      assert.equal(fbBody.rating, "up");
    } finally {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});
