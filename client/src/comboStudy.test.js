/**
 * comboStudy.test.js
 *
 * Tests for the "study several decks together" helpers (comboStudy.js).
 * Run them from the client folder with:  npm test
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_COMBINED_DECKS, makeStudyLink, readDeckIds } from "./comboStudy.js";

test("readDeckIds reads a list of ids", () => {
  assert.deepEqual(readDeckIds("3,7,12"), [3, 7, 12]);
});

test("readDeckIds gives no ids when the address has none", () => {
  assert.deepEqual(readDeckIds(null), []);
  assert.deepEqual(readDeckIds(""), []);
});

test("readDeckIds skips bad ids and repeats", () => {
  assert.deepEqual(readDeckIds("3, abc, 3, -1, 0, 2.5, 7"), [3, 7]);
});

test("readDeckIds keeps at most MAX_COMBINED_DECKS ids", () => {
  const manyIds = [];
  for (let id = 1; id <= MAX_COMBINED_DECKS + 5; id++) {
    manyIds.push(id);
  }
  assert.equal(readDeckIds(manyIds.join(",")).length, MAX_COMBINED_DECKS);
});

test("makeStudyLink uses the deck's own page for one deck", () => {
  assert.equal(makeStudyLink([3]), "/quizlet/3");
  assert.equal(makeStudyLink([3], "due"), "/quizlet/3?filter=due");
});

test("makeStudyLink combines several decks", () => {
  assert.equal(makeStudyLink([3, 7]), "/quizlet/study?decks=3,7");
  assert.equal(makeStudyLink([3, 7], "due"), "/quizlet/study?decks=3,7&filter=due");
});
