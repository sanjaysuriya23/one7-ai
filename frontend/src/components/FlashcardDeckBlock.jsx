import { useMemo, useState } from 'react'
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Shuffle,
} from 'lucide-react'
import { hapticLight, hapticSuccess } from '../services/nativeBridge'

function shuffleIndices(length) {
  const arr = Array.from({ length }, (_, idx) => idx)
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

export default function FlashcardDeckBlock({
  deck,
  onSaveToLibrary,
  savedInitial = false,
}) {
  const cards = useMemo(
    () => (Array.isArray(deck?.cards) ? deck.cards : []),
    [deck],
  )
  const [order, setOrder] = useState(() => cards.map((_, idx) => idx))
  const [cursor, setCursor] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [mastered, setMastered] = useState(() => new Set())
  const [reviewQueue, setReviewQueue] = useState(() => new Set())
  const [saved, setSaved] = useState(savedInitial)

  const safeOrder = useMemo(() => {
    if (order.length === cards.length && order.every((idx) => idx < cards.length)) {
      return order
    }
    return cards.map((_, idx) => idx)
  }, [order, cards])

  if (cards.length === 0) return null

  const boundedCursor = Math.min(cursor, Math.max(0, safeOrder.length - 1))
  const activeCardIndex = safeOrder[boundedCursor] ?? 0
  const card = cards[activeCardIndex]
  const masteredCount = mastered.size
  const progressPct = Math.round((masteredCount / cards.length) * 100)

  const handleFlip = () => {
    hapticLight()
    setFlipped((prev) => !prev)
  }

  const goTo = (nextIdx) => {
    hapticLight()
    setFlipped(false)
    setCursor((nextIdx + safeOrder.length) % safeOrder.length)
  }

  const markGotIt = () => {
    hapticSuccess()
    setMastered((prev) => {
      const next = new Set(prev)
      next.add(activeCardIndex)
      return next
    })
    setReviewQueue((prev) => {
      const next = new Set(prev)
      next.delete(activeCardIndex)
      return next
    })
    setFlipped(false)
    if (boundedCursor < safeOrder.length - 1) {
      setCursor(boundedCursor + 1)
    }
  }

  const markReviewAgain = () => {
    hapticLight()
    setReviewQueue((prev) => {
      const next = new Set(prev)
      next.add(activeCardIndex)
      return next
    })
    setMastered((prev) => {
      const next = new Set(prev)
      next.delete(activeCardIndex)
      return next
    })
    setFlipped(false)
    if (boundedCursor < safeOrder.length - 1) {
      setCursor(boundedCursor + 1)
    }
  }

  const handleShuffle = () => {
    hapticLight()
    setOrder(shuffleIndices(cards.length))
    setCursor(0)
    setFlipped(false)
  }

  const handleReset = () => {
    hapticLight()
    setOrder(cards.map((_, idx) => idx))
    setCursor(0)
    setFlipped(false)
    setMastered(new Set())
    setReviewQueue(new Set())
  }

  const handleSave = async () => {
    if (!onSaveToLibrary || saved) return
    await onSaveToLibrary({ title: deck?.title || 'Flashcards', cards })
    hapticSuccess()
    setSaved(true)
  }

  return (
    <div className="my-3.5 w-full max-w-full rounded-2xl bg-[var(--bg-surface)] p-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-[14.5px] font-semibold text-[var(--text-primary)]">
            {deck?.title || 'Flashcards'}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Card {boundedCursor + 1} of {cards.length} · {masteredCount} mastered
            {reviewQueue.size > 0 ? ` · ${reviewQueue.size} to review` : ''}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleShuffle}
            title="Shuffle deck"
            aria-label="Shuffle flashcards"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Shuffle className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Reset progress"
            aria-label="Reset flashcard progress"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {onSaveToLibrary && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saved}
              title={saved ? 'Saved to Library' : 'Save to Library'}
              className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-75"
            >
              {saved ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--text-primary)]" />
                  <span className="text-[var(--text-primary)]">Saved</span>
                </>
              ) : (
                <>
                  <Bookmark className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Save to Library</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Subtle mastery bar */}
      <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
        <div
          className="h-full rounded-full bg-[var(--text-primary)] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Interactive Flip Card */}
      <button
        type="button"
        onClick={handleFlip}
        aria-label={flipped ? 'Show question' : 'Show answer'}
        className="mt-3 flex min-h-[156px] w-full flex-col items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-5 py-6 text-center transition-all duration-200 hover:border-[var(--border-strong)] active:scale-[0.99]"
      >
        <span className="mb-2 text-[10px] font-medium tracking-[0.12em] text-[var(--text-muted)] uppercase">
          {flipped ? 'Answer' : 'Question'} · Tap to flip
        </span>
        <p className="max-w-lg text-[15px] leading-relaxed font-medium text-[var(--text-primary)]">
          {flipped ? card.a : card.q}
        </p>
      </button>

      {/* Controls */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => goTo(boundedCursor - 1)}
          aria-label="Previous card"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-canvas)] text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex flex-1 items-center justify-center gap-2">
          <button
            type="button"
            onClick={markReviewAgain}
            className="inline-flex h-9 items-center rounded-full border border-[var(--border-hairline)] bg-transparent px-3.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
          >
            Review again
          </button>
          <button
            type="button"
            onClick={markGotIt}
            className="inline-flex h-9 items-center rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
          >
            Got it
          </button>
        </div>

        <button
          type="button"
          onClick={() => goTo(boundedCursor + 1)}
          aria-label="Next card"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-canvas)] text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
