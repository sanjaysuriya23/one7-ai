import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import {
  AlertCircle,
  Archive,
  ArrowUp,
  AudioLines,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Clock,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Folder,
  Globe,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Loader2,
  Menu,
  Mic,
  Microscope,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  Square,
  SquarePen,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  Wand2,
  X,
} from 'lucide-react'
import AttachmentSheet from './components/AttachmentSheet'
import AuthModal from './components/AuthModal'
import BottomNav from './components/BottomNav'
import CanvasPreviewModal from './components/CanvasPreviewModal'
import ChatSidebar from './components/ChatSidebar'
import LibraryView from './components/LibraryView'
import LiveVoiceOverlay from './components/LiveVoiceOverlay'
import MeetingsView from './components/MeetingsView'
import ModelPicker from './components/ModelPicker'
import MoreView from './components/MoreView'
import ProjectsView from './components/ProjectsView'
import ResultBlockRenderer from './components/ResultBlockRenderer'
import ScheduledView from './components/ScheduledView'
import SearchView from './components/SearchView'
import SettingsModal from './components/SettingsModal'
import SkillsView from './components/SkillsView'
import SpaceView from './components/SpaceView'
import { analyzeDataFile } from './features/analysis/dataAnalyzer'
import {
  createSkill,
  loadSkills,
  saveSkills,
} from './features/skills/skillsStore'
import {
  deleteLibraryItem,
  listLibraryItems,
  saveLibraryItem,
  toggleLibraryFavorite,
} from './services/libraryStore'
import {
  deleteSpaceArtifact,
  listSpaceArtifacts,
  saveSpaceArtifact,
} from './features/space/spaceStore'
import {
  attachNotificationTapListener,
  cancelTaskNotification,
  findDueScheduledPrompts,
  getTodayKey,
  loadScheduledPrompts,
  saveScheduledPrompts,
  scheduleTaskNotification,
} from './services/scheduler'
import ProjectModal from './features/projects/ProjectModal'
import {
  deleteCloudProject,
  deleteCloudProjectFile,
  deleteProjectFilesLocal,
  fetchCloudProjects,
  getProjectFilesLocal,
  loadChatProjectMap,
  loadProjectsLocal,
  saveChatProjectMap,
  saveProjectFilesLocal,
  saveProjectsLocal,
  uploadCloudProjectFile,
  upsertCloudProject,
} from './features/projects/projectStore'
import {
  deleteCloudMemory,
  fetchCloudMemories,
  loadMemoriesLocal,
  loadMemoryEnabledLocal,
  saveMemoriesLocal,
  saveMemoryEnabledLocal,
  upsertCloudMemory,
} from './features/memory/memoryStore'
import { detectMemorableFact } from './features/memory/memoryDetect'
import {
  DEFAULT_AGENT_ID,
  DEFAULT_SYSTEM_PROMPT,
  getAgentById,
} from './data/agents'
import {
  DEFAULT_MODEL,
  MODELS,
  getModelMeta,
  getValidModelId,
  mergeRemoteModels,
} from './data/models'
import {
  clearAllCloudConversations,
  deleteCloudConversation,
  fetchCloudConversations,
  insertCloudMessage,
  updateCloudConversation,
  upsertCloudConversation,
} from './lib/chatSync'
import {
  applyModelExhausted,
  applyModelUsage,
  buildQuotaExhaustedMessage,
  estimateTokens,
  getModelQuotaStatus,
  loadQuotaMap,
  saveQuotaMap,
} from './lib/quota'
import {
  clearAllChatDocs,
  deleteChatDocs,
  getChatDocs,
  saveChatDocs,
} from './docStore'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import {
  getAudioFileExtension,
  getMicrophoneErrorMessage,
  getPreferredAudioMimeType,
  isMediaRecorderSupported,
} from './lib/voice'
import {
  exportConversationFile,
  hapticLight,
  hapticMedium,
  hapticSuccess,
  hapticWarning,
  isSpeechSupported,
  shareImageDataUrl,
  shareMessageText,
  speakText,
  stopSpeaking,
} from './services/nativeBridge'

const DEFAULT_DOCUMENT_PROMPT = 'Analyze this file and summarize the key points.'
const DEFAULT_IMAGE_PROMPT = 'Analyze this image and describe the key details clearly.'
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

function formatFileSize(bytes) {
  const value = Number(bytes) || 0
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

async function compressImageIfNeeded(file) {
  if (!file || !file.type?.startsWith('image/')) return file
  if (file.size <= 1.8 * 1024 * 1024) return file

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new window.Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const maxDim = 1600
      let { width, height } = img
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height)
        width = Math.round(width * scale)
        height = Math.round(height * scale)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(file)
        return
      }
      ctx.drawImage(img, 0, 0, width, height)
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file)
            return
          }
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'image'
          resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }))
        },
        'image/jpeg',
        0.84,
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(file)
    }
    img.src = objectUrl
  })
}

const APP_BUILD = '2026.12.25-r9'
const THEME_STORAGE_KEY = 'one7_ai_theme_v1'
const PINNED_TOOLS_STORAGE_KEY = 'one7_ai_pinned_tools_v1'
const STYLE_PREFS_STORAGE_KEY = 'one7_ai_style_prefs_v1'
const AUTO_LISTEN_STORAGE_KEY = 'one7_ai_auto_listen_v1'
const PREWARM_DEBOUNCE_MS = 3 * 60 * 1000

function loadAutoListen() {
  try {
    const raw = localStorage.getItem(AUTO_LISTEN_STORAGE_KEY)
    return raw === null ? true : raw !== 'false'
  } catch {
    return true
  }
}

const DEFAULT_STYLE_PREFS = {
  language_mode: 'auto',
  tone: 'casual',
  personality: 'default',
  warmth: 'medium',
  enthusiasm: 'low',
  response_length: 'balanced',
  formatting: 'clean',
  emoji_usage: 'low',
}

function loadStylePrefs() {
  try {
    const raw = localStorage.getItem(STYLE_PREFS_STORAGE_KEY)
    if (!raw) return DEFAULT_STYLE_PREFS
    const parsed = JSON.parse(raw)
    return {
      language_mode: typeof parsed?.language_mode === 'string' ? parsed.language_mode : 'auto',
      tone: typeof parsed?.tone === 'string' ? parsed.tone : 'casual',
      personality: typeof parsed?.personality === 'string' ? parsed.personality : 'default',
      warmth: typeof parsed?.warmth === 'string' ? parsed.warmth : 'medium',
      enthusiasm: typeof parsed?.enthusiasm === 'string' ? parsed.enthusiasm : 'low',
      response_length:
        typeof parsed?.response_length === 'string' ? parsed.response_length : 'balanced',
      formatting: typeof parsed?.formatting === 'string' ? parsed.formatting : 'clean',
      emoji_usage: typeof parsed?.emoji_usage === 'string' ? parsed.emoji_usage : 'low',
    }
  } catch {
    return DEFAULT_STYLE_PREFS
  }
}

const HOME_SUGGESTIONS = [
  { id: 'explain', icon: Lightbulb, text: 'Explain a complex topic simply' },
  { id: 'code', icon: Code2, text: 'Debug or write clean code' },
  { id: 'study', icon: BookOpen, text: 'Turn notes into exam-ready answers' },
]

function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark' || saved === 'black' || saved === 'light') return saved
  } catch {
    // Ignore storage errors
  }
  return 'dark'
}

function loadPinnedTools() {
  try {
    const raw = localStorage.getItem(PINNED_TOOLS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((id) => typeof id === 'string').slice(0, 2)
      : []
  } catch {
    return []
  }
}
const DEFAULT_API_BASE = import.meta.env.PROD
  ? 'https://one7-ai-api.onrender.com'
  : 'http://localhost:5000'
const API_BASE = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, '')
const HEALTH_POLL_INTERVAL_MS = 10000
const RENDER_KEEPALIVE_INTERVAL_MS = 9 * 60 * 1000
const STREAM_FLUSH_INTERVAL_MS = 32
const CLIENT_FETCH_TIMEOUT_MS = 45000
const STREAM_STALL_TIMEOUT_MS = 22000
const STORAGE_KEY = 'one7_ai_conversations_v1'
const SETTINGS_STORAGE_KEY = 'one7_ai_settings_v1'
const NICKNAME_STORAGE_KEY = 'one7_nickname'
const DEFAULT_TEMPERATURE = 0.55
const EMPTY_MESSAGES = []
const EMPTY_DOCS = []

function InlineSteerForm({ activeResearchId, steerNotice, onSteer }) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

  const handleSteerSubmit = async (e) => {
    e.preventDefault()
    const clean = draft.trim()
    if (!clean || sending || !activeResearchId) return
    setSending(true)
    try {
      const ok = await onSteer?.(clean)
      if (ok) setDraft('')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mb-2.5 max-w-md space-y-1.5">
      <form onSubmit={handleSteerSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          maxLength={300}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Refine research mid-run…"
          aria-label="Refine research mid-run"
          className="h-8 min-w-0 flex-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className="inline-flex h-8 shrink-0 items-center rounded-full bg-[var(--accent-pill-bg)] px-3 text-[11px] font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 disabled:opacity-40"
        >
          {sending ? '…' : 'Steer'}
        </button>
      </form>
      {steerNotice && (
        <p className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 text-[10.5px] text-[var(--text-muted)]">
          <Check className="h-3 w-3 text-[var(--text-primary)]" />
          <span>{steerNotice}</span>
        </p>
      )}
    </div>
  )
}

const ChatMessageRow = memo(function ChatMessageRow({
  msg,
  isCopied,
  isSpeaking,
  isStreaming,
  canSpeak,
  isTemporary = false,
  memorySuggestion = null,
  memorySuggestionSaved = false,
  onSaveMemorySuggestion,
  onDismissMemorySuggestion,
  onCopy,
  onShare,
  onSpeak,
  onRetry,
  onEditResend,
  onRegenerate,
  onFeedback,
  onRemember,
  onPreviewCode,
  onSaveGeneratedImage,
  onSaveFlashcardDeck,
  onSwitchVersion,
  onSwitchModel,
  activeResearchId = null,
  steerNotice = '',
  onSteerResearch,
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [editDraft, setEditDraft] = useState('')
  const versionList = Array.isArray(msg.versions) ? msg.versions : []
  const versionCount = versionList.length
  const activeVersionIdx =
    versionCount > 0
      ? Math.min(
          Math.max(0, Number.isInteger(msg.activeVersionIndex) ? msg.activeVersionIndex : versionCount - 1),
          versionCount - 1,
        )
      : 0

  const startEdit = () => {
    setEditDraft(msg.content || '')
    setIsEditing(true)
  }

  const cancelEdit = () => {
    setIsEditing(false)
    setEditDraft('')
  }

  const submitEdit = (e) => {
    e?.preventDefault?.()
    const cleaned = editDraft.trim()
    if (!cleaned || isStreaming) return
    setIsEditing(false)
    onEditResend?.(msg.id, cleaned)
  }

  if (msg.role === 'user') {
    if (isEditing) {
      return (
        <div className="flex justify-end animate-fade-up">
          <form
            onSubmit={submitEdit}
            className="w-full max-w-[92%] rounded-[22px] border border-[var(--border-strong)] bg-[var(--bg-bubble)] p-3.5 sm:max-w-[78%]"
          >
            <textarea
              autoFocus
              rows={Math.min(8, Math.max(2, editDraft.split('\n').length))}
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') cancelEdit()
              }}
              aria-label="Edit message"
              className="w-full resize-y bg-transparent text-[15px] leading-relaxed text-[var(--text-primary)] outline-none placeholder-[var(--text-muted)]"
            />
            <div className="mt-2.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={cancelEdit}
                className="inline-flex h-8 items-center rounded-full border border-[var(--border-strong)] px-3 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!editDraft.trim() || isStreaming}
                className="inline-flex h-8 items-center rounded-full bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Save &amp; Send
              </button>
            </div>
          </form>
        </div>
      )
    }

    return (
      <div className="group flex flex-col items-end animate-fade-up">
        <div className="max-w-[82%] rounded-[22px] bg-[var(--bg-bubble)] px-4 py-2.5 text-[15px] leading-[1.55] whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[var(--text-primary)] sm:max-w-[72%]">
          {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {msg.attachments.map((att) => (
                <div
                  key={att.id || att.name}
                  className="inline-flex max-w-full items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                >
                  {att.type === 'image' && att.dataUrl ? (
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="h-5 w-5 shrink-0 rounded object-cover"
                    />
                  ) : att.type === 'image' ? (
                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  )}
                  <span className="max-w-[160px] truncate font-medium">
                    {att.name}
                  </span>
                  {att.size ? (
                    <span className="shrink-0 text-[var(--text-muted)]">
                      {formatFileSize(att.size)}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          )}
          {msg.content}
        </div>
        {!isStreaming && (
          <div className="mt-1 flex flex-wrap items-center justify-end gap-1 opacity-70 transition md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100">
            {versionCount > 1 && (
              <div className="mr-1 inline-flex items-center gap-0.5 rounded-full bg-[var(--bg-surface)] px-1 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                <button
                  type="button"
                  disabled={activeVersionIdx <= 0}
                  onClick={() => onSwitchVersion?.(msg.id, -1)}
                  aria-label="Previous version"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full transition hover:text-[var(--text-primary)] disabled:opacity-30"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <span className="px-0.5 tabular-nums">
                  {activeVersionIdx + 1} / {versionCount}
                </span>
                <button
                  type="button"
                  disabled={activeVersionIdx >= versionCount - 1}
                  onClick={() => onSwitchVersion?.(msg.id, 1)}
                  aria-label="Next version"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full transition hover:text-[var(--text-primary)] disabled:opacity-30"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )}
            {!isTemporary && msg.content && (
              <button
                type="button"
                onClick={() => onRemember?.(msg.content)}
                title="Save to memory"
                aria-label="Remember this message"
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Bookmark className="h-3 w-3" />
                <span>Remember</span>
              </button>
            )}
            <button
              type="button"
              onClick={startEdit}
              title="Edit and resend"
              aria-label="Edit and resend message"
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Pencil className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>
        )}
        {!isTemporary && memorySuggestion && (
          <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]">
            {memorySuggestionSaved ? (
              <span className="inline-flex items-center gap-1 text-[var(--text-primary)]">
                <Check className="h-3 w-3" />
                <span>Saved</span>
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onSaveMemorySuggestion?.(msg.id, memorySuggestion)}
                  className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)] hover:opacity-80"
                >
                  <Bookmark className="h-3 w-3" />
                  <span>Save to Memory?</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDismissMemorySuggestion?.(msg.id)}
                  aria-label="Dismiss memory suggestion"
                  className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    )
  }

  if (msg.isQuotaNotice) {
    return (
      <div className="flex flex-col items-start animate-fade-up">
        <div className="max-w-3xl text-[15px] leading-[1.6] text-[var(--text-primary)]">
          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
          <button
            type="button"
            onClick={onSwitchModel}
            className="mt-3 inline-flex h-9 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] px-4 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 active:scale-[0.97]"
          >
            Switch Model
          </button>
        </div>
      </div>
    )
  }

  if (msg.isError) {
    return (
      <div className="flex items-start gap-2.5 animate-fade-up">
        <AlertCircle className="mt-1 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
        <div className="max-w-3xl text-[15px] leading-[1.6] text-[var(--text-primary)]">
          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
          {msg.retryText && (
            <button
              type="button"
              disabled={isStreaming}
              onClick={() => onRetry(msg.retryText, msg.id)}
              className="mt-2.5 inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      </div>
    )
  }

  /* ChatGPT-style bubbleless assistant response reading column */
  return (
    <div className="group flex w-full flex-col items-start animate-fade-up">
      <div className="w-full min-w-0 max-w-3xl">
        {(msg.searchingWeb || msg.researchStep) && (
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-muted)] animate-pulse">
            {msg.researchStep ? (
              <Microscope className="h-3 w-3 shrink-0" />
            ) : (
              <Globe className="h-3 w-3 shrink-0" />
            )}
            <span className="truncate max-w-[260px]">
              {msg.researchStep || 'Searching the web…'}
            </span>
          </div>
        )}

        {msg.streaming && msg.researchStep && activeResearchId && (
          <InlineSteerForm
            activeResearchId={activeResearchId}
            steerNotice={steerNotice}
            onSteer={onSteerResearch}
          />
        )}

        {msg.wakingUp && !msg.content && (
          <p className="mb-1 text-xs text-[var(--text-muted)] animate-pulse">
            Waking up server…
          </p>
        )}

        {msg.creatingImage && (
          <div className="mb-2 flex w-full max-w-sm flex-col gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex h-48 w-full items-center justify-center rounded-xl bg-[var(--bg-elevated)] animate-pulse">
              <ImageIcon className="h-7 w-7 text-[var(--text-muted)]" strokeWidth={1.4} />
            </div>
            <p className="text-xs text-[var(--text-muted)]">Creating image…</p>
          </div>
        )}

        {msg.generatedImage?.dataUrl && (
          <div className="mb-2 w-full max-w-md">
            <img
              src={msg.generatedImage.dataUrl}
              alt={msg.generatedImage.prompt || 'Generated image'}
              className="block max-w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] object-contain"
            />
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSaveGeneratedImage?.(msg.generatedImage)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Save / Share</span>
              </button>
            </div>
          </div>
        )}

        <div className="block w-full max-w-full overflow-hidden">
          <ResultBlockRenderer
            blocks={msg.blocks}
            content={msg.content}
            streaming={Boolean(msg.streaming)}
            onPreviewCode={onPreviewCode}
            onSaveFlashcardDeck={onSaveFlashcardDeck}
          />
        </div>

        {Array.isArray(msg.sources) && msg.sources.length > 0 && (
          <div className="mt-3 flex w-full max-w-full gap-2 overflow-x-auto pb-1">
            {msg.sources.map((src, idx) => (
              <a
                key={src.url || idx}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group/src flex shrink-0 items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-left transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
              >
                <span className="inline-flex h-4 min-w-[18px] items-center justify-center rounded-full bg-[var(--accent-pill-bg)] px-1 font-mono text-[10px] font-bold text-[var(--accent-pill-fg)]">
                  {src.id ?? idx + 1}
                </span>
                <span className="max-w-[140px] truncate text-[11px] font-medium text-[var(--text-primary)]">
                  {src.domain || src.title || 'source'}
                </span>
                <ExternalLink className="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />
              </a>
            ))}
          </div>
        )}

        {msg.error && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
            <span className="flex min-w-0 items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <span className="whitespace-pre-wrap break-words">
                {msg.error}
              </span>
            </span>
            {msg.retryText && (
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => onRetry(msg.retryText, msg.id)}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[var(--accent-pill-bg)] px-3 text-[11px] font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 disabled:opacity-40"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {!msg.streaming && msg.content && (
          <div className="mt-2 flex flex-wrap items-center gap-0.5 text-[var(--text-muted)]">
            {versionCount > 1 && (
              <div className="mr-1.5 inline-flex items-center gap-0.5 rounded-full bg-[var(--bg-surface)] px-1 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                <button
                  type="button"
                  disabled={activeVersionIdx <= 0}
                  onClick={() => onSwitchVersion?.(msg.id, -1)}
                  aria-label="Previous version"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full transition hover:text-[var(--text-primary)] disabled:opacity-30"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <span className="px-0.5 tabular-nums">
                  {activeVersionIdx + 1} / {versionCount}
                </span>
                <button
                  type="button"
                  disabled={activeVersionIdx >= versionCount - 1}
                  onClick={() => onSwitchVersion?.(msg.id, 1)}
                  aria-label="Next version"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full transition hover:text-[var(--text-primary)] disabled:opacity-30"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => onCopy(msg.id, msg.content)}
              aria-label="Copy response"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {isCopied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {canSpeak && (
              <button
                type="button"
                onClick={() => onSpeak(msg.id, msg.content)}
                aria-label={isSpeaking ? 'Stop reading aloud' : 'Read message aloud'}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
                  isSpeaking ? 'text-[var(--text-primary)]' : ''
                }`}
              >
                {isSpeaking ? (
                  <>
                    <Square className="h-2.5 w-2.5 fill-current" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3 w-3" />
                    <span>Speak</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onShare?.(msg.content)}
              title="Share response"
              aria-label="Share response"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-white/45 transition hover:bg-[#141414] hover:text-white"
            >
              <Share2 className="h-3 w-3" />
              <span>Share</span>
            </button>

            <button
              type="button"
              disabled={isStreaming}
              onClick={() => onRegenerate?.(msg.id)}
              title="Regenerate with selected model"
              aria-label="Regenerate response"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-white/45 transition hover:bg-[#141414] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Regenerate</span>
            </button>

            <button
              type="button"
              onClick={() => onFeedback?.(msg.id, msg.feedback === 'up' ? null : 'up')}
              title="Helpful"
              aria-label="Thumbs up"
              aria-pressed={msg.feedback === 'up'}
              className={`inline-flex items-center rounded-md p-1 transition hover:bg-[#141414] hover:text-white ${
                msg.feedback === 'up' ? 'bg-white text-black hover:bg-white/90 hover:text-black' : 'text-white/40'
              }`}
            >
              <ThumbsUp className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={() => onFeedback?.(msg.id, msg.feedback === 'down' ? null : 'down')}
              title="Not helpful"
              aria-label="Thumbs down"
              aria-pressed={msg.feedback === 'down'}
              className={`inline-flex items-center rounded-md p-1 transition hover:bg-[#141414] hover:text-white ${
                msg.feedback === 'down' ? 'bg-white text-black hover:bg-white/90 hover:text-black' : 'text-white/40'
              }`}
            >
              <ThumbsDown className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
})

function sanitizeNickname(value) {
  let out = ''
  for (const ch of String(value ?? '')) {
    const code = ch.codePointAt(0)
    if (code === undefined) continue
    out += code < 32 || code === 127 ? ' ' : ch
  }
  return out.replace(/\s+/g, ' ').trim().slice(0, 24)
}

function loadNickname() {
  try {
    return sanitizeNickname(localStorage.getItem(NICKNAME_STORAGE_KEY) || '')
  } catch {
    return ''
  }
}

function createId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function createMessage(role, content, extra = {}) {
  return { id: createId(), role, content, ...extra }
}

function buildChatTitle(text) {
  const cleaned = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return 'New Chat'
  return cleaned.length > 44 ? `${cleaned.slice(0, 44).trimEnd()}…` : cleaned
}

function sortConversations(list) {
  return [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

function loadConversations() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return sortConversations(
      parsed
        .filter((item) => item && typeof item.id === 'string' && Array.isArray(item.messages))
        .map((item) => ({
          id: item.id,
          title: typeof item.title === 'string' && item.title.trim() ? item.title : 'New Chat',
          model: getValidModelId(item.model),
          archived: Boolean(item.archived),
          projectId: typeof item.projectId === 'string' && item.projectId ? item.projectId : null,
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
          messages: item.messages
            .filter((msg) => msg && typeof msg.role === 'string')
            .map((msg) => ({
              ...msg,
              id: typeof msg.id === 'string' ? msg.id : createId(),
              content: typeof msg.content === 'string' ? msg.content : '',
              streaming: false,
            })),
        })),
    )
  } catch {
    return []
  }
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) {
      return {
        agentId: DEFAULT_AGENT_ID,
        systemPrompt: DEFAULT_SYSTEM_PROMPT,
        temperature: DEFAULT_TEMPERATURE,
      }
    }
    const parsed = JSON.parse(raw)
    const agentId =
      parsed?.agentId === 'custom' || getAgentById(parsed?.agentId)
        ? parsed.agentId
        : DEFAULT_AGENT_ID
    const systemPrompt =
      typeof parsed?.systemPrompt === 'string'
        ? parsed.systemPrompt
        : DEFAULT_SYSTEM_PROMPT
    const temp = Number(parsed?.temperature)
    const temperature = Number.isFinite(temp)
      ? Math.min(1.5, Math.max(0, temp))
      : DEFAULT_TEMPERATURE
    return { agentId, systemPrompt, temperature }
  } catch {
    return {
      agentId: DEFAULT_AGENT_ID,
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      temperature: DEFAULT_TEMPERATURE,
    }
  }
}

function getStatusMeta(health) {
  if (health.status === 'checking') {
    return {
      dotClass: 'bg-white/40',
      title: 'Checking backend connection',
    }
  }
  if (health.status === 'offline') {
    return {
      dotClass: 'bg-transparent ring-1 ring-white/50',
      title: `Backend unreachable at ${API_BASE}`,
    }
  }
  if (!health.keyConfigured) {
    return {
      dotClass: 'bg-white/60',
      title: 'Backend online, but no AI provider API key is set',
    }
  }
  return {
    dotClass: 'bg-white',
    title: 'Connected to ONE7 AI backend',
  }
}

export default function App() {
  const [conversations, setConversations] = useState(() => {
    const initialChats = loadConversations()
    const map = loadChatProjectMap()
    return initialChats.map((chat) => ({
      ...chat,
      projectId: chat.projectId || map[chat.id] || null,
    }))
  })
  const [activeChatId, setActiveChatId] = useState(null)
  const [activeView, setActiveView] = useState('home') // 'home' | 'chat' | 'more' | 'projects' | 'search' | 'space' | 'scheduled' | 'library' | 'skills'
  const [theme, setTheme] = useState(() => loadTheme())
  const [stylePrefs, setStylePrefs] = useState(() => loadStylePrefs())
  const [pinnedTools, setPinnedTools] = useState(() => loadPinnedTools())
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false)
  const [attachmentSheetOpen, setAttachmentSheetOpen] = useState(false)
  const [chatMenuOpen, setChatMenuOpen] = useState(false)
  const [renamingActiveChat, setRenamingActiveChat] = useState(false)
  const [activeRenameDraft, setActiveRenameDraft] = useState('')
  const [settingsSubPage, setSettingsSubPage] = useState('root')
  const [projects, setProjects] = useState(() => loadProjectsLocal())
  const [activeProjectId, setActiveProjectId] = useState(null)
  const [projectModalOpen, setProjectModalOpen] = useState(false)
  const [editingProject, setEditingProject] = useState(null)
  const [chatProjectMap, setChatProjectMap] = useState(() => loadChatProjectMap())
  const [memories, setMemories] = useState(() => loadMemoriesLocal())
  const [memoryEnabled, setMemoryEnabled] = useState(() => loadMemoryEnabledLocal())
  const [memoryNotice, setMemoryNotice] = useState('')
  const [webSearchEnabled, setWebSearchEnabled] = useState(false)
  const [imageGenMode, setImageGenMode] = useState(false)
  const [chatMode, setChatMode] = useState('chat') // 'chat' | 'deep_research' | 'study' | 'space'
  const [spaceArtifacts, setSpaceArtifacts] = useState([])
  const [libraryItems, setLibraryItems] = useState([])
  const [selectedMeetingForView, setSelectedMeetingForView] = useState(null)
  const [activeResearchId, setActiveResearchId] = useState(null)
  const [steerNotice, setSteerNotice] = useState('')
  const [isDragOver, setIsDragOver] = useState(false)
  const dragDepthRef = useRef(0)
  const [skills, setSkills] = useState(() => loadSkills())
  const [activeSkillId, setActiveSkillId] = useState(null)
  const [scheduledTasks, setScheduledTasks] = useState(() => loadScheduledPrompts())
  const [duePromptBanner, setDuePromptBanner] = useState(
    () => findDueScheduledPrompts(loadScheduledPrompts())[0] || null,
  )
  const [temporaryChat, setTemporaryChat] = useState(false)
  const [temporaryPersonalization, setTemporaryPersonalization] = useState(false)
  const [canvasPreview, setCanvasPreview] = useState({ open: false, language: 'html', code: '' })
  const [dismissedMemoryIds, setDismissedMemoryIds] = useState(() => new Set())
  const [savedMemoryIds, setSavedMemoryIds] = useState(() => new Set())
  const [settings, setSettings] = useState(() => loadSettings())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authModalMode, setAuthModalMode] = useState('signin')
  const [modelPickerOpen, setModelPickerOpen] = useState(false)
  const [user, setUser] = useState(null)
  const [nickname, setNickname] = useState(() => loadNickname())
  const [isSyncingCloud, setIsSyncingCloud] = useState(false)
  const [input, setInput] = useState('')
  const [catalogModels, setCatalogModels] = useState(MODELS)
  const [model, setModel] = useState(() => getValidModelId(DEFAULT_MODEL))
  const [isStreaming, setIsStreaming] = useState(false)
  const [copiedId, setCopiedId] = useState(null)
  const [health, setHealth] = useState({ status: 'checking', keyConfigured: false })
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [quotaMap, setQuotaMap] = useState(() => loadQuotaMap('local'))

  // Voice input / Live Voice / TTS state (MediaRecorder + Groq Whisper)
  const [isDictating, setIsDictating] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const [speakingMessageId, setSpeakingMessageId] = useState(null)
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false)
  const [liveVoiceState, setLiveVoiceState] = useState('idle')
  const [liveTranscript, setLiveTranscript] = useState('')
  const [liveReplyPreview, setLiveReplyPreview] = useState('')
  const [liveVoiceError, setLiveVoiceError] = useState('')
  const [voiceAutoSend, setVoiceAutoSend] = useState(true)
  const [voiceAutoListen, setVoiceAutoListen] = useState(() => loadAutoListen())
  const [voiceMuted, setVoiceMuted] = useState(false)

  // File & Image upload state
  const [attachments, setAttachments] = useState([])
  const [loadedChatDocs, setLoadedChatDocs] = useState({ chatId: null, docs: EMPTY_DOCS })
  const [uploadingFileName, setUploadingFileName] = useState('')
  const [uploadError, setUploadError] = useState('')

  const abortControllerRef = useRef(null)
  const isSendingRef = useRef(false)
  const chatDocsRef = useRef(new Map())
  const textareaRef = useRef(null)
  const fileInputRef = useRef(null)
  const photoInputRef = useRef(null)
  const cameraInputRef = useRef(null)
  const messagesEndRef = useRef(null)
  const scrollContainerRef = useRef(null)
  const shouldAutoScrollRef = useRef(true)
  const userIdRef = useRef(null)
  const authSyncTokenRef = useRef(0)

  const mediaRecorderRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const audioChunksRef = useRef([])
  const audioContextRef = useRef(null)
  const silenceIntervalRef = useRef(null)
  const maxRecordTimerRef = useRef(null)
  const recordingCancelledRef = useRef(false)
  const liveVoiceOpenRef = useRef(false)
  const voiceAutoSendRef = useRef(true)
  const voiceAutoListenRef = useRef(true)
  const autoListenTimerRef = useRef(null)
  const voiceMutedRef = useRef(false)
  const sendMessageRef = useRef(null)
  const overlayStateRef = useRef({
    deleteConfirmOpen: false,
    authModalOpen: false,
    canvasPreviewOpen: false,
    attachmentSheetOpen: false,
    modelPickerOpen: false,
    liveVoiceOpen: false,
    projectModalOpen: false,
    settingsOpen: false,
    settingsSubPage: 'root',
    mobileSidebarOpen: false,
    chatMenuOpen: false,
    activeView: 'home',
  })
  const historyMarkerActiveRef = useRef(false)
  const suppressNextPopRef = useRef(false)

  useEffect(() => {
    liveVoiceOpenRef.current = liveVoiceOpen
  }, [liveVoiceOpen])

  useEffect(() => {
    voiceAutoSendRef.current = voiceAutoSend
  }, [voiceAutoSend])

  useEffect(() => {
    voiceAutoListenRef.current = voiceAutoListen
    try {
      localStorage.setItem(AUTO_LISTEN_STORAGE_KEY, voiceAutoListen ? 'true' : 'false')
    } catch {
      // Ignore storage errors
    }
  }, [voiceAutoListen])

  useEffect(() => {
    voiceMutedRef.current = voiceMuted
  }, [voiceMuted])

  // Persist 5-hour rolling token quota map per user/browser
  useEffect(() => {
    saveQuotaMap(user?.id || 'local', quotaMap)
  }, [quotaMap, user?.id])

  const cleanupAudioResources = useCallback(() => {
    clearInterval(silenceIntervalRef.current)
    silenceIntervalRef.current = null
    clearTimeout(maxRecordTimerRef.current)
    maxRecordTimerRef.current = null
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close()
      } catch {
        // Ignore close errors
      }
      audioContextRef.current = null
    }
    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop())
      } catch {
        // Ignore stop errors
      }
      mediaStreamRef.current = null
    }
  }, [])

  const clearAutoListenTimer = useCallback(() => {
    if (autoListenTimerRef.current) {
      clearTimeout(autoListenTimerRef.current)
      autoListenTimerRef.current = null
    }
  }, [])

  // Cleanup recorder, mic stream & TTS on unmount
  useEffect(() => {
    return () => {
      clearAutoListenTimer()
      recordingCancelledRef.current = true
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop()
        }
      } catch {
        // Ignore cleanup errors
      }
      mediaRecorderRef.current = null
      cleanupAudioResources()
      stopSpeaking()
    }
  }, [cleanupAudioResources, clearAutoListenTimer])

  const openAuthModal = useCallback((mode = 'signin') => {
    setAuthModalMode(mode)
    setMobileSidebarOpen(false)
    setAuthModalOpen(true)
  }, [])

  const handleDeleteAccount = useCallback(async () => {
    if (!supabase) {
      return { error: 'Supabase is not configured in this build.' }
    }
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData?.session?.access_token
    if (!accessToken) {
      return { error: 'Your session expired. Please sign in again.' }
    }

    const res = await fetch(`${API_BASE}/api/account`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    let payload = null
    try {
      payload = await res.json()
    } catch {
      payload = null
    }

    if (!res.ok) {
      return {
        error:
          payload?.error ||
          `Unable to delete account (HTTP ${res.status}).`,
      }
    }

    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsStreaming(false)
    await supabase.auth.signOut()
    setConversations([])
    setActiveChatId(null)
    setLoadedChatDocs({ chatId: null, docs: EMPTY_DOCS })
    chatDocsRef.current.clear()
    clearAllChatDocs()
    setInput('')
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
    return { deleted: true }
  }, [])

  const stopAudioRecording = useCallback(
    ({ cancel = false } = {}) => {
      recordingCancelledRef.current = cancel
      clearInterval(silenceIntervalRef.current)
      silenceIntervalRef.current = null
      clearTimeout(maxRecordTimerRef.current)
      maxRecordTimerRef.current = null
      const recorder = mediaRecorderRef.current
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop()
        } catch {
          cleanupAudioResources()
          mediaRecorderRef.current = null
        }
      } else {
        cleanupAudioResources()
        mediaRecorderRef.current = null
      }
    },
    [cleanupAudioResources],
  )

  const transcribeAudioBlob = useCallback(async (blob, mimeType) => {
    const ext = getAudioFileExtension(mimeType)
    const formData = new FormData()
    formData.append(
      'file',
      blob,
      `recording.${ext}`,
    )

    const response = await fetch(`${API_BASE}/api/transcribe`, {
      method: 'POST',
      body: formData,
    })

    let data = null
    try {
      data = await response.json()
    } catch {
      data = null
    }

    if (!response.ok) {
      throw new Error(
        data?.error || `Transcription failed (HTTP ${response.status}).`,
      )
    }

    const text = typeof data?.text === 'string' ? data.text.trim() : ''
    if (!text) {
      throw new Error('No speech detected. Please speak clearly and try again.')
    }
    return text
  }, [])

  const startAudioRecording = useCallback(
    async (mode = 'dictate') => {
      const isLive = mode === 'live'
      if (isLive) {
        setLiveVoiceError('')
        setLiveTranscript('')
      } else {
        setVoiceError('')
      }

      if (!isMediaRecorderSupported()) {
        const unsupportedMsg =
          'Audio recording is not supported on this device or browser.'
        if (isLive) {
          setLiveVoiceError(unsupportedMsg)
          setLiveVoiceState('error')
        } else {
          setVoiceError(unsupportedMsg)
        }
        return
      }

      stopSpeaking()
      setSpeakingMessageId(null)
      stopAudioRecording({ cancel: true })
      recordingCancelledRef.current = false
      audioChunksRef.current = []

      let stream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        })
      } catch (err) {
        const msg = getMicrophoneErrorMessage(err)
        if (isLive) {
          setLiveVoiceError(msg)
          setLiveVoiceState('error')
        } else {
          setVoiceError(msg)
          setIsDictating(false)
        }
        return
      }

      mediaStreamRef.current = stream
      const preferredMime = getPreferredAudioMimeType()
      let recorder
      try {
        recorder = preferredMime
          ? new window.MediaRecorder(stream, { mimeType: preferredMime })
          : new window.MediaRecorder(stream)
      } catch {
        cleanupAudioResources()
        const msg = 'Unable to initialize audio recorder on this device.'
        if (isLive) {
          setLiveVoiceError(msg)
          setLiveVoiceState('error')
        } else {
          setVoiceError(msg)
          setIsDictating(false)
        }
        return
      }

      mediaRecorderRef.current = recorder
      const resolvedMime = recorder.mimeType || preferredMime || 'audio/webm'
      const recordedStartedAt = Date.now()

      if (isLive) {
        setLiveVoiceState('listening')
      } else {
        setIsDictating(true)
      }

      recorder.ondataavailable = (event) => {
        if (event?.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.onerror = () => {
        cleanupAudioResources()
        mediaRecorderRef.current = null
        const msg = 'Audio recording interrupted. Please try again.'
        if (isLive) {
          setLiveVoiceError(msg)
          setLiveVoiceState('error')
        } else {
          setVoiceError(msg)
          setIsDictating(false)
        }
      }

      recorder.onstop = async () => {
        const wasCancelled = recordingCancelledRef.current
        const chunks = audioChunksRef.current
        audioChunksRef.current = []
        mediaRecorderRef.current = null
        cleanupAudioResources()

        if (wasCancelled) {
          if (!isLive) setIsDictating(false)
          return
        }

        const durationMs = Date.now() - recordedStartedAt
        const blob = new Blob(chunks, { type: resolvedMime })
        if (!blob || blob.size < 1024 || durationMs < 350) {
          const msg = "Didn't catch that — hold/speak a bit longer."
          if (isLive) {
            setLiveVoiceError(msg)
            setLiveVoiceState('idle')
          } else {
            setIsDictating(false)
            setVoiceError(msg)
          }
          return
        }

        if (isLive) {
          setLiveVoiceState('transcribing')
        } else {
          setIsDictating(false)
          setIsTranscribing(true)
        }

        try {
          const text = await transcribeAudioBlob(blob, resolvedMime)
          if (isLive) {
            if (!liveVoiceOpenRef.current) return
            setLiveTranscript(text)
            setLiveVoiceState('thinking')
            sendMessageRef.current?.(text, { fromVoice: true })
          } else {
            setInput((prev) => {
              const base = prev.trimEnd()
              return base ? `${base} ${text}` : text
            })
            textareaRef.current?.focus()
          }
        } catch (err) {
          const msg =
            err instanceof Error && err.message
              ? err.message
              : 'Could not transcribe audio. Please try again.'
          if (isLive) {
            setLiveVoiceError(msg)
            setLiveVoiceState('error')
          } else {
            setVoiceError(msg)
          }
        } finally {
          if (!isLive) setIsTranscribing(false)
        }
      }

      // Auto-silence detection for Live Voice mode when auto-send is enabled
      if (isLive && voiceAutoSendRef.current) {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext
          if (AudioCtx) {
            const audioCtx = new AudioCtx()
            audioContextRef.current = audioCtx
            const source = audioCtx.createMediaStreamSource(stream)
            const analyser = audioCtx.createAnalyser()
            analyser.fftSize = 512
            source.connect(analyser)
            const buffer = new Uint8Array(analyser.fftSize)
            let speechStarted = false
            let speechActiveMs = 0
            let lastCheckAt = Date.now()
            let silenceSince = 0
            const startedAt = lastCheckAt

            silenceIntervalRef.current = setInterval(() => {
              if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') {
                return
              }
              analyser.getByteTimeDomainData(buffer)
              let sumSquares = 0
              for (let i = 0; i < buffer.length; i += 1) {
                const norm = (buffer[i] - 128) / 128
                sumSquares += norm * norm
              }
              const rms = Math.sqrt(sumSquares / buffer.length)
              const now = Date.now()
              const deltaMs = Math.max(0, Math.min(250, now - lastCheckAt))
              lastCheckAt = now

              if (rms > 0.028) {
                if (!speechStarted) {
                  speechActiveMs += deltaMs
                  if (speechActiveMs >= 300) {
                    speechStarted = true
                  }
                }
                silenceSince = 0
              } else if (speechStarted) {
                if (!silenceSince) silenceSince = now
                if (now - silenceSince >= 1800) {
                  stopAudioRecording({ cancel: false })
                }
              } else {
                speechActiveMs = 0
                if (now - startedAt >= 15000) {
                  // Stop gracefully after 15s of complete silence
                  stopAudioRecording({ cancel: true })
                  if (liveVoiceOpenRef.current) {
                    setLiveVoiceState('idle')
                  }
                }
              }
            }, 80)
          }
        } catch {
          // Proceed with manual stop if AudioContext is unavailable
        }
      }

      // Safety cap at 60s so recording never runs indefinitely
      maxRecordTimerRef.current = setTimeout(() => {
        stopAudioRecording({ cancel: false })
      }, 60000)

      try {
        recorder.start(250)
      } catch {
        cleanupAudioResources()
        mediaRecorderRef.current = null
        const msg = 'Unable to start microphone recording. Please try again.'
        if (isLive) {
          setLiveVoiceError(msg)
          setLiveVoiceState('error')
        } else {
          setVoiceError(msg)
          setIsDictating(false)
        }
      }
    },
    [cleanupAudioResources, stopAudioRecording, transcribeAudioBlob],
  )

  const startLiveListening = useCallback(() => {
    startAudioRecording('live')
  }, [startAudioRecording])

  const handleToggleDictation = useCallback(() => {
    setVoiceError('')
    if (isTranscribing) return
    hapticMedium()
    if (isDictating) {
      stopAudioRecording({ cancel: false })
      return
    }
    startAudioRecording('dictate')
  }, [isDictating, isTranscribing, startAudioRecording, stopAudioRecording])

  const handleSpeakMessage = useCallback(
    (msgId, text) => {
      hapticLight()
      if (speakingMessageId === msgId) {
        void stopSpeaking()
        setSpeakingMessageId(null)
        return
      }
      setVoiceError('')
      speakText(text, {
        onStart: () => setSpeakingMessageId(msgId),
        onEnd: () =>
          setSpeakingMessageId((prev) => (prev === msgId ? null : prev)),
        onError: (msg) => {
          setSpeakingMessageId(null)
          setVoiceError(msg)
        },
      })
    },
    [speakingMessageId],
  )

  const handleShareMessage = useCallback(async (text) => {
    hapticLight()
    const result = await shareMessageText('ONE7 AI', text)
    if (result?.method === 'clipboard') {
      setMemoryNotice('Response copied to clipboard.')
    }
  }, [])

  const handleOpenLiveVoice = useCallback(() => {
    clearAutoListenTimer()
    hapticMedium()
    setVoiceError('')
    setIsDictating(false)
    setLiveReplyPreview('')
    setLiveVoiceOpen(true)
    liveVoiceOpenRef.current = true
    startLiveListening()
  }, [clearAutoListenTimer, startLiveListening])

  const handleCloseLiveVoice = useCallback(() => {
    clearAutoListenTimer()
    liveVoiceOpenRef.current = false
    setLiveVoiceOpen(false)
    stopAudioRecording({ cancel: true })
    void stopSpeaking()
    setSpeakingMessageId(null)
    setLiveVoiceState('idle')
    setLiveTranscript('')
    setLiveReplyPreview('')
    setLiveVoiceError('')
  }, [clearAutoListenTimer, stopAudioRecording])

  // Keep latest overlay flags & active view in a ref so native Back button never reads stale state
  useEffect(() => {
    overlayStateRef.current = {
      deleteConfirmOpen,
      authModalOpen,
      canvasPreviewOpen: canvasPreview.open,
      attachmentSheetOpen,
      modelPickerOpen,
      liveVoiceOpen,
      projectModalOpen,
      settingsOpen,
      settingsSubPage,
      mobileSidebarOpen,
      chatMenuOpen,
      activeView,
    }
  }, [
    deleteConfirmOpen,
    authModalOpen,
    canvasPreview.open,
    attachmentSheetOpen,
    modelPickerOpen,
    liveVoiceOpen,
    projectModalOpen,
    settingsOpen,
    settingsSubPage,
    mobileSidebarOpen,
    chatMenuOpen,
    activeView,
  ])

  const dismissTopOverlay = useCallback(() => {
    const state = overlayStateRef.current
    if (state.deleteConfirmOpen) {
      setDeleteConfirmOpen(false)
      return true
    }
    if (state.authModalOpen) {
      setAuthModalOpen(false)
      return true
    }
    if (state.canvasPreviewOpen) {
      setCanvasPreview((prev) => ({ ...prev, open: false }))
      return true
    }
    if (state.attachmentSheetOpen) {
      setAttachmentSheetOpen(false)
      return true
    }
    if (state.chatMenuOpen) {
      setChatMenuOpen(false)
      return true
    }
    if (state.modelPickerOpen) {
      setModelPickerOpen(false)
      return true
    }
    if (state.liveVoiceOpen) {
      handleCloseLiveVoice()
      return true
    }
    if (state.projectModalOpen) {
      setProjectModalOpen(false)
      setEditingProject(null)
      return true
    }
    if (state.settingsOpen) {
      if (state.settingsSubPage !== 'root') {
        setSettingsSubPage('root')
        return true
      }
      setDeleteConfirmOpen(false)
      setSettingsSubPage('root')
      setSettingsOpen(false)
      return true
    }
    if (state.mobileSidebarOpen) {
      setMobileSidebarOpen(false)
      return true
    }
    if (state.activeView !== 'home') {
      void stopSpeaking()
      setSpeakingMessageId(null)
      if (temporaryChat) {
        setConversations((prev) => prev.filter((c) => !c.temporary))
        setActiveChatId(null)
        setTemporaryChat(false)
      }
      setActiveView('home')
      return true
    }
    return false
  }, [handleCloseLiveVoice, temporaryChat])

  // Native Android hardware/gesture Back button navigation
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const listenerPromise = CapacitorApp.addListener('backButton', () => {
      const closed = dismissTopOverlay()
      if (!closed) {
        CapacitorApp.exitApp()
      }
    })
    return () => {
      listenerPromise
        .then((handle) => handle?.remove?.())
        .catch(() => {})
    }
  }, [dismissTopOverlay])

  // Mobile web / PWA history Back button sync
  const hasAnyOverlayOpen =
    deleteConfirmOpen ||
    authModalOpen ||
    canvasPreview.open ||
    attachmentSheetOpen ||
    chatMenuOpen ||
    modelPickerOpen ||
    liveVoiceOpen ||
    projectModalOpen ||
    settingsOpen ||
    mobileSidebarOpen

  useEffect(() => {
    if (Capacitor.isNativePlatform() || typeof window === 'undefined') return
    if (hasAnyOverlayOpen) {
      if (!historyMarkerActiveRef.current) {
        window.history.pushState({ one7Overlay: true }, '')
        historyMarkerActiveRef.current = true
      }
    } else if (historyMarkerActiveRef.current) {
      historyMarkerActiveRef.current = false
      if (window.history.state?.one7Overlay) {
        suppressNextPopRef.current = true
        window.history.back()
      }
    }
  }, [hasAnyOverlayOpen])

  useEffect(() => {
    if (Capacitor.isNativePlatform() || typeof window === 'undefined') return
    const handlePopState = () => {
      if (suppressNextPopRef.current) {
        suppressNextPopRef.current = false
        return
      }
      if (!historyMarkerActiveRef.current) return
      const state = overlayStateRef.current
      const openCount =
        Number(state.deleteConfirmOpen) +
        Number(state.authModalOpen) +
        Number(state.modelPickerOpen) +
        Number(state.liveVoiceOpen) +
        Number(state.projectModalOpen) +
        Number(state.settingsOpen) +
        Number(state.mobileSidebarOpen)
      const closed = dismissTopOverlay()
      if (closed && openCount > 1) {
        window.history.pushState({ one7Overlay: true }, '')
        historyMarkerActiveRef.current = true
      } else {
        historyMarkerActiveRef.current = false
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [dismissTopOverlay])

  const handleLivePrimaryAction = useCallback(() => {
    clearAutoListenTimer()
    if (liveVoiceState === 'listening') {
      stopAudioRecording({ cancel: false })
      return
    }

    if (liveVoiceState === 'transcribing') {
      return
    }

    if (liveVoiceState === 'speaking') {
      void stopSpeaking()
      setSpeakingMessageId(null)
      startLiveListening()
      return
    }

    if (liveVoiceState === 'thinking') {
      abortControllerRef.current?.abort()
      setLiveVoiceState('idle')
      return
    }

    startLiveListening()
  }, [clearAutoListenTimer, liveVoiceState, startLiveListening, stopAudioRecording])

  const activeConversation = conversations.find((c) => c.id === activeChatId) || null
  const messages = activeConversation?.messages ?? EMPTY_MESSAGES

  const handleSaveNickname = useCallback(
    async (rawValue) => {
      const clean = sanitizeNickname(rawValue)
      setNickname(clean)
      try {
        if (clean) {
          localStorage.setItem(NICKNAME_STORAGE_KEY, clean)
        } else {
          localStorage.removeItem(NICKNAME_STORAGE_KEY)
        }
      } catch {
        // Ignore storage errors
      }

      if (userIdRef.current && isSupabaseConfigured && supabase) {
        const { error } = await supabase.auth.updateUser({
          data: { nickname: clean },
        })
        if (error) {
          return {
            nickname: clean,
            error: `Saved locally, but cloud sync failed: ${error.message}`,
          }
        }
        return { ok: true, nickname: clean, synced: true }
      }

      return { ok: true, nickname: clean, synced: false }
    },
    [],
  )

  const syncSessionState = useCallback((session) => {
    const nextUser = session?.user ?? null
    const nextUserId = nextUser?.id ?? null
    const previousUserId = userIdRef.current

    setUser(nextUser)
    if (nextUser && typeof nextUser.user_metadata?.nickname === 'string') {
      const cloudNickname = sanitizeNickname(nextUser.user_metadata.nickname)
      setNickname(cloudNickname)
    }
    if (nextUserId === previousUserId) return

    userIdRef.current = nextUserId
    setQuotaMap(loadQuotaMap(nextUserId || 'local'))
    const syncToken = ++authSyncTokenRef.current

    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsStreaming(false)

    if (nextUserId && isSupabaseConfigured && supabase) {
      setIsSyncingCloud(true)
      // If switching between two different signed-in accounts, start on a clean chat
      if (previousUserId && previousUserId !== nextUserId) {
        setActiveChatId(null)
        setModel(DEFAULT_MODEL)
      }
      fetchCloudConversations(nextUserId)
        .then(({ data, error }) => {
          if (authSyncTokenRef.current !== syncToken) return
          if (error) {
            console.warn('[ONE7 AI] Cloud fetch failed:', error.message)
            return
          }
          // Pause cloud overwrite while a turn is actively streaming so sync never wipes in-progress text
          if (isSendingRef.current) return
          const map = loadChatProjectMap()
          const normalized = sortConversations(
            data.map((chat) => ({
              ...chat,
              model: getValidModelId(chat.model),
              projectId: map[chat.id] || null,
            })),
          )
          // Populate sidebar only — never wipe IndexedDB/in-memory docs or auto-switch away from fresh chat
          setConversations(normalized)
        })
        .finally(() => {
          if (authSyncTokenRef.current === syncToken) {
            setIsSyncingCloud(false)
          }
        })

      // Gracefully sync Projects & Memories (falls back to local mirrors if SQL migration hasn't run)
      fetchCloudProjects(nextUserId).then(({ data: cloudProjects, unavailable }) => {
        if (authSyncTokenRef.current !== syncToken || unavailable) return
        if (cloudProjects.length > 0) {
          setProjects(cloudProjects)
        }
      })
      fetchCloudMemories(nextUserId).then(({ data: cloudMemories, unavailable }) => {
        if (authSyncTokenRef.current !== syncToken || unavailable) return
        if (cloudMemories.length > 0) {
          setMemories(cloudMemories)
        }
      })
      return
    }

    // Signed out: restore localStorage conversations for the sidebar only (stay on fresh chat)
    if (!isSendingRef.current) {
      const map = loadChatProjectMap()
      const localChats = loadConversations().map((c) => ({
        ...c,
        projectId: c.projectId || map[c.id] || null,
      }))
      setConversations(localChats)
    }
    if (previousUserId) {
      setActiveChatId(null)
      setModel(DEFAULT_MODEL)
    }
    setIsSyncingCloud(false)
  }, [])

  // Restore Supabase Auth session & listen for auth changes
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return

    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      syncSessionState(data?.session ?? null)
    })

    const { data: subscriptionData } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!active) return
        syncSessionState(session)
      },
    )

    return () => {
      active = false
      subscriptionData?.subscription?.unsubscribe()
    }
  }, [syncSessionState])

  // Persist conversations to localStorage only when signed out (never save temporary chats or huge dataUrls)
  useEffect(() => {
    if (user) return
    try {
      const serializable = conversations
        .filter((chat) => !chat.temporary && chat.messages.length > 0)
        .map((chat) => ({
          id: chat.id,
          title: chat.title,
          model: chat.model,
          archived: Boolean(chat.archived),
          projectId: chat.projectId || null,
          updatedAt: chat.updatedAt,
          messages: chat.messages.map((msg) => {
            const safeAttachments = Array.isArray(msg.attachments)
              ? msg.attachments.map((att) => ({
                  id: att.id,
                  type: att.type,
                  name: att.name,
                  size: att.size,
                  mimeType: att.mimeType,
                  charCount: att.charCount,
                }))
              : undefined
            const safeGeneratedImage = msg.generatedImage
              ? {
                  prompt: msg.generatedImage.prompt,
                  mimeType: msg.generatedImage.mimeType,
                  width: msg.generatedImage.width,
                  height: msg.generatedImage.height,
                }
              : undefined
            return {
              ...msg,
              streaming: false,
              searchingWeb: false,
              creatingImage: false,
              wakingUp: false,
              ...(safeAttachments ? { attachments: safeAttachments } : {}),
              ...(safeGeneratedImage ? { generatedImage: safeGeneratedImage } : {}),
            }
          }),
        }))
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable))
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [conversations, user])

  // Persist user settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Ignore storage errors
    }
  }, [settings])

  // Persist Projects, chat-project mapping, and Memory preferences locally
  useEffect(() => {
    saveProjectsLocal(projects)
  }, [projects])

  useEffect(() => {
    saveChatProjectMap(chatProjectMap)
  }, [chatProjectMap])

  useEffect(() => {
    saveMemoriesLocal(memories)
  }, [memories])

  useEffect(() => {
    saveMemoryEnabledLocal(memoryEnabled)
  }, [memoryEnabled])

  // Apply neutral theme token & meta theme-color on <html>
  useEffect(() => {
    if (typeof document === 'undefined') return
    document.documentElement.setAttribute('data-theme', theme)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute(
        'content',
        theme === 'light' ? '#FFFFFF' : theme === 'black' ? '#000000' : '#0D0D0D',
      )
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage errors
    }
  }, [theme])

  // Persist user-pinned bottom-bar tools (max 2)
  useEffect(() => {
    try {
      localStorage.setItem(PINNED_TOOLS_STORAGE_KEY, JSON.stringify(pinnedTools.slice(0, 2)))
    } catch {
      // Ignore storage errors
    }
  }, [pinnedTools])

  // Persist Communication Style preferences
  useEffect(() => {
    try {
      localStorage.setItem(STYLE_PREFS_STORAGE_KEY, JSON.stringify(stylePrefs))
    } catch {
      // Ignore storage errors
    }
  }, [stylePrefs])

  // Load saved Space artifacts & persistent Library from IndexedDB
  useEffect(() => {
    let active = true
    listSpaceArtifacts().then((items) => {
      if (active) setSpaceArtifacts(items)
    })
    listLibraryItems().then((items) => {
      if (active) setLibraryItems(items)
    })
    return () => {
      active = false
    }
  }, [])

  // Persist reusable skills to localStorage
  useEffect(() => {
    saveSkills(skills)
  }, [skills])

  // Persist scheduled prompts & surface any due reminder on app open
  useEffect(() => {
    saveScheduledPrompts(scheduledTasks)
  }, [scheduledTasks])

  useEffect(() => {
    return attachNotificationTapListener((tapped) => {
      if (!tapped?.prompt) return
      setDuePromptBanner(null)
      setActiveChatId(null)
      setActiveView('home')
      setTimeout(() => sendMessageRef.current?.(tapped.prompt), 120)
    })
  }, [])

  // Detect mobile keyboard open via visualViewport shrink so BottomNav auto-hides cleanly
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return
    const vv = window.visualViewport
    let baselineHeight = window.innerHeight
    const handleViewport = () => {
      if (window.innerHeight > baselineHeight) {
        baselineHeight = window.innerHeight
      }
      setIsKeyboardOpen(vv.height < baselineHeight - 130)
    }
    vv.addEventListener('resize', handleViewport)
    return () => vv.removeEventListener('resize', handleViewport)
  }, [])

  // Auto-dismiss memory saved notice after 2.6s
  useEffect(() => {
    if (!memoryNotice) return
    const timer = setTimeout(() => setMemoryNotice(''), 2600)
    return () => clearTimeout(timer)
  }, [memoryNotice])

  // Persist user nickname to localStorage
  useEffect(() => {
    try {
      if (nickname) {
        localStorage.setItem(NICKNAME_STORAGE_KEY, nickname)
      } else {
        localStorage.removeItem(NICKNAME_STORAGE_KEY)
      }
    } catch {
      // Ignore storage errors
    }
  }, [nickname])

  // Hydrate persisted IndexedDB document context asynchronously when active chat changes
  useEffect(() => {
    if (!activeChatId) return
    let active = true
    getChatDocs(activeChatId).then((docs) => {
      if (!active) return
      if (docs.length > 0) {
        chatDocsRef.current.set(activeChatId, docs)
      }
      setLoadedChatDocs({ chatId: activeChatId, docs })
    })
    return () => {
      active = false
    }
  }, [activeChatId])

  // Fetch dynamic model catalog from GET /api/models on startup (falls back to static MODELS)
  useEffect(() => {
    let active = true
    fetch(`${API_BASE}/api/models`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.models) || data.models.length === 0) return
        setCatalogModels(mergeRemoteModels(data.models))
      })
      .catch(() => {
        // Silent fallback to static catalog when offline or Render sleeping
      })
    return () => {
      active = false
    }
  }, [])

  // Poll backend health & keep Render warm (mount, resume, and every 9 min while active)
  useEffect(() => {
    let active = true
    let keepaliveId = null

    const checkHealth = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/health`, {
          cache: 'no-store',
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        if (!active) return
        setHealth({
          status: data?.status === 'ok' ? 'online' : 'offline',
          keyConfigured: Boolean(data?.keyConfigured),
        })
      } catch {
        if (!active) return
        setHealth({ status: 'offline', keyConfigured: false })
      }
    }

    const startKeepalive = () => {
      if (keepaliveId) return
      keepaliveId = setInterval(() => {
        if (document.visibilityState === 'visible') {
          checkHealth()
        }
      }, RENDER_KEEPALIVE_INTERVAL_MS)
    }

    const stopKeepalive = () => {
      if (!keepaliveId) return
      clearInterval(keepaliveId)
      keepaliveId = null
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkHealth()
        startKeepalive()
      } else {
        stopKeepalive()
      }
    }

    checkHealth()
    startKeepalive()
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkHealth()
      }
    }, HEALTH_POLL_INTERVAL_MS)
    document.addEventListener('visibilitychange', handleVisibility)

    let appStateHandlePromise = null
    let lastPrewarmAt = 0
    if (Capacitor.isNativePlatform()) {
      appStateHandlePromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          const now = Date.now()
          if (now - lastPrewarmAt >= PREWARM_DEBOUNCE_MS) {
            lastPrewarmAt = now
            checkHealth()
          }
          startKeepalive()
        } else {
          stopKeepalive()
        }
      })
    }

    return () => {
      active = false
      clearInterval(intervalId)
      stopKeepalive()
      document.removeEventListener('visibilitychange', handleVisibility)
      appStateHandlePromise
        ?.then((handle) => handle?.remove?.())
        .catch(() => {})
    }
  }, [])

  // Cleanup any in-flight stream on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }, [input])

  // Auto-scroll to bottom when active chat messages update
  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' })
    }
  }, [messages, isStreaming, activeChatId])

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current
    if (!container) return
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight
    shouldAutoScrollRef.current = distanceFromBottom < 120
  }, [])

  const handleToggleSidebar = useCallback(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches) {
      setDesktopSidebarOpen((prev) => !prev)
    } else {
      setMobileSidebarOpen((prev) => !prev)
    }
  }, [])

  const handleStop = useCallback(() => {
    hapticLight()
    abortControllerRef.current?.abort()
  }, [])

  const clearTemporaryIfAny = useCallback(() => {
    setConversations((prev) => prev.filter((c) => !c.temporary))
    setTemporaryChat(false)
  }, [])

  const handleNewChat = useCallback(() => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsStreaming(false)
    clearTemporaryIfAny()
    setActiveChatId(null)
    setActiveView('home')
    setChatMenuOpen(false)
    setImageGenMode(false)
    setChatMode('chat')
    setInput('')
    setMobileSidebarOpen(false)
    shouldAutoScrollRef.current = true
    textareaRef.current?.focus()
  }, [clearTemporaryIfAny])

  const handleSelectChat = useCallback(
    (chatId) => {
      if (chatId === activeChatId) {
        setActiveView('chat')
        setMobileSidebarOpen(false)
        return
      }
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      setIsStreaming(false)
      clearTemporaryIfAny()
      setActiveChatId(chatId)
      setActiveView('chat')
      setChatMenuOpen(false)
      const target = conversations.find((c) => c.id === chatId)
      if (target?.model) {
        setModel(target.model)
      }
      setMobileSidebarOpen(false)
      shouldAutoScrollRef.current = true
    },
    [activeChatId, clearTemporaryIfAny, conversations],
  )

  const handleTogglePinTool = useCallback((toolId) => {
    setPinnedTools((prev) => {
      if (prev.includes(toolId)) return prev.filter((id) => id !== toolId)
      if (prev.length >= 2) return prev
      return [...prev, toolId]
    })
  }, [])

  const handleOpenTool = useCallback(
    (toolId) => {
      switch (toolId) {
        case 'projects':
          setActiveView('projects')
          break
        case 'library':
          setActiveView('library')
          break
        case 'space':
          setActiveView('space')
          break
        case 'meetings':
          setSelectedMeetingForView(null)
          setActiveView('meetings')
          break
        case 'skills':
          setActiveView('skills')
          break
        case 'deep_research':
          clearTemporaryIfAny()
          setActiveChatId(null)
          setImageGenMode(false)
          setWebSearchEnabled(false)
          setChatMode('deep_research')
          setActiveView('home')
          setTimeout(() => textareaRef.current?.focus(), 60)
          break
        case 'study':
          clearTemporaryIfAny()
          setActiveChatId(null)
          setImageGenMode(false)
          setWebSearchEnabled(false)
          setChatMode('study')
          setActiveView('home')
          setTimeout(() => textareaRef.current?.focus(), 60)
          break
        case 'scheduled':
          setActiveView('scheduled')
          break
        case 'images':
          clearTemporaryIfAny()
          setActiveChatId(null)
          setChatMode('chat')
          setWebSearchEnabled(false)
          setImageGenMode(true)
          setActiveView('home')
          setTimeout(() => textareaRef.current?.focus(), 60)
          break
        case 'memory':
          setSettingsSubPage('personalization')
          setSettingsOpen(true)
          break
        case 'web':
          setActiveChatId(null)
          setWebSearchEnabled(true)
          setActiveView('home')
          setTimeout(() => textareaRef.current?.focus(), 60)
          break
        case 'voice':
          handleOpenLiveVoice()
          break
        case 'documents':
          setActiveChatId(null)
          setActiveView('home')
          setTimeout(() => fileInputRef.current?.click(), 80)
          break
        case 'models':
          setModelPickerOpen(true)
          break
        case 'search':
          setActiveView('search')
          break
        case 'settings':
          setSettingsSubPage('root')
          setSettingsOpen(true)
          break
        default:
          break
      }
    },
    [clearTemporaryIfAny, handleOpenLiveVoice],
  )

  const handleSignOut = useCallback(async () => {
    if (!supabase) return
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsStreaming(false)
    await supabase.auth.signOut()
  }, [])

  const handleDeleteChat = useCallback(
    (chatId) => {
      if (chatId === activeChatId) {
        abortControllerRef.current?.abort()
        abortControllerRef.current = null
        setIsStreaming(false)
        setActiveChatId(null)
        setInput('')
      }
      setConversations((prev) => prev.filter((chat) => chat.id !== chatId))
      setChatProjectMap((prev) => {
        if (!(chatId in prev)) return prev
        const next = { ...prev }
        delete next[chatId]
        return next
      })
      chatDocsRef.current.delete(chatId)
      deleteChatDocs(chatId)
      if (userIdRef.current) {
        deleteCloudConversation(chatId, userIdRef.current)
      }
    },
    [activeChatId],
  )

  const handleOpenNewProject = useCallback(() => {
    setEditingProject(null)
    setMobileSidebarOpen(false)
    setProjectModalOpen(true)
  }, [])

  const handleEditProject = useCallback((proj) => {
    setEditingProject(proj)
    setMobileSidebarOpen(false)
    setProjectModalOpen(true)
  }, [])

  const handleNewChatInProject = useCallback((projId) => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsStreaming(false)
    setActiveProjectId(projId)
    setActiveChatId(null)
    setActiveView('home')
    setInput('')
    setMobileSidebarOpen(false)
    shouldAutoScrollRef.current = true
    textareaRef.current?.focus()
  }, [])

  const handleSaveProject = useCallback(
    async ({
      id,
      isEditing,
      name,
      description,
      instructions,
      keptFiles,
      keptExistingDocs,
      newDocs,
      removedFileIds,
    }) => {
      const updatedAt = Date.now()
      const uid = userIdRef.current

      const uploadedNewMeta = []
      const newDocsForIdb = []
      for (const doc of newDocs) {
        let storagePath = ''
        if (uid) {
          const uploaded = await uploadCloudProjectFile({
            userId: uid,
            projectId: id,
            fileMeta: {
              id: doc.id,
              name: doc.name,
              size: doc.size,
              mimeType: doc.mimeType,
            },
            text: doc.text,
            rawFile: doc.rawFile,
          })
          storagePath = uploaded.storagePath || ''
        }
        uploadedNewMeta.push({
          id: doc.id,
          name: doc.name,
          size: doc.size,
          mimeType: doc.mimeType,
          storagePath,
        })
        newDocsForIdb.push({
          id: doc.id,
          name: doc.name,
          type: 'document',
          text: doc.text,
          size: doc.size,
        })
      }

      if (uid && Array.isArray(removedFileIds) && removedFileIds.length > 0) {
        const oldProj = projects.find((p) => p.id === id)
        for (const remId of removedFileIds) {
          const oldFile = oldProj?.files?.find((f) => f.id === remId)
          deleteCloudProjectFile({
            userId: uid,
            fileId: remId,
            storagePath: oldFile?.storagePath || '',
          })
        }
      }

      const combinedMetaFiles = [...(keptFiles || []), ...uploadedNewMeta]
      const combinedIdbDocs = [...(keptExistingDocs || []), ...newDocsForIdb]
      await saveProjectFilesLocal(id, combinedIdbDocs)

      const nextProject = {
        id,
        name,
        description,
        instructions,
        files: combinedMetaFiles,
        updatedAt,
      }

      setProjects((prev) =>
        isEditing
          ? prev.map((p) => (p.id === id ? nextProject : p))
          : [nextProject, ...prev],
      )
      setActiveProjectId(id)
      if (uid) {
        upsertCloudProject(uid, nextProject)
      }
    },
    [projects],
  )

  const handleDeleteProject = useCallback((projectId) => {
    hapticWarning()
    setProjects((prev) => prev.filter((p) => p.id !== projectId))
    setActiveProjectId((prev) => (prev === projectId ? null : prev))
    setConversations((prev) =>
      prev.map((c) => (c.projectId === projectId ? { ...c, projectId: null } : c)),
    )
    setChatProjectMap((prev) => {
      const next = { ...prev }
      for (const [chatId, pId] of Object.entries(next)) {
        if (pId === projectId) delete next[chatId]
      }
      return next
    })
    deleteProjectFilesLocal(projectId)
    if (userIdRef.current) {
      deleteCloudProject(userIdRef.current, projectId)
    }
  }, [])

  const handleAddMemory = useCallback((rawContent) => {
    const content = String(rawContent || '').replace(/\s+/g, ' ').trim().slice(0, 240)
    if (!content) return
    hapticSuccess()
    const item = {
      id: createId(),
      content,
      category: 'general',
      enabled: true,
      updatedAt: Date.now(),
    }
    setMemories((prev) => [item, ...prev])
    setMemoryNotice(`Saved to memory: "${content.length > 40 ? `${content.slice(0, 40)}…` : content}"`)
    if (userIdRef.current) {
      upsertCloudMemory(userIdRef.current, item)
    }
  }, [])

  const handleUpdateMemory = useCallback((memoryId, patch) => {
    const updatedAt = Date.now()
    let updatedItem = null
    setMemories((prev) =>
      prev.map((m) => {
        if (m.id !== memoryId) return m
        updatedItem = { ...m, ...patch, updatedAt }
        return updatedItem
      }),
    )
    if (userIdRef.current && updatedItem) {
      upsertCloudMemory(userIdRef.current, updatedItem)
    }
  }, [])

  const handleDeleteMemory = useCallback((memoryId) => {
    hapticWarning()
    setMemories((prev) => prev.filter((m) => m.id !== memoryId))
    if (userIdRef.current) {
      deleteCloudMemory(userIdRef.current, memoryId)
    }
  }, [])

  const handleToggleMemoryEnabled = useCallback((next) => {
    setMemoryEnabled(Boolean(next))
  }, [])

  const handleUpdateSettings = useCallback((patch) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
    }))
  }, [])

  const handleSelectAgent = useCallback(
    (agent) => {
      if (!agent) return
      setSettings({
        agentId: agent.id,
        systemPrompt: agent.systemPrompt,
        temperature: agent.temperature,
      })
      const nextModel = getValidModelId(agent.model)
      setModel(nextModel)
      if (activeChatId) {
        setConversations((prev) =>
          prev.map((chat) =>
            chat.id === activeChatId ? { ...chat, model: nextModel } : chat,
          ),
        )
        if (userIdRef.current) {
          updateCloudConversation({
            id: activeChatId,
            userId: userIdRef.current,
            model: nextModel,
            updatedAt: Date.now(),
          })
        }
      }
    },
    [activeChatId],
  )

  const handleClearAllChats = useCallback(() => {
    hapticWarning()
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsStreaming(false)
    setActiveChatId(null)
    setLoadedChatDocs({ chatId: null, docs: EMPTY_DOCS })
    chatDocsRef.current.clear()
    clearAllChatDocs()
    setConversations([])
    setInput('')
    if (userIdRef.current) {
      clearAllCloudConversations(userIdRef.current)
      return
    }
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const handleOpenFilePicker = useCallback(() => {
    setUploadError('')
    fileInputRef.current?.click()
  }, [])

  const handleRemoveAttachment = useCallback((id) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id))
    setUploadError('')
  }, [])

  const processSelectedFile = useCallback(async (rawFile) => {
    if (!rawFile) return

    setUploadError('')
    if (rawFile.size > MAX_UPLOAD_BYTES) {
      setUploadError('File is too large. Maximum allowed size is 10 MB.')
      return
    }

    setUploadingFileName(rawFile.name)
    try {
      const processedFile = await compressImageIfNeeded(rawFile)
      const formData = new FormData()
      formData.append('file', processedFile, processedFile.name)

      const response = await fetch(`${API_BASE}/api/extract-file`, {
        method: 'POST',
        body: formData,
      })

      let data = null
      try {
        data = await response.json()
      } catch {
        data = null
      }

      if (!response.ok) {
        throw new Error(
          data?.error || `Could not read file (HTTP ${response.status}).`,
        )
      }

      if (
        data?.type === 'document' &&
        (typeof data.text !== 'string' || !data.text.trim())
      ) {
        throw new Error(
          'No readable text found in this file. Try uploading a screenshot instead.',
        )
      }

      // Deterministic client-side stats for CSV/TSV/JSON files (never executes code on backend)
      let dataAnalysisSummary = null
      const lowerName = String(rawFile.name || '').toLowerCase()
      if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.json')) {
        try {
          const rawText = await rawFile.text()
          dataAnalysisSummary = analyzeDataFile(rawText, rawFile.name)
        } catch {
          dataAnalysisSummary = null
        }
      }

      const item = {
        id: createId(),
        type: data.type,
        name: data.name || rawFile.name,
        size: data.size ?? processedFile.size,
        mimeType: data.mimeType,
        dataUrl: data.dataUrl,
        text: data.text,
        charCount: data.charCount,
        truncated: Boolean(data.truncated),
        ...(dataAnalysisSummary ? { dataAnalysisSummary } : {}),
      }
      setAttachments((prev) => [...prev, item])
    } catch (err) {
      setUploadError(
        err instanceof Error && err.message
          ? err.message
          : 'Failed to process the selected file.',
      )
    } finally {
      setUploadingFileName('')
    }
  }, [])

  const handleFileSelected = useCallback(
    async (event) => {
      const rawFile = event.target.files?.[0]
      event.target.value = ''
      if (rawFile) await processSelectedFile(rawFile)
    },
    [processSelectedFile],
  )

  const handleDragEnter = useCallback(
    (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return
      e.preventDefault()
      dragDepthRef.current += 1
      setIsDragOver(true)
    },
    [],
  )

  const handleDragOver = useCallback((e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }, [])

  const handleDragLeave = useCallback((e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return
    e.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) setIsDragOver(false)
  }, [])

  const handleDrop = useCallback(
    async (e) => {
      e.preventDefault()
      dragDepthRef.current = 0
      setIsDragOver(false)
      const files = Array.from(e.dataTransfer?.files || [])
      if (files.length === 0) return
      if (activeView !== 'home' && activeView !== 'chat') {
        setActiveView('home')
      }
      for (const file of files.slice(0, 3)) {
        await processSelectedFile(file)
      }
    },
    [activeView, processSelectedFile],
  )

  const handleModelChange = useCallback(
    (nextModel) => {
      hapticLight()
      setModel(nextModel)
      if (activeChatId) {
        setConversations((prev) =>
          prev.map((chat) =>
            chat.id === activeChatId ? { ...chat, model: nextModel } : chat,
          ),
        )
        if (userIdRef.current) {
          updateCloudConversation({
            id: activeChatId,
            userId: userIdRef.current,
            model: nextModel,
            updatedAt: Date.now(),
          })
        }
      }
    },
    [activeChatId],
  )

  const handleCopy = useCallback(async (id, text) => {
    try {
      await navigator.clipboard.writeText(text)
      hapticLight()
      setCopiedId(id)
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev))
      }, 1800)
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }, [])

  const updateAssistantMessage = useCallback((chatId, assistantId, updater) => {
    setConversations((prev) =>
      prev.map((chat) => {
        if (chat.id !== chatId) return chat
        return {
          ...chat,
          updatedAt: Date.now(),
          messages: chat.messages.map((msg) =>
            msg.id === assistantId ? updater(msg) : msg,
          ),
        }
      }),
    )
  }, [])

  const handleSaveGeneratedImage = useCallback(async (imgObj) => {
    if (!imgObj?.dataUrl) return
    const ext = imgObj.mimeType?.includes('jpeg')
      ? 'jpg'
      : imgObj.mimeType?.includes('webp')
        ? 'webp'
        : 'png'
    const res = await shareImageDataUrl(`one7-image-${Date.now()}.${ext}`, imgObj.dataUrl)
    if (res?.exported) hapticSuccess()
  }, [])

  const handleSaveMemorySuggestion = useCallback(
    (msgId, factText) => {
      handleAddMemory(factText)
      setSavedMemoryIds((prev) => {
        const next = new Set(prev)
        next.add(msgId)
        return next
      })
    },
    [handleAddMemory],
  )

  const handleDismissMemorySuggestion = useCallback((msgId) => {
    setDismissedMemoryIds((prev) => {
      const next = new Set(prev)
      next.add(msgId)
      return next
    })
  }, [])

  const handlePreviewCode = useCallback((language, code) => {
    hapticLight()
    setCanvasPreview({ open: true, language, code })
  }, [])

  const handleSaveToSpace = useCallback(async ({ language, code }) => {
    const saved = await saveSpaceArtifact({ html: code, language })
    setSpaceArtifacts((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)])
    return saved
  }, [])

  const handleDeleteSpaceArtifact = useCallback(async (id) => {
    await deleteSpaceArtifact(id)
    setSpaceArtifacts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const handleSaveFlashcardDeck = useCallback(async ({ title, cards }) => {
    const saved = await saveLibraryItem({
      kind: 'flashcards',
      name: title || 'Flashcards',
      cards,
    })
    if (saved) {
      setLibraryItems((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)])
    }
    return saved
  }, [])

  const handleToggleLibraryFavorite = useCallback(async (id) => {
    const updated = await toggleLibraryFavorite(id)
    if (updated) {
      setLibraryItems((prev) => prev.map((i) => (i.id === id ? updated : i)))
    }
  }, [])

  const handleSaveMeeting = useCallback(async (payload) => {
    const saved = await saveLibraryItem({
      ...payload,
      kind: 'meeting',
    })
    if (saved) {
      setLibraryItems((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)])
    }
    return saved
  }, [])

  const handleOpenMeetingInChat = useCallback(
    ({ report, transcript }) => {
      if (!report) return
      const newChatId = createId()
      const now = Date.now()
      const summaryLines = [
        `Meeting: **${report.title || 'Meeting Notes'}**`,
        report.summary || '',
      ]
        .filter(Boolean)
        .join('\n\n')
      const assistantMsg = createMessage('assistant', summaryLines, {
        blocks: [
          {
            type: 'meeting_report',
            data: { report, transcript: transcript || '' },
          },
        ],
      })
      setTemporaryChat(false)
      setActiveChatId(newChatId)
      setConversations((prev) =>
        sortConversations([
          {
            id: newChatId,
            title: String(report.title || 'Meeting Notes').slice(0, 60),
            model,
            projectId: null,
            updatedAt: now,
            messages: [assistantMsg],
          },
          ...prev,
        ]),
      )
      setActiveView('chat')
      setTimeout(() => textareaRef.current?.focus(), 80)
    },
    [model],
  )

  const handleSteerResearch = useCallback(
    async (instruction) => {
      if (!activeResearchId) return false
      try {
        const res = await fetch(`${API_BASE}/api/research/${encodeURIComponent(activeResearchId)}/steer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ instruction }),
        })
        if (!res.ok) return false
        hapticSuccess()
        setSteerNotice('Refinement added to live plan')
        setTimeout(() => setSteerNotice(''), 3000)
        return true
      } catch {
        return false
      }
    },
    [activeResearchId],
  )

  const handleDeleteLibraryItem = useCallback(async (id) => {
    await deleteLibraryItem(id)
    setLibraryItems((prev) => prev.filter((i) => i.id !== id))
  }, [])

  const handleUseLibraryItemInChat = useCallback((item) => {
    if (!item) return
    setTemporaryChat(false)
    setActiveChatId(null)
    setChatMode('chat')
    setImageGenMode(false)
    setWebSearchEnabled(false)
    if (item.kind === 'meeting' && item.report) {
      handleOpenMeetingInChat({ report: item.report, transcript: item.transcript || '' })
      return
    }
    if (item.kind === 'file' && item.text) {
      setAttachments([
        {
          id: createId(),
          type: 'document',
          name: item.name,
          size: item.size || item.text.length,
          mimeType: item.mimeType || 'text/plain',
          text: item.text,
          charCount: item.text.length,
          ...(item.dataAnalysisSummary ? { dataAnalysisSummary: item.dataAnalysisSummary } : {}),
        },
      ])
      setInput('')
    } else if (item.kind === 'image' && item.dataUrl) {
      setAttachments([
        {
          id: createId(),
          type: 'image',
          name: item.name || 'image.png',
          size: item.size || 0,
          mimeType: item.mimeType || 'image/png',
          dataUrl: item.dataUrl,
        },
      ])
      setInput('')
    } else if (item.kind === 'flashcards') {
      const deckSummary = (item.cards || [])
        .map((c, idx) => `${idx + 1}. Q: ${c.q} | A: ${c.a}`)
        .join('\n')
      setInput(`Quiz me using my "${item.name}" flashcard deck:\n${deckSummary}`)
    }
    setActiveView('home')
    setTimeout(() => textareaRef.current?.focus(), 60)
  }, [handleOpenMeetingInChat])

  const handleToggleSkillEnabled = useCallback(
    (skillId) => {
      setSkills((prev) =>
        prev.map((s) => (s.id === skillId ? { ...s, enabled: !s.enabled } : s)),
      )
      if (activeSkillId === skillId) setActiveSkillId(null)
    },
    [activeSkillId],
  )

  const handleCreateSkill = useCallback((payload) => {
    const created = createSkill(payload)
    setSkills((prev) => [created, ...prev])
  }, [])

  const handleUpdateSkill = useCallback((skillId, updates) => {
    setSkills((prev) =>
      prev.map((s) => (s.id === skillId ? { ...s, ...updates } : s)),
    )
  }, [])

  const handleDeleteSkill = useCallback(
    (skillId) => {
      setSkills((prev) => prev.filter((s) => s.id !== skillId))
      if (activeSkillId === skillId) setActiveSkillId(null)
    },
    [activeSkillId],
  )

  const handleActivateSkill = useCallback((skill) => {
    setActiveSkillId(skill ? skill.id : null)
    if (skill) {
      setActiveView('home')
      setTimeout(() => textareaRef.current?.focus(), 60)
    }
  }, [])

  const handleExportAllData = useCallback(async () => {
    const today = new Date().toISOString().slice(0, 10)
    const payload = {
      app: 'ONE7 AI',
      build: APP_BUILD,
      exportedAt: new Date().toISOString(),
      conversations: conversations.filter((c) => !c.temporary),
      projects,
      memories,
      skills,
      spaceArtifacts: spaceArtifacts.map(({ id, title, type, language, createdAt }) => ({
        id,
        title,
        type,
        language,
        createdAt,
      })),
    }
    const res = await exportConversationFile(
      `one7-ai-backup-${today}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    if (res?.exported) {
      hapticSuccess()
      return true
    }
    return false
  }, [conversations, projects, memories, skills, spaceArtifacts])

  const handleAddScheduledTask = useCallback(async ({ time, repeat, prompt, title }) => {
    const task = {
      id: createId(),
      notifId: Math.floor(Math.random() * 1000000),
      title: title || prompt.slice(0, 60),
      prompt,
      time,
      repeat,
      enabled: true,
      lastRunDate: '',
    }
    setScheduledTasks((prev) => [task, ...prev])
    await scheduleTaskNotification(task)
  }, [])

  const handleToggleScheduledTask = useCallback(
    async (taskId) => {
      const target = scheduledTasks.find((t) => t.id === taskId)
      if (!target) return
      const next = { ...target, enabled: !target.enabled }
      setScheduledTasks((prev) => prev.map((t) => (t.id === taskId ? next : t)))
      if (next.enabled) await scheduleTaskNotification(next)
      else await cancelTaskNotification(next)
    },
    [scheduledTasks],
  )

  const handleDeleteScheduledTask = useCallback(
    async (taskId) => {
      const target = scheduledTasks.find((t) => t.id === taskId)
      setScheduledTasks((prev) => prev.filter((t) => t.id !== taskId))
      if (target) await cancelTaskNotification(target)
    },
    [scheduledTasks],
  )

  const handleRunScheduledTask = useCallback((task) => {
    if (!task?.prompt) return
    const today = getTodayKey()
    setScheduledTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              lastRunDate: today,
              enabled: t.repeat === 'once' ? false : t.enabled,
            }
          : t,
      ),
    )
    setDuePromptBanner(null)
    setActiveChatId(null)
    setActiveView('home')
    setTimeout(() => sendMessageRef.current?.(task.prompt), 80)
  }, [])

  const generateImageMessage = useCallback(
    async (rawPrompt) => {
      const prompt = String(rawPrompt || '').replace(/\s+/g, ' ').trim()
      if (!prompt || isSendingRef.current) return
      isSendingRef.current = true
      hapticLight()

      const isTemp = temporaryChat
      const now = Date.now()
      const targetChatId = activeChatId || createId()
      const existingChat = activeChatId
        ? conversations.find((c) => c.id === activeChatId)
        : null
      const userMessage = createMessage('user', prompt)
      const assistantMessage = createMessage('assistant', '', {
        streaming: true,
        creatingImage: true,
      })

      shouldAutoScrollRef.current = true
      setActiveChatId(targetChatId)
      setActiveView('chat')
      setInput('')
      setIsStreaming(true)
      setConversations((prev) => {
        if (existingChat) {
          return sortConversations(
            prev.map((chat) =>
              chat.id === targetChatId
                ? {
                    ...chat,
                    updatedAt: now,
                    messages: [...chat.messages, userMessage, assistantMessage],
                  }
                : chat,
            ),
          )
        }
        return sortConversations([
          {
            id: targetChatId,
            title: buildChatTitle(prompt),
            model,
            temporary: isTemp,
            projectId: isTemp ? null : activeProjectId || null,
            updatedAt: now,
            messages: [userMessage, assistantMessage],
          },
          ...prev,
        ])
      })

      try {
        const response = await fetch(`${API_BASE}/api/generate-image`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, aspect: 'square' }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok || !data?.dataUrl) {
          throw new Error(
            data?.error || `Image generation failed (HTTP ${response.status}).`,
          )
        }

        hapticSuccess()
        if (!isTemp) {
          saveLibraryItem({
            kind: 'image',
            name: prompt.slice(0, 60) || 'Generated image',
            prompt,
            dataUrl: data.dataUrl,
            mimeType: data.mimeType || 'image/png',
          }).then((saved) => {
            if (saved) {
              setLibraryItems((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)])
            }
          })
        }
        updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
          ...msg,
          streaming: false,
          creatingImage: false,
          generatedImage: {
            dataUrl: data.dataUrl,
            mimeType: data.mimeType || 'image/png',
            width: data.width,
            height: data.height,
            prompt,
          },
        }))
      } catch (err) {
        updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
          ...msg,
          streaming: false,
          creatingImage: false,
          isError: true,
          content:
            err instanceof Error && err.message
              ? err.message
              : 'Could not generate image right now.',
        }))
      } finally {
        isSendingRef.current = false
        setIsStreaming(false)
        setActiveResearchId(null)
        setSteerNotice('')
      }
    },
    [activeChatId, activeProjectId, conversations, model, temporaryChat, updateAssistantMessage],
  )

  const sendMessage = useCallback(
    async (rawText, options = {}) => {
      const { retryErrorMsgId = null, overrideMessages = null } = options
      if (isSendingRef.current) return

      const activeAttachments = retryErrorMsgId || overrideMessages ? [] : attachments
      const hasAttachments = activeAttachments.length > 0
      const hasImages = activeAttachments.some((item) => item.type === 'image')
      const trimmed = String(rawText || '').trim()
      if ((!trimmed && !hasAttachments) || isStreaming || uploadingFileName) return

      // Intercept /imagine <prompt> shortcut or Create Image mode
      const imagineMatch = !hasAttachments && !retryErrorMsgId && !overrideMessages
        ? /^\/imagine(?:\s+([\s\S]+))?$/i.exec(trimmed)
        : null
      if (imagineMatch) {
        const imgPrompt = (imagineMatch[1] || '').trim()
        if (imgPrompt) {
          void generateImageMessage(imgPrompt)
        } else {
          setImageGenMode(true)
          setInput('')
        }
        return
      }
      if (imageGenMode && !hasAttachments && !retryErrorMsgId && !overrideMessages) {
        void generateImageMessage(trimmed)
        return
      }

      // Intercept /remember <fact> command without calling the chat backend
      const rememberMatch = !hasAttachments && !retryErrorMsgId && !overrideMessages
        ? /^\/remember(?:\s+([\s\S]+))?$/i.exec(trimmed)
        : null
      if (rememberMatch) {
        const fact = (rememberMatch[1] || '').trim()
        if (fact && !temporaryChat) {
          handleAddMemory(fact)
          setInput('')
        } else if (temporaryChat) {
          setMemoryNotice('Memory is disabled in Temporary chat.')
          setInput('')
        } else {
          setMemoryNotice('Usage: /remember <fact you want me to remember>')
        }
        return
      }

      isSendingRef.current = true
      hapticLight()

      const content =
        trimmed ||
        (hasImages && activeAttachments.every((item) => item.type === 'image')
          ? DEFAULT_IMAGE_PROMPT
          : DEFAULT_DOCUMENT_PROMPT)

      const now = Date.now()
      const activeModelMeta = getModelMeta(model)
      const currentQuota = getModelQuotaStatus(model, quotaMap, now)
      const userMessageAttachments = hasAttachments
        ? activeAttachments.map((item) => ({
            id: item.id,
            type: item.type,
            name: item.name,
            size: item.size,
            mimeType: item.mimeType,
            dataUrl: item.type === 'image' ? item.dataUrl : undefined,
            // Keep extracted document text in live React state for follow-up turns (stripped in localStorage serializer)
            text: item.type === 'document' ? item.text : undefined,
            charCount: item.charCount,
          }))
        : undefined
      const userMessage = createMessage(
        'user',
        content,
        userMessageAttachments ? { attachments: userMessageAttachments } : {},
      )

      const targetChatId = activeChatId || createId()
      const existingChat = activeChatId
        ? conversations.find((c) => c.id === activeChatId)
        : null
      const targetProjectId = existingChat?.projectId || activeProjectId || null
      const targetProject = targetProjectId
        ? projects.find((p) => p.id === targetProjectId) || null
        : null
      if (targetProjectId && (!existingChat || existingChat.projectId !== targetProjectId)) {
        setChatProjectMap((prev) =>
          prev[targetChatId] === targetProjectId
            ? prev
            : { ...prev, [targetChatId]: targetProjectId },
        )
      }
      const priorMessages = overrideMessages
        ? overrideMessages
        : (existingChat?.messages || []).filter((m) => m.id !== retryErrorMsgId)
      const isFirstTurnInChat = priorMessages.length === 0 && !overrideMessages && !retryErrorMsgId
      const conversationTitle =
        existingChat?.title && existingChat.title !== 'New Chat'
          ? existingChat.title
          : buildChatTitle(content)
      const syncUserId = temporaryChat ? null : userIdRef.current

      // Persist newly uploaded documents in IndexedDB & live ref keyed by chatId (skip for Temporary chat)
      const newDocs = activeAttachments.filter(
        (item) => item.type === 'document' && typeof item.text === 'string' && item.text.trim(),
      )
      if (!temporaryChat && newDocs.length > 0) {
        const merged = await saveChatDocs(targetChatId, newDocs)
        chatDocsRef.current.set(targetChatId, merged)
        setLoadedChatDocs({ chatId: targetChatId, docs: merged })
        for (const docItem of newDocs) {
          saveLibraryItem({
            kind: 'file',
            name: docItem.name,
            mimeType: docItem.mimeType || '',
            text: docItem.text,
            size: docItem.size || docItem.text.length,
            dataAnalysisSummary: docItem.dataAnalysisSummary || null,
          }).then((saved) => {
            if (saved) {
              setLibraryItems((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)])
            }
          })
        }
      }

      // 5-hour rolling client-side quota check
      if (currentQuota.exhausted) {
        isSendingRef.current = false
        const quotaMsgText = buildQuotaExhaustedMessage(
          activeModelMeta?.label || model,
          currentQuota.resetLabel,
        )
        const quotaReply = createMessage('assistant', quotaMsgText, {
          isQuotaNotice: true,
        })
        shouldAutoScrollRef.current = true
        setActiveChatId(targetChatId)
        setConversations((prev) => {
          if (existingChat) {
            return sortConversations(
              prev.map((chat) =>
                chat.id === targetChatId
                  ? {
                      ...chat,
                      model,
                      title: conversationTitle,
                      updatedAt: now,
                      messages: [
                        ...chat.messages.filter((m) => m.id !== retryErrorMsgId),
                        ...(retryErrorMsgId ? [] : [userMessage]),
                        quotaReply,
                      ],
                    }
                  : chat,
              ),
            )
          }
          return sortConversations([
            {
              id: targetChatId,
              title: conversationTitle,
              model,
              projectId: targetProjectId,
              updatedAt: now,
              messages: [userMessage, quotaReply],
            },
            ...prev,
          ])
        })
        setInput('')
        setAttachments([])
        if (liveVoiceOpenRef.current) {
          setLiveVoiceError(quotaMsgText)
          setLiveVoiceState('error')
        }
        return
      }

      const preservedVersions = Array.isArray(options.preserveVersions)
        ? options.preserveVersions
        : null
      const assistantMessage = createMessage('assistant', '', {
        streaming: true,
        ...(preservedVersions ? { versions: preservedVersions, activeVersionIndex: preservedVersions.length } : {}),
      })

      const historyPayload =
        retryErrorMsgId || overrideMessages
          ? priorMessages
              .filter((msg) => !msg.isError && msg.content)
              .map(({ role, content: msgContent }) => ({ role, content: msgContent }))
          : [
              ...priorMessages
                .filter((msg) => !msg.isError && msg.content)
                .map(({ role, content: msgContent }) => ({ role, content: msgContent })),
              { role: 'user', content },
            ]

      // Always re-attach IndexedDB + in-memory + message documents so mobile follow-up turns never lose PDF context
      const storedDocs = await getChatDocs(targetChatId)
      const cachedRefDocs = chatDocsRef.current.get(targetChatId) || []
      const documentContext = []
      const seenDocKeys = new Set()
      const addDocToContext = (att) => {
        if (!att || (att.type && att.type !== 'document') || typeof att.text !== 'string' || !att.text.trim()) {
          return
        }
        const docKey = `${att.name}:${att.text.length}:${att.text.slice(0, 80)}`
        if (seenDocKeys.has(docKey)) return
        seenDocKeys.add(docKey)
        documentContext.push({ name: att.name, text: att.text })
      }
      for (const att of storedDocs) addDocToContext(att)
      for (const att of cachedRefDocs) addDocToContext(att)
      for (const priorMsg of priorMessages) {
        if (Array.isArray(priorMsg?.attachments)) {
          for (const att of priorMsg.attachments) addDocToContext(att)
        }
      }
      for (const att of activeAttachments) addDocToContext(att)

      shouldAutoScrollRef.current = true
      setActiveChatId(targetChatId)
      setActiveView('chat')
      setConversations((prev) => {
        if (existingChat) {
          return sortConversations(
            prev.map((chat) =>
              chat.id === targetChatId
                ? {
                    ...chat,
                    model,
                    title: conversationTitle,
                    updatedAt: now,
                    messages: overrideMessages
                      ? [...overrideMessages, assistantMessage]
                      : [
                          ...chat.messages.filter((m) => m.id !== retryErrorMsgId),
                          ...(retryErrorMsgId ? [] : [userMessage]),
                          assistantMessage,
                        ],
                  }
                : chat,
            ),
          )
        }

        const newChat = {
          id: targetChatId,
          title: conversationTitle,
          model,
          temporary: temporaryChat,
          projectId: temporaryChat ? null : targetProjectId,
          updatedAt: now,
          messages: [userMessage, assistantMessage],
        }
        return sortConversations([newChat, ...prev])
      })

      const cloudUserSynced = syncUserId
        ? upsertCloudConversation({
            id: targetChatId,
            userId: syncUserId,
            title: conversationTitle,
            model,
            updatedAt: now,
          }).then(() =>
            retryErrorMsgId
              ? Promise.resolve()
              : insertCloudMessage({
                  id: userMessage.id,
                  conversationId: targetChatId,
                  role: 'user',
                  content,
                }),
          )
        : null

      if (!retryErrorMsgId) {
        setInput('')
        setAttachments([])
      }
      setUploadError('')
      setIsStreaming(true)

      const controller = new AbortController()
      abortControllerRef.current = controller
      let timeoutKind = null
      let firstTokenArrived = false
      const wakingTimerId = setTimeout(() => {
        if (!firstTokenArrived && !controller.signal.aborted) {
          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
            ...msg,
            wakingUp: true,
          }))
        }
      }, 5000)
      let streamTimeoutId = setTimeout(() => {
        timeoutKind = 'initial'
        controller.abort()
      }, CLIENT_FETCH_TIMEOUT_MS)

      const resetStallTimer = () => {
        clearTimeout(streamTimeoutId)
        streamTimeoutId = setTimeout(() => {
          timeoutKind = 'stall'
          controller.abort()
        }, STREAM_STALL_TIMEOUT_MS)
      }

      let accumulated = ''
      let modelUsed = model
      let flushRafId = null

      // Load pinned reference files for the active project from IndexedDB
      let projectContextPayload = null
      if (targetProject) {
        const projFiles = await getProjectFilesLocal(targetProject.id)
        projectContextPayload = {
          name: targetProject.name,
          instructions: targetProject.instructions || '',
          files: projFiles.map((f) => ({ name: f.name, text: f.text })),
        }
      }
      const allowTempPers = Boolean(temporaryPersonalization)
      const activeMemoriesPayload =
        (!temporaryChat || allowTempPers) && memoryEnabled
          ? memories
              .filter((m) => m.enabled !== false && m.content?.trim())
              .map((m) => ({ content: m.content, enabled: true }))
          : []
      const activeSkillObj =
        activeSkillId
          ? skills.find((s) => s.id === activeSkillId && s.enabled) || null
          : null

      const attachedDataSummary =
        activeAttachments.find((att) => att?.dataAnalysisSummary)?.dataAnalysisSummary || null

      try {
        const response = await fetch(`${API_BASE}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: historyPayload,
            model,
            mode: chatMode,
            temporary: Boolean(temporaryChat),
            temporaryPersonalization: allowTempPers,
            systemPrompt: settings.systemPrompt.trim() || DEFAULT_SYSTEM_PROMPT,
            temperature: settings.temperature,
            nickname: !temporaryChat || allowTempPers ? sanitizeNickname(nickname) : '',
            ...(!temporaryChat || allowTempPers ? { stylePrefs } : {}),
            ...(activeSkillObj
              ? {
                  activeSkill: {
                    name: activeSkillObj.name,
                    instructions: activeSkillObj.instructions,
                  },
                }
              : {}),
            ...(attachedDataSummary ? { dataAnalysisSummary: attachedDataSummary } : {}),
            ...(webSearchEnabled ? { webSearch: true } : {}),
            ...(activeMemoriesPayload.length > 0 ? { memories: activeMemoriesPayload } : {}),
            ...(projectContextPayload ? { projectContext: projectContextPayload } : {}),
            ...(documentContext.length > 0 ? { documentContext } : {}),
            ...(hasAttachments
              ? {
                  attachments: activeAttachments.map((item) => ({
                    type: item.type,
                    name: item.name,
                    size: item.size,
                    mimeType: item.mimeType,
                    dataUrl: item.dataUrl,
                    text: item.text,
                  })),
                }
              : {}),
          }),
          signal: controller.signal,
        })
        resetStallTimer()

        if (!response.ok) {
          // One automatic silent retry on cold-start 502/503 before showing an error
          if ((response.status === 502 || response.status === 503) && !options.coldRetried) {
            clearTimeout(wakingTimerId)
            clearTimeout(streamTimeoutId)
            if (abortControllerRef.current === controller) abortControllerRef.current = null
            isSendingRef.current = false
            setIsStreaming(false)
            await new Promise((resolve) => setTimeout(resolve, 1500))
            return sendMessageRef.current?.(content, {
              retryErrorMsgId: assistantMessage.id,
              coldRetried: true,
              autoRetried: options.autoRetried,
            })
          }

          let errData = null
          let errorText = `Request failed (HTTP ${response.status})`
          try {
            errData = await response.json()
            if (errData?.error) errorText = errData.error
          } catch {
            if (response.statusText) errorText = `${errorText}: ${response.statusText}`
          }

          const isQuotaLimit =
            errData?.code === 'TOKEN_LIMIT_REACHED' ||
            errData?.code === 'RATE_LIMITED' ||
            response.status === 429

          if (isQuotaLimit) {
            const resetSec = Number(errData?.resetInSeconds) || 60
            setQuotaMap((prev) => applyModelExhausted(prev, model, resetSec))
            const friendlyQuota = buildQuotaExhaustedMessage(
              activeModelMeta?.label || model,
              resetSec >= 3600
                ? `${Math.floor(resetSec / 3600)}h ${Math.ceil((resetSec % 3600) / 60)}m`
                : `${Math.max(1, Math.ceil(resetSec / 60))}m`,
            )
            updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
              ...msg,
              streaming: false,
              isQuotaNotice: true,
              content: friendlyQuota,
            }))
            if (liveVoiceOpenRef.current) {
              setLiveVoiceError(friendlyQuota)
              setLiveVoiceState('error')
            }
            return
          }

          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
            ...msg,
            streaming: false,
            isError: true,
            retryText: content,
            content: errorText,
          }))
          if (liveVoiceOpenRef.current) {
            setLiveVoiceError(errorText)
            setLiveVoiceState('error')
          }
          return
        }

        if (!response.body) {
          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
            ...msg,
            streaming: false,
            isError: true,
            content: 'Streaming response body was empty.',
          }))
          return
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let streamError = null
        let doneReceived = false

        // 60fps streaming batching (rAF throttled ~32ms, with synchronous final flush)
        let lastFlushAt = 0
        let flushedContent = ''

        const flushStreamContent = () => {
          if (flushRafId !== null) {
            cancelAnimationFrame(flushRafId)
            flushRafId = null
          }
          if (accumulated === flushedContent) return
          flushedContent = accumulated
          lastFlushAt = performance.now()
          const snapshot = accumulated
          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
            ...msg,
            content: snapshot,
          }))
        }

        const scheduleStreamFlush = () => {
          const nowPerf = performance.now()
          if (nowPerf - lastFlushAt >= STREAM_FLUSH_INTERVAL_MS) {
            flushStreamContent()
            return
          }
          if (flushRafId !== null) return
          flushRafId = requestAnimationFrame(() => {
            flushRafId = null
            if (performance.now() - lastFlushAt >= STREAM_FLUSH_INTERVAL_MS) {
              flushStreamContent()
            } else {
              scheduleStreamFlush()
            }
          })
        }

        const processEventBlock = (block) => {
          const lines = block.split('\n')
          for (const rawLine of lines) {
            const line = rawLine.trim()
            // Explicitly ignore SSE keepalive comments (": keepalive")
            if (!line || line.startsWith(':') || !line.startsWith('data:')) continue

            const data = line.slice(5).trim()
            if (!data) continue

            if (data === '[DONE]') {
              doneReceived = true
              return
            }

            let parsed
            try {
              parsed = JSON.parse(data)
            } catch {
              continue
            }

            if (parsed?.meta?.modelUsed) {
              modelUsed = parsed.meta.modelUsed
            }

            if (parsed?.type === 'tool.started' && parsed?.tool === 'deep_research') {
              if (parsed.researchId) {
                setActiveResearchId(parsed.researchId)
                setSteerNotice('')
              }
              updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
                ...msg,
                researchStep: parsed.step || 'Planning research…',
              }))
              return
            }

            if (parsed?.type === 'tool.progress' && parsed?.tool === 'deep_research') {
              if (parsed.researchId) setActiveResearchId(parsed.researchId)
              updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
                ...msg,
                researchStep: parsed.step || 'Searching…',
              }))
              return
            }

            if (parsed?.type === 'tool.completed' && parsed?.tool === 'deep_research') {
              setActiveResearchId(null)
              updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
                ...msg,
                researchStep: '',
              }))
              return
            }

            if (parsed?.type === 'tool.started' && parsed?.tool === 'web_search') {
              updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
                ...msg,
                searchingWeb: true,
              }))
              return
            }

            if (parsed?.type === 'citations' && Array.isArray(parsed?.sources)) {
              const incomingSources = parsed.sources
              updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
                ...msg,
                sources: incomingSources,
              }))
              return
            }

            if (parsed?.type === 'tool.completed' && parsed?.tool === 'web_search') {
              updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
                ...msg,
                searchingWeb: false,
              }))
              return
            }

            if (parsed?.error) {
              streamError = parsed.error
              return
            }

            if (typeof parsed?.content === 'string' && parsed.content.length > 0) {
              if (!firstTokenArrived) {
                firstTokenArrived = true
                clearTimeout(wakingTimerId)
              }
              accumulated += parsed.content
              scheduleStreamFlush()
            }
          }
        }

        while (!doneReceived && !streamError) {
          const { value, done } = await reader.read()
          if (done) break
          resetStallTimer()

          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
          const parts = buffer.split('\n\n')
          buffer = parts.pop() ?? ''

          for (const part of parts) {
            processEventBlock(part)
            if (doneReceived || streamError) break
          }
        }

        if (!doneReceived && !streamError && buffer.trim()) {
          processEventBlock(buffer)
        }

        // Always flush any remaining buffered characters cleanly
        flushStreamContent()

        if (streamError) {
          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
            ...msg,
            streaming: false,
            searchingWeb: false,
            isError: !accumulated,
            retryText: content,
            error: accumulated ? streamError : undefined,
            content: accumulated || streamError,
          }))
          if (liveVoiceOpenRef.current) {
            setLiveVoiceError(streamError)
            setLiveVoiceState('error')
          }
          if (syncUserId && accumulated) {
            cloudUserSynced?.finally(() => {
              insertCloudMessage({
                id: assistantMessage.id,
                conversationId: targetChatId,
                role: 'assistant',
                content: accumulated,
              })
            })
          }
        } else if (!accumulated) {
          // Never leave an unanswered silent drop: silently retry ONCE before surfacing a Retry card
          if (!options.autoRetried) {
            clearTimeout(streamTimeoutId)
            if (abortControllerRef.current === controller) {
              abortControllerRef.current = null
            }
            isSendingRef.current = false
            setIsStreaming(false)
            return sendMessageRef.current?.(content, {
              retryErrorMsgId: assistantMessage.id,
              autoRetried: true,
            })
          }
          const emptyMsg =
            'The model returned an empty reply. Tap Retry to try again.'
          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
            ...msg,
            streaming: false,
            isError: true,
            retryText: content,
            content: emptyMsg,
          }))
          if (liveVoiceOpenRef.current) {
            setLiveVoiceError(emptyMsg)
            setLiveVoiceState('error')
          }
        } else {
          const usedTokens = estimateTokens(content) + estimateTokens(accumulated)
          setQuotaMap((prev) => applyModelUsage(prev, modelUsed, usedTokens))
          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => {
            const newVersion = {
              content: accumulated,
              sources: msg.sources || null,
              model: modelUsed,
              createdAt: Date.now(),
            }
            const nextVersions =
              Array.isArray(msg.versions) && msg.versions.length > 0
                ? [...msg.versions, newVersion]
                : [newVersion]
            return {
              ...msg,
              streaming: false,
              searchingWeb: false,
              researchStep: '',
              wakingUp: false,
              content: accumulated,
              model: modelUsed,
              versions: nextVersions,
              activeVersionIndex: nextVersions.length - 1,
            }
          })
          if (syncUserId) {
            cloudUserSynced?.finally(() => {
              insertCloudMessage({
                id: assistantMessage.id,
                conversationId: targetChatId,
                role: 'assistant',
                content: accumulated,
              })
            })
          }

          // Non-blocking AI auto-title after the first assistant reply on a new chat
          if (isFirstTurnInChat) {
            fetch(`${API_BASE}/api/chat/title`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ prompt: content, reply: accumulated.slice(0, 320) }),
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((data) => {
                const nextTitle = typeof data?.title === 'string' ? data.title.trim() : ''
                if (!nextTitle || nextTitle === 'New Chat') return
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === targetChatId ? { ...c, title: nextTitle } : c,
                  ),
                )
                if (userIdRef.current) {
                  updateCloudConversation({
                    id: targetChatId,
                    userId: userIdRef.current,
                    title: nextTitle,
                    updatedAt: Date.now(),
                  })
                }
              })
              .catch(() => {
                // Keep fallback prompt title silently
              })
          }

          if (liveVoiceOpenRef.current) {
            setLiveReplyPreview(accumulated)
            if (!voiceMutedRef.current && isSpeechSupported()) {
              setLiveVoiceState('speaking')
              speakText(accumulated, {
                onStart: () => setSpeakingMessageId(assistantMessage.id),
                onEnd: () => {
                  setSpeakingMessageId(null)
                  if (!liveVoiceOpenRef.current) return
                  if (voiceAutoListenRef.current) {
                    clearAutoListenTimer()
                    autoListenTimerRef.current = setTimeout(() => {
                      if (liveVoiceOpenRef.current) {
                        startLiveListening()
                      }
                    }, 450)
                  } else {
                    setLiveVoiceState('idle')
                  }
                },
                onError: () => {
                  setSpeakingMessageId(null)
                  if (liveVoiceOpenRef.current) {
                    setLiveVoiceState('idle')
                  }
                },
              })
            } else {
              setLiveVoiceState('idle')
            }
          }
        }
      } catch (err) {
        if (err?.name === 'AbortError' && !timeoutKind) {
          setConversations((prev) =>
            prev.map((chat) => {
              if (chat.id !== targetChatId) return chat
              return {
                ...chat,
                messages: chat.messages
                  .map((msg) =>
                    msg.id === assistantMessage.id
                      ? { ...msg, streaming: false }
                      : msg,
                  )
                  .filter(
                    (msg) =>
                      !(
                        msg.id === assistantMessage.id &&
                        !msg.content &&
                        !msg.isError
                      ),
                  ),
              }
            }),
          )
          if (syncUserId && accumulated) {
            cloudUserSynced?.finally(() => {
              insertCloudMessage({
                id: assistantMessage.id,
                conversationId: targetChatId,
                role: 'assistant',
                content: accumulated,
              })
            })
          }
          return
        }

        // One automatic silent retry on initial cold-start network failure before showing Retry button
        if (!accumulated && !options.coldRetried && err?.name !== 'AbortError') {
          clearTimeout(wakingTimerId)
          clearTimeout(streamTimeoutId)
          if (abortControllerRef.current === controller) abortControllerRef.current = null
          isSendingRef.current = false
          setIsStreaming(false)
          await new Promise((resolve) => setTimeout(resolve, 1500))
          return sendMessageRef.current?.(content, {
            retryErrorMsgId: assistantMessage.id,
            coldRetried: true,
            autoRetried: options.autoRetried,
          })
        }

        const errorMessage =
          timeoutKind === 'stall'
            ? 'Connection stalled on mobile network. Tap Retry to continue.'
            : timeoutKind === 'initial'
              ? 'The server took too long to respond (it may be waking up from sleep). Tap Retry in a moment.'
              : err instanceof Error && err.message
                ? err.message
                : 'Unable to reach the ONE7 AI backend.'

        updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
          ...msg,
          streaming: false,
          wakingUp: false,
          isError: !msg.content,
          retryText: content,
          error: msg.content ? errorMessage : undefined,
          content: msg.content || errorMessage,
        }))
        if (liveVoiceOpenRef.current) {
          setLiveVoiceError(errorMessage)
          setLiveVoiceState('error')
        }
      } finally {
        clearTimeout(wakingTimerId)
        clearTimeout(streamTimeoutId)
        if (flushRafId !== null) {
          cancelAnimationFrame(flushRafId)
          flushRafId = null
        }
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null
        }
        isSendingRef.current = false
        setIsStreaming(false)
        setActiveResearchId(null)
        setSteerNotice('')
      }
    },
    [
      activeChatId,
      activeProjectId,
      activeSkillId,
      attachments,
      chatMode,
      clearAutoListenTimer,
      conversations,
      generateImageMessage,
      handleAddMemory,
      imageGenMode,
      isStreaming,
      memories,
      memoryEnabled,
      model,
      nickname,
      projects,
      quotaMap,
      settings,
      startLiveListening,
      stylePrefs,
      skills,
      temporaryChat,
      temporaryPersonalization,
      updateAssistantMessage,
      uploadingFileName,
      webSearchEnabled,
    ],
  )

  useEffect(() => {
    sendMessageRef.current = sendMessage
  }, [sendMessage])

  const handleRetryMessage = useCallback((retryText, retryErrorMsgId) => {
    sendMessageRef.current?.(retryText, { retryErrorMsgId })
  }, [])

  const handleEditResend = useCallback(
    (msgId, newText) => {
      if (!activeChatId || isStreaming) return
      const targetChat = conversations.find((c) => c.id === activeChatId)
      if (!targetChat) return
      const idx = targetChat.messages.findIndex((m) => m.id === msgId)
      if (idx === -1) return
      const orig = targetChat.messages[idx]
      const priorVersions =
        Array.isArray(orig.versions) && orig.versions.length > 0
          ? orig.versions
          : orig.content
            ? [{ content: orig.content, createdAt: orig.createdAt || Date.now() }]
            : []
      const nextVersions = [...priorVersions, { content: newText, createdAt: Date.now() }]
      const updatedUserMsg = {
        ...orig,
        content: newText,
        versions: nextVersions,
        activeVersionIndex: nextVersions.length - 1,
      }
      const truncated = [...targetChat.messages.slice(0, idx), updatedUserMsg]
      sendMessageRef.current?.(newText, { overrideMessages: truncated })
    },
    [activeChatId, conversations, isStreaming],
  )

  const handleRegenerateMessage = useCallback(
    (assistantMsgId) => {
      if (!activeChatId || isStreaming) return
      const targetChat = conversations.find((c) => c.id === activeChatId)
      if (!targetChat) return
      const idx = targetChat.messages.findIndex((m) => m.id === assistantMsgId)
      if (idx === -1) return
      const targetMsg = targetChat.messages[idx]
      const precedingSlice = targetChat.messages.slice(0, idx)
      const lastUser = [...precedingSlice].reverse().find((m) => m.role === 'user')
      if (!lastUser?.content) return
      const priorVersions =
        Array.isArray(targetMsg.versions) && targetMsg.versions.length > 0
          ? targetMsg.versions
          : targetMsg.content
            ? [
                {
                  content: targetMsg.content,
                  sources: targetMsg.sources || null,
                  model: targetMsg.model || model,
                  createdAt: targetMsg.createdAt || Date.now(),
                },
              ]
            : []
      sendMessageRef.current?.(lastUser.content, {
        overrideMessages: precedingSlice,
        preserveVersions: priorVersions,
      })
    },
    [activeChatId, conversations, isStreaming, model],
  )

  const handleSwitchVersion = useCallback(
    (msgId, delta) => {
      if (!activeChatId) return
      hapticLight()
      setConversations((prev) =>
        prev.map((chat) =>
          chat.id === activeChatId
            ? {
                ...chat,
                messages: chat.messages.map((m) => {
                  if (m.id !== msgId || !Array.isArray(m.versions) || m.versions.length <= 1) {
                    return m
                  }
                  const current = Number.isInteger(m.activeVersionIndex)
                    ? m.activeVersionIndex
                    : m.versions.length - 1
                  const nextIdx = Math.min(Math.max(0, current + delta), m.versions.length - 1)
                  const ver = m.versions[nextIdx]
                  return {
                    ...m,
                    activeVersionIndex: nextIdx,
                    content: ver.content,
                    ...(ver.sources !== undefined ? { sources: ver.sources } : {}),
                    ...(ver.model ? { model: ver.model } : {}),
                  }
                }),
              }
            : chat,
        ),
      )
    },
    [activeChatId],
  )

  const handleFeedbackMessage = useCallback(
    (msgId, rating) => {
      if (!activeChatId) return
      setConversations((prev) =>
        prev.map((chat) =>
          chat.id === activeChatId
            ? {
                ...chat,
                messages: chat.messages.map((m) =>
                  m.id === msgId ? { ...m, feedback: rating } : m,
                ),
              }
            : chat,
        ),
      )
      fetch(`${API_BASE}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId: msgId,
          conversationId: activeChatId,
          rating,
          model,
        }),
      }).catch(() => {
        // Non-blocking feedback
      })
    },
    [activeChatId, model],
  )

  const handleRenameChat = useCallback((chatId, newTitle) => {
    const cleaned = String(newTitle || '').trim().slice(0, 80)
    if (!cleaned) return
    setConversations((prev) =>
      prev.map((chat) => (chat.id === chatId ? { ...chat, title: cleaned } : chat)),
    )
    if (userIdRef.current) {
      updateCloudConversation({
        id: chatId,
        userId: userIdRef.current,
        title: cleaned,
        updatedAt: Date.now(),
      })
    }
  }, [])

  const handleToggleArchiveChat = useCallback((chatId) => {
    setConversations((prev) =>
      prev.map((chat) =>
        chat.id === chatId ? { ...chat, archived: !chat.archived } : chat,
      ),
    )
  }, [])

  const handleExportChat = useCallback(
    async (chatId, format = 'md') => {
      const target = conversations.find((c) => c.id === chatId)
      if (!target || target.messages.length === 0) return
      const title = target.title || 'ONE7 AI Chat'
      const lines =
        format === 'txt'
          ? [title, '='.repeat(title.length), '']
          : [`# ${title}`, '']
      for (const msg of target.messages) {
        const speaker = msg.role === 'assistant' ? 'ONE7 AI' : 'You'
        if (format === 'txt') {
          lines.push(`${speaker}:\n${msg.content || ''}\n`)
        } else {
          lines.push(`### ${speaker}\n\n${msg.content || ''}\n`)
        }
      }
      const mime = format === 'txt' ? 'text/plain;charset=utf-8' : 'text/markdown;charset=utf-8'
      const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'one7-chat'
      const result = await exportConversationFile(
        `${slug}.${format}`,
        lines.join('\n'),
        mime,
      )
      if (result?.exported) {
        hapticSuccess()
      }
    },
    [conversations],
  )

  const handleOpenModelPicker = useCallback(() => {
    setModelPickerOpen(true)
  }, [])

  const speechSynthAvailable = isSpeechSupported()

  const handleSubmit = (e) => {
    e.preventDefault()
    sendMessage(input)
  }

  // Desktop keyboard shortcuts (Ctrl/Cmd+K Search, Ctrl/Cmd+Shift+O New Chat, Ctrl/Cmd+B Sidebar, Esc)
  useEffect(() => {
    const handleGlobalShortcuts = (e) => {
      const mod = e.ctrlKey || e.metaKey
      const key = String(e.key || '').toLowerCase()
      const tag = String(e.target?.tagName || '').toLowerCase()
      const isTypingField = tag === 'input' || tag === 'textarea' || e.target?.isContentEditable

      if (key === 'escape') {
        dismissTopOverlay()
        return
      }
      if (mod && key === 'k') {
        e.preventDefault()
        setActiveView('search')
        return
      }
      if (mod && e.shiftKey && key === 'o') {
        e.preventDefault()
        handleNewChat()
        return
      }
      if (mod && key === 'b' && !isTypingField) {
        e.preventDefault()
        setDesktopSidebarOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleGlobalShortcuts)
    return () => window.removeEventListener('keydown', handleGlobalShortcuts)
  }, [dismissTopOverlay, handleNewChat])

  const handleKeyDown = (e) => {
    const isDesktopNonTouch =
      typeof window !== 'undefined' &&
      window.innerWidth >= 1024 &&
      !window.matchMedia?.('(pointer: coarse)').matches
    if (
      isDesktopNonTouch &&
      e.key === 'Enter' &&
      !e.shiftKey &&
      !e.nativeEvent.isComposing
    ) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  const statusMeta = getStatusMeta(health)
  const activeProjectForHeader = (() => {
    const pid = activeConversation?.projectId || activeProjectId
    return pid ? projects.find((p) => p.id === pid) || null : null
  })()
  const activeChatDocs =
    activeChatId && loadedChatDocs.chatId === activeChatId
      ? loadedChatDocs.docs
      : EMPTY_DOCS
  const canSend =
    (input.trim().length > 0 || attachments.length > 0) &&
    !isStreaming &&
    !uploadingFileName
  const cleanNickname = sanitizeNickname(nickname)
  const homeGreeting = cleanNickname
    ? `What can I help with, ${cleanNickname}?`
    : 'What can I help with?'
  const showBottomNav = activeView !== 'chat' && !isKeyboardOpen
  const isChatOrHome = activeView === 'home' || activeView === 'chat'
  const activeModelMeta = getModelMeta(model)

  const sharedComposer = (
    <form
      onSubmit={handleSubmit}
      className={`mx-auto w-full max-w-3xl px-3.5 sm:px-6 ${
        showBottomNav ? 'pt-1.5 pb-2.5' : 'pt-2 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-5'
      }`}
    >
      {/* Separate hidden inputs for Files, Photos, and Camera */}
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileSelected}
        accept=".pdf,.docx,.txt,.md,.csv,.json,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.sql,.log,image/*"
        className="hidden"
      />
      <input
        ref={photoInputRef}
        type="file"
        onChange={handleFileSelected}
        accept="image/*"
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        onChange={handleFileSelected}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      {/* Memory saved confirmation notice */}
      {memoryNotice && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--text-primary)] animate-fade-up">
          <span className="flex min-w-0 items-center gap-1.5">
            <Bookmark className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{memoryNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setMemoryNotice('')}
            aria-label="Dismiss memory notice"
            className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Voice recording / transcribing / error indicator */}
      {(isDictating || isTranscribing || voiceError) && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--text-primary)]">
          {voiceError ? (
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{voiceError}</span>
            </span>
          ) : isTranscribing ? (
            <span className="flex min-w-0 items-center gap-2 text-[var(--text-muted)]">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              <span className="truncate">Transcribing with Whisper…</span>
            </span>
          ) : (
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--text-primary)] animate-pulse" />
              <span className="truncate">Recording… Tap mic to stop</span>
            </span>
          )}
        </div>
      )}

      {/* Active chat persisted document context indicator */}
      {activeView === 'chat' &&
        activeChatDocs.length > 0 &&
        attachments.length === 0 &&
        !uploadingFileName && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {activeChatDocs.map((doc) => (
              <span
                key={doc.id || doc.name}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]"
              >
                <FileText className="h-3 w-3 shrink-0" />
                <span className="max-w-[200px] truncate">{doc.name}</span>
                <span className="shrink-0 opacity-60">active</span>
              </span>
            ))}
          </div>
        )}

      {/* Attachment upload preview chips & status */}
      {(uploadingFileName || uploadError || attachments.length > 0) && (
        <div className="mb-2 space-y-1.5">
          {uploadError && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--text-primary)]">
              <span className="flex min-w-0 items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{uploadError}</span>
              </span>
              <button
                type="button"
                onClick={() => setUploadError('')}
                aria-label="Dismiss upload error"
                className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="inline-flex max-w-full items-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1.5 pl-2 pr-1.5 text-xs text-[var(--text-primary)]"
              >
                {att.type === 'image' && att.dataUrl ? (
                  <img
                    src={att.dataUrl}
                    alt={att.name}
                    className="h-8 w-8 shrink-0 rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                    <FileText className="h-4 w-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="max-w-[160px] truncate text-xs font-medium sm:max-w-[220px]">
                    {att.name}
                  </p>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    {formatFileSize(att.size)}
                    {att.truncated ? ' · truncated' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAttachment(att.id)}
                  aria-label={`Remove ${att.name}`}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            {uploadingFileName && (
              <div className="inline-flex max-w-full items-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span className="max-w-[180px] truncate">
                  Reading {uploadingFileName}…
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating rounded pill Message Composer — at most ONE active mode pill at a time */}
      <div className="relative flex flex-col rounded-[26px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 transition focus-within:border-[var(--border-strong)]">
        {(() => {
          const activeSkillObj = activeSkillId
            ? skills.find((s) => s.id === activeSkillId && s.enabled) || null
            : null
          const activePill = imageGenMode
            ? { label: 'Image', Icon: Sparkles, clear: () => setImageGenMode(false) }
            : chatMode === 'deep_research'
              ? { label: 'Deep Research', Icon: Microscope, clear: () => setChatMode('chat') }
              : chatMode === 'study'
                ? { label: 'Study', Icon: BookOpen, clear: () => setChatMode('chat') }
                : chatMode === 'space'
                  ? { label: 'Space', Icon: Layers, clear: () => setChatMode('chat') }
                  : webSearchEnabled
                    ? { label: 'Web', Icon: Globe, clear: () => setWebSearchEnabled(false) }
                    : activeSkillObj
                      ? {
                          label: activeSkillObj.name,
                          Icon: Wand2,
                          clear: () => setActiveSkillId(null),
                        }
                      : null
          if (!activePill) return null
          const PillIcon = activePill.Icon
          return (
            <div className="mb-1 flex items-center px-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  hapticLight()
                  activePill.clear()
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-pill-fg)] transition hover:opacity-90"
              >
                <PillIcon className="h-3 w-3" />
                <span>{activePill.label}</span>
                <X className="h-3 w-3 opacity-75" />
              </button>
            </div>
          )
        })()}

        <div className="flex items-end gap-1.5">
          {/* Left circular + button opening Attachment Bottom Sheet */}
          <button
            type="button"
            onClick={() => {
              hapticLight()
              setUploadError('')
              setAttachmentSheetOpen(true)
            }}
            disabled={isStreaming || Boolean(uploadingFileName)}
            title="Add attachment or toggle web search"
            aria-label="Open attachment options"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] transition hover:opacity-85 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {uploadingFileName ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-[19px] w-[19px]" strokeWidth={2} />
            )}
          </button>

          {/* Auto-expanding multiline textarea (1-6 lines) */}
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything"
            className="max-h-[156px] min-h-[36px] min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-base leading-[1.45] text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none sm:text-[15px]"
          />

          {/* Mic dictation button */}
          <button
            type="button"
            onClick={handleToggleDictation}
            disabled={isStreaming || isTranscribing}
            title={
              isTranscribing
                ? 'Transcribing audio'
                : isDictating
                  ? 'Stop recording'
                  : 'Voice input'
            }
            aria-label={
              isTranscribing
                ? 'Transcribing audio'
                : isDictating
                  ? 'Stop voice recording'
                  : 'Start voice recording'
            }
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
              isDictating
                ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)] animate-pulse'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isTranscribing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Mic className="h-[18px] w-[18px]" strokeWidth={1.75} />
            )}
          </button>

          {/* Right primary circular action: Stop / Send / Voice Mode */}
          {isStreaming ? (
            <button
              type="button"
              onClick={handleStop}
              title="Stop generating"
              aria-label="Stop generating"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)] transition hover:opacity-90 active:scale-95"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : uploadingFileName ? (
            <button
              type="button"
              disabled
              title="Reading file…"
              aria-label="Reading file, send disabled"
              className="flex h-9 w-9 shrink-0 cursor-not-allowed items-center justify-center rounded-full bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)] opacity-40"
            >
              <ArrowUp className="h-4 w-4 stroke-[2.25]" />
            </button>
          ) : canSend ? (
            <button
              type="submit"
              title="Send message"
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)] transition hover:opacity-90 active:scale-95"
            >
              <ArrowUp className="h-[18px] w-[18px] stroke-[2.25]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenLiveVoice}
              title="Live Voice mode"
              aria-label="Open Live Voice mode"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)] transition hover:opacity-90 active:scale-95"
            >
              <AudioLines className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </button>
          )}
        </div>
      </div>
    </form>
  )

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex h-[100dvh] w-full max-w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      {/* Full-viewport desktop drag-and-drop overlay */}
      {isDragOver && (
        <div className="pointer-events-none fixed inset-0 z-[9990] flex items-center justify-center bg-[var(--bg-backdrop)] backdrop-blur-sm">
          <div className="rounded-3xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-8 py-6 text-center">
            <p className="text-base font-semibold text-[var(--text-primary)]">
              Drop files or images to attach
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              PDF, DOCX, CSV, JSON, TXT, or images (max 10 MB)
            </p>
          </div>
        </div>
      )}

      {/* Collapsible ChatGPT-style Sidebar (260px docked on lg:) */}
      <ChatSidebar
        conversations={conversations.filter((c) => !c.temporary)}
        activeChatId={activeChatId}
        projects={projects}
        activeProjectId={activeProjectId}
        desktopOpen={desktopSidebarOpen}
        mobileOpen={mobileSidebarOpen}
        user={user}
        nickname={nickname}
        isSupabaseConfigured={isSupabaseConfigured}
        isSyncingCloud={isSyncingCloud}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onOpenTool={handleOpenTool}
        onOpenGlobalSearch={() => setActiveView('search')}
        onOpenProjectsView={() => {
          setMobileSidebarOpen(false)
          setActiveView('projects')
        }}
        onSelectProject={(projId) => {
          setActiveProjectId(projId)
        }}
        onOpenNewProject={handleOpenNewProject}
        onEditProject={handleEditProject}
        onRenameChat={handleRenameChat}
        onToggleArchiveChat={handleToggleArchiveChat}
        onExportChat={handleExportChat}
        onDeleteChat={handleDeleteChat}
        onOpenSettings={() => {
          setSettingsSubPage('root')
          setSettingsOpen(true)
        }}
        onOpenAuth={() => openAuthModal('signin')}
      />

      {/* Main Content Shell */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]">
        {/* Hidden ModelPicker triggered programmatically from More screen or custom pills */}
        <ModelPicker
          models={catalogModels}
          value={model}
          disabled={isStreaming}
          quotaMap={quotaMap}
          isOpen={modelPickerOpen}
          hideTrigger={true}
          onOpenChange={setModelPickerOpen}
          onChange={handleModelChange}
        />

        {activeView === 'more' ? (
          <MoreView
            pinnedTools={pinnedTools}
            onTogglePin={handleTogglePinTool}
            onOpenTool={handleOpenTool}
            onOpenSearch={() => setActiveView('search')}
          />
        ) : activeView === 'space' ? (
          <SpaceView
            artifacts={spaceArtifacts}
            onBack={() => setActiveView('home')}
            onOpenArtifact={(item) =>
              setCanvasPreview({
                open: true,
                language: item.language || 'html',
                code: item.html || '',
              })
            }
            onDeleteArtifact={handleDeleteSpaceArtifact}
            onCreateNewSpace={() => {
              clearTemporaryIfAny()
              setActiveChatId(null)
              setImageGenMode(false)
              setWebSearchEnabled(false)
              setChatMode('space')
              setActiveView('home')
              setTimeout(() => textareaRef.current?.focus(), 60)
            }}
          />
        ) : activeView === 'library' ? (
          <LibraryView
            items={libraryItems}
            onBack={() => setActiveView('home')}
            onToggleFavorite={handleToggleLibraryFavorite}
            onDeleteItem={handleDeleteLibraryItem}
            onUseInChat={handleUseLibraryItemInChat}
          />
        ) : activeView === 'meetings' ? (
          <MeetingsView
            apiBase={API_BASE}
            meetings={libraryItems.filter((i) => i.kind === 'meeting')}
            initialSelectedMeeting={selectedMeetingForView}
            onBack={() => setActiveView('home')}
            onSaveMeeting={handleSaveMeeting}
            onDeleteMeeting={handleDeleteLibraryItem}
            onOpenInChat={handleOpenMeetingInChat}
          />
        ) : activeView === 'skills' ? (
          <SkillsView
            skills={skills}
            activeSkillId={activeSkillId}
            onBack={() => setActiveView('home')}
            onToggleSkillEnabled={handleToggleSkillEnabled}
            onActivateSkill={handleActivateSkill}
            onCreateSkill={handleCreateSkill}
            onUpdateSkill={handleUpdateSkill}
            onDeleteSkill={handleDeleteSkill}
          />
        ) : activeView === 'scheduled' ? (
          <ScheduledView
            tasks={scheduledTasks}
            onBack={() => setActiveView('home')}
            onAddTask={handleAddScheduledTask}
            onToggleTask={handleToggleScheduledTask}
            onRunNow={handleRunScheduledTask}
            onDeleteTask={handleDeleteScheduledTask}
          />
        ) : activeView === 'projects' ? (
          <ProjectsView
            projects={projects}
            conversations={conversations}
            onBack={() => setActiveView('home')}
            onNewProject={handleOpenNewProject}
            onEditProject={handleEditProject}
            onNewChatInProject={handleNewChatInProject}
            onSelectChat={handleSelectChat}
          />
        ) : activeView === 'search' ? (
          <SearchView
            conversations={conversations}
            projects={projects}
            libraryItems={libraryItems}
            spaceArtifacts={spaceArtifacts}
            onBack={() => setActiveView('home')}
            onSelectChat={handleSelectChat}
            onSelectProject={(proj) => {
              if (proj?.id) handleNewChatInProject(proj.id)
            }}
            onSelectLibraryItem={handleUseLibraryItemInChat}
            onSelectSpaceArtifact={(artifact) => {
              setCanvasPreview({
                open: true,
                language: artifact.language || 'html',
                code: artifact.html || '',
              })
            }}
          />
        ) : activeView === 'home' ? (
          /* ===== HOME SCREEN (Redesigned ChatGPT Mobile Landing) ===== */
          <>
            <header className="relative z-20 shrink-0 pt-[env(safe-area-inset-top)]">
              <div className="flex h-16 items-center justify-between px-4">
                <button
                  type="button"
                  onClick={handleToggleSidebar}
                  title="Open menu"
                  aria-label="Open navigation sidebar"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] active:scale-95"
                >
                  <Menu className="h-5 w-5" strokeWidth={1.7} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    hapticLight()
                    setModelPickerOpen(true)
                  }}
                  aria-label="Select model"
                  className="inline-flex h-9 max-w-[200px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
                >
                  <span
                    title={statusMeta.title}
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      health.status === 'offline'
                        ? 'bg-[var(--text-subtle)]'
                        : 'bg-[var(--text-primary)]'
                    }`}
                  />
                  <span className="truncate">
                    {activeModelMeta?.shortLabel || 'ONE7 AI'}
                  </span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight()
                      setTemporaryChat((prev) => !prev)
                    }}
                    aria-pressed={temporaryChat}
                    title={temporaryChat ? 'Temporary chat on' : 'Start temporary chat'}
                    aria-label={temporaryChat ? 'Disable temporary chat' : 'Enable temporary chat'}
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
                      temporaryChat
                        ? 'border-[var(--accent-pill-bg)] bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <CircleDashed className="h-[19px] w-[19px]" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenLiveVoice}
                    title="Live Voice"
                    aria-label="Open Live Voice mode"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] active:scale-95"
                  >
                    <AudioLines className="h-[19px] w-[19px]" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            </header>

            <main className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto px-5 pb-4">
              <div className="mx-auto w-full max-w-md text-center animate-fade-up">
                {duePromptBanner && (
                  <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-[var(--bg-surface)] px-3.5 py-2.5 text-left text-xs text-[var(--text-primary)]">
                    <span className="flex min-w-0 items-center gap-2">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <span className="truncate">{duePromptBanner.title}</span>
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleRunScheduledTask(duePromptBanner)}
                        className="rounded-full bg-[var(--accent-pill-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-pill-fg)]"
                      >
                        Run
                      </button>
                      <button
                        type="button"
                        onClick={() => setDuePromptBanner(null)}
                        aria-label="Dismiss reminder"
                        className="rounded-full p-1 text-[var(--text-muted)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
                {temporaryChat && (
                  <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                      <CircleDashed className="h-3 w-3" />
                      <span>Temporary · Not saved</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight()
                        setTemporaryPersonalization((prev) => !prev)
                      }}
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        temporaryPersonalization
                          ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Use personalization: {temporaryPersonalization ? 'On' : 'Off'}
                    </button>
                  </div>
                )}
                <h1 className="text-[26px] font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                  {homeGreeting}
                </h1>

                {/* Minimal hairline-separated text-row prompt suggestions (no boxed cards) */}
                <div className="mt-8 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] text-left">
                  {HOME_SUGGESTIONS.map((item) => {
                    const Icon = item.icon
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          hapticLight()
                          sendMessage(item.text)
                        }}
                        className="flex w-full items-center gap-3 px-1 py-3.5 text-sm text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                      >
                        <Icon className="h-4 w-4 shrink-0 opacity-70" strokeWidth={1.6} />
                        <span className="truncate">{item.text}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </main>
          </>
        ) : (
          /* ===== ACTIVE CHAT SCREEN (Exact ChatGPT Bubbleless Reading Experience) ===== */
          <>
            <header className="relative z-20 shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 pt-[env(safe-area-inset-top)] backdrop-blur-md">
              <div className="flex h-15 items-center justify-between gap-2 px-3 sm:px-5">
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight()
                      void stopSpeaking()
                      setSpeakingMessageId(null)
                      setActiveView('home')
                    }}
                    title="Back to Home"
                    aria-label="Back to Home"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] md:hidden"
                  >
                    <ChevronLeft className="h-5 w-5" strokeWidth={1.8} />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleSidebar}
                    title="Toggle sidebar"
                    aria-label="Toggle chat history sidebar"
                    className="hidden h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] md:inline-flex"
                  >
                    <Menu className="h-5 w-5" strokeWidth={1.7} />
                  </button>
                </div>

                {/* Center Model Pill + tiny Project badge */}
                <div className="flex min-w-0 items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight()
                      setModelPickerOpen(true)
                    }}
                    disabled={isStreaming}
                    aria-label="Switch model"
                    className="inline-flex h-9 max-w-[190px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
                  >
                    <span className="truncate">
                      {activeModelMeta?.shortLabel || activeModelMeta?.label || model}
                    </span>
                  </button>
                  {activeProjectForHeader && (
                    <button
                      type="button"
                      onClick={() => handleEditProject(activeProjectForHeader)}
                      className="hidden max-w-[110px] items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)] sm:inline-flex"
                    >
                      <Folder className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">{activeProjectForHeader.name}</span>
                    </button>
                  )}
                </div>

                {/* Right: New Chat + overflow menu */}
                <div className="relative flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={handleNewChat}
                    title="New Chat"
                    aria-label="Start new chat"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                  >
                    <SquarePen className="h-[19px] w-[19px]" strokeWidth={1.75} />
                  </button>

                  {activeChatId && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight()
                        setChatMenuOpen((prev) => !prev)
                      }}
                      aria-label="Chat options"
                      aria-expanded={chatMenuOpen}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                    >
                      <MoreHorizontal className="h-5 w-5" strokeWidth={1.8} />
                    </button>
                  )}

                  {chatMenuOpen && activeConversation && (
                    <>
                      <div
                        onClick={() => setChatMenuOpen(false)}
                        className="fixed inset-0 z-30"
                      />
                      <div className="fixed top-[calc(3.75rem+env(safe-area-inset-top))] right-3 z-40 w-52 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-1.5 animate-fade-up">
                        <button
                          type="button"
                          onClick={() => {
                            setChatMenuOpen(false)
                            setActiveRenameDraft(activeConversation.title || 'New Chat')
                            setRenamingActiveChat(true)
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        >
                          <Pencil className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <span>Rename</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setChatMenuOpen(false)
                            handleExportChat(activeConversation.id, 'md')
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        >
                          <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <span>Export Markdown</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setChatMenuOpen(false)
                            handleExportChat(activeConversation.id, 'txt')
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        >
                          <FileText className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <span>Export Text</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setChatMenuOpen(false)
                            handleToggleArchiveChat(activeConversation.id)
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        >
                          <Archive className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <span>{activeConversation.archived ? 'Unarchive' : 'Archive'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setChatMenuOpen(false)
                            hapticWarning()
                            handleDeleteChat(activeConversation.id)
                            setActiveView('home')
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Inline rename bar when triggered from overflow menu */}
              {renamingActiveChat && activeConversation && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleRenameChat(activeConversation.id, activeRenameDraft)
                    setRenamingActiveChat(false)
                  }}
                  className="mx-auto flex max-w-3xl items-center gap-2 border-t border-[var(--border-hairline)] px-4 py-2"
                >
                  <input
                    type="text"
                    autoFocus
                    maxLength={80}
                    value={activeRenameDraft}
                    onChange={(e) => setActiveRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setRenamingActiveChat(false)
                    }}
                    className="h-8 min-w-0 flex-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none"
                  />
                  <button
                    type="submit"
                    className="h-8 rounded-full bg-[var(--accent-pill-bg)] px-3 text-xs font-semibold text-[var(--accent-pill-fg)]"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenamingActiveChat(false)}
                    className="h-8 rounded-full border border-[var(--border-hairline)] px-3 text-xs text-[var(--text-muted)]"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </header>

            <main
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="relative z-10 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 sm:px-6"
            >
              <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-6 py-5 pb-6">
                {temporaryChat && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-3 py-1 text-[11px] text-[var(--text-muted)]">
                      <CircleDashed className="h-3 w-3" />
                      <span>Temporary · Not saved</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight()
                        setTemporaryPersonalization((prev) => !prev)
                      }}
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        temporaryPersonalization
                          ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Use personalization: {temporaryPersonalization ? 'On' : 'Off'}
                    </button>
                  </div>
                )}
                {messages.map((msg) => {
                  const candidateFact =
                    !temporaryChat &&
                    memoryEnabled &&
                    msg.role === 'user' &&
                    !dismissedMemoryIds.has(msg.id)
                      ? detectMemorableFact(msg.content)
                      : null
                  const alreadyInMemory =
                    candidateFact &&
                    memories.some(
                      (m) => m.content?.trim().toLowerCase() === candidateFact.toLowerCase(),
                    )
                  const suggestion =
                    candidateFact && (!alreadyInMemory || savedMemoryIds.has(msg.id))
                      ? candidateFact
                      : null

                  return (
                    <ChatMessageRow
                      key={msg.id}
                      msg={msg}
                      isCopied={copiedId === msg.id}
                      isSpeaking={speakingMessageId === msg.id}
                      isStreaming={isStreaming}
                      canSpeak={speechSynthAvailable}
                      isTemporary={temporaryChat}
                      memorySuggestion={suggestion}
                      memorySuggestionSaved={savedMemoryIds.has(msg.id)}
                      onSaveMemorySuggestion={handleSaveMemorySuggestion}
                      onDismissMemorySuggestion={handleDismissMemorySuggestion}
                      onCopy={handleCopy}
                      onShare={handleShareMessage}
                      onSpeak={handleSpeakMessage}
                      onRetry={handleRetryMessage}
                      onEditResend={handleEditResend}
                      onRegenerate={handleRegenerateMessage}
                      onFeedback={handleFeedbackMessage}
                      onRemember={handleAddMemory}
                      onPreviewCode={handlePreviewCode}
                      onSaveGeneratedImage={handleSaveGeneratedImage}
                      onSaveFlashcardDeck={handleSaveFlashcardDeck}
                      onSwitchVersion={handleSwitchVersion}
                      onSwitchModel={handleOpenModelPicker}
                      activeResearchId={activeResearchId}
                      steerNotice={steerNotice}
                      onSteerResearch={handleSteerResearch}
                    />
                  )
                })}
                <div ref={messagesEndRef} />
              </div>
            </main>
          </>
        )}

        {/* Shared floating expandable Composer (Home & Chat) */}
        {isChatOrHome && <footer className="relative z-20 shrink-0">{sharedComposer}</footer>}

        {/* Mobile-first Bottom Navigation Bar (auto-hidden in active chat & when keyboard is open) */}
        {showBottomNav && (
          <BottomNav
            activeView={activeView}
            hasActiveChat={Boolean(activeChatId)}
            pinnedTools={pinnedTools}
            onSelectHome={() => setActiveView('home')}
            onSelectDot={() => {
              if (activeChatId) setActiveView('chat')
              else {
                setActiveView('home')
                setTimeout(() => textareaRef.current?.focus(), 60)
              }
            }}
            onSelectTool={handleOpenTool}
            onSelectMore={() => setActiveView('more')}
          />
        )}
      </div>

      {/* Portaled ChatGPT-style Attachment Bottom Sheet */}
      <AttachmentSheet
        isOpen={attachmentSheetOpen}
        activeMode={chatMode}
        webSearchEnabled={webSearchEnabled}
        imageGenMode={imageGenMode}
        skills={skills}
        activeSkillId={activeSkillId}
        onClose={() => setAttachmentSheetOpen(false)}
        onPickCamera={() => cameraInputRef.current?.click()}
        onPickPhotos={() => photoInputRef.current?.click()}
        onPickFiles={handleOpenFilePicker}
        onToggleWebSearch={() => {
          setChatMode('chat')
          setImageGenMode(false)
          setWebSearchEnabled((prev) => !prev)
        }}
        onSelectMode={(nextMode) => {
          setImageGenMode(false)
          setWebSearchEnabled(false)
          setChatMode(nextMode)
        }}
        onToggleImageGen={() => {
          setChatMode('chat')
          setWebSearchEnabled(false)
          setImageGenMode((prev) => !prev)
        }}
        onSelectSkill={(skill) => setActiveSkillId(skill ? skill.id : null)}
      />

      {/* Sandboxed Live HTML / SVG Canvas Preview with Save to Space */}
      <CanvasPreviewModal
        isOpen={canvasPreview.open}
        language={canvasPreview.language}
        code={canvasPreview.code}
        onSaveToSpace={handleSaveToSpace}
        onClose={() => setCanvasPreview((prev) => ({ ...prev, open: false }))}
      />

      {/* Settings modal */}
      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        stylePrefs={stylePrefs}
        onChangeStylePrefs={setStylePrefs}
        theme={theme}
        subPage={settingsSubPage}
        onSubPageChange={setSettingsSubPage}
        defaultSystemPrompt={DEFAULT_SYSTEM_PROMPT}
        conversationCount={conversations.filter((c) => c.messages.length > 0).length}
        user={user}
        nickname={nickname}
        appBuild={APP_BUILD}
        memories={memories}
        memoryEnabled={memoryEnabled}
        isSupabaseConfigured={isSupabaseConfigured}
        isCloudSynced={Boolean(user)}
        deleteConfirmOpenExternal={deleteConfirmOpen}
        onDeleteConfirmChange={setDeleteConfirmOpen}
        onChangeTheme={setTheme}
        onClose={() => {
          setDeleteConfirmOpen(false)
          setSettingsSubPage('root')
          setSettingsOpen(false)
        }}
        onUpdateSettings={handleUpdateSettings}
        onSaveNickname={handleSaveNickname}
        onToggleMemoryEnabled={handleToggleMemoryEnabled}
        onAddMemory={handleAddMemory}
        onUpdateMemory={handleUpdateMemory}
        onDeleteMemory={handleDeleteMemory}
        onSelectAgent={handleSelectAgent}
        onExportAllData={handleExportAllData}
        onClearAllChats={handleClearAllChats}
        onOpenAuth={openAuthModal}
        onSignOut={handleSignOut}
        onDeleteAccount={handleDeleteAccount}
      />

      {/* Project create / edit modal (portaled z-[9999]) */}
      <ProjectModal
        isOpen={projectModalOpen}
        project={editingProject}
        apiBase={API_BASE}
        onClose={() => {
          setProjectModalOpen(false)
          setEditingProject(null)
        }}
        onSave={handleSaveProject}
        onDelete={handleDeleteProject}
      />

      {/* Supabase Auth modal */}
      <AuthModal
        key={authModalMode}
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
      />

      {/* Live Voice overlay */}
      <LiveVoiceOverlay
        isOpen={liveVoiceOpen}
        voiceState={liveVoiceState}
        transcript={liveTranscript}
        replyPreview={liveReplyPreview}
        error={liveVoiceError}
        autoSend={voiceAutoSend}
        autoListen={voiceAutoListen}
        muted={voiceMuted}
        onToggleAutoSend={() => setVoiceAutoSend((prev) => !prev)}
        onToggleAutoListen={() => setVoiceAutoListen((prev) => !prev)}
        onToggleMute={() => {
          setVoiceMuted((prev) => {
            const next = !prev
            if (next) void stopSpeaking()
            return next
          })
        }}
        onPrimaryAction={handleLivePrimaryAction}
        onClose={handleCloseLiveVoice}
      />
    </div>
  )
}
