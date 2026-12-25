import { useMemo, useState } from 'react'
import { ChevronLeft, MessageSquare, Search, X } from 'lucide-react'
import { hapticLight } from '../services/nativeBridge'

function buildSnippet(messages, lowerQuery) {
  if (!lowerQuery || !Array.isArray(messages)) return ''
  for (const msg of messages) {
    const content = typeof msg?.content === 'string' ? msg.content : ''
    const idx = content.toLowerCase().indexOf(lowerQuery)
    if (idx === -1) continue
    const start = Math.max(0, idx - 28)
    const end = Math.min(content.length, idx + lowerQuery.length + 56)
    return `${start > 0 ? '…' : ''}${content
      .slice(start, end)
      .replace(/\s+/g, ' ')
      .trim()}${end < content.length ? '…' : ''}`
  }
  return ''
}

export default function SearchView({
  conversations = [],
  onBack,
  onSelectChat,
}) {
  const [query, setQuery] = useState('')
  const lowerQuery = query.trim().toLowerCase()

  const results = useMemo(() => {
    const list = []
    for (const chat of conversations) {
      if (!lowerQuery) {
        list.push({ chat, snippet: '' })
        continue
      }
      const titleMatch = (chat.title || 'New Chat').toLowerCase().includes(lowerQuery)
      const snippet = buildSnippet(chat.messages, lowerQuery)
      if (titleMatch || snippet) {
        list.push({ chat, snippet })
      }
    }
    return list.slice(0, 60)
  }, [conversations, lowerQuery])

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Search Header */}
      <header className="shrink-0 border-b border-[var(--border-hairline)] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              hapticLight()
              onBack?.()
            }}
            aria-label="Back"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
          </button>

          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              strokeWidth={1.75}
            />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chats and messages…"
              aria-label="Search conversations"
              className="h-10 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pr-9 pl-10 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)] sm:text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Results list */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        <div className="mx-auto w-full max-w-3xl">
          {!lowerQuery && (
            <p className="px-2 pb-2 text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
              Recent chats
            </p>
          )}

          {results.length === 0 ? (
            <div className="py-14 text-center text-sm text-[var(--text-muted)]">
              No chats match &ldquo;{query}&rdquo;
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {results.map(({ chat, snippet }) => (
                <li key={chat.id}>
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight()
                      onSelectChat?.(chat.id)
                    }}
                    className="flex w-full items-start gap-3 px-2 py-3.5 text-left transition hover:bg-[var(--bg-hover)]"
                  >
                    <MessageSquare
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]"
                      strokeWidth={1.6}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {chat.title || 'New Chat'}
                      </p>
                      {snippet && (
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                          {snippet}
                        </p>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
