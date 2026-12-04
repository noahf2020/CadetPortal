/**
 * Write.jsx
 *
 * The Write study mode. Cadets see a definition and type the matching term.
 * Answers are checked loosely (case, punctuation, and small typos are
 * forgiven). At the end of a round, cadets can retry just the cards they missed.
 */

import { useState } from "react";
import { shuffleCards, answerIsClose, normalizeAnswer } from "../studyHelpers.js";

/**
 * Write - quizzes the cadet by having them type each term.
 * @param {Object} props
 * @param {Array} props.cards - The deck's cards, each { term, definition }.
 * @returns The question, answer box, feedback, and end-of-round summary.
 */
function Write({ cards }) {
  // The cards in this round, in random order.
  const [roundCards, setRoundCards] = useState(() => shuffleCards(cards));
  // Which card in the round is being asked, starting at 0.
  const [currentIndex, setCurrentIndex] = useState(0);
  // What the cadet has typed in the answer box.
  const [typedAnswer, setTypedAnswer] = useState("");
  // null while answering; "correct" or "wrong" after the answer is checked.
  const [result, setResult] = useState(null);
  // How many cards in this round were answered correctly.
  const [correctCount, setCorrectCount] = useState(0);
  // The cards answered wrong in this round (for "Retry missed").
  const [missedCards, setMissedCards] = useState([]);

  const roundIsOver = currentIndex >= roundCards.length;
  const currentCard = roundCards[currentIndex];

  /** Check the typed answer against the current card's term. */
  function checkAnswer() {
    if (typedAnswer.trim() === "") {
      return; // ignore Enter on an empty box
    }
    if (answerIsClose(typedAnswer, currentCard.term)) {
      setResult("correct");
      setCorrectCount(correctCount + 1);
    } else {
      setResult("wrong");
      setMissedCards([...missedCards, currentCard]);
    }
  }

  /** The cadet says their "wrong" answer was really right: count it as correct. */
  function overrideAnswer() {
    setResult("correct");
    setCorrectCount(correctCount + 1);
    // Take this card back off the missed list (it was the last one added).
    setMissedCards(missedCards.slice(0, missedCards.length - 1));
  }

  /** Move on to the next card in the round. */
  function goToNextCard() {
    setCurrentIndex(currentIndex + 1);
    setTypedAnswer("");
    setResult(null);
  }

  /**
   * Start a new round.
   * @param {Array} cardsForRound - The cards to study this round.
   */
  function startRound(cardsForRound) {
    setRoundCards(shuffleCards(cardsForRound));
    setCurrentIndex(0);
    setTypedAnswer("");
    setResult(null);
    setCorrectCount(0);
    setMissedCards([]);
  }

  /**
   * Handle the form being submitted (the button or the Enter key).
   * The first Enter checks the answer; the second Enter moves on.
   * @param {Event} event - The form submit event.
   */
  function handleSubmit(event) {
    event.preventDefault(); // stop the browser from reloading the page
    if (result === null) {
      checkAnswer();
    } else {
      goToNextCard();
    }
  }

  // ----- End of the round: show the score and what to do next. -----
  if (roundIsOver) {
    return (
      <section className="card study-panel">
        <p className="card-label">Round complete</p>
        <p className="study-score">
          {correctCount} / {roundCards.length} correct
        </p>

        {missedCards.length > 0 && (
          <div className="missed-list">
            <p className="muted small">Cards to review:</p>
            {missedCards.map((card, index) => (
              <div key={index} className="term-row">
                <span className="term-word">{card.term}</span>
                <span>{card.definition}</span>
              </div>
            ))}
          </div>
        )}

        <div className="study-buttons">
          {missedCards.length > 0 && (
            <button className="button" onClick={() => startRound(missedCards)}>
              Retry {missedCards.length} missed
            </button>
          )}
          <button className="button secondary" onClick={() => startRound(cards)}>
            Start over
          </button>
        </div>
      </section>
    );
  }

  // The answer counted as correct but wasn't typed exactly (a small typo).
  const hadTypo =
    result === "correct" &&
    normalizeAnswer(typedAnswer) !== normalizeAnswer(currentCard.term);

  // ----- Asking a question. -----
  return (
    <section className="card study-panel">
      <div className="study-progress">
        <span className="card-label">Definition</span>
        <span className="muted small">
          {currentIndex + 1} / {roundCards.length}
        </span>
      </div>

      <p className="study-prompt">{currentCard.definition}</p>

      <form className="write-form" onSubmit={handleSubmit}>
        {/* key={currentIndex} makes a fresh box for each card, so autoFocus puts the cursor back in it. */}
        <input
          key={currentIndex}
          className="write-input"
          type="text"
          placeholder="Type the term"
          aria-label="Your answer"
          value={typedAnswer}
          onChange={(event) => setTypedAnswer(event.target.value)}
          readOnly={result !== null}
          autoFocus
        />
        <button className="button" type="submit">
          {result === null ? "Check" : "Next"}
        </button>
      </form>

      {/* role="status" makes screen readers announce the result.
          The box is always on the page so the change inside it gets announced. */}
      <div role="status">
        {result === "correct" && (
          <div className="feedback correct">
            Correct!
            {hadTypo && <span> The exact term is "{currentCard.term}".</span>}
          </div>
        )}

        {result === "wrong" && (
          <div className="feedback wrong">
            <div>
              The answer is <strong>{currentCard.term}</strong>
            </div>
            <button className="link-button" type="button" onClick={overrideAnswer}>
              I was right
            </button>
          </div>
        )}
      </div>

      {result !== null && <p className="muted small">Press Enter to continue.</p>}
    </section>
  );
}

export default Write;
