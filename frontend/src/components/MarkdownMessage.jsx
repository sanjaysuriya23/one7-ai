import { createContext, memo, useContext, useState } from 'react'
import { Check, Copy, Eye } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import SyntaxHighlighter from 'react-syntax-highlighter/dist/esm/prism-light'
import bash from 'react-syntax-highlighter/dist/esm/languages/prism/bash'
import c from 'react-syntax-highlighter/dist/esm/languages/prism/c'
import cpp from 'react-syntax-highlighter/dist/esm/languages/prism/cpp'
import csharp from 'react-syntax-highlighter/dist/esm/languages/prism/csharp'
import css from 'react-syntax-highlighter/dist/esm/languages/prism/css'
import java from 'react-syntax-highlighter/dist/esm/languages/prism/java'
import javascript from 'react-syntax-highlighter/dist/esm/languages/prism/javascript'
import json from 'react-syntax-highlighter/dist/esm/languages/prism/json'
import jsx from 'react-syntax-highlighter/dist/esm/languages/prism/jsx'
import markdown from 'react-syntax-highlighter/dist/esm/languages/prism/markdown'
import markup from 'react-syntax-highlighter/dist/esm/languages/prism/markup'
import python from 'react-syntax-highlighter/dist/esm/languages/prism/python'
import sql from 'react-syntax-highlighter/dist/esm/languages/prism/sql'
import tsx from 'react-syntax-highlighter/dist/esm/languages/prism/tsx'
import typescript from 'react-syntax-highlighter/dist/esm/languages/prism/typescript'
import vscDarkPlus from 'react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus'

const REGISTERED_LANGUAGES = [
  ['javascript', javascript],
  ['jsx', jsx],
  ['typescript', typescript],
  ['tsx', tsx],
  ['python', python],
  ['java', java],
  ['c', c],
  ['cpp', cpp],
  ['csharp', csharp],
  ['css', css],
  ['markup', markup],
  ['json', json],
  ['bash', bash],
  ['sql', sql],
  ['markdown', markdown],
]

for (const [name, definition] of REGISTERED_LANGUAGES) {
  SyntaxHighlighter.registerLanguage(name, definition)
}

const SUPPORTED_LANGUAGES = new Set(REGISTERED_LANGUAGES.map(([name]) => name))

const LANGUAGE_ALIASES = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  py: 'python',
  'c++': 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  cs: 'csharp',
  'c#': 'csharp',
  html: 'markup',
  xml: 'markup',
  svg: 'markup',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  md: 'markdown',
}

function resolveLanguage(language) {
  const normalized = (language || '').trim().toLowerCase()
  const mapped = LANGUAGE_ALIASES[normalized] || normalized
  return SUPPORTED_LANGUAGES.has(mapped) ? mapped : 'text'
}

const codeBlockTheme = {
  ...vscDarkPlus,
  'pre[class*="language-"]': {
    ...(vscDarkPlus['pre[class*="language-"]'] || {}),
    background: '#171717',
    margin: 0,
  },
  'code[class*="language-"]': {
    ...(vscDarkPlus['code[class*="language-"]'] || {}),
    background: 'transparent',
  },
}

const PreviewCodeContext = createContext(null)

const PREVIEWABLE_LANGUAGES = new Set(['html', 'htm', 'svg'])

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false)
  const onPreviewCode = useContext(PreviewCodeContext)
  const normalizedLang = String(language || '').trim().toLowerCase()
  const canPreview = Boolean(onPreviewCode) && PREVIEWABLE_LANGUAGES.has(normalizedLang)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  return (
    <div className="my-3.5 w-full max-w-full overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[#171717]">
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#212121] px-4 py-2">
        <span className="font-mono text-[11px] font-medium tracking-wide text-[#ECECEC]/75 lowercase">
          {language || 'text'}
        </span>

        <div className="flex items-center gap-1">
          {canPreview && (
            <button
              type="button"
              onClick={() => onPreviewCode(normalizedLang, code)}
              aria-label="Preview code live"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-[#ECECEC]/80 transition hover:bg-white/[0.1] hover:text-white active:scale-[0.97]"
            >
              <Eye className="h-3 w-3" />
              <span>Preview</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy code"
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-[#ECECEC]/75 transition hover:bg-white/[0.1] hover:text-white active:scale-[0.97]"
          >
            {copied ? (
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
        </div>
      </div>

      <div className="max-w-full overflow-x-auto">
        <SyntaxHighlighter
          language={resolveLanguage(language)}
          style={codeBlockTheme}
          PreTag="div"
          customStyle={{
            margin: 0,
            padding: '0.95rem 1rem',
            background: '#171717',
            fontSize: '0.8125rem',
            lineHeight: '1.6',
          }}
          codeTagProps={{
            style: {
              fontFamily:
                'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
            },
          }}
        >
          {code}
        </SyntaxHighlighter>
      </div>
    </div>
  )
}

const markdownComponents = {
  pre({ children }) {
    return <>{children}</>
  },
  code({ className, children, ...props }) {
    const raw = String(children ?? '')
    const match = /language-([\w+#-]+)/i.exec(className || '')
    const isBlock = Boolean(match) || raw.includes('\n')

    if (isBlock) {
      return (
        <CodeBlock
          language={match ? match[1] : 'text'}
          code={raw.replace(/\n$/, '')}
        />
      )
    }

    return (
      <code
        {...props}
        className="rounded-md bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[0.84em] text-[var(--text-primary)]"
      >
        {children}
      </code>
    )
  },
  h1({ children }) {
    return (
      <h1 className="mt-5 mb-2 text-lg font-semibold tracking-tight text-[var(--text-primary)] first:mt-0">
        {children}
      </h1>
    )
  },
  h2({ children }) {
    return (
      <h2 className="mt-5 mb-2 border-b border-[var(--border-hairline)] pb-1.5 text-base font-semibold tracking-tight text-[var(--text-primary)] first:mt-0">
        {children}
      </h2>
    )
  },
  h3({ children }) {
    return (
      <h3 className="mt-4 mb-1.5 text-[15px] font-semibold tracking-tight text-[var(--text-primary)] first:mt-0">
        {children}
      </h3>
    )
  },
  h4({ children }) {
    return (
      <h4 className="mt-3 mb-1 text-sm font-medium text-[var(--text-primary)] first:mt-0">
        {children}
      </h4>
    )
  },
  p({ children }) {
    return (
      <p className="my-2.5 leading-[1.6] text-[var(--text-primary)] first:mt-0 last:mb-0">
        {children}
      </p>
    )
  },
  ul({ children }) {
    return (
      <ul className="my-2.5 list-disc space-y-1.5 pl-5 text-[var(--text-primary)] marker:text-[var(--text-muted)] first:mt-0 last:mb-0">
        {children}
      </ul>
    )
  },
  ol({ children }) {
    return (
      <ol className="my-2.5 list-decimal space-y-1.5 pl-5 text-[var(--text-primary)] marker:text-[var(--text-muted)] first:mt-0 last:mb-0">
        {children}
      </ol>
    )
  },
  li({ children }) {
    return <li className="pl-0.5 leading-[1.6]">{children}</li>
  },
  blockquote({ children }) {
    return (
      <blockquote className="my-3.5 rounded-r-lg border-l-2 border-[var(--border-strong)] bg-[var(--bg-surface)] py-2 pr-3.5 pl-4 text-[var(--text-muted)] italic first:mt-0 last:mb-0">
        {children}
      </blockquote>
    )
  },
  a({ href, children }) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-2 transition hover:decoration-[var(--text-primary)]"
      >
        {children}
      </a>
    )
  },
  strong({ children }) {
    return <strong className="font-semibold text-[var(--text-primary)]">{children}</strong>
  },
  em({ children }) {
    return <em className="italic text-[var(--text-primary)]">{children}</em>
  },
  hr() {
    return <hr className="my-5 border-[var(--border-hairline)]" />
  },
  table({ children }) {
    return (
      <div className="my-3.5 w-full max-w-full overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] first:mt-0 last:mb-0">
        <table className="w-full border-collapse text-left text-xs sm:text-[13px]">
          {children}
        </table>
      </div>
    )
  },
  thead({ children }) {
    return (
      <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
        {children}
      </thead>
    )
  },
  tbody({ children }) {
    return <tbody className="divide-y divide-[var(--border-hairline)]">{children}</tbody>
  },
  tr({ children }) {
    return <tr className="transition-colors hover:bg-[var(--bg-hover)]">{children}</tr>
  },
  th({ children }) {
    return (
      <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap text-[var(--text-primary)]">
        {children}
      </th>
    )
  },
  td({ children }) {
    return <td className="px-3.5 py-2.5 align-top text-[var(--text-primary)]">{children}</td>
  },
  input({ type, checked, ...props }) {
    if (type === 'checkbox') {
      return (
        <input
          type="checkbox"
          checked={Boolean(checked)}
          readOnly
          className="mr-2 translate-y-px accent-[var(--text-primary)]"
        />
      )
    }
    return <input type={type} {...props} />
  },
}

const remarkPlugins = [remarkGfm, remarkMath]
const rehypePlugins = [[rehypeKatex, { strict: false, throwOnError: false }]]

function convertMathInTextSegment(segment) {
  if (!segment) return segment

  // Convert display math \[ ... \] -> \n$$\n...\n$$\n
  let out = segment.replace(/\\\[([\s\S]*?)\\\]/g, (_match, inner) => {
    const trimmed = inner.trim()
    return trimmed ? `\n$$\n${trimmed}\n$$\n` : ''
  })

  // Convert inline math \( ... \) -> $...$
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, (_match, inner) => {
    const trimmed = inner.trim()
    return trimmed ? `$${trimmed}$` : ''
  })

  // Ensure mid-sentence single-line $$...$$ renders cleanly as inline math
  out = out
    .split('\n')
    .map((line) => {
      if (!line.includes('$$')) return line
      const trimmedLine = line.trim()
      // Leave standalone display-math lines untouched
      if (trimmedLine === '$$' || /^\$\$[^$]+\$\$$/.test(trimmedLine)) {
        return line
      }
      return line.replace(/\$\$([^$\n]+?)\$\$/g, (_m, expr) => {
        const cleanExpr = expr.trim()
        return cleanExpr ? `$${cleanExpr}$` : ''
      })
    })
    .join('\n')

  return out
}

function normalizeMathDelimiters(text) {
  if (!text || (!text.includes('\\[') && !text.includes('\\(') && !text.includes('$$'))) {
    return text
  }

  // Split out fenced code blocks (``` or ~~~) and inline code spans so they are never modified
  const codePattern = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)/g
  return text
    .split(codePattern)
    .map((part, idx) => (idx % 2 === 1 ? part : convertMathInTextSegment(part)))
    .join('')
}

function stripToolCalls(text, streaming) {
  if (!text) return ''
  let cleaned = text.replace(/<tool_call\b[^>]*>[\s\S]*?<\/tool_call>/gi, '')
  if (streaming) {
    cleaned = cleaned.replace(/<tool_call\b[\s\S]*$/i, '')
  }
  return cleaned.trimStart()
}

function MarkdownMessageBase({ content, streaming, onPreviewCode }) {
  const sanitizedContent = normalizeMathDelimiters(stripToolCalls(content, streaming))

  return (
    <PreviewCodeContext.Provider value={onPreviewCode || null}>
      <div className="min-w-0 max-w-full break-words [overflow-wrap:anywhere] text-[15px] leading-[1.6] text-[var(--text-primary)]">
        {sanitizedContent ? (
          <ReactMarkdown
            remarkPlugins={remarkPlugins}
            rehypePlugins={rehypePlugins}
            components={markdownComponents}
          >
            {sanitizedContent}
          </ReactMarkdown>
        ) : streaming ? (
          <span
            aria-label="Thinking"
            className="inline-flex items-center gap-1.5 py-2"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--text-primary)] animate-pulse" />
          </span>
        ) : null}

        {streaming && sanitizedContent && (
          <span
            aria-label="Streaming"
            className="mt-1 inline-block h-4 w-1.5 rounded-full bg-[var(--text-primary)] align-middle animate-cursor-blink"
          />
        )}
      </div>
    </PreviewCodeContext.Provider>
  )
}

const MarkdownMessage = memo(MarkdownMessageBase)
export default MarkdownMessage
