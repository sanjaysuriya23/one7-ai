import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  FileText,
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
  const [newDocs, setNewDocs] = useState([])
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
        setNewDocs((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            name: data.name || file.name,
            size: file.size || data.size || data.text.length,
            mimeType: file.type || 'application/octet-stream',
            text: data.text,
            rawFile: file,
          },
        ])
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
      className="fixed inset-0 z-[9999] flex flex-col justify-end pt-[max(1rem,env(safe-area-inset-top))] sm:items-center sm:justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[var(--bg-backdrop)]"
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-[var(--bg-sidebar)] pb-[max(1rem,env(safe-area-inset-bottom))] animate-fade-up sm:max-w-lg sm:rounded-2xl sm:border sm:border-[var(--border-hairline)] sm:pb-0"
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <span className="h-1 w-9 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div className="flex shrink-0 items-center justify-between px-5 pt-2.5 pb-2">
          <h2
            id="project-modal-title"
            className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]"
          >
            {isEditing ? 'Edit project' : 'New project'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-3">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="project-name-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
            >
              Name
            </label>
            <input
              id="project-name-input"
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Discrete Math"
              className="h-11 w-full rounded-xl bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="project-desc-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
            >
              Description
            </label>
            <input
              id="project-desc-input"
              type="text"
              maxLength={240}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional short note"
              className="h-10 w-full rounded-xl bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="project-instructions-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
            >
              Instructions
            </label>
            <textarea
              id="project-instructions-input"
              rows={3}
              maxLength={1500}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="How should ONE7 AI help in this project?"
              className="w-full resize-y rounded-xl bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
            />
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-medium text-[var(--text-muted)]">
                Reference files
              </p>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Paperclip className="h-3.5 w-3.5" />
                )}
                <span>{uploading ? 'Reading…' : 'Add'}</span>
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
              <p className="py-1 text-xs text-[var(--text-muted)]">
                No files attached yet.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {allDisplayFiles.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      <div className="min-w-0">
                        <p className="truncate text-sm text-[var(--text-primary)]">
                          {file.name}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatFileSize(file.size)}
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
                      className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {isEditing && (
            <div className="border-t border-[var(--border-hairline)] pt-3">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-8 items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete project</span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 py-1">
                  <span className="text-xs text-[var(--text-primary)]">
                    Delete project? Chats stay saved.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-full px-3 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete?.(project.id)
                        onClose()
                      }}
                      className="rounded-full bg-[var(--accent-pill-bg)] px-3 py-1 text-xs font-semibold text-[var(--accent-pill-fg)]"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 px-5 pt-2 pb-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-full px-4 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploading}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{isEditing ? 'Save' : 'Create'}</span>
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
