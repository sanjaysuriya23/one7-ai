import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Download,
  FileText,
  Image as ImageIcon,
  Layers,
  MessageSquarePlus,
  Star,
  Trash2,
} from 'lucide-react'
import {
  exportConversationFile,
  hapticLight,
  hapticSuccess,
  hapticWarning,
  shareImageDataUrl,
} from '../services/nativeBridge'

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'file', label: 'Files' },
  { id: 'image', label: 'Images' },
  { id: 'flashcards', label: 'Flashcards' },
  { id: 'favorites', label: 'Favorites' },
]

function formatSize(bytes) {
  const n = Number(bytes) || 0
  if (n <= 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

export default function LibraryView({
  items = [],
  onBack,
  onToggleFavorite,
  onDeleteItem,
  onUseInChat,
}) {
  const [activeTab, setActiveTab] = useState('all')

  const filtered = useMemo(() => {
    if (activeTab === 'all') return items
    if (activeTab === 'favorites') return items.filter((item) => item.favorite)
    return items.filter((item) => item.kind === activeTab)
  }, [items, activeTab])

  const handleDownload = async (item) => {
    if (item.kind === 'image' && item.dataUrl) {
      const slug = (item.name || 'one7-image')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 36)
      const res = await shareImageDataUrl(`${slug || 'one7-image'}.png`, item.dataUrl)
      if (res?.exported) hapticSuccess()
      return
    }

    if (item.kind === 'flashcards') {
      const payload = JSON.stringify({ title: item.name, cards: item.cards }, null, 2)
      const res = await exportConversationFile(
        `${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36) || 'flashcards'}.json`,
        payload,
        'application/json;charset=utf-8',
      )
      if (res?.exported) hapticSuccess()
      return
    }

    const res = await exportConversationFile(
      item.name || 'document.txt',
      item.text || '',
      'text/plain;charset=utf-8',
    )
    if (res?.exported) hapticSuccess()
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="shrink-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-5">
        <div className="mx-auto flex h-12 w-full max-w-3xl items-center gap-2">
          <button
            type="button"
            onClick={() => {
              hapticLight()
              onBack?.()
            }}
            aria-label="Back to Home"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.8} />
          </button>
          <h1 className="text-[18px] font-semibold tracking-tight">Library</h1>
        </div>

        {/* Clean horizontal filter tabs */}
        <div className="mx-auto mt-2 flex w-full max-w-3xl items-center gap-1.5 overflow-x-auto px-1 pb-1">
          {TABS.map((tab) => {
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  hapticLight()
                  setActiveTab(tab.id)
                }}
                className={`h-8 shrink-0 rounded-full px-3.5 text-xs font-medium transition ${
                  active
                    ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        <div className="mx-auto w-full max-w-3xl">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <FileText className="h-7 w-7 text-[var(--text-muted)]" strokeWidth={1.5} />
              <p className="mt-3 text-[15px] font-medium">Nothing here yet</p>
              <p className="mt-1 max-w-xs text-[13px] text-[var(--text-muted)]">
                Uploaded files, generated images, and saved flashcard decks appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filtered.map((item) => {
                const Icon =
                  item.kind === 'image'
                    ? ImageIcon
                    : item.kind === 'flashcards'
                      ? Layers
                      : FileText
                const meta = [
                  item.kind === 'flashcards'
                    ? `${item.cards?.length || 0} cards`
                    : formatSize(item.size),
                  formatDate(item.createdAt),
                ]
                  .filter(Boolean)
                  .join(' · ')

                return (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between overflow-hidden rounded-2xl bg-[var(--bg-surface)]"
                  >
                    {item.kind === 'image' && item.dataUrl && (
                      <div className="h-36 w-full overflow-hidden bg-[var(--bg-canvas)]">
                        <img
                          src={item.dataUrl}
                          alt={item.prompt || item.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <Icon
                            className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--text-muted)]"
                            strokeWidth={1.6}
                          />
                          <div className="min-w-0">
                            <h2 className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                              {item.name}
                            </h2>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {meta}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            hapticLight()
                            onToggleFavorite?.(item.id)
                          }}
                          aria-label={item.favorite ? 'Remove favorite' : 'Favorite item'}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              item.favorite ? 'fill-[var(--text-primary)] text-[var(--text-primary)]' : ''
                            }`}
                            strokeWidth={1.7}
                          />
                        </button>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight()
                            onUseInChat?.(item)
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" />
                          <span>Use in chat</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDownload(item)}
                            aria-label={`Download ${item.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              hapticWarning()
                              onDeleteItem?.(item.id)
                            }}
                            aria-label={`Delete ${item.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
