/**
 * studyHelpers.js
 *
 * Small helper functions shared by the study modes
 * (Flashcards, Learn, Write, Test, and Match) and the deck page.
 * None of these are React components.
 */

/**
 * shuffleCards - makes a shuffled copy of a list of cards
 * (it works for any list, such as a list of terms or card numbers).
 * It uses the Fisher-Yates method: go from the end of the list to the start,
 * and swap each card with a random card at or before it.
 * @param {Array} cards - The cards to shuffle.
 * @returns {Array} A new list with the same cards in random order.
 */
export function shuffleCards(cards) {
  const shuffled = [...cards]; // copy, so the original list is not changed
  for (let i = shuffled.length - 1; i > 0; i--) {
    const randomIndex = Math.floor(Math.random() * (i + 1));
    const temporary = shuffled[i];
    shuffled[i] = shuffled[randomIndex];
    shuffled[randomIndex] = temporary;
  }
  return shuffled;
}

/**
 * shouldIgnoreKey - decides if a keyboard shortcut should be skipped.
 * Shortcuts are skipped while the cadet is typing in a box. Space and Enter
 * are skipped on buttons, because the browser already "clicks" a button on
 * those keys (running the shortcut too would do the action twice).
 * @param {KeyboardEvent} event - The key press.
 * @returns {boolean} True if the shortcut should NOT run.
 */
export function shouldIgnoreKey(event) {
  const tagName = event.target.tagName;
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }
  if ((event.key === " " || event.key === "Enter") && tagName === "BUTTON") {
    return true;
  }
  // Leave Ctrl / Alt / Cmd shortcuts (like Ctrl+C) to the browser.
  if (event.ctrlKey || event.altKey || event.metaKey) {
    return true;
  }
  return false;
}

/**
 * makeDeckText - turns a deck's cards into tab-separated text, one card per line.
 * This is the same format the deck editor can import.
 * Tabs and line breaks inside a card are changed to spaces so they don't
 * break the format.
 * @param {Array} cards - The cards, each { term, definition }.
 * @returns {string} The text to save in a .txt file.
 */
export function makeDeckText(cards) {
  const lines = [];
  for (const card of cards) {
    const term = card.term.replace(/[\t\r\n]+/g, " ");
    const definition = card.definition.replace(/[\t\r\n]+/g, " ");
    lines.push(term + "\t" + definition);
  }
  return lines.join("\n") + "\n";
}

/**
 * downloadTextFile - makes the browser download some text as a file.
 * @param {string} fileName - The name for the file, e.g. "Military Ranks.txt".
 * @param {string} text - What to put inside the file.
 */
export function downloadTextFile(fileName, text) {
  // A Blob is file data that lives in the browser's memory.
  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);

  // Make a hidden link to the file and "click" it to start the download.
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();

  // Free the memory now that the download has started.
  URL.revokeObjectURL(url);
}

/**
 * makeChoices - builds the options for a multiple-choice question.
 * The right term is mixed in with wrong terms taken from other cards.
 * @param {Array} cards - All cards in the deck.
 * @param {Object} correctCard - The card being asked about.
 * @param {number} choiceCount - How many options to show (for example 4).
 * @returns {Array} A shuffled list of term strings, one of which is correctCard.term.
 */
export function makeChoices(cards, correctCard, choiceCount) {
  // Collect every other term in the deck, skipping repeats.
  const wrongTerms = [];
  for (const card of cards) {
    const isRightTerm = card.term === correctCard.term;
    const alreadyAdded = wrongTerms.includes(card.term);
    if (!isRightTerm && !alreadyAdded) {
      wrongTerms.push(card.term);
    }
  }

  // Take a random few wrong terms, add the right one, and mix them up.
  const pickedWrongTerms = shuffleCards(wrongTerms).slice(0, choiceCount - 1);
  pickedWrongTerms.push(correctCard.term);
  return shuffleCards(pickedWrongTerms);
}

/**
 * normalizeAnswer - tidies up an answer so small differences don't count.
 * Example: "  Lieutenant-Colonel! " becomes "lieutenantcolonel".
 * @param {string} text - The answer text.
 * @returns {string} Lowercase text with punctuation removed and extra spaces squeezed.
 */
export function normalizeAnswer(text) {
  let cleaned = text.toLowerCase();
  cleaned = cleaned.replace(/[^a-z0-9 ]/g, ""); // drop anything that isn't a letter, digit, or space
  cleaned = cleaned.replace(/\s+/g, " "); // turn runs of spaces into one space
  return cleaned.trim();
}

/**
 * countTypos - counts the fewest single-letter changes (add, remove, or swap
 * one letter) needed to turn one word into another. This is called the
 * "edit distance". Example: "captian" -> "captain" is 2.
 * @param {string} first - The first text.
 * @param {string} second - The second text.
 * @returns {number} The number of changes.
 */
export function countTypos(first, second) {
  // previousRow[j] = changes needed to turn the first i-1 letters of "first"
  // into the first j letters of "second". We fill it in one row at a time.
  let previousRow = [];
  for (let j = 0; j <= second.length; j++) {
    previousRow.push(j);
  }

  for (let i = 1; i <= first.length; i++) {
    const currentRow = [i];
    for (let j = 1; j <= second.length; j++) {
      const lettersMatch = first[i - 1] === second[j - 1];
      const swapCost = previousRow[j - 1] + (lettersMatch ? 0 : 1);
      const removeCost = previousRow[j] + 1;
      const addCost = currentRow[j - 1] + 1;
      currentRow.push(Math.min(swapCost, removeCost, addCost));
    }
    previousRow = currentRow;
  }

  return previousRow[second.length];
}

/**
 * answerIsClose - checks a typed answer, forgiving case, punctuation,
 * and a small typo in longer answers.
 * @param {string} typedAnswer - What the cadet typed.
 * @param {string} correctAnswer - The right answer from the card.
 * @returns {boolean} true if the typed answer counts as correct.
 */
export function answerIsClose(typedAnswer, correctAnswer) {
  const typed = normalizeAnswer(typedAnswer);
  const correct = normalizeAnswer(correctAnswer);

  if (typed === "") {
    return false;
  }

  // Short answers (like "CPT") must be exact. Longer ones can have a typo or two.
  let allowedTypos = 0;
  if (correct.length >= 10) {
    allowedTypos = 2;
  } else if (correct.length >= 5) {
    allowedTypos = 1;
  }

  return countTypos(typed, correct) <= allowedTypos;
}
