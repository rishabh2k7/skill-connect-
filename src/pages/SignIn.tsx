import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { getSupabase } from '../lib/supabase'
import { useAuth } from '../lib/auth-context'
import type { UserRole } from '../data/types'
import { errorMessage } from '../lib/ui'
import { PageLoader, SetupNotice } from '../components/States'

type Mode = 'signin' | 'signup'

export default function SignIn() {
  const { configured, loading, user, profile } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [mode, setMode] = useState<Mode>('signin')
  const [role, setRole] = useState<UserRole>('worker')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const nextParam = new URLSearchParams(location.search).get('next')
  const next =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
      ? nextParam
      : profile?.role === 'employer'
        ? '/employer'
        : '/account'

  if (loading) return <PageLoader label="CHECKING YOUR SESSION" />
  if (user) return <Navigate to={next} replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (password.length < 6) {
      setError('Use a password with at least 6 characters.')
      return
    }

    const supabase = getSupabase()
    if (!supabase) {
      setError('Supabase is not configured yet.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              role,
              display_name: name.trim() || email.split('@')[0],
            },
          },
        })
        if (signUpError) throw signUpError

        if (data.session) {
          navigate(next === '/account' && role === 'employer' ? '/employer' : next, {
            replace: true,
          })
        } else {
          setMessage(
            'Account created. Check your email to confirm the address, then sign in.',
          )
          setMode('signin')
        }
        return
      }

      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
      if (signInError) throw signInError

      if (data.user) {
        const { data: signedInProfile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .maybeSingle()
        navigate(
          next === '/account' && signedInProfile?.role === 'employer'
            ? '/employer'
            : next,
          { replace: true },
        )
      }
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page page--auth">
      <div className="auth-layout">
        <section className="auth-aside">
          <span className="label">SC / 001</span>
          <h1 className="display">
            Good work
            <br />
            starts here.
          </h1>
          <p>
            One account for both sides of the board. Find dependable help, or
            find work that fits.
          </p>
          <ul className="auth-points">
            <li>
              <span>01</span> A clear brief and a fair rate.
            </li>
            <li>
              <span>02</span> A profile that travels with you.
            </li>
            <li>
              <span>03</span> Ratings earned after the work.
            </li>
          </ul>
        </section>

        <section className="auth-panel">
          <div className="auth-tabs" role="tablist" aria-label="Account mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={mode === 'signin' ? 'is-active' : ''}
              onClick={() => {
                setMode('signin')
                setError('')
                setMessage('')
              }}
            >
              SIGN IN
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={mode === 'signup' ? 'is-active' : ''}
              onClick={() => {
                setMode('signup')
                setError('')
                setMessage('')
              }}
            >
              CREATE ACCOUNT
            </button>
          </div>

          {!configured ? (
            <>
              <SetupNotice />
              <p className="form-note">
                The board still works in demo mode. Accounts, saving and
                applications switch on once Supabase is connected.
              </p>
            </>
          ) : (
            <form className="auth-form" onSubmit={submit}>
              {mode === 'signup' ? (
                <>
                  <div className="role-choice">
                    <span className="label">I AM HERE TO</span>
                    <div className="role-choice__options">
                      <button
                        type="button"
                        className={role === 'worker' ? 'is-active' : ''}
                        onClick={() => setRole('worker')}
                      >
                        <strong>FIND WORK</strong>
                        <span>Build a profile and apply</span>
                      </button>
                      <button
                        type="button"
                        className={role === 'employer' ? 'is-active' : ''}
                        onClick={() => setRole('employer')}
                      >
                        <strong>HIRE PEOPLE</strong>
                        <span>Post jobs and review applicants</span>
                      </button>
                    </div>
                  </div>

                  <label className="field">
                    <span className="label">YOUR NAME</span>
                    <input
                      type="text"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      autoComplete="name"
                      placeholder="How should we know you?"
                      maxLength={80}
                    />
                  </label>
                </>
              ) : null}

              <label className="field">
                <span className="label">EMAIL</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </label>

              <label className="field">
                <span className="label">PASSWORD</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder="At least 6 characters"
                />
              </label>

              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
              {message ? (
                <p className="form-success" role="status">
                  {message}
                </p>
              ) : null}

              <button
                type="submit"
                className="btn btn--solid btn--full"
                disabled={submitting}
              >
                {submitting
                  ? 'WORKING…'
                  : mode === 'signup'
                    ? 'CREATE MY ACCOUNT'
                    : 'SIGN IN'}
              </button>

              <p className="form-note">
                {mode === 'signin'
                  ? 'New here? Create an account to save jobs and apply.'
                  : 'By continuing you agree to the house rules: clear briefs, fair rates, show up.'}
              </p>
            </form>
          )}

          <div className="auth-panel__foot">
            <Link className="text-link" to="/jobs">
              ← BACK TO THE BOARD
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
