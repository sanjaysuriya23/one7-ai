import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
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
    background: '#090909',
    margin: 0,
  },
  'code[class*="language-"]': {
    ...(vscDarkPlus['code[class*="language-"]'] || {}),
    background: 'transparent',
  },
}

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false)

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
    <div className="my-3 w-full max-w-full overflow-hidden rounded-xl border border-white/[0.1] bg-[#090909] shadow-[0_10px_28px_-16px_rgba(0,0,0,0.9)]">
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#121212]/95 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-red-500/80" />
          <span className="font-mono text-[11px] font-medium tracking-wide text-zinc-300 lowercase">
            {language || 'text'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code"
          className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-red-500/40 hover:bg-red-600/15 hover:text-white active:scale-[0.97]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-400">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <div className="max-w-full overflow-x-auto">
        <SyntaxHighlighter
          language={resolveLanguage(language)}
          style={codeBlockTheme}
          PreTag="div"
          customStyle={{
            margin: 0,
            padding: '0.9rem 1rem',
            background: '#090909',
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
        className="rounded-md border border-white/[0.09] bg-white/[0.06] px-1.5 py-0.5 font-mono text-[0.82em] text-red-200"
      >
        {children}
      </code>
    )
  },
  h1({ children }) {
    return (
      <h1 className="mt-4 mb-2 text-lg font-semibold tracking-tight text-white first:mt-0">
        {children}
      </h1>
    )
  },
  h2({ children }) {
    return (
      <h2 className="mt-4 mb-2 border-b border-red-500/20 pb-1 text-base font-semibold tracking-tight text-white first:mt-0">
        {children}
      </h2>
    )
  },
  h3({ children }) {
    return (
      <h3 className="mt-3 mb-1.5 text-sm font-semibold tracking-tight text-zinc-100 first:mt-0">
        {children}
      </h3>
    )
  },
  h4({ children }) {
    return (
      <h4 className="mt-3 mb-1 text-sm font-medium text-zinc-200 first:mt-0">
        {children}
      </h4>
    )
  },
  p({ children }) {
    return (
      <p className="my-2.5 leading-relaxed text-zinc-200 first:mt-0 last:mb-0">
        {children}
      </p>
    )
  },
  ul({ children }) {
    return (
      <ul className="my-2.5 list-disc space-y-1 pl-5 text-zinc-200 marker:text-red-500/80 first:mt-0 last:mb-0">
        {children}
      </ul>
    )
  },
  ol({ children }) {
    return (
      <ol className="my-2.5 list-decimal space-y-1 pl-5 text-zinc-200 marker:text-red-400 first:mt-0 last:mb-0">
        {children}
      </ol>
    )
  },
  li({ children }) {
    return <li className="leading-relaxed pl-0.5">{children}</li>
  },
  blockquote({ children }) {
    return (
      <blockquote className="my-3 rounded-r-lg border-l-2 border-red-500/75 bg-red-950/20 py-2 pr-3 pl-3.5 text-zinc-300 italic first:mt-0 last:mb-0">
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
        className="text-red-400 underline decoration-red-500/40 underline-offset-2 transition hover:text-red-300 hover:decoration-red-400"
      >
        {children}
      </a>
    )
  },
  strong({ children }) {
    return <strong className="font-semibold text-white">{children}</strong>
  },
  em({ children }) {
    return <em className="italic text-zinc-200">{children}</em>
  },
  hr() {
    return <hr className="my-4 border-white/[0.09]" />
  },
  table({ children }) {
    return (
      <div className="my-3 w-full max-w-full overflow-x-auto rounded-xl border border-white/[0.09] bg-[#090909]/85 first:mt-0 last:mb-0">
        <table className="w-full border-collapse text-left text-xs sm:text-[13px]">
          {children}
        </table>
      </div>
    )
  },
  thead({ children }) {
    return (
      <thead className="border-b border-red-500/20 bg-red-950/20 text-zinc-100">
        {children}
      </thead>
    )
  },
  tbody({ children }) {
    return <tbody className="divide-y divide-white/[0.06]">{children}</tbody>
  },
  tr({ children }) {
    return <tr className="transition-colors hover:bg-white/[0.03]">{children}</tr>
  },
  th({ children }) {
    return (
      <th className="px-3.5 py-2 font-semibold whitespace-nowrap text-zinc-100">
        {children}
      </th>
    )
  },
  td({ children }) {
    return <td className="px-3.5 py-2 align-top text-zinc-300">{children}</td>
  },
  input({ type, checked, ...props }) {
    if (type === 'checkbox') {
      return (
        <input
          type="checkbox"
          checked={Boolean(checked)}
          readOnly
          className="mr-2 translate-y-px accent-red-500"
        />
      )
    }
    return <input type={type} {...props} />
  },
}

const remarkPlugins = [remarkGfm]

function stripToolCalls(text, streaming) {
  if (!text) return ''
  let cleaned = text.replace(/<tool_call\b[^>]*>[\s\S]*?<\/tool_call>/gi, '')
  if (streaming) {
    cleaned = cleaned.replace(/<tool_call\b[\s\S]*$/i, '')
  }
  return cleaned.trimStart()
}

export default function MarkdownMessage({ content, streaming }) {
  const sanitizedContent = stripToolCalls(content, streaming)

  return (
    <div className="min-w-0 max-w-full break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-zinc-200">
      {sanitizedContent ? (
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          components={markdownComponents}
        >
          {sanitizedContent}
        </ReactMarkdown>
      ) : null}

      {streaming && (
        <span
          aria-label="Streaming"
          className={`inline-block h-4 w-1.5 rounded-xs bg-red-500 align-middle animate-cursor-blink ${
            sanitizedContent ? 'mt-1.5' : 'my-0.5'
          }`}
        />
      )}
    </div>
  )
}
