export interface SpeechAlternative {
  transcript: string
  confidence: number
}

export interface SpeechResult {
  isFinal: boolean
  length: number
  [index: number]: SpeechAlternative
}

export interface SpeechResultList {
  length: number
  [index: number]: SpeechResult
}

export interface SpeechEvent {
  resultIndex: number
  results: SpeechResultList
}

export interface SpeechErrorEvent {
  error: string
  message?: string
}

export interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onstart: (() => void) | null
  onend: (() => void) | null
  onresult: ((event: SpeechEvent) => void) | null
  onerror: ((event: SpeechErrorEvent) => void) | null
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

export function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const scope = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null
}

export function speak(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const synthesis = window.speechSynthesis
  synthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-IN'
  utterance.rate = 1
  utterance.pitch = 1
  synthesis.speak(utterance)
}
