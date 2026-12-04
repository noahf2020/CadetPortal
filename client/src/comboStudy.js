/**
 * comboStudy.js
 *
 * Helpers for studying several decks together ("exam prep"), at the address
 *   /quizlet/study?decks=3,7,12
 * The deck ids are kept in the address, so a combined set can be bookmarked
 * or shared with classmates, just like a single deck's link.
 *
 * These are plain functions, tested in comboStudy.test.js (npm test).
 */

// The most decks that can be studied together. Each deck is loaded from the
// server separately, so this keeps the page quick.
export const MAX_COMBINED_DECKS = 10;

/**
 * readDeckIds - reads the deck ids out of the "decks" part of the address.
 * Anything that isn't a whole number above 0 is skipped, repeats are
 * skipped, and only the first MAX_COMBINED_DECKS ids are kept.
 * @param {string|null} decksText - e.g. "3,7,12" (null if it's not in the address).
 * @returns {Array} The ids as numbers, e.g. [3, 7, 12].
 */
export function readDeckIds(decksText) {
  const deckIds = [];
  if (decksText === null) {
    return deckIds;
  }
  for (const part of decksText.split(",")) {
    const deckId = Number(part.trim());
    const isGoodId = Number.isInteger(deckId) && deckId > 0;
    if (isGoodId && !deckIds.includes(deckId) && deckIds.length < MAX_COMBINED_DECKS) {
      deckIds.push(deckId);
    }
  }
  return deckIds;
}

/**
 * makeStudyLink - the page address for studying one or more decks.
 * One deck uses its own page (/quizlet/3); several use /quizlet/study?decks=...
 * @param {Array} deckIds - The deck ids, e.g. [3, 7].
 * @param {string} [cardFilter] - Optional: "due" opens the page showing only cards due for review.
 * @returns {string} e.g. "/quizlet/study?decks=3,7&filter=due"
 */
export function makeStudyLink(deckIds, cardFilter) {
  let link = "";
  if (deckIds.length === 1) {
    link = "/quizlet/" + deckIds[0];
  } else {
    link = "/quizlet/study?decks=" + deckIds.join(",");
  }
  if (cardFilter !== undefined) {
    // "?" starts the extra settings; if there is already one, add with "&".
    link += (link.includes("?") ? "&" : "?") + "filter=" + cardFilter;
  }
  return link;
}
