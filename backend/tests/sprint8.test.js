import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { orchestrateRequest } from "../src/services/orchestrator.js";
import { buildReplySystemPrompt } from "../src/services/replyEngine.js";
import { buildStudyModeDirective } from "../src/services/studyMode.js";
import {
  DEFAULT_CHARACTERISTICS,
  normalizeCharacteristics,
  resolveConversationStyle,
} from "../src/services/styleManager.js";
import {
  parseContentIntoBlocks,
  parseFlashcardJson,
} from "../../frontend/src/features/flashcards/flashcardParser.js";

describe("Sprint 8: Characteristics & styleManager / replyEngine", () => {
  it("resolves and normalizes all model-independent characteristics", () => {
    const chars = normalizeCharacteristics({
      personality: "mentor",
      warmth: "HIGH",
      enthusiasm: "medium",
      response_length: "concise",
      formatting: "structured",
      emoji_usage: "none",
    });
    assert.deepEqual(chars, {
      personality: "mentor",
      warmth: "high",
      enthusiasm: "medium",
      response_length: "concise",
      formatting: "structured",
      emoji_usage: "none",
    });
  });

  it("falls back to safe defaults on invalid characteristic values", () => {
    const chars = normalizeCharacteristics({
      personality: "chaotic",
      warmth: "extreme",
      emoji_usage: 99,
    });
    assert.deepEqual(chars, DEFAULT_CHARACTERISTICS);
  });

  it("injects warmth, enthusiasm, length, formatting, and emoji rules into replyEngine prompt", () => {
    const { style, analysis } = resolveConversationStyle({
      latestMessage: "Explain binary trees",
      userStylePrefs: {
        language_mode: "english",
        personality: "direct",
        warmth: "low",
        enthusiasm: "high",
        response_length: "detailed",
        formatting: "structured",
        emoji_usage: "none",
      },
    });
    const prompt = buildReplySystemPrompt({ style, analysis });
    assert.match(prompt, /Personality \(direct\)/i);
    assert.match(prompt, /Warmth \(low\)/i);
    assert.match(prompt, /Enthusiasm \(high\)/i);
    assert.match(prompt, /Length \(detailed\)/i);
    assert.match(prompt, /Formatting \(structured\)/i);
    assert.match(prompt, /Emoji \(none\): Do NOT use emojis/i);
  });
});

describe("Sprint 8: Temporary Chat backend privacy resolution", () => {
  it("ignores memories and stylePrefs when temporary=true and temporaryPersonalization=false", () => {
    const isTemporary = true;
    const allowTempPersonalization = false;
    const memories = [{ content: "Prefers Tanglish", enabled: true }];
    const stylePrefs = {
      language_mode: "tanglish",
      personality: "mentor",
      emoji_usage: "medium",
    };

    const effectiveMemories = isTemporary && !allowTempPersonalization ? [] : memories;
    const effectiveStylePrefs = isTemporary && !allowTempPersonalization ? null : stylePrefs;

    const { style } = resolveConversationStyle({
      latestMessage: "Hello there",
      userStylePrefs: effectiveStylePrefs,
      memories: effectiveMemories,
    });
    assert.equal(style.resolved_language, "english");
    assert.equal(style.personality, "default");
  });

  it("applies memories and stylePrefs when temporary=true and temporaryPersonalization=true", () => {
    const isTemporary = true;
    const allowTempPersonalization = true;
    const memories = [{ content: "Prefers Tanglish", enabled: true }];
    const stylePrefs = {
      language_mode: "tanglish",
      personality: "mentor",
      response_length: "concise",
    };

    const effectiveMemories = isTemporary && !allowTempPersonalization ? [] : memories;
    const effectiveStylePrefs = isTemporary && !allowTempPersonalization ? null : stylePrefs;

    const { style } = resolveConversationStyle({
      latestMessage: "Hello there",
      userStylePrefs: effectiveStylePrefs,
      memories: effectiveMemories,
    });
    assert.equal(style.resolved_language, "tanglish");
    assert.equal(style.personality, "mentor");
    assert.equal(style.response_length, "concise");
  });
});

describe("Sprint 8: Orchestrator activeSkill & Study Mode native flashcards", () => {
  it("injects activeSkill cleanly without breaking existing modes", () => {
    const res = orchestrateRequest({
      message: "Compare Dijkstra and Bellman-Ford",
      requestedMode: "study",
      activeSkill: {
        name: "Exam Answer Coach",
        instructions: "Format as 16-mark university exam answer with example.",
      },
    });
    assert.equal(res.mode, "study");
    assert.ok(res.systemDirectives.length >= 2);
    assert.ok(
      res.systemDirectives.some((d) =>
        d.includes("Active Skill — Exam Answer Coach:")
      )
    );
    assert.ok(
      res.systemDirectives.some((d) => d.includes("Socratic Tutor"))
    );
  });

  it("emits one7-flashcards directive for /flashcards", () => {
    const directive = buildStudyModeDirective({
      message: "/flashcards Operating Systems Deadlocks",
    });
    assert.match(directive, /```one7-flashcards/);
    assert.match(directive, /"cards"/);
  });
});

describe("Sprint 8: Native flashcard JSON block parser", () => {
  it("parses valid one7-flashcards fenced block into typed flashcard_deck block", () => {
    const md = `Here is your deck:

\`\`\`one7-flashcards
{
  "title": "DBMS Normalization",
  "cards": [
    { "q": "What is 1NF?", "a": "Atomic column values with no repeating groups." },
    { "q": "What is 2NF?", "a": "1NF with no partial dependency on a composite key." }
  ]
}
\`\`\`

Tap any card to flip!`;

    const blocks = parseContentIntoBlocks(md);
    assert.equal(blocks.length, 3);
    assert.equal(blocks[0].type, "text");
    assert.equal(blocks[1].type, "flashcard_deck");
    assert.equal(blocks[1].data.title, "DBMS Normalization");
    assert.equal(blocks[1].data.cards.length, 2);
    assert.equal(blocks[2].type, "text");
  });

  it("falls back gracefully to text block on malformed JSON", () => {
    const malformed = `\`\`\`one7-flashcards\n{ title: broken json,, }\n\`\`\``;
    assert.equal(parseFlashcardJson("{ title: broken }"), null);
    const blocks = parseContentIntoBlocks(malformed);
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].type, "text");
    assert.match(blocks[0].data.content, /one7-flashcards/);
  });

  it("passes normal text messages through unchanged as a single text block", () => {
    const blocks = parseContentIntoBlocks("Simple markdown **answer**.");
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].type, "text");
    assert.equal(blocks[0].data.content, "Simple markdown **answer**.");
  });
});
