import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  getJob,
  getJobApplications,
  getResumeUrl,
  updateApplicationStatus,
  type JobApplicant,
} from '../data/repository'
import type { ApplicationStatus, Job } from '../data/types'
import { useAuth } from '../lib/auth-context'
import {
  errorMessage,
  initials,
  relativeDate,
  statusLabel,
} from '../lib/ui'
import { RequireEmployer } from '../components/RequireEmployer'
import { EmptyState, ErrorState, PageLoader } from '../components/States'

const STATUSES: ApplicationStatus[] = [
  'submitted',
  'reviewing',
  'shortlisted',
  'rejected',
  'hired',
]

function ApplicantList() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()

  const [job, setJob] = useState<Job | null>(null)
  const [applicants, setApplicants] = useState<JobApplicant[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [savingId, setSavingId] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let active = true
    setLoading(true)
    setLoadError('')
    Promise.all([getJob(id), getJobApplications(id)])
      .then(([loadedJob, loadedApplicants]) => {
        if (!active) return
        setJob(loadedJob)
        setApplicants(loadedApplicants)
      })
      .catch((loadFailure: unknown) => {
        if (active) setLoadError(errorMessage(loadFailure))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  async function changeStatus(
    applicationId: string,
    status: ApplicationStatus,
  ) {
    setSavingId(applicationId)
    setActionError('')
    try {
      await updateApplicationStatus(applicationId, status)
      setApplicants((current) =>
        current.map((applicant) =>
          applicant.id === applicationId ? { ...applicant, status } : applicant,
        ),
      )
    } catch (statusError: unknown) {
      setActionError(errorMessage(statusError))
    } finally {
      setSavingId(null)
    }
  }

  async function openResume(applicant: JobApplicant) {
    const popup = window.open('', '_blank', 'noopener')
    setActionError('')
    try {
      const url = await getResumeUrl(applicant.id)
      if (popup) popup.location.href = url
      else window.location.href = url
    } catch (resumeError: unknown) {
      popup?.close()
      setActionError(errorMessage(resumeError))
    }
  }

  if (loading) return <PageLoader label="LOADING APPLICANTS" />
  if (loadError) return <ErrorState message={loadError} />
  if (!job || !user || job.posted_by !== user.id) {
    return (
      <EmptyState
        title="You cannot view these applicants."
        body="Only the employer who posted this role can review its applications."
        action={
          <Link className="btn btn--ghost" to="/employer">
            BACK TO THE DASHBOARD
          </Link>
        }
      />
    )
  }

  return (
    <div className="page page--applicants">
      <Link className="back-link" to="/employer">
        ← BACK TO THE DASHBOARD
      </Link>

      <header className="page-intro">
        <span className="label">APPLICANTS / {statusLabel(job.status)}</span>
        <div className="page-intro__row">
          <h1 className="display">{job.title}</h1>
          <p>
            {applicants.length}{' '}
            {applicants.length === 1 ? 'person has' : 'people have'} applied.
            Move them through the process here.
          </p>
        </div>
      </header>

      {actionError ? (
        <div className="inline-error" role="alert">
          {actionError}
        </div>
      ) : null}

      {applicants.length ? (
        <div className="applicant-list">
          {applicants.map((applicant, index) => (
            <article key={applicant.id} className="applicant">
              <div className="applicant__top">
                <span className="applicant__number">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="avatar">
                  {initials(applicant.worker_name)}
                </span>
                <div className="applicant__identity">
                  <h2>{applicant.worker_name ?? 'Skill Connect member'}</h2>
                  <p>{applicant.headline ?? 'Open to work'}</p>
                  <span className="label">
                    {applicant.location ?? 'FLEXIBLE'} /{' '}
                    {applicant.availability ?? 'AVAILABILITY OPEN'}
                  </span>
                </div>
                <span className="label">{relativeDate(applicant.created_at)}</span>
              </div>

              {applicant.skills.length ? (
                <div className="applicant__skills">
                  {applicant.skills.map((skill) => (
                    <span key={skill} className="tag">
                      {skill}
                    </span>
                  ))}
                </div>
              ) : null}

              {applicant.cover_note ? (
                <blockquote className="applicant__note">
                  “{applicant.cover_note}”
                </blockquote>
              ) : (
                <p className="form-note">No cover note.</p>
              )}

              <div className="applicant__actions">
                <label className="field field--inline">
                  <span className="label">STATUS</span>
                  <select
                    value={applicant.status}
                    disabled={savingId === applicant.id}
                    onChange={(event) =>
                      void changeStatus(
                        applicant.id,
                        event.target.value as ApplicationStatus,
                      )
                    }
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {statusLabel(status)}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="applicant__links">
                  <Link
                    className="text-link"
                    to={`/workers/${applicant.worker_id}`}
                  >
                    VIEW PROFILE ↗
                  </Link>
                  {applicant.resume_path ? (
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => void openResume(applicant)}
                    >
                      DOWNLOAD RESUME ↗
                    </button>
                  ) : (
                    <span className="label">NO RESUME ATTACHED</span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No applications yet."
          body="Publish the role and share it. Applicants will appear here as they arrive."
          action={
            <Link className="btn btn--ghost" to={`/jobs/${job.id}`}>
              VIEW THE LISTING
            </Link>
          }
        />
      )}
    </div>
  )
}

export default function Applicants() {
  return (
    <RequireEmployer>
      <ApplicantList />
    </RequireEmployer>
  )
}
