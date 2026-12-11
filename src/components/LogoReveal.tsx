import { useEffect, useState } from 'react'

const REVEAL_MS = 2150

export function LogoReveal() {
  const [hidden, setHidden] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  useEffect(() => {
    if (hidden) return
    const timer = window.setTimeout(() => setHidden(true), REVEAL_MS)
    return () => window.clearTimeout(timer)
  }, [hidden])

  if (hidden) return null

  return (
    <div
      className="logo-reveal"
      aria-hidden="true"
      onClick={() => setHidden(true)}
    >
      <span className="logo-reveal__ghost">SC</span>
      <div className="logo-reveal__inner">
        <span className="logo-reveal__mark">SC</span>
        <span className="logo-reveal__word">
          <span>SKILL CONNECT</span>
        </span>
        <span className="logo-reveal__line" />
        <span className="logo-reveal__tag">GOOD WORK CONNECTS</span>
      </div>
      <span className="logo-reveal__code">SC / 001</span>
    </div>
  )
}
