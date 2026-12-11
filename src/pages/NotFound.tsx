import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="page not-found">
      <span className="label">404 / OFF THE BOARD</span>
      <h1 className="display">
        This page
        <br />
        is not here.
      </h1>
      <p>
        The link may be broken, or the work may have moved on. The board is
        still open.
      </p>
      <div className="not-found__actions">
        <Link className="btn btn--solid" to="/jobs">
          BACK TO THE BOARD
        </Link>
        <Link className="btn btn--ghost" to="/">
          HOME
        </Link>
      </div>
    </div>
  )
}
