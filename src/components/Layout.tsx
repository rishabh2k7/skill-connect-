import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { brand, footer, nav } from '../config/brand'
import { useAuth } from '../lib/auth-context'
import { displayName, initials } from '../lib/ui'

type Theme = 'dark' | 'light'

function readTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
}

export function Layout() {
  const { configured, loading, user, profile, signOut } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [theme, setTheme] = useState<Theme>(readTheme)
  const location = useLocation()

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('sk-theme', theme)
    } catch {
      // Storage can be blocked; the theme still applies for this visit.
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'light' ? '#f2f0ea' : '#0a0a0a')
  }, [theme])

  const accountLabel = displayName(profile?.display_name, user?.email)

  return (
    <div className="site">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className="site-header">
        <div className="site-header__inner">
          <Link className="brandmark" to="/" aria-label="Skill Connect home">
            <span className="brandmark__mark">{brand.mark}</span>
            <span className="brandmark__name">{brand.name}</span>
          </Link>

          <nav className="primary-nav" aria-label="Primary">
            {nav.primary.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  isActive ? 'primary-nav__link is-active' : 'primary-nav__link'
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="site-header__actions">
            <button
              type="button"
              className="theme-toggle"
              onClick={() =>
                setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
              }
              aria-label={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              aria-pressed={theme === 'light'}
            >
              {theme === 'dark' ? (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
                </svg>
              )}
              <span className="theme-toggle__label">
                {theme === 'dark' ? 'LIGHT' : 'DARK'}
              </span>
            </button>

            <Link className="header-post" to={nav.post.to}>
              {nav.post.label}
            </Link>

            {loading ? (
              <span className="header-account header-account--muted">···</span>
            ) : user ? (
              <div className="header-user">
                <Link className="header-account" to={nav.account.to}>
                  <span className="header-account__mark">
                    {initials(accountLabel)}
                  </span>
                  <span className="header-account__label">ACCOUNT</span>
                </Link>
                <button
                  type="button"
                  className="header-signout"
                  onClick={() => void signOut()}
                >
                  SIGN OUT
                </button>
              </div>
            ) : (
              <Link className="header-account" to={nav.signIn.to}>
                {nav.signIn.label}
              </Link>
            )}

            <button
              type="button"
              className="menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="menu-toggle__bars" aria-hidden="true">
                <span />
                <span />
              </span>
              MENU
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav id="mobile-menu" className="mobile-menu" aria-label="Mobile">
            {nav.primary.map((item) => (
              <NavLink key={item.to} to={item.to} className="mobile-menu__link">
                {item.label}
              </NavLink>
            ))}
            <Link className="mobile-menu__link" to={nav.post.to}>
              {nav.post.label}
            </Link>
            <Link
              className="mobile-menu__link"
              to={user ? nav.account.to : nav.signIn.to}
            >
              {user ? 'ACCOUNT' : nav.signIn.label}
            </Link>
          </nav>
        ) : null}

        {!configured ? (
          <div className="demo-bar">
            <span className="demo-bar__tag">DEMO</span>
            <span>
              Browsing the built-in listings. Connect Supabase to enable
              accounts, saving and applications.
            </span>
          </div>
        ) : null}
      </header>

      <main id="main" className="site-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="site-footer__top">
          <div className="site-footer__statement">
            <span className="label">SC / 001</span>
            <p className="display display--small">
              Good work
              <br />
              connects.
            </p>
          </div>
          <div className="site-footer__links">
            {footer.map((item) => (
              <Link key={item.to} to={item.to}>
                {item.label}
              </Link>
            ))}
          </div>
          <div className="site-footer__meta">
            <span className="label">GET IN TOUCH</span>
            <a href="mailto:hello@skillconnect.local">hello@skillconnect.local</a>
            <span className="site-footer__note">
              A marketplace for the everyday jobs that keep life moving.
            </span>
          </div>
        </div>
        <div className="site-footer__bottom">
          <span>{brand.name} / 2026</span>
          <span>EVERY KIND OF WORK. ONE PLACE TO FIND IT.</span>
        </div>
      </footer>
    </div>
  )
}
