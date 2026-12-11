import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  getMyApplications,
  getOwnWorkerProfile,
  getSavedJobs,
  saveWorkerProfile,
  unsaveJob,
  updateDisplayName,
  uploadResume,
  type ApplicationWithJob,
} from '../data/repository'
import type { Job, WorkerProfile } from '../data/types'
import { useAuth } from '../lib/auth-context'
import {
  displayName as resolveDisplayName,
  errorMessage,
  initials,
  relativeDate,
  statusLabel,
} from '../lib/ui'
import { EmptyState, PageLoader, SetupNotice } from '../components/States'
import { JobCard } from '../components/JobCard'

export default function Account() {
  const {
    configured,
    loading,
    user,
    profile,
    profileLoading,
    refreshProfile,
    signOut,
  } = useAuth()

  const [worker, setWorker] = useState<WorkerProfile | null>(null)
  const [savedJobs, setSavedJobs] = useState<Job[]>([])
  const [applications, setApplications] = useState<ApplicationWithJob[]>([])
  const [dataLoading, setDataLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [name, setName] = useState('')
  const [headline, setHeadline] = useState('')
  const [bio, setBio] = useState('')
  const [skillsText, setSkillsText] = useState('')
  const [location, setLocation] = useState('')
  const [availability, setAvailability] = useState('')
  const [isPublic, setIsPublic] = useState(false)
  const [resumePath, setResumePath] = useState<string | null>(null)
  const [resumeFile, setResumeFile] = useState<File | null>(null)

  const [saving, setSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileSaved, setProfileSaved] = useState(false)
  const [savedError, setSavedError] = useState('')

  const role = profile?.role ?? 'worker'

  useEffect(() => {
    if (!configured || !user) return
    let active = true
    setDataLoading(true)
    setLoadError('')

    Promise.all([
      getSavedJobs(user.id),
      getOwnWorkerProfile(user.id).catch(() => null),
      role === 'worker' ? getMyApplications(user.id) : Promise.resolve([]),
    ])
      .then(([jobs, ownProfile, workerApplications]) => {
        if (!active) return
        setSavedJobs(jobs)
        setWorker(ownProfile)
        setApplications(workerApplications)
      })
      .catch((loadFailure: unknown) => {
        if (active) setLoadError(errorMessage(loadFailure))
      })
      .finally(() => {
        if (active) setDataLoading(false)
      })

    return () => {
      active = false
    }
  }, [configured, user, role])

  useEffect(() => {
    setName(profile?.display_name ?? '')
  }, [profile])

  useEffect(() => {
    if (!worker) return
    setHeadline(worker.headline ?? '')
    setBio(worker.bio ?? '')
    setSkillsText(worker.skills.join(', '))
    setLocation(worker.location ?? '')
    setAvailability(worker.availability ?? '')
    setIsPublic(worker.is_public)
    setResumePath(worker.resume_path)
  }, [worker])

  if (!configured) {
    return (
      <div className="page">
        <header className="page-intro">
          <span className="label">YOUR ACCOUNT</span>
          <h1 className="display">Accounts start with Supabase.</h1>
        </header>
        <SetupNotice />
        <Link className="btn btn--ghost" to="/jobs">
          KEEP BROWSING
        </Link>
      </div>
    )
  }

  if (loading || profileLoading) return <PageLoader label="LOADING YOUR ACCOUNT" />
  if (!user) {
    return <Navigate to="/sign-in?next=/account" replace />
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    setSaving(true)
    setProfileError('')
    setProfileSaved(false)

    if (resumeFile) {
      const allowed = [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ]
      if (!allowed.includes(resumeFile.type)) {
        setProfileError('Attach a PDF, DOC or DOCX resume.')
        setSaving(false)
        return
      }
      if (resumeFile.size > 5 * 1024 * 1024) {
        setProfileError('Resume files must be 5 MB or smaller.')
        setSaving(false)
        return
      }
    }

    try {
      let nextResumePath = resumePath
      if (resumeFile) nextResumePath = await uploadResume(resumeFile)

      await updateDisplayName(
        user.id,
        name.trim() || resolveDisplayName(null, user.email),
      )

      const saved = await saveWorkerProfile(user.id, {
        headline: headline.trim() || null,
        bio: bio.trim() || null,
        skills: skillsText
          .split(',')
          .map((skill) => skill.trim())
          .filter(Boolean)
          .filter((skill, index, all) => all.indexOf(skill) === index),
        location: location.trim() || null,
        availability: availability.trim() || null,
        is_public: isPublic,
        resume_path: nextResumePath,
      })

      setWorker(saved)
      setResumePath(saved.resume_path)
      setResumeFile(null)
      await refreshProfile()
      setProfileSaved(true)
    } catch (saveFailure: unknown) {
      setProfileError(errorMessage(saveFailure))
    } finally {
      setSaving(false)
    }
  }

  async function removeSaved(jobId: string) {
    if (!user) return
    setSavedError('')
    try {
      await unsaveJob(user.id, jobId)
      setSavedJobs((current) => current.filter((job) => job.id !== jobId))
    } catch (removeFailure: unknown) {
      setSavedError(errorMessage(removeFailure))
    }
  }

  const accountName = resolveDisplayName(profile?.display_name ?? name, user.email)
  const resumeName = resumePath?.split('/').pop() ?? null

  return (
    <div className="page page--account">
      <header className="account-head">
        <div className="account-head__identity">
          <span className="avatar avatar--large">{initials(accountName)}</span>
          <div>
            <span className="label">{role.toUpperCase()} ACCOUNT</span>
            <h1 className="display">{accountName}</h1>
            <p>{user.email}</p>
          </div>
        </div>
        <div className="account-head__actions">
          {role === 'employer' ? (
            <Link className="btn btn--ghost" to="/employer">
              EMPLOYER DASHBOARD
            </Link>
          ) : null}
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => void signOut()}
          >
            SIGN OUT
          </button>
        </div>
      </header>

      {loadError ? (
        <div className="inline-error" role="alert">
          {loadError}
        </div>
      ) : null}

      {role === 'employer' ? (
        <section className="account-banner">
          <div>
            <span className="label">HIRING</span>
            <h2 className="display display--small">Post the next clear brief.</h2>
            <p>
              Manage listings and review applicants from the employer
              dashboard.
            </p>
          </div>
          <div className="account-banner__actions">
            <Link className="btn btn--solid" to="/employer/jobs/new">
              POST A JOB
            </Link>
            <Link className="text-link" to="/employer">
              VIEW MY JOBS
            </Link>
          </div>
        </section>
      ) : (
        <section className="account-section">
          <header className="account-section__head">
            <div>
              <span className="label">01 / YOUR PROFILE</span>
              <h2 className="display display--small">What people see.</h2>
            </div>
            <span className="label">
              {isPublic ? 'PUBLIC IN THE DIRECTORY' : 'PRIVATE FOR NOW'}
            </span>
          </header>

          <form className="profile-form" onSubmit={saveProfile}>
            <div className="profile-form__grid">
              <label className="field">
                <span className="label">DISPLAY NAME</span>
                <input
                  type="text"
                  value={name}
                  maxLength={80}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your name"
                />
              </label>
              <label className="field">
                <span className="label">HEADLINE</span>
                <input
                  type="text"
                  value={headline}
                  maxLength={120}
                  onChange={(event) => setHeadline(event.target.value)}
                  placeholder="e.g. Licensed electrician, 8 years"
                />
              </label>
              <label className="field">
                <span className="label">PLACE</span>
                <input
                  type="text"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="City or remote"
                />
              </label>
              <label className="field">
                <span className="label">AVAILABILITY</span>
                <input
                  type="text"
                  value={availability}
                  onChange={(event) => setAvailability(event.target.value)}
                  placeholder="e.g. Available from next week"
                />
              </label>
            </div>

            <label className="field">
              <span className="label">SKILLS / COMMA SEPARATED</span>
              <input
                type="text"
                value={skillsText}
                onChange={(event) => setSkillsText(event.target.value)}
                placeholder="Rewiring, testing, consumer units"
              />
            </label>

            <label className="field">
              <span className="label">BIO</span>
              <textarea
                rows={5}
                value={bio}
                maxLength={4000}
                onChange={(event) => setBio(event.target.value)}
                placeholder="What you do, how you work, and what a good brief looks like."
              />
            </label>

            <label className="field field--file">
              <span className="label">RESUME</span>
              <input
                type="file"
                accept=".pdf,.doc,.docx"
                onChange={(event) =>
                  setResumeFile(event.target.files?.[0] ?? null)
                }
              />
              <span className="field__hint">
                {resumeName
                  ? `On file: ${resumeName}`
                  : 'PDF, DOC or DOCX / max 5 MB'}
              </span>
            </label>

            <label className="checkbox">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(event) => setIsPublic(event.target.checked)}
              />
              <span>
                <strong>Publish my profile</strong>
                <small>
                  Public profiles appear in the people directory and can be
                  matched to work.
                </small>
              </span>
            </label>

            {profileError ? (
              <p className="form-error" role="alert">
                {profileError}
              </p>
            ) : null}
            {profileSaved ? (
              <p className="form-success" role="status">
                Profile saved.
              </p>
            ) : null}

            <div className="profile-form__actions">
              <button type="submit" className="btn btn--solid" disabled={saving}>
                {saving ? 'SAVING…' : 'SAVE PROFILE'}
              </button>
              <Link className="text-link" to="/workers">
                VIEW THE DIRECTORY ↗
              </Link>
            </div>
          </form>
        </section>
      )}

      <section className="account-section">
        <header className="account-section__head">
          <div>
            <span className="label">02 / SAVED ROLES</span>
            <h2 className="display display--small">Keep the good ones close.</h2>
          </div>
          <span className="label">{savedJobs.length} SAVED</span>
        </header>

        {savedError ? (
          <div className="inline-error" role="alert">
            {savedError}
          </div>
        ) : null}

        {dataLoading ? (
          <PageLoader label="LOADING YOUR ROLES" />
        ) : savedJobs.length ? (
          <div className="job-grid job-grid--saved">
            {savedJobs.map((job, index) => (
              <JobCard
                key={job.id}
                job={job}
                index={index}
                saved
                onToggleSave={() => void removeSaved(job.id)}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="Nothing saved yet."
            body="Save roles from the board and they will wait for you here."
            action={
              <Link className="btn btn--ghost" to="/jobs">
                BROWSE THE BOARD
              </Link>
            }
          />
        )}
      </section>

      {role === 'worker' ? (
        <section className="account-section">
          <header className="account-section__head">
            <div>
              <span className="label">03 / APPLICATIONS</span>
              <h2 className="display display--small">Where you stand.</h2>
            </div>
            <span className="label">{applications.length} SENT</span>
          </header>

          {dataLoading ? (
            <PageLoader label="LOADING APPLICATIONS" />
          ) : applications.length ? (
            <div className="application-list">
              {applications.map((application) => (
                <article key={application.id} className="application-row">
                  <div>
                    <span className="label">
                      {relativeDate(application.created_at)}
                    </span>
                    <h3>
                      {application.job ? (
                        <Link to={`/jobs/${application.job.id}`}>
                          {application.job.title}
                        </Link>
                      ) : (
                        'Role no longer listed'
                      )}
                    </h3>
                    <p>{application.job?.company_name ?? 'Employer'}</p>
                  </div>
                  <span className={`status status--${application.status}`}>
                    {statusLabel(application.status)}
                  </span>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No applications yet."
              body="When a brief fits, send a short note. Your profile travels with it."
              action={
                <Link className="btn btn--ghost" to="/jobs">
                  FIND A ROLE
                </Link>
              }
            />
          )}
        </section>
      ) : null}
    </div>
  )
}
