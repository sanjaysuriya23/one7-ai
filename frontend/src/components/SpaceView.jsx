import {
  ArrowLeft,
  Download,
  Eye,
  FileCode2,
  Layers,
  Presentation,
  BarChart3,
  Trash2,
} from 'lucide-react'
import { exportConversationFile, hapticLight, hapticSuccess, hapticWarning } from '../services/nativeBridge'

const TYPE_ICONS = {
  chart: BarChart3,
  flashcards: Layers,
  presentation: Presentation,
  page: FileCode2,
}

function formatDate(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

export default function SpaceView({
  artifacts = [],
  onBack,
  onOpenArtifact,
  onDeleteArtifact,
  onCreateNewSpace,
}) {
  const handleExport = async (item) => {
    const ext = item.language === 'svg' ? 'svg' : 'html'
    const mime =
      ext === 'svg'
        ? 'image/svg+xml;charset=utf-8'
        : 'text/html;charset=utf-8'
    const slug = (item.title || 'space-item')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40)
    const res = await exportConversationFile(`${slug || 'space-item'}.${ext}`, item.html, mime)
    if (res?.exported) hapticSuccess()
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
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
            <h1 className="text-[18px] font-semibold tracking-tight">Space</h1>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticLight()
              onCreateNewSpace?.()
            }}
            className="inline-flex h-9 items-center rounded-full bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
          >
            New Space
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <div className="mx-auto w-full max-w-3xl">
          {artifacts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <FileCode2 className="h-7 w-7 text-[var(--text-muted)]" strokeWidth={1.5} />
              <p className="mt-3 text-[15px] font-medium">Nothing saved in Space yet</p>
              <p className="mt-1 max-w-xs text-[13px] text-[var(--text-muted)]">
                Preview any HTML or SVG artifact and tap Save to Space to keep it here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {artifacts.map((item) => {
                const Icon = TYPE_ICONS[item.type] || FileCode2
                return (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl bg-[var(--bg-surface)] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <Icon
                          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-muted)]"
                          strokeWidth={1.6}
                        />
                        <div className="min-w-0">
                          <h2 className="truncate text-[14.5px] font-medium text-[var(--text-primary)]">
                            {item.title}
                          </h2>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)] capitalize">
                            {item.type} · {formatDate(item.createdAt)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight()
                          onOpenArtifact?.(item)
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleExport(item)}
                          aria-label={`Export ${item.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            hapticWarning()
                            onDeleteArtifact?.(item.id)
                          }}
                          aria-label={`Delete ${item.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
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
