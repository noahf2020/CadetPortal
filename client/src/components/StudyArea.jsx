/**
 * StudyArea.jsx
 *
 * The study part of a deck page, used both for one deck and for several decks
 * studied together (see DeckView.jsx). It shows:
 *   - tabs for the study modes (Flashcards, Learn, Write, Test, Match),
 *   - a "Study" picker: all cards, starred cards, cards still being learned,
 *     or cards due for review (Match always uses every card, so its best time stays fair),
 *   - a switch to study definition-first (Flashcards only),
 *   - a list of every term with star buttons (Flashcards only, hidden until opened).
 *
 * Every card it gets has a "studyKey" that is unique even across several decks
 * (the deck id plus makeCardKey). Stars, "Got it" marks, and review dates are
 * owned by DeckView; this component only shows them and reports clicks.
 */

import { useState } from "react";
import Flashcards from "./Flashcards.jsx";
import Learn from "./Learn.jsx";
import Write from "./Write.jsx";
import Test from "./Test.jsx";
import Match from "./Match.jsx";

// The study mode tabs, in the order they appear.
const STUDY_MODES = [
  { id: "flashcards", label: "Flashcards" },
  { id: "learn", label: "Learn" },
  { id: "write", label: "Write" },
  { id: "test", label: "Test" },
  { id: "match", label: "Match" },
];

/**
 * makeFlashcards - turns cards into { front, back, key } cards for
 * Flashcards, so it doesn't need to know which way round they are.
 * @param {Array} cards - The cards, each { term, definition, studyKey }.
 * @param {boolean} definitionFirst - true to put the definition on the front.
 * @returns {Array} The cards, each { front, back, key }.
 */
function makeFlashcards(cards, definitionFirst) {
  const flashcards = [];
  for (const card of cards) {
    if (definitionFirst) {
      flashcards.push({ front: card.definition, back: card.term, key: card.studyKey });
    } else {
      flashcards.push({ front: card.term, back: card.definition, key: card.studyKey });
    }
  }
  return flashcards;
}

/**
 * pickCards - the cards to study, based on the "Study" picker.
 * @param {Array} cards - All the cards.
 * @param {string} cardFilter - "all", "starred", "learning", or "due".
 * @param {Array} starredKeys - studyKeys of the starred cards.
 * @param {Array} knownKeys - studyKeys of the cards marked "Got it".
 * @param {Array} dueKeys - studyKeys of the cards due for review today.
 * @returns {Array} The cards to study.
 */
function pickCards(cards, cardFilter, starredKeys, knownKeys, dueKeys) {
  if (cardFilter === "all") {
    return cards;
  }
  const pickedCards = [];
  for (const card of cards) {
    if (cardFilter === "starred" && starredKeys.includes(card.studyKey)) {
      pickedCards.push(card);
    }
    if (cardFilter === "learning" && !knownKeys.includes(card.studyKey)) {
      pickedCards.push(card);
    }
    if (cardFilter === "due" && dueKeys.includes(card.studyKey)) {
      pickedCards.push(card);
    }
  }
  return pickedCards;
}

/**
 * StudyArea - the study mode tabs, the "Study" picker, and the chosen mode.
 * @param {Object} props
 * @param {Array} props.cards - Every card, each { term, definition, studyKey }.
 * @param {Array} props.starredKeys - studyKeys of the starred cards.
 * @param {Array} props.knownKeys - studyKeys of the cards marked "Got it".
 * @param {Array} props.dueKeys - studyKeys of the cards due for review today.
 * @param {Function} props.onToggleStar - Called with a studyKey to star or unstar it.
 * @param {Function} props.onMarkCard - Called with (studyKey, true for "Got it" / false for "Still learning").
 * @param {string} props.initialFilter - The "Study" picker's first choice ("all" or "due").
 * @param {string} props.matchId - Names the saved best Match time (a deck id, or one for a combined set).
 * @param {string} props.testTitle - The title printed on a paper test.
 * @param {string} props.testCourse - The class printed on a paper test.
 * @returns The study area.
 */
function StudyArea({
  cards,
  starredKeys,
  knownKeys,
  dueKeys,
  onToggleStar,
  onMarkCard,
  initialFilter,
  matchId,
  testTitle,
  testCourse,
}) {
  // Which study mode is showing (an id from STUDY_MODES).
  const [studyMode, setStudyMode] = useState("flashcards");
  // true to show the definition first (Flashcards mode only).
  const [definitionFirst, setDefinitionFirst] = useState(false);
  // true when the "All terms" list is open. It starts closed so answers stay hidden.
  const [showingAllTerms, setShowingAllTerms] = useState(false);
  // Which cards to study: "all", "starred", "learning", or "due".
  const [cardFilter, setCardFilter] = useState(initialFilter);

  // The cards the chosen mode studies. Match always gets every card.
  const pickedCards = pickCards(cards, cardFilter, starredKeys, knownKeys, dueKeys);
  const flashcards = makeFlashcards(pickedCards, definitionFirst);
  const frontLabel = definitionFirst ? "Definition" : "Term";
  const backLabel = definitionFirst ? "Term" : "Definition";
  // Changing a mode's "key" makes React start it over from scratch, which is
  // what we want when the cadet changes which cards to study or flips the direction.
  // (Marking a card can take it out of the "due" or "still learning" list. That
  // doesn't restart the round: Flashcards keeps the cards it started with.)
  const modeKey = studyMode + "-" + cardFilter + "-" + definitionFirst;

  // The picker doesn't apply in Match, and an empty choice shows a message instead of a mode.
  const usesCardFilter = studyMode !== "match";
  const noCardsPicked = usesCardFilter && pickedCards.length === 0;
  const learningCount = cards.length - knownKeys.length;

  return (
    <>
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
                <option value="all">All cards ({cards.length})</option>
                <option value="due">🔁 Due for review ({dueKeys.length})</option>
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
          cards={flashcards}
          frontLabel={frontLabel}
          backLabel={backLabel}
          starredKeys={starredKeys}
          onToggleStar={onToggleStar}
          onMarkCard={onMarkCard}
        />
      )}
      {!noCardsPicked && studyMode === "learn" && <Learn key={modeKey} cards={pickedCards} />}
      {!noCardsPicked && studyMode === "write" && <Write key={modeKey} cards={pickedCards} />}
      {!noCardsPicked && studyMode === "test" && (
        <Test key={modeKey} cards={pickedCards} deckTitle={testTitle} course={testCourse} />
      )}
      {studyMode === "match" && <Match cards={cards} deckId={matchId} />}

      {/* The list of every term and definition. It is hidden until the cadet asks
          for it, and only offered in Flashcards mode, so it can't give away answers. */}
      {studyMode === "flashcards" && (
        <section className="card">
          <div className="terms-header">
            <p className="card-label">All terms ({cards.length})</p>
            <button
              className="button secondary"
              onClick={() => setShowingAllTerms(!showingAllTerms)}
              aria-expanded={showingAllTerms}
            >
              {showingAllTerms ? "Hide terms" : "Show terms"}
            </button>
          </div>
          {showingAllTerms &&
            cards.map((card) => (
              <TermRow
                key={card.studyKey}
                card={card}
                isStarred={starredKeys.includes(card.studyKey)}
                isKnown={knownKeys.includes(card.studyKey)}
                onToggleStar={() => onToggleStar(card.studyKey)}
              />
            ))}
        </section>
      )}
    </>
  );
}

/**
 * NoCardsMessage - shown instead of a study mode when the "Study" picker
 * leaves no cards (no stars yet, nothing due, or every card is already known).
 * @param {Object} props
 * @param {string} props.cardFilter - "starred", "learning", or "due".
 * @param {Function} props.onShowAll - Switches the picker back to all cards.
 * @returns The message card.
 */
function NoCardsMessage({ cardFilter, onShowAll }) {
  let message = "You've marked every card \"Got it\". Nice work!";
  if (cardFilter === "starred") {
    message = "No starred cards yet. Star hard cards with ☆ in Flashcards or in the All terms list.";
  }
  if (cardFilter === "due") {
    message =
      "Nothing is due for review right now. Cards you mark \"Got it\" or \"Still learning\" in " +
      "Flashcards come back here when it's time to review them: after 1 day, then 3, 7, 14, and 30.";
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

export default StudyArea;
