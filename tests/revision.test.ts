import assert from "node:assert/strict";
import { test } from "node:test";
import { activeSeconds, timeTakenOf } from "../src/lib/active-time.ts";
import { istDayStart, LEARNED_BOX, nextReview, REVISION_GAP_DAYS, revisionState } from "../src/lib/revision.ts";

const now = new Date("2026-12-26T10:00:00Z"); // 3:30 pm IST
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);

test("days start at midnight India time", () => {
  assert.equal(istDayStart(now).toISOString(), "2026-12-25T18:30:00.000Z");
  assert.equal(istDayStart(new Date("2026-12-25T18:29:59Z")).toISOString(), "2026-12-24T18:30:00.000Z");
  assert.equal(istDayStart(now, 1).toISOString(), "2026-12-26T18:30:00.000Z");
});

test("right answers space out until learned; a wrong one starts again tomorrow", () => {
  let box = 0;
  const gaps: number[] = [];
  for (let i = 0; i < 5; i++) {
    const r = nextReview(box, true, now);
    box = r.box;
    gaps.push(r.days);
  }
  assert.deepEqual(gaps, [2, 5, 12, 30, 30]);
  assert.equal(box, LEARNED_BOX);
  assert.equal(REVISION_GAP_DAYS.length, LEARNED_BOX + 1);
  const wrong = nextReview(box, false, now);
  assert.equal(wrong.box, 0);
  assert.equal(wrong.dueAt.toISOString(), istDayStart(now, 1).toISOString());
});

test("a right answer before the due date changes nothing; a wrong one still starts again", () => {
  const due = istDayStart(now, 5);
  assert.deepEqual(nextReview(2, true, now, due), { box: 2, dueAt: due, days: 5 });
  assert.equal(nextReview(2, false, now, due).box, 0);
  assert.equal(nextReview(2, false, now, due).days, 1);
});

test("states", () => {
  const card = (box: number, dueAt: Date, lastReviewedAt: Date | null) => ({ box, dueAt, lastReviewedAt });
  assert.equal(revisionState(null, now, now), "new");
  assert.equal(revisionState(card(0, now, null), null, now), "new");
  assert.equal(revisionState(card(1, days(2), now), days(-3), now), "waiting");
  assert.equal(revisionState(card(1, days(-1), days(-3)), days(-9), now), "due");
  assert.equal(revisionState(card(LEARNED_BOX, days(9), days(-1)), null, now), "learned");
  // Missed again in a newer test: it is due at once, even if it was learned.
  assert.equal(revisionState(card(LEARNED_BOX, days(9), days(-2)), days(-1), now), "due");
});

test("practice time leaves out breaks", () => {
  const at = (min: number) => new Date(now.getTime() + min * 60_000);
  assert.equal(activeSeconds(now, []), 0);
  assert.equal(activeSeconds(now, [at(3), at(1), at(2)]), 180);
  assert.equal(activeSeconds(now, [at(1), at(1441)]), 60 + 600);
  const answers = [{ answeredAt: at(2), selectedAnswer: "A" }, { answeredAt: at(4000), selectedAnswer: null }];
  assert.equal(timeTakenOf({ mode: "PRACTICE", startedAt: now, timeTaken: 99_999, answers }), 120);
  assert.equal(timeTakenOf({ mode: "MOCK", startedAt: now, timeTaken: 3600, answers }), 3600);
});
