import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { brand, principles, stats, testimonials } from '../config/brand'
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
        <div className="hero__topline">
          <span className="label">SC / 001</span>
          <span className="label">EMPLOYERS + WORKERS</span>
          <span className="label">EST. 2026</span>
        </div>

        <div className="hero__stage">
          <span className="hero__ghost" aria-hidden="true">
            SC
          </span>
          <p className="hero__kicker">THE MARK BETWEEN MOMENTS</p>
          <h1 className="hero__title">
            <span>SKILL</span>
            <span className="hero__title-outline">CONNECT</span>
          </h1>
          <p className="hero__lede">
            Good work connects. Find dependable help, or find work that fits —
            without the guesswork.
          </p>
          <div className="hero__actions">
            <Link className="btn btn--solid" to="/jobs">
              FIND WORK <span aria-hidden="true">↗</span>
            </Link>
            <Link className="btn btn--ghost" to="/employer/jobs/new">
              POST A JOB
            </Link>
          </div>
          <div className="hero__scroll">
            <span aria-hidden="true">↓</span>
            <span className="label">SCROLL / TO CONNECT</span>
          </div>
        </div>

        <div className="hero__foot">
          <span className="label">01 / START WITH TRUST</span>
          <p>
            Two sides. One better match. Everyday jobs, real people, a clearer
            decision before the work starts.
          </p>
        </div>
      </section>

      <div className="ticker" aria-hidden="true">
        <div className="ticker__track">
          {[...categories, ...categories].map((category, index) => (
            <span key={`${category.slug}-${index}`}>
              {category.name.toUpperCase()} <span>✳</span>
            </span>
          ))}
        </div>
      </div>

      <section className="section section--board">
        <header className="section-head">
          <div>
            <span className="label">02 / THE OPEN BOARD</span>
            <h2 className="display">
              Find a job
              <br />
              that fits.
            </h2>
          </div>
          <div className="section-head__aside">
            <p>
              Live roles across trades, care, hospitality, design and more.
              Every listing starts with a clear brief.
            </p>
            <Link className="text-link" to="/jobs">
              BROWSE ALL ROLES <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </header>

        {loading ? (
          <PageLoader label="LOADING THE BOARD" />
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
          <div className="inline-empty">
            No roles are published yet. Post the first one.
          </div>
        )}

        <div className="board-foot">
          <span className="label">{jobs.length} LIVE MATCHES</span>
          <span className="label">RATED EMPLOYERS / CLEAR BRIEFS / LOCAL WORK</span>
        </div>
      </section>

      <section className="section section--categories">
        <header className="section-head section-head--tight">
          <div>
            <span className="label">03 / WHERE YOU FIT</span>
            <h2 className="display display--small">
              Every kind of work.
              <br />
              One place to find it.
            </h2>
          </div>
        </header>
        <div className="category-grid">
          {categories.map((category, index) => (
            <Link
              key={category.slug}
              className="category-tile"
              to={`/jobs?category=${category.slug}`}
            >
              <span className="category-tile__number">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="category-tile__name">{category.name}</span>
              <span className="category-tile__arrow" aria-hidden="true">
                ↗
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="section section--principles">
        <header className="section-head">
          <div>
            <span className="label">04 / WHY IT WORKS</span>
            <h2 className="display">
              Trust is built
              <br />
              in the real world.
            </h2>
          </div>
          <div className="section-head__aside">
            <p>
              Every job starts with a simple exchange: someone needs a hand,
              someone knows how to help. {brand.name} makes the choice clearer
              before the work starts.
            </p>
          </div>
        </header>

        <div className="principles">
          {principles.map((principle) => (
            <article key={principle.number} className="principle">
              <span className="principle__number">{principle.number}</span>
              <h3>{principle.title}</h3>
              <p>{principle.body}</p>
            </article>
          ))}
        </div>

        <div className="stats">
          {stats.map((stat) => (
            <div key={stat.label} className="stat">
              <strong>{stat.value}</strong>
              <span className="label">{stat.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section section--voices">
        <header className="section-head section-head--tight">
          <div>
            <span className="label">05 / THE SIGNAL</span>
            <h2 className="display display--small">
              Reputation
              <br />
              that travels.
            </h2>
          </div>
          <div className="section-head__aside">
            <p>
              Ratings only arrive after a completed job. The better the work,
              the more confidently we can recommend you next time.
            </p>
          </div>
        </header>

        <div className="voices">
          {testimonials.map((testimonial) => (
            <article key={testimonial.by} className="voice">
              <div className="voice__top">
                <strong>{testimonial.rating}</strong>
                <span aria-hidden="true">★★★★★</span>
              </div>
              <p>“{testimonial.body}”</p>
              <span className="label">{testimonial.by}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="cta">
        <div className="cta__inner">
          <span className="label">06 / YOUR NEXT MOVE</span>
          <h2 className="display">
            Make everyday work
            <br />
            feel connected.
          </h2>
          <p>
            Find dependable help. Find work that fits. Let a good track record
            speak for itself.
          </p>
          <div className="cta__actions">
            <Link className="btn btn--solid" to="/jobs">
              I NEED A HAND
            </Link>
            <Link className="btn btn--ghost" to="/workers">
              I WANT TO WORK
            </Link>
          </div>
        </div>
        <span className="cta__mark" aria-hidden="true">
          SC
        </span>
      </section>
    </div>
  )
}
