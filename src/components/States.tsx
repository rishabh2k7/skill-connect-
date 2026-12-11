import type { ReactNode } from 'react'

export function PageLoader({ label = 'LOADING' }: { label?: string }) {
  return (
    <div className="page-state page-state--loading" role="status">
      <span className="page-state__mark">SC</span>
      <span className="label">{label}</span>
    </div>
  )
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string
  body: string
  action?: ReactNode
}) {
  return (
    <div className="page-state">
      <span className="page-state__mark">∅</span>
      <h2 className="page-state__title">{title}</h2>
      <p className="page-state__body">{body}</p>
      {action ? <div className="page-state__action">{action}</div> : null}
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="page-state page-state--error" role="alert">
      <span className="page-state__mark">!</span>
      <h2 className="page-state__title">That did not load.</h2>
      <p className="page-state__body">{message}</p>
      {onRetry ? (
        <button type="button" className="btn btn--ghost" onClick={onRetry}>
          TRY AGAIN
        </button>
      ) : null}
    </div>
  )
}

export function SetupNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'setup-notice setup-notice--compact' : 'setup-notice'}>
      <span className="label">DEMO MODE / SUPABASE NOT CONNECTED</span>
      <p>
        Browsing uses the built-in demo listings. Add{' '}
        <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to{' '}
        <code>.env</code>, then run the migrations and functions in{' '}
        <code>supabase/</code> to enable accounts, saving and applications.
      </p>
    </div>
  )
}
