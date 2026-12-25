import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search, X, Zap } from 'lucide-react'
import { getModelMeta, groupModels } from '../data/models'
import { getModelQuotaStatus } from '../lib/quota'

export default function ModelPicker({
  models,
  value,
  disabled,
  quotaMap,
  isOpen,
  hideTrigger = false,
  onOpenChange,
  onChange,
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [popoverCoords, setPopoverCoords] = useState({ top: 72, right: 20 })
  const triggerRef = useRef(null)
  const desktopPanelRef = useRef(null)
  const searchInputRef = useRef(null)

  const open = typeof isOpen === 'boolean' ? isOpen : internalOpen
  const setOpen = (next) => {
    const resolved = typeof next === 'function' ? next(open) : next
    if (typeof onOpenChange === 'function') {
      onOpenChange(resolved)
    } else {
      setInternalOpen(resolved)
    }
  }

  const activeModel = useMemo(() => getModelMeta(value), [value])

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q
      ? models.filter(
          (m) =>
            m.id.toLowerCase().includes(q) ||
            (m.label || '').toLowerCase().includes(q) ||
            (m.shortLabel || '').toLowerCase().includes(q) ||
            (m.provider || '').toLowerCase().includes(q) ||
            (m.speed || '').toLowerCase().includes(q) ||
            (m.specialty || '').toLowerCase().includes(q),
        )
      : models
    return groupModels(filtered)
  }, [models, query])

  // Position desktop popover relative to trigger button
  useEffect(() => {
    if (!open) return
    const updatePosition = () => {
      if (!triggerRef.current) return
      const rect = triggerRef.current.getBoundingClientRect()
      setPopoverCoords({
        top: Math.round(rect.bottom + 8),
        right: Math.max(16, Math.round(window.innerWidth - rect.right)),
      })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    return () => window.removeEventListener('resize', updatePosition)
  }, [open])

  // Close on Escape
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setQuery('')
        if (typeof onOpenChange === 'function') onOpenChange(false)
        else setInternalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onOpenChange])

  // Close desktop popover on outside click
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e) => {
      if (
        typeof window !== 'undefined' &&
        window.matchMedia('(min-width: 640px)').matches
      ) {
        const insideTrigger = triggerRef.current?.contains(e.target)
        const insidePanel = desktopPanelRef.current?.contains(e.target)
        if (!insideTrigger && !insidePanel) {
          setQuery('')
          if (typeof onOpenChange === 'function') onOpenChange(false)
          else setInternalOpen(false)
        }
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [open, onOpenChange])

  // Auto-focus search on desktop when opened
  useEffect(() => {
    if (!open) return
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches) {
      const id = setTimeout(() => searchInputRef.current?.focus(), 40)
      return () => clearTimeout(id)
    }
  }, [open])

  const handleSelect = (modelId) => {
    onChange(modelId)
    setOpen(false)
    setQuery('')
  }

  const handleClose = () => {
    setOpen(false)
    setQuery('')
  }

  const panelContent = (
    <div className="flex h-full max-h-[inherit] flex-col">
      {/* Mobile grab handle */}
      <div className="flex shrink-0 justify-center pt-3 pb-1 sm:hidden">
        <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
      </div>

      {/* Sheet Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            Choose Model
          </span>
          <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            {models.length}
          </span>
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close model selector"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Search bar */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search models…"
            className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] pr-9 pl-9 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] transition outline-none focus:border-[var(--border-strong)] sm:h-9 sm:text-xs"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Grouped model rows */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5">
        {filteredGroups.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            No models match &ldquo;{query}&rdquo;
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.label} className="mb-3.5 last:mb-0">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                {group.label === 'Ultra-Fast' && (
                  <Zap className="h-3 w-3 text-[var(--text-muted)]" />
                )}
                <p className="text-[10px] font-semibold tracking-[0.14em] text-[var(--text-muted)] uppercase">
                  {group.label}
                </p>
              </div>

              <ul className="space-y-1">
                {group.models.map((m) => {
                  const isActive = m.id === value
                  const quota = getModelQuotaStatus(m.id, quotaMap)

                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(m.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left transition active:scale-[0.99] ${
                          isActive
                            ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                              {m.label}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {m.speed && (
                                <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] whitespace-nowrap">
                                  {m.speed}
                                </span>
                              )}
                              {m.context && (
                                <span className="rounded-md bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] whitespace-nowrap">
                                  {m.context}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                            <span className="truncate">{m.specialty}</span>
                            <span className="opacity-40">·</span>
                            <span className="shrink-0">{m.provider}</span>
                          </div>

                          {m.capabilities && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              {m.capabilities.vision && (
                                <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[9px] font-medium tracking-wide text-[var(--text-muted)] uppercase">
                                  Vision
                                </span>
                              )}
                              {m.capabilities.fast && (
                                <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[9px] font-medium tracking-wide text-[var(--text-muted)] uppercase">
                                  Fast
                                </span>
                              )}
                              {m.capabilities.reasoning && (
                                <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[9px] font-medium tracking-wide text-[var(--text-muted)] uppercase">
                                  Reasoning
                                </span>
                              )}
                            </div>
                          )}

                          <div className="mt-2 flex items-center gap-2">
                            <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--border-hairline)]">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  quota.exhausted
                                    ? 'bg-[var(--text-subtle)]'
                                    : 'bg-[var(--text-primary)]'
                                }`}
                                style={{ width: `${quota.percentRemaining}%` }}
                              />
                            </div>
                            <span className="shrink-0 font-mono text-[10px] whitespace-nowrap text-[var(--text-muted)]">
                              {quota.exhausted
                                ? `Resets ${quota.resetLabel}`
                                : `${quota.percentRemaining}% left · 5h`}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition ${
                            isActive
                              ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                              : 'opacity-0'
                          }`}
                        >
                          <Check className="h-3 w-3 stroke-[2.75]" />
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))
        )}
      </div>
    </div>
  )

  const overlay =
    open && typeof document !== 'undefined'
      ? createPortal(
          <>
            {/* Desktop anchored popover (escaped above header stacking context) */}
            <div
              ref={desktopPanelRef}
              role="dialog"
              aria-label="Choose model"
              style={{
                top: `${popoverCoords.top}px`,
                right: `${popoverCoords.right}px`,
              }}
              className="fixed z-[9999] hidden max-h-[min(520px,78dvh)] w-[410px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] sm:flex animate-fade-up"
            >
              {panelContent}
            </div>

            {/* Mobile opaque bottom sheet respecting status bar & nav bar */}
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Choose model"
              className="fixed inset-0 z-[9999] flex flex-col justify-end pt-[max(1rem,env(safe-area-inset-top))] sm:hidden"
            >
              <div
                onClick={handleClose}
                className="fixed inset-0 bg-[var(--bg-backdrop)]"
              />
              <div className="relative z-10 flex max-h-full w-full flex-col overflow-hidden rounded-t-[26px] border-t border-[var(--border-hairline)] bg-[var(--bg-sidebar)] pb-[max(1rem,env(safe-area-inset-bottom))] animate-fade-up">
                {panelContent}
              </div>
            </div>
          </>,
          document.body,
        )
      : null

  return (
    <>
      {!hideTrigger && (
        <div className="relative min-w-0 max-w-[205px] sm:max-w-[260px]">
          <button
            ref={triggerRef}
            type="button"
            disabled={disabled}
            onClick={() => setOpen((prev) => !prev)}
            aria-haspopup="dialog"
            aria-expanded={open}
            title={activeModel?.label || value}
            className="flex h-9 w-full min-w-0 items-center justify-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:text-[13px]"
          >
            <span className="min-w-0 truncate">
              {activeModel?.shortLabel || activeModel?.label || value}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      )}
      {overlay}
    </>
  )
}
