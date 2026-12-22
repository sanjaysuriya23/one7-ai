import { useCallback, useEffect, useRef, useState } from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import {
  AlertCircle,
  ArrowUp,
  AudioLines,
  Check,
  Copy,
  Mic,
  PanelLeft,
  Plus,
  Settings,
  Square,
  Volume2,
} from 'lucide-react'
import AuthModal from './components/AuthModal'
import ChatSidebar from './components/ChatSidebar'
import LiveVoiceOverlay from './components/LiveVoiceOverlay'
import MarkdownMessage from './components/MarkdownMessage'
import ModelPicker from './components/ModelPicker'
import SettingsModal from './components/SettingsModal'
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
import { isSupabaseConfigured, supabase } from './lib/supabase'
import {
  getSpeechErrorMessage,
  getSpeechRecognitionConstructor,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
} from './lib/voice'

const DEFAULT_API_BASE = import.meta.env.PROD
  ? 'https://one7-ai-api.onrender.com'
  : 'http://localhost:5000'
const API_BASE = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, '')
const HEALTH_POLL_INTERVAL_MS = 10000
const CLIENT_FETCH_TIMEOUT_MS = 55000
const STORAGE_KEY = 'one7_ai_conversations_v1'
const SETTINGS_STORAGE_KEY = 'one7_ai_settings_v1'
const NICKNAME_STORAGE_KEY = 'one7_nickname'
const DEFAULT_TEMPERATURE = 0.7
const EMPTY_MESSAGES = []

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
  const [conversations, setConversations] = useState(() => loadConversations())
  const [activeChatId, setActiveChatId] = useState(null)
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
  const [model, setModel] = useState(() => getValidModelId(DEFAULT_MODEL))
  const [isStreaming, setIsStreaming] = useState(false)
  const [copiedId, setCopiedId] = useState(null)
  const [health, setHealth] = useState({ status: 'checking', keyConfigured: false })
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [quotaMap, setQuotaMap] = useState(() => loadQuotaMap('local'))

  // Voice input / Live Voice / TTS state
  const [isDictating, setIsDictating] = useState(false)
  const [interimTranscript, setInterimTranscript] = useState('')
  const [voiceError, setVoiceError] = useState('')
  const [speakingMessageId, setSpeakingMessageId] = useState(null)
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false)
  const [liveVoiceState, setLiveVoiceState] = useState('idle')
  const [liveTranscript, setLiveTranscript] = useState('')
  const [liveReplyPreview, setLiveReplyPreview] = useState('')
  const [liveVoiceError, setLiveVoiceError] = useState('')
  const [voiceAutoSend, setVoiceAutoSend] = useState(true)
  const [voiceMuted, setVoiceMuted] = useState(false)

  const abortControllerRef = useRef(null)
  const textareaRef = useRef(null)
  const messagesEndRef = useRef(null)
  const scrollContainerRef = useRef(null)
  const shouldAutoScrollRef = useRef(true)
  const userIdRef = useRef(null)
  const authSyncTokenRef = useRef(0)

  const recognitionRef = useRef(null)
  const autoSendTimerRef = useRef(null)
  const liveTranscriptRef = useRef('')
  const liveVoiceOpenRef = useRef(false)
  const voiceAutoSendRef = useRef(true)
  const voiceMutedRef = useRef(false)
  const sendMessageRef = useRef(null)
  const overlayStateRef = useRef({
    deleteConfirmOpen: false,
    authModalOpen: false,
    modelPickerOpen: false,
    liveVoiceOpen: false,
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

  // Cleanup recognition & TTS on unmount
  useEffect(() => {
    return () => {
      clearTimeout(autoSendTimerRef.current)
      try {
        recognitionRef.current?.abort()
      } catch {
        // Ignore cleanup errors
      }
      stopSpeaking()
    }
  }, [])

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
    setInput('')
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(ACTIVE_CHAT_KEY)
    } catch {
      // Ignore storage errors
    }
    return { deleted: true }
  }, [])

  const stopRecognition = useCallback(() => {
    clearTimeout(autoSendTimerRef.current)
    autoSendTimerRef.current = null
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // Already stopped
      }
      recognitionRef.current = null
    }
  }, [])

  const startLiveListening = useCallback(() => {
    const RecognitionCtor = getSpeechRecognitionConstructor()
    if (!RecognitionCtor) {
      setLiveVoiceState('error')
      setLiveVoiceError(
        'Voice input is not supported in this browser. Try Chrome, Edge, or Android WebView.',
      )
      return
    }

    stopSpeaking()
    setSpeakingMessageId(null)
    stopRecognition()
    setLiveVoiceError('')
    setLiveTranscript('')
    liveTranscriptRef.current = ''
    setLiveVoiceState('listening')

    const recognition = new RecognitionCtor()
    recognition.lang = 'en-US'
    recognition.continuous = true
    recognition.interimResults = true
    recognitionRef.current = recognition

    let finalText = ''
    let dispatched = false

    const dispatchFinalTranscript = () => {
      if (dispatched) return
      const text = liveTranscriptRef.current.trim()
      if (!text) return
      dispatched = true
      clearTimeout(autoSendTimerRef.current)
      autoSendTimerRef.current = null
      try {
        recognition.stop()
      } catch {
        // Ignore
      }
      recognitionRef.current = null
      setLiveTranscript(text)
      setLiveVoiceState('thinking')
      sendMessageRef.current?.(text, { fromVoice: true })
    }

    recognition.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        const phrase = result[0]?.transcript || ''
        if (result.isFinal) {
          finalText += (finalText ? ' ' : '') + phrase.trim()
        } else {
          interim += phrase
        }
      }
      const combined = `${finalText}${finalText && interim ? ' ' : ''}${interim}`.trim()
      liveTranscriptRef.current = combined
      setLiveTranscript(combined)

      if (voiceAutoSendRef.current && combined) {
        clearTimeout(autoSendTimerRef.current)
        autoSendTimerRef.current = setTimeout(dispatchFinalTranscript, 1400)
      }
    }

    recognition.onerror = (event) => {
      clearTimeout(autoSendTimerRef.current)
      recognitionRef.current = null
      const msg = getSpeechErrorMessage(event?.error)
      if (!msg) return
      setLiveVoiceError(msg)
      setLiveVoiceState('error')
    }

    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null
      }
      if (!dispatched && liveVoiceOpenRef.current) {
        if (liveTranscriptRef.current.trim() && voiceAutoSendRef.current) {
          dispatchFinalTranscript()
        } else {
          setLiveVoiceState((prev) => (prev === 'listening' ? 'idle' : prev))
        }
      }
    }

    try {
      recognition.start()
    } catch {
      recognitionRef.current = null
      setLiveVoiceState('error')
      setLiveVoiceError('Unable to start microphone. Please allow mic permissions.')
    }
  }, [stopRecognition])

  const handleToggleDictation = useCallback(() => {
    setVoiceError('')

    if (isDictating) {
      stopRecognition()
      setIsDictating(false)
      setInterimTranscript('')
      return
    }

    if (!isSpeechRecognitionSupported()) {
      setVoiceError('Voice input is not supported in this browser.')
      return
    }

    const RecognitionCtor = getSpeechRecognitionConstructor()
    stopSpeaking()
    setSpeakingMessageId(null)
    stopRecognition()

    const recognition = new RecognitionCtor()
    recognition.lang = 'en-US'
    recognition.continuous = false
    recognition.interimResults = true
    recognitionRef.current = recognition

    setIsDictating(true)
    setInterimTranscript('')

    recognition.onresult = (event) => {
      let interim = ''
      let finalChunk = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const phrase = event.results[i][0]?.transcript || ''
        if (event.results[i].isFinal) {
          finalChunk += phrase
        } else {
          interim += phrase
        }
      }
      if (finalChunk.trim()) {
        setInput((prev) => {
          const base = prev.trimEnd()
          return base ? `${base} ${finalChunk.trim()}` : finalChunk.trim()
        })
      }
      setInterimTranscript(interim.trim())
    }

    recognition.onerror = (event) => {
      const msg = getSpeechErrorMessage(event?.error)
      if (msg) setVoiceError(msg)
      setIsDictating(false)
      setInterimTranscript('')
      recognitionRef.current = null
    }

    recognition.onend = () => {
      setIsDictating(false)
      setInterimTranscript('')
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null
      }
    }

    try {
      recognition.start()
    } catch {
      setIsDictating(false)
      setVoiceError('Unable to start microphone. Check mic permission.')
      recognitionRef.current = null
    }
  }, [isDictating, stopRecognition])

  const handleSpeakMessage = useCallback(
    (msgId, text) => {
      if (speakingMessageId === msgId) {
        stopSpeaking()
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

  const handleOpenLiveVoice = useCallback(() => {
    setVoiceError('')
    setIsDictating(false)
    setInterimTranscript('')
    setLiveReplyPreview('')
    setLiveVoiceOpen(true)
    liveVoiceOpenRef.current = true
    startLiveListening()
  }, [startLiveListening])

  const handleCloseLiveVoice = useCallback(() => {
    liveVoiceOpenRef.current = false
    setLiveVoiceOpen(false)
    stopRecognition()
    stopSpeaking()
    setSpeakingMessageId(null)
    setLiveVoiceState('idle')
    setLiveTranscript('')
    setLiveReplyPreview('')
    setLiveVoiceError('')
  }, [stopRecognition])

  // Keep latest overlay flags in a ref so native Back button / popstate never read stale state
  useEffect(() => {
    overlayStateRef.current = {
      deleteConfirmOpen,
      authModalOpen,
      modelPickerOpen,
      liveVoiceOpen,
      settingsOpen,
      mobileSidebarOpen,
    }
  }, [
    deleteConfirmOpen,
    authModalOpen,
    modelPickerOpen,
    liveVoiceOpen,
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
      const text = liveTranscriptRef.current.trim()
      stopRecognition()
      if (text) {
        setLiveVoiceState('thinking')
        sendMessageRef.current?.(text, { fromVoice: true })
      } else {
        setLiveVoiceState('idle')
      }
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
  }, [liveVoiceState, startLiveListening, stopRecognition])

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
          const normalized = sortConversations(
            data.map((chat) => ({
              ...chat,
              model: getValidModelId(chat.model),
            })),
          )
          // Populate sidebar only — never auto-switch away from the fresh chat on cold launch
          setConversations(normalized)
        })
        .finally(() => {
          if (authSyncTokenRef.current === syncToken) {
            setIsSyncingCloud(false)
          }
        })
      return
    }

    // Signed out: restore localStorage conversations for the sidebar only (stay on fresh chat)
    const localChats = loadConversations()
    setConversations(localChats)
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
          updatedAt: chat.updatedAt,
          messages: chat.messages.map((msg) => ({
            ...msg,
            streaming: false,
          })),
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

  // Poll backend health
  useEffect(() => {
    let active = true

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

    checkHealth()
    const intervalId = setInterval(checkHealth, HEALTH_POLL_INTERVAL_MS)
    return () => {
      active = false
      clearInterval(intervalId)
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
      if (userIdRef.current) {
        deleteCloudConversation(chatId, userIdRef.current)
      }
    },
    [activeChatId],
  )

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
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsStreaming(false)
    setActiveChatId(null)
    setConversations([])
    setInput('')
    if (userIdRef.current) {
      clearAllCloudConversations(userIdRef.current)
      return
    }
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(ACTIVE_CHAT_KEY)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const handleModelChange = useCallback(
    (nextModel) => {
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
    async (rawText) => {
      const content = rawText.trim()
      if (!content || isStreaming) return

      const now = Date.now()
      const activeModelMeta = getModelMeta(model)
      const currentQuota = getModelQuotaStatus(model, quotaMap, now)
      const userMessage = createMessage('user', content)

      const targetChatId = activeChatId || createId()
      const existingChat = activeChatId
        ? conversations.find((c) => c.id === activeChatId)
        : null
      const priorMessages = existingChat?.messages || []
      const conversationTitle =
        existingChat?.title && existingChat.title !== 'New Chat'
          ? existingChat.title
          : buildChatTitle(content)
      const syncUserId = userIdRef.current

      // 5-hour rolling client-side quota check
      if (currentQuota.exhausted) {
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
                      messages: [...chat.messages, userMessage, quotaReply],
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
              updatedAt: now,
              messages: [userMessage, quotaReply],
            },
            ...prev,
          ])
        })
        setInput('')
        if (liveVoiceOpenRef.current) {
          setLiveVoiceError(quotaMsgText)
          setLiveVoiceState('error')
        }
        return
      }

      const assistantMessage = createMessage('assistant', '', { streaming: true })

      const historyPayload = [
        ...priorMessages
          .filter((msg) => !msg.isError && msg.content)
          .map(({ role, content: msgContent }) => ({ role, content: msgContent })),
        { role: 'user', content },
      ]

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
                    messages: [...chat.messages, userMessage, assistantMessage],
                  }
                : chat,
            ),
          )
        }

        const newChat = {
          id: targetChatId,
          title: conversationTitle,
          model,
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
            insertCloudMessage({
              id: userMessage.id,
              conversationId: targetChatId,
              role: 'user',
              content,
            }),
          )
        : null

      setInput('')
      setIsStreaming(true)

      const controller = new AbortController()
      abortControllerRef.current = controller
      let clientTimedOut = false
      const clientTimeoutId = setTimeout(() => {
        clientTimedOut = true
        controller.abort()
      }, CLIENT_FETCH_TIMEOUT_MS)
      let accumulated = ''
      let modelUsed = model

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
          }),
          signal: controller.signal,
        })
        clearTimeout(clientTimeoutId)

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

            if (parsed?.error) {
              streamError = parsed.error
              return
            }

            if (typeof parsed?.content === 'string' && parsed.content.length > 0) {
              accumulated += parsed.content
              updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
                ...msg,
                content: accumulated,
              }))
            }
          }
        }

        while (!doneReceived && !streamError) {
          const { value, done } = await reader.read()
          if (done) break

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

        if (streamError) {
          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
            ...msg,
            streaming: false,
            isError: !accumulated,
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
        } else {
          const finalContent = accumulated || 'No response received from the model.'
          if (accumulated) {
            const usedTokens = estimateTokens(content) + estimateTokens(accumulated)
            setQuotaMap((prev) => applyModelUsage(prev, modelUsed, usedTokens))
          }
          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
            ...msg,
            streaming: false,
            content: finalContent,
          }))
          if (syncUserId && accumulated) {
            cloudUserSynced?.finally(() => {
              insertCloudMessage({
                id: assistantMessage.id,
                conversationId: targetChatId,
                role: 'assistant',
                content: finalContent,
              })
            })
          }

          if (liveVoiceOpenRef.current) {
            setLiveReplyPreview(finalContent)
            if (!voiceMutedRef.current && isSpeechSynthesisSupported() && accumulated) {
              setLiveVoiceState('speaking')
              speakText(finalContent, {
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
        if (err?.name === 'AbortError' && !clientTimedOut) {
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

        const errorMessage = clientTimedOut
          ? 'The server took too long to respond (it may be waking up from sleep). Please try again in a moment.'
          : err instanceof Error && err.message
            ? err.message
            : 'Unable to reach the ONE7 AI backend.'

        updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
          ...msg,
          streaming: false,
          isError: !msg.content,
          error: msg.content ? errorMessage : undefined,
          content: msg.content || errorMessage,
        }))
        if (liveVoiceOpenRef.current) {
          setLiveVoiceError(errorMessage)
          setLiveVoiceState('error')
        }
      } finally {
        clearTimeout(clientTimeoutId)
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null
        }
        setIsStreaming(false)
      }
    },
    [activeChatId, conversations, isStreaming, model, nickname, quotaMap, settings, updateAssistantMessage],
  )

  useEffect(() => {
    sendMessageRef.current = sendMessage
  }, [sendMessage])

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
  const canSend = input.trim().length > 0 && !isStreaming
  const greeting = getTimeGreeting(nickname)
  const showNightPromptOnly = greeting.startsWith("What's on your mind")

  return (
    <div className="relative flex h-dvh w-full max-w-full overflow-hidden bg-[#000000] text-white">
      {/* Collapsible left sidebar (desktop) / slide-over drawer (mobile) */}
      <ChatSidebar
        conversations={conversations}
        activeChatId={activeChatId}
        desktopOpen={desktopSidebarOpen}
        mobileOpen={mobileSidebarOpen}
        user={user}
        isSupabaseConfigured={isSupabaseConfigured}
        isSyncingCloud={isSyncingCloud}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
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
            </div>

            <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">
              {/* Custom B&W Model Selector (Bottom sheet on mobile, popover on desktop) */}
              <ModelPicker
                models={MODELS}
                value={model}
                disabled={isStreaming}
                quotaMap={quotaMap}
                isOpen={modelPickerOpen}
                onOpenChange={setModelPickerOpen}
                onChange={handleModelChange}
              />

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
                {messages.map((msg) => {
                  const isUser = msg.role === 'user'

                  if (isUser) {
                    return (
                      <div
                        key={msg.id}
                        className="flex justify-end animate-fade-up"
                      >
                        <div className="max-w-[85%] rounded-2xl rounded-br-md border border-white/[0.14] bg-[#141414] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-white sm:max-w-[75%]">
                          {msg.content}
                        </div>
                      </div>
                    )
                  }

                  if (msg.isQuotaNotice) {
                    return (
                      <div
                        key={msg.id}
                        className="flex items-start gap-3 animate-fade-up"
                      >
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
                            onClick={() => setModelPickerOpen(true)}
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
                      <div
                        key={msg.id}
                        className="flex items-start gap-3 animate-fade-up"
                      >
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.1] text-white">
                          <AlertCircle className="h-4 w-4" />
                        </div>
                        <div className="max-w-[88%] rounded-2xl border border-white/[0.2] bg-[#0A0A0A] px-4 py-3 text-sm leading-relaxed text-white sm:max-w-[80%]">
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        </div>
                      </div>
                    )
                  }

                  return (
                    <div
                      key={msg.id}
                      className="group flex items-start gap-3 animate-fade-up"
                    >
                      <img
                        src="/logo.png"
                        alt="ONE7 AI"
                        className="mt-1 h-7 w-7 shrink-0 rounded-lg bg-black object-cover ring-1 ring-white/[0.14]"
                      />
                      <div className="min-w-0 max-w-[calc(100%-2.5rem)] flex-1">
                        <div className="block w-full max-w-full overflow-hidden py-0.5">
                          <MarkdownMessage
                            content={msg.content}
                            streaming={Boolean(msg.streaming)}
                          />
                        </div>

                        {/* Mid-stream error notice if content was already partially streamed */}
                        {msg.error && (
                          <div className="mt-2 flex items-start gap-2 rounded-xl border border-white/[0.2] bg-[#0A0A0A] px-3 py-2 text-xs text-white/90">
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />
                            <span className="whitespace-pre-wrap break-words">
                              {msg.error}
                            </span>
                          </div>
                        )}

                        {/* Subtle copy & TTS actions */}
                        {!msg.streaming && msg.content && (
                          <div className="mt-1.5 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-white/45 transition hover:bg-[#141414] hover:text-white"
                            >
                              {copiedId === msg.id ? (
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

                            {isSpeechSynthesisSupported() && (
                              <button
                                type="button"
                                onClick={() => handleSpeakMessage(msg.id, msg.content)}
                                aria-label={
                                  speakingMessageId === msg.id
                                    ? 'Stop reading aloud'
                                    : 'Read message aloud'
                                }
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition hover:bg-[#141414] hover:text-white ${
                                  speakingMessageId === msg.id
                                    ? 'text-white'
                                    : 'text-white/45'
                                }`}
                              >
                                {speakingMessageId === msg.id ? (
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
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </main>

        {/* Airy floating bottom composer */}
        <footer className="relative z-20 shrink-0 px-3.5 pt-2 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-5">
          <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl">
            {(isDictating || voiceError) && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-white/[0.14] bg-[#0A0A0A] px-3 py-1.5 text-xs">
                {voiceError ? (
                  <span className="flex items-center gap-1.5 text-white/85">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-white" />
                    <span>{voiceError}</span>
                  </span>
                ) : (
                  <span className="flex min-w-0 items-center gap-2 text-white/75">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-white animate-pulse" />
                    <span className="truncate">
                      {interimTranscript || 'Listening…'}
                    </span>
                  </span>
                )}
              </div>
            )}

            <div className="relative flex items-end gap-1.5 rounded-2xl border border-white/[0.14] bg-[#0A0A0A] p-2 shadow-[0_14px_38px_-18px_rgba(0,0,0,0.9)] transition focus-within:border-white/40 sm:gap-2">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything…"
                className="max-h-[160px] min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-2.5 py-2 text-base leading-relaxed text-white placeholder-white/40 outline-none sm:max-h-[180px] sm:px-3 sm:text-[15px]"
              />

              {/* Voice dictation mic button */}
              <button
                type="button"
                onClick={handleToggleDictation}
                disabled={isStreaming}
                title={isDictating ? 'Stop voice input' : 'Voice input'}
                aria-label={isDictating ? 'Stop voice input' : 'Start voice input'}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-40 ${
                  isDictating
                    ? 'border border-white bg-white text-black'
                    : 'text-white/60 hover:bg-[#141414] hover:text-white'
                }`}
              >
                <Mic className="h-4 w-4" />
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
        onSelectAgent={handleSelectAgent}
        onClearAllChats={handleClearAllChats}
        onOpenAuth={openAuthModal}
        onSignOut={handleSignOut}
        onDeleteAccount={handleDeleteAccount}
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
