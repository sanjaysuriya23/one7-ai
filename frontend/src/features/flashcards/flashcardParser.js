const FLASHCARD_FENCE_RE = /```one7-flashcards[ \t]*\r?\n([\s\S]*?)```/gi

/**
 * Validates and normalizes a raw flashcard deck object.
 * Returns null if the payload cannot form a usable deck.
 */
export function normalizeFlashcardDeck(raw, fallbackTitle = 'Flashcards') {
  if (!raw || typeof raw !== 'object') return null
  const rawCards = Array.isArray(raw.cards) ? raw.cards : []
  const cards = rawCards
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const q = String(item.q ?? item.question ?? item.front ?? '').trim()
      const a = String(item.a ?? item.answer ?? item.back ?? '').trim()
      if (!q || !a) return null
      return {
        q: q.slice(0, 600),
        a: a.slice(0, 1000),
      }
    })
    .filter(Boolean)
    .slice(0, 20)

  if (cards.length === 0) return null

  const title =
    String(raw.title || fallbackTitle)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || fallbackTitle

  return { title, cards }
}

/**
 * Parses a fenced ```one7-flashcards JSON string into a normalized deck.
 * Returns null on malformed JSON or empty/invalid card arrays.
 */
export function parseFlashcardJson(jsonText, fallbackTitle = 'Flashcards') {
  if (typeof jsonText !== 'string' || !jsonText.trim()) return null
  try {
    const parsed = JSON.parse(jsonText.trim())
    return normalizeFlashcardDeck(parsed, fallbackTitle)
  } catch {
    return null
  }
}

/**
 * Splits markdown content into typed blocks (`text` and `flashcard_deck`).
 * If a ```one7-flashcards fence is malformed JSON, it gracefully falls back to `text`.
 */
export function parseContentIntoBlocks(content, { streaming = false } = {}) {
  const source = typeof content === 'string' ? content : ''
  if (!source) return []

  // Fast path when no flashcard block is present
  if (!/```one7-flashcards/i.test(source)) {
    return [{ type: 'text', data: { content: source } }]
  }

  // While streaming an unclosed ```one7-flashcards block, hold back raw JSON neatly
  if (streaming) {
    const openMatch = /```one7-flashcards[ \t]*\r?\n/i.exec(source)
    if (openMatch) {
      const afterOpen = source.slice(openMatch.index + openMatch[0].length)
      if (!afterOpen.includes('```')) {
        const before = source.slice(0, openMatch.index).trim()
        const blocks = []
        if (before) blocks.push({ type: 'text', data: { content: before } })
        blocks.push({
          type: 'text',
          data: { content: '*Generating interactive flashcards…*' },
        })
        return blocks
      }
    }
  }

  const blocks = []
  let lastIndex = 0
  FLASHCARD_FENCE_RE.lastIndex = 0

  let match
  while ((match = FLASHCARD_FENCE_RE.exec(source)) !== null) {
    const preceding = source.slice(lastIndex, match.index).trim()
    if (preceding) {
      blocks.push({ type: 'text', data: { content: preceding } })
    }

    const deck = parseFlashcardJson(match[1])
    if (deck) {
      blocks.push({ type: 'flashcard_deck', data: deck })
    } else {
      // Graceful fallback: keep original text block intact without crashing
      blocks.push({ type: 'text', data: { content: match[0] } })
    }
    lastIndex = match.index + match[0].length
  }

  const trailing = source.slice(lastIndex).trim()
  if (trailing) {
    blocks.push({ type: 'text', data: { content: trailing } })
  }

  return blocks.length > 0 ? blocks : [{ type: 'text', data: { content: source } }]
}
