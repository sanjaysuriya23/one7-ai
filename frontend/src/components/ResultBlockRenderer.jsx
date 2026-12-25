import { memo, useMemo } from 'react'
import { ExternalLink, Eye } from 'lucide-react'
import { parseContentIntoBlocks } from '../features/flashcards/flashcardParser'
import FlashcardDeckBlock from './FlashcardDeckBlock'
import MarkdownMessage from './MarkdownMessage'
import MeetingReportBlock from './MeetingReportBlock'

function CitationListBlock({ sources = [] }) {
  if (!Array.isArray(sources) || sources.length === 0) return null
  return (
    <div className="my-2.5 flex flex-wrap gap-1.5">
      {sources.map((src, idx) => (
        <a
          key={`${src.url}-${idx}`}
          href={src.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <span className="truncate max-w-[160px]">{src.domain || src.title}</span>
          <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
        </a>
      ))}
    </div>
  )
}

function ImageBlock({ data }) {
  if (!data?.dataUrl) return null
  return (
    <div className="my-2.5 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      <img
        src={data.dataUrl}
        alt={data.prompt || 'Generated image'}
        className="block max-h-[420px] w-full object-contain bg-[var(--bg-canvas)]"
      />
      {data.prompt && (
        <p className="px-3.5 py-2 text-xs text-[var(--text-muted)]">{data.prompt}</p>
      )}
    </div>
  )
}

function ArtifactCardBlock({ data, onPreviewCode }) {
  if (!data?.code) return null
  return (
    <div className="my-2.5 flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-surface)] px-4 py-3">
      <div className="min-w-0">
        <p className="truncate text-[14px] font-medium text-[var(--text-primary)]">
          {data.title || 'Interactive Artifact'}
        </p>
        <p className="text-xs text-[var(--text-muted)] uppercase">
          {data.language || 'html'}
        </p>
      </div>
      {onPreviewCode && (
        <button
          type="button"
          onClick={() => onPreviewCode(data.language || 'html', data.code)}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Preview</span>
        </button>
      )}
    </div>
  )
}

function ResultBlockRendererBase({
  blocks,
  content,
  streaming,
  onPreviewCode,
  onSaveFlashcardDeck,
}) {
  const resolvedBlocks = useMemo(() => {
    if (Array.isArray(blocks) && blocks.length > 0) return blocks
    return parseContentIntoBlocks(content, { streaming })
  }, [blocks, content, streaming])

  if (resolvedBlocks.length === 0) {
    return (
      <MarkdownMessage
        content={content || ''}
        streaming={streaming}
        onPreviewCode={onPreviewCode}
      />
    )
  }

  return (
    <div className="min-w-0 max-w-full">
      {resolvedBlocks.map((block, index) => {
        const key = `${block?.type || 'text'}-${index}`
        const isLast = index === resolvedBlocks.length - 1
        switch (block?.type) {
          case 'flashcard_deck':
            return (
              <FlashcardDeckBlock
                key={key}
                deck={block.data}
                onSaveToLibrary={onSaveFlashcardDeck}
              />
            )
          case 'citation_list':
            return <CitationListBlock key={key} sources={block.data?.sources} />
          case 'image':
            return <ImageBlock key={key} data={block.data} />
          case 'artifact_card':
            return (
              <ArtifactCardBlock
                key={key}
                data={block.data}
                onPreviewCode={onPreviewCode}
              />
            )
          case 'meeting_report':
            return (
              <MeetingReportBlock
                key={key}
                report={block.data?.report || block.data}
                transcript={block.data?.transcript || ''}
              />
            )
          case 'text':
          default:
            return (
              <MarkdownMessage
                key={key}
                content={
                  typeof block?.data?.content === 'string'
                    ? block.data.content
                    : typeof block?.content === 'string'
                      ? block.content
                      : ''
                }
                streaming={streaming && isLast}
                onPreviewCode={onPreviewCode}
              />
            )
        }
      })}
    </div>
  )
}

const ResultBlockRenderer = memo(ResultBlockRendererBase)
export default ResultBlockRenderer
