import {
  ArrowLeft,
  FileText,
  Folder,
  MessageSquare,
  Pencil,
  Plus,
} from 'lucide-react'
import { hapticLight } from '../services/nativeBridge'

export default function ProjectsView({
  projects = [],
  conversations = [],
  onBack,
  onNewProject,
  onEditProject,
  onNewChatInProject,
  onSelectChat,
}) {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="shrink-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-5">
        <div className="mx-auto flex h-12 w-full max-w-3xl items-center justify-between gap-2">
          <div className="flex items-center gap-2">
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
            <h1 className="text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
              Projects
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticLight()
              onNewProject?.()
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>New</span>
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <div className="mx-auto w-full max-w-3xl space-y-3">
          {projects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Folder className="h-7 w-7 text-[var(--text-muted)]" strokeWidth={1.5} />
              <p className="mt-3 text-[15px] font-medium text-[var(--text-primary)]">
                No projects yet
              </p>
              <p className="mt-1 max-w-xs text-[13px] text-[var(--text-muted)]">
                Keep related chats, instructions, and files together.
              </p>
              <button
                type="button"
                onClick={onNewProject}
                className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Project</span>
              </button>
            </div>
          ) : (
            projects.map((proj) => {
              const projChats = conversations.filter((c) => c.projectId === proj.id)
              const fileCount = Array.isArray(proj.files) ? proj.files.length : 0

              return (
                <section
                  key={proj.id}
                  className="rounded-2xl bg-[var(--bg-surface)] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-[15px] font-medium text-[var(--text-primary)]">
                        {proj.name}
                      </h2>
                      {(proj.description || proj.instructions) && (
                        <p className="mt-0.5 line-clamp-2 text-[13px] text-[var(--text-muted)]">
                          {proj.description || proj.instructions}
                        </p>
                      )}
                      <div className="mt-2 flex items-center gap-3 text-xs text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <FileText className="h-3 w-3" />
                          {fileCount} {fileCount === 1 ? 'file' : 'files'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3 w-3" />
                          {projChats.length} {projChats.length === 1 ? 'chat' : 'chats'}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditProject?.(proj)}
                        aria-label={`Edit ${proj.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight()
                          onNewChatInProject?.(proj.id)
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-pill-bg)] px-3 text-xs font-semibold text-[var(--accent-pill-fg)]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Chat</span>
                      </button>
                    </div>
                  </div>

                  {projChats.length > 0 && (
                    <div className="mt-3 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-1">
                      {projChats.slice(0, 5).map((chat) => (
                        <button
                          key={chat.id}
                          type="button"
                          onClick={() => {
                            hapticLight()
                            onSelectChat?.(chat.id)
                          }}
                          className="flex w-full items-center gap-2.5 py-2.5 text-left text-[13.5px] text-[var(--text-primary)] transition hover:opacity-75"
                        >
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <span className="truncate">{chat.title || 'New Chat'}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
