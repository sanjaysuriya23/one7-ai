import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeLanguageMessage } from "../src/services/languageMirror.js";
import {
  buildAttemptSequence,
  classifyError,
} from "../src/services/providers.js";
import {
  buildReplySystemPrompt,
  createThinkBlockStripper,
  stripThinkBlocks,
} from "../src/services/replyEngine.js";
import { resolveConversationStyle } from "../src/services/styleManager.js";
import {
  detectSpeechLangFromText,
  toSpeechText,
} from "../../frontend/src/services/speechText.js";

describe("Conversation Intelligence — 10 multilingual scenarios", () => {
  it('1. "Bro, epdi irukka?" -> tanglish, latin, casual/greeting', () => {
    const res = analyzeLanguageMessage("Bro, epdi irukka?");
    assert.equal(res.language, "tanglish");
    assert.equal(res.script, "latin");
    assert.ok(res.intent === "short_greeting" || res.intent === "casual");
  });

  it('2. "How are you?" -> english, latin', () => {
    const res = analyzeLanguageMessage("How are you?");
    assert.equal(res.language, "english");
    assert.equal(res.script, "latin");
  });

  it('3. "எப்படி இருக்கிறாய்?" -> tamil, tamil', () => {
    const res = analyzeLanguageMessage("எப்படி இருக்கிறாய்?");
    assert.equal(res.language, "tamil");
    assert.equal(res.script, "tamil");
  });

  it('4. "Bro Python explain pannu" -> tanglish, technical', () => {
    const res = analyzeLanguageMessage("Bro Python explain pannu");
    assert.equal(res.language, "tanglish");
    assert.equal(res.script, "latin");
    assert.equal(res.intent, "technical");
  });

  it('5. "Explain this in English" -> explicit english override even after Tanglish history', () => {
    const history = [
      { role: "user", content: "Bro Python la loop epdi work aagudhu?" },
      { role: "assistant", content: "Bro, loop na repeated ah run panradhu." },
    ];
    const { style, analysis } = resolveConversationStyle({
      latestMessage: "Explain this in English",
      history,
      memories: [{ content: "User prefers Tanglish", enabled: true }],
    });
    assert.ok(analysis.explicitOverride);
    assert.equal(style.resolved_language, "english");
    assert.equal(style.resolved_script, "latin");
    assert.equal(style.override_applied, true);
  });

  it('6. "Konjam simple ah sollu" -> tanglish simplification', () => {
    const { style, analysis } = resolveConversationStyle({
      latestMessage: "Konjam simple ah sollu",
    });
    assert.equal(style.resolved_language, "tanglish");
    assert.equal(analysis.needsSimplification, true);
    assert.equal(style.explanation_style, "simple_reexplain");
  });

  it('7. "Why is my Python code failing?" -> english, technical', () => {
    const res = analyzeLanguageMessage("Why is my Python code failing?");
    assert.equal(res.language, "english");
    assert.equal(res.script, "latin");
    assert.equal(res.intent, "technical");
  });

  it('8. "Bro, indha code yen fail aagudhu?" -> tanglish, technical', () => {
    const res = analyzeLanguageMessage("Bro, indha code yen fail aagudhu?");
    assert.equal(res.language, "tanglish");
    assert.equal(res.script, "latin");
    assert.equal(res.intent, "technical");
  });

  it('9. "Continue from where we stopped" -> inherits prior turn language context', () => {
    const history = [
      { role: "user", content: "Bro Python function explain pannu" },
      { role: "assistant", content: "Bro, function na reusable code block." },
    ];
    const res = analyzeLanguageMessage("Continue from where we stopped", history);
    assert.equal(res.language, "tanglish");
    assert.equal(res.inheritedFromHistory, true);
  });

  it('10. "Enakku previous explanation puriyala" -> tanglish, re-explain directive', () => {
    const { style, analysis } = resolveConversationStyle({
      latestMessage: "Enakku previous explanation puriyala",
    });
    assert.equal(style.resolved_language, "tanglish");
    assert.equal(analysis.needsSimplification, true);

    const prompt = buildReplySystemPrompt({ style, analysis });
    assert.ok(prompt.includes("NEVER repeat the previous wording verbatim"));
  });
});

describe("replyEngine — anti-gibberish guardrail & <think> stripping", () => {
  it("includes anti-gibberish rule and Tanglish grounding examples ONLY for tanglish", () => {
    const tanglish = resolveConversationStyle({ latestMessage: "Bro epdi irukka?" });
    const tanglishPrompt = buildReplySystemPrompt(tanglish);
    assert.ok(tanglishPrompt.includes("ANTI-GIBBERISH"));
    assert.ok(tanglishPrompt.includes("irundachu"));
    assert.ok(tanglishPrompt.includes("Tanglish style grounding examples"));

    const english = resolveConversationStyle({ latestMessage: "Explain REST APIs" });
    const englishPrompt = buildReplySystemPrompt(english);
    assert.ok(!englishPrompt.includes("Tanglish style grounding examples"));
  });

  it("strips <think>...</think> blocks cleanly including across chunk boundaries", () => {
    const staticClean = stripThinkBlocks("<think>internal reasoning</think>Hello bro!");
    assert.equal(staticClean, "Hello bro!");

    const onlyThink = stripThinkBlocks("<think>hidden thoughts only</think>");
    assert.equal(onlyThink.trim(), "");

    const stripper = createThinkBlockStripper();
    const out =
      stripper.push("<thi") +
      stripper.push("nk>secret plan") +
      stripper.push("</thi") +
      stripper.push("nk>Visible answer!") +
      stripper.flush();
    assert.equal(out, "Visible answer!");
  });
});

describe("Multi-provider failover (Groq -> Gemini -> OpenRouter) & error classification", () => {
  it("rotates across Groq, Gemini (when configured), and OpenRouter", () => {
    const prevGroq = process.env.GROQ_API_KEY;
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevOr = process.env.OPENROUTER_API_KEY;

    process.env.GROQ_API_KEY = "gsk_test_key";
    process.env.GEMINI_API_KEY = "AIza_test_key";
    process.env.OPENROUTER_API_KEY = "sk-or-test-key";

    try {
      const { attempts } = buildAttemptSequence("groq:openai/gpt-oss-120b");
      const providers = attempts.map((a) => a.provider);
      const groqIdx = providers.indexOf("groq");
      const geminiIdx = providers.indexOf("gemini");
      const orIdx = providers.indexOf("openrouter");

      assert.ok(groqIdx === 0, "Groq should be first");
      assert.ok(geminiIdx > groqIdx, "Gemini should follow Groq");
      assert.ok(orIdx > geminiIdx, "OpenRouter should follow Gemini");
    } finally {
      if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = prevGroq;
      if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGemini;
      if (prevOr === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = prevOr;
    }
  });

  it("marks 429, timeout, and EMPTY_COMPLETION as retryable for automatic failover", () => {
    assert.equal(classifyError({ status: 429, message: "rate limit" }).retryable, true);
    assert.equal(classifyError({ code: "ETIMEDOUT", message: "timed out" }).retryable, true);
    assert.equal(classifyError({ code: "EMPTY_COMPLETION", message: "empty" }).retryable, true);
  });
});

describe("speechText — dual display/speech Tanglish TTS engine", () => {
  it("converts Romanized Tanglish phrases to natural Tamil script while keeping English tech terms", () => {
    const display =
      "Nalla iruken bro! Python `for loop` use pannalam.\n```python\nfor i in range(5): print(i)\n```";
    const speech = toSpeechText(display);

    assert.ok(speech.includes("நல்லா இருக்கேன்"));
    assert.ok(speech.includes("Python"));
    assert.ok(speech.includes("for loop"));
    assert.ok(speech.includes("Check the code block on screen."));
    assert.ok(!speech.includes("```"));
    assert.equal(detectSpeechLangFromText(speech), "ta-IN");

    // Plain English stays English with en-IN locale
    const englishSpeech = toSpeechText("REST APIs use HTTP methods cleanly.");
    assert.equal(englishSpeech, "REST APIs use HTTP methods cleanly.");
    assert.equal(detectSpeechLangFromText(englishSpeech), "en-IN");
  });
});
