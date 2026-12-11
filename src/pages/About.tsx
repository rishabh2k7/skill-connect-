import { Link } from 'react-router-dom'
import { brand, principles, stats } from '../config/brand'

export default function About() {
  return (
    <div className="page page--about">
      <header className="page-intro">
        <span className="label">ABOUT / SC 001</span>
        <div className="page-intro__row">
          <h1 className="display">
            Good work
            <br />
            connects.
          </h1>
          <p>
            {brand.description} We are building the connective tissue for
            everyday work — with equal care for the person hiring and the person
            helping.
          </p>
        </div>
      </header>

      <section className="about-grid">
        <div className="about-statement">
          <span className="label">THE IDEA</span>
          <p className="display display--small">
            The better the brief, the better the match. The better the work, the
            stronger the next recommendation.
          </p>
        </div>
        <div className="about-copy">
          <p>
            Skill Connect is a two-sided marketplace for local and everyday
            work. Employers post a clear brief with a rate. Workers build a
            profile that travels with them. The platform pairs fit and
            availability with a record of people who show up.
          </p>
          <p>
            Ratings only arrive after a completed job. That single rule keeps
            reputation honest: a strong score is not bought or promised, it is
            earned in the real world.
          </p>
        </div>
      </section>

      <section className="section section--principles">
        <header className="section-head section-head--tight">
          <div>
            <span className="label">WHAT WE OPTIMIZE FOR</span>
            <h2 className="display display--small">
              Trust, not noise.
            </h2>
          </div>
        </header>
        <div className="principles">
          {principles.map((principle) => (
            <article key={principle.number} className="principle">
              <span className="principle__number">{principle.number}</span>
              <h3>{principle.title}</h3>
              <p>{principle.body}</p>
            </article>
          ))}
        </div>
        <div className="stats">
          {stats.map((stat) => (
            <div key={stat.label} className="stat">
              <strong>{stat.value}</strong>
              <span className="label">{stat.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="about-contact">
        <span className="label">SAY HELLO</span>
        <h2 className="display display--small">
          Building something local?
        </h2>
        <p>
          We would like to hear about the work that needs doing and the people
          who do it.
        </p>
        <a className="btn btn--solid" href="mailto:hello@skillconnect.local">
          HELLO@SKILLCONNECT.LOCAL
        </a>
        <Link className="text-link" to="/jobs">
          BROWSE THE OPEN BOARD ↗
        </Link>
      </section>
    </div>
  )
}
