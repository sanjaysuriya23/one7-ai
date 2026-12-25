import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  FileText,
  Folder,
  Loader2,
  Paperclip,
  Trash2,
  X,
} from 'lucide-react'
import { getProjectFilesLocal } from './projectStore'

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function ProjectModalInner({
  project,
  apiBase,
  onClose,
  onSave,
  onDelete,
}) {
  const isEditing = Boolean(project?.id)
  const [name, setName] = useState(project?.name || '')
  const [description, setDescription] = useState(project?.description || '')
  const [instructions, setInstructions] = useState(project?.instructions || '')
  const [files, setFiles] = useState(Array.isArray(project?.files) ? project.files : [])
  const [newDocs, setNewDocs] = useState([]) // [{ id, name, size, mimeType, text, rawFile }]
  const [removedFileIds, setRemovedFileIds] = useState([])
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  const fileInputRef = useRef(null)

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const handleFilePick = async (e) => {
    const picked = Array.from(e.target.files || [])
    e.target.value = ''
    if (picked.length === 0) return

    setError('')
    setUploading(true)
    try {
      for (const file of picked) {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds the 10 MB limit.`)
        }
        const formData = new FormData()
        formData.append('file', file)
        const response = await fetch(`${apiBase}/api/extract-file`, {
          method: 'POST',
          body: formData,
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
          throw new Error(data?.error || `Failed to read "${file.name}".`)
        }
        if (data?.type !== 'document' || !String(data?.text || '').trim()) {
          throw new Error(`"${file.name}" does not contain readable document text.`)
        }
        const entry = {
          id: crypto.randomUUID(),
          name: data.name || file.name,
          size: file.size || data.size || data.text.length,
          mimeType: file.type || 'application/octet-stream',
          text: data.text,
          rawFile: file,
        }
        setNewDocs((prev) => [...prev, entry])
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not extract text from the selected file.',
      )
    } finally {
      setUploading(false)
    }
  }

  const removeExistingFile = (fileId) => {
    setFiles((prev) => prev.filter((f) => f.id !== fileId))
    setRemovedFileIds((prev) => [...prev, fileId])
  }

  const removeNewFile = (fileId) => {
    setNewDocs((prev) => prev.filter((f) => f.id !== fileId))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (saving || uploading) return
    const cleanName = name.trim().slice(0, 80)
    if (!cleanName) {
      setError('Please enter a project name.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const existingDocs = isEditing ? await getProjectFilesLocal(project.id) : []
      const removedSet = new Set(removedFileIds)
      const keptExistingDocs = existingDocs.filter((d) => !removedSet.has(d.id))
      await onSave({
        id: isEditing ? project.id : crypto.randomUUID(),
        isEditing,
        name: cleanName,
        description: description.trim().slice(0, 240),
        instructions: instructions.trim().slice(0, 1500),
        keptFiles: files,
        keptExistingDocs,
        newDocs,
        removedFileIds,
      })
      onClose()
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not save project.',
      )
    } finally {
      setSaving(false)
    }
  }

  const allDisplayFiles = [
    ...files.map((f) => ({ ...f, isNew: false })),
    ...newDocs.map((f) => ({ ...f, isNew: true })),
  ]

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[var(--bg-backdrop)] transition-opacity"
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] animate-fade-up"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)]">
              <Folder className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="project-modal-title"
                className="text-sm font-semibold tracking-wide text-[var(--text-primary)]"
              >
                {isEditing ? 'Edit Project' : 'New Project'}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Custom instructions and pinned reference files
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close project modal"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs text-[var(--text-primary)]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-primary)]" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="project-name-input"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
            >
              Name
            </label>
            <input
              id="project-name-input"
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Discrete Math Exam Prep"
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)]"
            />
          </div>

          <div>
            <label
              htmlFor="project-desc-input"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
            >
              Description <span className="font-normal text-[var(--text-muted)]">(optional)</span>
            </label>
            <input
              id="project-desc-input"
              type="text"
              maxLength={240}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary for your sidebar"
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)]"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="project-instructions-input"
                className="text-xs font-semibold text-[var(--text-primary)]"
              >
                Custom Instructions
              </label>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                {instructions.length}/1500
              </span>
            </div>
            <textarea
              id="project-instructions-input"
              rows={4}
              maxLength={1500}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Guide how ONE7 AI should respond inside this project (tone, format, syllabus focus, coding style)..."
              className="w-full resize-y rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)]"
            />
          </div>

          {/* Pinned Reference Files */}
          <div className="border-t border-[var(--border-hairline)] pt-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Reference Files
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  PDF, DOCX, or code/text files available to every chat in this project
                </p>
              </div>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Paperclip className="h-3.5 w-3.5" />
                )}
                <span>{uploading ? 'Reading…' : 'Add file'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.md,.csv,.json,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.sql,.log"
                onChange={handleFilePick}
                className="hidden"
              />
            </div>

            {allDisplayFiles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-4 text-center text-[11px] text-[var(--text-muted)]">
                No reference files pinned yet.
              </div>
            ) : (
              <ul className="space-y-1.5">
                {allDisplayFiles.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                          {file.name}
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          {formatFileSize(file.size)}
                          {file.isNew ? ' · Ready to save' : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        file.isNew
                          ? removeNewFile(file.id)
                          : removeExistingFile(file.id)
                      }
                      aria-label={`Remove ${file.name}`}
                      className="rounded-md p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {isEditing && (
            <div className="border-t border-[var(--border-hairline)] pt-4">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Project</span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2.5">
                  <span className="text-xs text-[var(--text-primary)]">
                    Delete project? Chats stay saved.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete?.(project.id)
                        onClose()
                      }}
                      className="rounded-full bg-[var(--accent-pill-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-pill-fg)] hover:opacity-90"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border-hairline)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center rounded-full border border-[var(--border-hairline)] px-4 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploading}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{isEditing ? 'Save Changes' : 'Create Project'}</span>
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}

export default function ProjectModal({
  isOpen,
  project,
  apiBase,
  onClose,
  onSave,
  onDelete,
}) {
  if (!isOpen || typeof document === 'undefined') return null
  return (
    <ProjectModalInner
      key={project?.id || 'new-project'}
      project={project}
      apiBase={apiBase}
      onClose={onClose}
      onSave={onSave}
      onDelete={onDelete}
    />
  )
}
