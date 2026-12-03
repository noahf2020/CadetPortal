/**
 * deckSearch.test.js
 *
 * Tests for startDeckSearch (deckSearch.js), using Node's built-in test runner
 * (no extra library). Run them from the client folder with:  npm test
 *
 * Instead of a real server, each test passes a fake fetchDecks that remembers
 * which URLs it was asked for and answers after a chosen delay. That lets a
 * test make an old search answer LATE, which is the bug being fixed.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { startDeckSearch } from "./deckSearch.js";

/**
 * wait - a Promise that finishes after some milliseconds.
 * @param {number} milliseconds - How long to wait.
 * @returns {Promise} Resolves after the wait.
 */
function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * makeFakeServer - a fake fetchDecks plus a record of what happened.
 * @param {Object} answerDelays - How many ms each search text takes to answer,
 *   e.g. { "cy3": 100, "cy300": 10 }. Texts not listed answer right away.
 * @param {string} failingText - A search text that should fail (optional).
 * @returns {Object} { fetchDecks, requestedUrls, shownResults, shownErrors, handlers }
 */
function makeFakeServer(answerDelays, failingText) {
  const fake = {
    requestedUrls: [],
    shownResults: [],
    shownErrors: [],
  };

  fake.fetchDecks = (url) => {
    fake.requestedUrls.push(url);
    // Get the search text back out of the URL.
    const searchText = decodeURIComponent(url.split("search=")[1]);
    const delay = answerDelays[searchText] || 0;
    return wait(delay).then(() => {
      if (searchText === failingText) {
        throw new Error("Server is down.");
      }
      return [{ title: "Results for " + searchText }];
    });
  };

  // The handlers startDeckSearch needs. They record what the page would show.
  fake.handlers = {
    fetchDecks: fake.fetchDecks,
    onDecks: (decks) => fake.shownResults.push(decks[0].title),
    onError: (error) => fake.shownErrors.push(error.message),
  };
  return fake;
}

test("a search runs after the delay and shows its results", async () => {
  const fake = makeFakeServer({});
  startDeckSearch("cy300", fake.handlers, 20);

  // Before the delay is up, nothing has been sent.
  assert.deepEqual(fake.requestedUrls, []);

  await wait(60);
  assert.deepEqual(fake.requestedUrls, ["/api/decks?search=cy300"]);
  assert.deepEqual(fake.shownResults, ["Results for cy300"]);
});

test("typing quickly sends only ONE request, for the final text", async () => {
  const fake = makeFakeServer({});

  // Simulate typing c, cy, cy3, cy30, cy300 with key presses 5 ms apart.
  // React cancels the previous search each time the text changes.
  let cancelSearch = startDeckSearch("c", fake.handlers, 30);
  for (const text of ["cy", "cy3", "cy30", "cy300"]) {
    await wait(5);
    cancelSearch();
    cancelSearch = startDeckSearch(text, fake.handlers, 30);
  }

  await wait(80);
  assert.deepEqual(fake.requestedUrls, ["/api/decks?search=cy300"]);
  assert.deepEqual(fake.shownResults, ["Results for cy300"]);
});

test("a late answer for an OLD search is ignored (the bug)", async () => {
  // "cy3" is slow to answer (100 ms); "cy300" is fast (10 ms).
  const fake = makeFakeServer({ cy3: 100, cy300: 10 });

  // The "cy3" request is sent, then the cadet keeps typing before it answers.
  const cancelOldSearch = startDeckSearch("cy3", fake.handlers, 0);
  await wait(20); // the "cy3" request is now on its way
  cancelOldSearch();
  startDeckSearch("cy300", fake.handlers, 0);

  // Wait long enough for BOTH answers to arrive ("cy3" arrives last).
  await wait(150);
  assert.equal(fake.requestedUrls.length, 2);
  // Only the newest search's results are shown, even though "cy3" answered later.
  assert.deepEqual(fake.shownResults, ["Results for cy300"]);
});

test("an error is shown for the current search", async () => {
  const fake = makeFakeServer({}, "cy300");
  startDeckSearch("cy300", fake.handlers, 0);

  await wait(30);
  assert.deepEqual(fake.shownErrors, ["Server is down."]);
  assert.deepEqual(fake.shownResults, []);
});

test("an error for an OLD search is ignored", async () => {
  const fake = makeFakeServer({ cy3: 50 }, "cy3");
  const cancelOldSearch = startDeckSearch("cy3", fake.handlers, 0);
  await wait(10);
  cancelOldSearch();
  startDeckSearch("cy300", fake.handlers, 0);

  await wait(100);
  assert.deepEqual(fake.shownErrors, []);
  assert.deepEqual(fake.shownResults, ["Results for cy300"]);
});

test("spaces and symbols are made safe in the URL", async () => {
  const fake = makeFakeServer({});
  startDeckSearch("MAJ Jones & co", fake.handlers, 0);

  await wait(30);
  assert.deepEqual(fake.requestedUrls, ["/api/decks?search=MAJ%20Jones%20%26%20co"]);
});
