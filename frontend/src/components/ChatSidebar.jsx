import { useMemo, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  Loader2,
  LogIn,
  MessageSquare,
  NotebookPen,
  Pencil,
  Search,
  Settings,
  SquarePen,
  Trash2,
  Wand2,
  X,
  Clock,
} from 'lucide-react'
import { hapticLight, hapticWarning } from '../services/nativeBridge'

function getDateBucket(timestamp) {
  if (!timestamp) return 'Older'
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000
  const startOf7Days = startOfToday - 7 * 24 * 60 * 60 * 1000
  if (timestamp >= startOfToday) return 'Today'
  if (timestamp >= startOfYesterday) return 'Yesterday'
  if (timestamp >= startOf7Days) return 'Previous 7 Days'
  return 'Older'
}

const BUCKET_ORDER = ['Today', 'Yesterday', 'Previous 7 Days', 'Older']

function buildSearchSnippet(messages, lowerQuery) {
  if (!lowerQuery || !Array.isArray(messages)) return ''
  for (const msg of messages) {
    const content = typeof msg?.content === 'string' ? msg.content : ''
    const idx = content.toLowerCase().indexOf(lowerQuery)
    if (idx === -1) continue
    const start = Math.max(0, idx - 22)
    const end = Math.min(content.length, idx + lowerQuery.length + 42)
    return `${start > 0 ? '…' : ''}${content
      .slice(start, end)
      .replace(/\s+/g, ' ')
      .trim()}${end < content.length ? '…' : ''}`
  }
  return ''
}

function getProfileLabel(user, nickname) {
  if (nickname?.trim()) return nickname.trim()
  const metaName = user?.user_metadata?.full_name || user?.user_metadata?.name || ''
  if (String(metaName).trim()) return String(metaName).trim()
  if (user?.email) return user.email.split('@')[0]
  return 'Settings'
}

export default function ChatSidebar({
  conversations,
  activeChatId,
  projects = [],
  activeProjectId = null,
  desktopOpen,
  mobileOpen,
  user,
  nickname,
  isSupabaseConfigured,
  isSyncingCloud,
  onCloseMobile,
  onSelectChat,
  onNewChat,
  onOpenTool,
  onOpenGlobalSearch,
  onOpenProjectsView,
  onOpenNewProject,
  onEditProject,
  onSelectProject,
  onRenameChat,
  onToggleArchiveChat,
  onExportChat,
  onDeleteChat,
  onOpenSettings,
  onOpenAuth,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [editingChatId, setEditingChatId] = useState(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [archivedExpanded, setArchivedExpanded] = useState(false)

  const lowerQuery = searchQuery.trim().toLowerCase()
  const activeProject = projects.find((p) => p.id === activeProjectId) || null

  const { groupedActive, activeCount, archivedChats } = useMemo(() => {
    const buckets = {
      Today: [],
      Yesterday: [],
      'Previous 7 Days': [],
      Older: [],
    }
    const archived = []
    let count = 0

    for (const chat of conversations) {
      if (activeProjectId && chat.projectId !== activeProjectId) continue
      const titleMatch = (chat.title || 'New Chat').toLowerCase().includes(lowerQuery)
      const snippet = lowerQuery && !titleMatch ? buildSearchSnippet(chat.messages, lowerQuery) : ''
      if (lowerQuery && !titleMatch && !snippet) continue

      const entry = { chat, snippet }
      if (chat.archived) {
        archived.push(entry)
      } else {
        buckets[getDateBucket(chat.updatedAt)].push(entry)
        count += 1
      }
    }

    return {
      groupedActive: BUCKET_ORDER.map((label) => ({ label, items: buckets[label] })).filter(
        (g) => g.items.length > 0,
      ),
      activeCount: count,
      archivedChats: archived,
    }
  }, [conversations, activeProjectId, lowerQuery])

  const startRename = (chat) => {
    setEditingChatId(chat.id)
    setRenameDraft(chat.title || 'New Chat')
  }

  const cancelRename = () => {
    setEditingChatId(null)
    setRenameDraft('')
  }

  const commitRename = (chatId) => {
    const cleaned = renameDraft.trim()
    if (cleaned) onRenameChat?.(chatId, cleaned.slice(0, 80))
    cancelRename()
  }

  const renderChatRow = ({ chat, snippet }) => {
    const isActive = chat.id === activeChatId
    const isEditing = editingChatId === chat.id

    if (isEditing) {
      return (
        <li
          key={chat.id}
          className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              commitRename(chat.id)
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              autoFocus
              maxLength={80}
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') cancelRename()
              }}
              aria-label="Rename conversation"
              className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
            />
            <button
              type="submit"
              aria-label="Save title"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={cancelRename}
              aria-label="Cancel rename"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        </li>
      )
    }

    return (
      <li key={chat.id} className="group relative">
        <button
          type="button"
          onClick={() => {
            hapticLight()
            onSelectChat(chat.id)
          }}
          className={`flex w-full flex-col rounded-xl px-3 py-2.5 text-left transition ${
            isActive
              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              : 'bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <span className="truncate text-[13.5px] font-normal leading-snug">
            {chat.title || 'New Chat'}
          </span>
          {snippet && (
            <span className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
              {snippet}
            </span>
          )}
        </button>

        <div
          className={`mt-0.5 flex items-center justify-end gap-0.5 pr-1 transition ${
            isActive
              ? 'opacity-100'
              : 'opacity-70 md:hidden md:group-hover:flex md:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              startRename(chat)
            }}
            title="Rename chat"
            aria-label={`Rename conversation ${chat.title || 'New Chat'}`}
            className="rounded-md p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Pencil className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onExportChat?.(chat.id, 'md')
            }}
            title="Export as Markdown"
            aria-label={`Export conversation ${chat.title || 'New Chat'}`}
            className="rounded-md p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Download className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onToggleArchiveChat?.(chat.id)
            }}
            title={chat.archived ? 'Unarchive chat' : 'Archive chat'}
            aria-label={
              chat.archived
                ? `Unarchive conversation ${chat.title || 'New Chat'}`
                : `Archive conversation ${chat.title || 'New Chat'}`
            }
            className="rounded-md p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {chat.archived ? (
              <ArchiveRestore className="h-3 w-3" />
            ) : (
              <Archive className="h-3 w-3" />
            )}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              hapticWarning()
              onDeleteChat(chat.id)
            }}
            title={`Delete "${chat.title || 'New Chat'}"`}
            aria-label={`Delete conversation ${chat.title || 'New Chat'}`}
            className="rounded-md p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </li>
    )
  }

  const profileLabel = getProfileLabel(user, nickname)
  const avatarLetter = profileLabel ? profileLabel[0].toUpperCase() : 'O'

  const sidebarContent = (
    <div className="flex h-full w-72 lg:w-[260px] max-w-full shrink-0 flex-col bg-[var(--bg-sidebar)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-[var(--text-primary)]">
      {/* ChatGPT-style top Search bar + New Chat compose icon */}
      <div className="flex shrink-0 items-center gap-2 px-3 pt-3 pb-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            strokeWidth={1.7}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search conversations and messages"
            className="h-10 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pr-8 pl-9 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear chat search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            hapticLight()
            onNewChat()
          }}
          title="New Chat"
          aria-label="Start new chat"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
        >
          <SquarePen className="h-[19px] w-[19px]" strokeWidth={1.7} />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable history & Projects shortcut */}
      <nav
        aria-label="Saved conversations"
        className="flex-1 overflow-y-auto px-2.5 pt-1 pb-4"
      >
        {/* Compact navigation shortcuts (Projects, Library, Space, Meetings, Skills, Scheduled) */}
        <div className="mb-3 space-y-0.5">
          {onOpenGlobalSearch && (
            <button
              type="button"
              onClick={() => {
                hapticLight()
                onOpenGlobalSearch()
              }}
              className="hidden lg:flex w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-[13px] text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <span className="flex items-center gap-2.5">
                <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                <span>Global Search</span>
              </span>
              <span className="font-mono text-[10px] opacity-60">Ctrl K</span>
            </button>
          )}
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => {
                hapticLight()
                onOpenProjectsView?.()
              }}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              <Folder className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.7} />
              <span className="truncate">Projects</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewProject}
              title="New Project"
              aria-label="Create new project"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <FolderPlus className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </div>
          {onOpenTool && (
            <div className="hidden lg:block space-y-0.5">
              {[
                { id: 'library', label: 'Library', Icon: FolderOpen },
                { id: 'space', label: 'Space', Icon: Layers },
                { id: 'meetings', label: 'Meetings', Icon: NotebookPen },
                { id: 'skills', label: 'Skills', Icon: Wand2 },
                { id: 'scheduled', label: 'Scheduled', Icon: Clock },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    hapticLight()
                    onOpenTool(id)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-[13.5px] font-normal text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  <Icon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.65} />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          )}

          {projects.slice(0, 4).map((proj) => {
            const isSelected = proj.id === activeProjectId
            return (
              <div key={proj.id} className="flex items-center gap-0.5 pl-4">
                <button
                  type="button"
                  onClick={() => onSelectProject?.(isSelected ? null : proj.id)}
                  className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                    isSelected
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" />
                  <span className="truncate">{proj.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditProject?.(proj)}
                  aria-label={`Edit ${proj.name}`}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              </div>
            )
          })}

          {activeProject && (
            <button
              type="button"
              onClick={() => onSelectProject?.(null)}
              className="ml-3 rounded-lg px-2.5 py-1 text-[11px] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              ← Show all chats
            </button>
          )}
        </div>

        {/* Cloud sync spinner row */}
        {user && isSyncingCloud && (
          <div className="mb-2 flex items-center gap-2 px-3 text-[11px] text-[var(--text-muted)]">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>Syncing chats…</span>
          </div>
        )}

        {/* Chronological date-grouped history */}
        {activeCount === 0 && archivedChats.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
            {lowerQuery ? `No matches for "${searchQuery}"` : 'No conversations yet'}
          </div>
        ) : (
          <>
            {groupedActive.map((group) => (
              <div key={group.label} className="mb-4 last:mb-0">
                <p className="px-3 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                  {group.label}
                </p>
                <ul className="space-y-0.5">
                  {group.items.map(renderChatRow)}
                </ul>
              </div>
            ))}

            {/* Collapsible Archived section */}
            {archivedChats.length > 0 && (
              <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
                <button
                  type="button"
                  onClick={() => setArchivedExpanded((prev) => !prev)}
                  className="mb-1 flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <span className="flex items-center gap-1.5">
                    {archivedExpanded || lowerQuery ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    <span>Archived</span>
                  </span>
                  <span className="font-mono text-[10px] opacity-70">
                    {archivedChats.length}
                  </span>
                </button>
                {(archivedExpanded || Boolean(lowerQuery)) && (
                  <ul className="space-y-0.5">
                    {archivedChats.map(renderChatRow)}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </nav>

      {/* Pinned bottom Profile / Settings row */}
      <div className="shrink-0 border-t border-[var(--border-hairline)] p-2.5">
        {user ? (
          <button
            type="button"
            onClick={() => {
              hapticLight()
              onCloseMobile?.()
              onOpenSettings?.()
            }}
            className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-[var(--bg-hover)]"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] text-xs font-semibold text-[var(--accent-pill-fg)]">
              {avatarLetter}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                {profileLabel}
              </p>
              <p className="truncate text-[11px] text-[var(--text-muted)]">
                {user.email}
              </p>
            </div>
            <Settings className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.6} />
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                hapticLight()
                onCloseMobile?.()
                onOpenSettings?.()
              }}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-[var(--bg-hover)]"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)]">
                {nickname ? avatarLetter : <MessageSquare className="h-3.5 w-3.5" />}
              </div>
              <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                {profileLabel}
              </span>
            </button>
            {isSupabaseConfigured && (
              <button
                type="button"
                onClick={onOpenAuth}
                title="Sign in"
                aria-label="Sign in to sync"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
              >
                <LogIn className="h-4 w-4" strokeWidth={1.7} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop collapsible sidebar (260px on lg:) */}
      <aside
        aria-hidden={!desktopOpen}
        className={`relative z-20 hidden h-full shrink-0 overflow-hidden border-[var(--border-hairline)] transition-[width] duration-200 ease-out md:block ${
          desktopOpen ? 'w-72 lg:w-[260px] border-r' : 'w-0 border-r-0'
        }`}
      >
        <div className={desktopOpen ? 'h-full w-72 lg:w-[260px]' : 'pointer-events-none h-full w-72 lg:w-[260px]'}>
          {sidebarContent}
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      <div
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 z-40 md:hidden ${
          mobileOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div
          onClick={onCloseMobile}
          className={`fixed inset-0 bg-[var(--bg-backdrop)] transition-opacity duration-200 ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <aside
          className={`fixed inset-y-0 left-0 z-50 h-full w-72 max-w-[85vw] border-r border-[var(--border-hairline)] transition-transform duration-200 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {sidebarContent}
        </aside>
      </div>
    </>
  )
}
