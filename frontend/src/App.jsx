import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import {
  AlertCircle,
  ArrowUp,
  AudioLines,
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Folder,
  Globe,
  Image as ImageIcon,
  Loader2,
  Mic,
  PanelLeft,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Share2,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  X,
} from 'lucide-react'
import AuthModal from './components/AuthModal'
import ChatSidebar from './components/ChatSidebar'
import LiveVoiceOverlay from './components/LiveVoiceOverlay'
import MarkdownMessage from './components/MarkdownMessage'
import ModelPicker from './components/ModelPicker'
import SettingsModal from './components/SettingsModal'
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

const APP_BUILD = '2026.12.25-r2'
const DEFAULT_API_BASE = import.meta.env.PROD
  ? 'https://one7-ai-api.onrender.com'
  : 'http://localhost:5000'
const API_BASE = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, '')
const HEALTH_POLL_INTERVAL_MS = 10000
const RENDER_KEEPALIVE_INTERVAL_MS = 9 * 60 * 1000
const STREAM_FLUSH_INTERVAL_MS = 32
const CLIENT_FETCH_TIMEOUT_MS = 55000
const STREAM_STALL_TIMEOUT_MS = 22000
const STORAGE_KEY = 'one7_ai_conversations_v1'
const SETTINGS_STORAGE_KEY = 'one7_ai_settings_v1'
const NICKNAME_STORAGE_KEY = 'one7_nickname'
const DEFAULT_TEMPERATURE = 0.7
const EMPTY_MESSAGES = []
const EMPTY_DOCS = []

const ChatMessageRow = memo(function ChatMessageRow({
  msg,
  isCopied,
  isSpeaking,
  isStreaming,
  canSpeak,
  onCopy,
  onShare,
  onSpeak,
  onRetry,
  onEditResend,
  onRegenerate,
  onFeedback,
  onRemember,
  onSwitchModel,
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [editDraft, setEditDraft] = useState('')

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
            className="w-full max-w-[92%] rounded-2xl border border-white/30 bg-[#141414] p-3 sm:max-w-[78%]"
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
              className="w-full resize-y bg-transparent text-[15px] leading-relaxed text-white outline-none placeholder-white/40"
            />
            <div className="mt-2.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={cancelEdit}
                className="inline-flex h-8 items-center rounded-lg border border-white/[0.16] px-3 text-xs font-medium text-white/75 transition hover:bg-white/[0.08] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!editDraft.trim() || isStreaming}
                className="inline-flex h-8 items-center rounded-lg bg-white px-3 text-xs font-semibold text-black transition hover:bg-white/85 disabled:cursor-not-allowed disabled:opacity-40"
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
        <div className="max-w-[85%] rounded-2xl rounded-br-md border border-white/[0.14] bg-[#141414] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-white sm:max-w-[75%]">
          {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {msg.attachments.map((att) => (
                <div
                  key={att.id || att.name}
                  className="inline-flex max-w-full items-center gap-2 rounded-lg border border-white/[0.16] bg-black px-2 py-1 text-[11px] text-white/85"
                >
                  {att.type === 'image' && att.dataUrl ? (
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="h-5 w-5 shrink-0 rounded object-cover"
                    />
                  ) : att.type === 'image' ? (
                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-white/70" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-white/70" />
                  )}
                  <span className="max-w-[160px] truncate font-medium">
                    {att.name}
                  </span>
                  {att.size ? (
                    <span className="shrink-0 text-white/45">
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
          <div className="mt-1 flex items-center gap-1 opacity-70 transition md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100">
            {msg.content && (
              <button
                type="button"
                onClick={() => onRemember?.(msg.content)}
                title="Save to memory"
                aria-label="Remember this message"
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-white/40 transition hover:bg-[#141414] hover:text-white"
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
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-white/40 transition hover:bg-[#141414] hover:text-white"
            >
              <Pencil className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>
        )}
      </div>
    )
  }

  if (msg.isQuotaNotice) {
    return (
      <div className="flex items-start gap-3 animate-fade-up">
        <img
          src="/logo.png"
          alt="ONE7 AI"
          className="mt-0.5 h-7 w-7 shrink-0 rounded-lg bg-black object-cover ring-1 ring-white/[0.14]"
        />
        <div className="max-w-[88%] rounded-2xl border border-white/[0.2] bg-[#0D0D0D] px-4 py-3.5 text-sm leading-relaxed text-white sm:max-w-[80%]">
          <p className="whitespace-pre-wrap break-words text-white/90">
            {msg.content}
          </p>
          <button
            type="button"
            onClick={onSwitchModel}
            className="mt-3 inline-flex h-9 items-center justify-center rounded-xl bg-white px-4 text-xs font-semibold text-black transition hover:bg-white/85 active:scale-[0.97]"
          >
            Switch Model
          </button>
        </div>
      </div>
    )
  }

  if (msg.isError) {
    return (
      <div className="flex items-start gap-3 animate-fade-up">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.1] text-white">
          <AlertCircle className="h-4 w-4" />
        </div>
        <div className="max-w-[88%] rounded-2xl border border-white/[0.2] bg-[#0A0A0A] px-4 py-3 text-sm leading-relaxed text-white sm:max-w-[80%]">
          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
          {msg.retryText && (
            <button
              type="button"
              disabled={isStreaming}
              onClick={() => onRetry(msg.retryText, msg.id)}
              className="mt-2.5 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-black transition hover:bg-white/85 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="group flex items-start gap-3 animate-fade-up">
      <img
        src="/logo.png"
        alt="ONE7 AI"
        className="mt-1 h-7 w-7 shrink-0 rounded-lg bg-black object-cover ring-1 ring-white/[0.14]"
      />
      <div className="min-w-0 max-w-[calc(100%-2.5rem)] flex-1">
        {msg.searchingWeb && (
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-[#0A0A0A] px-3 py-1 text-[11px] font-medium text-white/75 animate-pulse">
            <Globe className="h-3 w-3 shrink-0 text-white/80" />
            <span>Searching the web…</span>
          </div>
        )}

        <div className="block w-full max-w-full overflow-hidden py-0.5">
          <MarkdownMessage
            content={msg.content}
            streaming={Boolean(msg.streaming)}
          />
        </div>

        {Array.isArray(msg.sources) && msg.sources.length > 0 && (
          <div className="mt-2.5 flex w-full max-w-full gap-2 overflow-x-auto pb-1">
            {msg.sources.map((src, idx) => (
              <a
                key={src.url || idx}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group/src flex min-w-[168px] max-w-[220px] shrink-0 flex-col justify-between rounded-xl border border-white/[0.12] bg-[#0A0A0A] px-3 py-2 text-left transition hover:border-white/40 hover:bg-[#141414]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-4 min-w-[18px] items-center justify-center rounded bg-white px-1 font-mono text-[10px] font-bold text-black">
                    {src.id ?? idx + 1}
                  </span>
                  <span className="truncate text-[10px] text-white/45">
                    {src.domain || 'source'}
                  </span>
                  <ExternalLink className="h-2.5 w-2.5 shrink-0 text-white/35 transition group-hover/src:text-white/80" />
                </div>
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug font-medium text-white/85">
                  {src.title || src.domain || src.url}
                </p>
              </a>
            ))}
          </div>
        )}

        {msg.error && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.2] bg-[#0A0A0A] px-3 py-2 text-xs text-white/90">
            <span className="flex min-w-0 items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />
              <span className="whitespace-pre-wrap break-words">
                {msg.error}
              </span>
            </span>
            {msg.retryText && (
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => onRetry(msg.retryText, msg.id)}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-semibold text-black transition hover:bg-white/85 active:scale-[0.97] disabled:opacity-40"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {!msg.streaming && msg.content && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1 opacity-80 transition-opacity md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100">
            <button
              type="button"
              onClick={() => onCopy(msg.id, msg.content)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-white/45 transition hover:bg-[#141414] hover:text-white"
            >
              {isCopied ? (
                <>
                  <Check className="h-3 w-3" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {canSpeak && (
              <button
                type="button"
                onClick={() => onSpeak(msg.id, msg.content)}
                aria-label={isSpeaking ? 'Stop reading aloud' : 'Read message aloud'}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition hover:bg-[#141414] hover:text-white ${
                  isSpeaking ? 'text-white' : 'text-white/45'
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

function getTimeGreeting(nickname = '', date = new Date()) {
  const clean = sanitizeNickname(nickname)
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return clean ? `Good morning, ${clean}` : 'Good morning'
  if (hour >= 12 && hour < 17) return clean ? `Good afternoon, ${clean}` : 'Good afternoon'
  if (hour >= 17 && hour < 21) return clean ? `Good evening, ${clean}` : 'Good evening'
  return clean ? `What's on your mind, ${clean}?` : "What's on your mind?"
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
  const [projects, setProjects] = useState(() => loadProjectsLocal())
  const [activeProjectId, setActiveProjectId] = useState(null)
  const [projectModalOpen, setProjectModalOpen] = useState(false)
  const [editingProject, setEditingProject] = useState(null)
  const [chatProjectMap, setChatProjectMap] = useState(() => loadChatProjectMap())
  const [memories, setMemories] = useState(() => loadMemoriesLocal())
  const [memoryEnabled, setMemoryEnabled] = useState(() => loadMemoryEnabledLocal())
  const [memoryNotice, setMemoryNotice] = useState('')
  const [webSearchEnabled, setWebSearchEnabled] = useState(false)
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
  const voiceMutedRef = useRef(false)
  const sendMessageRef = useRef(null)
  const overlayStateRef = useRef({
    deleteConfirmOpen: false,
    authModalOpen: false,
    modelPickerOpen: false,
    liveVoiceOpen: false,
    projectModalOpen: false,
    settingsOpen: false,
    mobileSidebarOpen: false,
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

  // Cleanup recorder, mic stream & TTS on unmount
  useEffect(() => {
    return () => {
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
  }, [cleanupAudioResources])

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
    hapticMedium()
    setVoiceError('')
    setIsDictating(false)
    setLiveReplyPreview('')
    setLiveVoiceOpen(true)
    liveVoiceOpenRef.current = true
    startLiveListening()
  }, [startLiveListening])

  const handleCloseLiveVoice = useCallback(() => {
    liveVoiceOpenRef.current = false
    setLiveVoiceOpen(false)
    stopAudioRecording({ cancel: true })
    void stopSpeaking()
    setSpeakingMessageId(null)
    setLiveVoiceState('idle')
    setLiveTranscript('')
    setLiveReplyPreview('')
    setLiveVoiceError('')
  }, [stopAudioRecording])

  // Keep latest overlay flags in a ref so native Back button / popstate never read stale state
  useEffect(() => {
    overlayStateRef.current = {
      deleteConfirmOpen,
      authModalOpen,
      modelPickerOpen,
      liveVoiceOpen,
      projectModalOpen,
      settingsOpen,
      mobileSidebarOpen,
    }
  }, [
    deleteConfirmOpen,
    authModalOpen,
    modelPickerOpen,
    liveVoiceOpen,
    projectModalOpen,
    settingsOpen,
    mobileSidebarOpen,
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
      setDeleteConfirmOpen(false)
      setSettingsOpen(false)
      return true
    }
    if (state.mobileSidebarOpen) {
      setMobileSidebarOpen(false)
      return true
    }
    return false
  }, [handleCloseLiveVoice])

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
    if (liveVoiceState === 'listening') {
      stopAudioRecording({ cancel: false })
      return
    }

    if (liveVoiceState === 'transcribing') {
      return
    }

    if (liveVoiceState === 'speaking') {
      stopSpeaking()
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
  }, [liveVoiceState, startLiveListening, stopAudioRecording])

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

  // Persist conversations to localStorage only when signed out (fallback mode)
  useEffect(() => {
    if (user) return
    try {
      const serializable = conversations
        .filter((chat) => chat.messages.length > 0)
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
            return {
              ...msg,
              streaming: false,
              searchingWeb: false,
              ...(safeAttachments ? { attachments: safeAttachments } : {}),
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
    if (Capacitor.isNativePlatform()) {
      appStateHandlePromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          checkHealth()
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

  const handleNewChat = useCallback(() => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsStreaming(false)
    setActiveChatId(null)
    setInput('')
    setMobileSidebarOpen(false)
    shouldAutoScrollRef.current = true
    textareaRef.current?.focus()
  }, [])

  const handleSelectChat = useCallback(
    (chatId) => {
      if (chatId === activeChatId) {
        setMobileSidebarOpen(false)
        return
      }
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      setIsStreaming(false)
      setActiveChatId(chatId)
      const target = conversations.find((c) => c.id === chatId)
      if (target?.model) {
        setModel(target.model)
      }
      setMobileSidebarOpen(false)
      shouldAutoScrollRef.current = true
    },
    [activeChatId, conversations],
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

  const handleFileSelected = useCallback(async (event) => {
    const rawFile = event.target.files?.[0]
    event.target.value = ''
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

  const sendMessage = useCallback(
    async (rawText, options = {}) => {
      const { retryErrorMsgId = null, overrideMessages = null } = options
      if (isSendingRef.current) return

      const activeAttachments = retryErrorMsgId || overrideMessages ? [] : attachments
      const hasAttachments = activeAttachments.length > 0
      const hasImages = activeAttachments.some((item) => item.type === 'image')
      const trimmed = String(rawText || '').trim()
      if ((!trimmed && !hasAttachments) || isStreaming || uploadingFileName) return

      // Intercept /remember <fact> command without calling the chat backend
      const rememberMatch = !hasAttachments && !retryErrorMsgId && !overrideMessages
        ? /^\/remember(?:\s+([\s\S]+))?$/i.exec(trimmed)
        : null
      if (rememberMatch) {
        const fact = (rememberMatch[1] || '').trim()
        if (fact) {
          handleAddMemory(fact)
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
      const syncUserId = userIdRef.current

      // Persist newly uploaded documents in IndexedDB & live ref keyed by chatId
      const newDocs = activeAttachments.filter(
        (item) => item.type === 'document' && typeof item.text === 'string' && item.text.trim(),
      )
      if (newDocs.length > 0) {
        const merged = await saveChatDocs(targetChatId, newDocs)
        chatDocsRef.current.set(targetChatId, merged)
        setLoadedChatDocs({ chatId: targetChatId, docs: merged })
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

      const assistantMessage = createMessage('assistant', '', { streaming: true })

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
          projectId: targetProjectId,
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
      const activeMemoriesPayload = memoryEnabled
        ? memories
            .filter((m) => m.enabled !== false && m.content?.trim())
            .map((m) => ({ content: m.content, enabled: true }))
        : []

      try {
        const response = await fetch(`${API_BASE}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: historyPayload,
            model,
            systemPrompt: settings.systemPrompt.trim() || DEFAULT_SYSTEM_PROMPT,
            temperature: settings.temperature,
            nickname: sanitizeNickname(nickname),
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
            if (!line.startsWith('data:')) continue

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
          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
            ...msg,
            streaming: false,
            searchingWeb: false,
            content: accumulated,
          }))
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
                  if (liveVoiceOpenRef.current) {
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
      }
    },
    [
      activeChatId,
      activeProjectId,
      attachments,
      conversations,
      handleAddMemory,
      isStreaming,
      memories,
      memoryEnabled,
      model,
      nickname,
      projects,
      quotaMap,
      settings,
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
      const updatedUserMsg = { ...targetChat.messages[idx], content: newText }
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
      const precedingSlice = targetChat.messages.slice(0, idx)
      const lastUser = [...precedingSlice].reverse().find((m) => m.role === 'user')
      if (!lastUser?.content) return
      sendMessageRef.current?.(lastUser.content, { overrideMessages: precedingSlice })
    },
    [activeChatId, conversations, isStreaming],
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

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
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
  const greeting = getTimeGreeting(nickname)
  const showNightPromptOnly = greeting.startsWith("What's on your mind")

  return (
    <div className="relative flex h-[100dvh] w-full max-w-full overflow-hidden bg-[#000000] text-white">
      {/* Collapsible left sidebar (desktop) / slide-over drawer (mobile) */}
      <ChatSidebar
        conversations={conversations}
        activeChatId={activeChatId}
        projects={projects}
        activeProjectId={activeProjectId}
        desktopOpen={desktopSidebarOpen}
        mobileOpen={mobileSidebarOpen}
        user={user}
        isSupabaseConfigured={isSupabaseConfigured}
        isSyncingCloud={isSyncingCloud}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onNewChatInProject={handleNewChatInProject}
        onSelectProject={setActiveProjectId}
        onOpenNewProject={handleOpenNewProject}
        onEditProject={handleEditProject}
        onRenameChat={handleRenameChat}
        onToggleArchiveChat={handleToggleArchiveChat}
        onExportChat={handleExportChat}
        onDeleteChat={handleDeleteChat}
        onOpenAuth={() => openAuthModal('signin')}
        onSignOut={handleSignOut}
      />

      {/* Main chat shell */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden bg-[#000000]">
        {/* Spacious mobile-friendly top header (min 64px, 44x44 tap targets) */}
        <header className="relative z-20 shrink-0 border-b border-white/[0.1] bg-[#000000]/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
          <div className="flex min-h-[64px] items-center justify-between gap-2 px-3 sm:px-5">
            <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-2.5">
              {/* Sidebar toggle (44x44 tap target) */}
              <button
                type="button"
                onClick={handleToggleSidebar}
                title="Toggle chat history"
                aria-label="Toggle chat history sidebar"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 transition hover:bg-[#141414] hover:text-white active:scale-[0.95]"
              >
                <PanelLeft className="h-[22px] w-[22px]" />
              </button>

              <div
                className={`flex items-center gap-2 ${
                  desktopSidebarOpen ? 'md:hidden' : 'md:flex'
                }`}
              >
                <img
                  src="/logo.png"
                  alt="ONE7 AI"
                  className="hidden h-7 w-7 shrink-0 rounded-lg bg-black object-cover ring-1 ring-white/[0.14] sm:block"
                />
                <span className="hidden text-sm font-semibold tracking-[0.12em] text-white sm:inline">
                  ONE7 <span className="text-white/55">AI</span>
                </span>
              </div>

              {/* Minimal live connection dot */}
              <span
                title={statusMeta.title}
                aria-label={statusMeta.title}
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${statusMeta.dotClass}`}
              />

              {/* Subtle active project badge */}
              {activeProjectForHeader && (
                <button
                  type="button"
                  onClick={() => handleEditProject(activeProjectForHeader)}
                  title={`Project: ${activeProjectForHeader.name}`}
                  className="hidden max-w-[140px] items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#0A0A0A] px-2.5 py-1 text-[11px] font-medium text-white/80 transition hover:border-white/35 hover:text-white sm:inline-flex"
                >
                  <Folder className="h-3 w-3 shrink-0 text-white/70" />
                  <span className="truncate">{activeProjectForHeader.name}</span>
                </button>
              )}
            </div>

            <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">
              {/* Custom B&W Model Selector (Bottom sheet on mobile, popover on desktop) */}
              <ModelPicker
                models={catalogModels}
                value={model}
                disabled={isStreaming}
                quotaMap={quotaMap}
                isOpen={modelPickerOpen}
                onOpenChange={setModelPickerOpen}
                onChange={handleModelChange}
              />

              {/* Subtle Export button when active chat has messages */}
              {activeChatId && messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleExportChat(activeChatId, 'md')}
                  title="Export chat as Markdown"
                  aria-label="Export chat as Markdown"
                  className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/75 transition hover:bg-[#141414] hover:text-white active:scale-[0.95] sm:inline-flex"
                >
                  <Download className="h-[19px] w-[19px]" />
                </button>
              )}

              {/* Settings button (44x44 tap target) */}
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Settings"
                aria-label="Open settings"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 transition hover:bg-[#141414] hover:text-white active:scale-[0.95]"
              >
                <Settings className="h-[21px] w-[21px]" />
              </button>

              {/* New Chat button (44x44 tap target on mobile) */}
              <button
                type="button"
                onClick={handleNewChat}
                title="New Chat"
                aria-label="Start new chat"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white text-black transition hover:bg-white/85 active:scale-[0.95] sm:h-10 sm:w-auto sm:px-3.5"
              >
                <Plus className="h-[21px] w-[21px] stroke-[2.25] sm:h-4 sm:w-4" />
                <span className="hidden text-xs font-semibold sm:inline">New</span>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable chat area */}
        <main
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="relative z-10 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 sm:px-6"
        >
          <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col py-6 sm:py-10">
            {messages.length === 0 ? (
              /* Ultra-minimal dynamic time greeting empty state */
              <div className="my-auto flex flex-col items-center text-center animate-fade-up">
                <h1 className="text-3xl font-medium tracking-tight text-white sm:text-4xl">
                  {greeting}
                </h1>
                {!showNightPromptOnly && (
                  <p className="mt-2.5 text-sm text-white/50">
                    What&apos;s on your mind?
                  </p>
                )}
              </div>
            ) : (
              /* Message list */
              <div className="flex flex-col gap-6 pb-4">
                {messages.map((msg) => (
                  <ChatMessageRow
                    key={msg.id}
                    msg={msg}
                    isCopied={copiedId === msg.id}
                    isSpeaking={speakingMessageId === msg.id}
                    isStreaming={isStreaming}
                    canSpeak={speechSynthAvailable}
                    onCopy={handleCopy}
                    onShare={handleShareMessage}
                    onSpeak={handleSpeakMessage}
                    onRetry={handleRetryMessage}
                    onEditResend={handleEditResend}
                    onRegenerate={handleRegenerateMessage}
                    onFeedback={handleFeedbackMessage}
                    onRemember={handleAddMemory}
                    onSwitchModel={handleOpenModelPicker}
                  />
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </main>

        {/* Airy floating bottom composer */}
        <footer className="relative z-20 shrink-0 px-3.5 pt-2 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-5">
          <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl">
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileSelected}
              accept=".pdf,.docx,.txt,.md,.csv,.json,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.sql,.log,image/*"
              className="hidden"
            />

            {/* Memory saved confirmation notice */}
            {memoryNotice && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-white/[0.18] bg-[#0A0A0A] px-3 py-1.5 text-xs text-white/90 animate-fade-up">
                <span className="flex min-w-0 items-center gap-1.5">
                  <Bookmark className="h-3.5 w-3.5 shrink-0 text-white" />
                  <span className="truncate">{memoryNotice}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMemoryNotice('')}
                  aria-label="Dismiss memory notice"
                  className="shrink-0 text-white/45 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Voice recording / transcribing / error indicator */}
            {(isDictating || isTranscribing || voiceError) && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-white/[0.14] bg-[#0A0A0A] px-3 py-1.5 text-xs">
                {voiceError ? (
                  <span className="flex items-center gap-1.5 text-white/85">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-white" />
                    <span>{voiceError}</span>
                  </span>
                ) : isTranscribing ? (
                  <span className="flex min-w-0 items-center gap-2 text-white/80">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-white" />
                    <span className="truncate">Transcribing with Whisper…</span>
                  </span>
                ) : (
                  <span className="flex min-w-0 items-center gap-2 text-white/85">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-white animate-pulse" />
                    <span className="truncate">
                      Recording… Tap mic to stop &amp; transcribe
                    </span>
                  </span>
                )}
              </div>
            )}

            {/* Active chat persisted document context indicator */}
            {activeChatDocs.length > 0 && attachments.length === 0 && !uploadingFileName && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                {activeChatDocs.map((doc) => (
                  <span
                    key={doc.id || doc.name}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#0A0A0A] px-2.5 py-1 text-[11px] text-white/65"
                  >
                    <FileText className="h-3 w-3 shrink-0 text-white/75" />
                    <span className="max-w-[200px] truncate">{doc.name}</span>
                    <span className="shrink-0 text-white/40">active</span>
                  </span>
                ))}
              </div>
            )}

            {/* Attachment upload preview chips & status */}
            {(uploadingFileName || uploadError || attachments.length > 0) && (
              <div className="mb-2 space-y-1.5">
                {uploadError && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.2] bg-[#0A0A0A] px-3 py-1.5 text-xs text-white/85">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-white" />
                      <span className="truncate">{uploadError}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setUploadError('')}
                      aria-label="Dismiss upload error"
                      className="shrink-0 text-white/50 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="inline-flex max-w-full items-center gap-2 rounded-xl border border-white/[0.16] bg-[#0A0A0A] py-1.5 pl-2 pr-1.5 text-xs text-white"
                    >
                      {att.type === 'image' && att.dataUrl ? (
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="h-8 w-8 shrink-0 rounded-lg border border-white/[0.1] object-cover"
                        />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.08] text-white">
                          <FileText className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="max-w-[160px] truncate text-xs font-medium text-white sm:max-w-[220px]">
                          {att.name}
                        </p>
                        <p className="text-[10px] text-white/45">
                          {formatFileSize(att.size)}
                          {att.truncated ? ' · truncated' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAttachment(att.id)}
                        aria-label={`Remove ${att.name}`}
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white/50 transition hover:bg-white/[0.12] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  {uploadingFileName && (
                    <div className="inline-flex max-w-full items-center gap-2 rounded-xl border border-white/[0.14] bg-[#0A0A0A] px-3 py-2 text-xs text-white/80">
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-white" />
                      <span className="max-w-[180px] truncate">
                        Reading {uploadingFileName}…
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="relative flex items-end gap-1.5 rounded-2xl border border-white/[0.14] bg-[#0A0A0A] p-2 shadow-[0_14px_38px_-18px_rgba(0,0,0,0.9)] transition focus-within:border-white/40 sm:gap-2">
              {/* Attach file / image button */}
              <button
                type="button"
                onClick={handleOpenFilePicker}
                disabled={isStreaming || Boolean(uploadingFileName)}
                title="Attach PDF, DOCX, code, text, or image"
                aria-label="Attach file or image"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white/65 transition hover:bg-[#141414] hover:text-white active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {uploadingFileName ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Paperclip className="h-4 w-4" />
                )}
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything…"
                className="max-h-[160px] min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-1 py-2 text-base leading-relaxed text-white placeholder-white/40 outline-none sm:max-h-[180px] sm:px-2 sm:text-[15px]"
              />

              {/* Web Search toggle pill */}
              <button
                type="button"
                onClick={() => {
                  hapticLight()
                  setWebSearchEnabled((prev) => !prev)
                }}
                disabled={isStreaming}
                aria-pressed={webSearchEnabled}
                title={webSearchEnabled ? 'Web search enabled' : 'Enable web search'}
                aria-label={webSearchEnabled ? 'Disable web search' : 'Enable web search'}
                className={`flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-40 ${
                  webSearchEnabled
                    ? 'border-white bg-white text-black'
                    : 'border-white/[0.14] bg-transparent text-white/60 hover:border-white/30 hover:text-white'
                }`}
              >
                <Globe className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Web</span>
              </button>

              {/* Voice dictation mic button (MediaRecorder + Groq Whisper) */}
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
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-40 ${
                  isDictating
                    ? 'border border-white bg-white text-black animate-pulse'
                    : 'text-white/60 hover:bg-[#141414] hover:text-white'
                }`}
              >
                {isTranscribing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  title="Stop generating"
                  aria-label="Stop generating"
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.2] bg-[#141414] px-3 text-xs font-medium text-white transition hover:bg-white hover:text-black active:scale-[0.97]"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span className="hidden sm:inline">Stop</span>
                </button>
              ) : uploadingFileName ? (
                <button
                  type="button"
                  disabled
                  title="Reading file…"
                  aria-label="Reading file, send disabled"
                  className="flex h-9 w-9 shrink-0 cursor-not-allowed items-center justify-center rounded-xl bg-white/30 text-black/70"
                >
                  <ArrowUp className="h-4 w-4 stroke-[2.25]" />
                </button>
              ) : canSend ? (
                <button
                  type="submit"
                  title="Send message"
                  aria-label="Send message"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-black transition hover:bg-white/85 active:scale-[0.95]"
                >
                  <ArrowUp className="h-4 w-4 stroke-[2.25]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenLiveVoice}
                  title="Live Voice mode"
                  aria-label="Open Live Voice mode"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-black transition hover:bg-white/85 active:scale-[0.95]"
                >
                  <AudioLines className="h-4 w-4" />
                </button>
              )}
            </div>
          </form>
        </footer>
      </div>
      {/* Settings modal */}
      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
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
        onClose={() => {
          setDeleteConfirmOpen(false)
          setSettingsOpen(false)
        }}
        onUpdateSettings={handleUpdateSettings}
        onSaveNickname={handleSaveNickname}
        onToggleMemoryEnabled={handleToggleMemoryEnabled}
        onAddMemory={handleAddMemory}
        onUpdateMemory={handleUpdateMemory}
        onDeleteMemory={handleDeleteMemory}
        onSelectAgent={handleSelectAgent}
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

      {/* Gemini-style Live Voice overlay */}
      <LiveVoiceOverlay
        isOpen={liveVoiceOpen}
        voiceState={liveVoiceState}
        transcript={liveTranscript}
        replyPreview={liveReplyPreview}
        error={liveVoiceError}
        autoSend={voiceAutoSend}
        muted={voiceMuted}
        onToggleAutoSend={() => setVoiceAutoSend((prev) => !prev)}
        onToggleMute={() => {
          setVoiceMuted((prev) => {
            const next = !prev
            if (next) stopSpeaking()
            return next
          })
        }}
        onPrimaryAction={handleLivePrimaryAction}
        onClose={handleCloseLiveVoice}
      />
    </div>
  )
}
