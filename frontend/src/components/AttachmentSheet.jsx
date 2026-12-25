import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Camera, FileText, Globe, Image as ImageIcon, Sparkles, X } from 'lucide-react'
import { hapticLight } from '../services/nativeBridge'

export default function AttachmentSheet({
  isOpen,
  webSearchEnabled,
  imageGenMode,
  onClose,
  onPickCamera,
  onPickPhotos,
  onPickFiles,
  onToggleWebSearch,
  onToggleImageGen,
}) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || typeof document === 'undefined') return null

  const triggerAction = (fn) => {
    hapticLight()
    onClose()
    fn?.()
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add attachment"
      className="fixed inset-0 z-[9999] flex flex-col justify-end pt-[max(1rem,env(safe-area-inset-top))] sm:items-center sm:justify-center sm:p-4"
    >
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[var(--bg-backdrop)] transition-opacity"
      />

      <div className="relative z-10 w-full rounded-t-[26px] border-t border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] animate-fade-up sm:max-w-sm sm:rounded-2xl sm:border sm:pb-4">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />

        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Add to chat
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close attachment sheet"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Camera / Photos / Files */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => triggerAction(onPickCamera)}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-4 text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] active:scale-[0.97]"
          >
            <Camera className="h-6 w-6 text-[var(--text-primary)]" strokeWidth={1.6} />
            <span className="text-xs font-medium">Camera</span>
          </button>

          <button
            type="button"
            onClick={() => triggerAction(onPickPhotos)}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-4 text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] active:scale-[0.97]"
          >
            <ImageIcon className="h-6 w-6 text-[var(--text-primary)]" strokeWidth={1.6} />
            <span className="text-xs font-medium">Photos</span>
          </button>

          <button
            type="button"
            onClick={() => triggerAction(onPickFiles)}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-4 text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] active:scale-[0.97]"
          >
            <FileText className="h-6 w-6 text-[var(--text-primary)]" strokeWidth={1.6} />
            <span className="text-xs font-medium">Files</span>
          </button>
        </div>

        {/* Create image toggle row */}
        <button
          type="button"
          role="switch"
          aria-checked={imageGenMode}
          onClick={() => {
            hapticLight()
            onToggleImageGen?.()
          }}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-left transition hover:bg-[var(--bg-elevated)]"
        >
          <div className="flex items-center gap-3">
            <Sparkles className="h-5 w-5 text-[var(--text-primary)]" strokeWidth={1.6} />
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Create image
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Generate AI images from a prompt
              </p>
            </div>
          </div>

          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
              imageGenMode
                ? 'border-[var(--accent-pill-bg)] bg-[var(--accent-pill-bg)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-canvas)]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full transition-transform ${
                imageGenMode
                  ? 'translate-x-5.5 bg-[var(--accent-pill-fg)]'
                  : 'translate-x-1 bg-[var(--text-muted)]'
              }`}
            />
          </span>
        </button>

        {/* Quick Web Search toggle row */}
        <button
          type="button"
          role="switch"
          aria-checked={webSearchEnabled}
          onClick={() => {
            hapticLight()
            onToggleWebSearch?.()
          }}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-left transition hover:bg-[var(--bg-elevated)]"
        >
          <div className="flex items-center gap-3">
            <Globe className="h-5 w-5 text-[var(--text-primary)]" strokeWidth={1.6} />
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Web Search
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Search live sources with citations
              </p>
            </div>
          </div>

          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
              webSearchEnabled
                ? 'border-[var(--accent-pill-bg)] bg-[var(--accent-pill-bg)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-canvas)]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full transition-transform ${
                webSearchEnabled
                  ? 'translate-x-5.5 bg-[var(--accent-pill-fg)]'
                  : 'translate-x-1 bg-[var(--text-muted)]'
              }`}
            />
          </span>
        </button>
      </div>
    </div>,
    document.body,
  )
}
