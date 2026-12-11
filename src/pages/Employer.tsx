import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getApplicationCounts, getEmployerJobs } from '../data/repository'
import type { Job } from '../data/types'
import { useAuth } from '../lib/auth-context'
import { errorMessage, statusLabel } from '../lib/ui'
import { RequireEmployer } from '../components/RequireEmployer'
import { EmptyState, ErrorState, PageLoader } from '../components/States'

function EmployerDashboard() {
  const { user, profile } = useAuth()
  const [jobs, setJobs] = useState<Job[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) return
    let active = true
    setLoading(true)
    setError('')

    getEmployerJobs(user.id)
      .then(async (loadedJobs) => {
        if (!active) return
        setJobs(loadedJobs)
        const applicationCounts = await getApplicationCounts(
          loadedJobs.map((job) => job.id),
        )
        if (active) setCounts(applicationCounts)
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
  }, [user])

  return (
    <div className="page page--employer">
      <header className="page-intro">
        <span className="label">FOR EMPLOYERS</span>
        <div className="page-intro__row">
          <h1 className="display">Your open board.</h1>
          <p>
            Post clear briefs, keep roles current and move applicants through
            the process.
          </p>
        </div>
      </header>

      <div className="employer-toolbar">
        <div>
          <span className="label">SIGNED IN AS</span>
          <strong>{profile?.display_name ?? user?.email ?? 'Employer'}</strong>
        </div>
        <div className="employer-toolbar__actions">
          <span className="label">{jobs.length} ROLES</span>
          <Link className="btn btn--solid" to="/employer/jobs/new">
            POST A JOB
          </Link>
        </div>
      </div>

      {loading ? (
        <PageLoader label="LOADING YOUR ROLES" />
      ) : error ? (
        <ErrorState message={error} />
      ) : jobs.length ? (
        <div className="employer-jobs">
          {jobs.map((job, index) => (
            <article key={job.id} className="employer-job">
              <span className="employer-job__number">
                {String(index + 1).padStart(2, '0')}
              </span>

              <div className="employer-job__main">
                <span className="label">
                  {job.category?.toUpperCase() ?? 'OPEN WORK'} /{' '}
                  {job.location ?? 'FLEXIBLE'}
                </span>
                <h2>
                  <Link to={`/jobs/${job.id}`}>{job.title}</Link>
                </h2>
                <p>{job.company_name ?? 'Independent employer'}</p>
              </div>

              <div className="employer-job__status">
                <span className={`status status--${job.status}`}>
                  {statusLabel(job.status)}
                </span>
                <span className="label">
                  {counts[job.id] ?? 0}{' '}
                  {(counts[job.id] ?? 0) === 1 ? 'APPLICATION' : 'APPLICATIONS'}
                </span>
              </div>

              <div className="employer-job__actions">
                <Link
                  className="text-link"
                  to={`/employer/jobs/${job.id}/applicants`}
                >
                  APPLICANTS
                </Link>
                <Link className="text-link" to={`/employer/jobs/${job.id}/edit`}>
                  EDIT
                </Link>
                <Link className="text-link" to={`/jobs/${job.id}`}>
                  VIEW ↗
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No roles posted yet."
          body="Start with a clear title, a rate and the place. The board does the rest."
          action={
            <Link className="btn btn--solid" to="/employer/jobs/new">
              POST YOUR FIRST JOB
            </Link>
          }
        />
      )}

      <div className="employer-guide">
        <div>
          <span className="label">A BETTER BRIEF</span>
          <h2 className="display display--small">
            The clearer the ask,
            <br />
            the better the match.
          </h2>
        </div>
        <ul>
          <li>
            <span>01</span> Name the work and the outcome.
          </li>
          <li>
            <span>02</span> Give a real rate and pay period.
          </li>
          <li>
            <span>03</span> Say where and when it happens.
          </li>
          <li>
            <span>04</span> Rate only after the job is complete.
          </li>
        </ul>
      </div>
    </div>
  )
}

export default function Employer() {
  return (
    <RequireEmployer>
      <EmployerDashboard />
    </RequireEmployer>
  )
}
