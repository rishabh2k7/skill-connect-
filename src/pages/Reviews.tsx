import { useState, type FormEvent } from 'react'
import { relativeDate } from '../lib/ui'

type ReviewRole = 'employer' | 'worker'

interface Review {
  id: string
  name: string
  role: ReviewRole
  rating: number
  body: string
  date: string
}

const STORAGE_KEY = 'sk-reviews'

const SEED_REVIEWS: Review[] = [
  {
    id: 'seed-1',
    name: 'Lena',
    role: 'employer',
    rating: 5,
    body: 'Showed up early and left the place better than they found it.',
    date: '2026-11-18',
  },
  {
    id: 'seed-2',
    name: 'Maya',
    role: 'worker',
    rating: 5,
    body: 'A fair brief, a clear rate, and a really good first match.',
    date: '2026-11-02',
  },
  {
    id: 'seed-3',
    name: 'Owen',
    role: 'employer',
    rating: 5,
    body: 'The rating made the decision feel less like a guess.',
    date: '2026-10-21',
  },
  {
    id: 'seed-4',
    name: 'Ananya Rao',
    role: 'worker',
    rating: 5,
    body: 'Clear job details and quick replies from the employer.',
    date: '2026-10-08',
  },
  {
    id: 'seed-5',
    name: 'Rohit Sharma',
    role: 'worker',
    rating: 5,
    body: 'Found a remote design role in my first week.',
    date: '2026-09-27',
  },
]

function isReview(value: unknown): value is Review {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.body === 'string' &&
    typeof item.date === 'string' &&
    (item.role === 'employer' || item.role === 'worker') &&
    typeof item.rating === 'number' &&
    item.rating >= 1 &&
    item.rating <= 5
  )
}

function loadLocalReviews(): Review[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isReview) : []
  } catch {
    return []
  }
}

export default function Reviews() {
  const [localReviews, setLocalReviews] = useState<Review[]>(loadLocalReviews)
  const [name, setName] = useState('')
  const [role, setRole] = useState<ReviewRole>('worker')
  const [rating, setRating] = useState('5')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const reviews = [...localReviews, ...SEED_REVIEWS]
  const average =
    reviews.reduce((total, review) => total + review.rating, 0) / reviews.length

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')

    const cleanName = name.trim()
    const cleanBody = body.trim()
    if (!cleanName) {
      setError('Add your name.')
      return
    }
    if (cleanBody.length < 10) {
      setError('Write at least 10 characters in your review.')
      return
    }

    const review: Review = {
      id: `local-${Date.now()}`,
      name: cleanName.slice(0, 60),
      role,
      rating: Math.min(5, Math.max(1, Number(rating) || 5)),
      body: cleanBody.slice(0, 600),
      date: new Date().toISOString().slice(0, 10),
    }

    const next = [review, ...localReviews]
    setLocalReviews(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // The review still shows for this visit if storage is blocked.
    }
    setName('')
    setBody('')
    setRating('5')
    setNotice('Thanks. Your review is added at the top.')
  }

  return (
    <div className="page page--reviews">
      <header className="page-intro">
        <span className="label">REVIEWS</span>
        <div className="page-intro__row">
          <h1 className="display">What people say.</h1>
          <p>
            {average.toFixed(1)} / 5 from {reviews.length}{' '}
            {reviews.length === 1 ? 'review' : 'reviews'}.
          </p>
        </div>
      </header>

      <div className="reviews-layout">
        <section aria-label="Community reviews">
          <div className="reviews-list">
            {reviews.map((review) => (
              <article key={review.id} className="review-card">
                <div className="review-card__top">
                  <strong>{review.rating.toFixed(1)}</strong>
                  <span aria-label={`${review.rating} out of 5 stars`}>
                    {'★'.repeat(review.rating)}
                    {'☆'.repeat(5 - review.rating)}
                  </span>
                </div>
                <p>“{review.body}”</p>
                <span className="label">
                  {review.name.toUpperCase()} / {review.role.toUpperCase()} /{' '}
                  {relativeDate(review.date).toUpperCase()}
                </span>
              </article>
            ))}
          </div>
        </section>

        <aside className="review-form-wrap">
          <span className="label">WRITE A REVIEW</span>
          <h2 className="display display--small">Share your experience.</h2>
          <form className="review-form" onSubmit={submit}>
            <label className="field">
              <span className="label">YOUR NAME</span>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Priya"
                maxLength={60}
                required
              />
            </label>
            <div className="review-form__row">
              <label className="field">
                <span className="label">I AM A</span>
                <select
                  value={role}
                  onChange={(event) => setRole(event.target.value as ReviewRole)}
                >
                  <option value="worker">Worker</option>
                  <option value="employer">Employer</option>
                </select>
              </label>
              <label className="field">
                <span className="label">RATING</span>
                <select value={rating} onChange={(event) => setRating(event.target.value)}>
                  <option value="5">5 — Great</option>
                  <option value="4">4 — Good</option>
                  <option value="3">3 — Okay</option>
                  <option value="2">2 — Poor</option>
                  <option value="1">1 — Bad</option>
                </select>
              </label>
            </div>
            <label className="field">
              <span className="label">YOUR REVIEW</span>
              <textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="What went well? What should others know?"
                maxLength={600}
                rows={5}
                required
              />
            </label>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            {notice ? (
              <p className="form-success" role="status">
                {notice}
              </p>
            ) : null}
            <button className="btn btn--solid" type="submit">
              POST REVIEW
            </button>
            <p className="form-note">Reviews you add are saved in this browser.</p>
          </form>
        </aside>
      </div>
    </div>
  )
}
