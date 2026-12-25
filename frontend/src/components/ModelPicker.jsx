import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, X } from 'lucide-react'
import { getModelMeta } from '../data/models'
import { getModelQuotaStatus } from '../lib/quota'

const PRIMARY_ORDER = [
  'groq:openai/gpt-oss-120b',
  'groq:qwen/qwen3.8-27b',
  'groq:openai/gpt-oss-20b',
  'gemini:gemini-2.5-flash',
  'nvidia/nemotron-3.5-super-vl:free',
]

const PLAIN_DESCRIPTIONS = {
  'gemini:gemini-2.5-flash': 'Best for Tamil & Tanglish',
  'groq:openai/gpt-oss-120b': 'Deep reasoning & languages',
  'groq:qwen/qwen3.8-27b': 'Best all-round & vision',
  'groq:openai/gpt-oss-20b': 'Fast everyday chat',
  'nvidia/nemotron-3.5-super-vl:free': 'Long context & vision',
  'nvidia/nemotron-3.5-lightning:free': 'Fast long context',
  'recursive/flint-v1.1:free': 'Coding assistant',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free': 'Quick step-by-step thinking',
  'liquid/lfm-3-1.7b:free': 'Ultra-light instant replies',
  'openrouter/free': 'Automatic backup model',
}

function getPlainDescription(model) {
  return PLAIN_DESCRIPTIONS[model.id] || model.specialty || 'Everyday chat'
}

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
  const [showMore, setShowMore] = useState(false)
  const [popoverCoords, setPopoverCoords] = useState({ top: 68, right: 20 })
  const triggerRef = useRef(null)
  const desktopPanelRef = useRef(null)

  const open = typeof isOpen === 'boolean' ? isOpen : internalOpen
  const setOpen = (next) => {
    const resolved = typeof next === 'function' ? next(open) : next
    if (typeof onOpenChange === 'function') onOpenChange(resolved)
    else setInternalOpen(resolved)
  }

  const activeModel = useMemo(() => getModelMeta(value), [value])
  const activeQuota = useMemo(
    () => getModelQuotaStatus(value, quotaMap),
    [value, quotaMap],
  )

  const { primaryModels, extraModels } = useMemo(() => {
    const byId = new Map(models.map((m) => [m.id, m]))
    const primary = []
    const used = new Set()

    for (const id of PRIMARY_ORDER) {
      const entry = byId.get(id)
      if (entry && primary.length < 4) {
        primary.push(entry)
        used.add(id)
      }
    }

    const extra = models.filter((m) => !used.has(m.id))
    if (primary.length === 0) {
      return { primaryModels: extra.slice(0, 4), extraModels: extra.slice(4) }
    }
    return { primaryModels: primary, extraModels: extra }
  }, [models])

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

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowMore(false)
        if (typeof onOpenChange === 'function') onOpenChange(false)
        else setInternalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onOpenChange])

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
          setShowMore(false)
          if (typeof onOpenChange === 'function') onOpenChange(false)
          else setInternalOpen(false)
        }
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [open, onOpenChange])

  const handleClose = () => {
    setShowMore(false)
    setOpen(false)
  }

  const handleSelect = (modelId) => {
    onChange(modelId)
    setShowMore(false)
    setOpen(false)
  }

  const renderRow = (m) => {
    const isActive = m.id === value
    return (
      <li key={m.id}>
        <button
          type="button"
          onClick={() => handleSelect(m.id)}
          className={`flex w-full items-center justify-between gap-4 rounded-xl px-4 py-3.5 text-left transition ${
            isActive
              ? 'bg-[var(--bg-elevated)]'
              : 'hover:bg-[var(--bg-hover)]'
          }`}
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-medium text-[var(--text-primary)]">
              {m.label}
            </p>
            <p className="mt-0.5 truncate text-[13px] text-[var(--text-muted)]">
              {getPlainDescription(m)}
            </p>
          </div>
          {isActive && (
            <Check
              className="h-4.5 w-4.5 shrink-0 text-[var(--text-primary)]"
              strokeWidth={2.2}
            />
          )}
        </button>
      </li>
    )
  }

  const sheetContent = (
    <div className="flex max-h-[inherit] flex-col">
      {/* Subtle drag handle */}
      <div className="flex shrink-0 justify-center pt-3 pb-1 sm:hidden">
        <span className="h-1 w-9 rounded-full bg-[var(--border-strong)]" />
      </div>

      {/* Minimal Header */}
      <div className="flex shrink-0 items-center justify-between px-5 pt-2.5 pb-2">
        <h2 className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">
          Model
        </h2>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close model selector"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4.5 w-4.5" strokeWidth={1.8} />
        </button>
      </div>

      {/* Borderless flat model list */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        <ul className="space-y-0.5">{primaryModels.map(renderRow)}</ul>

        {extraModels.length > 0 && (
          <div className="mt-1">
            <button
              type="button"
              onClick={() => setShowMore((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-[13px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <span>More models</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-150 ${
                  showMore ? 'rotate-180' : ''
                }`}
                strokeWidth={1.75}
              />
            </button>

            {showMore && (
              <ul className="mt-0.5 space-y-0.5">
                {extraModels.map(renderRow)}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Single quiet quota caption ONLY when < 100% remaining */}
      {activeQuota.percentRemaining < 100 && (
        <p className="shrink-0 px-5 pt-1 pb-2 text-center text-[11px] text-[var(--text-muted)]">
          {activeQuota.exhausted
            ? `Limit reached for ${activeModel?.shortLabel || 'this model'} · resets in ${activeQuota.resetLabel}`
            : `${activeQuota.percentRemaining}% usage left · resets in ${activeQuota.resetLabel}`}
        </p>
      )}
    </div>
  )

  const overlay =
    open && typeof document !== 'undefined'
      ? createPortal(
          <>
            {/* Desktop anchored popover */}
            <div
              ref={desktopPanelRef}
              role="dialog"
              aria-label="Choose model"
              style={{
                top: `${popoverCoords.top}px`,
                right: `${popoverCoords.right}px`,
              }}
              className="fixed z-[9999] hidden max-h-[min(460px,75dvh)] w-[320px] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] sm:flex animate-fade-up"
            >
              {sheetContent}
            </div>

            {/* Mobile clean rounded bottom sheet */}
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
              <div className="relative z-10 flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-[var(--bg-sidebar)] pb-[max(1rem,env(safe-area-inset-bottom))] animate-fade-up">
                {sheetContent}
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
            className="flex h-9 w-full min-w-0 items-center justify-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:text-[13px]"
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
