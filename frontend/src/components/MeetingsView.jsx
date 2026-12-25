import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Mic,
  NotebookPen,
  Pause,
  Play,
  Square,
  Trash2,
  Upload,
} from 'lucide-react'
import { getPreferredAudioMimeType, isMediaRecorderSupported } from '../lib/voice'
import { hapticLight, hapticSuccess, hapticWarning } from '../services/nativeBridge'
import MeetingReportBlock from './MeetingReportBlock'

const MAX_AUDIO_BYTES = 24 * 1024 * 1024
const MAX_RECORD_SECONDS = 25 * 60

function formatTimer(totalSec) {
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function formatDate(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function MeetingsView({
  apiBase,
  meetings = [],
  initialSelectedMeeting = null,
  onBack,
  onSaveMeeting,
  onDeleteMeeting,
  onOpenInChat,
}) {
  const [title, setTitle] = useState('')
  const [transcript, setTranscript] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [recordingState, setRecordingState] = useState('idle') // 'idle' | 'recording' | 'paused'
  const [elapsedSec, setElapsedSec] = useState(0)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState('')
  const [activeMeeting, setActiveMeeting] = useState(initialSelectedMeeting)

  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const timerRef = useRef(null)
  const audioInputRef = useRef(null)
  const bytesRef = useRef(0)

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  const cleanupStream = () => {
    stopTimer()
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop()
        } catch {
          // Ignore stop errors on unmount
        }
      }
      cleanupStream()
    }
  }, [])

  const startRecording = async () => {
    setError('')
    if (!isMediaRecorderSupported()) {
      setError('Audio recording is not supported on this browser. Upload an audio file or paste notes instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunksRef.current = []
      bytesRef.current = 0
      const mimeType = getPreferredAudioMimeType()
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)

      recorder.ondataavailable = (ev) => {
        if (!ev.data || ev.data.size === 0) return
        chunksRef.current.push(ev.data)
        bytesRef.current += ev.data.size
        if (bytesRef.current >= MAX_AUDIO_BYTES && recorder.state !== 'inactive') {
          recorder.stop()
        }
      }

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type: finalMime })
        cleanupStream()
        setRecordingState('idle')
        if (blob.size > 0) {
          const ext = finalMime.includes('mp4')
            ? 'm4a'
            : finalMime.includes('ogg')
              ? 'ogg'
              : 'webm'
          const file = new File([blob], `meeting-${Date.now()}.${ext}`, {
            type: finalMime,
          })
          setSelectedFile(file)
          hapticSuccess()
        }
      }

      mediaRecorderRef.current = recorder
      recorder.start(1000)
      setSelectedFile(null)
      setElapsedSec(0)
      setRecordingState('recording')
      hapticLight()

      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1
          if (next >= MAX_RECORD_SECONDS && mediaRecorderRef.current?.state !== 'inactive') {
            mediaRecorderRef.current?.stop()
          }
          return next
        })
      }, 1000)
    } catch {
      cleanupStream()
      setRecordingState('idle')
      setError('Microphone permission was denied. Please allow mic access or paste meeting notes.')
    }
  }

  const togglePause = () => {
    const rec = mediaRecorderRef.current
    if (!rec) return
    hapticLight()
    if (recordingState === 'recording' && rec.state === 'recording') {
      rec.pause()
      stopTimer()
      setRecordingState('paused')
    } else if (recordingState === 'paused' && rec.state === 'paused') {
      rec.resume()
      setRecordingState('recording')
      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => prev + 1)
      }, 1000)
    }
  }

  const stopRecording = () => {
    const rec = mediaRecorderRef.current
    if (rec && rec.state !== 'inactive') {
      hapticLight()
      rec.stop()
    }
  }

  const handlePickAudio = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    if (file.size > MAX_AUDIO_BYTES) {
      setError('Audio file exceeds the 24 MB limit. Please upload a shorter or compressed clip.')
      return
    }
    setSelectedFile(file)
    hapticLight()
  }

  const handleAnalyze = async () => {
    if (analyzing) return
    if (!selectedFile && !transcript.trim()) {
      setError('Record audio, upload an audio file, or paste a meeting transcript first.')
      return
    }

    setAnalyzing(true)
    setError('')
    try {
      let res
      if (selectedFile) {
        const formData = new FormData()
        formData.append('file', selectedFile)
        if (title.trim()) formData.append('title', title.trim())
        if (transcript.trim()) formData.append('transcript', transcript.trim())
        res = await fetch(`${apiBase}/api/meetings/analyze`, {
          method: 'POST',
          body: formData,
        })
      } else {
        res = await fetch(`${apiBase}/api/meetings/analyze`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: transcript.trim(),
            title: title.trim(),
          }),
        })
      }

      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.report) {
        throw new Error(data?.error || `Meeting analysis failed (HTTP ${res.status}).`)
      }

      const saved = await onSaveMeeting?.({
        kind: 'meeting',
        name: data.report.title || title.trim() || 'Meeting Notes',
        report: data.report,
        transcript: data.transcript || transcript.trim(),
        durationSec: elapsedSec,
      })
      setActiveMeeting(
        saved || {
          id: `temp-${Date.now()}`,
          name: data.report.title,
          report: data.report,
          transcript: data.transcript || transcript.trim(),
          createdAt: Date.now(),
        },
      )
      setSelectedFile(null)
      hapticSuccess()
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not generate meeting report right now.',
      )
    } finally {
      setAnalyzing(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="shrink-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-5">
        <div className="mx-auto flex h-12 w-full max-w-3xl items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                hapticLight()
                onBack?.()
              }}
              aria-label="Back to Home"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={1.8} />
            </button>
            <h1 className="text-[18px] font-semibold tracking-tight">Meetings</h1>
          </div>

          <p className="hidden text-xs text-[var(--text-muted)] sm:block">
            Make sure everyone consents before recording
          </p>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-3xl space-y-5">
          {/* Consent note (mobile) */}
          <p className="text-center text-xs text-[var(--text-muted)] sm:hidden">
            Make sure everyone consents before recording
          </p>

          {/* Recorder & Input Panel */}
          <div className="space-y-3 rounded-2xl bg-[var(--bg-surface)] p-4">
            <input
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Meeting title (optional)"
              className="h-10 w-full rounded-xl bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
            />

            {/* Live Recorder Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-canvas)] px-3.5 py-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    recordingState === 'recording'
                      ? 'bg-[var(--text-primary)] animate-pulse'
                      : 'bg-[var(--border-strong)]'
                  }`}
                />
                <span className="font-mono text-sm tabular-nums text-[var(--text-primary)]">
                  {formatTimer(elapsedSec)}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  {recordingState === 'recording'
                    ? 'Recording… (max 25m / 24 MB)'
                    : recordingState === 'paused'
                      ? 'Paused'
                      : selectedFile
                        ? `Ready: ${selectedFile.name}`
                        : 'Live recorder or upload audio'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {recordingState === 'idle' ? (
                  <>
                    <button
                      type="button"
                      onClick={startRecording}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      <span>Record</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => audioInputRef.current?.click()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={togglePause}
                      aria-label={recordingState === 'paused' ? 'Resume' : 'Pause'}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    >
                      {recordingState === 'paused' ? (
                        <Play className="h-4 w-4" />
                      ) : (
                        <Pause className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)]"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      <span>Stop</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <input
              ref={audioInputRef}
              type="file"
              accept=".mp3,.m4a,.wav,.webm,.ogg,audio/*"
              onChange={handlePickAudio}
              className="hidden"
            />

            {/* Paste/edit transcript */}
            <textarea
              rows={4}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Or paste / edit meeting notes or transcript here…"
              className="w-full resize-y rounded-xl bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
            />

            {error && (
              <p className="flex items-start gap-1.5 text-xs text-[var(--text-primary)]">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <span>{error}</span>
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={analyzing || recordingState !== 'idle' || (!selectedFile && !transcript.trim())}
                onClick={handleAnalyze}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-pill-bg)] px-5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 disabled:opacity-40"
              >
                {analyzing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{analyzing ? 'Generating report…' : 'Generate Meeting Report'}</span>
              </button>
            </div>
          </div>

          {/* Active report */}
          {activeMeeting?.report && (
            <MeetingReportBlock
              report={activeMeeting.report}
              transcript={activeMeeting.transcript || ''}
              onOpenInChat={onOpenInChat}
            />
          )}

          {/* Saved past meetings */}
          <section className="space-y-2">
            <p className="px-1 text-[11px] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
              Saved Meetings
            </p>
            {meetings.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl bg-[var(--bg-surface)] py-10 text-center">
                <NotebookPen className="h-6 w-6 text-[var(--text-muted)]" strokeWidth={1.5} />
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Your meeting reports will be saved here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {meetings.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight()
                        setActiveMeeting(item)
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-[14.5px] font-medium text-[var(--text-primary)]">
                        {item.name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                        {formatDate(item.createdAt)}
                        {item.report?.actionItems?.length
                          ? ` · ${item.report.actionItems.length} action items`
                          : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hapticWarning()
                        if (activeMeeting?.id === item.id) setActiveMeeting(null)
                        onDeleteMeeting?.(item.id)
                      }}
                      aria-label={`Delete ${item.name}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
