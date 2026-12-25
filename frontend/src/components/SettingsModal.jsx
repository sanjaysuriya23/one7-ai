import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  Brain,
  Check,
  Code2,
  ExternalLink,
  GraduationCap,
  Loader2,
  LogIn,
  LogOut,
  PenTool,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import { AGENTS } from '../data/agents'
import MemorySection from '../features/memory/MemorySection'
import { hapticLight } from '../services/nativeBridge'

const AGENT_ICONS = {
  sparkles: Sparkles,
  code: Code2,
  brain: Brain,
  'graduation-cap': GraduationCap,
  'pen-tool': PenTool,
}

const THEME_OPTIONS = [
  { id: 'dark', label: 'Dark' },
  { id: 'black', label: 'Pure Black' },
  { id: 'light', label: 'Light' },
]

function getTemperatureLabel(value) {
  if (value <= 0.3) return 'Precise'
  if (value <= 0.9) return 'Balanced'
  return 'Creative'
}

function getDisplayName(user) {
  const metaName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    ''
  if (String(metaName).trim()) return String(metaName).trim()
  const email = String(user?.email || '')
  return email.includes('@') ? email.split('@')[0] : 'ONE7 User'
}

function NicknameEditor({ initialNickname, isCloudSynced, onSaveNickname }) {
  const [draft, setDraft] = useState(initialNickname || '')
  const [saving, setSaving] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    setSavedNotice(false)
    try {
      const result = await onSaveNickname?.(draft)
      if (typeof result?.nickname === 'string') setDraft(result.nickname)
      if (result?.error) setError(result.error)
      else setSavedNotice(true)
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to save nickname right now.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <label
          htmlFor="settings-nickname-input"
          className="text-xs font-semibold tracking-wide text-[var(--text-primary)]"
        >
          Nickname
        </label>
        <span className="text-[10px] text-[var(--text-muted)]">
          {savedNotice
            ? 'Saved'
            : isCloudSynced
              ? 'Synced to account'
              : 'Saved on device'}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <input
          id="settings-nickname-input"
          type="text"
          maxLength={24}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            if (savedNotice) setSavedNotice(false)
            if (error) setError('')
          }}
          placeholder="What should ONE7 AI call you?"
          className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)]"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : savedNotice ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Saved</span>
            </>
          ) : (
            <span>Save</span>
          )}
        </button>
      </div>

      {error && (
        <p className="mt-2 flex items-start gap-1.5 text-[11px] text-[var(--text-primary)]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </form>
  )
}

export default function SettingsModal({
  isOpen,
  settings,
  theme = 'dark',
  focusSection = null,
  defaultSystemPrompt,
  conversationCount,
  user,
  nickname,
  appBuild,
  memories = [],
  memoryEnabled = true,
  isSupabaseConfigured,
  isCloudSynced,
  onClose,
  onChangeTheme,
  onUpdateSettings,
  onSaveNickname,
  onToggleMemoryEnabled,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onSelectAgent,
  onClearAllChats,
  onOpenAuth,
  onSignOut,
  onDeleteAccount,
  onDeleteConfirmChange,
  deleteConfirmOpenExternal,
}) {
  const [confirmingClear, setConfirmingClear] = useState(false)
  const [showDeleteConfirmInternal, setShowDeleteConfirmInternal] = useState(false)
  const [deletePhrase, setDeletePhrase] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [accountError, setAccountError] = useState('')
  const bodyRef = useRef(null)

  const showDeleteConfirm =
    typeof deleteConfirmOpenExternal === 'boolean'
      ? deleteConfirmOpenExternal
      : showDeleteConfirmInternal

  const setShowDeleteConfirm = (next) => {
    if (typeof onDeleteConfirmChange === 'function') {
      onDeleteConfirmChange(next)
    } else {
      setShowDeleteConfirmInternal(next)
    }
  }

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setConfirmingClear(false)
        setDeletePhrase('')
        setAccountError('')
        if (typeof onDeleteConfirmChange === 'function') onDeleteConfirmChange(false)
        else setShowDeleteConfirmInternal(false)
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose, onDeleteConfirmChange])

  useEffect(() => {
    if (!isOpen || !focusSection || !bodyRef.current) return
    const target = bodyRef.current.querySelector(`[data-section="${focusSection}"]`)
    if (target) {
      const id = setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 80)
      return () => clearTimeout(id)
    }
  }, [isOpen, focusSection])

  if (!isOpen || typeof document === 'undefined') return null

  const isDefaultPrompt = settings.systemPrompt.trim() === defaultSystemPrompt.trim()
  const displayName = user ? getDisplayName(user) : ''
  const avatarInitial = displayName ? displayName[0].toUpperCase() : 'U'

  const handleClose = () => {
    setConfirmingClear(false)
    setShowDeleteConfirm(false)
    setDeletePhrase('')
    setAccountError('')
    onClose()
  }

  const handleConfirmClear = () => {
    onClearAllChats()
    setConfirmingClear(false)
  }

  const handleDeleteAccountSubmit = async () => {
    if (deletePhrase.trim().toUpperCase() !== 'DELETE' || deletingAccount) return
    setDeletingAccount(true)
    setAccountError('')
    try {
      const result = await onDeleteAccount?.()
      if (result?.error) {
        setAccountError(result.error)
      } else {
        setShowDeleteConfirm(false)
        setDeletePhrase('')
        onClose()
      }
    } catch (err) {
      setAccountError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to delete account right now.',
      )
    } finally {
      setDeletingAccount(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        onClick={handleClose}
        className="fixed inset-0 bg-[var(--bg-backdrop)] transition-opacity"
      />

      <div className="relative z-10 flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] animate-fade-up">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)]">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="settings-modal-title"
                className="text-sm font-semibold tracking-wide text-[var(--text-primary)]"
              >
                Settings
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Account, appearance, personalization, and app info
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close settings"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable grouped settings list */}
        <div ref={bodyRef} className="space-y-6 overflow-y-auto p-5">
          {/* Account & Profile */}
          <div>
            <p className="mb-2.5 text-[10px] font-semibold tracking-[0.14em] text-[var(--text-muted)] uppercase">
              Profile &amp; Account
            </p>

            <NicknameEditor
              key={`${isOpen ? 'open' : 'closed'}-${user?.id || 'guest'}`}
              initialNickname={nickname}
              isCloudSynced={isCloudSynced}
              onSaveNickname={onSaveNickname}
            />

            {user ? (
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] text-sm font-bold text-[var(--accent-pill-fg)]">
                      {avatarInitial}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {displayName}
                      </p>
                      <p className="truncate text-xs text-[var(--text-muted)]">
                        {user.email}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSignOut?.()
                      handleClose()
                    }}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] active:scale-[0.98]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>

                {/* Delete Account */}
                <div className="mt-4 border-t border-[var(--border-hairline)] pt-3.5">
                  {!showDeleteConfirm ? (
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Permanently remove your account and synced chats.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowDeleteConfirm(true)
                          setAccountError('')
                        }}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Delete Account</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3.5">
                      <p className="text-xs font-medium text-[var(--text-primary)]">
                        Type <span className="font-mono font-bold">DELETE</span> to
                        permanently remove your account and chats.
                      </p>

                      {accountError && (
                        <div className="flex items-start gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[11px] text-[var(--text-primary)]">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{accountError}</span>
                        </div>
                      )}

                      <input
                        type="text"
                        value={deletePhrase}
                        onChange={(e) => setDeletePhrase(e.target.value)}
                        placeholder="Type DELETE to confirm"
                        className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
                      />

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowDeleteConfirm(false)
                            setDeletePhrase('')
                            setAccountError('')
                          }}
                          className="inline-flex h-8 items-center rounded-full border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={
                            deletePhrase.trim().toUpperCase() !== 'DELETE' ||
                            deletingAccount
                          }
                          onClick={handleDeleteAccountSubmit}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {deletingAccount && <Loader2 className="h-3 w-3 animate-spin" />}
                          <span>Permanently Delete</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : isSupabaseConfigured ? (
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                <p className="text-xs text-[var(--text-muted)]">
                  Sign in to sync your chats across web and Android.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleClose()
                      onOpenAuth?.('signin')
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Log In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleClose()
                      onOpenAuth?.('signup')
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Create Account</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-xs text-[var(--text-muted)]">
                Cloud accounts are not configured yet. Chats are saved locally in this browser.
              </div>
            )}
          </div>

          {/* Appearance Segmented Control */}
          <div className="border-t border-[var(--border-hairline)] pt-5">
            <p className="mb-2.5 text-[10px] font-semibold tracking-[0.14em] text-[var(--text-muted)] uppercase">
              Appearance
            </p>
            <div
              role="radiogroup"
              aria-label="Theme appearance"
              className="grid grid-cols-3 gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1"
            >
              {THEME_OPTIONS.map((opt) => {
                const isSelected = theme === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => {
                      hapticLight()
                      onChangeTheme?.(opt.id)
                    }}
                    className={`h-9 rounded-full text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Personalization / Memory */}
          <MemorySection
            memories={memories}
            memoryEnabled={memoryEnabled}
            onToggleMemoryEnabled={onToggleMemoryEnabled}
            onAddMemory={onAddMemory}
            onUpdateMemory={onUpdateMemory}
            onDeleteMemory={onDeleteMemory}
          />

          {/* AI Agent Presets */}
          <div className="border-t border-[var(--border-hairline)] pt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-[var(--text-primary)]">
                Agent Presets
              </span>
              {settings.agentId === 'custom' && (
                <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                  Custom
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {AGENTS.map((agent) => {
                const Icon = AGENT_ICONS[agent.icon] || Sparkles
                const isActive = settings.agentId === agent.id
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => onSelectAgent(agent)}
                    title={`${agent.tagline} · temp ${agent.temperature.toFixed(1)}`}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                      isActive
                        ? 'border-[var(--accent-pill-bg)] bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 opacity-80" />
                    <span>{agent.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* System Prompt */}
          <div className="border-t border-[var(--border-hairline)] pt-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="settings-system-prompt"
                className="text-xs font-semibold tracking-wide text-[var(--text-primary)]"
              >
                System Prompt
              </label>
              <button
                type="button"
                disabled={isDefaultPrompt && settings.agentId === 'general'}
                onClick={() => onSelectAgent(AGENTS[0])}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>

            <textarea
              id="settings-system-prompt"
              rows={3}
              value={settings.systemPrompt}
              onChange={(e) =>
                onUpdateSettings({
                  systemPrompt: e.target.value,
                  agentId: 'custom',
                })
              }
              placeholder={defaultSystemPrompt}
              className="w-full resize-y rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-primary)] placeholder-[var(--text-muted)] transition outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          {/* Temperature */}
          <div className="border-t border-[var(--border-hairline)] pt-5">
            <div className="mb-3 flex items-center justify-between">
              <label
                htmlFor="settings-temperature"
                className="text-xs font-semibold tracking-wide text-[var(--text-primary)]"
              >
                Temperature
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[var(--text-muted)]">
                  {getTemperatureLabel(settings.temperature)}
                </span>
                <span className="min-w-[2.5rem] rounded-md bg-[var(--bg-surface)] px-2 py-0.5 text-center font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {settings.temperature.toFixed(1)}
                </span>
              </div>
            </div>

            <input
              id="settings-temperature"
              type="range"
              min="0"
              max="1.5"
              step="0.1"
              value={settings.temperature}
              onChange={(e) =>
                onUpdateSettings({
                  temperature: parseFloat(e.target.value),
                  agentId: 'custom',
                })
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--border-strong)] accent-[var(--text-primary)] outline-none"
            />

            <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span>0.0 · Precise</span>
              <span>0.7 · Balanced</span>
              <span>1.5 · Creative</span>
            </div>
          </div>

          {/* Chat history storage */}
          <div className="border-t border-[var(--border-hairline)] pt-5">
            <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Data &amp; Chat History
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {conversationCount === 0
                    ? isCloudSynced
                      ? 'No saved conversations in Supabase.'
                      : 'No saved conversations in this browser.'
                    : `${conversationCount} saved ${
                        conversationCount === 1 ? 'conversation' : 'conversations'
                      } ${isCloudSynced ? 'synced to Supabase.' : 'stored locally.'}`}
                </p>
              </div>

              {!confirmingClear ? (
                <button
                  type="button"
                  disabled={conversationCount === 0}
                  onClick={() => setConfirmingClear(true)}
                  className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-transparent px-3 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear all</span>
                </button>
              ) : (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(false)}
                    className="inline-flex h-8 items-center justify-center rounded-full border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmClear}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3 text-xs font-semibold text-[var(--accent-pill-fg)] hover:opacity-90"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Confirm</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Creator Credit */}
          <div className="border-t border-[var(--border-hairline)] pt-5">
            <p className="mb-2.5 text-[10px] font-semibold tracking-[0.14em] text-[var(--text-muted)] uppercase">
              About ONE7 AI · Created By
            </p>

            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5">
                  <img
                    src="/logo.png"
                    alt="ONE7 AI"
                    className="block h-11 w-11 shrink-0 rounded-xl bg-black object-cover ring-1 ring-[var(--border-hairline)]"
                  />
                  <div>
                    <p className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                      SANJAY SURIYA E
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Creator &amp; Developer
                    </p>
                  </div>
                </div>

                <a
                  href="https://github.com/sanjaysuriya23"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
                >
                  <span>GitHub</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            {appBuild && (
              <p className="mt-2.5 text-center font-mono text-[10px] tracking-wider text-[var(--text-muted)]">
                Build {appBuild}
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[var(--border-hairline)] px-5 py-3.5">
          <span className="text-[11px] text-[var(--text-muted)]">
            Saved automatically
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-8 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
