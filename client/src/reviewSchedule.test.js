/**
 * reviewSchedule.test.js
 *
 * Tests for the spaced repetition schedule (reviewSchedule.js), using Node's
 * built-in test runner. Run them from the client folder with:  npm test
 * Every test passes "today" in, so the results don't depend on the real date.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  isDue,
  keepScheduleInDeck,
  listDueKeys,
  makeDateText,
  scheduleAnswer,
} from "./reviewSchedule.js";

const TODAY = "2026-12-04";

test("makeDateText pads the month and day", () => {
  assert.equal(makeDateText(new Date(2026, 0, 5)), "2026-01-05");
});

test("addDays crosses months and years", () => {
  assert.equal(addDays("2026-12-04", 1), "2026-12-05");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-02-27", 3), "2026-03-02");
});

test("a new card is not due", () => {
  assert.equal(isDue(undefined, TODAY), false);
});

test("a card is due on and after its date, not before", () => {
  assert.equal(isDue({ step: 0, due: "2026-12-03" }, TODAY), true);
  assert.equal(isDue({ step: 0, due: TODAY }, TODAY), true);
  assert.equal(isDue({ step: 0, due: "2026-12-05" }, TODAY), false);
});

test("Got it on a new card brings it back tomorrow", () => {
  const schedule = scheduleAnswer({}, "card", true, TODAY);
  assert.deepEqual(schedule.card, { step: 0, due: "2026-12-05" });
});

test("each Got it in a row waits longer: 1, 3, 7, 14, then 30 days", () => {
  let schedule = {};
  let day = TODAY;
  const gaps = [];
  for (let i = 0; i < 5; i++) {
    schedule = scheduleAnswer(schedule, "card", true, day);
    // Work out the gap from this day to the new due date.
    const gapMs = new Date(schedule.card.due) - new Date(day);
    gaps.push(Math.round(gapMs / (24 * 60 * 60 * 1000)));
    day = schedule.card.due; // come back exactly when it's due
  }
  assert.deepEqual(gaps, [1, 3, 7, 14, 30]);
});

test("the gap stays at 30 days after the last step", () => {
  const schedule = scheduleAnswer({ card: { step: 4, due: TODAY } }, "card", true, TODAY);
  assert.deepEqual(schedule.card, { step: 4, due: addDays(TODAY, 30) });
});

test("Still learning sends a card back to the start, due today", () => {
  const schedule = scheduleAnswer({ card: { step: 3, due: TODAY } }, "card", false, TODAY);
  assert.deepEqual(schedule.card, { step: 0, due: TODAY });
  assert.equal(isDue(schedule.card, TODAY), true);
});

test("Got it on a card that isn't due yet keeps its date", () => {
  const before = { card: { step: 2, due: "2026-12-10" } };
  const after = scheduleAnswer(before, "card", true, TODAY);
  assert.deepEqual(after.card, { step: 2, due: "2026-12-10" });
});

test("scheduleAnswer doesn't change the old schedule", () => {
  const before = {};
  scheduleAnswer(before, "card", true, TODAY);
  assert.deepEqual(before, {});
});

test("listDueKeys finds only the due cards", () => {
  const schedule = {
    late: { step: 1, due: "2026-12-01" },
    today: { step: 0, due: TODAY },
    later: { step: 2, due: "2026-12-20" },
  };
  assert.deepEqual(listDueKeys(schedule, TODAY).sort(), ["late", "today"]);
});

test("keepScheduleInDeck drops cards no longer in the deck", () => {
  const schedule = { kept: { step: 0, due: TODAY }, gone: { step: 0, due: TODAY } };
  assert.deepEqual(keepScheduleInDeck(schedule, ["kept", "new"]), { kept: { step: 0, due: TODAY } });
});
