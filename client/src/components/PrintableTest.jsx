/**
 * PrintableTest.jsx
 *
 * A paper version of a test from the Test study mode (Test.jsx).
 * It shows the test laid out like a worksheet (name/date lines, numbered
 * questions, circles to fill in, blanks to write on), with an answer key
 * that prints on its own page. "Print" opens the browser's print window,
 * where cadets can also pick "Save as PDF".
 *
 * Only the worksheet is printed: the "@media print" rules in App.css hide
 * the rest of the site and the buttons.
 */

import { useState } from "react";

// The letters for multiple-choice options.
const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];

/**
 * getAnswerKeyText - the right answer to one question, written out for the key.
 * @param {Object} question - A question from makeTest in Test.jsx.
 * @returns {string} e.g. "C. Sergeant", "True", or "Sergeant".
 */
function getAnswerKeyText(question) {
  if (question.type === "choice") {
    const rightIndex = question.choices.indexOf(question.card.term);
    return OPTION_LETTERS[rightIndex] + ". " + question.card.term;
  }
  if (question.type === "truefalse") {
    if (question.isTrue) {
      return "True";
    }
    return "False (" + question.card.term + " means: " + question.card.definition + ")";
  }
  return question.card.term;
}

/**
 * PrintableQuestion - one numbered question on the worksheet.
 * @param {Object} props
 * @param {Object} props.question - A question from makeTest in Test.jsx.
 * @param {number} props.number - The question's number (starting at 1).
 * @returns The question.
 */
function PrintableQuestion({ question, number }) {
  if (question.type === "choice") {
    return (
      <li className="print-question">
        <p className="print-prompt">
          <span className="print-number">{number}.</span> {question.card.definition}
        </p>
        <ol className="print-options">
          {question.choices.map((choice, index) => (
            <li key={choice}>
              <span className="print-bubble" aria-hidden="true">○</span> {OPTION_LETTERS[index]}. {choice}
            </li>
          ))}
        </ol>
      </li>
    );
  }

  if (question.type === "truefalse") {
    return (
      <li className="print-question">
        <p className="print-prompt">
          <span className="print-number">{number}.</span> <strong>{question.card.term}</strong> means: {question.shownDefinition}
        </p>
        <p className="print-true-false">
          <span className="print-bubble" aria-hidden="true">○</span> True
          <span className="print-bubble spaced" aria-hidden="true">○</span> False
        </p>
      </li>
    );
  }

  // Written: the definition, then a line to write the term on.
  return (
    <li className="print-question">
      <p className="print-prompt">
        <span className="print-number">{number}.</span> {question.card.definition}
      </p>
      <div className="print-blank" />
    </li>
  );
}

/**
 * PrintableTest - the worksheet, its answer key, and the print buttons.
 * @param {Object} props
 * @param {Array} props.questions - The test questions (from makeTest in Test.jsx).
 * @param {string} props.deckTitle - The deck's title, for the top of the page.
 * @param {string} props.course - The deck's class, e.g. "CY300".
 * @param {Function} props.onNewVersion - Builds a different random test.
 * @param {Function} props.onBack - Goes back to the test setup.
 * @returns The printable test.
 */
function PrintableTest({ questions, deckTitle, course, onNewVersion, onBack }) {
  // true to print the answer key on the last page.
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);

  return (
    <section className="study-panel">
      {/* These controls are on screen only; App.css hides them when printing. */}
      <div className="card print-controls no-print">
        <p className="card-label">Paper test · {questions.length} questions</p>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={includeAnswerKey}
            onChange={() => setIncludeAnswerKey(!includeAnswerKey)}
          />
          Include an answer key (prints on a separate page)
        </label>
        <div className="study-buttons">
          <button type="button" className="button" onClick={() => window.print()}>
            🖨 Print or save as PDF
          </button>
          <button type="button" className="button secondary" onClick={onNewVersion}>
            Shuffle a new version
          </button>
          <button type="button" className="button secondary" onClick={onBack}>
            Back to setup
          </button>
        </div>
      </div>

      {/* The worksheet. On screen it looks like a sheet of paper. */}
      <div className="print-area">
        <div className="print-sheet">
          <header className="print-header">
            <div>
              <h2 className="print-title">{deckTitle}</h2>
              <p className="print-subtitle">{course} · Practice test · {questions.length} questions</p>
            </div>
            <div className="print-name-lines">
              <span>Name: ______________________</span>
              <span>Date: ____________</span>
              <span>Score: ______ / {questions.length}</span>
            </div>
          </header>

          <ol className="print-questions">
            {questions.map((question, index) => (
              <PrintableQuestion key={index} question={question} number={index + 1} />
            ))}
          </ol>
        </div>

        {includeAnswerKey && (
          <div className="print-sheet print-answer-key">
            <h2 className="print-title">Answer key</h2>
            <p className="print-subtitle">{deckTitle} · {course}</p>
            <ol className="print-key-list">
              {questions.map((question, index) => (
                <li key={index}>{getAnswerKeyText(question)}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}

export default PrintableTest;
