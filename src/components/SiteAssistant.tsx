import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { listWorkers, saveJob, searchJobs, unsaveJob } from '../data/repository'
import type { SearchFilters } from '../lib/search'
import { writeFilters } from '../lib/search'
import { useAuth } from '../lib/auth-context'
import { useTheme } from '../lib/theme-context'
import { getSupabase } from '../lib/supabase'
import {
  parseAssistantPlan,
  planLocalCommand,
  saveAssistantJobDraft,
  type AssistantAction,
  type AssistantPlan,
} from '../lib/assistant'
import {
  getSpeechRecognition,
  speak,
  type SpeechRecognitionLike,
} from '../lib/speech'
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
  const location = useLocation()
  const { configured, user, profile, signOut } = useAuth()
  const { setTheme } = useTheme()

  const [active, setActive] = useState(false)
  const [listening, setListening] = useState(false)
  const [status, setStatus] = useState('')

  const activeRef = useRef(false)
  const mountedRef = useRef(true)
  const busyRef = useRef(false)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const restartRef = useRef<number | null>(null)
  const startRef = useRef<number | null>(null)
  const statusRef = useRef<number | null>(null)
  const commandRef = useRef<(text: string) => void>(() => {})

  const showStatus = useCallback((text: string, ms = 4000) => {
    if (statusRef.current) window.clearTimeout(statusRef.current)
    setStatus(text)
    if (ms > 0) {
      statusRef.current = window.setTimeout(() => setStatus(''), ms)
    }
  }, [])

  async function askAi(message: string): Promise<AssistantPlan | null> {
    if (!configured) return null
    const supabase = getSupabase()
    if (!supabase) return null

    try {
      const { data, error } = await supabase.functions.invoke('site-assistant', {
        body: {
          message,
          context: {
            pathname: location.pathname,
            signedIn: Boolean(user),
            role: profile?.role ?? null,
          },
        },
      })
      if (error) return null
      return parseAssistantPlan(data)
    } catch {
      return null
    }
  }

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
      let result = planLocalCommand(transcript)

      if (!result.matched) {
        const aiPlan = await askAi(transcript)
        if (aiPlan) result = aiPlan
      }

      const notes = await runActions(result.actions)
      const reply = [result.reply, ...notes].filter(Boolean).join(' ').trim()
      if (reply) showStatus(reply, 5000)
    } catch (error) {
      showStatus(`I could not do that. ${errorMessage(error)}`, 6000)
    } finally {
      busyRef.current = false
    }
  }

  useEffect(() => {
    commandRef.current = (text) => {
      void executeCommand(text)
    }
  })

  const buildRecognition = useCallback((): SpeechRecognitionLike | null => {
    const Constructor = getSpeechRecognition()
    if (!Constructor) return null

    const recognition = new Constructor()
    recognition.lang = 'en-IN'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1

    recognition.onstart = () => {
      if (mountedRef.current) setListening(true)
    }

    recognition.onend = () => {
      if (!mountedRef.current) return
      setListening(false)
      if (!activeRef.current) return

      if (restartRef.current) window.clearTimeout(restartRef.current)
      restartRef.current = window.setTimeout(() => {
        if (!activeRef.current) return
        try {
          recognition.start()
        } catch {
          // The engine was already restarted.
        }
      }, 450)
    }

    recognition.onerror = (event) => {
      if (!mountedRef.current) return

      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        activeRef.current = false
        setActive(false)
        setListening(false)
        showStatus(
          'Microphone is blocked. Allow mic access for this site in your browser.',
          8000,
        )
        return
      }

      if (event.error === 'network') {
        activeRef.current = false
        setActive(false)
        setListening(false)
        showStatus('The voice service is not reachable. Try Chrome.', 8000)
        return
      }

      if (event.error === 'audio-capture') {
        activeRef.current = false
        setActive(false)
        setListening(false)
        showStatus('No microphone was found.', 6000)
        return
      }

      if (event.error === 'no-speech' || event.error === 'aborted') return

      showStatus('I could not hear that. Try again.', 5000)
    }

    recognition.onresult = (event) => {
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        if (!result?.isFinal) continue
        const transcript = result[0]?.transcript?.trim()
        if (!transcript) continue
        showStatus(`“${transcript}”`, 4500)
        commandRef.current(transcript)
      }
    }

    return recognition
  }, [showStatus])

  const startListening = useCallback(() => {
    if (!activeRef.current) return

    const recognition = recognitionRef.current ?? buildRecognition()
    if (!recognition) {
      activeRef.current = false
      setActive(false)
      showStatus('Voice is not supported in this browser. Try Chrome.', 8000)
      return
    }

    recognitionRef.current = recognition

    try {
      recognition.start()
    } catch {
      // Starting a running recognizer throws; the current session is fine.
    }
  }, [buildRecognition, showStatus])

  const toggleMic = useCallback(() => {
    if (activeRef.current) {
      activeRef.current = false
      setActive(false)
      setListening(false)

      if (restartRef.current) window.clearTimeout(restartRef.current)
      if (startRef.current) window.clearTimeout(startRef.current)

      try {
        recognitionRef.current?.abort()
      } catch {
        // Ignore a recognizer that never started.
      }

      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
      showStatus('Mic mode off.', 2500)
      return
    }

    if (!getSpeechRecognition()) {
      showStatus('Voice is not supported in this browser. Try Chrome.', 8000)
      return
    }

    activeRef.current = true
    setActive(true)
    showStatus('Mic mode activated. Say a command.', 4500)
    speak('Mic mode activated.')

    startRef.current = window.setTimeout(() => {
      if (activeRef.current) startListening()
    }, 900)
  }, [showStatus, startListening])

  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
      activeRef.current = false

      if (restartRef.current) window.clearTimeout(restartRef.current)
      if (startRef.current) window.clearTimeout(startRef.current)
      if (statusRef.current) window.clearTimeout(statusRef.current)

      try {
        recognitionRef.current?.abort()
      } catch {
        // The recognizer was already closed.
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
