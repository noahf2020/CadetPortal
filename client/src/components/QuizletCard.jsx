/**
 * QuizletCard.jsx
 *
 * The big "Cadet Quizlet" banner at the top of the home page. It shows what
 * the study decks can do and links to browsing decks (/quizlet) and making a
 * new deck (/quizlet/new). If the cadet has studied decks in this browser,
 * it also lists the last few under "Pick up where you left off", with how
 * many cards they know in each.
 */

import { useState } from "react";
import { Link } from "react-router";
import { countKnownCards, loadRecentDecks } from "../studyHelpers.js";
import "../study.css";

// The study modes a cadet can use on any deck. Shown as small tags in the banner.
const STUDY_MODES = ["Flashcards", "Learn", "Write", "Test", "Match"];

// How many recent decks the banner lists.
const RECENT_DECKS_SHOWN = 3;

/**
 * QuizletCard - a large banner that promotes the study decks.
 * @returns The study decks banner (it stretches across the full grid width).
 */
function QuizletCard() {
  // The decks this browser studied most recently (read once, when the page opens).
  const [recentDecks] = useState(() => loadRecentDecks().slice(0, RECENT_DECKS_SHOWN));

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

        {recentDecks.length > 0 && <BannerRecentDecks decks={recentDecks} />}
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

/**
 * BannerRecentDecks - "Pick up where you left off": links to recent decks,
 * each with a thin bar showing how many cards the cadet knows.
 * @param {Object} props
 * @param {Array} props.decks - Recent deck summaries ({ id, title, course, card_count }).
 * @returns The list of recent decks.
 */
function BannerRecentDecks({ decks }) {
  return (
    <div className="banner-recent">
      <p className="banner-recent-label">Pick up where you left off</p>
      <div className="banner-recent-list">
        {decks.map((deck) => {
          const knownCount = countKnownCards(deck.id, deck.card_count);
          // Guard against a deck with 0 cards, so we never divide by zero.
          const knownPercent = deck.card_count > 0 ? Math.round((knownCount / deck.card_count) * 100) : 0;
          return (
            <Link key={deck.id} to={"/quizlet/" + deck.id} className="banner-recent-deck">
              <span className="banner-recent-course">{deck.course}</span>
              <span className="banner-recent-title">{deck.title}</span>
              <span className="banner-recent-known">
                {knownCount} / {deck.card_count} known
              </span>
              <span className="banner-recent-track" aria-hidden="true">
                <span className="banner-recent-fill" style={{ width: knownPercent + "%" }} />
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default QuizletCard;
