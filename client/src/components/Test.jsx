/**
 * Test.jsx
 *
 * The Test study mode. Cadets pick how many questions they want and which
 * kinds (multiple choice, true/false, written). They answer the whole test
 * on one page, then submit it to see their score and the right answers.
 * They can also print the test on paper (see PrintableTest.jsx).
 */

import { useEffect, useRef, useState } from "react";
import { shuffleCards, makeChoices, answerIsClose } from "../studyHelpers.js";
import PrintableTest from "./PrintableTest.jsx";

// How many options a multiple-choice question shows.
const CHOICE_COUNT = 4;

/**
 * makeTrueFalseQuestion - pairs a term with either its real definition or a
 * different card's definition (about half the time each).
 * @param {Array} cards - All cards in the deck.
 * @param {Object} card - The card the question is about.
 * @returns {Object} A true/false question.
 */
function makeTrueFalseQuestion(cards, card) {
  // Find definitions from other cards that we could show as a "false" pairing.
  const otherDefinitions = [];
  for (const otherCard of cards) {
    if (otherCard.definition !== card.definition) {
      otherDefinitions.push(otherCard.definition);
    }
  }

  const showWrongDefinition = otherDefinitions.length > 0 && Math.random() < 0.5;
  if (showWrongDefinition) {
    const randomIndex = Math.floor(Math.random() * otherDefinitions.length);
    return { card: card, type: "truefalse", shownDefinition: otherDefinitions[randomIndex], isTrue: false };
  }
  return { card: card, type: "truefalse", shownDefinition: card.definition, isTrue: true };
}

/**
 * makeTestQuestion - builds one question of the given type about a card.
 * @param {Array} cards - All cards in the deck.
 * @param {Object} card - The card the question is about.
 * @param {string} type - "choice", "truefalse", or "written".
 * @returns {Object} The question.
 */
function makeTestQuestion(cards, card, type) {
  if (type === "choice") {
    const choices = makeChoices(cards, card, CHOICE_COUNT);
    // A deck with only one term can't make wrong options, so ask it as written instead.
    if (choices.length > 1) {
      return { card: card, type: "choice", choices: choices };
    }
  }
  if (type === "truefalse") {
    return makeTrueFalseQuestion(cards, card);
  }
  return { card: card, type: "written" };
}

/**
 * makeTest - builds a whole test.
 * @param {Array} cards - All cards in the deck.
 * @param {number} questionCount - How many questions to ask.
 * @param {Array} types - The question types to use, e.g. ["choice", "written"].
 * @returns {Array} The questions, each about a different card.
 */
function makeTest(cards, questionCount, types) {
  const pickedCards = shuffleCards(cards).slice(0, questionCount);
  const questions = [];
  for (const card of pickedCards) {
    // Give each question a random type from the ones the cadet picked.
    const type = types[Math.floor(Math.random() * types.length)];
    questions.push(makeTestQuestion(cards, card, type));
  }
  return questions;
}

/**
 * answerIsRight - grades one answer.
 * @param {Object} question - The question.
 * @param {string} answer - The cadet's answer ("" if they skipped it).
 * @returns {boolean} true if the answer is right.
 */
function answerIsRight(question, answer) {
  if (question.type === "choice") {
    return answer === question.card.term;
  }
  if (question.type === "truefalse") {
    const correctAnswer = question.isTrue ? "true" : "false";
    return answer === correctAnswer;
  }
  return answerIsClose(answer, question.card.term);
}

/**
 * Test - runs the Test study mode.
 * @param {Object} props
 * @param {Array} props.cards - The deck's cards, each { term, definition }.
 * @param {string} props.deckTitle - The deck's title (printed at the top of a paper test).
 * @param {string} props.course - The deck's class (printed at the top of a paper test).
 * @returns The test setup form, the test itself, the graded test, or the paper test.
 */
function Test({ cards, deckTitle, course }) {
  // "setup" (choosing options), "taking" (answering), "graded" (showing results),
  // or "printing" (the paper version).
  const [phase, setPhase] = useState("setup");
  // Setup options.
  const [questionCount, setQuestionCount] = useState(Math.min(10, cards.length));
  const [useChoice, setUseChoice] = useState(true);
  const [useTrueFalse, setUseTrueFalse] = useState(true);
  const [useWritten, setUseWritten] = useState(true);
  // The test questions, and the cadet's answer to each one (same order).
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState([]);

  /**
   * Build a new set of questions from the setup options.
   * @returns {Array} The questions (see makeTest).
   */
  function buildQuestions() {
    const types = [];
    if (useChoice) types.push("choice");
    if (useTrueFalse) types.push("truefalse");
    if (useWritten) types.push("written");
    return makeTest(cards, questionCount, types);
  }

  /** Build a paper version of the test and show it, ready to print. */
  function startPrintableTest() {
    setQuestions(buildQuestions());
    setPhase("printing");
  }

  /** Build a new test from the setup options and start it. */
  function startTest() {
    const newQuestions = buildQuestions();
    // Start every answer blank.
    const blankAnswers = [];
    for (let i = 0; i < newQuestions.length; i++) {
      blankAnswers.push("");
    }

    setQuestions(newQuestions);
    setAnswers(blankAnswers);
    setPhase("taking");
  }

  /**
   * Save the cadet's answer to one question.
   * @param {number} questionIndex - Which question.
   * @param {string} answer - The new answer.
   */
  function setAnswer(questionIndex, answer) {
    const newAnswers = [...answers];
    newAnswers[questionIndex] = answer;
    setAnswers(newAnswers);
  }

  /** Grade the test, after checking with the cadet if some questions are blank. */
  function submitTest() {
    let blankCount = 0;
    for (const answer of answers) {
      if (answer.trim() === "") {
        blankCount = blankCount + 1;
      }
    }
    if (blankCount > 0) {
      const keepGoing = window.confirm(blankCount + " question(s) are blank. Submit anyway?");
      if (!keepGoing) {
        return;
      }
    }
    setPhase("graded");
    window.scrollTo(0, 0); // jump up so the score is the first thing they see
  }

  // The score card, so the keyboard focus can move to it after grading.
  // (The "Submit test" button disappears then, which would otherwise leave
  // keyboard and screen reader users lost at the bottom of the page.)
  const scoreCardRef = useRef(null);
  useEffect(() => {
    if (phase === "graded" && scoreCardRef.current !== null) {
      scoreCardRef.current.focus();
    }
  }, [phase]);

  /**
   * Pick the CSS class for an option button (multiple choice or true/false).
   * While taking the test it shows which option is picked. After grading it
   * shows the right option in green and a wrong pick in red.
   * @param {string} answer - The cadet's answer to the question.
   * @param {string} option - The option's value.
   * @param {string} correctOption - The value of the right option.
   * @returns {string} The class names.
   */
  function optionClassName(answer, option, correctOption) {
    if (phase === "taking") {
      return option === answer ? "choice-button selected" : "choice-button";
    }
    if (option === correctOption) {
      return "choice-button correct";
    }
    if (option === answer) {
      return "choice-button wrong";
    }
    return "choice-button faded";
  }

  // ----- Setup screen. -----
  if (phase === "setup") {
    const noTypesPicked = !useChoice && !useTrueFalse && !useWritten;
    return (
      <section className="card study-panel">
        <p className="card-label">Set up your test</p>
        <div className="test-setup">
          <label className="setup-row">
            Questions (max {cards.length})
            <input
              className="number-input"
              type="number"
              min="1"
              max={cards.length}
              value={questionCount}
              onChange={(event) => setQuestionCount(Number(event.target.value))}
            />
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={useChoice} onChange={() => setUseChoice(!useChoice)} />
            Multiple choice
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={useTrueFalse} onChange={() => setUseTrueFalse(!useTrueFalse)} />
            True / false
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={useWritten} onChange={() => setUseWritten(!useWritten)} />
            Written
          </label>
        </div>

        {noTypesPicked && <p className="error-message">Pick at least one question type.</p>}

        <div className="study-buttons">
          <button
            className="button"
            onClick={startTest}
            disabled={noTypesPicked || questionCount < 1 || questionCount > cards.length}
          >
            Start test
          </button>
          <button
            className="button secondary"
            onClick={startPrintableTest}
            disabled={noTypesPicked || questionCount < 1 || questionCount > cards.length}
          >
            🖨 Print a paper test
          </button>
        </div>
      </section>
    );
  }

  // ----- Paper test. -----
  if (phase === "printing") {
    return (
      <PrintableTest
        questions={questions}
        deckTitle={deckTitle}
        course={course}
        onNewVersion={startPrintableTest}
        onBack={() => setPhase("setup")}
      />
    );
  }

  // Count the right answers (only shown once graded).
  let rightCount = 0;
  for (let i = 0; i < questions.length; i++) {
    if (answerIsRight(questions[i], answers[i])) {
      rightCount = rightCount + 1;
    }
  }
  const scorePercent = Math.round((rightCount / questions.length) * 100);
  const isGraded = phase === "graded";

  // ----- The test (while taking it, and after grading). -----
  return (
    <section className="study-panel">
      {isGraded && (
        // tabIndex={-1} lets the code above focus the card (it is not a Tab stop).
        <div className="card test-score-card" ref={scoreCardRef} tabIndex={-1}>
          <p className="card-label">Your score</p>
          <p className="study-score">
            {scorePercent}% · {rightCount} / {questions.length} right
          </p>
          <div className="study-buttons">
            <button className="button" onClick={startTest}>
              New test
            </button>
            <button className="button secondary" onClick={() => setPhase("setup")}>
              Change options
            </button>
          </div>
        </div>
      )}

      {questions.map((question, index) => {
        const answer = answers[index];
        // After grading, outline each question in green or red.
        let questionClass = "card test-question";
        // The result in words too, not only as a color (for color-blind
        // cadets and screen readers).
        let resultText = "";
        if (isGraded) {
          if (answerIsRight(question, answer)) {
            questionClass += " right";
            resultText = " · Correct";
          } else {
            questionClass += " missed";
            resultText = " · Missed";
          }
        }

        return (
          <div key={index} className={questionClass}>
            <div className="study-progress">
              <span className="card-label">
                {question.type === "choice" && "Multiple choice"}
                {question.type === "truefalse" && "True or false"}
                {question.type === "written" && "Written"}
              </span>
              <span className="muted small">
                {index + 1} / {questions.length}
                {resultText}
              </span>
            </div>

            {/* Multiple choice: show the definition, pick the term. */}
            {question.type === "choice" && (
              <>
                <p className="study-prompt">{question.card.definition}</p>
                <div className="choice-grid">
                  {question.choices.map((choice) => (
                    <button
                      key={choice}
                      className={optionClassName(answer, choice, question.card.term)}
                      aria-pressed={answer === choice}
                      onClick={() => setAnswer(index, choice)}
                      disabled={isGraded}
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* True/false: is this the right definition for this term? */}
            {question.type === "truefalse" && (
              <>
                <p className="study-prompt">
                  {question.card.term}
                  <span className="tf-divider"> = </span>
                  {question.shownDefinition}
                </p>
                <div className="choice-grid">
                  <button
                    className={optionClassName(answer, "true", question.isTrue ? "true" : "false")}
                    aria-pressed={answer === "true"}
                    onClick={() => setAnswer(index, "true")}
                    disabled={isGraded}
                  >
                    True
                  </button>
                  <button
                    className={optionClassName(answer, "false", question.isTrue ? "true" : "false")}
                    aria-pressed={answer === "false"}
                    onClick={() => setAnswer(index, "false")}
                    disabled={isGraded}
                  >
                    False
                  </button>
                </div>
                {isGraded && !question.isTrue && (
                  <p className="muted small">
                    {question.card.term} actually means: {question.card.definition}
                  </p>
                )}
              </>
            )}

            {/* Written: show the definition, type the term. */}
            {question.type === "written" && (
              <>
                <p className="study-prompt">{question.card.definition}</p>
                <input
                  className="write-input full-width"
                  type="text"
                  placeholder="Type the term"
                  aria-label={"Answer to question " + (index + 1)}
                  value={answer}
                  onChange={(event) => setAnswer(index, event.target.value)}
                  readOnly={isGraded}
                />
                {isGraded && !answerIsRight(question, answer) && (
                  <p className="feedback wrong">
                    <span>
                      The answer is <strong>{question.card.term}</strong>
                    </span>
                  </p>
                )}
              </>
            )}
          </div>
        );
      })}

      {!isGraded && (
        <div className="study-buttons">
          <button className="button" onClick={submitTest}>
            Submit test
          </button>
        </div>
      )}
    </section>
  );
}

export default Test;
