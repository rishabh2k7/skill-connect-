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

/** Speaks the text and resolves when speech ends (or after a short timeout). */
export function speakAsync(text: string, timeoutMs = 4500): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve()
  }
  const synthesis = window.speechSynthesis
  synthesis.cancel()

  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      resolve()
    }
    const timer = window.setTimeout(finish, timeoutMs)
    try {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = 'en-IN'
      utterance.rate = 1
      utterance.pitch = 1
      utterance.onend = finish
      utterance.onerror = finish
      synthesis.speak(utterance)
    } catch {
      finish()
    }
  })
}
