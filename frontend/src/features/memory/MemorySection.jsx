import { useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'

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
    if (clean) onUpdateMemory?.(id, { content: clean })
    setEditingId(null)
    setEditDraft('')
  }

  return (
    <div data-section="memory" className="space-y-4">
      <div className="flex items-center justify-between gap-3 py-1">
        <div>
          <p className="text-[15px] font-medium text-[var(--text-primary)]">
            Reference saved memories
          </p>
          <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
            Let ONE7 AI remember facts across chats
          </p>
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

      <form onSubmit={handleAdd} className="flex items-center gap-2">
        <input
          type="text"
          maxLength={240}
          value={newFact}
          onChange={(e) => setNewFact(e.target.value)}
          placeholder="Add a fact or preference"
          className="h-10 min-w-0 flex-1 rounded-xl bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
        />
        <button
          type="submit"
          disabled={!newFact.trim()}
          className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </form>

      {memories.length === 0 ? (
        <p className="py-2 text-[13px] text-[var(--text-muted)]">
          No memories saved yet. Use /remember in chat or add one above.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border-hairline)]">
          {memories.map((item) => {
            const isEditing = editingId === item.id
            return (
              <li key={item.id} className="py-3">
                {isEditing ? (
                  <div className="flex items-center gap-2">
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
                      className="h-9 min-w-0 flex-1 rounded-xl bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => saveEdit(item.id)}
                      aria-label="Save memory"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null)
                        setEditDraft('')
                      }}
                      aria-label="Cancel memory edit"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMemory?.(item.id, { enabled: !item.enabled })
                      }
                      title={item.enabled ? 'Disable memory' : 'Enable memory'}
                      className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition ${
                        item.enabled
                          ? 'border-[var(--accent-pill-bg)] bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                          : 'border-[var(--border-strong)] bg-transparent text-transparent'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                    </button>

                    <p
                      className={`min-w-0 flex-1 text-sm leading-relaxed break-words ${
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
                        className="rounded-full p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory?.(item.id)}
                        aria-label="Delete memory"
                        className="rounded-full p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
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
