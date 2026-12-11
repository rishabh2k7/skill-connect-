import { useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { getSupabase } from '../lib/supabase'
import { useAuth } from '../lib/auth-context'
import { errorMessage } from '../lib/ui'
import { PageLoader, SetupNotice } from './States'

export function RequireEmployer({ children }: { children: ReactNode }) {
  const {
    configured,
    loading,
    user,
    profile,
    profileLoading,
    refreshProfile,
  } = useAuth()
  const location = useLocation()
  const [enabling, setEnabling] = useState(false)
  const [error, setError] = useState('')

  if (!configured) {
    return (
      <div className="page">
        <header className="page-intro">
          <span className="label">FOR EMPLOYERS</span>
          <h1 className="display">Employer tools need a backend.</h1>
        </header>
        <SetupNotice />
        <Link className="btn btn--ghost" to="/jobs">
          BROWSE THE BOARD
        </Link>
      </div>
    )
  }

  if (loading || profileLoading) return <PageLoader label="CHECKING YOUR ACCOUNT" />

  if (!user) {
    return (
      <Navigate
        to={`/sign-in?next=${encodeURIComponent(location.pathname)}`}
        replace
      />
    )
  }

  if (profile?.role !== 'employer') {
    async function enableEmployerMode() {
      const supabase = getSupabase()
      if (!supabase || !user) return
      setEnabling(true)
      setError('')
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ role: 'employer' })
        .eq('id', user.id)
      if (updateError) {
        setError(errorMessage(updateError))
        setEnabling(false)
        return
      }
      await refreshProfile()
      setEnabling(false)
    }

    return (
      <div className="page">
        <header className="page-intro">
          <span className="label">FOR EMPLOYERS</span>
          <h1 className="display">One account, both sides.</h1>
          <p className="page-intro__lede">
            Your account is currently set up to find work. Switch it to an
            employer account to post roles and review applicants.
          </p>
        </header>

        {error ? (
          <div className="inline-error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="gate-actions">
          <button
            type="button"
            className="btn btn--solid"
            disabled={enabling}
            onClick={() => void enableEmployerMode()}
          >
            {enabling ? 'SWITCHING…' : 'ENABLE EMPLOYER MODE'}
          </button>
          <Link className="btn btn--ghost" to="/account">
            BACK TO MY ACCOUNT
          </Link>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
