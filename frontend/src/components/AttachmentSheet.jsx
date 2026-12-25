import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  BookOpen,
  Camera,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  Microscope,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react'
import { hapticLight } from '../services/nativeBridge'

function SheetToggleRow({ icon: Icon, label, active, onClick }) {
  return (
    <button
      type="button"
      onClick={() => {
        hapticLight()
        onClick?.()
      }}
      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
        active
          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
          : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
      }`}
    >
      <span className="flex items-center gap-3">
        <Icon className="h-4.5 w-4.5 shrink-0 opacity-85" strokeWidth={1.7} />
        <span className="text-[14px] font-medium">{label}</span>
      </span>
      <span
        className={`h-2 w-2 rounded-full transition ${
          active ? 'bg-[var(--text-primary)]' : 'bg-transparent'
        }`}
      />
    </button>
  )
}

export default function AttachmentSheet({
  isOpen,
  activeMode = 'chat',
  webSearchEnabled,
  imageGenMode,
  skills = [],
  activeSkillId = null,
  onClose,
  onPickCamera,
  onPickPhotos,
  onPickFiles,
  onToggleWebSearch,
  onSelectMode,
  onToggleImageGen,
  onSelectSkill,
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

      <div className="relative z-10 w-full rounded-t-[28px] bg-[var(--bg-sidebar)] px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] animate-fade-up sm:max-w-sm sm:rounded-2xl sm:border sm:border-[var(--border-hairline)] sm:pb-4">
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-[var(--border-strong)] sm:hidden" />

        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
            Add to chat
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close attachment sheet"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Camera / Photos / Files */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => triggerAction(onPickCamera)}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-surface)] px-3 py-3.5 text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] active:scale-[0.97]"
          >
            <Camera className="h-5.5 w-5.5" strokeWidth={1.6} />
            <span className="text-xs font-medium">Camera</span>
          </button>

          <button
            type="button"
            onClick={() => triggerAction(onPickPhotos)}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-surface)] px-3 py-3.5 text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] active:scale-[0.97]"
          >
            <ImageIcon className="h-5.5 w-5.5" strokeWidth={1.6} />
            <span className="text-xs font-medium">Photos</span>
          </button>

          <button
            type="button"
            onClick={() => triggerAction(onPickFiles)}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-surface)] px-3 py-3.5 text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] active:scale-[0.97]"
          >
            <FileText className="h-5.5 w-5.5" strokeWidth={1.6} />
            <span className="text-xs font-medium">Files</span>
          </button>
        </div>

        {/* Compact mode rows */}
        <div className="mt-3 space-y-0.5 border-t border-[var(--border-hairline)] pt-2">
          <SheetToggleRow
            icon={Globe}
            label="Web Search"
            active={webSearchEnabled}
            onClick={() => {
              onToggleWebSearch?.()
              onClose()
            }}
          />
          <SheetToggleRow
            icon={Microscope}
            label="Deep Research"
            active={activeMode === 'deep_research'}
            onClick={() => {
              onSelectMode?.(activeMode === 'deep_research' ? 'chat' : 'deep_research')
              onClose()
            }}
          />
          <SheetToggleRow
            icon={BookOpen}
            label="Study Mode"
            active={activeMode === 'study'}
            onClick={() => {
              onSelectMode?.(activeMode === 'study' ? 'chat' : 'study')
              onClose()
            }}
          />
          <SheetToggleRow
            icon={Sparkles}
            label="Create Image"
            active={imageGenMode}
            onClick={() => {
              onToggleImageGen?.()
              onClose()
            }}
          />
          <SheetToggleRow
            icon={Layers}
            label="Create Space"
            active={activeMode === 'space'}
            onClick={() => {
              onSelectMode?.(activeMode === 'space' ? 'chat' : 'space')
              onClose()
            }}
          />
        </div>

        {/* Reusable Skills quick picker */}
        {Array.isArray(skills) && skills.some((s) => s.enabled) && (
          <div className="mt-2 border-t border-[var(--border-hairline)] pt-2">
            <p className="px-3.5 pb-1 text-[10px] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
              Skill
            </p>
            <div className="max-h-36 overflow-y-auto space-y-0.5">
              {skills
                .filter((s) => s.enabled)
                .slice(0, 6)
                .map((skill) => (
                  <SheetToggleRow
                    key={skill.id}
                    icon={Wand2}
                    label={skill.name}
                    active={activeSkillId === skill.id}
                    onClick={() => {
                      onSelectSkill?.(activeSkillId === skill.id ? null : skill)
                      onClose()
                    }}
                  />
                ))}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
