import { useState } from 'react'
import { ArrowLeft, Clock, Pause, Play, Plus, Trash2, Zap } from 'lucide-react'
import { hapticLight, hapticSuccess, hapticWarning } from '../services/nativeBridge'

export default function ScheduledView({
  tasks = [],
  onBack,
  onAddTask,
  onToggleTask,
  onRunNow,
  onDeleteTask,
}) {
  const [showForm, setShowForm] = useState(false)
  const [time, setTime] = useState('09:00')
  const [repeat, setRepeat] = useState('daily')
  const [prompt, setPrompt] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    const cleanPrompt = prompt.trim()
    if (!cleanPrompt) return
    onAddTask?.({
      time,
      repeat,
      prompt: cleanPrompt,
      title: cleanPrompt.slice(0, 60),
    })
    hapticSuccess()
    setPrompt('')
    setShowForm(false)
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
            <h1 className="text-[18px] font-semibold tracking-tight">Scheduled</h1>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticLight()
              setShowForm((prev) => !prev)
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>New</span>
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <div className="mx-auto w-full max-w-3xl space-y-4">
          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="space-y-3 rounded-2xl bg-[var(--bg-surface)] p-4 animate-fade-up"
            >
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="h-10 rounded-xl bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] outline-none"
                />
                <div className="grid flex-1 grid-cols-2 gap-1 rounded-full bg-[var(--bg-canvas)] p-1">
                  {['daily', 'once'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setRepeat(opt)}
                      className={`h-8 rounded-full text-xs font-medium capitalize transition ${
                        repeat === opt
                          ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={2}
                maxLength={400}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g., Daily AI & CSE tech summary"
                className="w-full resize-none rounded-xl bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="h-9 rounded-full px-3 text-xs text-[var(--text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!prompt.trim()}
                  className="h-9 rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)] disabled:opacity-40"
                >
                  Save schedule
                </button>
              </div>
            </form>
          )}

          {tasks.length === 0 && !showForm ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Clock className="h-7 w-7 text-[var(--text-muted)]" strokeWidth={1.5} />
              <p className="mt-3 text-[15px] font-medium">No scheduled prompts</p>
              <p className="mt-1 max-w-xs text-[13px] text-[var(--text-muted)]">
                Set daily or one-time device reminders that launch directly into a chat.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {tasks.map((task) => (
                <li key={task.id} className="flex items-center justify-between gap-3 py-4">
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-[15px] font-medium ${
                        task.enabled ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] line-through'
                      }`}
                    >
                      {task.time} · {task.title || task.prompt}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)] capitalize">
                      {task.repeat} · {task.enabled ? 'Active' : 'Paused'}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight()
                        onRunNow?.(task)
                      }}
                      title="Run now"
                      aria-label={`Run ${task.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Zap className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight()
                        onToggleTask?.(task.id)
                      }}
                      title={task.enabled ? 'Pause' : 'Resume'}
                      aria-label={task.enabled ? 'Pause schedule' : 'Resume schedule'}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      {task.enabled ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hapticWarning()
                        onDeleteTask?.(task.id)
                      }}
                      aria-label={`Delete ${task.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
