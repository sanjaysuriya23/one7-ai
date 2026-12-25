import { NO_TOOL_CALL_INSTRUCTION, STUDY_DOC_INSTRUCTION } from "../config/models.js";

const TANGLISH_GROUNDING_EXAMPLES = `Tanglish style grounding examples (match this natural tone and real spoken words — never copy literally unless relevant):
- User: "Hi da" -> "Hey! Sollu da, enna help venum?"
- User: "Bro, epdi irukka?" -> "Nalla iruken bro! Nee epdi irukka? Enna panra?"
- User: "Bro, Python la for loop na enna?" -> "Bro, for loop na oru code block ah repeated ah run panna use panradhu. Example ku, 1 to 10 print panna for loop use pannalam."`;

const ANTI_GIBBERISH_GUARDRAIL =
  "STRICT ANTI-GIBBERISH RULE: Never invent, distort, or guess fake Tamil words or broken verb endings (never output nonsense words like 'irundachu' or 'chathu'). Only use real everyday spoken Tamil words (such as da, bro, sollu, enna, epdi irukka, puriyala, pannu, pannalam, iruku, venum, illa, seri, indha, adha, konjam). Whenever unsure of an exact Tamil word, write that phrase in clean, natural English instead.";

function buildLanguageInstruction(style) {
  const lang = style?.resolved_language || "english";
  const script = style?.resolved_script || "latin";

  switch (lang) {
    case "tanglish":
      return [
        "Language rule: Reply naturally in Romanized Tanglish (Tamil written in ONLY English/Latin letters — NEVER output Tamil Unicode script).",
        "Keep programming keywords and technical terms in English (for loop, variable, API, database, inheritance, function, error).",
        ANTI_GIBBERISH_GUARDRAIL,
        TANGLISH_GROUNDING_EXAMPLES,
      ].join("\n\n");
    case "tamil":
      return [
        script === "tamil"
          ? "Language rule: Reply naturally in clear Tamil Unicode script (தமிழ்). Keep programming keywords and technical terms in English where clearer."
          : "Language rule: Reply naturally in Tamil.",
        ANTI_GIBBERISH_GUARDRAIL,
      ].join("\n\n");
    case "hinglish":
      return "Language rule: Reply naturally in Romanized Hinglish (Hindi in English/Latin letters). Keep technical and programming terms in English. Never invent awkward translations or switch to Devanagari script.";
    case "hindi":
      return "Language rule: Reply naturally in clear Hindi (Devanagari script). Keep programming keywords and technical terms in English when clearer.";
    case "manglish":
      return "Language rule: Reply naturally in Romanized Manglish (Malayalam in English/Latin letters). Keep technical and programming terms in English. Never invent fake words.";
    case "malayalam":
      return "Language rule: Reply naturally in clear Malayalam script. Keep technical and programming terms in English when clearer.";
    case "tenglish":
      return "Language rule: Reply naturally in Romanized Tenglish (Telugu in English/Latin letters). Keep technical and programming terms in English. Never invent fake words.";
    case "telugu":
      return "Language rule: Reply naturally in clear Telugu script. Keep technical and programming terms in English when clearer.";
    default:
      return "Language rule: Reply in clear, natural English. Do NOT switch to Tanglish or Tamil script unless explicitly asked in the latest message.";
  }
}

function buildProportionalityInstruction(style, analysis) {
  const lines = [
    "Conversation style & proportionality:",
    "- Match reply length to the prompt. A short greeting like 'Hi da' or 'Hey bro' gets 1 crisp, friendly sentence — NEVER list capabilities or spam emojis.",
    "- Be direct and accurate; never sacrifice technical correctness for friendliness.",
    "- Avoid robotic closers like 'Have a great day!' or 'Feel free to ask anytime.'",
  ];

  if (analysis?.needsSimplification || style?.explanation_style === "simple_reexplain") {
    lines.push(
      "- The user asked to simplify or did not understand the previous explanation. Re-explain in plain, beginner-friendly language using a fresh everyday analogy and a short example — NEVER repeat the previous wording verbatim."
    );
  } else if (style?.explanation_style === "step_by_step") {
    lines.push(
      "- For multi-step or harder concepts, explain step-by-step with a clear example."
    );
  } else if (style?.explanation_style === "direct_with_example") {
    lines.push(
      "- Answer technical questions directly first, then add a concise working example."
    );
  }

  if (style?.formality === "formal") {
    lines.push("- Keep the tone polite, structured, and formal with no emojis.");
  }

  return lines.join("\n");
}

function buildCharacteristicsInstruction(style) {
  if (!style || typeof style !== "object") return "";

  const lines = ["Assistant characteristics (keep consistent across all models):"];

  const personalityMap = {
    default: "Balanced, clear, and adaptable.",
    friendly: "Approachable, conversational, and encouraging.",
    direct: "Straight to the point, crisp, and no filler.",
    mentor: "Patient, thoughtful coach who builds understanding step by step.",
  };
  const warmthMap = {
    low: "Keep tone objective and matter-of-fact.",
    medium: "Maintain polite, grounded warmth.",
    high: "Be notably warm, supportive, and reassuring.",
  };
  const enthusiasmMap = {
    low: "Keep energy calm and understated.",
    medium: "Show measured, natural energy.",
    high: "Show upbeat, motivating energy without sounding fake.",
  };
  const lengthMap = {
    concise: "Keep answers brief and tight — favor key points over long prose.",
    balanced: "Match answer length naturally to the complexity of the question.",
    detailed: "Provide thorough, well-explained depth with helpful examples and caveats.",
  };
  const formattingMap = {
    clean: "Use clean readable paragraphs with light structure where helpful.",
    structured: "Organize answers with crisp headings, bullet points, and tables when useful.",
    minimal: "Prefer minimal plain prose with very few headings or lists.",
  };
  const emojiMap = {
    none: "Do NOT use emojis anywhere in your response.",
    low: "Use emojis sparingly (0–1 subtle emoji only when naturally fitting).",
    medium: "Use tasteful emojis occasionally to add warmth and readability.",
  };

  if (personalityMap[style.personality]) {
    lines.push(`- Personality (${style.personality}): ${personalityMap[style.personality]}`);
  }
  if (warmthMap[style.warmth]) {
    lines.push(`- Warmth (${style.warmth}): ${warmthMap[style.warmth]}`);
  }
  if (enthusiasmMap[style.enthusiasm]) {
    lines.push(`- Enthusiasm (${style.enthusiasm}): ${enthusiasmMap[style.enthusiasm]}`);
  }
  if (lengthMap[style.response_length]) {
    lines.push(`- Length (${style.response_length}): ${lengthMap[style.response_length]}`);
  }
  if (formattingMap[style.formatting]) {
    lines.push(`- Formatting (${style.formatting}): ${formattingMap[style.formatting]}`);
  }
  if (emojiMap[style.emoji_usage]) {
    lines.push(`- Emoji (${style.emoji_usage}): ${emojiMap[style.emoji_usage]}`);
  }

  return lines.length > 1 ? lines.join("\n") : "";
}

export function buildReplySystemPrompt({
  istDateTime = "",
  style,
  analysis,
  nickname = "",
  customPrompt = "",
  hasDocuments = false,
  personalizationBlock = "",
  webSearchBlock = "",
  summaryBlock = "",
  extraDirectives = [],
} = {}) {
  const sections = [];
  if (istDateTime) sections.push(`Current date and time: ${istDateTime}`);
  sections.push(buildLanguageInstruction(style));
  sections.push(buildProportionalityInstruction(style, analysis));
  const characteristicsBlock = buildCharacteristicsInstruction(style);
  if (characteristicsBlock) sections.push(characteristicsBlock);
  if (Array.isArray(extraDirectives)) {
    for (const dir of extraDirectives) {
      if (dir && typeof dir === "string" && dir.trim()) {
        sections.push(dir.trim());
      }
    }
  }
  sections.push(NO_TOOL_CALL_INSTRUCTION);

  if (nickname) {
    sections.push(
      `The user's nickname is "${nickname}". Address the user naturally using "${nickname}" when appropriate (at most once naturally, without forcing it).`
    );
  }
  if (hasDocuments) sections.push(STUDY_DOC_INSTRUCTION);
  if (personalizationBlock) sections.push(personalizationBlock);
  if (webSearchBlock) sections.push(webSearchBlock);
  if (summaryBlock) sections.push(`Earlier conversation context (summary):\n${summaryBlock}`);
  if (customPrompt) sections.push(customPrompt);

  return sections.join("\n\n");
}

export function stripThinkBlocks(text, { streaming = false } = {}) {
  if (!text) return "";
  let cleaned = String(text).replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, "");
  if (streaming) {
    cleaned = cleaned.replace(/<think\b[\s\S]*$/i, "");
  }
  return cleaned;
}

// Stateful streaming filter that removes <think>...</think> blocks across chunk boundaries
export function createThinkBlockStripper() {
  let inThink = false;
  let pending = "";

  return {
    push(chunk) {
      if (!chunk) return "";
      pending += chunk;
      let output = "";

      while (pending.length > 0) {
        if (inThink) {
          const closeIdx = pending.search(/<\/think>/i);
          if (closeIdx === -1) {
            // Keep tail in case closing tag is split across chunks
            if (pending.length > 8) pending = pending.slice(-8);
            break;
          }
          pending = pending.slice(closeIdx + "</think>".length);
          inThink = false;
        } else {
          const openIdx = pending.search(/<think\b[^>]*>/i);
          if (openIdx !== -1) {
            output += pending.slice(0, openIdx);
            const match = pending.slice(openIdx).match(/^<think\b[^>]*>/i);
            pending = pending.slice(openIdx + match[0].length);
            inThink = true;
            continue;
          }
          // Hold back possible partial "<think" prefix at end of chunk
          const lastLt = pending.lastIndexOf("<");
          if (lastLt !== -1 && "<think".startsWith(pending.slice(lastLt).toLowerCase())) {
            output += pending.slice(0, lastLt);
            pending = pending.slice(lastLt);
            break;
          }
          output += pending;
          pending = "";
        }
      }

      return output;
    },
    flush() {
      if (inThink) {
        pending = "";
        return "";
      }
      const rest = pending;
      pending = "";
      return rest;
    },
  };
}
