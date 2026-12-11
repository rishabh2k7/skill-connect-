import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getWorker } from '../data/repository'
import type { WorkerProfile } from '../data/types'
import { errorMessage, initials } from '../lib/ui'
import { EmptyState, ErrorState, PageLoader } from '../components/States'

export default function WorkerDetail() {
  const { id } = useParams<{ id: string }>()
  const [worker, setWorker] = useState<WorkerProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    let active = true
    setLoading(true)
    getWorker(id)
      .then((profile) => {
        if (active) setWorker(profile)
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
  }, [id])

  if (loading) return <PageLoader label="LOADING THE PROFILE" />
  if (error) return <ErrorState message={error} />
  if (!worker) {
    return (
      <EmptyState
        title="This profile is private or gone."
        body="Public profiles are visible here. If this is your profile, make it public from your account."
        action={
          <Link className="btn btn--ghost" to="/workers">
            BACK TO THE DIRECTORY
          </Link>
        }
      />
    )
  }

  return (
    <div className="page page--worker">
      <Link className="back-link" to="/workers">
        ← BACK TO THE DIRECTORY
      </Link>

      <header className="profile-hero">
        <span className="avatar avatar--large">{initials(worker.display_name)}</span>
        <div className="profile-hero__body">
          <span className="label">{worker.location ?? 'FLEXIBLE'}</span>
          <h1 className="display">{worker.display_name ?? 'Skill Connect member'}</h1>
          <p className="profile-hero__headline">
            {worker.headline ?? 'Open to work'}
          </p>
          <div className="profile-hero__tags">
            {worker.skills.map((skill) => (
              <span key={skill} className="tag">
                {skill}
              </span>
            ))}
          </div>
          <span className="label">
            AVAILABILITY / {worker.availability ?? 'OPEN TO OFFERS'}
          </span>
        </div>
      </header>

      <div className="profile-layout">
        <article className="profile-main">
          <section className="job-section">
            <span className="label">ABOUT</span>
            <p className="job-description">
              {worker.bio ?? 'This person has not added a bio yet.'}
            </p>
          </section>

          {worker.experience.length ? (
            <section className="job-section">
              <span className="label">EXPERIENCE</span>
              <ul className="experience-list">
                {worker.experience.map((item, index) => (
                  <li key={`${item.title ?? 'role'}-${index}`}>
                    <strong>{item.title ?? 'Role'}</strong>
                    <span>
                      {item.company ?? 'Independent'}
                      {item.years ? ` / ${item.years} years` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {worker.portfolio.length ? (
            <section className="job-section">
              <span className="label">PORTFOLIO</span>
              <ul className="link-list">
                {worker.portfolio.map((item, index) => (
                  <li key={`${item.title ?? 'work'}-${index}`}>
                    {item.url ? (
                      <a href={item.url} target="_blank" rel="noreferrer">
                        {item.title ?? item.url} ↗
                      </a>
                    ) : (
                      item.title ?? 'Portfolio item'
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </article>

        <aside className="profile-aside">
          <span className="label">NEXT MOVE</span>
          <h2 className="display display--small">Have work that fits?</h2>
          <p>
            Post a clear brief with a rate and a place. Public profiles can be
            matched to the job.
          </p>
          <Link className="btn btn--solid btn--full" to="/employer/jobs/new">
            POST A JOB
          </Link>
          <Link className="text-link" to="/workers">
            SEE MORE PEOPLE
          </Link>
        </aside>
      </div>
    </div>
  )
}
