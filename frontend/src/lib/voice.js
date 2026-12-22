export function isMediaRecorderSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof window.MediaRecorder !== 'undefined'
  )
}

export function getPreferredAudioMimeType() {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return ''
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
  ]
  for (const type of candidates) {
    try {
      if (window.MediaRecorder.isTypeSupported?.(type)) {
        return type
      }
    } catch {
      // Ignore probe error
    }
  }
  return ''
}

export function getAudioFileExtension(mimeType = '') {
  const lower = String(mimeType || '').toLowerCase()
  if (lower.includes('ogg')) return 'ogg'
  if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('aac')) return 'm4a'
  if (lower.includes('wav')) return 'wav'
  return 'webm'
}

export function getMicrophoneErrorMessage(error) {
  const name = error?.name || ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone permission denied. Please allow mic access in your device settings and try again.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was detected on this device.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Microphone is busy in another app. Close it and try again.'
  }
  if (name === 'SecurityError') {
    return 'Microphone requires a secure context (HTTPS).'
  }
  return 'Unable to start microphone recording. Please try again.'
}

export function isSpeechSynthesisSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  )
}

export function getSpeechErrorMessage(code) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied. Please allow mic access and try again.'
    case 'audio-capture':
      return 'No microphone was detected on this device.'
    case 'no-speech':
      return 'No speech detected. Tap the mic and try again.'
    case 'network':
      return 'Speech recognition network error. Please check your connection.'
    case 'aborted':
      return ''
    default:
      return 'Voice input stopped unexpectedly. Please try again.'
  }
}

export function markdownToSpeechText(rawText) {
  if (!rawText) return ''
  return String(rawText)
    // Strip stray tool_call XML blocks
    .replace(/<tool_call\b[^>]*>[\s\S]*?<\/tool_call>/gi, '')
    // Replace fenced code blocks with a concise spoken cue
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    // Strip inline code backticks
    .replace(/`([^`]+)`/g, '$1')
    // Convert markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Strip images
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    // Strip headings, bold/italic, strikethrough, blockquotes, list markers
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function stopSpeaking() {
  if (!isSpeechSynthesisSupported()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // Ignore speech synthesis cancellation errors
  }
}

export function speakText(rawText, { onStart, onEnd, onError } = {}) {
  if (!isSpeechSynthesisSupported()) {
    onError?.('Text-to-speech is not supported on this browser.')
    return false
  }

  const cleaned = markdownToSpeechText(rawText)
  if (!cleaned) {
    onEnd?.()
    return false
  }

  stopSpeaking()

  const utterance = new window.SpeechSynthesisUtterance(cleaned)
  utterance.rate = 1.02
  utterance.pitch = 1.0

  // Prefer a clean English voice if available
  try {
    const voices = window.speechSynthesis.getVoices?.() || []
    const preferred =
      voices.find((v) => /en[-_]US/i.test(v.lang) && /natural|google|samantha|aria/i.test(v.name)) ||
      voices.find((v) => /^en[-_]/i.test(v.lang))
    if (preferred) {
      utterance.voice = preferred
    }
  } catch {
    // Ignore voice selection errors
  }

  utterance.onstart = () => onStart?.()
  utterance.onend = () => onEnd?.()
  utterance.onerror = (event) => {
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
