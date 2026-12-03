/**
 * CardImport.jsx
 *
 * The "Import cards" panel inside the deck editor (DeckEditor.jsx).
 * A cadet can pick a .txt file or paste text, one card per line, with the
 * term and definition split by a separator (tab, colon, dash, comma, or custom).
 * A PDF's text is read in the browser (see pdfText.js) and put in the paste
 * box, so the cadet can tidy it before previewing.
 * Every import goes through a preview first (ImportPreview below): good
 * lines are shown as cards, and bad lines are listed by line number so
 * nothing is ever added silently.
 */

import { useState } from "react";
import { MAX_PDF_BYTES, MAX_PDF_PAGES, readPdfText } from "../pdfText.js";

// The separators a cadet can pick when importing.
// "custom" means: use whatever the cadet types in the custom box.
const SEPARATOR_OPTIONS = {
  tab: "\t",
  colon: ":",
  dash: " - ",
  comma: ",",
  custom: "",
};

// The separators guessSeparator tries, best first. If two are found on the
// same number of lines, the one earlier in this list wins.
const SEPARATORS_TO_GUESS = ["tab", "colon", "dash", "comma"];

// The longest term or definition the server accepts (MAX_CARD_TEXT_LENGTH in
// server/decks.py). Checking it here too means the preview catches it early.
export const MAX_CARD_TEXT_LENGTH = 1000;

/**
 * findLineProblem - checks one imported line and says what's wrong with it.
 * @param {string} term - The text before the separator.
 * @param {string} definition - The text after the separator.
 * @returns {string} The problem, e.g. "Missing definition", or "" if the line is fine.
 */
function findLineProblem(term, definition) {
  if (term === "") {
    return "Missing term (nothing before the separator)";
  }
  if (definition === "") {
    return "Missing definition (nothing after the separator)";
  }
  if (term.length > MAX_CARD_TEXT_LENGTH || definition.length > MAX_CARD_TEXT_LENGTH) {
    return "Too long (over " + MAX_CARD_TEXT_LENGTH + " characters)";
  }
  return "";
}

/**
 * parseCardsFromText - turns imported text into cards, and lists any lines
 * that can't become a card (so the cadet can see and fix them).
 * Each line is one card. The term is everything before the FIRST separator,
 * and the definition is everything after it (so definitions may contain the separator).
 * Blank lines are ignored.
 * @param {string} text - The full text of the file or paste.
 * @param {string} separator - What splits the term from the definition (e.g. a tab).
 * @returns {Object} {
 *     cards:    [{ term, definition }]   - the good lines, in order,
 *     problems: [{ lineNumber, text, reason }] - the lines that were left out
 *   }
 */
function parseCardsFromText(text, separator) {
  const importedCards = [];
  const problems = [];

  // Windows files end lines with "\r\n", others with "\n". Split on either.
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNumber = i + 1; // people count lines from 1, not 0

    // Skip blank lines.
    if (line.trim() === "") {
      continue;
    }

    const separatorIndex = line.indexOf(separator);
    if (separatorIndex === -1) {
      problems.push({ lineNumber: lineNumber, text: line, reason: "No separator found" });
      continue;
    }

    const term = line.slice(0, separatorIndex).trim();
    const definition = line.slice(separatorIndex + separator.length).trim();
    const problem = findLineProblem(term, definition);
    if (problem !== "") {
      problems.push({ lineNumber: lineNumber, text: line, reason: problem });
      continue;
    }

    importedCards.push({ term: term, definition: definition });
  }

  return { cards: importedCards, problems: problems };
}

/**
 * showSeparators - makes tabs visible in a line of text, so the cadet can see
 * why a line was rejected. Tabs become "→".
 * @param {string} text - A line from the import.
 * @returns {string} The line with tabs shown as arrows.
 */
function showSeparators(text) {
  return text.replace(/\t/g, " → ");
}

/**
 * guessSeparator - picks the separator that appears on the most lines of the
 * text. Used after reading a PDF, so the cadet usually doesn't have to choose.
 * @param {string} text - The imported text.
 * @returns {string} A key from SEPARATOR_OPTIONS (e.g. "colon"), or "" if no
 *   separator appears on any line.
 */
function guessSeparator(text) {
  const lines = text.split(/\r?\n/);
  let bestChoice = "";
  let bestCount = 0;

  for (const choice of SEPARATORS_TO_GUESS) {
    const separator = SEPARATOR_OPTIONS[choice];
    let lineCount = 0;
    for (const line of lines) {
      if (line.includes(separator)) {
        lineCount = lineCount + 1;
      }
    }
    if (lineCount > bestCount) {
      bestChoice = choice;
      bestCount = lineCount;
    }
  }
  return bestChoice;
}

/**
 * isPdfFile - checks if a picked file is a PDF (by its type or its name).
 * @param {File} file - The picked file.
 * @returns {boolean} true for a PDF.
 */
function isPdfFile(file) {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

/**
 * CardImport - the import panel: separator choice, file picker, paste box,
 * and the preview.
 * @param {Object} props
 * @param {Function} props.onAddCards - Called with the list of good cards
 *   ([{ term, definition }]) and the number of lines left out, once the cadet
 *   clicks "Add" in the preview.
 * @returns The import panel.
 */
function CardImport({ onAddCards }) {
  // Which separator is picked (defaults to tab), and the custom separator's text.
  const [separatorChoice, setSeparatorChoice] = useState("tab");
  const [customSeparator, setCustomSeparator] = useState("");
  // The text in the bulk paste box.
  const [pastedText, setPastedText] = useState("");
  // A short message, e.g. "That text is empty."
  const [importMessage, setImportMessage] = useState("");
  // The import waiting for the cadet to confirm, or null if there isn't one.
  // It looks like { cards, problems } (see parseCardsFromText).
  const [importPreview, setImportPreview] = useState(null);
  // true while a PDF is being read (it can take a few seconds).
  const [isReadingPdf, setIsReadingPdf] = useState(false);

  /**
   * Get the separator the cadet picked in the dropdown (or typed in the custom box).
   * @returns {string} The separator, or "" if "Custom" is picked but nothing is typed.
   */
  function getSeparator() {
    if (separatorChoice === "custom") {
      return customSeparator;
    }
    return SEPARATOR_OPTIONS[separatorChoice];
  }

  /**
   * Check imported text (from a file or a paste) and show a preview of it.
   * Nothing is added to the deck until the cadet clicks "Add" in the preview.
   * @param {string} text - The text to import, one card per line.
   */
  function previewImport(text) {
    const separator = getSeparator();
    if (separator === "") {
      setImportMessage("Type a custom separator before importing.");
      return;
    }

    const result = parseCardsFromText(text, separator);
    if (result.cards.length === 0 && result.problems.length === 0) {
      setImportMessage("That text is empty.");
      return;
    }

    setImportMessage("");
    setImportPreview(result);
  }

  /**
   * Read a file the cadet picked. A .txt file goes straight to the preview.
   * A PDF's text goes into the paste box first, because PDFs often have
   * headings or page numbers the cadet will want to delete.
   * @param {Event} event - The file input's change event.
   */
  function importFromFile(event) {
    const file = event.target.files[0];
    // Clear the input so picking the same file again still triggers an import.
    event.target.value = "";
    if (!file) {
      return;
    }

    if (isPdfFile(file)) {
      importFromPdf(file);
      return;
    }

    // FileReader reads the file in the browser. onload runs once it is done.
    const reader = new FileReader();
    reader.onload = () => previewImport(reader.result);
    reader.onerror = () => setImportMessage("Could not read that file.");
    reader.readAsText(file);
  }

  /**
   * Read a PDF's text into the paste box and guess its separator.
   * @param {File} file - The PDF the cadet picked.
   */
  function importFromPdf(file) {
    if (file.size > MAX_PDF_BYTES) {
      setImportMessage("That PDF is too big. Pick one under 25 MB.");
      return;
    }

    setIsReadingPdf(true);
    setImportMessage("Reading " + file.name + "...");
    readPdfText(file)
      .then((result) => {
        if (result.text === "") {
          setImportMessage(
            "Couldn't find any text in that PDF. Scanned pages are pictures of text, so they can't be read. " +
            "Try a PDF where you can highlight the words."
          );
          return;
        }

        setPastedText(result.text);
        const guessedSeparator = guessSeparator(result.text);
        if (guessedSeparator !== "") {
          setSeparatorChoice(guessedSeparator);
        }

        let message = "Read " + result.pagesRead + " page(s) from " + file.name + ". ";
        if (result.pagesRead < result.pageCount) {
          message = message + "(Only the first " + MAX_PDF_PAGES + " pages were read.) ";
        }
        message = message + "Delete any lines that aren't cards (headings, page numbers), check the separator, then click Preview.";
        setImportMessage(message);
      })
      .catch((error) => setImportMessage("Couldn't read that PDF. " + error.message))
      .finally(() => setIsReadingPdf(false));
  }

  /** Hand the previewed cards to the deck editor, then reset the panel. */
  function confirmImport() {
    onAddCards(importPreview.cards, importPreview.problems.length);
    setPastedText("");
    setImportPreview(null);
  }

  /** Close the preview without adding anything. */
  function cancelImport() {
    setImportPreview(null);
    setImportMessage("Import cancelled. Nothing was added.");
  }

  // While a preview is open, show only the preview, so it is clear what
  // the cadet is being asked to confirm.
  if (importPreview !== null) {
    return (
      <div className="import-box">
        <ImportPreview preview={importPreview} onConfirm={confirmImport} onCancel={cancelImport} />
      </div>
    );
  }

  return (
    <div className="import-box">
      <p className="muted small import-help">
        One card per line, with the term and definition split by a separator. A PDF's text is
        read here in your browser and put in the box below so you can tidy it. You'll see a
        preview before anything is added. Imported cards go after the cards you already typed.
      </p>

      <div className="form-row">
        <label>
          Split term and definition by
          <select value={separatorChoice} onChange={(event) => setSeparatorChoice(event.target.value)}>
            <option value="tab">Tab (tables, Excel, Quizlet, Google Sheets)</option>
            <option value="colon">Colon ( Term: definition )</option>
            <option value="dash">Dash ( Term - definition )</option>
            <option value="comma">Comma ( , )</option>
            <option value="custom">Custom…</option>
          </select>
        </label>
        {separatorChoice === "custom" && (
          <label>
            Custom separator
            <input
              value={customSeparator}
              onChange={(event) => setCustomSeparator(event.target.value)}
              placeholder="e.g. ;"
            />
          </label>
        )}
      </div>

      <label>
        Paste cards
        <textarea
          rows={pastedText === "" ? 5 : 12}
          value={pastedText}
          onChange={(event) => setPastedText(event.target.value)}
          placeholder={"SPC\tSpecialist\nSGT\tSergeant"}
        />
      </label>

      <div className="import-actions">
        <button
          type="button"
          className="button"
          onClick={() => previewImport(pastedText)}
          disabled={pastedText.trim() === ""}
        >
          Preview pasted cards
        </button>
        <span className="muted small">or</span>
        {/* The real file input is hidden inside the label; the label is styled like a button. */}
        <label className={isReadingPdf ? "button secondary file-button disabled" : "button secondary file-button"}>
          {isReadingPdf ? "Reading PDF..." : "Choose a file (.pdf or .txt)"}
          <input
            type="file"
            accept=".pdf,application/pdf,.txt,text/plain"
            onChange={importFromFile}
            disabled={isReadingPdf}
          />
        </label>
      </div>

      {/* aria-live makes screen readers announce the message when it changes. */}
      <span className="small" aria-live="polite">{importMessage}</span>
    </div>
  );
}

/**
 * ImportPreview - shows the cards an import will add, and the lines that
 * have problems, before anything changes in the form.
 * @param {Object} props
 * @param {Object} props.preview - { cards, problems } from parseCardsFromText.
 * @param {Function} props.onConfirm - Adds the good cards to the form.
 * @param {Function} props.onCancel - Closes the preview without adding anything.
 * @returns The preview panel.
 */
function ImportPreview({ preview, onConfirm, onCancel }) {
  const cardCount = preview.cards.length;
  const problemCount = preview.problems.length;

  return (
    <div className="import-preview" role="region" aria-label="Import preview">
      <p className="import-preview-title">
        Preview: {cardCount} card(s) ready
        {problemCount > 0 && <span className="error-text"> · {problemCount} line(s) with problems</span>}
      </p>

      {problemCount > 0 && (
        <div className="import-problems">
          <p className="small">
            These lines will be left out. To include them, fix them in your text and import again
            (or add them by hand after).
          </p>
          {preview.problems.map((problem) => (
            <div key={problem.lineNumber} className="import-problem-row">
              <span className="import-line-number">Line {problem.lineNumber}</span>
              <span className="error-text">{problem.reason}</span>
              <code className="import-line-text">{showSeparators(problem.text)}</code>
            </div>
          ))}
        </div>
      )}

      {cardCount > 0 && (
        <div className="import-preview-cards">
          {preview.cards.map((card, index) => (
            <div key={index} className="term-row">
              <span className="term-word">{card.term}</span>
              <span>{card.definition}</span>
            </div>
          ))}
        </div>
      )}

      <div className="import-preview-buttons">
        <button type="button" className="button" onClick={onConfirm} disabled={cardCount === 0}>
          Add {cardCount} card(s)
        </button>
        <button type="button" className="button secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export default CardImport;
