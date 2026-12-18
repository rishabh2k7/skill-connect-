import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { listWorkers, saveJob, searchJobs, unsaveJob } from '../data/repository'
import type { SearchFilters } from '../lib/search'
import { writeFilters } from '../lib/search'
import { useAuth } from '../lib/auth-context'
import { useTheme } from '../lib/theme-context'
import {
  planLocalCommand,
  saveAssistantJobDraft,
  type AssistantAction,
} from '../lib/assistant'
import { askSiteAgent } from '../lib/aiAgent'
import { speakAsync } from '../lib/speech'
import { errorMessage } from '../lib/ui'
import {
  createSpeechRecognition,
  type BrowserRecognition,
} from '../lib/browserSpeech'
type VoiceModule = typeof import('../lib/voice')

let voiceModulePromise: Promise<VoiceModule> | null = null

function loadVoiceModule(): Promise<VoiceModule> {
  if (!voiceModulePromise) {
    voiceModulePromise = import('../lib/voice').catch((error) => {
      // Do not cache a failed load; the next tap can try again.
      voiceModulePromise = null
      throw error
    })
  }
  return voiceModulePromise
}

const BASE_FILTERS: SearchFilters = {
  q: '',
  category: '',
  location: '',
  arrangement: '',
  employment: '',
  experience: '',
  sort: 'relevance',
  page: 1,
}

const RECORD_MAX_MS = 7000
const LISTEN_TIMEOUT_MS = 10000
const LOOP_PAUSE_MS = 350
const REPLY_PAUSE_MS = 1700

type BrowserOutcome = { text: string } | { error: string }

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function micErrorMessage(error: unknown): string | null {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return 'Mic is blocked. Allow microphone access in your browser, then tap the mic again.'
    }
    if (error.name === 'NotFoundError') return 'No microphone was found.'
    if (error.name === 'NotReadableError') {
      return 'The microphone stopped or is busy in another app. Tap the mic to try again.'
    }
    if (error.name === 'TimeoutError') {
      return 'No answer from the mic prompt. Tap the mic and choose Allow.'
    }
    if (error.name === 'AbortError') return null
  }
  return null
}

function filtersWith(overrides: Partial<SearchFilters>): SearchFilters {
  return { ...BASE_FILTERS, ...overrides }
}

/** Runs one browser speech recognition attempt and resolves with the text or an error code. */
function recognizeOnce(
  onInterim: (text: string) => void,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<BrowserOutcome> {
  return new Promise((resolve) => {
    const recognition: BrowserRecognition | null = createSpeechRecognition()
    if (!recognition) {
      resolve({ error: 'unavailable' })
      return
    }

    let settled = false
    let timer = 0
    let bestInterim = ''

    const finish = (outcome: BrowserOutcome) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      resolve(outcome)
    }

    const onAbort = () => {
      try {
        recognition.abort()
      } catch {
        // The recognizer can already be closed.
      }
      finish({ error: 'aborted' })
    }

    recognition.continuous = false
    recognition.interimResults = true
    recognition.lang = 'en-IN'
    recognition.maxAlternatives = 1

    recognition.onresult = (event) => {
      let finalText = ''
      let interimText = ''
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index]
        const text = result?.[0]?.transcript ?? ''
        if (result?.isFinal) finalText += text
        else interimText += text
      }
      if (interimText.trim()) {
        bestInterim = interimText.trim()
        onInterim(bestInterim)
      }
      if (finalText.trim()) {
        const text = finalText.trim()
        try {
          recognition.stop()
        } catch {
          // The recognizer can already be closed.
        }
        finish({ text })
      }
    }

    recognition.onerror = (event) => {
      finish({ error: event.error || 'unknown' })
    }

    recognition.onend = () => {
      // Some browsers end with only an interim result. Keep the words the user said.
      finish(bestInterim ? { text: bestInterim } : { error: 'no-speech' })
    }

    signal.addEventListener('abort', onAbort, { once: true })
    if (signal.aborted) {
      finish({ error: 'aborted' })
      return
    }

    timer = window.setTimeout(() => {
      if (bestInterim) {
        finish({ text: bestInterim })
        try {
          recognition.abort()
        } catch {
          // The recognizer can already be closed.
        }
        return
      }
      try {
        recognition.abort()
      } catch {
        // The recognizer can already be closed.
      }
      finish({ error: 'timeout' })
    }, timeoutMs)

    try {
      recognition.start()
    } catch (error) {
      const name = error instanceof DOMException ? error.name : ''
      finish({
        error:
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'not-allowed'
            : 'start-failed',
      })
    }
  })
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6" />
    </svg>
  )
}

export function SiteAssistant() {
  const navigate = useNavigate()
  const location = useLocation()
  const { configured, user, profile, signOut } = useAuth()
  const { setTheme } = useTheme()

  const [active, setActive] = useState(false)
  const [listening, setListening] = useState(false)
  const [status, setStatus] = useState('')

  const activeRef = useRef(false)
  const busyRef = useRef(false)
  const loopingRef = useRef(false)
  const modelLoadedRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const speechAbortRef = useRef<AbortController | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const statusRef = useRef<number | null>(null)
  const executeRef = useRef<(text: string) => Promise<void>>(async () => {})

  const pathnameRef = useRef(location.pathname)
  pathnameRef.current = location.pathname
  const signedInRef = useRef(Boolean(user))
  signedInRef.current = Boolean(user)
  const roleRef = useRef('guest')
  roleRef.current =
    profile?.role === 'employer'
      ? 'employer'
      : profile?.role === 'worker'
        ? 'worker'
        : 'guest'

  const showStatus = useCallback((text: string, ms = 4000) => {
    if (statusRef.current) window.clearTimeout(statusRef.current)
    setStatus(text)
    if (ms > 0) {
      statusRef.current = window.setTimeout(() => setStatus(''), ms)
    }
  }, [])

  const stopMic = useCallback(
    (message = 'Mic mode off.', ms = 2500) => {
      activeRef.current = false
      setActive(false)
      setListening(false)

      speechAbortRef.current?.abort()
      speechAbortRef.current = null

      abortRef.current?.abort()
      abortRef.current = null

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }

      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
      if (message) showStatus(message, ms)
    },
    [showStatus],
  )

  async function toggleSaved(query: string, save: boolean): Promise<string> {
    if (!configured) return 'Connect Supabase first to save jobs.'
    if (!user) {
      navigate('/sign-in')
      return 'Sign in first. I opened the sign-in page.'
    }

    const result = await searchJobs(
      filtersWith({ q: query, sort: query ? 'relevance' : 'recent' }),
    )
    const job = result.jobs[0]
    if (!job) {
      return query ? `I could not find a job for “${query}”.` : 'There are no jobs to save.'
    }

    if (save) await saveJob(user.id, job.id)
    else await unsaveJob(user.id, job.id)
    return `${save ? 'Saved' : 'Removed'} “${job.title}”.`
  }

  async function runAction(action: AssistantAction): Promise<string | null> {
    switch (action.type) {
      case 'navigate':
        navigate(action.to)
        return null
      case 'back':
        navigate(-1)
        return null
      case 'scroll': {
        const step = window.innerHeight * 0.75
        const top =
          action.to === 'top'
            ? 0
            : action.to === 'bottom'
              ? document.documentElement.scrollHeight
              : action.to === 'up'
                ? Math.max(0, window.scrollY - step)
                : window.scrollY + step
        window.scrollTo({ top, behavior: 'smooth' })
        return null
      }
      case 'search_jobs':
        navigate(
          writeFilters(
            filtersWith({
              q: action.q ?? '',
              category: action.category ?? '',
              location: action.location ?? '',
              arrangement: action.arrangement ?? '',
              employment: action.employment ?? '',
              experience: action.experience ?? '',
              sort: action.sort ?? 'relevance',
            }),
          ),
        )
        return null
      case 'find_workers':
        navigate('/workers', {
          state: {
            assistantFilters: {
              keyword: action.keyword ?? '',
              skill: action.skill ?? '',
              location: action.location ?? '',
              availability: action.availability ?? '',
            },
          },
        })
        return null
      case 'open_job': {
        const result = await searchJobs(filtersWith({ q: action.query }))
        const job = result.jobs[0]
        if (!job) return `I could not find a job for “${action.query}”.`
        navigate(`/jobs/${job.id}`)
        return `Opened “${job.title}”.`
      }
      case 'open_worker': {
        const workers = await listWorkers({ keyword: action.query })
        const worker = workers[0]
        if (!worker) return `I could not find a profile for “${action.query}”.`
        navigate(`/workers/${worker.id}`)
        return `Opened ${worker.display_name ?? 'the profile'}.`
      }
      case 'set_theme':
        setTheme(action.theme)
        return null
      case 'save_job':
        return toggleSaved(action.query, true)
      case 'unsave_job':
        return toggleSaved(action.query, false)
      case 'sign_out':
        await signOut()
        navigate('/')
        return null
      case 'prefill_job':
        saveAssistantJobDraft(action.draft)
        navigate('/employer/jobs/new')
        return null
      default:
        return null
    }
  }

  async function runActions(actions: AssistantAction[]): Promise<string[]> {
    const notes: string[] = []
    for (const action of actions) {
      const note = await runAction(action)
      if (note) notes.push(note)
    }
    return notes
  }

  async function executeCommand(transcript: string) {
    if (busyRef.current) return
    busyRef.current = true

    try {
      showStatus(`Heard “${transcript}”.`, 0)
      let plan = planLocalCommand(transcript)

      if (!plan.matched) {
        showStatus(`Heard “${transcript}”. Asking the agent…`, 0)
        const result = await askSiteAgent(transcript, {
          pathname: pathnameRef.current,
          signedIn: signedInRef.current,
          role: roleRef.current,
        })
        if (result.plan) {
          plan = result.plan
        } else {
          const hint =
            'Try “find electrician jobs”, “go to jobs”, “show people in Kochi”, or “open reviews”.'
          showStatus(
            result.status === 'busy'
              ? `The AI agent is busy right now. ${hint}`
              : `The AI agent is offline right now. ${hint}`,
            7500,
          )
          return
        }
      }

      const notes = await runActions(plan.actions)
      const reply = [plan.reply, ...notes].filter(Boolean).join(' ').trim()
      if (reply) showStatus(reply, 5500)
    } catch (error) {
      showStatus(`I could not do that. ${errorMessage(error)}`, 6000)
    } finally {
      busyRef.current = false
    }
  }

  useEffect(() => {
    executeRef.current = executeCommand
  })

  /** Opens the microphone with auto gain, so quiet speech is still detected. */
  const ensureMicStream = useCallback(async (): Promise<boolean> => {
    const current = streamRef.current
    if (current?.getAudioTracks().some((track) => track.readyState === 'live')) {
      return true
    }
    streamRef.current = null

    if (!navigator.mediaDevices?.getUserMedia) {
      stopMic('Microphone access is not supported in this browser.', 8000)
      return false
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      if (!activeRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return false
      }
      if (!stream.getAudioTracks().length) {
        stream.getTracks().forEach((track) => track.stop())
        stopMic('No microphone was found.', 8000)
        return false
      }
      streamRef.current = stream
      return true
    } catch (error) {
      if (!activeRef.current) return false
      stopMic(
        micErrorMessage(error) ??
          'I could not open the microphone. Tap the mic and try again.',
        8000,
      )
      return false
    }
  }, [stopMic])

  const runBrowserLoop = useCallback(
    async (controller: AbortController): Promise<'fallback' | 'stopped'> => {
      let failures = 0
      let silent = 0

      while (activeRef.current && !controller.signal.aborted) {
        setListening(true)
        showStatus('Listening… speak now.', 0)

        const outcome = await recognizeOnce(
          (interim) => {
            if (activeRef.current && interim) {
              showStatus(`Listening… “${interim}”`, 0)
            }
          },
          LISTEN_TIMEOUT_MS,
          controller.signal,
        )

        if (!activeRef.current || controller.signal.aborted) return 'stopped'
        setListening(false)

        if ('text' in outcome) {
          failures = 0
          silent = 0
          await executeRef.current(outcome.text)
          if (!activeRef.current || controller.signal.aborted) return 'stopped'
          await delay(REPLY_PAUSE_MS)
          continue
        }

        switch (outcome.error) {
          case 'unavailable':
          case 'network':
          case 'language-not-supported':
          case 'start-failed':
            failures += 1
            if (failures >= 2) return 'fallback'
            await delay(LOOP_PAUSE_MS)
            break
          case 'not-allowed':
          case 'service-not-allowed':
            stopMic(
              'Mic is blocked. Allow microphone access in your browser, then tap the mic again.',
              8000,
            )
            return 'stopped'
          case 'audio-capture':
            stopMic('No microphone was found.', 8000)
            return 'stopped'
          case 'aborted':
            return 'stopped'
          case 'no-speech':
          case 'timeout':
          default:
            silent += 1
            // If the browser recognizer hears nothing again and again, use the mic model.
            if (silent >= 3) return 'fallback'
            await delay(LOOP_PAUSE_MS)
            break
        }
      }

      return 'stopped'
    },
    [showStatus, stopMic],
  )

  const runWhisperLoop = useCallback(async () => {
    let voice: VoiceModule

    try {
      showStatus('Allow the microphone if asked.', 0)
      voice = await loadVoiceModule()
      if (!activeRef.current) return

      if (!(await ensureMicStream())) return

      if (!modelLoadedRef.current) {
        let lastPercent = -1
        showStatus('Loading voice… 0% (first time only)', 0)
        await voice.loadVoiceModel((progress) => {
          if (!activeRef.current) return
          const percent = progress.percent
          if (typeof percent !== 'number' || percent === lastPercent) return
          lastPercent = percent
          showStatus(`Loading voice… ${percent}% (first time only)`, 0)
        })
        modelLoadedRef.current = true
        if (!activeRef.current) return
      }
    } catch (error) {
      console.error('Voice model failed to load', error)
      if (activeRef.current) {
        stopMic(
          'The voice model could not load. Check your connection and tap the mic again.',
          8000,
        )
      }
      return
    }

    while (activeRef.current) {
      const mic = streamRef.current
      if (!mic) {
        stopMic('The microphone stopped. Tap the mic to try again.', 8000)
        break
      }

      const controller = new AbortController()
      abortRef.current = controller
      setListening(true)
      showStatus('Listening… speak now.', 0)

      let blob: Blob
      try {
        blob = await voice.recordCommand(mic, RECORD_MAX_MS, controller.signal)
      } catch (error) {
        setListening(false)
        if (!activeRef.current) break

        const message = micErrorMessage(error)
        if (message) {
          stopMic(message, 8000)
          break
        }
        if (error instanceof DOMException && error.name === 'AbortError') break
        if (error instanceof DOMException && error.name === 'NoSpeechError') {
          showStatus('I did not hear that. Try again.', 2600)
          await delay(400)
          continue
        }

        showStatus('I could not use the microphone. Try again.', 4000)
        await delay(600)
        continue
      } finally {
        if (abortRef.current === controller) abortRef.current = null
      }

      if (!activeRef.current) break
      setListening(false)
      showStatus('Thinking…', 0)

      try {
        const transcript = await voice.transcribeAudio(blob)
        if (!activeRef.current) break

        if (!transcript) {
          showStatus('I did not hear that. Try again.', 3000)
        } else {
          await executeRef.current(transcript)
        }
      } catch (error) {
        if (!activeRef.current) break
        console.error('Voice transcription failed', error)
        showStatus('I could not understand that. Try again.', 4000)
      }

      if (!activeRef.current) break
      await delay(REPLY_PAUSE_MS)
    }
  }, [ensureMicStream, showStatus, stopMic])

  const runVoiceLoop = useCallback(async () => {
    if (loopingRef.current) return
    loopingRef.current = true

    const controller = new AbortController()
    speechAbortRef.current = controller

    try {
      // Open the microphone first, so a blocked or missing mic fails at once.
      showStatus('Allow the microphone if asked.', 0)
      if (!(await ensureMicStream())) return
      if (!activeRef.current) return

      // Fast path: the browser recognizer streams words instantly on Chrome,
      // Edge and Safari. On a service error or repeated silence, switch to
      // the local model.
      if (createSpeechRecognition()) {
        const outcome = await runBrowserLoop(controller)
        if (outcome === 'fallback' && activeRef.current) {
          showStatus('Starting offline voice…', 0)
          await runWhisperLoop()
        }
      } else {
        await runWhisperLoop()
      }
    } finally {
      if (speechAbortRef.current === controller) speechAbortRef.current = null
      loopingRef.current = false
      setListening(false)
    }
  }, [ensureMicStream, runBrowserLoop, runWhisperLoop, showStatus])

  const toggleMic = useCallback(() => {
    if (activeRef.current) {
      stopMic()
      return
    }

    activeRef.current = true
    setActive(true)
    showStatus('Mic mode activated.', 2600)

    // Wait for the spoken greeting to end first, so the mic does not record it.
    void speakAsync('Mic mode activated.').then(() => {
      if (!activeRef.current) return
      return delay(300).then(() => {
        if (activeRef.current) void runVoiceLoop()
      })
    })
  }, [runVoiceLoop, showStatus, stopMic])

  useEffect(() => {
    return () => {
      activeRef.current = false

      if (statusRef.current) window.clearTimeout(statusRef.current)

      speechAbortRef.current?.abort()
      abortRef.current?.abort()
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [])

  return (
    <div className={`mic-assistant${active ? ' is-active' : ''}`}>
      {status ? (
        <div className="mic-assistant__toast" role="status" aria-live="polite">
          {status}
        </div>
      ) : null}

      <button
        type="button"
        className={`mic-assistant__button${active ? ' is-active' : ''}${
          listening ? ' is-listening' : ''
        }`}
        onClick={toggleMic}
        aria-pressed={active}
        aria-label={active ? 'Turn off mic mode' : 'Activate mic mode'}
        title={active ? 'Mic mode on' : 'Mic mode'}
      >
        {active ? <span className="mic-assistant__pulse" aria-hidden="true" /> : null}
        <MicIcon />
      </button>
    </div>
  )
}
