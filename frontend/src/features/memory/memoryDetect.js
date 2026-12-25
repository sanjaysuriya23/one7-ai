const QUESTION_START_RE =
  /^\s*(what|why|how|when|where|who|which|can|could|would|should|is|are|do|does|did|explain|write|create|build|debug|fix|solve|calculate|generate|show|give|tell|list|compare|translate)\b/i

const MEMORABLE_PATTERNS = [
  /\bmy name is\s+([a-zA-Z][a-zA-Z\s.'-]{1,40})/i,
  /\bcall me\s+([a-zA-Z][a-zA-Z\s.'-]{1,30})/i,
  /\bi\s+prefer\s+([^.!?\n]{3,140})/i,
  /\bi(?:'m| am)\s+studying\s+([^.!?\n]{3,140})/i,
  /\bi\s+use\s+([^.!?\n]{3,120})/i,
  /\balways\s+(?:reply|respond|answer|explain|speak|write)\s+(?:in|with|using)\s+([^.!?\n]{3,100})/i,
  /\bi\s+work\s+(?:as|at|with)\s+([^.!?\n]{3,120})/i,
  /\bremember\s+that\s+([^.!?\n]{4,160})/i,
]

export function detectMemorableFact(rawText) {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim()
  if (!text || text.length < 8 || text.length > 260) return null
  if (text.startsWith('/')) return null
  // Ignore questions and coding/math prompts
  if (text.includes('?')) return null
  if (QUESTION_START_RE.test(text)) return null
  if (/```|\b(function|const|let|var|def |class |SELECT |INSERT |import )\b/i.test(text)) {
    return null
  }

  for (const re of MEMORABLE_PATTERNS) {
    const match = re.exec(text)
    if (match) {
      const candidate = match[0].replace(/[.!,;:]+$/g, '').trim()
      if (candidate.length >= 8 && candidate.length <= 200) {
        return candidate
      }
    }
  }
  return null
}
