import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { createJob, getCategories, getJob, updateJob } from '../data/repository'
import type { Category, Job } from '../data/types'
import {
  ARRANGEMENTS,
  EMPLOYMENT_TYPES,
  EXPERIENCE_LEVELS,
} from '../lib/search'
import { useAuth } from '../lib/auth-context'
import { takeAssistantJobDraft } from '../lib/assistant'
import { errorMessage } from '../lib/ui'
import { RequireEmployer } from '../components/RequireEmployer'
import { EmptyState, ErrorState, PageLoader } from '../components/States'

const PAY_PERIODS = ['hour', 'day', 'week', 'month', 'year', 'project'] as const
const CURRENCIES = ['INR', 'USD', 'EUR'] as const

interface FormState {
  title: string
  companyName: string
  category: string
  location: string
  workArrangement: string
  employmentType: string
  experienceLevel: string
  payMin: string
  payMax: string
  payCurrency: string
  payPeriod: string
  description: string
  responsibilities: string
  requirements: string
  status: 'draft' | 'published' | 'closed'
}

const emptyForm: FormState = {
  title: '',
  companyName: '',
  category: '',
  location: '',
  workArrangement: '',
  employmentType: '',
  experienceLevel: '',
  payMin: '',
  payMax: '',
  payCurrency: 'INR',
  payPeriod: '',
  description: '',
  responsibilities: '',
  requirements: '',
  status: 'draft',
}

function jobToForm(job: Job): FormState {
  return {
    title: job.title,
    companyName: job.company_name ?? '',
    category: job.category ?? '',
    location: job.location ?? '',
    workArrangement: job.work_arrangement ?? '',
    employmentType: job.employment_type ?? '',
    experienceLevel: job.experience_level ?? '',
    payMin: job.pay_min != null ? String(job.pay_min) : '',
    payMax: job.pay_max != null ? String(job.pay_max) : '',
    payCurrency: job.pay_currency ?? 'INR',
    payPeriod: job.pay_period ?? '',
    description: job.description,
    responsibilities: job.responsibilities.join('\n'),
    requirements: job.requirements.join('\n'),
    status: job.status,
  }
}

function lines(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function numberOrNull(value: string): number | null {
  if (!value.trim()) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : Number.NaN
}

function JobFormInner() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const editing = Boolean(id)

  const [categories, setCategories] = useState<Category[]>([])
  const [job, setJob] = useState<Job | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    const assistantDraft = editing ? null : takeAssistantJobDraft()

    Promise.all([
      getCategories(),
      editing && id ? getJob(id) : Promise.resolve(null),
    ])
      .then(([categoryResult, loadedJob]) => {
        if (!active) return
        setCategories(categoryResult)
        if (loadedJob) {
          setJob(loadedJob)
          setForm(jobToForm(loadedJob))
        } else if (assistantDraft) {
          setForm({ ...emptyForm, ...assistantDraft })
        }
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
  }, [editing, id, location.key])

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaveError('')

    if (form.title.trim().length < 3) {
      setSaveError('Give the role a title of at least 3 characters.')
      return
    }
    if (form.description.trim().length < 20) {
      setSaveError('Describe the work in at least 20 characters.')
      return
    }

    const payMin = numberOrNull(form.payMin)
    const payMax = numberOrNull(form.payMax)
    if (
      (payMin !== null && Number.isNaN(payMin)) ||
      (payMax !== null && Number.isNaN(payMax))
    ) {
      setSaveError('Pay must be a number.')
      return
    }
    if (payMin !== null && payMax !== null && payMax < payMin) {
      setSaveError('The maximum pay must be at least the minimum pay.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        company_name: form.companyName.trim() || null,
        category: form.category || null,
        location: form.location.trim() || null,
        work_arrangement: form.workArrangement || null,
        employment_type: form.employmentType || null,
        experience_level: form.experienceLevel || null,
        pay_min: payMin,
        pay_max: payMax,
        pay_currency: form.payCurrency,
        pay_period: form.payPeriod || null,
        responsibilities: lines(form.responsibilities),
        requirements: lines(form.requirements),
        status: form.status,
      }

      if (editing && id) {
        await updateJob(id, payload)
      } else {
        await createJob(payload)
      }
      navigate('/employer')
    } catch (submitFailure: unknown) {
      setSaveError(errorMessage(submitFailure))
      setSaving(false)
    }
  }

  if (loading) return <PageLoader label="LOADING THE BRIEF" />
  if (loadError) return <ErrorState message={loadError} />
  if (editing && (!job || !user || job.posted_by !== user.id)) {
    return (
      <EmptyState
        title="You cannot edit this role."
        body="Only the employer who posted a listing can change it."
        action={
          <Link className="btn btn--ghost" to="/employer">
            BACK TO THE DASHBOARD
          </Link>
        }
      />
    )
  }

  const submitLabel = saving
    ? 'SAVING…'
    : form.status === 'draft'
      ? editing
        ? 'SAVE DRAFT'
        : 'SAVE AS DRAFT'
      : form.status === 'closed'
        ? 'CLOSE THIS JOB'
        : editing
          ? 'SAVE CHANGES'
          : 'PUBLISH THIS JOB'

  return (
    <div className="page page--job-form">
      <Link className="back-link" to="/employer">
        ← BACK TO THE DASHBOARD
      </Link>

      <header className="page-intro">
        <span className="label">{editing ? 'EDIT A ROLE' : 'POST A ROLE'}</span>
        <div className="page-intro__row">
          <h1 className="display">
            {editing ? 'Keep the brief clear.' : 'Start with a clear brief.'}
          </h1>
          <p>
            A good listing names the work, the rate and the place. That is what
            makes a good match possible.
          </p>
        </div>
      </header>

      <form className="job-form" onSubmit={submit}>
        <section className="form-section">
          <span className="label">01 / THE ROLE</span>
          <div className="form-grid">
            <label className="field field--wide">
              <span className="label">JOB TITLE</span>
              <input
                type="text"
                required
                value={form.title}
                maxLength={160}
                onChange={(event) => update('title', event.target.value)}
                placeholder="e.g. Weekend kitchen assistant"
              />
            </label>
            <label className="field">
              <span className="label">COMPANY</span>
              <input
                type="text"
                value={form.companyName}
                maxLength={120}
                onChange={(event) => update('companyName', event.target.value)}
                placeholder="Your business or your name"
              />
            </label>
            <label className="field">
              <span className="label">CATEGORY</span>
              <select
                value={form.category}
                onChange={(event) => update('category', event.target.value)}
              >
                <option value="">Choose a category</option>
                {categories.map((category) => (
                  <option key={category.slug} value={category.slug}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">PLACE</span>
              <input
                type="text"
                value={form.location}
                onChange={(event) => update('location', event.target.value)}
                placeholder="City, area or remote"
              />
            </label>
          </div>
        </section>

        <section className="form-section">
          <span className="label">02 / THE ARRANGEMENT</span>
          <div className="form-grid">
            <label className="field">
              <span className="label">WORK ARRANGEMENT</span>
              <select
                value={form.workArrangement}
                onChange={(event) => update('workArrangement', event.target.value)}
              >
                <option value="">Flexible</option>
                {ARRANGEMENTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">EMPLOYMENT TYPE</span>
              <select
                value={form.employmentType}
                onChange={(event) => update('employmentType', event.target.value)}
              >
                <option value="">Not specified</option>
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
                value={form.experienceLevel}
                onChange={(event) => update('experienceLevel', event.target.value)}
              >
                <option value="">Any level</option>
                {EXPERIENCE_LEVELS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="form-section">
          <span className="label">03 / THE RATE</span>
          <div className="form-grid form-grid--pay">
            <label className="field">
              <span className="label">MINIMUM PAY</span>
              <input
                type="number"
                min="0"
                step="any"
                value={form.payMin}
                onChange={(event) => update('payMin', event.target.value)}
                placeholder="0"
              />
            </label>
            <label className="field">
              <span className="label">MAXIMUM PAY</span>
              <input
                type="number"
                min="0"
                step="any"
                value={form.payMax}
                onChange={(event) => update('payMax', event.target.value)}
                placeholder="0"
              />
            </label>
            <label className="field">
              <span className="label">CURRENCY</span>
              <select
                value={form.payCurrency}
                onChange={(event) => update('payCurrency', event.target.value)}
              >
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">PAY PERIOD</span>
              <select
                value={form.payPeriod}
                onChange={(event) => update('payPeriod', event.target.value)}
              >
                <option value="">Not specified</option>
                {PAY_PERIODS.map((period) => (
                  <option key={period} value={period}>
                    Per {period}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="form-section">
          <span className="label">04 / THE BRIEF</span>
          <label className="field">
            <span className="label">DESCRIPTION</span>
            <textarea
              required
              rows={7}
              value={form.description}
              maxLength={20000}
              onChange={(event) => update('description', event.target.value)}
              placeholder="What needs doing, where it happens, and what a good outcome looks like."
            />
            <span className="field__hint">{form.description.length} / 20,000</span>
          </label>

          <div className="form-grid">
            <label className="field">
              <span className="label">RESPONSIBILITIES / ONE PER LINE</span>
              <textarea
                rows={5}
                value={form.responsibilities}
                onChange={(event) => update('responsibilities', event.target.value)}
                placeholder={'Prepare ingredients\nKeep the prep area clean'}
              />
            </label>
            <label className="field">
              <span className="label">REQUIREMENTS / ONE PER LINE</span>
              <textarea
                rows={5}
                value={form.requirements}
                onChange={(event) => update('requirements', event.target.value)}
                placeholder={'Available weekends\nReliable and punctual'}
              />
            </label>
          </div>
        </section>

        <section className="form-section">
          <span className="label">05 / PUBLISH</span>
          <div className="form-grid">
            <label className="field">
              <span className="label">STATUS</span>
              <select
                value={form.status}
                onChange={(event) =>
                  update('status', event.target.value as FormState['status'])
                }
              >
                <option value="draft">Draft — only visible to me</option>
                <option value="published">Published — on the open board</option>
                {editing ? (
                  <option value="closed">Closed — stop applications</option>
                ) : null}
              </select>
            </label>
          </div>

          {saveError ? (
            <p className="form-error" role="alert">
              {saveError}
            </p>
          ) : null}

          <div className="form-actions">
            <button type="submit" className="btn btn--solid" disabled={saving}>
              {submitLabel}
            </button>
            <Link className="btn btn--ghost" to="/employer">
              CANCEL
            </Link>
          </div>
        </section>
      </form>
    </div>
  )
}

export default function JobForm() {
  return (
    <RequireEmployer>
      <JobFormInner />
    </RequireEmployer>
  )
}
