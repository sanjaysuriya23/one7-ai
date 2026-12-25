import { useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  MessageSquarePlus,
} from 'lucide-react'
import {
  exportConversationFile,
  hapticLight,
  hapticSuccess,
} from '../services/nativeBridge'

function buildMarkdownReport(report, transcript) {
  const lines = [`# ${report?.title || 'Meeting Notes'}`, '']
  lines.push('## Summary')
  lines.push(report?.summary || 'No summary available.')
  lines.push('')

  if (Array.isArray(report?.keyDecisions) && report.keyDecisions.length > 0) {
    lines.push('## Key Decisions')
    for (const d of report.keyDecisions) lines.push(`- ${d}`)
    lines.push('')
  }

  if (Array.isArray(report?.actionItems) && report.actionItems.length > 0) {
    lines.push('## Action Items')
    for (const item of report.actionItems) {
      lines.push(
        `- [ ] ${item.task} (**${item.owner || 'Unassigned'}**, due: ${item.due || 'TBD'})`,
      )
    }
    lines.push('')
  }

  if (report?.followUpDraft) {
    lines.push('## Follow-Up Email Draft')
    lines.push(report.followUpDraft)
    lines.push('')
  }

  if (transcript) {
    lines.push('## Transcript')
    lines.push(transcript)
    lines.push('')
  }

  return lines.join('\n')
}

export default function MeetingReportBlock({
  report,
  transcript = '',
  onOpenInChat,
}) {
  const [checked, setChecked] = useState(() => new Set())
  const [copiedDraft, setCopiedDraft] = useState(false)
  const [transcriptOpen, setTranscriptOpen] = useState(false)

  if (!report) return null

  const toggleItem = (idx) => {
    hapticLight()
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  const handleCopyDraft = async () => {
    if (!report.followUpDraft) return
    try {
      await navigator.clipboard.writeText(report.followUpDraft)
      hapticSuccess()
      setCopiedDraft(true)
      setTimeout(() => setCopiedDraft(false), 1800)
    } catch {
      // Ignore clipboard failures
    }
  }

  const handleExportMd = async () => {
    const slug = (report.title || 'meeting-notes')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42)
    const md = buildMarkdownReport(report, transcript)
    const res = await exportConversationFile(
      `${slug || 'meeting-notes'}.md`,
      md,
      'text/markdown;charset=utf-8',
    )
    if (res?.exported) hapticSuccess()
  }

  return (
    <div className="my-3 w-full max-w-full space-y-4 rounded-2xl bg-[var(--bg-surface)] p-4 sm:p-5 text-[var(--text-primary)]">
      {/* Header & actions */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
        <div className="min-w-0">
          <p className="text-[10.5px] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
            Meeting Report
          </p>
          <h3 className="mt-0.5 text-[16px] font-semibold leading-snug text-[var(--text-primary)]">
            {report.title || 'Meeting Notes'}
          </h3>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onOpenInChat && (
            <button
              type="button"
              onClick={() => {
                hapticLight()
                onOpenInChat({ report, transcript })
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>Open in Chat</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportMd}
            title="Export Markdown"
            aria-label="Export meeting report as Markdown"
            className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export .md</span>
          </button>
        </div>
      </div>

      {/* Summary */}
      <section>
        <h4 className="mb-1 text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          Summary
        </h4>
        <p className="text-[14px] leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap">
          {report.summary}
        </p>
      </section>

      {/* Key Decisions */}
      {Array.isArray(report.keyDecisions) && report.keyDecisions.length > 0 && (
        <section>
          <h4 className="mb-1.5 text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Key Decisions
          </h4>
          <ul className="list-disc space-y-1 pl-5 text-[14px] leading-relaxed text-[var(--text-primary)] marker:text-[var(--text-muted)]">
            {report.keyDecisions.map((decision, idx) => (
              <li key={idx}>{decision}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Action Items */}
      {Array.isArray(report.actionItems) && report.actionItems.length > 0 && (
        <section>
          <h4 className="mb-1.5 text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Action Items
          </h4>
          <ul className="divide-y divide-[var(--border-hairline)]">
            {report.actionItems.map((item, idx) => {
              const isDone = checked.has(idx)
              return (
                <li key={idx} className="py-2 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => toggleItem(idx)}
                    className="flex w-full items-start gap-2.5 text-left"
                  >
                    <span
                      className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition ${
                        isDone
                          ? 'border-[var(--accent-pill-bg)] bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                          : 'border-[var(--border-strong)] bg-transparent'
                      }`}
                    >
                      {isDone && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[14px] leading-snug ${
                          isDone ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.task}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {item.owner || 'Unassigned'} · Due: {item.due || 'TBD'}
                      </p>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* Follow-Up Email Draft */}
      {report.followUpDraft && (
        <section>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Follow-Up Email Draft
            </h4>
            <button
              type="button"
              onClick={handleCopyDraft}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
            >
              {copiedDraft ? (
                <>
                  <Check className="h-3 w-3" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy Draft</span>
                </>
              )}
            </button>
          </div>
          <pre className="whitespace-pre-wrap rounded-xl bg-[var(--bg-canvas)] p-3.5 font-sans text-[13px] leading-relaxed text-[var(--text-primary)]">
            {report.followUpDraft}
          </pre>
        </section>
      )}

      {/* Collapsible Full Transcript */}
      {transcript && (
        <section className="border-t border-[var(--border-hairline)] pt-2">
          <button
            type="button"
            onClick={() => {
              hapticLight()
              setTranscriptOpen((prev) => !prev)
            }}
            className="flex w-full items-center gap-1.5 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
          >
            {transcriptOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            <span>Full Transcript</span>
          </button>
          {transcriptOpen && (
            <div className="mt-2 max-h-60 overflow-y-auto rounded-xl bg-[var(--bg-canvas)] p-3.5 text-[13px] leading-relaxed text-[var(--text-muted)] whitespace-pre-wrap">
              {transcript}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
