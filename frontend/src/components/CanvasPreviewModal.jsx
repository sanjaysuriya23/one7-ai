import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Bookmark, Check, Copy, Download } from 'lucide-react'
import { exportConversationFile, hapticLight, hapticSuccess } from '../services/nativeBridge'

function buildSafeSrcDoc(language, code) {
  const raw = String(code || '').trim()
  const lang = String(language || '').toLowerCase()
  if (lang === 'svg' || (/^<svg\b/i.test(raw) && !/^<!doctype|^<html/i.test(raw))) {
    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  html, body {
    margin: 0;
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #ffffff;
    font-family: system-ui, sans-serif;
  }
  svg { max-width: 96vw; max-height: 92vh; height: auto; }
</style>
</head>
<body>${raw}</body>
</html>`
  }

  if (/^<!doctype\s+html/i.test(raw) || /<html\b/i.test(raw)) {
    return raw
  }

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>body{margin:16px;font-family:system-ui,sans-serif;}</style>
</head>
<body>${raw}</body>
</html>`
}

export default function CanvasPreviewModal({
  isOpen,
  language = 'html',
  code = '',
  onSaveToSpace,
  onClose,
}) {
  const [tab, setTab] = useState('preview')
  const [copied, setCopied] = useState(false)
  const [savedSpace, setSavedSpace] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const safeSrcDoc = useMemo(() => buildSafeSrcDoc(language, code), [language, code])

  if (!isOpen || typeof document === 'undefined') return null

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      hapticLight()
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard errors
    }
  }

  const handleExport = async () => {
    const ext = String(language || '').toLowerCase() === 'svg' ? 'svg' : 'html'
    const mime =
      ext === 'svg'
        ? 'image/svg+xml;charset=utf-8'
        : 'text/html;charset=utf-8'
    const content = ext === 'svg' ? code : safeSrcDoc
    const res = await exportConversationFile(`one7-preview.${ext}`, content, mime)
    if (res?.exported) hapticSuccess()
  }

  const handleSaveSpace = async () => {
    if (!onSaveToSpace || savedSpace) return
    await onSaveToSpace({ language, code: safeSrcDoc })
    hapticSuccess()
    setSavedSpace(true)
    setTimeout(() => setSavedSpace(false), 2000)
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live code preview"
      className="fixed inset-0 z-[9999] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] animate-fade-up"
    >
      {/* Top Bar */}
      <header className="shrink-0 border-b border-[var(--border-hairline)] pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                hapticLight()
                onClose?.()
              }}
              aria-label="Close preview"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={1.8} />
            </button>
            <h1 className="text-[16px] font-semibold tracking-tight">Preview</h1>
          </div>

          {/* Segmented Toggle: Preview | Code */}
          <div className="inline-flex rounded-full bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => {
                hapticLight()
                setTab('preview')
              }}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                tab === 'preview'
                  ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Preview
            </button>
            <button
              type="button"
              onClick={() => {
                hapticLight()
                setTab('code')
              }}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                tab === 'code'
                  ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Code
            </button>
          </div>

          <div className="flex items-center gap-1">
            {onSaveToSpace && (
              <button
                type="button"
                onClick={handleSaveSpace}
                title="Save to Space"
                aria-label="Save to Space"
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
              >
                {savedSpace ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{savedSpace ? 'Saved' : 'Save'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy source code"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleExport}
              title="Export HTML"
              aria-label="Export file"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-hidden pb-[env(safe-area-inset-bottom)]">
        {tab === 'preview' ? (
          <iframe
            title="Sandboxed HTML/SVG preview"
            sandbox="allow-scripts"
            srcDoc={safeSrcDoc}
            className="h-full w-full border-0 bg-white"
          />
        ) : (
          <pre className="h-full w-full overflow-auto bg-[#171717] p-4 font-mono text-[13px] leading-relaxed text-[#ECECEC]">
            <code>{code}</code>
          </pre>
        )}
      </div>
    </div>,
    document.body,
  )
}
