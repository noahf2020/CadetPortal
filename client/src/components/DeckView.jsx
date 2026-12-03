/**
 * DeckView.jsx
 *
 * The page for one deck (URL "/quizlet/:deckId"). It shows:
 *   - the deck's details, with buttons to edit, copy, export, or link to the deck,
 *   - how many cards the cadet has marked "Got it" (a progress bar),
 *   - a study mode (Flashcards, Learn, Write, Test, or Match), picked with tabs,
 *   - a "Study" picker: all cards, starred cards only, or cards still being learned
 *     (Match always uses every card, so its best time stays fair),
 *   - a switch to study definition-first instead of term-first (Flashcards only),
 *   - a list of every term with star buttons (Flashcards mode only, hidden until opened).
 * The data comes from GET /api/decks/:deckId
 * Stars and "Got it" progress are saved in this browser (see studyHelpers.js).
 */

import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import Flashcards from "./Flashcards.jsx";
import Learn from "./Learn.jsx";
import Write from "./Write.jsx";
import Test from "./Test.jsx";
import Match from "./Match.jsx";
import {
  addOrRemoveKey,
  copyTextToClipboard,
  downloadTextFile,
  keepKeysInDeck,
  loadKnownCards,
  loadStarredCards,
  makeCardKey,
  makeDeckText,
  rememberRecentDeck,
  saveKnownCards,
  saveStarredCards,
} from "../studyHelpers.js";
import { fetchJson } from "../api.js";
import "../study.css";

// The study mode tabs, in the order they appear.
const STUDY_MODES = [
  { id: "flashcards", label: "Flashcards" },
  { id: "learn", label: "Learn" },
  { id: "write", label: "Write" },
  { id: "test", label: "Test" },
  { id: "match", label: "Match" },
];

/**
 * makeStudyCards - turns the deck's cards into { front, back, key } cards for
 * Flashcards, so it doesn't need to know which way round they are.
 * @param {Array} cards - The deck's cards, each { term, definition }.
 * @param {boolean} definitionFirst - true to put the definition on the front.
 * @returns {Array} The cards, each { front, back, key }.
 */
function makeStudyCards(cards, definitionFirst) {
  const studyCards = [];
  for (const card of cards) {
    const key = makeCardKey(card);
    if (definitionFirst) {
      studyCards.push({ front: card.definition, back: card.term, key: key });
    } else {
      studyCards.push({ front: card.term, back: card.definition, key: key });
    }
  }
  return studyCards;
}

/**
 * pickCards - the cards to study, based on the "Study" picker.
 * @param {Array} cards - All the deck's cards.
 * @param {string} cardFilter - "all", "starred", or "learning".
 * @param {Array} starredKeys - Keys of the starred cards.
 * @param {Array} knownKeys - Keys of the cards marked "Got it".
 * @returns {Array} The cards to study.
 */
function pickCards(cards, cardFilter, starredKeys, knownKeys) {
  if (cardFilter === "all") {
    return cards;
  }
  const pickedCards = [];
  for (const card of cards) {
    const key = makeCardKey(card);
    if (cardFilter === "starred" && starredKeys.includes(key)) {
      pickedCards.push(card);
    }
    if (cardFilter === "learning" && !knownKeys.includes(key)) {
      pickedCards.push(card);
    }
  }
  return pickedCards;
}

/**
 * DeckView - loads one deck from the server and shows it.
 * @returns The deck page.
 */
function DeckView() {
  // The deck id from the URL, e.g. "2" for /quizlet/2.
  const { deckId } = useParams();
  // The deck data. It is null until the server responds.
  const [deck, setDeck] = useState(null);
  // An error message if the deck could not be loaded.
  const [errorMessage, setErrorMessage] = useState("");
  // Which study mode is showing (an id from STUDY_MODES).
  const [studyMode, setStudyMode] = useState("flashcards");
  // true to show the definition first (Flashcards mode only).
  const [definitionFirst, setDefinitionFirst] = useState(false);
  // true when the "All terms" list is open. It starts closed so answers stay hidden.
  const [showingAllTerms, setShowingAllTerms] = useState(false);
  // Which cards to study: "all", "starred", or "learning".
  const [cardFilter, setCardFilter] = useState("all");
  // Keys (see makeCardKey) of the starred cards and of the cards marked "Got it".
  const [starredKeys, setStarredKeys] = useState([]);
  const [knownKeys, setKnownKeys] = useState([]);
  // A message after clicking "Copy link", e.g. "Link copied!"
  const [copyMessage, setCopyMessage] = useState("");

  // Ask the server for this deck when the page appears (or the id changes).
  useEffect(() => {
    fetchJson("/api/decks/" + deckId)
      .then((data) => {
        setDeck(data);
        // Add it to "Recently studied" on the study decks page (saved in this browser).
        rememberRecentDeck(data);
        // Load the saved stars and progress, dropping any for cards that were
        // edited or deleted since, and save the tidied lists back.
        const savedStars = keepKeysInDeck(loadStarredCards(data.id), data.cards);
        const savedKnown = keepKeysInDeck(loadKnownCards(data.id), data.cards);
        saveStarredCards(data.id, savedStars);
        saveKnownCards(data.id, savedKnown);
        setStarredKeys(savedStars);
        setKnownKeys(savedKnown);
      })
      // e.g. "Deck not found." (404) or "Couldn't reach the server..."
      .catch((error) => setErrorMessage("Couldn't load this deck. " + error.message));
  }, [deckId]);

  if (errorMessage !== "") {
    return (
      <main className="page">
        <Link to="/quizlet" className="back-link">← All decks</Link>
        <p className="error-message" role="alert">{errorMessage}</p>
      </main>
    );
  }

  if (deck === null) {
    return (
      <main className="page">
        <p className="muted">Loading...</p>
      </main>
    );
  }

  /** Download the deck as a tab-separated .txt file (the same format the editor imports). */
  function exportDeck() {
    // Remove characters that aren't allowed in file names, like / and ?.
    const safeTitle = deck.title.replace(/[\\/:*?"<>|]+/g, "").trim();
    downloadTextFile((safeTitle || "deck") + ".txt", makeDeckText(deck.cards));
  }

  /** Copy this deck's web address, to send to classmates. */
  function copyDeckLink() {
    const deckLink = window.location.origin + "/quizlet/" + deck.id;
    copyTextToClipboard(deckLink)
      .then(() => setCopyMessage("Link copied!"))
      // If the browser blocks copying, show the link so it can be copied by hand.
      .catch(() => setCopyMessage("Copy this link: " + deckLink));
  }

  /**
   * Star or unstar a card, and save the change in this browser.
   * @param {string} cardKey - The card's key (from makeCardKey).
   */
  function toggleStar(cardKey) {
    const isStarred = starredKeys.includes(cardKey);
    const newStarredKeys = addOrRemoveKey(starredKeys, cardKey, !isStarred);
    setStarredKeys(newStarredKeys);
    saveStarredCards(deck.id, newStarredKeys);
  }

  /**
   * Mark a card "Got it" or "Still learning", and save it in this browser.
   * @param {string} cardKey - The card's key (from makeCardKey).
   * @param {boolean} gotIt - true for "Got it", false for "Still learning".
   */
  function markCard(cardKey, gotIt) {
    const newKnownKeys = addOrRemoveKey(knownKeys, cardKey, gotIt);
    setKnownKeys(newKnownKeys);
    saveKnownCards(deck.id, newKnownKeys);
  }

  /** Forget every "Got it" mark for this deck. */
  function resetProgress() {
    setKnownKeys([]);
    saveKnownCards(deck.id, []);
  }

  // The cards the chosen mode studies. Match always gets every card.
  const pickedCards = pickCards(deck.cards, cardFilter, starredKeys, knownKeys);
  const studyCards = makeStudyCards(pickedCards, definitionFirst);
  const frontLabel = definitionFirst ? "Definition" : "Term";
  const backLabel = definitionFirst ? "Term" : "Definition";
  // Changing a mode's "key" makes React start it over from scratch, which is
  // what we want when the cadet changes which cards to study or flips the direction.
  const modeKey = studyMode + "-" + cardFilter + "-" + definitionFirst;

  // Numbers for the progress bar and the "Study" picker.
  const knownCount = knownKeys.length;
  const learningCount = deck.cards.length - knownCount;
  const knownPercent = Math.round((knownCount / deck.cards.length) * 100);
  // The picker doesn't apply in Match, and an empty choice shows a message instead of a mode.
  const usesCardFilter = studyMode !== "match";
  const noCardsPicked = usesCardFilter && pickedCards.length === 0;

  return (
    <main className="page">
      <Link to="/quizlet" className="back-link">← All decks</Link>

      <div className="quizlet-header">
        <div>
          <h1 className="page-title">{deck.title}</h1>
          <div className="chips">
            {/* The class chip opens every deck for that class. */}
            <Link to={"/quizlet?course=" + encodeURIComponent(deck.course)} className="chip chip-link">
              {deck.course}
            </Link>
            {deck.instructor !== "" && <span className="chip">{deck.instructor}</span>}
          </div>
          <p className="muted">{deck.description}</p>
        </div>
        <div className="deck-actions">
          <Link to={"/quizlet/" + deck.id + "/edit"} className="button secondary">
            Edit deck
          </Link>
          {/* "state" passes the deck to the new-deck form, which fills itself in with it. */}
          <Link to="/quizlet/new" state={{ copyFrom: deck }} className="button secondary">
            Make a copy
          </Link>
          <button className="button secondary" onClick={exportDeck}>
            Export .txt
          </button>
          <button className="button secondary" onClick={copyDeckLink}>
            🔗 Copy link
          </button>
        </div>
      </div>
      {copyMessage !== "" && <p className="muted small copy-message" aria-live="polite">{copyMessage}</p>}

      {/* How much of the deck the cadet knows, from their "Got it" marks. */}
      <div className="deck-progress">
        <div className="deck-progress-text">
          <span>
            You know <strong>{knownCount}</strong> of {deck.cards.length} cards
            {knownCount === 0 && <span className="muted"> · mark cards "Got it" in Flashcards</span>}
          </span>
          {knownCount > 0 && (
            <button type="button" className="text-button" onClick={resetProgress}>
              Reset progress
            </button>
          )}
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: knownPercent + "%" }} />
        </div>
      </div>

      <div className="study-options">
        {/* Tabs to switch between study modes. The chosen tab gets the "active" class. */}
        <div className="mode-tabs" role="tablist" aria-label="Study mode">
          {STUDY_MODES.map((mode) => (
            <button
              key={mode.id}
              role="tab"
              aria-selected={studyMode === mode.id}
              className={studyMode === mode.id ? "mode-tab active" : "mode-tab"}
              onClick={() => setStudyMode(mode.id)}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="study-switches">
          {usesCardFilter && (
            <label className="card-filter-label">
              Study
              <select value={cardFilter} onChange={(event) => setCardFilter(event.target.value)}>
                <option value="all">All cards ({deck.cards.length})</option>
                <option value="starred">⭐ Starred ({starredKeys.length})</option>
                <option value="learning">Still learning ({learningCount})</option>
              </select>
            </label>
          )}
          {/* The direction switch only applies to Flashcards. */}
          {studyMode === "flashcards" && (
            <label className="toggle-label">
              <input
                type="checkbox"
                checked={definitionFirst}
                onChange={(event) => setDefinitionFirst(event.target.checked)}
              />
              Show definition first
            </label>
          )}
        </div>
      </div>

      {noCardsPicked && <NoCardsMessage cardFilter={cardFilter} onShowAll={() => setCardFilter("all")} />}

      {/* Show only the chosen study mode. Flashcards gets { front, back, key } cards;
          the other modes use { term, definition } cards directly. */}
      {!noCardsPicked && studyMode === "flashcards" && (
        <Flashcards
          key={modeKey}
          cards={studyCards}
          frontLabel={frontLabel}
          backLabel={backLabel}
          starredKeys={starredKeys}
          onToggleStar={toggleStar}
          onMarkCard={markCard}
        />
      )}
      {!noCardsPicked && studyMode === "learn" && <Learn key={modeKey} cards={pickedCards} />}
      {!noCardsPicked && studyMode === "write" && <Write key={modeKey} cards={pickedCards} />}
      {!noCardsPicked && studyMode === "test" && (
        <Test key={modeKey} cards={pickedCards} deckTitle={deck.title} course={deck.course} />
      )}
      {studyMode === "match" && <Match cards={deck.cards} deckId={deck.id} />}

      {/* The list of every term and definition. It is hidden until the cadet asks
          for it, and only offered in Flashcards mode, so it can't give away answers. */}
      {studyMode === "flashcards" && (
        <section className="card">
          <div className="terms-header">
            <p className="card-label">All terms ({deck.cards.length})</p>
            <button
              className="button secondary"
              onClick={() => setShowingAllTerms(!showingAllTerms)}
              aria-expanded={showingAllTerms}
            >
              {showingAllTerms ? "Hide terms" : "Show terms"}
            </button>
          </div>
          {showingAllTerms &&
            deck.cards.map((card, index) => (
              <TermRow
                key={index}
                card={card}
                isStarred={starredKeys.includes(makeCardKey(card))}
                isKnown={knownKeys.includes(makeCardKey(card))}
                onToggleStar={() => toggleStar(makeCardKey(card))}
              />
            ))}
        </section>
      )}
    </main>
  );
}

/**
 * NoCardsMessage - shown instead of a study mode when the "Study" picker
 * leaves no cards (no stars yet, or every card is already known).
 * @param {Object} props
 * @param {string} props.cardFilter - "starred" or "learning".
 * @param {Function} props.onShowAll - Switches the picker back to all cards.
 * @returns The message card.
 */
function NoCardsMessage({ cardFilter, onShowAll }) {
  let message = "You've marked every card \"Got it\". Nice work!";
  if (cardFilter === "starred") {
    message = "No starred cards yet. Star hard cards with ☆ in Flashcards or in the All terms list.";
  }
  return (
    <section className="card study-panel center-text">
      <p>{message}</p>
      <button className="button secondary" onClick={onShowAll}>
        Study all cards
      </button>
    </section>
  );
}

/**
 * TermRow - one row of the "All terms" list, with a star button and a ✓ if known.
 * @param {Object} props
 * @param {Object} props.card - The card, { term, definition }.
 * @param {boolean} props.isStarred - true if the card is starred.
 * @param {boolean} props.isKnown - true if the card is marked "Got it".
 * @param {Function} props.onToggleStar - Stars or unstars the card.
 * @returns The row.
 */
function TermRow({ card, isStarred, isKnown, onToggleStar }) {
  return (
    <div className="term-row term-row-starrable">
      <span className="term-word">
        {card.term}
        {isKnown && <span className="known-check" title="You marked this card Got it"> ✓</span>}
      </span>
      <span>{card.definition}</span>
      <button
        type="button"
        className={isStarred ? "star-icon starred" : "star-icon"}
        onClick={onToggleStar}
        aria-pressed={isStarred}
        aria-label={(isStarred ? "Unstar " : "Star ") + card.term}
        title={isStarred ? "Unstar" : "Star"}
      >
        {isStarred ? "★" : "☆"}
      </button>
    </div>
  );
}

export default DeckView;
