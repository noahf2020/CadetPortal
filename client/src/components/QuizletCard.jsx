/**
 * QuizletCard.jsx
 *
 * The big "Cadet Quizlet" banner at the top of the home page. It shows what
 * the study decks can do and links to browsing decks (/quizlet) and making a
 * new deck (/quizlet/new).
 */

import { Link } from "react-router";

// The study modes a cadet can use on any deck. Shown as small tags in the banner.
const STUDY_MODES = ["Flashcards", "Learn", "Write", "Test", "Match"];

/**
 * QuizletCard - a large banner that promotes the study decks.
 * @returns The study decks banner (it stretches across the full grid width).
 */
function QuizletCard() {
  return (
    <section className="card wide quizlet-card">
      <div className="quizlet-card-text">
        <p className="card-label">Cadet Quizlet</p>
        <h2 className="quizlet-card-title">Study smarter for your next WPR.</h2>
        <p className="quizlet-card-description">
          Flashcard decks made by cadets. Search by class, instructor, or topic,
          or make your own deck in a few minutes.
        </p>

        {/* One small tag for each study mode */}
        <div className="quizlet-mode-list">
          {STUDY_MODES.map((modeName) => (
            <span key={modeName} className="quizlet-mode-tag">
              {modeName}
            </span>
          ))}
        </div>
      </div>

      <div className="quizlet-card-buttons">
        <Link to="/quizlet" className="button quizlet-big-button">
          Browse decks →
        </Link>
        <Link to="/quizlet/new" className="button secondary quizlet-big-button">
          + Make a deck
        </Link>
      </div>
    </section>
  );
}

export default QuizletCard;
