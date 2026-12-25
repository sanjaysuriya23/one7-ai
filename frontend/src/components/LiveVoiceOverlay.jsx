import { useEffect } from 'react'
import { AlertCircle, Mic, MicOff, Square, Volume2, VolumeX, X } from 'lucide-react'
import { hapticLight, hapticMedium, stopSpeaking } from '../services/nativeBridge'

const STATE_LABELS = {
  idle: 'Tap the mic to speak',
  listening: 'Listening…',
  transcribing: 'Transcribing…',
  thinking: 'Thinking…',
  speaking: 'Speaking…',
  error: 'Voice unavailable',
}

export default function LiveVoiceOverlay({
  isOpen,
  voiceState,
  transcript,
  replyPreview,
  error,
  autoSend,
  autoListen = true,
  muted,
  onToggleAutoSend,
  onToggleAutoListen,
  onToggleMute,
  onPrimaryAction,
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        void stopSpeaking()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleCloseClick = () => {
    hapticLight()
    void stopSpeaking()
    onClose()
  }

  const handlePrimaryClick = () => {
    hapticMedium()
    if (voiceState === 'speaking') {
      void stopSpeaking()
    }
    onPrimaryAction()
  }

  const handleOrbTap = () => {
    if (voiceState === 'speaking' || voiceState === 'listening') {
      hapticMedium()
      if (voiceState === 'speaking') {
        void stopSpeaking()
      }
      onPrimaryAction()
    } else if (voiceState === 'idle' || voiceState === 'error') {
      hapticMedium()
      onPrimaryAction()
    }
  }

  const statusLabel = STATE_LABELS[voiceState] || 'Live Voice'
  const isListening = voiceState === 'listening'
  const isTranscribing = voiceState === 'transcribing'
  const isThinking = voiceState === 'thinking'
  const isSpeaking = voiceState === 'speaking'
  const isBusy = isTranscribing || isThinking
  const isActive = isListening || isBusy || isSpeaking

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Voice Mode"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#000000] px-6 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(1.75rem+env(safe-area-inset-bottom))] text-white animate-fade-up"
    >
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="ONE7 AI"
            className="h-7 w-7 rounded-lg bg-black object-cover ring-1 ring-white/[0.14]"
          />
          <span className="text-xs font-semibold tracking-[0.14em] text-white/80 uppercase">
            Live Voice
          </span>
        </div>

        <button
          type="button"
          onClick={handleCloseClick}
          aria-label="Exit live voice mode"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.14] bg-[#0A0A0A] text-white/75 transition hover:bg-white hover:text-black"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Center animated monochrome orb + live text */}
      <div className="my-auto flex flex-col items-center text-center">
        <div className="relative flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
          {/* Outer wave rings */}
          {(isListening || isSpeaking) && (
            <>
              <span
                aria-hidden="true"
                className="absolute inset-4 rounded-full border border-white/25 animate-voice-wave"
              />
              <span
                aria-hidden="true"
                className="absolute inset-10 rounded-full border border-white/35 animate-voice-breath"
                style={{ animationDelay: '0.25s' }}
              />
            </>
          )}

          {isBusy && (
            <span
              aria-hidden="true"
              className="absolute inset-8 rounded-full border border-white/15 border-t-white/80 animate-spin"
              style={{ animationDuration: '1.6s' }}
            />
          )}

          {/* Core monochrome orb (tap to interrupt when speaking or start/stop listening) */}
          <button
            type="button"
            onClick={handleOrbTap}
            aria-label={
              isSpeaking
                ? 'Interrupt AI speech'
                : isListening
                  ? 'Stop listening'
                  : 'Start listening'
            }
            className={`relative flex h-28 w-28 items-center justify-center rounded-full border transition-all duration-300 active:scale-[0.96] sm:h-32 sm:w-32 ${
              isListening
                ? 'border-white bg-white text-black shadow-[0_0_70px_-10px_rgba(255,255,255,0.55)] animate-voice-breath'
                : isSpeaking
                  ? 'border-white/80 bg-[#141414] text-white shadow-[0_0_60px_-12px_rgba(255,255,255,0.4)]'
                  : isBusy
                    ? 'border-white/35 bg-[#0A0A0A] text-white'
                    : 'border-white/20 bg-[#0A0A0A] text-white/70'
            }`}
          >
            {isSpeaking ? (
              <div className="flex h-8 items-center gap-1.5" aria-hidden="true">
                <span className="h-5 w-1 rounded-full bg-white animate-voice-bar" />
                <span
                  className="h-8 w-1 rounded-full bg-white animate-voice-bar"
                  style={{ animationDelay: '0.15s' }}
                />
                <span
                  className="h-6 w-1 rounded-full bg-white animate-voice-bar"
                  style={{ animationDelay: '0.3s' }}
                />
                <span
                  className="h-8 w-1 rounded-full bg-white animate-voice-bar"
                  style={{ animationDelay: '0.45s' }}
                />
                <span
                  className="h-4 w-1 rounded-full bg-white animate-voice-bar"
                  style={{ animationDelay: '0.6s' }}
                />
              </div>
            ) : isBusy ? (
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2 w-2 rounded-full bg-white/80 animate-pulse" />
                <span
                  className="h-2 w-2 rounded-full bg-white/80 animate-pulse"
                  style={{ animationDelay: '0.2s' }}
                />
                <span
                  className="h-2 w-2 rounded-full bg-white/80 animate-pulse"
                  style={{ animationDelay: '0.4s' }}
                />
              </div>
            ) : voiceState === 'error' ? (
              <MicOff className="h-8 w-8" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </button>
        </div>

        <p className="mt-4 text-sm font-medium tracking-wide text-white">
          {statusLabel}
        </p>

        {/* Live transcript or spoken reply preview */}
        <div className="mt-4 flex min-h-[4.5rem] w-full max-w-md items-start justify-center px-2">
          {error ? (
            <div className="flex items-start gap-2 rounded-xl border border-white/[0.18] bg-[#0A0A0A] px-3.5 py-2.5 text-left text-xs text-white/85">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />
              <span>{error}</span>
            </div>
          ) : isListening ? (
            <p className="text-xs text-white/60">
              {autoSend
                ? 'Speak naturally — pauses automatically transcribe and send.'
                : 'Tap the stop button when you finish speaking.'}
            </p>
          ) : isTranscribing ? (
            <p className="text-xs text-white/60">
              Converting your voice with Groq Whisper…
            </p>
          ) : (isThinking || isSpeaking) && transcript && !replyPreview ? (
            <p className="text-base leading-relaxed text-white/90">
              &ldquo;{transcript}&rdquo;
            </p>
          ) : (isThinking || isSpeaking) && replyPreview ? (
            <p className="line-clamp-3 text-sm leading-relaxed text-white/70">
              {replyPreview}
            </p>
          ) : (
            <p className="text-xs text-white/40">
              {autoSend
                ? 'Speak naturally — pauses automatically send your prompt.'
                : 'Tap the button below to stop listening and send.'}
            </p>
          )}
        </div>
      </div>

      {/* Bottom controls */}
      <div className="flex flex-col items-center gap-5">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onToggleAutoSend}
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              autoSend
                ? 'border-white/45 bg-white/[0.12] text-white'
                : 'border-white/[0.14] bg-[#0A0A0A] text-white/55 hover:text-white'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                autoSend ? 'bg-white' : 'bg-white/30'
              }`}
            />
            <span>Auto-send: {autoSend ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticLight()
              onToggleAutoListen?.()
            }}
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              autoListen
                ? 'border-white/45 bg-white/[0.12] text-white'
                : 'border-white/[0.14] bg-[#0A0A0A] text-white/55 hover:text-white'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                autoListen ? 'bg-white' : 'bg-white/30'
              }`}
            />
            <span>Auto-listen: {autoListen ? 'On' : 'Off'}</span>
          </button>
        </div>

        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => {
              hapticLight()
              if (!muted && voiceState === 'speaking') {
                void stopSpeaking()
              }
              onToggleMute()
            }}
            aria-label={muted ? 'Unmute voice replies' : 'Mute voice replies'}
            title={muted ? 'Unmute replies' : 'Mute replies'}
            className={`inline-flex h-12 w-12 items-center justify-center rounded-full border transition ${
              muted
                ? 'border-white/35 bg-[#141414] text-white/60'
                : 'border-white/[0.16] bg-[#0A0A0A] text-white hover:border-white/40'
            }`}
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={handlePrimaryClick}
            aria-label={
              isListening
                ? 'Stop listening'
                : isSpeaking
                  ? 'Interrupt speaking'
                  : isThinking
                    ? 'Stop generating'
                    : 'Start listening'
            }
            className={`inline-flex h-16 w-16 items-center justify-center rounded-full transition active:scale-[0.95] ${
              isActive
                ? 'border border-white bg-[#141414] text-white hover:bg-white hover:text-black'
                : 'bg-white text-black hover:bg-white/85'
            }`}
          >
            {isActive ? (
              <Square className="h-6 w-6 fill-current" />
            ) : (
              <Mic className="h-6 w-6" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCloseClick}
            aria-label="Close voice mode"
            title="Close"
            className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/[0.16] bg-[#0A0A0A] text-white/80 transition hover:bg-white hover:text-black"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  )
}
