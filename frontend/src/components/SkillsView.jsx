import { useState } from 'react'
import {
  ArrowLeft,
  Check,
  Pencil,
  Plus,
  Trash2,
  Wand2,
} from 'lucide-react'
import { hapticLight, hapticSuccess, hapticWarning } from '../services/nativeBridge'

export default function SkillsView({
  skills = [],
  activeSkillId = null,
  onBack,
  onToggleSkillEnabled,
  onActivateSkill,
  onCreateSkill,
  onUpdateSkill,
  onDeleteSkill,
}) {
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [instructions, setInstructions] = useState('')

  const resetForm = () => {
    setShowForm(false)
    setEditingId(null)
    setName('')
    setDescription('')
    setInstructions('')
  }

  const startEdit = (skill) => {
    setEditingId(skill.id)
    setName(skill.name)
    setDescription(skill.description || '')
    setInstructions(skill.instructions || '')
    setShowForm(true)
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const cleanName = name.trim()
    const cleanInstr = instructions.trim()
    if (!cleanName || !cleanInstr) return

    if (editingId) {
      onUpdateSkill?.(editingId, {
        name: cleanName,
        description: description.trim(),
        instructions: cleanInstr,
      })
    } else {
      onCreateSkill?.({
        name: cleanName,
        description: description.trim(),
        instructions: cleanInstr,
      })
    }
    hapticSuccess()
    resetForm()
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
            <h1 className="text-[18px] font-semibold tracking-tight">Skills</h1>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticLight()
              if (showForm && !editingId) resetForm()
              else {
                setEditingId(null)
                setName('')
                setDescription('')
                setInstructions('')
                setShowForm(true)
              }
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>New Skill</span>
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        <div className="mx-auto w-full max-w-3xl space-y-4">
          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="space-y-3 rounded-2xl bg-[var(--bg-surface)] p-4 animate-fade-up"
            >
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {editingId ? 'Edit skill' : 'Create custom skill'}
              </p>
              <input
                type="text"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Skill name (e.g., SQL Optimizer)"
                className="h-10 w-full rounded-xl bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
              />
              <input
                type="text"
                maxLength={120}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description (optional)"
                className="h-10 w-full rounded-xl bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
              />
              <textarea
                rows={4}
                maxLength={1500}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Reusable instructions applied when this skill is active…"
                className="w-full resize-y rounded-xl bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="h-9 rounded-full px-3 text-xs text-[var(--text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!name.trim() || !instructions.trim()}
                  className="h-9 rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)] disabled:opacity-40"
                >
                  {editingId ? 'Save changes' : 'Save skill'}
                </button>
              </div>
            </form>
          )}

          {skills.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Wand2 className="h-7 w-7 text-[var(--text-muted)]" strokeWidth={1.5} />
              <p className="mt-3 text-[15px] font-medium">No skills yet</p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {skills.map((skill) => {
                const isActive = activeSkillId === skill.id
                return (
                  <li key={skill.id} className="py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p
                            className={`truncate text-[15px] font-medium ${
                              skill.enabled ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {skill.name}
                          </p>
                          {isActive && (
                            <span className="rounded-full bg-[var(--accent-pill-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-pill-fg)]">
                              Active
                            </span>
                          )}
                        </div>
                        {skill.description && (
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {skill.description}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          hapticLight()
                          onToggleSkillEnabled?.(skill.id)
                        }}
                        aria-label={skill.enabled ? `Disable ${skill.name}` : `Enable ${skill.name}`}
                        className={`relative mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-full transition ${
                          skill.enabled ? 'bg-[var(--accent-pill-bg)]' : 'bg-[var(--bg-surface)]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full transition-transform ${
                            skill.enabled
                              ? 'translate-x-5 bg-[var(--accent-pill-fg)]'
                              : 'translate-x-1 bg-[var(--text-muted)]'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={!skill.enabled}
                        onClick={() => {
                          hapticLight()
                          onActivateSkill?.(isActive ? null : skill)
                        }}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition disabled:opacity-35 ${
                          isActive
                            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                            : 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)] hover:opacity-90'
                        }`}
                      >
                        {isActive && <Check className="h-3.5 w-3.5" />}
                        <span>{isActive ? 'Remove from chat' : 'Use in chat'}</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight()
                            startEdit(skill)
                          }}
                          aria-label={`Edit ${skill.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {!skill.builtIn && (
                          <button
                            type="button"
                            onClick={() => {
                              hapticWarning()
                              onDeleteSkill?.(skill.id)
                            }}
                            aria-label={`Delete ${skill.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
