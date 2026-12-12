import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
import { speak } from '../lib/speech'
import { errorMessage } from '../lib/ui'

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

const RECORD_MS = 5000
const LOOP_PAUSE_MS = 600

type VoiceModule = typeof import('../lib/voice')

let voiceModulePromise: Promise<VoiceModule> | null = null

function loadVoiceModule(): Promise<VoiceModule> {
  if (!voiceModulePromise) voiceModulePromise = import('../lib/voice')
  return voiceModulePromise
}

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
  const { configured, user, signOut } = useAuth()
  const { setTheme } = useTheme()

  const [active, setActive] = useState(false)
  const [listening, setListening] = useState(false)
  const [status, setStatus] = useState('')

  const activeRef = useRef(false)
  const busyRef = useRef(false)
  const loopingRef = useRef(false)
  const modelLoadedRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const startRef = useRef<number | null>(null)
  const statusRef = useRef<number | null>(null)
  const executeRef = useRef<(text: string) => Promise<void>>(async () => {})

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

      if (startRef.current) {
        window.clearTimeout(startRef.current)
        startRef.current = null
      }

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
      const plan = planLocalCommand(transcript)
      const notes = await runActions(plan.actions)
      const reply = [plan.reply, ...notes].filter(Boolean).join(' ').trim()
      if (reply) showStatus(reply, 5000)
    } catch (error) {
      showStatus(`I could not do that. ${errorMessage(error)}`, 6000)
    } finally {
      busyRef.current = false
    }
  }

  useEffect(() => {
    executeRef.current = executeCommand
  })

  const runMicLoop = useCallback(async () => {
    if (loopingRef.current) return
    loopingRef.current = true

    try {
      let voice: VoiceModule

      try {
        showStatus('Mic mode activated. Allow the microphone if asked.', 0)
        voice = await loadVoiceModule()
        if (!activeRef.current) return

        try {
          const stream = await voice.openMicrophone(20000)
          if (!activeRef.current) {
            voice.stopMicrophone(stream)
            return
          }
          streamRef.current = stream
        } catch (error) {
          if (!activeRef.current) return
          const message =
            micErrorMessage(error) ??
            'I could not open the microphone. Tap the mic and try again.'
          stopMic(message, 8000)
          return
        }

        showStatus('Mic is ready. Loading voice…', 0)

        if (!modelLoadedRef.current) {
          let lastPercent = -1
          await voice.loadVoiceModel((progress) => {
            if (!activeRef.current) return
            const percent = progress.percent
            if (typeof percent !== 'number' || percent === lastPercent) return
            lastPercent = percent
            showStatus(`Loading voice model… ${percent}% (first time only)`, 0)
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
          blob = await voice.recordCommand(mic, RECORD_MS, controller.signal)
        } catch (error) {
          setListening(false)
          if (!activeRef.current) break

          const message = micErrorMessage(error)
          if (message) {
            stopMic(message, 8000)
            break
          }

          if (error instanceof DOMException && error.name === 'AbortError') break

          showStatus('I could not use the microphone. Try again.', 4000)
          await delay(800)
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
        await delay(LOOP_PAUSE_MS)
      }
    } finally {
      loopingRef.current = false
      setListening(false)
    }
  }, [showStatus, stopMic])

  const toggleMic = useCallback(() => {
    if (activeRef.current) {
      stopMic()
      return
    }

    activeRef.current = true
    setActive(true)
    showStatus('Mic mode activated. Say a command.', 4000)
    speak('Mic mode activated.')

    if (startRef.current) window.clearTimeout(startRef.current)
    startRef.current = window.setTimeout(() => {
      startRef.current = null
      if (activeRef.current) void runMicLoop()
    }, 1200)
  }, [runMicLoop, showStatus, stopMic])

  useEffect(() => {
    return () => {
      activeRef.current = false

      if (startRef.current) window.clearTimeout(startRef.current)
      if (statusRef.current) window.clearTimeout(statusRef.current)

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
