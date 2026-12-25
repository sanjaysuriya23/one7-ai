import {
  AudioLines,
  Bookmark,
  BookOpen,
  Clock,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Microscope,
  NotebookPen,
  Pin,
  Search,
  Settings,
  Wand2,
} from 'lucide-react'
import { hapticLight } from '../services/nativeBridge'

const TOOLS = [
  { id: 'projects', label: 'Projects', subtitle: 'Instructions & files', Icon: Folder },
  { id: 'library', label: 'Library', subtitle: 'Files, images & decks', Icon: FolderOpen },
  { id: 'space', label: 'Space', subtitle: 'Saved HTML & charts', Icon: Layers },
  { id: 'meetings', label: 'Meetings', subtitle: 'Record & summarize', Icon: NotebookPen },
  { id: 'skills', label: 'Skills', subtitle: 'Reusable prompt modes', Icon: Wand2 },
  { id: 'deep_research', label: 'Deep Research', subtitle: 'Multi-source reports', Icon: Microscope },
  { id: 'study', label: 'Study Mode', subtitle: 'Socratic tutor & quiz', Icon: BookOpen },
  { id: 'images', label: 'Images', subtitle: 'Create AI images', Icon: ImageIcon },
  { id: 'scheduled', label: 'Scheduled', subtitle: 'Daily prompt reminders', Icon: Clock },
  { id: 'memory', label: 'Memory', subtitle: 'Saved facts', Icon: Bookmark },
  { id: 'voice', label: 'Voice Mode', subtitle: 'Hands-free chat', Icon: AudioLines },
  { id: 'search', label: 'Search', subtitle: 'Chats, files & Space', Icon: Search },
  { id: 'settings', label: 'Settings', subtitle: 'App preferences', Icon: Settings },
]

export default function MoreView({
  pinnedTools = [],
  onTogglePin,
  onOpenTool,
  onOpenSearch,
}) {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="shrink-0 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-4">
        <div className="mx-auto flex w-full max-w-2xl items-baseline justify-between">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            More
          </h1>
          {pinnedTools.length > 0 && (
            <span className="text-xs text-[var(--text-muted)]">
              {pinnedTools.length}/2 pinned
            </span>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">
        <div className="mx-auto grid w-full max-w-2xl grid-cols-2 gap-3">
          {TOOLS.map((tool) => {
            const Icon = tool.Icon
            const isPinned = pinnedTools.includes(tool.id)
            const canPinMore = isPinned || pinnedTools.length < 2

            return (
              <div
                key={tool.id}
                className="relative flex flex-col justify-between rounded-2xl bg-[var(--bg-surface)] p-4.5 transition hover:bg-[var(--bg-elevated)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    hapticLight()
                    onTogglePin?.(tool.id)
                  }}
                  disabled={!canPinMore}
                  aria-label={
                    isPinned
                      ? `Unpin ${tool.label}`
                      : canPinMore
                        ? `Pin ${tool.label}`
                        : 'Maximum 2 pinned tools'
                  }
                  className={`absolute top-3 right-3 inline-flex h-7 w-7 items-center justify-center rounded-full transition disabled:opacity-20 ${
                    isPinned
                      ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                      : 'text-[var(--text-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" strokeWidth={1.7} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    hapticLight()
                    onOpenTool?.(tool.id)
                  }}
                  className="flex flex-1 flex-col items-start text-left"
                >
                  <Icon
                    className="h-5.5 w-5.5 shrink-0 text-[var(--text-primary)] opacity-85"
                    strokeWidth={1.6}
                  />
                  <span className="mt-4 text-[14.5px] font-medium text-[var(--text-primary)]">
                    {tool.label}
                  </span>
                  <span className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {tool.subtitle}
                  </span>
                </button>
              </div>
            )
          })}
        </div>
      </div>

      <div className="shrink-0 px-4 pt-1 pb-3">
        <button
          type="button"
          onClick={() => {
            hapticLight()
            onOpenSearch?.()
          }}
          className="mx-auto flex h-11 w-full max-w-2xl items-center gap-2.5 rounded-full bg-[var(--bg-surface)] px-4 text-left text-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <Search className="h-4 w-4 shrink-0" strokeWidth={1.7} />
          <span>Search chats</span>
        </button>
      </div>
    </div>
  )
}
