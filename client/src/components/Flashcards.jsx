/**
 * Flashcards.jsx
 *
 * The Flashcards study mode. Cadets see one card at a time, click it to
 * flip between the front and the back, and move to the next or
 * previous card. They can also shuffle the deck.
 *
 * Progress: after looking at a card, the cadet marks it "Got it" or
 * "Still learning" and moves on. At the end of the round they see how they
 * did and can study just the cards they're still learning. DeckView saves
 * the marks in the browser (see onMarkCard), so they show on deck tiles.
 *
 * Stars: the ☆ button stars a card, so DeckView can offer "Starred only".
 *
 * Keyboard: Space flips the card, Left / Right arrows move between cards,
 * 1 = Still learning, 2 = Got it, S = star.
 */

import { useEffect, useState } from "react";
import { shouldIgnoreKey, shuffleCards } from "../studyHelpers.js";

/**
 * Flashcards - shows a deck one card at a time.
 * @param {Object} props
 * @param {Array} props.cards - The cards, each { front, back, key } (key from makeCardKey).
 * @param {string} props.frontLabel - The small label on the front, e.g. "Term".
 * @param {string} props.backLabel - The small label on the back, e.g. "Definition".
 * @param {Array} props.starredKeys - The keys of the starred cards.
 * @param {Function} props.onToggleStar - Called with a card's key to star / unstar it.
 * @param {Function} props.onMarkCard - Called with (card key, true for "Got it" / false for "Still learning").
 * @returns The flashcard, its controls, and a progress counter (or the end-of-round summary).
 */
function Flashcards({ cards, frontLabel, backLabel, starredKeys, onToggleStar, onMarkCard }) {
  // The cards in the order they are being studied (normal, shuffled, or only missed ones).
  const [studyCards, setStudyCards] = useState(cards);
  // Which card is showing, starting at 0.
  const [currentIndex, setCurrentIndex] = useState(0);
  // true when the back of the card is showing.
  const [showingBack, setShowingBack] = useState(false);
  // Goes up by one every time a different card is shown. It is used as the
  // card's "key", so React draws a fresh card instead of animating the old one
  // back over, which would briefly show the new card's back.
  const [turnNumber, setTurnNumber] = useState(0);
  // This round's marks: { cardKey: true (Got it) or false (Still learning) }.
  const [roundMarks, setRoundMarks] = useState({});
  // true once the last card has been marked, to show the summary.
  const [roundIsOver, setRoundIsOver] = useState(false);

  const currentCard = studyCards[currentIndex];
  const isFirstCard = currentIndex === 0;
  const isLastCard = currentIndex === studyCards.length - 1;
  const isStarred = starredKeys.includes(currentCard.key);

  // Count this round's marks for the little tally above the card.
  let gotItCount = 0;
  let learningCount = 0;
  for (const card of studyCards) {
    if (roundMarks[card.key] === true) {
      gotItCount = gotItCount + 1;
    } else if (roundMarks[card.key] === false) {
      learningCount = learningCount + 1;
    }
  }

  /** Flip the current card to its other side. */
  function flipCard() {
    setShowingBack(!showingBack);
  }

  /**
   * Show a card, front side first.
   * @param {number} index - Which card to show.
   */
  function showCard(index) {
    setCurrentIndex(index);
    setShowingBack(false);
    setTurnNumber(turnNumber + 1);
  }

  /** Move to the next card. */
  function goToNextCard() {
    if (!isLastCard) {
      showCard(currentIndex + 1);
    }
  }

  /** Move back to the previous card. */
  function goToPreviousCard() {
    if (!isFirstCard) {
      showCard(currentIndex - 1);
    }
  }

  /**
   * Start a new round with the given cards, from the first card, with no marks.
   * @param {Array} newCards - The cards to study.
   */
  function startRound(newCards) {
    setStudyCards(newCards);
    setRoundMarks({});
    setRoundIsOver(false);
    showCard(0);
  }

  /** Shuffle all the cards and start again from the first one. */
  function shuffleDeck() {
    startRound(shuffleCards(cards));
  }

  /** Put all the cards back in their original order and start again. */
  function resetDeck() {
    startRound(cards);
  }

  /**
   * Mark the current card "Got it" or "Still learning", then go to the next
   * card (or show the summary after the last one).
   * @param {boolean} gotIt - true for "Got it", false for "Still learning".
   */
  function markCurrentCard(gotIt) {
    onMarkCard(currentCard.key, gotIt);
    setRoundMarks({ ...roundMarks, [currentCard.key]: gotIt });
    if (isLastCard) {
      setRoundIsOver(true);
    } else {
      showCard(currentIndex + 1);
    }
  }

  /** Start a round with only the cards that weren't marked "Got it". */
  function studyMissedCards() {
    const missedCards = [];
    for (const card of studyCards) {
      if (roundMarks[card.key] !== true) {
        missedCards.push(card);
      }
    }
    startRound(missedCards);
  }

  // Keyboard shortcuts. The listener is added when the component appears and
  // removed when it goes away (the "return" function below). It is re-added
  // whenever the values it uses change, so it always sees the latest state.
  useEffect(() => {
    /**
     * Run the matching action for a key press.
     * @param {KeyboardEvent} event - The key press.
     */
    function handleKeyDown(event) {
      if (shouldIgnoreKey(event) || roundIsOver) {
        return;
      }
      if (event.key === " ") {
        event.preventDefault(); // stop Space from scrolling the page
        flipCard();
      } else if (event.key === "ArrowRight") {
        goToNextCard();
      } else if (event.key === "ArrowLeft") {
        goToPreviousCard();
      } else if (event.key === "1") {
        markCurrentCard(false);
      } else if (event.key === "2") {
        markCurrentCard(true);
      } else if (event.key === "s" || event.key === "S") {
        onToggleStar(currentCard.key);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  // ----- End of the round: show how it went. -----
  if (roundIsOver) {
    const missedCount = studyCards.length - gotItCount;
    return (
      <section className="flashcards">
        <div className="card study-panel round-summary">
          <p className="card-label">Round finished</p>
          <h2 className="round-summary-title">
            {missedCount === 0 ? "You got every card! 🎉" : "You got " + gotItCount + " of " + studyCards.length}
          </h2>
          <div className="round-summary-counts">
            <span className="know-count known">✓ Got it: {gotItCount}</span>
            <span className="know-count learning">✗ Still learning: {missedCount}</span>
          </div>
          <div className="study-buttons">
            {missedCount > 0 && (
              <button className="button" onClick={studyMissedCards}>
                Study the {missedCount} I'm still learning
              </button>
            )}
            <button className="button secondary" onClick={shuffleDeck}>
              Shuffle all &amp; start over
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="flashcards">
      {/* Above the card: this round's tally and the star button. */}
      <div className="flashcard-toolbar">
        <span className="small">
          <span className="know-count known">✓ {gotItCount}</span>
          <span className="know-count learning">✗ {learningCount}</span>
        </span>
        <button
          type="button"
          className={isStarred ? "star-button starred" : "star-button"}
          onClick={() => onToggleStar(currentCard.key)}
          aria-pressed={isStarred}
          title="Star this card (S)"
        >
          {isStarred ? "★ Starred" : "☆ Star"}
        </button>
      </div>

      {/* The "flipped" class turns the card around to show the back side. */}
      <button
        key={turnNumber}
        className={showingBack ? "flashcard flipped" : "flashcard"}
        onClick={flipCard}
        aria-label={showingBack ? backLabel + ": " + currentCard.back : frontLabel + ": " + currentCard.front}
      >
        <div className="flashcard-inner">
          <div className="flashcard-face flashcard-front">
            <span className="carousel-category">{frontLabel}</span>
            <p>{currentCard.front}</p>
          </div>
          <div className="flashcard-face flashcard-back">
            <span className="carousel-category">{backLabel}</span>
            <p>{currentCard.back}</p>
          </div>
        </div>
      </button>

      {/* Mark the card, which also moves on to the next one. */}
      <div className="know-buttons">
        <button className="know-button learning" onClick={() => markCurrentCard(false)}>
          ✗ Still learning <span className="key-hint">1</span>
        </button>
        <button className="know-button known" onClick={() => markCurrentCard(true)}>
          ✓ Got it <span className="key-hint">2</span>
        </button>
      </div>
      <p className="muted small center-text">
        Click the card or press Space to flip it. ← → move without marking. S stars a card.
      </p>

      <div className="flashcard-controls">
        <button className="button secondary" onClick={resetDeck}>
          Reset
        </button>
        <button
          className="carousel-arrow dark"
          onClick={goToPreviousCard}
          disabled={isFirstCard}
          aria-label="Previous card"
        >
          ◀
        </button>
        <span className="flashcard-count">
          {currentIndex + 1} / {studyCards.length}
        </span>
        <button
          className="carousel-arrow dark"
          onClick={goToNextCard}
          disabled={isLastCard}
          aria-label="Next card"
        >
          ▶
        </button>
        <button className="button secondary" onClick={shuffleDeck}>
          Shuffle
        </button>
      </div>
    </section>
  );
}

export default Flashcards;
