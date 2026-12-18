export interface BrowserSpeechResult {
  isFinal?: boolean
  0?: { transcript?: string }
}

export interface BrowserRecognition {
  continuous: boolean
  interimResults: boolean
  lang: string
  maxAlternatives: number
  onresult: ((event: { resultIndex: number; results: ArrayLike<BrowserSpeechResult> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type RecognitionCtor = new () => BrowserRecognition

/**
 * Returns the browser speech recognizer when the browser has one.
 * Chrome, Edge and Safari use it for fast, live recognition.
 */
export function createSpeechRecognition(): BrowserRecognition | null {
  if (typeof window === 'undefined') return null
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionCtor
    webkitSpeechRecognition?: RecognitionCtor
  }
  const Ctor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition
  if (!Ctor) return null
  try {
    return new Ctor()
  } catch {
    return null
  }
}
