import { useState } from 'react'
import { Bookmark, Check, Pencil, Plus, Trash2, X } from 'lucide-react'

export default function MemorySection({
  memories,
  memoryEnabled,
  onToggleMemoryEnabled,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
}) {
  const [newFact, setNewFact] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState('')

  const handleAdd = (e) => {
    e.preventDefault()
    const clean = newFact.trim().slice(0, 240)
    if (!clean) return
    onAddMemory?.(clean)
    setNewFact('')
  }

  const startEdit = (item) => {
    setEditingId(item.id)
    setEditDraft(item.content)
  }

  const saveEdit = (id) => {
    const clean = editDraft.trim().slice(0, 240)
    if (clean) {
      onUpdateMemory?.(id, { content: clean })
    }
    setEditingId(null)
    setEditDraft('')
  }

  return (
    <div
      data-section="memory"
      className="border-t border-[var(--border-hairline)] pt-5"
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bookmark className="h-4 w-4 text-[var(--text-muted)]" />
          <div>
            <p className="text-xs font-semibold tracking-wide text-[var(--text-primary)]">
              Memory
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Facts ONE7 AI remembers across chats
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={memoryEnabled}
          aria-label="Enable memory"
          onClick={() => onToggleMemoryEnabled?.(!memoryEnabled)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
            memoryEnabled
              ? 'border-[var(--accent-pill-bg)] bg-[var(--accent-pill-bg)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full transition-transform ${
              memoryEnabled
                ? 'translate-x-5.5 bg-[var(--accent-pill-fg)]'
                : 'translate-x-1 bg-[var(--text-muted)]'
            }`}
          />
        </button>
      </div>

      <form onSubmit={handleAdd} className="mb-3 flex items-center gap-2">
        <input
          type="text"
          maxLength={240}
          value={newFact}
          onChange={(e) => setNewFact(e.target.value)}
          placeholder="Add a fact or preference (e.g., I prefer Python)"
          className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)]"
        />
        <button
          type="submit"
          disabled={!newFact.trim()}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[var(--accent-pill-bg)] px-3 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </form>

      {memories.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-3.5 text-center text-[11px] text-[var(--text-muted)]">
          No memories saved yet. Use <span className="font-mono text-[var(--text-primary)]">/remember</span> in chat or add one above.
        </div>
      ) : (
        <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
          {memories.map((item) => {
            const isEditing = editingId === item.id
            return (
              <li
                key={item.id}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2"
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      maxLength={240}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          saveEdit(item.id)
                        } else if (e.key === 'Escape') {
                          setEditingId(null)
                          setEditDraft('')
                        }
                      }}
                      className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => saveEdit(item.id)}
                      aria-label="Save memory"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)] hover:opacity-90"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null)
                        setEditDraft('')
                      }}
                      aria-label="Cancel memory edit"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMemory?.(item.id, { enabled: !item.enabled })
                      }
                      title={item.enabled ? 'Click to disable' : 'Click to enable'}
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                        item.enabled
                          ? 'border-[var(--accent-pill-bg)] bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                          : 'border-[var(--border-strong)] bg-transparent text-transparent'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                    </button>

                    <p
                      className={`min-w-0 flex-1 text-xs leading-relaxed break-words ${
                        item.enabled
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] line-through'
                      }`}
                    >
                      {item.content}
                    </p>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label="Edit memory"
                        className="rounded-md p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory?.(item.id)}
                        aria-label="Delete memory"
                        className="rounded-md p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
