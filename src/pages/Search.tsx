import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  getCategories,
  getSavedJobs,
  saveJob,
  searchJobs,
  unsaveJob,
} from '../data/repository'
import type { Category, Job, SearchResult } from '../data/types'
import {
  activeFilterCount,
  ARRANGEMENTS,
  EMPLOYMENT_TYPES,
  EXPERIENCE_LEVELS,
  readFilters,
  SORT_OPTIONS,
  writeFilters,
} from '../lib/search'
import { useAuth } from '../lib/auth-context'
import { errorMessage } from '../lib/ui'
import { EmptyState, ErrorState, PageLoader } from '../components/States'
import { JobCard } from '../components/JobCard'

const PAGE_SIZE = 9

export default function Search() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { configured, loading: authLoading, user } = useAuth()

  const key = params.toString()
  const filters = readFilters(params)

  const [result, setResult] = useState<SearchResult | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    searchJobs(filters)
      .then((searchResult) => {
        if (active) setResult(searchResult)
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
    // The params key is the stable representation of the filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    getCategories().then(setCategories).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!configured || !user) {
      setSavedIds(new Set())
      return
    }
    let active = true
    getSavedJobs(user.id)
      .then((jobs) => {
        if (active) setSavedIds(new Set(jobs.map((job) => job.id)))
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [configured, user])

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const next = {
      ...filters,
      q: String(data.get('q') ?? ''),
      category: String(data.get('category') ?? ''),
      location: String(data.get('location') ?? ''),
      arrangement: String(data.get('arrangement') ?? ''),
      employment: String(data.get('employment') ?? ''),
      experience: String(data.get('experience') ?? ''),
      sort: String(data.get('sort') ?? 'relevance') as typeof filters.sort,
      page: 1,
    }
    navigate(writeFilters(next))
  }

  async function toggleSave(job: Job) {
    if (!configured) return
    if (!user) {
      navigate(
        `/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`,
      )
      return
    }

    const saved = savedIds.has(job.id)
    setSaveError('')
    setSavedIds((current) => {
      const next = new Set(current)
      if (saved) next.delete(job.id)
      else next.add(job.id)
      return next
    })

    try {
      if (saved) await unsaveJob(user.id, job.id)
      else await saveJob(user.id, job.id)
    } catch (saveFailure: unknown) {
      setSavedIds((current) => {
        const next = new Set(current)
        if (saved) next.add(job.id)
        else next.delete(job.id)
        return next
      })
      setSaveError(errorMessage(saveFailure))
    }
  }

  const jobs = result?.jobs ?? []
  const pageCount = Math.max(1, Math.ceil(jobs.length / PAGE_SIZE))
  const page = Math.min(filters.page, pageCount)
  const pageJobs = jobs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const filterCount = activeFilterCount(filters)

  function pageLink(nextPage: number): string {
    const next = new URLSearchParams(params)
    if (nextPage > 1) next.set('page', String(nextPage))
    else next.delete('page')
    const query = next.toString()
    return query ? `/jobs?${query}` : '/jobs'
  }

  return (
    <div className="page page--search">
      <header className="page-intro">
        <span className="label">02 / THE OPEN BOARD</span>
        <div className="page-intro__row">
          <h1 className="display">Find a job that fits.</h1>
          <p>
            Clear briefs, fair rates, real people. Search the board or narrow it
            down by place, type and experience.
          </p>
        </div>
      </header>

      <form className="filters" onSubmit={applyFilters}>
        <div className="filters__search">
          <label className="field field--search">
            <span className="label">WHAT ARE YOU LOOKING FOR?</span>
            <input
              type="search"
              name="q"
              defaultValue={filters.q}
              placeholder="e.g. electrician, weekend, remote"
              key={`q-${key}`}
            />
          </label>
          <label className="field">
            <span className="label">PLACE</span>
            <input
              type="text"
              name="location"
              defaultValue={filters.location}
              placeholder="City or remote"
              key={`location-${key}`}
            />
          </label>
        </div>

        <div className="filters__grid">
          <label className="field">
            <span className="label">CATEGORY</span>
            <select name="category" defaultValue={filters.category} key={`cat-${key}`}>
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="label">ARRANGEMENT</span>
            <select
              name="arrangement"
              defaultValue={filters.arrangement}
              key={`arr-${key}`}
            >
              <option value="">Any arrangement</option>
              {ARRANGEMENTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="label">EMPLOYMENT</span>
            <select
              name="employment"
              defaultValue={filters.employment}
              key={`emp-${key}`}
            >
              <option value="">Any type</option>
              {EMPLOYMENT_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="label">EXPERIENCE</span>
            <select
              name="experience"
              defaultValue={filters.experience}
              key={`exp-${key}`}
            >
              <option value="">Any level</option>
              {EXPERIENCE_LEVELS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="label">SORT</span>
            <select name="sort" defaultValue={filters.sort} key={`sort-${key}`}>
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <div className="filters__actions">
            <button type="submit" className="btn btn--solid">
              APPLY FILTERS
            </button>
            <Link className="text-link" to="/jobs">
              RESET
            </Link>
          </div>
        </div>
      </form>

      <div className="results-bar">
        <span className="label">
          {loading
            ? 'SEARCHING'
            : `${jobs.length} ${jobs.length === 1 ? 'ROLE' : 'ROLES'}`}
          {filterCount ? ` / ${filterCount} FILTERS` : ''}
          {result?.source === 'demo' ? ' / DEMO LISTINGS' : ''}
        </span>
        <span className="label">
          PAGE {page} / {pageCount}
        </span>
      </div>

      {saveError ? (
        <div className="inline-error" role="alert">
          {saveError}
        </div>
      ) : null}

      {loading && !result ? (
        <PageLoader label="SEARCHING THE BOARD" />
      ) : error ? (
        <ErrorState message={error} />
      ) : pageJobs.length ? (
        <>
          <div className="job-grid">
            {pageJobs.map((job, index) => (
              <JobCard
                key={job.id}
                job={job}
                index={(page - 1) * PAGE_SIZE + index}
                saved={savedIds.has(job.id)}
                onToggleSave={
                  configured && !authLoading ? () => void toggleSave(job) : undefined
                }
              />
            ))}
          </div>

          {pageCount > 1 ? (
            <nav className="pagination" aria-label="Pagination">
              {page > 1 ? (
                <Link className="btn btn--ghost" to={pageLink(page - 1)}>
                  PREVIOUS
                </Link>
              ) : (
                <span />
              )}
              <span className="label">
                {String(page).padStart(2, '0')} / {String(pageCount).padStart(2, '0')}
              </span>
              {page < pageCount ? (
                <Link className="btn btn--ghost" to={pageLink(page + 1)}>
                  NEXT
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </>
      ) : (
        <EmptyState
          title="No roles match that brief."
          body="Try a wider place, a different category, or clear the filters and start again."
          action={
            <Link className="btn btn--ghost" to="/jobs">
              CLEAR FILTERS
            </Link>
          }
        />
      )}
    </div>
  )
}
