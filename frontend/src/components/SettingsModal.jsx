import { useEffect, useState } from 'react'
import {
  Brain,
  Code2,
  ExternalLink,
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
        className="fixed inset-0 bg-[#070B16]/80 backdrop-blur-xs transition-opacity"
      />

      {/* Modal panel */}
      <div className="relative z-10 flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#F4EDED]/[0.14] bg-[#14213D] shadow-[0_24px_80px_-16px_rgba(0,0,0,0.68)] animate-fade-up">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#F4EDED]/[0.1] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF6B5B]/15 text-[#FF6B5B]">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="settings-modal-title"
                className="text-sm font-semibold tracking-wide text-[#F4EDED]"
              >
                Settings
              </h2>
              <p className="text-[11px] text-[#F4EDED]/60">
                Tune ONE7 AI preferences and view app info
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close settings"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#F4EDED]/60 transition hover:bg-[#F4EDED]/[0.08] hover:text-[#F4EDED]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="space-y-6 overflow-y-auto p-5">
          {/* AI Agent Presets */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-[#F4EDED]">
                Agent Presets
              </span>
              {settings.agentId === 'custom' && (
                <span className="rounded-md border border-[#F4EDED]/[0.14] bg-[#0D1528]/60 px-2 py-0.5 text-[10px] font-medium text-[#F4EDED]/65">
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
                        ? 'border-[#FF6B5B]/70 bg-[#FF6B5B]/18 text-[#F4EDED]'
                        : 'border-[#F4EDED]/[0.12] bg-[#0D1528]/55 text-[#F4EDED]/75 hover:border-[#F4EDED]/30 hover:text-[#F4EDED]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        isActive ? 'text-[#FF6B5B]' : 'text-[#F4EDED]/50'
                      }`}
                    />
                    <span>{agent.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* System Prompt */}
          <div className="border-t border-[#F4EDED]/[0.1] pt-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="settings-system-prompt"
                className="text-xs font-semibold tracking-wide text-[#F4EDED]"
              >
                System Prompt
              </label>
              <button
                type="button"
                disabled={isDefaultPrompt && settings.agentId === 'general'}
                onClick={() => onSelectAgent(AGENTS[0])}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#F4EDED]/60 transition hover:bg-[#F4EDED]/[0.06] hover:text-[#FF6B5B] disabled:cursor-not-allowed disabled:opacity-40"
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
              className="w-full resize-y rounded-xl border border-[#F4EDED]/[0.12] bg-[#0D1528]/80 px-3.5 py-2.5 text-xs leading-relaxed text-[#F4EDED] placeholder-[#F4EDED]/35 transition outline-none focus:border-[#FF6B5B]/70 focus:shadow-[0_0_0_2px_rgba(255,107,91,0.18)]"
            />
          </div>

          {/* Temperature */}
          <div className="border-t border-[#F4EDED]/[0.1] pt-5">
            <div className="mb-3 flex items-center justify-between">
              <label
                htmlFor="settings-temperature"
                className="text-xs font-semibold tracking-wide text-[#F4EDED]"
              >
                Temperature
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#F4EDED]/60">
                  {getTemperatureLabel(settings.temperature)}
                </span>
                <span className="min-w-[2.5rem] rounded-md bg-[#FF6B5B]/15 px-2 py-0.5 text-center font-mono text-xs font-semibold text-[#FF8C7F]">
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
                background: `linear-gradient(to right, #FF6B5B 0%, #FF6B5B ${temperaturePercent}%, rgba(244,237,237,0.14) ${temperaturePercent}%, rgba(244,237,237,0.14) 100%)`,
              }}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[#FF6B5B] outline-none"
            />

            <div className="mt-2 flex items-center justify-between text-[10px] text-[#F4EDED]/45">
              <span>0.0 · Precise</span>
              <span>0.7 · Balanced</span>
              <span>1.5 · Creative</span>
            </div>
          </div>

          {/* Chat history storage */}
          <div className="border-t border-[#F4EDED]/[0.1] pt-5">
            <div className="flex flex-col gap-3 rounded-xl border border-[#F4EDED]/[0.1] bg-[#0D1528]/60 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-[#F4EDED]">
                  Chat History
                </p>
                <p className="mt-0.5 text-[11px] text-[#F4EDED]/60">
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
                  className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#FF6B5B]/40 bg-[#FF6B5B]/12 px-3 text-xs font-medium text-[#FF9B90] transition hover:bg-[#FF6B5B]/25 hover:text-[#F4EDED] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear all</span>
                </button>
              ) : (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(false)}
                    className="inline-flex h-8 items-center justify-center rounded-lg border border-[#F4EDED]/[0.14] px-2.5 text-xs font-medium text-[#F4EDED]/75 transition hover:bg-[#F4EDED]/[0.06] hover:text-[#F4EDED]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmClear}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#FF6B5B] px-3 text-xs font-semibold text-[#0D1528] transition hover:brightness-110 active:scale-[0.98]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Confirm</span>
                  </button>
                </div>
              )}
            </div>
            {confirmingClear && (
              <p className="mt-2 text-[11px] text-[#FF9B90]">
                {isCloudSynced
                  ? 'This permanently deletes all conversations from your Supabase account.'
                  : 'This permanently deletes all saved conversations from this browser.'}
              </p>
            )}
          </div>

          {/* Created By / About ONE7 AI — Signature gradient accent card */}
          <div className="border-t border-[#F4EDED]/[0.1] pt-5">
            <p className="mb-2.5 text-[10px] font-semibold tracking-[0.14em] text-[#F4EDED]/50 uppercase">
              About ONE7 AI · Created By
            </p>

            <div className="signature-gradient-border rounded-2xl p-[1px] shadow-[0_14px_34px_-18px_rgba(255,107,91,0.45)]">
              <div className="relative overflow-hidden rounded-[15px] bg-[#0D1528] p-4">
                <div
                  aria-hidden="true"
                  className="signature-gradient-bg pointer-events-none absolute inset-x-0 top-0 h-[3px] opacity-90"
                />

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3.5">
                    <div className="signature-gradient-border shrink-0 rounded-xl p-[1px]">
                      <img
                        src="/logo.png"
                        alt="ONE7 AI"
                        className="block h-11 w-11 rounded-[11px] bg-[#0D1528] object-cover"
                      />
                    </div>
                    <div>
                      <p className="text-sm font-semibold tracking-tight text-[#F4EDED]">
                        Sanjay Suriya E
                      </p>
                      <p className="mt-0.5 text-xs text-[#F4EDED]/65">
                        Creator &amp; Developer · B.E. CSE
                      </p>
                    </div>
                  </div>

                  <a
                    href="https://github.com/sanjaysuriya23"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#F4EDED]/[0.16] bg-[#14213D]/80 px-3 text-xs font-medium text-[#F4EDED] transition hover:border-[#FF6B5B]/60 hover:bg-[#FF6B5B]/15 active:scale-[0.98]"
                  >
                    <span>GitHub</span>
                    <ExternalLink className="h-3 w-3 text-[#FF6B5B]" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#F4EDED]/[0.1] px-5 py-3.5">
          <span className="text-[11px] text-[#F4EDED]/50">
            Saved automatically
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-8 items-center justify-center rounded-xl bg-[#FF6B5B] px-4 text-xs font-semibold text-[#0D1528] transition hover:brightness-110 active:scale-[0.98]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
