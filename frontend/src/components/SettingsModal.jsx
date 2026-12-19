import { useEffect, useState } from 'react'
import {
  Brain,
  Code2,
  GraduationCap,
  PenTool,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { AGENTS } from '../data/agents'

const AGENT_ICONS = {
  sparkles: Sparkles,
  code: Code2,
  brain: Brain,
  'graduation-cap': GraduationCap,
  'pen-tool': PenTool,
}

function getTemperatureLabel(value) {
  if (value <= 0.3) return 'Precise'
  if (value <= 0.9) return 'Balanced'
  return 'Creative'
}

export default function SettingsModal({
  isOpen,
  settings,
  defaultSystemPrompt,
  conversationCount,
  isCloudSynced,
  onClose,
  onUpdateSettings,
  onSelectAgent,
  onClearAllChats,
}) {
  const [confirmingClear, setConfirmingClear] = useState(false)

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setConfirmingClear(false)
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const isDefaultPrompt = settings.systemPrompt.trim() === defaultSystemPrompt.trim()
  const temperaturePercent = Math.min(100, Math.max(0, (settings.temperature / 1.5) * 100))

  const handleClose = () => {
    setConfirmingClear(false)
    onClose()
  }

  const handleConfirmClear = () => {
    onClearAllChats()
    setConfirmingClear(false)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      {/* Backdrop */}
      <div
        onClick={handleClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
      />

      {/* Modal panel */}
      <div className="relative z-10 flex max-h-[90svh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0a0a0a] shadow-[0_24px_80px_-16px_rgba(0,0,0,0.95),0_0_0_1px_rgba(220,38,38,0.12)] animate-fade-up">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#0d0d0d] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-500/30 bg-red-600/15">
              <Settings className="h-4 w-4 text-red-400" />
            </div>
            <div>
              <h2
                id="settings-modal-title"
                className="text-sm font-semibold tracking-wide text-white"
              >
                Settings
              </h2>
              <p className="text-[11px] text-zinc-500">
                Choose an agent preset or customize ONE7 AI behavior
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close settings"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition hover:border-red-500/40 hover:bg-red-600/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="space-y-5 overflow-y-auto p-5">
          {/* AI Agent Presets */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-zinc-200">
                AI Agent Presets
              </span>
              {settings.agentId === 'custom' && (
                <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-zinc-400">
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
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition active:scale-[0.98] ${
                      isActive
                        ? 'border-red-500/55 bg-red-600/20 text-white shadow-[0_0_20px_-6px_rgba(220,38,38,0.65)]'
                        : 'border-white/[0.1] bg-[#0e0e0e] text-zinc-300 hover:border-red-500/35 hover:bg-red-950/25 hover:text-white'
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
            <p className="mt-2 text-[11px] text-zinc-500">
              Selecting a preset updates the system prompt, temperature, and
              recommended free OpenRouter model.
            </p>
          </div>

          {/* System Prompt */}
          <div className="border-t border-white/[0.07] pt-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="settings-system-prompt"
                className="text-xs font-semibold tracking-wide text-zinc-200"
              >
                System Prompt / Persona
              </label>
              <button
                type="button"
                disabled={isDefaultPrompt && settings.agentId === 'general'}
                onClick={() => onSelectAgent(AGENTS[0])}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-400 transition hover:bg-white/[0.06] hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-zinc-400"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset to default</span>
              </button>
            </div>

            <textarea
              id="settings-system-prompt"
              rows={4}
              value={settings.systemPrompt}
              onChange={(e) =>
                onUpdateSettings({
                  systemPrompt: e.target.value,
                  agentId: 'custom',
                })
              }
              placeholder={defaultSystemPrompt}
              className="w-full resize-y rounded-xl border border-white/[0.1] bg-[#060606] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-100 placeholder-zinc-600 transition outline-none focus:border-red-500/55 focus:shadow-[0_0_0_1px_rgba(220,38,38,0.25)]"
            />
            <p className="mt-1.5 text-[11px] text-zinc-500">
              Sent as the system instruction on every chat request. Leaving this
              blank uses the default ONE7 AI persona.
            </p>
          </div>

          {/* Temperature */}
          <div className="border-t border-white/[0.07] pt-5">
            <div className="mb-3 flex items-center justify-between">
              <label
                htmlFor="settings-temperature"
                className="text-xs font-semibold tracking-wide text-zinc-200"
              >
                Temperature
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-zinc-500">
                  {getTemperatureLabel(settings.temperature)}
                </span>
                <span className="min-w-[2.5rem] rounded-md border border-red-500/30 bg-red-600/15 px-2 py-0.5 text-center font-mono text-xs font-semibold text-red-300">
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
              style={{
                background: `linear-gradient(to right, #dc2626 0%, #ef4444 ${temperaturePercent}%, rgba(255,255,255,0.1) ${temperaturePercent}%, rgba(255,255,255,0.1) 100%)`,
              }}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-red-500 outline-none"
            />

            <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-500">
              <span>0.0 · Precise</span>
              <span>0.7 · Balanced</span>
              <span>1.5 · Creative</span>
            </div>
          </div>

          {/* Clear saved conversations */}
          <div className="border-t border-white/[0.07] pt-5">
            <div className="rounded-xl border border-red-500/20 bg-red-950/15 p-3.5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-zinc-100">
                    Chat History Storage
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    {conversationCount === 0
                      ? isCloudSynced
                        ? 'No saved conversations in your cloud account.'
                        : 'No saved conversations in local storage.'
                      : `${conversationCount} saved ${
                          conversationCount === 1 ? 'conversation' : 'conversations'
                        } ${isCloudSynced ? 'synced to Supabase.' : 'stored in this browser.'}`}
                  </p>
                </div>

                {!confirmingClear ? (
                  <button
                    type="button"
                    disabled={conversationCount === 0}
                    onClick={() => setConfirmingClear(true)}
                    className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-red-500/35 bg-red-600/15 px-3 text-xs font-medium text-red-200 transition hover:bg-red-600/30 hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear all chats</span>
                  </button>
                ) : (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingClear(false)}
                      className="inline-flex h-8 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmClear}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white shadow-[0_0_16px_-4px_rgba(220,38,38,0.8)] transition hover:bg-red-500 active:scale-[0.98]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Confirm clear</span>
                    </button>
                  </div>
                )}
              </div>

              {confirmingClear && (
                <p className="mt-2.5 border-t border-red-500/15 pt-2 text-[11px] text-red-300/90">
                  {isCloudSynced
                    ? 'This permanently deletes all conversations from your Supabase account.'
                    : 'This permanently removes all saved conversations from this browser.'}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-white/[0.08] bg-[#0d0d0d] px-5 py-3.5">
          <span className="text-[11px] text-zinc-500">
            Settings save automatically
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-8 items-center justify-center rounded-lg bg-red-600 px-4 text-xs font-semibold text-white shadow-[0_0_18px_-5px_rgba(220,38,38,0.75)] transition hover:bg-red-500 active:scale-[0.98]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
