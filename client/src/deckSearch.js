/**
 * deckSearch.js
 *
 * Runs the deck search on the study decks page (QuizletHome.jsx) safely while
 * the cadet is typing. It fixes two problems:
 *   1. Too many requests: typing "cy300" used to send 5 searches ("c", "cy", ...).
 *      Now the search waits until the cadet stops typing for a moment.
 *   2. Old answers winning: if the answer for "cy3" arrived AFTER the answer for
 *      "cy300", the page showed the wrong results. Now old answers are ignored.
 * It is a plain function (not a component) so it can be tested on its own
 * (see deckSearch.test.js).
 */

// How long to wait after the last key press before searching, in milliseconds.
export const SEARCH_DELAY_MS = 300;

/**
 * startDeckSearch - waits, then asks the server for decks matching the search.
 * It returns a "cancel" function. QuizletHome's effect returns it, so React
 * calls it as soon as the search text changes again. Cancelling stops the
 * wait (so no request is sent for a half-typed word) and makes sure a late
 * answer for this old search is thrown away.
 * @param {string} searchText - What the cadet typed.
 * @param {Object} handlers
 * @param {Function} handlers.fetchDecks - Sends the request, given a URL; returns a Promise of the decks (fetchJson in the app).
 * @param {Function} handlers.onDecks - Called with the decks, if this search is still the latest one.
 * @param {Function} handlers.onError - Called with the error, if this search is still the latest one.
 * @param {number} delayMs - How long to wait before sending the request.
 * @returns {Function} cancel - Call it to stop this search.
 */
export function startDeckSearch(searchText, handlers, delayMs) {
  // Becomes true once a newer search has started (or the page has closed).
  let isCancelled = false;

  // setTimeout runs the search after delayMs, unless clearTimeout stops it first.
  const timerId = setTimeout(() => {
    // encodeURIComponent makes spaces and symbols safe to put in a URL.
    handlers
      .fetchDecks("/api/decks?search=" + encodeURIComponent(searchText))
      .then((decks) => {
        if (!isCancelled) {
          handlers.onDecks(decks);
        }
      })
      .catch((error) => {
        if (!isCancelled) {
          handlers.onError(error);
        }
      });
  }, delayMs);

  /** Stop this search: don't send it if it's still waiting, and ignore its answer. */
  function cancel() {
    isCancelled = true;
    clearTimeout(timerId);
  }
  return cancel;
}
