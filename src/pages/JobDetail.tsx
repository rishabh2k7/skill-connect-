import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  applyToJob,
  DEMO_NOTICE,
  getJob,
  getMyApplication,
  isJobSaved,
  saveJob,
  unsaveJob,
  uploadResume,
} from '../data/repository'
import type { Application, Job } from '../data/types'
import { formatPay, timeAgo } from '../lib/search'
import { useAuth } from '../lib/auth-context'
import { errorMessage, initials, statusLabel } from '../lib/ui'
import { EmptyState, ErrorState, PageLoader, SetupNotice } from '../components/States'

export default function JobDetail() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const { configured, loading: authLoading, user, profile, profileLoading } = useAuth()

  const [job, setJob] = useState<Job | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [application, setApplication] = useState<Application | null>(null)
  const [applicationLoading, setApplicationLoading] = useState(false)
  const [coverNote, setCoverNote] = useState('')
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [applyError, setApplyError] = useState('')

  useEffect(() => {
    if (!id) return
    let active = true
    setLoading(true)
    setError('')
    getJob(id)
      .then((loadedJob) => {
        if (active) setJob(loadedJob)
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

  useEffect(() => {
    if (!configured || !user || !job) {
      setSaved(false)
      setApplication(null)
      return
    }
    let active = true
    setApplicationLoading(true)
    Promise.all([
      isJobSaved(user.id, job.id),
      getMyApplication(job.id, user.id),
    ])
      .then(([isSaved, existing]) => {
        if (!active) return
        setSaved(isSaved)
        setApplication(existing)
      })
      .catch((loadError: unknown) => {
        if (active) setApplyError(errorMessage(loadError))
      })
      .finally(() => {
        if (active) setApplicationLoading(false)
      })
    return () => {
      active = false
    }
  }, [configured, user, job])

  async function toggleSave() {
    if (!configured || !user || !job) return
    setSaving(true)
    setApplyError('')
    try {
      if (saved) await unsaveJob(user.id, job.id)
      else await saveJob(user.id, job.id)
      setSaved((current) => !current)
    } catch (saveError: unknown) {
      setApplyError(errorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!job || !user) return

    if (resumeFile) {
      const allowed = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
      if (!allowed.includes(resumeFile.type)) {
        setApplyError('Attach a PDF, DOC or DOCX resume.')
        return
      }
      if (resumeFile.size > 5 * 1024 * 1024) {
        setApplyError('Resume files must be 5 MB or smaller.')
        return
      }
    }

    setSubmitting(true)
    setApplyError('')
    try {
      let resumePath: string | null = null
      if (resumeFile) resumePath = await uploadResume(resumeFile)
      const created = await applyToJob({
        jobId: job.id,
        coverNote: coverNote.trim(),
        resumePath,
      })
      setApplication(created)
      setCoverNote('')
      setResumeFile(null)
    } catch (submitError: unknown) {
      setApplyError(errorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <PageLoader label="LOADING THE ROLE" />
  if (error) return <ErrorState message={error} />
  if (!job) {
    return (
      <EmptyState
        title="This role is not here."
        body="The listing may have closed or the link may be wrong."
        action={
          <Link className="btn btn--ghost" to="/jobs">
            BACK TO THE BOARD
          </Link>
        }
      />
    )
  }

  const pay = formatPay(
    job.pay_min,
    job.pay_max,
    job.pay_currency,
    job.pay_period,
  )
  const isOwnJob = Boolean(user && job.posted_by === user.id)
  const signInHref = `/sign-in?next=${encodeURIComponent(
    location.pathname + location.search,
  )}`

  return (
    <div className="page page--job">
      <Link className="back-link" to="/jobs">
        ← BACK TO THE BOARD
      </Link>

      <header className="job-hero">
        <div className="job-hero__main">
          <div className="job-hero__tags">
            <span className="label">{job.category?.toUpperCase() ?? 'OPEN WORK'}</span>
            {job.is_demo ? <span className="tag tag--demo">DEMO LISTING</span> : null}
            {job.status !== 'published' ? (
              <span className="tag">{job.status.toUpperCase()}</span>
            ) : null}
          </div>
          <h1 className="display">{job.title}</h1>
          <div className="job-hero__company">
            <span className="avatar avatar--small">
              {initials(job.company_name)}
            </span>
            <div>
              <strong>{job.company_name ?? 'Independent employer'}</strong>
              <span className="label">
                {job.location ?? 'Location flexible'} / POSTED {timeAgo(job.created_at).toUpperCase()}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="job-layout">
        <article className="job-content">
          <section className="job-section">
            <span className="label">THE BRIEF</span>
            <p className="job-description">{job.description}</p>
          </section>

          {job.responsibilities.length ? (
            <section className="job-section">
              <span className="label">WHAT YOU WILL DO</span>
              <ul className="check-list">
                {job.responsibilities.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {job.requirements.length ? (
            <section className="job-section">
              <span className="label">WHAT YOU WILL NEED</span>
              <ul className="check-list">
                {job.requirements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="job-section job-section--notice">
            <span className="label">HOW SKILL CONNECT WORKS</span>
            <p>
              Ratings are earned after a completed job. A clear track record
              makes the next match easier for everyone.
            </p>
          </section>
        </article>

        <aside className="apply-panel">
          <div className="apply-panel__facts">
            <div>
              <span className="label">RATE</span>
              <strong>{pay ?? 'On request'}</strong>
            </div>
            <div>
              <span className="label">PLACE</span>
              <strong>{job.location ?? 'Flexible'}</strong>
            </div>
            <div>
              <span className="label">TYPE</span>
              <strong>{job.employment_type?.replace(/-/g, ' ') ?? 'Open'}</strong>
            </div>
            <div>
              <span className="label">ARRANGEMENT</span>
              <strong>{job.work_arrangement ?? 'Flexible'}</strong>
            </div>
            <div>
              <span className="label">EXPERIENCE</span>
              <strong>{job.experience_level ?? 'Any'}</strong>
            </div>
            <div>
              <span className="label">PAY PERIOD</span>
              <strong>{job.pay_period ?? '—'}</strong>
            </div>
          </div>

          {configured && user ? (
            <button
              type="button"
              className="btn btn--ghost btn--full"
              onClick={() => void toggleSave()}
              disabled={saving}
            >
              {saved ? 'SAVED TO YOUR ACCOUNT' : 'SAVE THIS ROLE'}
            </button>
          ) : configured ? (
            <Link className="btn btn--ghost btn--full" to={signInHref}>
              SIGN IN TO SAVE
            </Link>
          ) : null}

          <div className="apply-panel__apply">
            <span className="label">APPLY</span>

            {!configured ? (
              <SetupNotice compact />
            ) : authLoading || profileLoading || applicationLoading ? (
              <p className="form-note">CHECKING YOUR ACCOUNT…</p>
            ) : !user ? (
              <>
                <p className="form-note">
                  Sign in as a worker to apply. Your profile and track record
                  travel with you.
                </p>
                <Link className="btn btn--solid btn--full" to={signInHref}>
                  SIGN IN TO APPLY
                </Link>
              </>
            ) : application ? (
              <div className="applied-note">
                <strong>APPLICATION SENT</strong>
                <p>
                  Status: <span>{statusLabel(application.status)}</span>
                </p>
                <Link className="text-link" to="/account">
                  VIEW MY APPLICATIONS
                </Link>
              </div>
            ) : job.is_demo ? (
              <p className="form-note">{DEMO_NOTICE}</p>
            ) : isOwnJob ? (
              <p className="form-note">
                This is your listing. Applications appear in your employer
                dashboard.
              </p>
            ) : profile?.role === 'employer' ? (
              <p className="form-note">
                Employer accounts cannot apply to jobs. Switch to a worker
                account or post a role of your own.
              </p>
            ) : (
              <form className="apply-form" onSubmit={submitApplication}>
                <label className="field">
                  <span className="label">A SHORT NOTE</span>
                  <textarea
                    value={coverNote}
                    onChange={(event) => setCoverNote(event.target.value)}
                    rows={4}
                    maxLength={4000}
                    placeholder="Why you are a good fit, and when you can start."
                  />
                </label>

                <label className="field field--file">
                  <span className="label">RESUME (OPTIONAL)</span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx"
                    onChange={(event) =>
                      setResumeFile(event.target.files?.[0] ?? null)
                    }
                  />
                  <span className="field__hint">PDF, DOC or DOCX / max 5 MB</span>
                </label>

                <button
                  type="submit"
                  className="btn btn--solid btn--full"
                  disabled={submitting}
                >
                  {submitting ? 'SENDING…' : 'SEND APPLICATION'}
                </button>
                <Link className="text-link" to="/account">
                  COMPLETE YOUR PROFILE FIRST
                </Link>
              </form>
            )}

            {applyError ? (
              <p className="form-error" role="alert">
                {applyError}
              </p>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  )
}
