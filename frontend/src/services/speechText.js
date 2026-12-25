const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/

// Multi-word phrases first so natural spoken cadence is preserved
const TANGLISH_PHRASE_MAP = [
  [/\bepdi\s+irukka\b/gi, 'எப்படி இருக்க'],
  [/\beppadi\s+irukka\b/gi, 'எப்படி இருக்க'],
  [/\bepdi\s+irukinga\b/gi, 'எப்படி இருக்கீங்க'],
  [/\benna\s+panra\b/gi, 'என்ன பண்ற'],
  [/\benna\s+panringa\b/gi, 'என்ன பண்றீங்க'],
  [/\bnalla\s+iruken\b/gi, 'நல்லா இருக்கேன்'],
  [/\bnalla\s+irukken\b/gi, 'நல்லா இருக்கேன்'],
  [/\bnalla\s+iruku\b/gi, 'நல்லா இருக்கு'],
  [/\bpuriyala\s+bro\b/gi, 'புரியல bro'],
  [/\benna\s+help\s+venum\b/gi, 'என்ன help வேணும்'],
  [/\bkonjam\s+simple\s+ah\b/gi, 'கொஞ்சம் simple ஆ'],
  [/\buse\s+pannalam\b/gi, 'use பண்ணலாம்'],
  [/\buse\s+panradhu\b/gi, 'use பண்றது'],
  [/\bfail\s+aagudhu\b/gi, 'fail ஆகுது'],
]

// High-frequency single Romanized Tamil words -> natural Tamil script for TTS pronunciation
const TANGLISH_WORD_MAP = [
  [/\bpuriyala\b/gi, 'புரியல'],
  [/\bpuriyudha\b/gi, 'புரியுதா'],
  [/\btheriyala\b/gi, 'தெரியல'],
  [/\btheriyuma\b/gi, 'தெரியுமா'],
  [/\bpannalam\b/gi, 'பண்ணலாம்'],
  [/\bpannu\b/gi, 'பண்ணு'],
  [/\bpanra\b/gi, 'பண்ற'],
  [/\bsollu\b/gi, 'சொல்லு'],
  [/\biruku\b/gi, 'இருக்கு'],
  [/\birukku\b/gi, 'இருக்கு'],
  [/\biruken\b/gi, 'இருக்கேன்'],
  [/\birukka\b/gi, 'இருக்க'],
  [/\bvenum\b/gi, 'வேணும்'],
  [/\bvendam\b/gi, 'வேண்டாம்'],
  [/\billa\b/gi, 'இல்ல'],
  [/\bseri\b/gi, 'சரி'],
  [/\bsari\b/gi, 'சரி'],
  [/\bindha\b/gi, 'இந்த'],
  [/\badha\b/gi, 'அத'],
  [/\bkonjam\b/gi, 'கொஞ்சம்'],
  [/\bvarudhu\b/gi, 'வருது'],
  [/\baagala\b/gi, 'ஆகல'],
  [/\baagudhu\b/gi, 'ஆகுது'],
  [/\bsaptiya\b/gi, 'சாப்டியா'],
  [/\benna\b/gi, 'என்ன'],
  [/\benakku\b/gi, 'எனக்கு'],
  [/\boruv\b/gi, 'ஒரு'],
  [/\boru\b/gi, 'ஒரு'],
  [/\bnee\b/gi, 'நீ'],
  [/\bnaan\b/gi, 'நான்'],
  [/\bnalla\b/gi, 'நல்லா'],
  [/\bromba\b/gi, 'ரொம்ப'],
  [/\bvanakkam\b/gi, 'வணக்கம்'],
  [/\bnandri\b/gi, 'நன்றி'],
]

export function detectSpeechLangFromText(text) {
  return TAMIL_SCRIPT_RE.test(String(text || '')) ? 'ta-IN' : 'en-IN'
}

export function toSpeechText(displayText) {
  if (!displayText) return ''

  let text = String(displayText)
    // Strip stray tool_call and think blocks
    .replace(/<tool_call\b[^>]*>[\s\S]*?<\/tool_call>/gi, '')
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    // Replace fenced code blocks with concise spoken cue
    .replace(/```[\s\S]*?```/g, ' Check the code block on screen. ')
    .replace(/~~~[\s\S]*?~~~/g, ' Check the code block on screen. ')
    // Strip inline code backticks while keeping technical word
    .replace(/`([^`]+)`/g, '$1')
    // Convert markdown images & links to readable label
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove raw URLs
    .replace(/https?:\/\/[^\s)]+/gi, '')
    // Strip LaTeX delimiters
    .replace(/\\\[([\s\S]*?)\\\]/g, ' $1 ')
    .replace(/\\\(([\s\S]*?)\\\)/g, ' $1 ')
    .replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ')
    .replace(/\$([^$\n]+?)\$/g, '$1')
    // Strip markdown syntax
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!text) return ''

  // Only transliterate Tanglish words when Tanglish signals exist (leave pure English untouched)
  const looksTanglish =
    /\b(epdi|eppadi|irukka|iruku|irukku|iruken|puriyala|sollu|pannu|pannalam|venum|theriyala|indha|adha|konjam|varudhu|aagala|aagudhu|saptiya|panra|vanakkam|nandri|seri|enna)\b/i.test(
      text,
    )

  if (looksTanglish && !TAMIL_SCRIPT_RE.test(text)) {
    for (const [pattern, replacement] of TANGLISH_PHRASE_MAP) {
      text = text.replace(pattern, replacement)
    }
    for (const [pattern, replacement] of TANGLISH_WORD_MAP) {
      text = text.replace(pattern, replacement)
    }
  }

  return text.replace(/\s+/g, ' ').trim()
}
