import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, RefreshCw, Search, X } from 'lucide-react'
import { getModelMeta, groupModels } from '../data/models'

export default function ModelPicker({
  models,
  value,
  disabled,
  isSyncing,
  syncedLive,
  onChange,
  onRefresh,
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef(null)
  const searchInputRef = useRef(null)

  const activeModel = useMemo(() => getModelMeta(value, models), [value, models])

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q
      ? models.filter(
          (m) =>
            m.id.toLowerCase().includes(q) ||
            (m.label || '').toLowerCase().includes(q) ||
            (m.shortLabel || '').toLowerCase().includes(q) ||
            (m.provider || '').toLowerCase().includes(q) ||
            (m.specialty || '').toLowerCase().includes(q),
        )
      : models
    return groupModels(filtered)
  }, [models, query])

  const totalFiltered = filteredGroups.reduce((sum, g) => sum + g.models.length, 0)

  // Close on Escape
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open])

  // Close desktop popover on outside click
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e) => {
      if (
        typeof window !== 'undefined' &&
        window.matchMedia('(min-width: 640px)').matches &&
        containerRef.current &&
        !containerRef.current.contains(e.target)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [open])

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
      <div className="flex shrink-0 justify-center pt-2.5 pb-1 sm:hidden">
        <span className="h-1 w-10 rounded-full bg-white/20" />
      </div>

      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.1] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-sm font-semibold text-white">Select model</span>
          <span className="rounded-md bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-white/60">
            {totalFiltered}
          </span>
          {syncedLive && (
            <span
              title="Synced with OpenRouter live free catalog"
              className="inline-flex items-center gap-1 rounded-md border border-white/[0.14] px-1.5 py-0.5 text-[10px] text-white/65"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              Live
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isSyncing}
              title="Refresh free models from OpenRouter"
              aria-label="Refresh free models"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-white/55 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin text-white' : ''}`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close model picker"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-white/55 transition hover:bg-white/[0.08] hover:text-white sm:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="shrink-0 border-b border-white/[0.08] p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search models, providers, or ID…"
            className="h-9 w-full rounded-xl border border-white/[0.12] bg-[#141414] pr-8 pl-8 text-base text-white placeholder-white/35 outline-none transition focus:border-white/45 sm:text-xs"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-white/45 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* List */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {filteredGroups.length === 0 ? (
          <div className="py-10 text-center text-xs text-white/45">
            No free models match &ldquo;{query}&rdquo;
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.label} className="mb-2.5 last:mb-0">
              <p className="px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.12em] text-white/40 uppercase">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.models.map((m) => {
                  const isActive = m.id === value
                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(m.id)}
                        className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                          isActive
                            ? 'border-white/25 bg-[#141414] text-white'
                            : 'border-transparent bg-transparent text-white/80 hover:bg-white/[0.06] hover:text-white'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-[13px] font-medium text-white">
                              {m.shortLabel || m.label}
                            </span>
                            {m.context && (
                              <span className="shrink-0 rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-white/65">
                                {m.context}
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex min-w-0 items-center gap-1.5">
                            {m.provider && (
                              <span className="shrink-0 rounded border border-white/[0.12] px-1.5 py-px text-[10px] text-white/55">
                                {m.provider}
                              </span>
                            )}
                            <span className="min-w-0 truncate font-mono text-[10px] text-white/38">
                              {m.id}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                            isActive ? 'bg-white text-black' : 'opacity-0'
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

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1 max-w-[190px] sm:max-w-[260px]">
      {/* Trigger button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={activeModel?.id || value}
        className="flex h-8 w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border border-white/[0.14] bg-[#0A0A0A] px-2.5 text-xs font-medium text-white transition hover:border-white/30 focus:border-white/55 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="min-w-0 truncate">{activeModel?.shortLabel || value}</span>
        <div className="flex shrink-0 items-center gap-1">
          {activeModel?.context && (
            <span className="hidden rounded bg-white/[0.08] px-1 py-px font-mono text-[9px] text-white/55 sm:inline">
              {activeModel.context}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-white/50 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {/* Desktop popover */}
      {open && (
        <div
          role="dialog"
          aria-label="Choose AI model"
          className="hidden sm:flex sm:flex-col absolute top-full right-0 z-50 mt-2 max-h-[min(480px,75dvh)] w-[390px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/[0.16] bg-[#0A0A0A] shadow-[0_24px_70px_-14px_rgba(0,0,0,0.95)] animate-fade-up"
        >
          {panelContent}
        </div>
      )}

      {/* Mobile bottom sheet */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose AI model"
          className="fixed inset-0 z-50 flex flex-col justify-end sm:hidden"
        >
          <div
            onClick={handleClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-xs"
          />
          <div className="relative z-10 flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-white/[0.16] bg-[#0A0A0A] pb-[env(safe-area-inset-bottom)] shadow-[0_-18px_50px_-10px_rgba(0,0,0,0.95)] animate-fade-up">
            {panelContent}
          </div>
        </div>
      )}
    </div>
  )
}
