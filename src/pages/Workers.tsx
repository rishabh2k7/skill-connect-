import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { listWorkers } from '../data/repository'
import type { WorkerProfile } from '../data/types'
import { useAuth } from '../lib/auth-context'
import { errorMessage, initials } from '../lib/ui'
import { EmptyState, ErrorState, PageLoader } from '../components/States'

interface WorkerFilters {
  keyword: string
  skill: string
  location: string
  availability: string
}

const initialFilters: WorkerFilters = {
  keyword: '',
  skill: '',
  location: '',
  availability: '',
}

export default function Workers() {
  const { configured } = useAuth()
  const location = useLocation()
  const [filters, setFilters] = useState<WorkerFilters>(initialFilters)
  const [workers, setWorkers] = useState<WorkerProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  function load(activeFilters: WorkerFilters) {
    setLoading(true)
    setError('')
    listWorkers(activeFilters)
      .then(setWorkers)
      .catch((loadError: unknown) => setError(errorMessage(loadError)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    const preset = (
      location.state as { assistantFilters?: Partial<WorkerFilters> } | null
    )?.assistantFilters
    const next = preset ? { ...initialFilters, ...preset } : initialFilters
    setFilters(next)
    load(next)
  }, [location.key])

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    load(filters)
  }

  function reset() {
    setFilters(initialFilters)
    load(initialFilters)
  }

  return (
    <div className="page page--workers">
      <header className="page-intro">
        <span className="label">03 / THE PEOPLE</span>
        <div className="page-intro__row">
          <h1 className="display">Find someone who shows up.</h1>
          <p>
            Public profiles across trades, care, hospitality, design and more.
            Skills, availability and a record of real work.
          </p>
        </div>
      </header>

      <form className="filters filters--workers" onSubmit={apply}>
        <label className="field">
          <span className="label">KEYWORD</span>
          <input
            type="search"
            value={filters.keyword}
            onChange={(event) =>
              setFilters((current) => ({ ...current, keyword: event.target.value }))
            }
            placeholder="Name, role or bio"
          />
        </label>
        <label className="field">
          <span className="label">SKILL</span>
          <input
            type="text"
            value={filters.skill}
            onChange={(event) =>
              setFilters((current) => ({ ...current, skill: event.target.value }))
            }
            placeholder="e.g. React, rewiring"
          />
        </label>
        <label className="field">
          <span className="label">PLACE</span>
          <input
            type="text"
            value={filters.location}
            onChange={(event) =>
              setFilters((current) => ({ ...current, location: event.target.value }))
            }
            placeholder="City or remote"
          />
        </label>
        <label className="field">
          <span className="label">AVAILABILITY</span>
          <input
            type="text"
            value={filters.availability}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                availability: event.target.value,
              }))
            }
            placeholder="e.g. immediate"
          />
        </label>
        <div className="filters__actions">
          <button type="submit" className="btn btn--solid">
            SEARCH PEOPLE
          </button>
          <button type="button" className="text-link" onClick={reset}>
            RESET
          </button>
        </div>
      </form>

      <div className="results-bar">
        <span className="label">
          {loading
            ? 'SEARCHING'
            : `${workers.length} ${workers.length === 1 ? 'PROFILE' : 'PROFILES'}`}
        </span>
        {!configured ? (
          <span className="label">DEMO PROFILES</span>
        ) : (
          <span className="label">PUBLIC PROFILES ONLY</span>
        )}
      </div>

      {loading ? (
        <PageLoader label="FINDING PEOPLE" />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => load(filters)}
        />
      ) : workers.length ? (
        <div className="worker-grid">
          {workers.map((worker) => (
            <Link
              key={worker.id}
              className="worker-card"
              to={`/workers/${worker.id}`}
            >
              <div className="worker-card__top">
                <span className="avatar">
                  {initials(worker.display_name)}
                </span>
                <span className="label">{worker.location ?? 'FLEXIBLE'}</span>
              </div>
              <div className="worker-card__body">
                <h2>{worker.display_name ?? 'Skill Connect member'}</h2>
                <p>{worker.headline ?? 'Open to work'}</p>
              </div>
              <div className="worker-card__skills">
                {worker.skills.slice(0, 5).map((skill) => (
                  <span key={skill} className="tag">
                    {skill}
                  </span>
                ))}
              </div>
              <div className="worker-card__foot">
                <span className="label">{worker.availability ?? 'AVAILABILITY OPEN'}</span>
                <span aria-hidden="true">↗</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No public profiles match that."
          body="Try a broader skill or place, or be the first person on the board."
          action={
            <Link className="btn btn--ghost" to="/account">
              CREATE YOUR PROFILE
            </Link>
          }
        />
      )}

      <div className="directory-cta">
        <div>
          <span className="label">HIRING?</span>
          <h2 className="display display--small">
            Start with a clear brief.
          </h2>
        </div>
        <Link className="btn btn--solid" to="/employer/jobs/new">
          POST A JOB
        </Link>
      </div>
    </div>
  )
}
