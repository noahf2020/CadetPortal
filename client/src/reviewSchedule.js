/**
 * reviewSchedule.js
 *
 * Spaced repetition: when each card should be reviewed next.
 *
 * Every time a cadet marks a card "Got it" in Flashcards, the card waits longer
 * before it comes back (1 day, then 3, 7, 14, and 30 days). "Still learning"
 * sends it back to the start, due again today. Reviewing a little, often, at
 * growing gaps is one of the best-tested ways to remember things.
 *
 * A deck's schedule is a plain object, saved in the browser (see studyHelpers.js):
 *   { "<card key>": { "step": 2, "due": "2026-12-11" }, ... }
 *   step = how many "Got it"s in a row (an index into REVIEW_GAPS_IN_DAYS)
 *   due  = the date (YYYY-MM-DD) the card should be reviewed again
 * Cards that were never marked have no entry; they are "new", not "due".
 *
 * These are plain functions with no React or browser storage, so they are
 * tested in reviewSchedule.test.js (npm test).
 */

// How many days a card waits after each "Got it" in a row.
export const REVIEW_GAPS_IN_DAYS = [1, 3, 7, 14, 30];

/**
 * makeDateText - turns a Date into "YYYY-MM-DD" text, in the cadet's own time zone.
 * @param {Date} date - The date.
 * @returns {string} e.g. "2026-12-04"
 */
export function makeDateText(date) {
  const year = date.getFullYear();
  // getMonth() counts from 0, so add 1. padStart turns "4" into "04".
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

/**
 * todayText - today's date as "YYYY-MM-DD".
 * @returns {string} e.g. "2026-12-04"
 */
export function todayText() {
  return makeDateText(new Date());
}

/**
 * addDays - the date some days after another date.
 * @param {string} dateText - A date, "YYYY-MM-DD".
 * @param {number} days - How many days to add.
 * @returns {string} The new date, "YYYY-MM-DD".
 */
export function addDays(dateText, days) {
  const parts = dateText.split("-");
  // new Date(year, monthIndex, day) handles month and year changes for us
  // (for example, December 31 + 1 day = January 1).
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + days);
  return makeDateText(date);
}

/**
 * isDue - whether a card should be reviewed today.
 * "YYYY-MM-DD" text sorts the same way as the dates, so <= compares them.
 * @param {Object|undefined} entry - The card's { step, due }, or undefined if it's new.
 * @param {string} today - Today, "YYYY-MM-DD".
 * @returns {boolean} true if the card has a review date that is today or earlier.
 */
export function isDue(entry, today) {
  if (entry === undefined) {
    return false; // a new card isn't due yet; it hasn't been studied
  }
  return entry.due <= today;
}

/**
 * scheduleAnswer - works out a card's next review after it is marked.
 * @param {Object} schedule - The deck's schedule (not changed).
 * @param {string} cardKey - The card's key (from makeCardKey).
 * @param {boolean} gotIt - true for "Got it", false for "Still learning".
 * @param {string} today - Today, "YYYY-MM-DD".
 * @returns {Object} A new schedule with this card's entry updated.
 */
export function scheduleAnswer(schedule, cardKey, gotIt, today) {
  const entry = schedule[cardKey];
  // Copy the schedule, so the old one is left as it was (React needs a new object).
  const newSchedule = { ...schedule };

  if (!gotIt) {
    // "Still learning": back to the start, and due again today.
    newSchedule[cardKey] = { step: 0, due: today };
    return newSchedule;
  }

  // "Got it" on a card that isn't due yet (studying ahead): keep its date, so
  // flipping through a deck twice in one day doesn't push cards weeks away.
  if (entry !== undefined && !isDue(entry, today)) {
    return newSchedule;
  }

  // A new card starts at step 0 (back tomorrow). A due card moves up one step.
  // A card marked "Still learning" earlier today also has an entry, so a
  // "Got it" moves it up from step 0 too.
  let nextStep = 0;
  if (entry !== undefined) {
    nextStep = entry.step + 1;
  }
  // Stay on the longest gap once it is reached.
  if (nextStep > REVIEW_GAPS_IN_DAYS.length - 1) {
    nextStep = REVIEW_GAPS_IN_DAYS.length - 1;
  }

  newSchedule[cardKey] = { step: nextStep, due: addDays(today, REVIEW_GAPS_IN_DAYS[nextStep]) };
  return newSchedule;
}

/**
 * listDueKeys - the keys of every card in a schedule that is due today.
 * @param {Object} schedule - A deck's schedule.
 * @param {string} today - Today, "YYYY-MM-DD".
 * @returns {Array} Card keys.
 */
export function listDueKeys(schedule, today) {
  const dueKeys = [];
  for (const cardKey of Object.keys(schedule)) {
    if (isDue(schedule[cardKey], today)) {
      dueKeys.push(cardKey);
    }
  }
  return dueKeys;
}

/**
 * keepScheduleInDeck - drops schedule entries for cards that were edited or
 * deleted, so "due" counts stay accurate.
 * @param {Object} schedule - The saved schedule.
 * @param {Array} cardKeys - The keys of the deck's current cards.
 * @returns {Object} A new schedule with only the cards still in the deck.
 */
export function keepScheduleInDeck(schedule, cardKeys) {
  const keptSchedule = {};
  for (const cardKey of cardKeys) {
    if (schedule[cardKey] !== undefined) {
      keptSchedule[cardKey] = schedule[cardKey];
    }
  }
  return keptSchedule;
}
