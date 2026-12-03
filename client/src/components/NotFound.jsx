/**
 * NotFound.jsx
 *
 * The page shown when the URL doesn't match any page in the portal
 * (for example a typo like /quizet). It links back to the main pages.
 */

import { Link } from "react-router";

/**
 * NotFound - a friendly "page not found" message.
 * @returns The not-found page.
 */
function NotFound() {
  return (
    <main className="page not-found">
      <p className="card-label">404</p>
      <h1 className="page-title">Page not found</h1>
      <p className="muted">There's no page at this address. It may have been moved, or the link has a typo.</p>
      <div className="not-found-buttons">
        <Link to="/" className="button">
          Go to the home page
        </Link>
        <Link to="/quizlet" className="button secondary">
          Browse study decks
        </Link>
      </div>
    </main>
  );
}

export default NotFound;
