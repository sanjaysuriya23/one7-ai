import {
  AudioLines,
  Bookmark,
  Cpu,
  FileText,
  Folder,
  Globe,
  Pin,
  Search,
  Settings,
} from 'lucide-react'
import { hapticLight } from '../services/nativeBridge'

const TOOLS = [
  {
    id: 'projects',
    label: 'Projects',
    subtitle: 'Custom instructions & files',
    Icon: Folder,
    iconColor: '#D97706', // muted amber
  },
  {
    id: 'memory',
    label: 'Memory',
    subtitle: 'Manage saved facts',
    Icon: Bookmark,
    iconColor: '#7C3AED', // muted violet
  },
  {
    id: 'web',
    label: 'Web Search',
    subtitle: 'Live answers with sources',
    Icon: Globe,
    iconColor: '#0284C7', // muted sky
  },
  {
    id: 'voice',
    label: 'Voice Mode',
    subtitle: 'Speak naturally hands-free',
    Icon: AudioLines,
    iconColor: '#059669', // muted emerald
  },
  {
    id: 'documents',
    label: 'Documents',
    subtitle: 'Analyze PDF, DOCX & code',
    Icon: FileText,
    iconColor: '#E11D48', // muted coral
  },
  {
    id: 'models',
    label: 'Models',
    subtitle: 'Switch speed & reasoning',
    Icon: Cpu,
    iconColor: '#64748B', // muted slate
  },
  {
    id: 'search',
    label: 'Search',
    subtitle: 'Find chats & messages',
    Icon: Search,
    iconColor: '#0D9488', // muted teal
  },
  {
    id: 'settings',
    label: 'Settings',
    subtitle: 'Theme, account & profile',
    Icon: Settings,
    iconColor: '#71717A', // muted zinc
  },
]

export default function MoreView({
  pinnedTools = [],
  onTogglePin,
  onOpenTool,
  onOpenSearch,
}) {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="shrink-0 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              More
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Pin up to 2 tools to your bottom bar
            </p>
          </div>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)]">
            {pinnedTools.length}/2 pinned
          </span>
        </div>
      </header>

      {/* Scrollable 2-column tool grid */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
        <div className="mx-auto grid w-full max-w-2xl grid-cols-2 gap-3">
          {TOOLS.map((tool) => {
            const Icon = tool.Icon
            const isPinned = pinnedTools.includes(tool.id)
            const canPinMore = isPinned || pinnedTools.length < 2

            return (
              <div
                key={tool.id}
                className="relative flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 transition hover:bg-[var(--bg-elevated)]"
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
                        ? `Pin ${tool.label} to bottom bar`
                        : 'Maximum 2 pinned tools'
                  }
                  title={
                    isPinned
                      ? 'Pinned — tap to unpin'
                      : canPinMore
                        ? 'Pin to bottom bar'
                        : 'Unpin one tool to pin another'
                  }
                  className={`absolute top-2.5 right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-30 ${
                    isPinned
                      ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" strokeWidth={isPinned ? 2.2 : 1.6} />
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
                    className="h-6 w-6 shrink-0"
                    style={{ color: tool.iconColor }}
                    strokeWidth={1.75}
                  />
                  <span className="mt-3.5 text-sm font-semibold text-[var(--text-primary)]">
                    {tool.label}
                  </span>
                  <span className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                    {tool.subtitle}
                  </span>
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Fixed Search Bar above Bottom Nav */}
      <div className="shrink-0 px-4 pt-2 pb-3">
        <button
          type="button"
          onClick={() => {
            hapticLight()
            onOpenSearch?.()
          }}
          className="mx-auto flex h-12 w-full max-w-2xl items-center gap-2.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-left text-sm text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <Search className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>Search chats and messages…</span>
        </button>
      </div>
    </div>
  )
}
