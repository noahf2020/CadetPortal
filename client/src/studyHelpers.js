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

// ---------- Recently studied decks (saved in the browser) ----------

// The name the list is saved under in localStorage, and how many decks it keeps.
const RECENT_DECKS_KEY = "cadetPortal.recentDecks";
const MAX_RECENT_DECKS = 6;

/**
 * loadRecentDecks - reads the "recently studied" list saved in this browser.
 * localStorage only holds text, so the list is saved as JSON.
 * @returns {Array} Deck summaries, newest first, each
 *   { id, title, course, instructor, card_count }. An empty list if there is
 *   nothing saved (or the saved text can't be read).
 */
export function loadRecentDecks() {
  try {
    const savedText = localStorage.getItem(RECENT_DECKS_KEY);
    if (savedText === null) {
      return [];
    }
    const savedDecks = JSON.parse(savedText);
    if (!Array.isArray(savedDecks)) {
      return [];
    }
    return savedDecks;
  } catch {
    // Private browsing can block localStorage, and old text might not be valid JSON.
    return [];
  }
}

/**
 * saveRecentDecks - saves the "recently studied" list in this browser.
 * @param {Array} recentDecks - The deck summaries to save, newest first.
 */
function saveRecentDecks(recentDecks) {
  try {
    localStorage.setItem(RECENT_DECKS_KEY, JSON.stringify(recentDecks));
  } catch {
    // If the browser won't let us save, the list just isn't remembered. Studying still works.
  }
}

/**
 * rememberRecentDeck - puts a deck at the front of the "recently studied" list.
 * If the deck was already in the list, its old entry is replaced, so it shows once.
 * @param {Object} deck - The full deck from GET /api/decks/:id.
 */
export function rememberRecentDeck(deck) {
  const summary = {
    id: deck.id,
    title: deck.title,
    course: deck.course,
    instructor: deck.instructor,
    card_count: deck.cards.length,
  };

  const recentDecks = [summary];
  for (const oldDeck of loadRecentDecks()) {
    // String() so an id saved as text still matches an id that is a number.
    const isSameDeck = String(oldDeck.id) === String(deck.id);
    if (!isSameDeck && recentDecks.length < MAX_RECENT_DECKS) {
      recentDecks.push(oldDeck);
    }
  }
  saveRecentDecks(recentDecks);
}

/**
 * forgetRecentDeck - takes one deck out of the "recently studied" list
 * (used after a deck is deleted, so the list never links to a missing deck).
 * @param {number|string} deckId - The deleted deck's id.
 */
export function forgetRecentDeck(deckId) {
  const remainingDecks = [];
  for (const oldDeck of loadRecentDecks()) {
    if (String(oldDeck.id) !== String(deckId)) {
      remainingDecks.push(oldDeck);
    }
  }
  saveRecentDecks(remainingDecks);
}

/** clearRecentDecks - empties the "recently studied" list. */
export function clearRecentDecks() {
  saveRecentDecks([]);
}

// ---------- Starred cards and "Got it" progress (saved in the browser) ----------
//
// Both are saved per deck as a list of "card keys". Cards don't have ids, so a
// card's key is made from its term and definition (see makeCardKey). If a
// deck's owner edits a card's text, that card's star and progress reset.

/**
 * makeCardKey - makes a piece of text that identifies one card.
 * @param {Object} card - The card, { term, definition }.
 * @returns {string} The card's key.
 */
export function makeCardKey(card) {
  // JSON keeps the two parts apart even if a term contains odd characters.
  return JSON.stringify([card.term, card.definition]);
}

/**
 * loadSavedKeys - reads a saved list of card keys from this browser.
 * @param {string} storageKey - The name it is saved under.
 * @returns {Array} The saved keys, or an empty list.
 */
function loadSavedKeys(storageKey) {
  try {
    const savedText = localStorage.getItem(storageKey);
    if (savedText === null) {
      return [];
    }
    const savedKeys = JSON.parse(savedText);
    if (!Array.isArray(savedKeys)) {
      return [];
    }
    return savedKeys;
  } catch {
    return []; // blocked storage or unreadable text: start fresh
  }
}

/**
 * saveKeys - saves a list of card keys in this browser.
 * @param {string} storageKey - The name to save it under.
 * @param {Array} keys - The card keys.
 */
function saveKeys(storageKey, keys) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(keys));
  } catch {
    // If saving is blocked, it just isn't remembered. Studying still works.
  }
}

/**
 * loadStarredCards - the keys of the cards starred in one deck.
 * @param {number|string} deckId - The deck's id.
 * @returns {Array} Card keys.
 */
export function loadStarredCards(deckId) {
  return loadSavedKeys("cadetPortal.starred." + deckId);
}

/**
 * saveStarredCards - saves which cards are starred in one deck.
 * @param {number|string} deckId - The deck's id.
 * @param {Array} keys - Card keys.
 */
export function saveStarredCards(deckId, keys) {
  saveKeys("cadetPortal.starred." + deckId, keys);
}

/**
 * loadKnownCards - the keys of the cards marked "Got it" in one deck.
 * @param {number|string} deckId - The deck's id.
 * @returns {Array} Card keys.
 */
export function loadKnownCards(deckId) {
  return loadSavedKeys("cadetPortal.known." + deckId);
}

/**
 * saveKnownCards - saves which cards are marked "Got it" in one deck.
 * @param {number|string} deckId - The deck's id.
 * @param {Array} keys - Card keys.
 */
export function saveKnownCards(deckId, keys) {
  saveKeys("cadetPortal.known." + deckId, keys);
}

/**
 * countKnownCards - how many cards of a deck are marked "Got it", for deck tiles.
 * @param {number|string} deckId - The deck's id.
 * @param {number} cardCount - How many cards the deck has (the count can't go above it).
 * @returns {number} The number of known cards.
 */
export function countKnownCards(deckId, cardCount) {
  return Math.min(loadKnownCards(deckId).length, cardCount);
}

/**
 * keepKeysInDeck - drops saved keys whose card is no longer in the deck
 * (because it was edited or deleted), so counts stay accurate.
 * @param {Array} keys - Saved card keys.
 * @param {Array} cards - The deck's current cards.
 * @returns {Array} Only the keys that match a card in the deck.
 */
export function keepKeysInDeck(keys, cards) {
  const deckKeys = [];
  for (const card of cards) {
    deckKeys.push(makeCardKey(card));
  }
  const keptKeys = [];
  for (const key of keys) {
    if (deckKeys.includes(key)) {
      keptKeys.push(key);
    }
  }
  return keptKeys;
}

/**
 * addOrRemoveKey - returns a new list with a key added or taken out.
 * @param {Array} keys - The current keys (not changed).
 * @param {string} key - The key to add or remove.
 * @param {boolean} shouldInclude - true to make sure it's in the list, false to take it out.
 * @returns {Array} The new list.
 */
export function addOrRemoveKey(keys, key, shouldInclude) {
  const newKeys = [];
  for (const oldKey of keys) {
    if (oldKey !== key) {
      newKeys.push(oldKey);
    }
  }
  if (shouldInclude) {
    newKeys.push(key);
  }
  return newKeys;
}

// ---------- Review schedule (spaced repetition, saved in the browser) ----------
//
// Each deck's schedule is saved as one object under "cadetPortal.review.<deckId>".
// How the schedule works is in reviewSchedule.js.

// Every deck's schedule is saved under this name plus the deck id.
const REVIEW_KEY_START = "cadetPortal.review.";

/**
 * loadReviewSchedule - reads one deck's review schedule from this browser.
 * @param {number|string} deckId - The deck's id.
 * @returns {Object} { "<card key>": { step, due } }, or {} if nothing is saved.
 */
export function loadReviewSchedule(deckId) {
  try {
    const savedText = localStorage.getItem(REVIEW_KEY_START + deckId);
    if (savedText === null) {
      return {};
    }
    const savedSchedule = JSON.parse(savedText);
    // A schedule is an object, not a list (and not null).
    if (savedSchedule === null || typeof savedSchedule !== "object" || Array.isArray(savedSchedule)) {
      return {};
    }
    return savedSchedule;
  } catch {
    return {}; // blocked storage or unreadable text: start fresh
  }
}

/**
 * saveReviewSchedule - saves one deck's review schedule in this browser.
 * An empty schedule is removed instead, so the home page doesn't list the deck.
 * @param {number|string} deckId - The deck's id.
 * @param {Object} schedule - The schedule to save.
 */
export function saveReviewSchedule(deckId, schedule) {
  try {
    if (Object.keys(schedule).length === 0) {
      localStorage.removeItem(REVIEW_KEY_START + deckId);
    } else {
      localStorage.setItem(REVIEW_KEY_START + deckId, JSON.stringify(schedule));
    }
  } catch {
    // If saving is blocked, it just isn't remembered. Studying still works.
  }
}

/**
 * listDeckIdsWithReviews - the ids of every deck that has a review schedule
 * saved in this browser (found by looking at every saved name).
 * @returns {Array} Deck ids as numbers.
 */
export function listDeckIdsWithReviews() {
  const deckIds = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const storageKey = localStorage.key(i);
      if (storageKey !== null && storageKey.startsWith(REVIEW_KEY_START)) {
        deckIds.push(Number(storageKey.slice(REVIEW_KEY_START.length)));
      }
    }
  } catch {
    // Blocked storage: no schedules.
  }
  return deckIds;
}

// ---------- Study counts (so each browser counts a deck once a day) ----------

/**
 * shouldCountStudyToday - whether this browser should add to a deck's study
 * count today. The first call each day for a deck says yes and remembers the
 * date; later calls that day say no. This keeps one cadet who reloads the page
 * from adding to the "Studied 12 times" count over and over.
 * @param {number|string} deckId - The deck's id.
 * @param {string} today - Today, "YYYY-MM-DD".
 * @returns {boolean} true if the study should be counted.
 */
export function shouldCountStudyToday(deckId, today) {
  const storageKey = "cadetPortal.counted." + deckId;
  try {
    if (localStorage.getItem(storageKey) === today) {
      return false;
    }
    localStorage.setItem(storageKey, today);
    return true;
  } catch {
    return false; // can't remember it, so don't count (it might be counted every time)
  }
}

/**
 * formatStudyCount - "Studied 1 time" or "Studied 12 times", for deck tiles and pages.
 * @param {number} studyCount - How many times the deck was studied.
 * @returns {string} The text.
 */
export function formatStudyCount(studyCount) {
  if (studyCount === 1) {
    return "Studied 1 time";
  }
  return "Studied " + studyCount + " times";
}

// ---------- Clipboard ----------

/**
 * copyTextToClipboard - copies text so the cadet can paste it somewhere else.
 * @param {string} text - The text to copy.
 * @returns {Promise} Succeeds once copied; fails if the browser doesn't allow it
 *   (the clipboard only works on https pages and localhost).
 */
export function copyTextToClipboard(text) {
  if (!navigator.clipboard) {
    return Promise.reject(new Error("Clipboard not available."));
  }
  return navigator.clipboard.writeText(text);
}
