import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowUp,
  Brain,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Flame,
  GraduationCap,
  PanelLeft,
  PenTool,
  Plus,
  Settings,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react'
import AuthModal from './components/AuthModal'
import ChatSidebar from './components/ChatSidebar'
import MarkdownMessage from './components/MarkdownMessage'
import SettingsModal from './components/SettingsModal'
import {
  AGENTS,
  DEFAULT_AGENT_ID,
  DEFAULT_SYSTEM_PROMPT,
  getAgentById,
} from './data/agents'
import { DEFAULT_MODEL, MODEL_GROUPS, getValidModelId } from './data/models'
import {
  clearAllCloudConversations,
  deleteCloudConversation,
  fetchCloudConversations,
  insertCloudMessage,
  updateCloudConversation,
  upsertCloudConversation,
} from './lib/chatSync'
import { isSupabaseConfigured, supabase } from './lib/supabase'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/+$/, '')
const HEALTH_POLL_INTERVAL_MS = 10000
const STORAGE_KEY = 'one7_ai_conversations_v1'
const ACTIVE_CHAT_KEY = 'one7_ai_active_chat_v1'
const SETTINGS_STORAGE_KEY = 'one7_ai_settings_v1'
const DEFAULT_TEMPERATURE = 0.7
const EMPTY_MESSAGES = []

const AGENT_ICONS = {
  sparkles: Sparkles,
  code: Code2,
  brain: Brain,
  'graduation-cap': GraduationCap,
  'pen-tool': PenTool,
}

const STARTER_PROMPTS = [
  {
    icon: Sparkles,
    title: 'Explain a concept simply',
    prompt: 'Explain how quantum entanglement works using a clear everyday analogy.',
  },
  {
    icon: Code2,
    title: 'Architect a feature',
    prompt: 'Design a clean folder structure and data flow for a real-time React + Express app.',
  },
  {
    icon: Zap,
    title: 'Sharpen my writing',
    prompt: 'Rewrite a product launch announcement to sound bold, concise, and cinematic.',
  },
]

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

function loadInitialActiveChatId(conversations) {
  try {
    const storedId = localStorage.getItem(ACTIVE_CHAT_KEY)
    if (storedId && conversations.some((chat) => chat.id === storedId)) {
      return storedId
    }
  } catch {
    // Ignore storage read errors
  }
  return conversations[0]?.id ?? null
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
      dotClass: 'bg-zinc-500',
      pingClass: '',
      label: 'Connecting…',
      title: 'Checking backend connection',
    }
  }
  if (health.status === 'offline') {
    return {
      dotClass: 'bg-red-500',
      pingClass: 'bg-red-500',
      label: 'Offline',
      title: `Backend unreachable at ${API_BASE}`,
    }
  }
  if (!health.keyConfigured) {
    return {
      dotClass: 'bg-amber-400',
      pingClass: 'bg-amber-400',
      label: 'No API Key',
      title: 'Backend online, but OPENROUTER_API_KEY is not set in backend/.env',
    }
  }
  return {
    dotClass: 'bg-emerald-400',
    pingClass: 'bg-emerald-400',
    label: 'Online',
    title: 'Connected to ONE7 AI backend',
  }
}

export default function App() {
  const [initialData] = useState(() => {
    const saved = loadConversations()
    const initialActiveId = loadInitialActiveChatId(saved)
    const initialChat = saved.find((c) => c.id === initialActiveId)
    return {
      conversations: saved,
      activeChatId: initialActiveId,
      model: initialChat?.model || DEFAULT_MODEL,
    }
  })

  const [conversations, setConversations] = useState(initialData.conversations)
  const [activeChatId, setActiveChatId] = useState(initialData.activeChatId)
  const [settings, setSettings] = useState(() => loadSettings())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [user, setUser] = useState(null)
  const [isSyncingCloud, setIsSyncingCloud] = useState(false)
  const [input, setInput] = useState('')
  const [model, setModel] = useState(initialData.model)
  const [isStreaming, setIsStreaming] = useState(false)
  const [copiedId, setCopiedId] = useState(null)
  const [health, setHealth] = useState({ status: 'checking', keyConfigured: false })
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const abortControllerRef = useRef(null)
  const textareaRef = useRef(null)
  const messagesEndRef = useRef(null)
  const scrollContainerRef = useRef(null)
  const shouldAutoScrollRef = useRef(true)
  const userIdRef = useRef(null)
  const authSyncTokenRef = useRef(0)

  const activeConversation = conversations.find((c) => c.id === activeChatId) || null
  const messages = activeConversation?.messages ?? EMPTY_MESSAGES

  const syncSessionState = useCallback((session) => {
    const nextUser = session?.user ?? null
    const nextUserId = nextUser?.id ?? null
    const previousUserId = userIdRef.current

    setUser(nextUser)
    if (nextUserId === previousUserId) return

    userIdRef.current = nextUserId
    const syncToken = ++authSyncTokenRef.current

    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsStreaming(false)

    if (nextUserId && isSupabaseConfigured && supabase) {
      setIsSyncingCloud(true)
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
          setConversations(normalized)
          const firstChat = normalized[0] ?? null
          setActiveChatId(firstChat?.id ?? null)
          if (firstChat?.model) {
            setModel(firstChat.model)
          }
        })
        .finally(() => {
          if (authSyncTokenRef.current === syncToken) {
            setIsSyncingCloud(false)
          }
        })
      return
    }

    // Signed out: restore localStorage conversations cleanly
    const localChats = loadConversations()
    const localActiveId = loadInitialActiveChatId(localChats)
    const localActiveChat = localChats.find((c) => c.id === localActiveId)
    setConversations(localChats)
    setActiveChatId(localActiveId)
    setModel(localActiveChat?.model || DEFAULT_MODEL)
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

  // Persist active conversation id when signed out
  useEffect(() => {
    if (user) return
    try {
      if (activeChatId) {
        localStorage.setItem(ACTIVE_CHAT_KEY, activeChatId)
      } else {
        localStorage.removeItem(ACTIVE_CHAT_KEY)
      }
    } catch {
      // Ignore storage errors
    }
  }, [activeChatId, user])

  // Persist user settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Ignore storage errors
    }
  }, [settings])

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
      const userMessage = createMessage('user', content)
      const assistantMessage = createMessage('assistant', '', { streaming: true })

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
      let accumulated = ''

      try {
        const response = await fetch(`${API_BASE}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: historyPayload,
            model,
            systemPrompt: settings.systemPrompt.trim() || DEFAULT_SYSTEM_PROMPT,
            temperature: settings.temperature,
          }),
          signal: controller.signal,
        })

        if (!response.ok) {
          let errorText = `Request failed (HTTP ${response.status})`
          try {
            const errData = await response.json()
            if (errData?.error) errorText = errData.error
          } catch {
            if (response.statusText) errorText = `${errorText}: ${response.statusText}`
          }

          updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
            ...msg,
            streaming: false,
            isError: true,
            content: errorText,
          }))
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
        }
      } catch (err) {
        if (err?.name === 'AbortError') {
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
          err instanceof Error && err.message
            ? err.message
            : 'Unable to reach the ONE7 AI backend.'

        updateAssistantMessage(targetChatId, assistantMessage.id, (msg) => ({
          ...msg,
          streaming: false,
          isError: !msg.content,
          error: msg.content ? errorMessage : undefined,
          content: msg.content || errorMessage,
        }))
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null
        }
        setIsStreaming(false)
      }
    },
    [activeChatId, conversations, isStreaming, model, settings, updateAssistantMessage],
  )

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
  const activeAgent = getAgentById(settings.agentId)

  return (
    <div className="relative flex h-dvh w-full max-w-full overflow-hidden bg-[#050505] text-zinc-100">
      {/* Subtle cinematic ambient crimson glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/2 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-red-600/[0.08] blur-[120px]" />
        <div className="absolute right-[-120px] bottom-[-140px] h-[360px] w-[360px] rounded-full bg-red-700/[0.05] blur-[110px]" />
      </div>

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
        onOpenAuth={() => {
          setMobileSidebarOpen(false)
          setAuthModalOpen(true)
        }}
        onSignOut={handleSignOut}
      />

      {/* Main chat shell */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Slim top header */}
        <header className="relative z-20 shrink-0 border-b border-white/[0.08] bg-[#0a0a0a]/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-5">
            <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
              {/* Sidebar toggle */}
              <button
                type="button"
                onClick={handleToggleSidebar}
                title="Toggle chat history"
                aria-label="Toggle chat history sidebar"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-zinc-300 transition hover:border-red-500/40 hover:bg-red-600/10 hover:text-white active:scale-[0.97]"
              >
                <PanelLeft className="h-4 w-4" />
              </button>

              <div
                className={`flex items-center gap-2 ${
                  desktopSidebarOpen ? 'md:hidden' : 'md:flex'
                }`}
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-red-500/30 bg-gradient-to-br from-red-600/25 to-red-950/60 shadow-[0_0_20px_-4px_rgba(220,38,38,0.5)]">
                  <Flame className="h-4 w-4 text-red-500" />
                </div>
                <span className="hidden text-sm font-semibold tracking-[0.14em] text-white sm:inline">
                  ONE7 <span className="text-red-500">AI</span>
                </span>
              </div>

              {activeConversation && (
                <span className="hidden max-w-[240px] truncate text-xs font-medium text-zinc-400 lg:inline">
                  {activeConversation.title}
                </span>
              )}

              {/* Live backend connection indicator */}
              <div
                title={statusMeta.title}
                className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-zinc-300 sm:px-2.5"
              >
                <span className="relative flex h-2 w-2">
                  {statusMeta.pingClass && (
                    <span
                      className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-55 ${statusMeta.pingClass}`}
                    />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${statusMeta.dotClass}`}
                  />
                </span>
                <span className="hidden sm:inline">{statusMeta.label}</span>
              </div>
            </div>

            <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2.5">
              {/* Model selector */}
              <div className="relative min-w-0 flex-1 max-w-[180px] sm:max-w-xs">
                <select
                  aria-label="Select model"
                  value={model}
                  onChange={(e) => handleModelChange(e.target.value)}
                  disabled={isStreaming}
                  className="h-8 w-full cursor-pointer appearance-none truncate rounded-lg border border-white/[0.1] bg-[#111111] pr-7 pl-2.5 text-xs font-medium text-zinc-200 transition outline-none hover:border-red-500/40 focus:border-red-500/60 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {MODEL_GROUPS.map((group) => (
                    <optgroup
                      key={group.label}
                      label={group.label}
                      className="bg-[#0b0b0b] text-zinc-400"
                    >
                      {group.models.map((m) => (
                        <option
                          key={m.id}
                          value={m.id}
                          className="bg-[#0e0e0e] text-zinc-100"
                        >
                          {m.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              </div>

              {/* Settings button */}
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Settings"
                aria-label="Open settings"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-zinc-300 transition hover:border-red-500/40 hover:bg-red-600/10 hover:text-white active:scale-[0.97]"
              >
                <Settings className="h-4 w-4" />
              </button>

              {/* New Chat button */}
              <button
                type="button"
                onClick={handleNewChat}
                title="New Chat"
                aria-label="Start new chat"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2 text-xs font-medium text-zinc-200 transition hover:border-red-500/40 hover:bg-red-600/10 hover:text-white active:scale-[0.98] sm:px-3"
              >
                <Plus className="h-3.5 w-3.5 text-red-400" />
                <span className="hidden sm:inline">New Chat</span>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable chat area */}
        <main
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="relative z-10 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3.5 sm:px-6"
        >
          <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col py-6 sm:py-10">
            {messages.length === 0 ? (
              /* Welcoming empty state */
              <div className="my-auto flex flex-col items-center text-center animate-fade-up">
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/30 bg-gradient-to-br from-red-600/20 via-[#140708] to-[#0a0a0a] shadow-[0_0_45px_-8px_rgba(220,38,38,0.55)]">
                  <Flame className="h-7 w-7 text-red-500" />
                </div>

                <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Welcome to <span className="text-red-500">ONE7 AI</span>
                </h1>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-400">
                  Fast, cinematic streaming chat powered by OpenRouter. Pick an agent
                  mode or launch a starter prompt below.
                </p>

                {/* AI Agent Presets */}
                <div className="mt-6 flex w-full max-w-full flex-wrap items-center justify-center gap-2">
                  {AGENTS.map((agent) => {
                    const Icon = AGENT_ICONS[agent.icon] || Sparkles
                    const isActive = settings.agentId === agent.id
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => handleSelectAgent(agent)}
                        title={`${agent.tagline} · temp ${agent.temperature.toFixed(1)}`}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-[0.97] sm:px-3.5 ${
                          isActive
                            ? 'border-red-500/55 bg-red-600/20 text-white shadow-[0_0_22px_-6px_rgba(220,38,38,0.7)]'
                            : 'border-white/[0.1] bg-[#0b0b0b]/85 text-zinc-300 hover:border-red-500/40 hover:bg-red-950/25 hover:text-white'
                        }`}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 ${
                            isActive ? 'text-red-400' : 'text-zinc-400'
                          }`}
                        />
                        <span>{agent.name}</span>
                      </button>
                    )
                  })}
                </div>

                {activeAgent && (
                  <p className="mt-2.5 text-[11px] text-zinc-500">
                    <span className="font-medium text-red-400/90">
                      {activeAgent.name}
                    </span>{' '}
                    · {activeAgent.tagline} · temp {settings.temperature.toFixed(1)}
                  </p>
                )}

                <div className="mt-6 grid w-full gap-3 sm:grid-cols-3">
                  {STARTER_PROMPTS.map((item) => {
                    const Icon = item.icon
                    return (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => sendMessage(item.prompt)}
                        className="group flex flex-col items-start rounded-xl border border-white/[0.08] bg-[#0a0a0a]/80 p-4 text-left backdrop-blur-sm transition duration-200 hover:-translate-y-0.5 hover:border-red-500/40 hover:bg-red-950/20 hover:shadow-[0_12px_30px_-14px_rgba(220,38,38,0.45)] active:translate-y-0"
                      >
                        <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] transition group-hover:border-red-500/30 group-hover:bg-red-600/15">
                          <Icon className="h-4 w-4 text-red-400" />
                        </div>
                        <span className="text-xs font-semibold text-zinc-100">
                          {item.title}
                        </span>
                        <span className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400 group-hover:text-zinc-300">
                          {item.prompt}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              /* Message list */
              <div className="flex flex-col gap-5">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user'

                  if (isUser) {
                    return (
                      <div
                        key={msg.id}
                        className="flex justify-end animate-fade-up"
                      >
                        <div className="max-w-[85%] rounded-2xl rounded-br-md border border-red-500/25 bg-gradient-to-br from-[#1d0b0d] to-[#120708] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-zinc-100 shadow-[0_8px_28px_-14px_rgba(220,38,38,0.4)] sm:max-w-[75%]">
                          {msg.content}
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
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-red-500/35 bg-red-600/15">
                          <AlertCircle className="h-4 w-4 text-red-400" />
                        </div>
                        <div className="max-w-[88%] rounded-2xl rounded-tl-md border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm leading-relaxed text-red-200 sm:max-w-[80%]">
                          <div className="mb-1 text-[11px] font-semibold tracking-wider text-red-400 uppercase">
                            Error
                          </div>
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
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-red-500/25 bg-[#120a0b]">
                        <Flame className="h-4 w-4 text-red-500" />
                      </div>
                      <div className="min-w-0 max-w-[calc(100%-2.75rem)] flex-1 sm:max-w-[82%]">
                        <div className="block w-fit max-w-full overflow-hidden rounded-2xl rounded-tl-md border border-white/[0.08] bg-[#0d0d0d]/90 px-3.5 py-3 text-sm leading-relaxed text-zinc-100 shadow-[0_8px_30px_-18px_rgba(0,0,0,0.85)] backdrop-blur-sm sm:px-4">
                          <MarkdownMessage
                            content={msg.content}
                            streaming={Boolean(msg.streaming)}
                          />
                        </div>

                        {/* Mid-stream error notice if content was already partially streamed */}
                        {msg.error && (
                          <div className="mt-2 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-950/30 px-3 py-2 text-xs text-red-200">
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                            <span className="whitespace-pre-wrap break-words">
                              {msg.error}
                            </span>
                          </div>
                        )}

                        {/* Copy action */}
                        {!msg.streaming && msg.content && (
                          <div className="mt-1.5 flex items-center gap-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-400" />
                                  <span className="text-emerald-400">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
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

        {/* Sticky bottom composer */}
        <footer className="relative z-20 shrink-0 border-t border-white/[0.07] bg-gradient-to-t from-[#050505] via-[#050505]/95 to-[#050505]/80 px-3.5 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-6 sm:pt-3 sm:pb-5">
          <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl">
            <div className="relative flex items-end gap-2 rounded-2xl border border-white/[0.1] bg-[#0b0b0b]/95 p-2 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.9)] transition focus-within:border-red-500/50 focus-within:shadow-[0_0_0_1px_rgba(220,38,38,0.22),0_12px_40px_-16px_rgba(220,38,38,0.28)]">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message ONE7 AI..."
                className="max-h-[160px] min-h-[38px] min-w-0 flex-1 resize-none bg-transparent px-2.5 py-2 text-base leading-relaxed text-zinc-100 placeholder-zinc-500 outline-none sm:max-h-[180px] sm:text-sm"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  title="Stop generating"
                  aria-label="Stop generating"
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-600/20 px-3 text-xs font-medium text-red-200 transition hover:bg-red-600/35 hover:text-white active:scale-[0.97]"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span className="hidden sm:inline">Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSend}
                  title="Send message"
                  aria-label="Send message"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white shadow-[0_0_20px_-4px_rgba(220,38,38,0.75)] transition hover:bg-red-500 active:scale-[0.95] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-zinc-500 disabled:shadow-none"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="mt-2 flex items-center justify-between gap-3 px-1 text-[11px] text-zinc-500">
              <div className="flex min-w-0 items-center gap-2 truncate">
                <span className="shrink-0 font-medium text-red-400/85">
                  {activeAgent ? activeAgent.name : 'Custom Agent'}
                </span>
                <span className="text-zinc-700">·</span>
                <span className="truncate font-mono text-[10px] text-zinc-500/90">
                  {model}
                </span>
              </div>
              <span className="hidden shrink-0 sm:inline">Enter to send · Shift+Enter for new line</span>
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
        isCloudSynced={Boolean(user)}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onSelectAgent={handleSelectAgent}
        onClearAllChats={handleClearAllChats}
      />

      {/* Supabase Auth modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />
    </div>
  )
}
