// Script detection ranges
const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/;
const DEVANAGARI_SCRIPT_RE = /[\u0900-\u097F]/;
const MALAYALAM_SCRIPT_RE = /[\u0D00-\u0D7F]/;
const TELUGU_SCRIPT_RE = /[\u0C00-\u0C7F]/;
const LATIN_LETTER_RE = /[A-Za-z]/;

// Romanized regional vocabularies (everyday real spoken words only)
const TANGLISH_WORD_RE =
  /\b(da|dei|machan|macha|thala|nanba|innaiku|iniki|enna|enakku|enaku|illa|illai|pannu|panna|pannalam|sollu|poda|podi|vada|va|po|epdi|eppadi|iruka|irukka|irukku|iruku|iruken|sari|seri|theva|onnum|nandri|vanakkam|romba|konjam|aama|ama|vendam|venum|yenna|yen|yaen|paaru|theriyuma|theriyala|nallaa|nalla|pesu|kudu|vaa|thambi|anna|akka|indha|adha|aagudhu|aagala|varudhu|puriyala|puriyudha|panra|saptiya|neenga|nee|naan)\b/i;

const HINGLISH_WORD_RE =
  /\b(kya|kaise|kaisa|hai|hain|nahi|nahin|bhai|yaar|accha|achha|theek|thik|karo|karna|batao|samjhao|samajh|mera|meri|tera|mujhe|aap|tum|hum|kyun|kyu|bohot|bahut|thoda|kaam|chahiye|hota|hogi)\b/i;

const MANGLISH_WORD_RE =
  /\b(alle|aano|undo|illa|enthu|entha|engane|sugham|machane|mone|cheta|chechi|cheyyu|cheyyanam|parayu|parayam|manassilayilla|manassilayi|venam|venda|njan|ningal|nee|ivide|avide|kure|valare|nannayi)\b/i;

const TENGLISH_WORD_RE =
  /\b(enti|ela|unnaru|unnav|ledu|cheppu|cheyandi|cheyyi|ardham|avuthundi|kaledu|naku|neeku|memu|meeru|nuvvu|bava|anna|garu|chala|koncham|kavali|vaddu|enduku|ikada|akkada|bagunnara|bagunna)\b/i;

// Intent / tone signals
const GREETING_RE =
  /^\s*(hi|hey|hello|yo|sup|vanakkam|namaste|namaskaram|good\s+(morning|afternoon|evening)|bro|machan|macha|da|dei|buddy)(\s+(da|dei|bro|machan|macha|nanba|thala|dude|buddy|mate|epdi|eppadi|irukka|iruka|how|are|you|sup|what'?s\s+up|enna|panra|doing|gm|gn))*[?!.,\s]*$/i;

const TECHNICAL_RE =
  /\b(code|python|javascript|typescript|java|react|node|express|sql|api|bug|error|exception|fail|failing|failed|debug|loop|function|variable|array|object|class|inheritance|database|query|docker|git|android|gradle|css|html|json|algorithm|recursion|pointer|compiler|syntax|runtime|stack|async|await|promise)\b/i;

const ACADEMIC_RE =
  /\b(exam|syllabus|unit\s*\d+|theorem|proof|prove|derive|equation|formula|matrix|graph|logic|proposition|quantifier|predicate|chapter|question|definition|difference between|notes|assignment|marks|question\s*\d+)\b/i;

const FORMAL_RE =
  /\b(please\s+provide|kindly|could\s+you\s+please|would\s+you\s+mind|regarding|furthermore|respectfully|formal\s+email|cover\s+letter|application\s+letter|dear\s+sir|dear\s+madam)\b/i;

const SIMPLIFY_RE =
  /\b(puriyala|samajh\s+nahi|manassilayilla|ardham\s+kaledu|simple\s+ah|simpler|simply|eli5|easy\s+way|didn'?t\s+understand|don'?t\s+understand|confused|re-?explain|explain\s+again)\b/i;

// Short / ambiguous follow-ups that should inherit recent turn language
const AMBIGUOUS_FOLLOWUP_RE =
  /^\s*(continue|next|go\s+on|more|proceed|carry\s+on|ok|okay|yes|yeah|yep|sure|continue\s+from\s+where\s+we\s+stopped|keep\s+going|same|that\s+one|done|got\s+it|thanks|thank\s+you)[.!?,\s]*$/i;

// Explicit language overrides in the latest user turn
const EXPLICIT_OVERRIDE_PATTERNS = [
  {
    re: /\b(explain|reply|answer|write|say|speak|respond|give)(\s+\w+){0,3}\s+in\s+english\b|\benglish\s+la\s+(sollu|explain|pesu|kudu|podu)\b|\bin\s+english\s+only\b/i,
    language: "english",
    script: "latin",
  },
  {
    re: /\bin\s+tamil\s+script\b|\btamil\s+letters?\s+la\b|\bதமிழ்\s*எழுத்தில்\b/i,
    language: "tamil",
    script: "tamil",
  },
  {
    re: /\b(explain|reply|answer|write|say|speak|respond)(\s+\w+){0,3}\s+in\s+tanglish\b|\btanglish\s+la\s+(sollu|explain|pesu)\b/i,
    language: "tanglish",
    script: "latin",
  },
  {
    re: /\b(explain|reply|answer|write|say|speak|respond)(\s+\w+){0,3}\s+in\s+tamil\b|\btamil\s+la\s+(sollu|explain|pesu)\b/i,
    language: "tanglish",
    script: "latin",
  },
  {
    re: /\b(explain|reply|answer|write|say|speak|respond)(\s+\w+){0,3}\s+in\s+hinglish\b/i,
    language: "hinglish",
    script: "latin",
  },
  {
    re: /\b(explain|reply|answer|write|say|speak|respond)(\s+\w+){0,3}\s+in\s+hindi\b/i,
    language: "hindi",
    script: "devanagari",
  },
  {
    re: /\b(explain|reply|answer|write|say|speak|respond)(\s+\w+){0,3}\s+in\s+malayalam\b/i,
    language: "malayalam",
    script: "malayalam",
  },
  {
    re: /\b(explain|reply|answer|write|say|speak|respond)(\s+\w+){0,3}\s+in\s+telugu\b/i,
    language: "telugu",
    script: "telugu",
  },
];

export const LANGUAGE_DIRECTIVES = {
  tanglish:
    'The user wrote in Tanglish (Tamil written in English/Latin letters). Reply naturally in casual, accurate Tanglish using ONLY English/Latin letters — NEVER use Tamil Unicode script (தமிழ்). Keep it friendly, witty, and human; treat playful slang like "poda dei", "enna da", or "super da" as friendly banter, never refuse it. Avoid robotic closers like "Have a great day!" or "Feel free to drop by."',
  english:
    "The user's latest message is in English. Reply in clear, natural, friendly English — do NOT switch to Tamil script even if earlier messages used Tanglish. Be direct and conversational, never robotic.",
  tamil_script:
    "The user wrote in Tamil script. Reply naturally in clear Tamil script.",
};

export function detectScript(text) {
  const sample = String(text || "");
  const nonLatinScripts = [];
  if (TAMIL_SCRIPT_RE.test(sample)) nonLatinScripts.push("tamil");
  if (DEVANAGARI_SCRIPT_RE.test(sample)) nonLatinScripts.push("devanagari");
  if (MALAYALAM_SCRIPT_RE.test(sample)) nonLatinScripts.push("malayalam");
  if (TELUGU_SCRIPT_RE.test(sample)) nonLatinScripts.push("telugu");

  const hasLatin = LATIN_LETTER_RE.test(sample);
  if (nonLatinScripts.length > 1) return "mixed";
  if (nonLatinScripts.length === 1) {
    // Allow brief English tech words inside native script without losing script identity
    if (hasLatin) {
      const latinWords = sample.match(/[A-Za-z]+/g) || [];
      if (latinWords.length >= 4) return "mixed";
    }
    return nonLatinScripts[0];
  }
  return "latin";
}

export function detectExplicitLanguageOverride(text) {
  const sample = String(text || "").trim();
  if (!sample) return null;
  for (const rule of EXPLICIT_OVERRIDE_PATTERNS) {
    if (rule.re.test(sample)) {
      return { language: rule.language, script: rule.script };
    }
  }
  return null;
}

function detectLanguageSingle(text) {
  const sample = String(text || "").trim();
  if (!sample) return { language: "english", script: "latin", confident: false };

  const script = detectScript(sample);
  if (TAMIL_SCRIPT_RE.test(sample)) {
    return { language: "tamil", script: script === "mixed" ? "mixed" : "tamil", confident: true };
  }
  if (DEVANAGARI_SCRIPT_RE.test(sample)) {
    return { language: "hindi", script: script === "mixed" ? "mixed" : "devanagari", confident: true };
  }
  if (MALAYALAM_SCRIPT_RE.test(sample)) {
    return { language: "malayalam", script: script === "mixed" ? "mixed" : "malayalam", confident: true };
  }
  if (TELUGU_SCRIPT_RE.test(sample)) {
    return { language: "telugu", script: script === "mixed" ? "mixed" : "telugu", confident: true };
  }

  // Tanglish checked before Hinglish/Manglish/Tenglish for South Indian everyday overlap (e.g. "anna", "illa")
  if (TANGLISH_WORD_RE.test(sample)) {
    return { language: "tanglish", script: "latin", confident: true };
  }
  if (HINGLISH_WORD_RE.test(sample)) {
    return { language: "hinglish", script: "latin", confident: true };
  }
  if (MANGLISH_WORD_RE.test(sample)) {
    return { language: "manglish", script: "latin", confident: true };
  }
  if (TENGLISH_WORD_RE.test(sample)) {
    return { language: "tenglish", script: "latin", confident: true };
  }

  const isAmbiguous = AMBIGUOUS_FOLLOWUP_RE.test(sample);
  return {
    language: "english",
    script: "latin",
    confident: !isAmbiguous && sample.split(/\s+/).length >= 3,
  };
}

export function detectIntentTone(text) {
  const sample = String(text || "").trim();
  if (!sample) return "casual";
  if (GREETING_RE.test(sample) && sample.split(/\s+/).length <= 7) {
    return "short_greeting";
  }
  if (FORMAL_RE.test(sample)) return "formal";
  if (TECHNICAL_RE.test(sample)) return "technical";
  if (ACADEMIC_RE.test(sample)) return "academic";
  return "casual";
}

export function analyzeLanguageMessage(text, history = []) {
  const sample = String(text || "").trim();
  const intent = detectIntentTone(sample);
  const needsSimplification = SIMPLIFY_RE.test(sample);
  const explicitOverride = detectExplicitLanguageOverride(sample);

  if (explicitOverride) {
    return {
      language: explicitOverride.language,
      script: explicitOverride.script,
      intent,
      explicitOverride,
      needsSimplification,
      inheritedFromHistory: false,
    };
  }

  const direct = detectLanguageSingle(sample);

  // If latest message is short/ambiguous (e.g., "Continue", "Next"), look back 2-3 user turns
  if (!direct.confident && AMBIGUOUS_FOLLOWUP_RE.test(sample) && Array.isArray(history)) {
    const priorUserTurns = history
      .filter((m) => m && m.role === "user" && typeof m.content === "string")
      .map((m) => m.content.trim())
      .filter((c) => c && c !== sample)
      .slice(-3)
      .reverse();

    for (const prior of priorUserTurns) {
      const priorOverride = detectExplicitLanguageOverride(prior);
      if (priorOverride) {
        return {
          language: priorOverride.language,
          script: priorOverride.script,
          intent,
          explicitOverride: null,
          needsSimplification,
          inheritedFromHistory: true,
        };
      }
      const priorDetected = detectLanguageSingle(prior);
      if (priorDetected.confident) {
        return {
          language: priorDetected.language,
          script: priorDetected.script,
          intent,
          explicitOverride: null,
          needsSimplification,
          inheritedFromHistory: true,
        };
      }
    }
  }

  return {
    language: direct.language,
    script: direct.script,
    intent,
    explicitOverride: null,
    needsSimplification,
    inheritedFromHistory: false,
  };
}

// Backwards-compatible helper used by existing callers & smoke tests
export function detectLatestLanguageMode(text) {
  const analysis = analyzeLanguageMessage(text);
  if (analysis.language === "tamil" || analysis.script === "tamil") {
    return "tamil_script";
  }
  if (analysis.language === "tanglish") {
    return "tanglish";
  }
  return "english";
}

export function getLanguageDirective(text, history = []) {
  const analysis = analyzeLanguageMessage(text, history);
  const mode =
    analysis.language === "tamil" || analysis.script === "tamil"
      ? "tamil_script"
      : analysis.language === "tanglish"
        ? "tanglish"
        : "english";
  return {
    mode,
    analysis,
    directive: LANGUAGE_DIRECTIVES[mode] || LANGUAGE_DIRECTIVES.english,
  };
}

export function formatIstDateTime(date = new Date()) {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);

  return `${formatted.replace(" at ", ", ")} IST`;
}
