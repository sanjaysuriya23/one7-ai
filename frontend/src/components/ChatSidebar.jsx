import { useMemo, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  Folder,
  FolderPlus,
  Loader2,
  LogIn,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { hapticWarning } from '../services/nativeBridge'

function formatRelativeTime(timestamp) {
  if (!timestamp) return ''
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSeconds < 60) return 'Just now'
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes}m`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d`
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

function buildSearchSnippet(messages, lowerQuery) {
  if (!lowerQuery || !Array.isArray(messages)) return ''
  for (const msg of messages) {
    const content = typeof msg?.content === 'string' ? msg.content : ''
    const idx = content.toLowerCase().indexOf(lowerQuery)
    if (idx === -1) continue
    const start = Math.max(0, idx - 22)
    const end = Math.min(content.length, idx + lowerQuery.length + 42)
    const prefix = start > 0 ? '…' : ''
    const suffix = end < content.length ? '…' : ''
    return `${prefix}${content.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`
  }
  return ''
}

export default function ChatSidebar({
  conversations,
  activeChatId,
  projects = [],
  activeProjectId = null,
  desktopOpen,
  mobileOpen,
  user,
  isSupabaseConfigured,
  isSyncingCloud,
  onCloseMobile,
  onSelectChat,
  onNewChat,
  onNewChatInProject,
  onSelectProject,
  onOpenNewProject,
  onEditProject,
  onRenameChat,
  onToggleArchiveChat,
  onExportChat,
  onDeleteChat,
  onOpenAuth,
  onSignOut,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [editingChatId, setEditingChatId] = useState(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [archivedExpanded, setArchivedExpanded] = useState(false)
  const [projectsExpanded, setProjectsExpanded] = useState(true)

  const lowerQuery = searchQuery.trim().toLowerCase()
  const activeProject = projects.find((p) => p.id === activeProjectId) || null

  const { activeChats, archivedChats } = useMemo(() => {
    const active = []
    const archived = []

    for (const chat of conversations) {
      if (activeProjectId && chat.projectId !== activeProjectId) continue
      const titleMatch = (chat.title || 'New Chat').toLowerCase().includes(lowerQuery)
      const snippet = lowerQuery && !titleMatch ? buildSearchSnippet(chat.messages, lowerQuery) : ''
      if (lowerQuery && !titleMatch && !snippet) continue

      const entry = { chat, snippet }
      if (chat.archived) archived.push(entry)
      else active.push(entry)
    }

    return { activeChats: active, archivedChats: archived }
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
    if (cleaned) {
      onRenameChat?.(chatId, cleaned.slice(0, 80))
    }
    cancelRename()
  }

  const renderChatRow = ({ chat, snippet }) => {
    const isActive = chat.id === activeChatId
    const isEditing = editingChatId === chat.id

    if (isEditing) {
      return (
        <li
          key={chat.id}
          className="rounded-xl border border-white/25 bg-[#141414] p-2"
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
              className="h-8 min-w-0 flex-1 rounded-lg border border-white/[0.16] bg-black px-2.5 text-xs text-white outline-none focus:border-white/55"
            />
            <button
              type="submit"
              aria-label="Save title"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-black transition hover:bg-white/85"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={cancelRename}
              aria-label="Cancel rename"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/60 transition hover:bg-white/[0.1] hover:text-white"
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
          onClick={() => onSelectChat(chat.id)}
          className={`relative flex w-full flex-col rounded-xl border px-3 py-2.5 text-left transition ${
            isActive
              ? 'border-white/[0.16] bg-[#141414] text-white'
              : 'border-transparent bg-transparent text-white/65 hover:bg-white/[0.05] hover:text-white'
          }`}
        >
          {isActive && (
            <span
              aria-hidden="true"
              className="absolute top-2 bottom-2 left-0 w-0.5 rounded-r-full bg-white"
            />
          )}

          <div className="flex w-full items-center gap-2.5">
            <MessageSquare
              className={`h-3.5 w-3.5 shrink-0 transition ${
                isActive
                  ? 'text-white'
                  : 'text-white/35 group-hover:text-white/65'
              }`}
            />
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <p className="truncate text-[13px] font-medium leading-snug">
                {chat.title || 'New Chat'}
              </p>
              <span className="shrink-0 text-[10px] text-white/35">
                {formatRelativeTime(chat.updatedAt)}
              </span>
            </div>
          </div>

          {snippet && (
            <p className="mt-1 truncate pl-6 text-[11px] text-white/45">
              {snippet}
            </p>
          )}
        </button>

        {/* Quick chat management actions (visible on active, hover, or focus) */}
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
            className="rounded-md p-1.5 text-white/45 transition hover:bg-white/[0.1] hover:text-white"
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
            className="rounded-md p-1.5 text-white/45 transition hover:bg-white/[0.1] hover:text-white"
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
            className="rounded-md p-1.5 text-white/45 transition hover:bg-white/[0.1] hover:text-white"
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
            className="rounded-md p-1.5 text-white/45 transition hover:bg-white/[0.12] hover:text-white"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </li>
    )
  }

  const sidebarContent = (
    <div className="flex h-full w-72 max-w-full shrink-0 flex-col bg-[#0A0A0A] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Minimal sidebar header */}
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="ONE7 AI"
            className="block h-7 w-7 rounded-lg object-cover ring-1 ring-white/[0.14]"
          />
          <span className="text-sm font-semibold tracking-[0.12em] text-white">
            ONE7 <span className="text-white/55">AI</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/60 transition hover:bg-white/[0.08] hover:text-white md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* New Chat button */}
      <div className="shrink-0 px-3 pt-1 pb-2.5">
        <button
          type="button"
          onClick={onNewChat}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white px-3 text-xs font-semibold tracking-wide text-black transition hover:bg-white/85 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Full-text Search Bar */}
      <div className="shrink-0 px-3 pb-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats…"
            aria-label="Search conversations and messages"
            className="h-9 w-full rounded-xl border border-white/[0.12] bg-[#141414] pr-8 pl-8 text-xs text-white placeholder-white/35 outline-none transition focus:border-white/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear chat search"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-white/45 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Projects section */}
      <div className="shrink-0 border-b border-white/[0.08] px-3 pb-2.5">
        <div className="mb-1.5 flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => setProjectsExpanded((prev) => !prev)}
            className="flex items-center gap-1 text-[10px] font-semibold tracking-[0.14em] text-white/45 uppercase transition hover:text-white/80"
          >
            {projectsExpanded ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
            <span>Projects</span>
            {projects.length > 0 && (
              <span className="ml-1 font-mono text-[10px] text-white/35">
                {projects.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenNewProject}
            title="New Project"
            aria-label="Create new project"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-white/55 transition hover:bg-white/[0.08] hover:text-white"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>

        {projectsExpanded && (
          <div className="space-y-1">
            {activeProject && (
              <button
                type="button"
                onClick={() => onSelectProject?.(null)}
                className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-[11px] text-white/55 transition hover:bg-white/[0.05] hover:text-white"
              >
                <span>← All Chats</span>
              </button>
            )}

            {projects.length === 0 ? (
              <button
                type="button"
                onClick={onOpenNewProject}
                className="flex w-full items-center gap-2 rounded-xl border border-dashed border-white/[0.12] px-2.5 py-2 text-[11px] text-white/45 transition hover:border-white/30 hover:text-white/80"
              >
                <Plus className="h-3 w-3" />
                <span>New Project</span>
              </button>
            ) : (
              <ul className="max-h-36 space-y-0.5 overflow-y-auto pr-0.5">
                {projects.map((proj) => {
                  const isSelected = proj.id === activeProjectId
                  const count = conversations.filter((c) => c.projectId === proj.id).length
                  return (
                    <li key={proj.id} className="group flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectProject?.(isSelected ? null : proj.id)}
                        className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition ${
                          isSelected
                            ? 'border-white/20 bg-[#141414] text-white'
                            : 'border-transparent text-white/65 hover:bg-white/[0.05] hover:text-white'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Folder
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isSelected ? 'text-white' : 'text-white/45'
                            }`}
                          />
                          <span className="truncate">{proj.name}</span>
                        </span>
                        {count > 0 && (
                          <span className="shrink-0 font-mono text-[10px] text-white/35">
                            {count}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditProject?.(proj)}
                        title={`Edit ${proj.name}`}
                        aria-label={`Edit project ${proj.name}`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white/40 transition hover:bg-white/[0.08] hover:text-white"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}

            {activeProject && (
              <button
                type="button"
                onClick={() => onNewChatInProject?.(activeProject.id)}
                className="mt-1 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.16] bg-[#141414] px-2 text-[11px] font-medium text-white transition hover:border-white hover:bg-white hover:text-black"
              >
                <Plus className="h-3 w-3" />
                <span className="truncate">New Chat in {activeProject.name}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* History label */}
      <div className="flex items-center justify-between px-4 pt-2.5 pb-2">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[10px] font-semibold tracking-[0.14em] text-white/40 uppercase">
            {activeProject ? activeProject.name : 'Chats'}
          </span>
          {user && isSyncingCloud && (
            <Loader2 className="h-3 w-3 animate-spin text-white/70" />
          )}
        </div>
        {activeChats.length > 0 && (
          <span className="font-mono text-[10px] text-white/35">
            {activeChats.length}
          </span>
        )}
      </div>

      {/* Conversation list */}
      <nav
        aria-label="Saved conversations"
        className="flex-1 overflow-y-auto px-2.5 pb-4"
      >
        {activeChats.length === 0 && archivedChats.length === 0 ? (
          <div className="mx-2 mt-4 text-center">
            <p className="text-xs text-white/45">
              {lowerQuery ? `No matches for "${searchQuery}"` : 'No conversations yet'}
            </p>
          </div>
        ) : (
          <>
            {activeChats.length > 0 && (
              <ul className="space-y-1">
                {activeChats.map(renderChatRow)}
              </ul>
            )}

            {/* Collapsible Archived section */}
            {archivedChats.length > 0 && (
              <div className="mt-4 border-t border-white/[0.08] pt-3">
                <button
                  type="button"
                  onClick={() => setArchivedExpanded((prev) => !prev)}
                  className="mb-1.5 flex w-full items-center justify-between rounded-lg px-2 py-1 text-[10px] font-semibold tracking-[0.14em] text-white/45 uppercase transition hover:bg-white/[0.04] hover:text-white/75"
                >
                  <span className="flex items-center gap-1.5">
                    {archivedExpanded || lowerQuery ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                    <span>Archived</span>
                  </span>
                  <span className="font-mono text-[10px] text-white/35">
                    {archivedChats.length}
                  </span>
                </button>
                {(archivedExpanded || Boolean(lowerQuery)) && (
                  <ul className="space-y-1">
                    {archivedChats.map(renderChatRow)}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </nav>

      {/* Account / Sync footer */}
      <div className="shrink-0 border-t border-white/[0.1] p-3">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#141414] px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-black">
                <Cloud className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <p
                  title={user.email}
                  className="truncate text-[11px] font-medium text-white"
                >
                  {user.email}
                </p>
                <p className="text-[10px] text-white/55">Synced</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/55 transition hover:bg-white/[0.1] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : isSupabaseConfigured ? (
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-[#141414] px-3 text-xs font-medium text-white transition hover:border-white/35 hover:bg-white/[0.1] active:scale-[0.98]"
          >
            <LogIn className="h-3.5 w-3.5 text-white" />
            <span>Sign in to sync</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 px-1.5 text-[11px] text-white/45">
            <CloudOff className="h-3.5 w-3.5 shrink-0 text-white/35" />
            <span>Saved locally</span>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        aria-hidden={!desktopOpen}
        className={`relative z-20 hidden h-full shrink-0 overflow-hidden border-white/[0.12] transition-[width] duration-250 ease-out md:block ${
          desktopOpen ? 'w-72 border-r' : 'w-0 border-r-0'
        }`}
      >
        <div className={desktopOpen ? 'h-full w-72' : 'pointer-events-none h-full w-72'}>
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
          className={`fixed inset-0 bg-black/80 backdrop-blur-xs transition-opacity duration-200 ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <aside
          className={`fixed inset-y-0 left-0 z-50 h-full w-72 max-w-[85vw] border-r border-white/[0.14] shadow-[16px_0_48px_-12px_rgba(0,0,0,0.9)] transition-transform duration-250 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {sidebarContent}
        </aside>
      </div>
    </>
  )
}
