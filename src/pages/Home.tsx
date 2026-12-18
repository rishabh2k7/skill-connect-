import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getCategories, searchJobs } from '../data/repository'
import type { Category, Job } from '../data/types'
import type { SearchFilters } from '../lib/search'
import { errorMessage } from '../lib/ui'
import { JobCard } from '../components/JobCard'
import { PageLoader } from '../components/States'

const browseFilters: SearchFilters = {
  q: '',
  category: '',
  location: '',
  arrangement: '',
  employment: '',
  experience: '',
  sort: 'recent',
  page: 1,
}

export default function Home() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([searchJobs(browseFilters), getCategories()])
      .then(([result, categoryResult]) => {
        if (!active) return
        setJobs(result.jobs)
        setCategories(categoryResult)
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
  }, [])

  const featured = jobs.slice(0, 4)

  return (
    <div className="home">
      <section className="hero">
        <div className="hero__stage">
          <span className="hero__ghost" aria-hidden="true">
            SC
          </span>
          <h1 className="hero__title">
            <span>SKILL</span>
            <span className="hero__title-outline">CONNECT</span>
          </h1>
          <p className="hero__lede">Good work connects.</p>
          <div className="hero__actions">
            <Link className="btn btn--solid" to="/jobs">
              FIND WORK <span aria-hidden="true">↗</span>
            </Link>
            <Link className="btn btn--ghost" to="/employer/jobs/new">
              POST A JOB
            </Link>
          </div>
        </div>
      </section>

      <section className="section section--board">
        <header className="section-head section-head--tight">
          <div>
            <h2 className="display">Open roles.</h2>
          </div>
          <div className="section-head__aside">
            <Link className="text-link" to="/jobs">
              BROWSE ALL ROLES <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </header>

        {loading ? (
          <PageLoader label="LOADING" />
        ) : error ? (
          <div className="inline-error" role="alert">
            {error}
          </div>
        ) : featured.length ? (
          <div className="job-grid job-grid--home">
            {featured.map((job, index) => (
              <JobCard key={job.id} job={job} index={index} />
            ))}
          </div>
        ) : (
          <div className="inline-empty">No roles yet.</div>
        )}
      </section>

      <section className="section section--categories">
        <header className="section-head section-head--tight">
          <div>
            <h2 className="display display--small">Categories.</h2>
          </div>
        </header>
        <div className="category-grid">
          {categories.map((category) => (
            <Link
              key={category.slug}
              className="category-tile"
              to={`/jobs?category=${category.slug}`}
            >
              <span className="category-tile__name">{category.name}</span>
              <span className="category-tile__arrow" aria-hidden="true">
                ↗
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
