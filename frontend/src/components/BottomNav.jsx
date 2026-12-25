import {
  AudioLines,
  Bookmark,
  BookOpen,
  Clock,
  Cpu,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Microscope,
  NotebookPen,
  Search,
  Settings,
  Wand2,
} from 'lucide-react'
import { hapticLight } from '../services/nativeBridge'

const TOOL_TAB_META = {
  projects: { label: 'Projects', Icon: Folder },
  library: { label: 'Library', Icon: FolderOpen },
  space: { label: 'Space', Icon: Layers },
  meetings: { label: 'Meetings', Icon: NotebookPen },
  skills: { label: 'Skills', Icon: Wand2 },
  deep_research: { label: 'Research', Icon: Microscope },
  study: { label: 'Study', Icon: BookOpen },
  images: { label: 'Images', Icon: ImageIcon },
  scheduled: { label: 'Scheduled', Icon: Clock },
  memory: { label: 'Memory', Icon: Bookmark },
  web: { label: 'Web', Icon: Globe },
  voice: { label: 'Voice', Icon: AudioLines },
  documents: { label: 'Files', Icon: FileText },
  models: { label: 'Models', Icon: Cpu },
  search: { label: 'Search', Icon: Search },
  settings: { label: 'Settings', Icon: Settings },
}

export default function BottomNav({
  activeView,
  hasActiveChat,
  pinnedTools = [],
  onSelectHome,
  onSelectDot,
  onSelectTool,
  onSelectMore,
}) {
  const safePinned = pinnedTools
    .filter((id) => Object.hasOwn(TOOL_TAB_META, id))
    .slice(0, 2)

  return (
    <nav
      aria-label="Primary navigation"
      className="shrink-0 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto flex h-14 max-w-md items-center justify-around px-3">
        {/* Home */}
        <button
          type="button"
          onClick={() => {
            hapticLight()
            onSelectHome?.()
          }}
          aria-label="Home"
          aria-current={activeView === 'home' ? 'page' : undefined}
          className={`flex h-11 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 transition ${
            activeView === 'home'
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Home className="h-[21px] w-[21px]" strokeWidth={activeView === 'home' ? 2 : 1.6} />
          <span className="text-[10px] font-medium">Home</span>
        </button>

        {/* Dot (active or new chat) */}
        <button
          type="button"
          onClick={() => {
            hapticLight()
            onSelectDot?.()
          }}
          aria-label={hasActiveChat ? 'Return to active chat' : 'Open chat'}
          aria-current={activeView === 'chat' ? 'page' : undefined}
          className="flex h-11 min-w-[56px] items-center justify-center rounded-xl transition hover:bg-[var(--bg-hover)] active:scale-95"
        >
          <span
            aria-hidden="true"
            className={`block rounded-full transition-all ${
              hasActiveChat
                ? 'h-3.5 w-3.5 bg-[var(--text-primary)] ring-4 ring-[var(--border-strong)]'
                : 'h-3 w-3 bg-[var(--text-primary)]'
            }`}
          />
        </button>

        {/* Up to 2 user-pinned tool tabs from More */}
        {safePinned.map((toolId) => {
          const meta = TOOL_TAB_META[toolId]
          const Icon = meta.Icon
          const isCurrent =
            (toolId === 'projects' && activeView === 'projects') ||
            (toolId === 'library' && activeView === 'library') ||
            (toolId === 'space' && activeView === 'space') ||
            (toolId === 'meetings' && activeView === 'meetings') ||
            (toolId === 'skills' && activeView === 'skills') ||
            (toolId === 'scheduled' && activeView === 'scheduled') ||
            (toolId === 'search' && activeView === 'search')
          return (
            <button
              key={toolId}
              type="button"
              onClick={() => {
                hapticLight()
                onSelectTool?.(toolId)
              }}
              aria-label={meta.label}
              aria-current={isCurrent ? 'page' : undefined}
              className={`flex h-11 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 transition ${
                isCurrent
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-[20px] w-[20px]" strokeWidth={isCurrent ? 2 : 1.6} />
              <span className="max-w-[56px] truncate text-[10px] font-medium">
                {meta.label}
              </span>
            </button>
          )
        })}

        {/* More */}
        <button
          type="button"
          onClick={() => {
            hapticLight()
            onSelectMore?.()
          }}
          aria-label="More"
          aria-current={activeView === 'more' ? 'page' : undefined}
          className={`flex h-11 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 transition ${
            activeView === 'more'
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <LayoutGrid className="h-[20px] w-[20px]" strokeWidth={activeView === 'more' ? 2 : 1.6} />
          <span className="text-[10px] font-medium">More</span>
        </button>
      </div>
    </nav>
  )
}
