import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  Info,
  Loader2,
  LogIn,
  LogOut,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { AGENTS } from '../data/agents'
import MemorySection from '../features/memory/MemorySection'
import { hapticLight, hapticWarning } from '../services/nativeBridge'

const THEME_OPTIONS = [
  { id: 'dark', label: 'Dark', desc: 'Neutral dark canvas' },
  { id: 'black', label: 'Pure Black', desc: 'True AMOLED black' },
  { id: 'light', label: 'Light', desc: 'Clean bright canvas' },
]

const STYLE_LANG_OPTIONS = [
  { id: 'auto', label: 'Auto' },
  { id: 'tanglish', label: 'Tanglish' },
  { id: 'english', label: 'English' },
  { id: 'tamil', label: 'Tamil' },
]

const STYLE_TONE_OPTIONS = [
  { id: 'casual', label: 'Casual' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'formal', label: 'Formal' },
]

const CHARACTERISTIC_GROUPS = [
  {
    key: 'personality',
    label: 'Personality',
    defaultValue: 'default',
    options: [
      { id: 'default', label: 'Default' },
      { id: 'friendly', label: 'Friendly' },
      { id: 'direct', label: 'Direct' },
      { id: 'mentor', label: 'Mentor' },
    ],
  },
  {
    key: 'warmth',
    label: 'Warmth',
    defaultValue: 'medium',
    options: [
      { id: 'low', label: 'Low' },
      { id: 'medium', label: 'Medium' },
      { id: 'high', label: 'High' },
    ],
  },
  {
    key: 'enthusiasm',
    label: 'Enthusiasm',
    defaultValue: 'low',
    options: [
      { id: 'low', label: 'Low' },
      { id: 'medium', label: 'Medium' },
      { id: 'high', label: 'High' },
    ],
  },
  {
    key: 'response_length',
    label: 'Length',
    defaultValue: 'balanced',
    options: [
      { id: 'concise', label: 'Concise' },
      { id: 'balanced', label: 'Balanced' },
      { id: 'detailed', label: 'Detailed' },
    ],
  },
  {
    key: 'formatting',
    label: 'Formatting',
    defaultValue: 'clean',
    options: [
      { id: 'clean', label: 'Clean' },
      { id: 'structured', label: 'Structured' },
      { id: 'minimal', label: 'Minimal' },
    ],
  },
  {
    key: 'emoji_usage',
    label: 'Emoji',
    defaultValue: 'low',
    options: [
      { id: 'none', label: 'None' },
      { id: 'low', label: 'Low' },
      { id: 'medium', label: 'Medium' },
    ],
  },
]

const PAGE_TITLES = {
  root: 'Settings',
  appearance: 'Appearance',
  personalization: 'Personalization',
  data: 'Data Controls',
  advanced: 'Advanced',
  about: 'About',
}

function getThemeLabel(id) {
  return THEME_OPTIONS.find((t) => t.id === id)?.label || 'Dark'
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

function getTemperatureLabel(value) {
  if (value <= 0.3) return 'Precise'
  if (value <= 0.9) return 'Balanced'
  return 'Creative'
}

function NicknameRow({ initialNickname, isCloudSynced, onSaveNickname }) {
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
    <form onSubmit={handleSubmit} className="space-y-2">
      <div className="flex items-center justify-between">
        <label
          htmlFor="settings-nickname-input"
          className="text-[15px] font-medium text-[var(--text-primary)]"
        >
          Nickname
        </label>
        <span className="text-xs text-[var(--text-muted)]">
          {savedNotice ? 'Saved' : isCloudSynced ? 'Synced' : 'On this device'}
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
          className="h-10 min-w-0 flex-1 rounded-xl bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save'}
        </button>
      </div>
      {error && (
        <p className="flex items-start gap-1.5 text-xs text-[var(--text-muted)]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </form>
  )
}

function SettingsRow({ icon: Icon, label, value, onClick }) {
  return (
    <button
      type="button"
      onClick={() => {
        hapticLight()
        onClick?.()
      }}
      className="flex w-full items-center justify-between gap-3 py-4 text-left transition hover:opacity-80 active:opacity-65"
    >
      <span className="flex min-w-0 items-center gap-3.5">
        <Icon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.7} />
        <span className="truncate text-[15px] font-normal text-[var(--text-primary)]">
          {label}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-[14px] text-[var(--text-muted)]">
        {value && <span>{value}</span>}
        <ChevronRight className="h-4 w-4 opacity-60" strokeWidth={1.7} />
      </span>
    </button>
  )
}

export default function SettingsModal({
  isOpen,
  settings,
  stylePrefs = { language_mode: 'auto', tone: 'casual' },
  onChangeStylePrefs,
  theme = 'dark',
  subPage = 'root',
  onSubPageChange,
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
  onExportAllData,
  onClearAllChats,
  onOpenAuth,
  onSignOut,
  onDeleteAccount,
  onDeleteConfirmChange,
  deleteConfirmOpenExternal,
}) {
  const [confirmingClear, setConfirmingClear] = useState(false)
  const [exportingData, setExportingData] = useState(false)
  const [exportDone, setExportDone] = useState(false)
  const [showDeleteConfirmInternal, setShowDeleteConfirmInternal] = useState(false)
  const [deletePhrase, setDeletePhrase] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [accountError, setAccountError] = useState('')

  const setView = (next) => onSubPageChange?.(next)

  const showDeleteConfirm =
    typeof deleteConfirmOpenExternal === 'boolean'
      ? deleteConfirmOpenExternal
      : showDeleteConfirmInternal

  const setShowDeleteConfirm = (next) => {
    if (typeof onDeleteConfirmChange === 'function') onDeleteConfirmChange(next)
    else setShowDeleteConfirmInternal(next)
  }

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (subPage !== 'root') {
          onSubPageChange?.('root')
        } else {
          setConfirmingClear(false)
          setDeletePhrase('')
          setAccountError('')
          if (typeof onDeleteConfirmChange === 'function') onDeleteConfirmChange(false)
          else setShowDeleteConfirmInternal(false)
          onClose()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, subPage, onClose, onDeleteConfirmChange, onSubPageChange])

  if (!isOpen || typeof document === 'undefined') return null

  const isDefaultPrompt = settings.systemPrompt.trim() === defaultSystemPrompt.trim()
  const displayName = user ? getDisplayName(user) : nickname || 'Guest'
  const avatarInitial = displayName ? displayName[0].toUpperCase() : 'O'

  const handleBack = () => {
    hapticLight()
    if (subPage !== 'root') {
      setConfirmingClear(false)
      setShowDeleteConfirm(false)
      setView('root')
      return
    }
    setConfirmingClear(false)
    setShowDeleteConfirm(false)
    setDeletePhrase('')
    setAccountError('')
    onClose()
  }

  const handleConfirmClear = () => {
    hapticWarning()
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
      className="fixed inset-0 z-[9999] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] animate-fade-up"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-page-title"
    >
      {/* Simple native full-screen Top Bar */}
      <header className="shrink-0 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center gap-3 px-3 sm:px-5">
          <button
            type="button"
            onClick={handleBack}
            aria-label={subPage === 'root' ? 'Close settings' : 'Back to settings'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.8} />
          </button>
          <h1
            id="settings-page-title"
            className="text-[18px] font-semibold tracking-tight text-[var(--text-primary)]"
          >
            {PAGE_TITLES[subPage] || 'Settings'}
          </h1>
        </div>
      </header>

      {/* Scrollable full-screen body */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-2xl px-5 pt-2">
          {subPage === 'root' && (
            <>
              {/* Account Row */}
              <div className="mb-6">
                {user ? (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] text-sm font-semibold text-[var(--accent-pill-fg)]">
                        {avatarInitial}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium text-[var(--text-primary)]">
                          {displayName}
                        </p>
                        <p className="truncate text-[13px] text-[var(--text-muted)]">
                          {user.email}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        hapticLight()
                        onSignOut?.()
                        onClose()
                      }}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign out</span>
                    </button>
                  </div>
                ) : isSupabaseConfigured ? (
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight()
                      onClose()
                      onOpenAuth?.('signin')
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[var(--bg-surface)] px-4 py-3.5 text-left transition hover:bg-[var(--bg-elevated)]"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]">
                        <LogIn className="h-4.5 w-4.5" strokeWidth={1.8} />
                      </div>
                      <div>
                        <p className="text-[15px] font-medium text-[var(--text-primary)]">
                          Sign in to sync chats
                        </p>
                        <p className="text-[13px] text-[var(--text-muted)]">
                          Keep history across devices
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                  </button>
                ) : (
                  <p className="py-2 text-[13px] text-[var(--text-muted)]">
                    Cloud sync is not configured on this device.
                  </p>
                )}
              </div>

              {/* General Group — clean flat hairline-separated rows */}
              <div>
                <p className="mb-1 text-[11px] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
                  General
                </p>
                <div className="divide-y divide-[var(--border-hairline)]">
                  <SettingsRow
                    icon={Palette}
                    label="Appearance"
                    value={getThemeLabel(theme)}
                    onClick={() => setView('appearance')}
                  />
                  <SettingsRow
                    icon={Sparkles}
                    label="Personalization"
                    onClick={() => setView('personalization')}
                  />
                  <SettingsRow
                    icon={Database}
                    label="Data Controls"
                    onClick={() => setView('data')}
                  />
                  <SettingsRow
                    icon={SlidersHorizontal}
                    label="Advanced"
                    onClick={() => setView('advanced')}
                  />
                  <SettingsRow
                    icon={Info}
                    label="About ONE7 AI"
                    onClick={() => setView('about')}
                  />
                </div>
              </div>
            </>
          )}

          {subPage === 'appearance' && (
            <div className="divide-y divide-[var(--border-hairline)]">
              {THEME_OPTIONS.map((opt) => {
                const isSelected = theme === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      hapticLight()
                      onChangeTheme?.(opt.id)
                    }}
                    className="flex w-full items-center justify-between gap-4 py-4 text-left transition hover:opacity-85"
                  >
                    <div>
                      <p className="text-[15px] font-medium text-[var(--text-primary)]">
                        {opt.label}
                      </p>
                      <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
                        {opt.desc}
                      </p>
                    </div>
                    {isSelected && (
                      <Check
                        className="h-5 w-5 shrink-0 text-[var(--text-primary)]"
                        strokeWidth={2.2}
                      />
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {subPage === 'personalization' && (
            <div className="space-y-8 py-2">
              <NicknameRow
                key={`${isOpen ? 'open' : 'closed'}-${user?.id || 'guest'}`}
                initialNickname={nickname}
                isCloudSynced={isCloudSynced}
                onSaveNickname={onSaveNickname}
              />

              {/* Communication Style */}
              <div className="space-y-4 border-t border-[var(--border-hairline)] pt-6">
                <p className="text-[11px] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
                  Communication style
                </p>

                <div>
                  <p className="mb-2 text-[14px] font-medium text-[var(--text-primary)]">
                    Language
                  </p>
                  <div className="grid grid-cols-4 gap-1 rounded-full bg-[var(--bg-surface)] p-1">
                    {STYLE_LANG_OPTIONS.map((opt) => {
                      const active = (stylePrefs?.language_mode || 'auto') === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            hapticLight()
                            onChangeStylePrefs?.({ ...stylePrefs, language_mode: opt.id })
                          }}
                          className={`h-8 rounded-full text-xs font-medium transition ${
                            active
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

                <div>
                  <p className="mb-2 text-[14px] font-medium text-[var(--text-primary)]">
                    Tone
                  </p>
                  <div className="grid grid-cols-3 gap-1 rounded-full bg-[var(--bg-surface)] p-1">
                    {STYLE_TONE_OPTIONS.map((opt) => {
                      const active = (stylePrefs?.tone || 'casual') === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            hapticLight()
                            onChangeStylePrefs?.({ ...stylePrefs, tone: opt.id })
                          }}
                          className={`h-8 rounded-full text-xs font-medium transition ${
                            active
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

                {/* Characteristics (model-independent across Groq / Gemini / OpenRouter) */}
                <div className="space-y-3.5 border-t border-[var(--border-hairline)] pt-4">
                  <p className="text-[11px] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
                    Characteristics
                  </p>
                  {CHARACTERISTIC_GROUPS.map((group) => {
                    const currentVal = stylePrefs?.[group.key] || group.defaultValue
                    const colsClass =
                      group.options.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
                    return (
                      <div key={group.key}>
                        <p className="mb-1.5 text-[13.5px] font-medium text-[var(--text-primary)]">
                          {group.label}
                        </p>
                        <div className={`grid ${colsClass} gap-1 rounded-full bg-[var(--bg-surface)] p-1`}>
                          {group.options.map((opt) => {
                            const active = currentVal === opt.id
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  hapticLight()
                                  onChangeStylePrefs?.({
                                    ...stylePrefs,
                                    [group.key]: opt.id,
                                  })
                                }}
                                className={`h-8 rounded-full text-xs font-medium transition ${
                                  active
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
                    )
                  })}
                </div>
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-6">
                <MemorySection
                  memories={memories}
                  memoryEnabled={memoryEnabled}
                  onToggleMemoryEnabled={onToggleMemoryEnabled}
                  onAddMemory={onAddMemory}
                  onUpdateMemory={onUpdateMemory}
                  onDeleteMemory={onDeleteMemory}
                />
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-6">
                <p className="mb-2 text-[11px] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
                  Response style
                </p>
                <div className="divide-y divide-[var(--border-hairline)]">
                  {AGENTS.map((agent) => {
                    const isSelected = settings.agentId === agent.id
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => {
                          hapticLight()
                          onSelectAgent(agent)
                        }}
                        className="flex w-full items-center justify-between gap-4 py-3.5 text-left transition hover:opacity-85"
                      >
                        <div className="min-w-0">
                          <p className="text-[15px] font-medium text-[var(--text-primary)]">
                            {agent.name}
                          </p>
                          <p className="mt-0.5 truncate text-[13px] text-[var(--text-muted)]">
                            {agent.tagline}
                          </p>
                        </div>
                        {isSelected && (
                          <Check
                            className="h-4.5 w-4.5 shrink-0 text-[var(--text-primary)]"
                            strokeWidth={2.2}
                          />
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {subPage === 'data' && (
            <div className="divide-y divide-[var(--border-hairline)]">
              {onExportAllData && (
                <div className="py-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-[15px] font-medium text-[var(--text-primary)]">
                        Export all data
                      </p>
                      <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
                        Download chats, projects, memories, skills &amp; Space metadata (.json)
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={exportingData}
                      onClick={async () => {
                        hapticLight()
                        setExportingData(true)
                        setExportDone(false)
                        try {
                          const ok = await onExportAllData()
                          if (ok) {
                            setExportDone(true)
                            setTimeout(() => setExportDone(false), 2200)
                          }
                        } finally {
                          setExportingData(false)
                        }
                      }}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-4 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-45"
                    >
                      {exportingData ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : exportDone ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>{exportDone ? 'Exported' : 'Export'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="py-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[15px] font-medium text-[var(--text-primary)]">
                      Clear chat history
                    </p>
                    <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
                      {conversationCount === 0
                        ? isCloudSynced
                          ? 'No saved conversations in your account.'
                          : 'No saved conversations on this device.'
                        : `${conversationCount} ${
                            conversationCount === 1 ? 'conversation' : 'conversations'
                          } ${isCloudSynced ? 'synced to your account.' : 'on this device.'}`}
                    </p>
                  </div>

                  {!confirmingClear ? (
                    <button
                      type="button"
                      disabled={conversationCount === 0}
                      onClick={() => setConfirmingClear(true)}
                      className="inline-flex h-9 shrink-0 items-center rounded-full bg-[var(--bg-surface)] px-4 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-35"
                    >
                      Clear
                    </button>
                  ) : (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmingClear(false)}
                        className="h-9 rounded-full px-3 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmClear}
                        className="h-9 rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)]"
                      >
                        Confirm
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {user && (
                <div className="py-4">
                  {!showDeleteConfirm ? (
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-[15px] font-medium text-[var(--text-primary)]">
                          Delete account
                        </p>
                        <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
                          Permanently remove your account and synced chats
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowDeleteConfirm(true)
                          setAccountError('')
                        }}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-4 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-1">
                      <p className="text-sm text-[var(--text-primary)]">
                        Type <span className="font-mono font-bold">DELETE</span> to
                        permanently remove your account.
                      </p>
                      {accountError && (
                        <p className="text-xs text-[var(--text-muted)]">{accountError}</p>
                      )}
                      <input
                        type="text"
                        value={deletePhrase}
                        onChange={(e) => setDeletePhrase(e.target.value)}
                        placeholder="Type DELETE to confirm"
                        className="h-10 w-full rounded-xl bg-[var(--bg-surface)] px-3.5 font-mono text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowDeleteConfirm(false)
                            setDeletePhrase('')
                            setAccountError('')
                          }}
                          className="h-9 rounded-full px-4 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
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
                          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)] disabled:opacity-40"
                        >
                          {deletingAccount && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>Permanently Delete</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {subPage === 'advanced' && (
            <div className="space-y-7 py-2">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label
                    htmlFor="settings-system-prompt"
                    className="text-[15px] font-medium text-[var(--text-primary)]"
                  >
                    System prompt
                  </label>
                  <button
                    type="button"
                    disabled={isDefaultPrompt && settings.agentId === 'general'}
                    onClick={() => onSelectAgent(AGENTS[0])}
                    className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] transition hover:text-[var(--text-primary)] disabled:opacity-35"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                </div>
                <textarea
                  id="settings-system-prompt"
                  rows={5}
                  value={settings.systemPrompt}
                  onChange={(e) =>
                    onUpdateSettings({
                      systemPrompt: e.target.value,
                      agentId: 'custom',
                    })
                  }
                  placeholder={defaultSystemPrompt}
                  className="w-full resize-y rounded-2xl bg-[var(--bg-surface)] px-4 py-3 text-sm leading-relaxed text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
                />
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-6">
                <div className="mb-3 flex items-center justify-between">
                  <label
                    htmlFor="settings-temperature"
                    className="text-[15px] font-medium text-[var(--text-primary)]"
                  >
                    Temperature
                  </label>
                  <span className="text-sm text-[var(--text-muted)]">
                    {getTemperatureLabel(settings.temperature)} ·{' '}
                    <span className="font-mono text-[var(--text-primary)]">
                      {settings.temperature.toFixed(1)}
                    </span>
                  </span>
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
                <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>Precise</span>
                  <span>Balanced</span>
                  <span>Creative</span>
                </div>
              </div>
            </div>
          )}

          {subPage === 'about' && (
            <div className="flex flex-col items-center py-10 text-center">
              <img
                src="/logo.png"
                alt="ONE7 AI"
                className="h-16 w-16 rounded-2xl bg-black object-cover"
              />
              <h2 className="mt-4 text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                ONE7 AI
              </h2>
              <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                SANJAY SURIYA E
              </p>
              <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                Creator &amp; Developer
              </p>
              <a
                href="https://github.com/sanjaysuriya23"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[var(--bg-surface)] px-5 text-sm font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
              >
                <span>GitHub</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              {appBuild && (
                <p className="mt-6 font-mono text-xs text-[var(--text-muted)]">
                  Build {appBuild}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
