import { useMemo, useState } from 'react'
import {
  ChevronLeft,
  FileText,
  Folder,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  NotebookPen,
  Search,
  X,
} from 'lucide-react'
import { hapticLight } from '../services/nativeBridge'

const FILTER_PILLS = [
  { id: 'all', label: 'All' },
  { id: 'chats', label: 'Chats' },
  { id: 'projects', label: 'Projects' },
  { id: 'library', label: 'Library' },
  { id: 'space', label: 'Space' },
]

function buildTextSnippet(rawText, lowerQuery) {
  if (!lowerQuery || typeof rawText !== 'string') return ''
  const idx = rawText.toLowerCase().indexOf(lowerQuery)
  if (idx === -1) return ''
  const start = Math.max(0, idx - 28)
  const end = Math.min(rawText.length, idx + lowerQuery.length + 56)
  return `${start > 0 ? '…' : ''}${rawText
    .slice(start, end)
    .replace(/\s+/g, ' ')
    .trim()}${end < rawText.length ? '…' : ''}`
}

function buildChatSnippet(messages, lowerQuery) {
  if (!lowerQuery || !Array.isArray(messages)) return ''
  for (const msg of messages) {
    const content = typeof msg?.content === 'string' ? msg.content : ''
    const snippet = buildTextSnippet(content, lowerQuery)
    if (snippet) return snippet
  }
  return ''
}

export default function SearchView({
  conversations = [],
  projects = [],
  libraryItems = [],
  spaceArtifacts = [],
  onBack,
  onSelectChat,
  onSelectProject,
  onSelectLibraryItem,
  onSelectSpaceArtifact,
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const lowerQuery = query.trim().toLowerCase()

  const results = useMemo(() => {
    const ranked = []

    const pushResult = (entry) => {
      ranked.push(entry)
    }

    // 1. Conversations (titles + message bodies)
    if (filter === 'all' || filter === 'chats') {
      for (const chat of conversations) {
        const title = chat.title || 'New Chat'
        if (!lowerQuery) {
          pushResult({
            key: `chat-${chat.id}`,
            kind: 'chats',
            title,
            subtitle: '',
            score: 10,
            payload: chat,
          })
          continue
        }
        const titleHit = title.toLowerCase().includes(lowerQuery)
        const snippet = buildChatSnippet(chat.messages, lowerQuery)
        if (titleHit || snippet) {
          pushResult({
            key: `chat-${chat.id}`,
            kind: 'chats',
            title,
            subtitle: snippet,
            score: titleHit ? 100 : 60,
            payload: chat,
          })
        }
      }
    }

    // 2. Projects (name, description, instructions, files)
    if (filter === 'all' || filter === 'projects') {
      for (const project of projects) {
        const name = project.name || 'Untitled Project'
        if (!lowerQuery) {
          pushResult({
            key: `proj-${project.id}`,
            kind: 'projects',
            title: name,
            subtitle: project.description || 'Project',
            score: 9,
            payload: project,
          })
          continue
        }
        const nameHit = name.toLowerCase().includes(lowerQuery)
        const instrHit = buildTextSnippet(project.instructions || '', lowerQuery)
        const descHit = buildTextSnippet(project.description || '', lowerQuery)
        const fileHit = Array.isArray(project.files)
          ? project.files.find((f) =>
              String(f?.name || '').toLowerCase().includes(lowerQuery),
            )
          : null
        if (nameHit || instrHit || descHit || fileHit) {
          pushResult({
            key: `proj-${project.id}`,
            kind: 'projects',
            title: name,
            subtitle:
              descHit || instrHit || (fileHit ? `File: ${fileHit.name}` : 'Project'),
            score: nameHit ? 95 : 55,
            payload: project,
          })
        }
      }
    }

    // 3. Library items (filenames, prompts, flashcard Q&A, extracted text)
    if (filter === 'all' || filter === 'library') {
      for (const item of libraryItems) {
        const name = item.name || 'Library Item'
        if (!lowerQuery) {
          pushResult({
            key: `lib-${item.id}`,
            kind: 'library',
            title: name,
            subtitle:
              item.kind === 'flashcards'
                ? `${item.cards?.length || 0} flashcards`
                : item.kind === 'meeting'
                  ? item.report?.summary || 'Meeting report'
                  : item.kind === 'image'
                    ? item.prompt || 'Generated image'
                    : 'File',
            score: 8,
            payload: item,
          })
          continue
        }
        const nameHit = name.toLowerCase().includes(lowerQuery)
        const promptHit = buildTextSnippet(item.prompt || '', lowerQuery)
        const textHit = buildTextSnippet(item.text || '', lowerQuery)
        const meetingHit =
          item.kind === 'meeting'
            ? buildTextSnippet(
                [
                  item.report?.summary || '',
                  ...(item.report?.keyDecisions || []),
                  ...(item.report?.actionItems || []).map((a) => `${a.task} ${a.owner}`),
                  item.transcript || '',
                ].join(' '),
                lowerQuery,
              )
            : ''
        const cardHit = Array.isArray(item.cards)
          ? item.cards.find(
              (c) =>
                String(c?.q || '').toLowerCase().includes(lowerQuery) ||
                String(c?.a || '').toLowerCase().includes(lowerQuery),
            )
          : null
        if (nameHit || promptHit || textHit || meetingHit || cardHit) {
          pushResult({
            key: `lib-${item.id}`,
            kind: 'library',
            title: name,
            subtitle:
              meetingHit ||
              promptHit ||
              textHit ||
              (cardHit ? cardHit.q : item.kind),
            score: nameHit ? 90 : 50,
            payload: item,
          })
        }
      }
    }

    // 4. Space artifacts
    if (filter === 'all' || filter === 'space') {
      for (const artifact of spaceArtifacts) {
        const title = artifact.title || 'Space Artifact'
        if (!lowerQuery) {
          pushResult({
            key: `space-${artifact.id}`,
            kind: 'space',
            title,
            subtitle: `${artifact.type || 'page'} · Space`,
            score: 7,
            payload: artifact,
          })
          continue
        }
        const titleHit = title.toLowerCase().includes(lowerQuery)
        const typeHit = String(artifact.type || '').toLowerCase().includes(lowerQuery)
        const htmlHit = buildTextSnippet(
          String(artifact.html || '').replace(/<[^>]+>/g, ' '),
          lowerQuery,
        )
        if (titleHit || typeHit || htmlHit) {
          pushResult({
            key: `space-${artifact.id}`,
            kind: 'space',
            title,
            subtitle: htmlHit || `${artifact.type || 'page'} · Space`,
            score: titleHit ? 85 : 45,
            payload: artifact,
          })
        }
      }
    }

    if (lowerQuery) {
      ranked.sort((a, b) => b.score - a.score)
    }
    return ranked.slice(0, 60)
  }, [conversations, projects, libraryItems, spaceArtifacts, filter, lowerQuery])

  const handleSelect = (entry) => {
    hapticLight()
    if (entry.kind === 'chats') onSelectChat?.(entry.payload.id)
    else if (entry.kind === 'projects') onSelectProject?.(entry.payload)
    else if (entry.kind === 'library') onSelectLibraryItem?.(entry.payload)
    else if (entry.kind === 'space') onSelectSpaceArtifact?.(entry.payload)
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Search Header */}
      <header className="shrink-0 border-b border-[var(--border-hairline)] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5">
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
              placeholder="Search chats, projects, files, Space…"
              aria-label="Search everything"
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

        {/* Clean horizontal filter pills */}
        <div className="mx-auto mt-2.5 flex w-full max-w-3xl items-center gap-1.5 overflow-x-auto pb-0.5">
          {FILTER_PILLS.map((pill) => {
            const active = filter === pill.id
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  hapticLight()
                  setFilter(pill.id)
                }}
                className={`h-7.5 shrink-0 rounded-full px-3 text-xs font-medium transition ${
                  active
                    ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {pill.label}
              </button>
            )
          })}
        </div>
      </header>

      {/* Results list */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        <div className="mx-auto w-full max-w-3xl">
          {!lowerQuery && (
            <p className="px-2 pb-2 text-[11px] font-medium tracking-wider text-[var(--text-muted)] uppercase">
              {filter === 'all' ? 'Recent across ONE7 AI' : `Recent ${filter}`}
            </p>
          )}

          {results.length === 0 ? (
            <div className="py-14 text-center text-sm text-[var(--text-muted)]">
              {query ? `No results match "${query}"` : 'Nothing here yet'}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {results.map((entry) => {
                const Icon =
                  entry.kind === 'projects'
                    ? Folder
                    : entry.kind === 'space'
                      ? Layers
                      : entry.kind === 'library'
                        ? entry.payload?.kind === 'image'
                          ? ImageIcon
                          : entry.payload?.kind === 'meeting'
                            ? NotebookPen
                            : FileText
                        : MessageSquare
                return (
                  <li key={entry.key}>
                    <button
                      type="button"
                      onClick={() => handleSelect(entry)}
                      className="flex w-full items-start gap-3 px-2 py-3.5 text-left transition hover:bg-[var(--bg-hover)]"
                    >
                      <Icon
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]"
                        strokeWidth={1.6}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {entry.title}
                          </p>
                          {filter === 'all' && (
                            <span className="shrink-0 text-[10px] font-medium text-[var(--text-muted)] capitalize">
                              {entry.kind}
                            </span>
                          )}
                        </div>
                        {entry.subtitle && (
                          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                            {entry.subtitle}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
