import {
  Cloud,
  CloudOff,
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
    <div className="flex h-full w-72 max-w-full shrink-0 flex-col bg-[#14213D]/[0.72] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
      {/* Minimal sidebar header */}
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <div className="signature-gradient-border rounded-[10px] p-[1px]">
            <img
              src="/logo.png"
              alt="ONE7 AI"
              className="block h-7 w-7 rounded-[9px] bg-[#0D1528] object-cover"
            />
          </div>
          <span className="text-sm font-semibold tracking-[0.12em] text-[#F4EDED]">
            ONE7 <span className="text-[#FF6B5B]">AI</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#F4EDED]/65 transition hover:bg-[#F4EDED]/[0.08] hover:text-[#F4EDED] md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* New Chat button */}
      <div className="shrink-0 px-3 pt-1 pb-3">
        <button
          type="button"
          onClick={onNewChat}
          className="group relative flex h-10 w-full items-center justify-center gap-2 overflow-hidden rounded-xl border border-[#F4EDED]/[0.14] bg-[#0D1528]/60 px-3 text-xs font-medium tracking-wide text-[#F4EDED] transition hover:border-[#FF6B5B]/60 hover:text-[#F4EDED] active:scale-[0.98]"
        >
          <span
            aria-hidden="true"
            className="signature-gradient-bg pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-20"
          />
          <Plus className="relative h-4 w-4 text-[#FF6B5B]" />
          <span className="relative">New Chat</span>
        </button>
      </div>

      {/* History label */}
      <div className="flex items-center justify-between px-4 pt-1 pb-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F4EDED]/45 uppercase">
            Chats
          </span>
          {user && isSyncingCloud && (
            <Loader2 className="h-3 w-3 animate-spin text-[#FF6B5B]" />
          )}
        </div>
        {conversations.length > 0 && (
          <span className="font-mono text-[10px] text-[#F4EDED]/40">
            {conversations.length}
          </span>
        )}
      </div>

      {/* Conversation list */}
      <nav
        aria-label="Saved conversations"
        className="flex-1 overflow-y-auto px-2.5 pb-4"
      >
        {conversations.length === 0 ? (
          <div className="mx-2 mt-4 text-center">
            <p className="text-xs text-[#F4EDED]/50">No conversations yet</p>
          </div>
        ) : (
          <ul className="space-y-0.5">
            {conversations.map((chat) => {
              const isActive = chat.id === activeChatId
              return (
                <li key={chat.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => onSelectChat(chat.id)}
                    className={`relative flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 pr-9 text-left transition ${
                      isActive
                        ? 'border-[#FF6B5B]/30 bg-[#0D1528]/70 text-[#F4EDED]'
                        : 'border-transparent bg-transparent text-[#F4EDED]/72 hover:bg-[#F4EDED]/[0.05] hover:text-[#F4EDED]'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 bottom-2 left-0 w-0.5 rounded-r-full bg-[#FF6B5B]"
                      />
                    )}

                    <MessageSquare
                      className={`h-3.5 w-3.5 shrink-0 transition ${
                        isActive
                          ? 'text-[#FF6B5B]'
                          : 'text-[#F4EDED]/35 group-hover:text-[#F4EDED]/60'
                      }`}
                    />

                    <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                      <p className="truncate text-[13px] font-medium leading-snug">
                        {chat.title || 'New Chat'}
                      </p>
                      <span className="shrink-0 text-[10px] text-[#F4EDED]/40">
                        {formatRelativeTime(chat.updatedAt)}
                      </span>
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
                    className={`absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg p-1.5 text-[#F4EDED]/45 transition hover:bg-[#FF6B5B]/18 hover:text-[#FF6B5B] focus:opacity-100 ${
                      isActive
                        ? 'opacity-75 md:opacity-60 md:group-hover:opacity-100'
                        : 'opacity-60 md:opacity-0 md:group-hover:opacity-100'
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
      <div className="shrink-0 border-t border-[#F4EDED]/[0.1] p-3">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0D1528]/55 px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FF6B5B]/15 text-[#FF6B5B]">
                <Cloud className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <p
                  title={user.email}
                  className="truncate text-[11px] font-medium text-[#F4EDED]"
                >
                  {user.email}
                </p>
                <p className="text-[10px] text-[#F4EDED]/55">Synced</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#F4EDED]/55 transition hover:bg-[#FF6B5B]/15 hover:text-[#FF6B5B]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : isSupabaseConfigured ? (
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-[#F4EDED]/[0.12] bg-[#0D1528]/50 px-3 text-xs font-medium text-[#F4EDED]/85 transition hover:border-[#FF6B5B]/45 hover:text-[#F4EDED] active:scale-[0.98]"
          >
            <LogIn className="h-3.5 w-3.5 text-[#FF6B5B]" />
            <span>Sign in to sync</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 px-1.5 text-[11px] text-[#F4EDED]/50">
            <CloudOff className="h-3.5 w-3.5 shrink-0 text-[#F4EDED]/40" />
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
        className={`relative z-20 hidden h-full shrink-0 overflow-hidden border-[#F4EDED]/[0.12] transition-[width] duration-250 ease-out md:block ${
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
          className={`fixed inset-0 bg-[#070B16]/75 backdrop-blur-xs transition-opacity duration-200 ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <aside
          className={`fixed inset-y-0 left-0 z-50 h-full w-72 max-w-[85vw] border-r border-[#F4EDED]/[0.14] shadow-[16px_0_48px_-12px_rgba(0,0,0,0.65)] transition-transform duration-250 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {sidebarContent}
        </aside>
      </div>
    </>
  )
}
