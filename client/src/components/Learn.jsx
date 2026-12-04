/**
 * Learn.jsx
 *
 * The Learn study mode. It quizzes cadets in short rounds until they know
 * every card. Each card has a "level":
 *   0 = new           -> asked as multiple choice
 *   1 = getting there -> asked as a typed (written) answer
 *   2 = mastered      -> not asked again
 * A right answer moves a card up one level. A wrong answer drops it back to
 * level 0 and asks it again at the end of the same round.
 */

import { useState } from "react";
import { shuffleCards, makeChoices, answerIsClose } from "../studyHelpers.js";

// How many different cards are asked in one round.
const ROUND_SIZE = 7;
// The level at which a card counts as mastered.
const MASTERED_LEVEL = 2;
// How many options a multiple-choice question shows.
const CHOICE_COUNT = 4;

/**
 * makeStartingLevels - gives every card level 0 (new).
 * @param {Array} cards - The deck's cards.
 * @returns {Array} A list of zeros, one per card.
 */
function makeStartingLevels(cards) {
  const levels = [];
  for (let i = 0; i < cards.length; i++) {
    levels.push(0);
  }
  return levels;
}

/**
 * pickRoundCards - chooses which cards to ask in the next round.
 * @param {Array} levels - The level of each card.
 * @returns {Array} Up to ROUND_SIZE card numbers (indexes) that aren't mastered yet.
 */
function pickRoundCards(levels) {
  const notMastered = [];
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] < MASTERED_LEVEL) {
      notMastered.push(i);
    }
  }
  return shuffleCards(notMastered).slice(0, ROUND_SIZE);
}

/**
 * makeQuestion - decides how to ask about one card, based on its level.
 * @param {Array} cards - The deck's cards.
 * @param {Array} levels - The level of each card.
 * @param {number} cardIndex - Which card to ask about.
 * @returns {Object} { cardIndex, type: "choice" or "written", choices: [terms] }
 */
function makeQuestion(cards, levels, cardIndex) {
  const card = cards[cardIndex];
  const choices = makeChoices(cards, card, CHOICE_COUNT);

  // New cards get multiple choice, unless the deck is too small to make wrong options.
  if (levels[cardIndex] === 0 && choices.length > 1) {
    return { cardIndex: cardIndex, type: "choice", choices: choices };
  }
  return { cardIndex: cardIndex, type: "written", choices: [] };
}

/**
 * Learn - runs the Learn study mode.
 * @param {Object} props
 * @param {Array} props.cards - The deck's cards, each { term, definition }.
 * @returns The progress bar plus a question, a round summary, or a finished screen.
 */
function Learn({ cards }) {
  // The level (0, 1, or 2) of each card, in the same order as "cards".
  const [levels, setLevels] = useState(() => makeStartingLevels(cards));
  // The card numbers to ask this round. Missed cards get added to the end.
  const [roundQueue, setRoundQueue] = useState(() => pickRoundCards(levels));
  // How far through roundQueue we are.
  const [roundPosition, setRoundPosition] = useState(0);
  // The question being shown (kept in state so the choices don't reshuffle).
  const [question, setQuestion] = useState(() => makeQuestion(cards, levels, roundQueue[0]));
  // null while answering; "correct" or "wrong" after answering.
  const [result, setResult] = useState(null);
  // The option the cadet clicked (multiple choice only).
  const [chosenAnswer, setChosenAnswer] = useState("");
  // What the cadet typed (written questions only).
  const [typedAnswer, setTypedAnswer] = useState("");

  // Count the cards at each stage for the progress bar.
  let masteredCount = 0;
  let learningCount = 0;
  for (const level of levels) {
    if (level >= MASTERED_LEVEL) {
      masteredCount = masteredCount + 1;
    } else if (level > 0) {
      learningCount = learningCount + 1;
    }
  }
  const masteredPercent = Math.round((masteredCount / cards.length) * 100);
  const roundIsOver = roundPosition >= roundQueue.length;
  const allMastered = masteredCount === cards.length;

  /**
   * Save whether the current answer was right and update the card's level.
   * @param {boolean} isCorrect - true if the answer was right.
   */
  function recordAnswer(isCorrect) {
    const cardIndex = question.cardIndex;
    const newLevels = [...levels]; // copy, then change the copy
    if (isCorrect) {
      newLevels[cardIndex] = levels[cardIndex] + 1;
      setResult("correct");
    } else {
      newLevels[cardIndex] = 0;
      setRoundQueue([...roundQueue, cardIndex]); // ask it again later this round
      setResult("wrong");
    }
    setLevels(newLevels);
  }

  /**
   * Handle a click on one of the multiple-choice options.
   * @param {string} choice - The term that was clicked.
   */
  function answerChoice(choice) {
    if (result !== null) {
      return; // already answered
    }
    setChosenAnswer(choice);
    recordAnswer(choice === cards[question.cardIndex].term);
  }

  /** Check a typed answer. */
  function answerWritten() {
    if (typedAnswer.trim() === "") {
      return;
    }
    recordAnswer(answerIsClose(typedAnswer, cards[question.cardIndex].term));
  }

  /**
   * The cadet says a written answer marked wrong was really right.
   * Written questions are only asked at level 1, so "right" means mastered.
   */
  function overrideAnswer() {
    const newLevels = [...levels];
    newLevels[question.cardIndex] = MASTERED_LEVEL;
    setLevels(newLevels);
    // Remove the extra copy of this card that recordAnswer added to the round.
    setRoundQueue(roundQueue.slice(0, roundQueue.length - 1));
    setResult("correct");
  }

  /** Move on to the next question in the round. */
  function goToNextQuestion() {
    const nextPosition = roundPosition + 1;
    if (nextPosition < roundQueue.length) {
      setQuestion(makeQuestion(cards, levels, roundQueue[nextPosition]));
    }
    setRoundPosition(nextPosition);
    setResult(null);
    setChosenAnswer("");
    setTypedAnswer("");
  }

  /**
   * Start a new round using the given card levels.
   * @param {Array} levelsForRound - The level of each card.
   */
  function startRound(levelsForRound) {
    const newQueue = pickRoundCards(levelsForRound);
    setRoundQueue(newQueue);
    setRoundPosition(0);
    if (newQueue.length > 0) {
      setQuestion(makeQuestion(cards, levelsForRound, newQueue[0]));
    }
    setResult(null);
    setChosenAnswer("");
    setTypedAnswer("");
  }

  /** Forget all progress and start Learn from the beginning. */
  function startOver() {
    const freshLevels = makeStartingLevels(cards);
    setLevels(freshLevels);
    startRound(freshLevels);
  }

  /**
   * Handle the written-answer form (the button or the Enter key).
   * The first Enter checks the answer; the second Enter moves on.
   * @param {Event} event - The form submit event.
   */
  function handleWrittenSubmit(event) {
    event.preventDefault(); // stop the browser from reloading the page
    if (result === null) {
      answerWritten();
    } else {
      goToNextQuestion();
    }
  }

  /**
   * Pick the CSS class for a multiple-choice option, so that after answering
   * the right option turns green and a wrong pick turns red.
   * @param {string} choice - The option's term.
   * @returns {string} The class names for the option button.
   */
  function choiceClassName(choice) {
    if (result === null) {
      return "choice-button";
    }
    if (choice === cards[question.cardIndex].term) {
      return "choice-button correct";
    }
    if (choice === chosenAnswer) {
      return "choice-button wrong";
    }
    return "choice-button faded";
  }

  // The progress bar shows at the top of every Learn screen.
  const progressBar = (
    <div className="learn-progress">
      {/* role="progressbar" and the aria- values let screen readers read the bar's amount. */}
      <div
        className="progress-track"
        role="progressbar"
        aria-label="Terms mastered"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={masteredPercent}
      >
        <div className="progress-fill" style={{ width: masteredPercent + "%" }} />
      </div>
      <p className="muted small">
        {masteredCount} mastered · {learningCount} learning ·{" "}
        {cards.length - masteredCount - learningCount} new
      </p>
    </div>
  );

  // ----- Every card mastered. -----
  if (roundIsOver && allMastered) {
    return (
      <section className="card study-panel">
        {progressBar}
        <p className="study-score">You've mastered all {cards.length} terms!</p>
        <div className="study-buttons">
          <button className="button" onClick={startOver}>
            Start over
          </button>
        </div>
      </section>
    );
  }

  // ----- Between rounds. -----
  if (roundIsOver) {
    return (
      <section className="card study-panel">
        {progressBar}
        <p className="card-label">Round complete</p>
        <p className="study-score">
          {masteredCount} / {cards.length} mastered
        </p>
        <div className="study-buttons">
          {/* autoFocus lets the cadet press Enter to keep going. */}
          <button className="button" onClick={() => startRound(levels)} autoFocus>
            Continue
          </button>
          <button className="button secondary" onClick={startOver}>
            Start over
          </button>
        </div>
      </section>
    );
  }

  // ----- Asking a question. -----
  const currentCard = cards[question.cardIndex];

  return (
    <section className="card study-panel">
      {progressBar}

      <span className="card-label">
        {question.type === "choice" ? "Choose the term" : "Type the term"}
      </span>
      <p className="study-prompt">{currentCard.definition}</p>

      {question.type === "choice" && (
        <div className="choice-grid">
          {question.choices.map((choice) => (
            <button key={choice} className={choiceClassName(choice)} onClick={() => answerChoice(choice)}>
              {choice}
            </button>
          ))}
        </div>
      )}

      {question.type === "written" && (
        <form className="write-form" onSubmit={handleWrittenSubmit}>
          {/* key makes a fresh box for each question, so autoFocus puts the cursor back in it. */}
          <input
            key={roundPosition}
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
      )}

      {/* role="status" makes screen readers announce "Correct!" or the right answer.
          The box is always on the page so the change inside it gets announced. */}
      <div role="status">
        {result === "correct" && <div className="feedback correct">Correct!</div>}

        {result === "wrong" && (
          <div className="feedback wrong">
            <div>
              The answer is <strong>{currentCard.term}</strong>. You'll see this card again.
            </div>
            {question.type === "written" && (
              <button className="link-button" type="button" onClick={overrideAnswer}>
                I was right
              </button>
            )}
          </div>
        )}
      </div>

      {/* Multiple choice has no form, so it gets its own Continue button. */}
      {result !== null && question.type === "choice" && (
        <div className="study-buttons">
          <button className="button" onClick={goToNextQuestion} autoFocus>
            Continue
          </button>
        </div>
      )}
    </section>
  );
}

export default Learn;
