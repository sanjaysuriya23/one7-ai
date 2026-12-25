import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { Share } from '@capacitor/share'
import { TextToSpeech } from '@capacitor-community/text-to-speech'

const MAX_TTS_CHUNK_CHARS = 3500
const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/

let speakGeneration = 0

function isNative() {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

function hasNativePlugin(name) {
  try {
    return isNative() && Capacitor.isPluginAvailable(name)
  } catch {
    return false
  }
}

export function isSpeechSupported() {
  if (hasNativePlugin('TextToSpeech')) return true
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  )
}

export function markdownToSpeechText(rawText) {
  if (!rawText) return ''
  return String(rawText)
    // Strip stray tool_call XML blocks
    .replace(/<tool_call\b[^>]*>[\s\S]*?<\/tool_call>/gi, '')
    // Replace fenced code blocks with a concise spoken cue
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/~~~[\s\S]*?~~~/g, ' Code snippet omitted. ')
    // Strip inline code backticks
    .replace(/`([^`]+)`/g, '$1')
    // Convert markdown images & links to readable label only
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove raw URLs so TTS does not spell out query strings
    .replace(/https?:\/\/[^\s)]+/gi, '')
    // Strip LaTeX delimiters while keeping inner expressions readable
    .replace(/\\\[([\s\S]*?)\\\]/g, ' $1 ')
    .replace(/\\\(([\s\S]*?)\\\)/g, ' $1 ')
    .replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ')
    .replace(/\$([^$\n]+?)\$/g, '$1')
    // Strip markdown headings, blockquotes, lists, emphasis, tables
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function detectSpeechLang(text) {
  return TAMIL_SCRIPT_RE.test(String(text || '')) ? 'ta-IN' : 'en-IN'
}

export function chunkSpeechText(text, maxLen = MAX_TTS_CHUNK_CHARS) {
  const clean = String(text || '').trim()
  if (!clean) return []
  if (clean.length <= maxLen) return [clean]

  const chunks = []
  let remaining = clean
  while (remaining.length > maxLen) {
    const windowSlice = remaining.slice(0, maxLen)
    let splitIdx = Math.max(
      windowSlice.lastIndexOf('. '),
      windowSlice.lastIndexOf('! '),
      windowSlice.lastIndexOf('? '),
      windowSlice.lastIndexOf('। '),
      windowSlice.lastIndexOf('\n'),
    )
    if (splitIdx < Math.floor(maxLen * 0.4)) {
      splitIdx = windowSlice.lastIndexOf(' ')
    }
    if (splitIdx <= 0) {
      splitIdx = maxLen - 1
    }
    const piece = remaining.slice(0, splitIdx + 1).trim()
    if (piece) chunks.push(piece)
    remaining = remaining.slice(splitIdx + 1).trim()
  }
  if (remaining) chunks.push(remaining)
  return chunks
}

function stopWebSynthesis() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // Ignore cancel errors
  }
}

export async function stopSpeaking() {
  speakGeneration += 1
  stopWebSynthesis()
  if (hasNativePlugin('TextToSpeech')) {
    try {
      await TextToSpeech.stop()
    } catch {
      // Ignore native TTS stop errors when idle
    }
  }
}

export function speakText(
  rawText,
  { lang, rate = 1.0, onStart, onEnd, onError } = {},
) {
  const cleaned = markdownToSpeechText(rawText)
  if (!cleaned) {
    onEnd?.()
    return false
  }

  const targetLang = lang || detectSpeechLang(cleaned)
  const myGen = ++speakGeneration
  stopWebSynthesis()

  if (hasNativePlugin('TextToSpeech')) {
    const chunks = chunkSpeechText(cleaned, MAX_TTS_CHUNK_CHARS)
    ;(async () => {
      try {
        await TextToSpeech.stop().catch(() => {})
        if (myGen !== speakGeneration) return
        onStart?.()

        let resolvedLang = targetLang
        for (const chunk of chunks) {
          if (myGen !== speakGeneration) return
          try {
            await TextToSpeech.speak({
              text: chunk,
              lang: resolvedLang,
              rate,
              pitch: 1.0,
              volume: 1.0,
              queueStrategy: 0,
            })
          } catch {
            if (myGen !== speakGeneration) return
            if (resolvedLang === 'en-IN') {
              resolvedLang = 'en-US'
              await TextToSpeech.speak({
                text: chunk,
                lang: resolvedLang,
                rate,
                pitch: 1.0,
                volume: 1.0,
                queueStrategy: 0,
              })
            } else {
              throw new Error('Native TTS playback failed.')
            }
          }
        }
        if (myGen === speakGeneration) {
          onEnd?.()
        }
      } catch {
        if (myGen === speakGeneration) {
          onError?.('Unable to play voice reply on this device.')
        }
      }
    })()
    return true
  }

  // Web SpeechSynthesis fallback
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof window.SpeechSynthesisUtterance === 'undefined'
  ) {
    onError?.('Text-to-speech is not supported on this browser.')
    return false
  }

  const utterance = new window.SpeechSynthesisUtterance(cleaned)
  utterance.lang = targetLang
  utterance.rate = rate
  utterance.pitch = 1.0

  try {
    const voices = window.speechSynthesis.getVoices?.() || []
    const preferred =
      voices.find((v) => v.lang?.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find(
        (v) =>
          targetLang.startsWith('en') &&
          /en[-_]US/i.test(v.lang) &&
          /natural|google|samantha|aria/i.test(v.name),
      ) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith(targetLang.slice(0, 2)))
    if (preferred) {
      utterance.voice = preferred
    }
  } catch {
    // Ignore voice selection errors
  }

  utterance.onstart = () => {
    if (myGen === speakGeneration) onStart?.()
  }
  utterance.onend = () => {
    if (myGen === speakGeneration) onEnd?.()
  }
  utterance.onerror = (event) => {
    if (myGen !== speakGeneration) return
    if (event?.error === 'canceled' || event?.error === 'interrupted') {
      onEnd?.()
      return
    }
    onError?.('Unable to play voice reply.')
  }

  try {
    window.speechSynthesis.speak(utterance)
    return true
  } catch {
    onError?.('Unable to play voice reply.')
    return false
  }
}

function isShareCanceledError(err) {
  const msg = String(err?.message || err || '').toLowerCase()
  return msg.includes('cancel') || msg.includes('abort')
}

export async function shareMessageText(title = 'ONE7 AI', text = '') {
  const content = String(text || '').trim()
  if (!content) return { shared: false, method: 'none' }

  if (hasNativePlugin('Share')) {
    try {
      await Share.share({
        title: title || 'ONE7 AI',
        text: content,
        dialogTitle: 'Share response',
      })
      return { shared: true, method: 'native' }
    } catch (err) {
      if (isShareCanceledError(err)) {
        return { shared: false, method: 'canceled' }
      }
      // Fall through to clipboard fallback
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: title || 'ONE7 AI', text: content })
      return { shared: true, method: 'web-share' }
    } catch (err) {
      if (isShareCanceledError(err)) {
        return { shared: false, method: 'canceled' }
      }
    }
  }

  try {
    await navigator.clipboard.writeText(content)
    return { shared: true, method: 'clipboard' }
  } catch {
    return { shared: false, method: 'failed' }
  }
}

export async function exportConversationFile(
  filename,
  content,
  mimeType = 'text/markdown;charset=utf-8',
) {
  const safeFilename = String(filename || 'one7-chat.md').replace(
    /[^a-zA-Z0-9._-]/g,
    '-',
  )
  const textContent = String(content || '')

  if (hasNativePlugin('Filesystem') && hasNativePlugin('Share')) {
    try {
      const writeResult = await Filesystem.writeFile({
        path: safeFilename,
        data: textContent,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      })
      const uri =
        writeResult?.uri ||
        (
          await Filesystem.getUri({
            directory: Directory.Cache,
            path: safeFilename,
          })
        )?.uri
      if (uri) {
        await Share.share({
          title: safeFilename,
          files: [uri],
          dialogTitle: 'Export conversation',
        })
        return { exported: true, method: 'native-file' }
      }
    } catch (err) {
      if (isShareCanceledError(err)) {
        return { exported: false, method: 'canceled' }
      }
      // Fallback to text share sheet if file sharing throws on a device
      try {
        await Share.share({
          title: safeFilename,
          text: textContent,
          dialogTitle: 'Export conversation',
        })
        return { exported: true, method: 'native-text' }
      } catch {
        return { exported: false, method: 'failed' }
      }
    }
  }

  // Desktop / Web Blob download fallback
  try {
    const blob = new Blob([textContent], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = safeFilename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return { exported: true, method: 'download' }
  } catch {
    return { exported: false, method: 'failed' }
  }
}

export function hapticLight() {
  if (!hasNativePlugin('Haptics')) return
  try {
    void Haptics.impact({ style: ImpactStyle.Light })
  } catch {
    // Silent no-op
  }
}

export function hapticMedium() {
  if (!hasNativePlugin('Haptics')) return
  try {
    void Haptics.impact({ style: ImpactStyle.Medium })
  } catch {
    // Silent no-op
  }
}

export function hapticSuccess() {
  if (!hasNativePlugin('Haptics')) return
  try {
    void Haptics.notification({ type: NotificationType.Success })
  } catch {
    // Silent no-op
  }
}

export function hapticWarning() {
  if (!hasNativePlugin('Haptics')) return
  try {
    void Haptics.notification({ type: NotificationType.Warning })
  } catch {
    // Silent no-op
  }
}
