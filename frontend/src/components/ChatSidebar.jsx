import {
  Cloud,
  CloudOff,
  Flame,
  Loader2,
  LogIn,
  LogOut,
  MessageSquare,
  Plus,
  Trash2,
  X,
} from 'lucide-react'

function formatRelativeTime(timestamp) {
  if (!timestamp) return ''
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSeconds < 60) return 'Just now'
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

export default function ChatSidebar({
  conversations,
  activeChatId,
  desktopOpen,
  mobileOpen,
  user,
  isSupabaseConfigured,
  isSyncingCloud,
  onCloseMobile,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onOpenAuth,
  onSignOut,
}) {
  const sidebarContent = (
    <div className="flex h-full w-72 max-w-full shrink-0 flex-col bg-[#070707] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Sidebar header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.08] px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-500/30 bg-gradient-to-br from-red-600/25 to-red-950/60 shadow-[0_0_18px_-4px_rgba(220,38,38,0.5)]">
            <Flame className="h-4 w-4 text-red-500" />
          </div>
          <span className="text-sm font-semibold tracking-[0.14em] text-white">
            ONE7 <span className="text-red-500">AI</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition hover:border-red-500/40 hover:text-white md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* New Chat button */}
      <div className="shrink-0 p-3">
        <button
          type="button"
          onClick={onNewChat}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-gradient-to-r from-red-600/18 to-red-950/35 px-3 text-xs font-semibold tracking-wide text-zinc-100 shadow-[0_6px_20px_-10px_rgba(220,38,38,0.55)] transition hover:border-red-500/55 hover:from-red-600/28 hover:to-red-900/45 hover:text-white active:scale-[0.98]"
        >
          <Plus className="h-4 w-4 text-red-400" />
          <span>New Chat</span>
        </button>
      </div>

      {/* History label */}
      <div className="flex items-center justify-between px-4 pt-1 pb-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold tracking-[0.14em] text-zinc-500 uppercase">
            History
          </span>
          {user && isSyncingCloud && (
            <Loader2 className="h-3 w-3 animate-spin text-red-400" />
          )}
        </div>
        {conversations.length > 0 && (
          <span className="font-mono text-[10px] text-zinc-600">
            {conversations.length}
          </span>
        )}
      </div>

      <nav
        aria-label="Saved conversations"
        className="flex-1 overflow-y-auto px-2.5 pb-4"
      >
        {conversations.length === 0 ? (
          <div className="mx-1.5 mt-2 rounded-xl border border-dashed border-white/[0.08] bg-white/[0.015] px-4 py-6 text-center">
            <MessageSquare className="mx-auto mb-2 h-5 w-5 text-zinc-600" />
            <p className="text-xs font-medium text-zinc-400">No saved chats yet</p>
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-600">
              Start a conversation and it will appear here automatically.
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {conversations.map((chat) => {
              const isActive = chat.id === activeChatId
              return (
                <li key={chat.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => onSelectChat(chat.id)}
                    className={`relative flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 pr-9 text-left transition ${
                      isActive
                        ? 'border-red-500/35 bg-red-600/[0.12] text-white shadow-[0_6px_22px_-14px_rgba(220,38,38,0.65)]'
                        : 'border-transparent bg-transparent text-zinc-300 hover:border-white/[0.07] hover:bg-white/[0.04] hover:text-zinc-100'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 bottom-2 left-0 w-0.5 rounded-r-full bg-red-500"
                      />
                    )}

                    <MessageSquare
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 transition ${
                        isActive
                          ? 'text-red-400'
                          : 'text-zinc-500 group-hover:text-zinc-400'
                      }`}
                    />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium leading-snug">
                        {chat.title || 'New Chat'}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-zinc-500">
                        <span>{formatRelativeTime(chat.updatedAt)}</span>
                        <span className="text-zinc-700">•</span>
                        <span>
                          {chat.messages.length}{' '}
                          {chat.messages.length === 1 ? 'msg' : 'msgs'}
                        </span>
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDeleteChat(chat.id)
                    }}
                    title={`Delete "${chat.title || 'New Chat'}"`}
                    aria-label={`Delete conversation ${chat.title || 'New Chat'}`}
                    className={`absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg p-1.5 text-zinc-500 transition hover:bg-red-600/20 hover:text-red-300 focus:opacity-100 ${
                      isActive
                        ? 'opacity-80 md:opacity-70 md:group-hover:opacity-100'
                        : 'opacity-65 md:opacity-0 md:group-hover:opacity-100'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </nav>

      {/* Account / Sync footer */}
      <div className="shrink-0 border-t border-white/[0.08] bg-[#060606] p-3">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-red-500/30 bg-red-600/15">
                <Cloud className="h-3.5 w-3.5 text-red-400" />
              </div>
              <div className="min-w-0">
                <p
                  title={user.email}
                  className="truncate text-[11px] font-medium text-zinc-200"
                >
                  {user.email}
                </p>
                <p className="text-[10px] text-emerald-400/90">Cloud sync on</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition hover:border-red-500/40 hover:bg-red-600/15 hover:text-red-200"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : isSupabaseConfigured ? (
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 transition hover:border-red-500/40 hover:bg-red-600/10 hover:text-white active:scale-[0.98]"
          >
            <LogIn className="h-3.5 w-3.5 text-red-400" />
            <span>Sign in to sync</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 px-1 text-[10px] text-zinc-500">
            <CloudOff className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
            <span>Stored locally in your browser</span>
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
        className={`relative z-20 hidden h-full shrink-0 overflow-hidden border-white/[0.08] bg-[#070707] transition-[width] duration-250 ease-out md:block ${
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
        {/* Backdrop */}
        <div
          onClick={onCloseMobile}
          className={`fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity duration-200 ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Drawer panel */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 h-full w-72 max-w-[85vw] border-r border-white/[0.1] bg-[#070707] shadow-[16px_0_48px_-12px_rgba(0,0,0,0.95)] transition-transform duration-250 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {sidebarContent}
        </aside>
      </div>
    </>
  )
}
