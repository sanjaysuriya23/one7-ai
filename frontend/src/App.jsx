import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowUp,
  Brain,
  Check,
  ChevronDown,
  Code2,
  Copy,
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

const DEFAULT_API_BASE = import.meta.env.PROD
  ? 'https://one7-ai-api.onrender.com'
  : 'http://localhost:5000'
const API_BASE = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, '')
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
      dotClass: 'bg-[#FFF0DC]/40',
      title: 'Checking backend connection',
    }
  }
  if (health.status === 'offline') {
    return {
      dotClass: 'bg-[#FFF0DC]/30 ring-1 ring-[#9E141F]/70',
      title: `Backend unreachable at ${API_BASE}`,
    }
  }
  if (!health.keyConfigured) {
    return {
      dotClass: 'bg-amber-300',
      title: 'Backend online, but OPENROUTER_API_KEY is not set',
    }
  }
  return {
    dotClass: 'bg-[#9E141F]',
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

  return (
    <div className="relative flex h-dvh w-full max-w-full overflow-hidden bg-[#120406] text-[#FFF0DC]">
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
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden bg-[#120406]">
        {/* Ultra-clean top header */}
        <header className="relative z-20 shrink-0 border-b border-[#FFF0DC]/[0.08] bg-[#120406]/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-5">
            <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-2.5">
              {/* Sidebar toggle */}
              <button
                type="button"
                onClick={handleToggleSidebar}
                title="Toggle chat history"
                aria-label="Toggle chat history sidebar"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#FFF0DC]/70 transition hover:bg-[#1F080B] hover:text-[#FFF0DC] active:scale-[0.97]"
              >
                <PanelLeft className="h-4 w-4" />
              </button>

              <div
                className={`flex items-center gap-2 ${
                  desktopSidebarOpen ? 'md:hidden' : 'md:flex'
                }`}
              >
                <div className="signature-gradient-border shrink-0 rounded-[9px] p-[1px]">
                  <img
                    src="/logo.png"
                    alt="ONE7 AI"
                    className="block h-6 w-6 rounded-[8px] bg-[#120406] object-cover"
                  />
                </div>
                <span className="hidden text-sm font-semibold tracking-[0.12em] text-[#FFF0DC] sm:inline">
                  ONE7 <span className="text-[#E06C75]">AI</span>
                </span>
              </div>

              {/* Minimal live connection dot (no pill clutter) */}
              <span
                title={statusMeta.title}
                aria-label={statusMeta.title}
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${statusMeta.dotClass}`}
              />
            </div>

            <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">
              {/* Model selector */}
              <div className="relative min-w-0 flex-1 max-w-[180px] sm:max-w-[260px]">
                <select
                  aria-label="Select model"
                  value={model}
                  onChange={(e) => handleModelChange(e.target.value)}
                  disabled={isStreaming}
                  className="h-8 w-full cursor-pointer appearance-none truncate rounded-lg border border-[#FFF0DC]/[0.12] bg-[#1F080B]/80 pr-7 pl-2.5 text-xs font-medium text-[#FFF0DC] transition outline-none hover:border-[#FFF0DC]/25 focus:border-[#9E141F]/70 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {MODEL_GROUPS.map((group) => (
                    <optgroup
                      key={group.label}
                      label={group.label}
                      className="bg-[#120406] text-[#FFF0DC]/55"
                    >
                      {group.models.map((m) => (
                        <option
                          key={m.id}
                          value={m.id}
                          className="bg-[#1F080B] text-[#FFF0DC]"
                        >
                          {m.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-[#FFF0DC]/50" />
              </div>

              {/* Settings button */}
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Settings"
                aria-label="Open settings"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#FFF0DC]/70 transition hover:bg-[#1F080B] hover:text-[#FFF0DC] active:scale-[0.97]"
              >
                <Settings className="h-4 w-4" />
              </button>

              {/* New Chat button */}
              <button
                type="button"
                onClick={handleNewChat}
                title="New Chat"
                aria-label="Start new chat"
                className="group relative inline-flex h-8 shrink-0 items-center gap-1.5 overflow-hidden rounded-lg border border-[#FFF0DC]/[0.12] bg-[#1F080B]/80 px-2.5 text-xs font-medium text-[#FFF0DC] transition hover:border-[#9E141F]/55 active:scale-[0.97] sm:px-3"
              >
                <span
                  aria-hidden="true"
                  className="signature-gradient-bg pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-20"
                />
                <Plus className="relative h-3.5 w-3.5 text-[#E06C75]" />
                <span className="relative hidden sm:inline">New</span>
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
              /* Minimal welcoming empty state */
              <div className="my-auto flex flex-col items-center text-center animate-fade-up">
                <div className="signature-gradient-border mb-5 rounded-[20px] p-[1.5px] shadow-[0_16px_44px_-20px_rgba(158,20,31,0.45)]">
                  <img
                    src="/logo.png"
                    alt="ONE7 AI"
                    className="block h-16 w-16 rounded-[18.5px] bg-[#120406] object-cover"
                  />
                </div>

                <h1 className="text-2xl font-semibold tracking-tight text-[#FFF0DC] sm:text-[28px]">
                  What&apos;s on your mind?
                </h1>

                {/* Minimal Agent mode pills */}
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
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-[0.97] ${
                          isActive
                            ? 'border-[#9E141F]/70 bg-[#9E141F]/16 text-[#FFF0DC]'
                            : 'border-[#FFF0DC]/[0.12] bg-[#1F080B]/55 text-[#FFF0DC]/72 hover:border-[#FFF0DC]/28 hover:text-[#FFF0DC]'
                        }`}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 ${
                            isActive ? 'text-[#E06C75]' : 'text-[#FFF0DC]/50'
                          }`}
                        />
                        <span>{agent.name}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Lightweight suggestion chips */}
                <div className="mt-5 flex w-full max-w-xl flex-wrap items-center justify-center gap-2">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => sendMessage(item.prompt)}
                      className="inline-flex items-center rounded-xl border border-[#FFF0DC]/[0.09] bg-transparent px-3 py-1.5 text-xs text-[#FFF0DC]/65 transition hover:border-[#9E141F]/45 hover:bg-[#1F080B]/55 hover:text-[#FFF0DC] active:scale-[0.98]"
                    >
                      {item.title}
                    </button>
                  ))}
                </div>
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
                        <div className="max-w-[85%] rounded-2xl rounded-br-md border border-[#9E141F]/40 bg-[rgba(121,11,19,0.22)] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[#FFF0DC] sm:max-w-[75%]">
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
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#9E141F]/15 text-[#E06C75]">
                          <AlertCircle className="h-4 w-4" />
                        </div>
                        <div className="max-w-[88%] rounded-2xl border border-[#9E141F]/35 bg-[#9E141F]/10 px-4 py-3 text-sm leading-relaxed text-[#FFF0DC] sm:max-w-[80%]">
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
                        className="mt-1 h-7 w-7 shrink-0 rounded-lg bg-[#1F080B] object-cover ring-1 ring-[#FFF0DC]/[0.12]"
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
                          <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#9E141F]/35 bg-[#9E141F]/10 px-3 py-2 text-xs text-[#FFF0DC]">
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E06C75]" />
                            <span className="whitespace-pre-wrap break-words">
                              {msg.error}
                            </span>
                          </div>
                        )}

                        {/* Subtle copy action */}
                        {!msg.streaming && msg.content && (
                          <div className="mt-1.5 flex items-center gap-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#FFF0DC]/50 transition hover:bg-[#1F080B]/70 hover:text-[#FFF0DC]"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-300" />
                                  <span className="text-emerald-300">Copied</span>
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

        {/* Airy floating bottom composer */}
        <footer className="relative z-20 shrink-0 px-3.5 pt-2 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-5">
          <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl">
            <div className="relative flex items-end gap-2 rounded-2xl border border-[#FFF0DC]/[0.14] bg-[#1F080B]/90 p-2 shadow-[0_14px_38px_-18px_rgba(0,0,0,0.65)] backdrop-blur-xl transition focus-within:border-[#9E141F]/60 focus-within:shadow-[0_0_0_1px_rgba(158,20,31,0.22),0_16px_40px_-18px_rgba(158,20,31,0.22)]">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything…"
                className="max-h-[160px] min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-base leading-relaxed text-[#FFF0DC] placeholder-[#FFF0DC]/45 outline-none sm:max-h-[180px] sm:text-[15px]"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  title="Stop generating"
                  aria-label="Stop generating"
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#9E141F]/45 bg-[#9E141F]/20 px-3 text-xs font-medium text-[#FFF0DC] transition hover:bg-[#9E141F]/35 active:scale-[0.97]"
                >
                  <Square className="h-3.5 w-3.5 fill-current text-[#E06C75]" />
                  <span className="hidden sm:inline">Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSend}
                  title="Send message"
                  aria-label="Send message"
                  className="group relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#790B13] text-[#FFF0DC] transition hover:bg-[#9E141F] active:scale-[0.95] disabled:cursor-not-allowed disabled:bg-[#FFF0DC]/[0.08] disabled:text-[#FFF0DC]/35"
                >
                  {canSend && (
                    <span
                      aria-hidden="true"
                      className="signature-gradient-bg pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                    />
                  )}
                  <ArrowUp className="relative h-4 w-4 stroke-[2.25]" />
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
