import { Link } from 'react-router-dom'
import type { Job } from '../data/types'
import { formatPay, timeAgo } from '../lib/search'
import { cx } from '../lib/ui'

interface JobCardProps {
  job: Job
  index?: number
  saved?: boolean
  onToggleSave?: () => void
  compact?: boolean
}

export function JobCard({
  job,
  index,
  saved = false,
  onToggleSave,
  compact = false,
}: JobCardProps) {
  const pay = formatPay(
    job.pay_min,
    job.pay_max,
    job.pay_currency,
    job.pay_period,
  )
  const category = job.category?.replace(/-/g, ' ') ?? 'open work'

  return (
    <article className={cx('job-card', compact && 'job-card--compact')}>
      <Link className="job-card__link" to={`/jobs/${job.id}`}>
        <div className="job-card__top">
          <span className="job-card__number">
            {typeof index === 'number' ? String(index + 1).padStart(2, '0') : 'SC'}
          </span>
          <span className="job-card__category">{category}</span>
          {job.is_demo ? <span className="job-card__demo">DEMO</span> : null}
        </div>

        <div className="job-card__body">
          <h3 className="job-card__title">{job.title}</h3>
          <p className="job-card__company">
            {job.company_name ?? 'Independent employer'}
          </p>
        </div>

        <dl className="job-card__meta">
          <div>
            <dt>PLACE</dt>
            <dd>{job.location ?? 'Flexible'}</dd>
          </div>
          <div>
            <dt>RATE</dt>
            <dd>{pay ?? 'On request'}</dd>
          </div>
          <div>
            <dt>TYPE</dt>
            <dd>{job.employment_type?.replace(/-/g, ' ') ?? 'Open'}</dd>
          </div>
        </dl>

        <div className="job-card__foot">
          <span className="label">{timeAgo(job.created_at)}</span>
          <span className="job-card__arrow" aria-hidden="true">
            ↗
          </span>
        </div>
      </Link>

      {onToggleSave ? (
        <button
          type="button"
          className={cx('save-button', saved && 'is-saved')}
          aria-pressed={saved}
          aria-label={saved ? `Unsave ${job.title}` : `Save ${job.title}`}
          onClick={onToggleSave}
        >
          {saved ? 'SAVED' : 'SAVE'}
        </button>
      ) : null}
    </article>
  )
}
