import assert from "node:assert/strict";
import { test } from "node:test";
import { istDayStart, LEARNED_BOX, nextReview, revisionState } from "../src/lib/revision.ts";
import { canHideOptions, DAILY_GOAL, dailyProgress, heldBack, pickAhead, pickSitting, relevantTo, skillOf, splitPassage, type PlanItem } from "../src/lib/revision-plan.ts";

const now = new Date("2026-12-26T10:00:00Z");
const DAY = 86_400_000;
let n = 0;
const item = (o: Partial<PlanItem> = {}): PlanItem => ({
  questionId: `q${++n}`, examSlug: "cmat", section: "Logical Reasoning", topic: `t${n}`, state: "new", saved: false, box: 0,
  dueAt: null, lastReviewedAt: null, lastWrongAt: new Date(now.getTime() - n * 60_000), ...o,
});
const many = (count: number, o: Partial<PlanItem> = {}) => Array.from({ length: count }, () => item(o));

test("sections map to skills", () => {
  const of: Record<string, string> = {
    "Quantitative Techniques and Data Interpretation": "quant", "Quantitative, Data Interpretation & Data Sufficiency": "quant", "Data Interpretation and Logical Reasoning": "logic",
    "Analytical & Logical Reasoning": "logic", "Verbal Ability and Reading Comprehension": "verbal", "Language Comprehension": "verbal", "General English": "verbal",
    "General Knowledge": "awareness", "Ethics, Morality and Values": "other", "Innovation and Entrepreneurship": "other",
  };
  for (const [section, skill] of Object.entries(of)) assert.equal(skillOf(section), skill, section);
});

test("the next exam comes first, then the same skills from other exams, never another exam's own subjects", () => {
  const own = many(3);
  const nmat = many(20, { examSlug: "nmat", section: "Language Skills" });
  const ethics = many(5, { examSlug: "snap", section: "Ethics, Morality and Values" });
  const all = [...ethics, ...nmat, ...own];
  assert.equal(relevantTo(all, "cmat").length, 23);
  const picked = pickSitting(all, "cmat", now, 10);
  assert.equal(picked.length, 10);
  assert.deepEqual(picked.slice(0, 3).map((i) => i.examSlug), ["cmat", "cmat", "cmat"]);
  assert.ok(!picked.some((i) => i.examSlug === "snap"));
  assert.equal(relevantTo(all, null).length, all.length);
});

test("a sitting mixes reviews and new mistakes, and at most two of a topic", () => {
  const due = many(30, { state: "due", dueAt: now, box: 1 });
  const picked = pickSitting([...due, ...many(30)], "cmat", now, 10);
  // Reviews are piling up, so no new mistake is added; with fewer due, some are.
  assert.equal(picked.filter((i) => i.state === "due").length, 10);
  assert.equal(pickSitting([...due.slice(0, 15), ...many(30)], "cmat", now, 10).filter((i) => i.state === "due").length, 8);
  assert.equal(pickSitting([...due.slice(0, 8), ...many(30)], "cmat", now, 10).filter((i) => i.state === "due").length, 6);
  assert.equal(new Set(picked.map((i) => i.questionId)).size, 10);
  const same = pickSitting([...many(8, { topic: "Averages" }), ...many(8)], "cmat", now, 10);
  assert.equal(same.filter((i) => i.topic === "Averages").length, 2);
  // Nothing else left: the limit gives way.
  assert.equal(pickSitting(many(8, { topic: "Averages" }), "cmat", now, 10).length, 8);
});

test("the day's set ends, and practising ahead leaves out today's questions", () => {
  const doneToday = many(20, { state: "waiting", box: 0, lastReviewedAt: now, dueAt: istDayStart(now, 1) });
  const later = many(3, { state: "waiting", box: 1, lastReviewedAt: new Date(now.getTime() - 2 * DAY), dueAt: istDayStart(now, 3) });
  assert.deepEqual(dailyProgress([...doneToday, ...later, ...many(500)], "cmat", now), { done: 20, left: 0, goal: DAILY_GOAL });
  assert.deepEqual(dailyProgress(many(4), "cmat", now), { done: 0, left: 4, goal: 4 });
  // Another exam's own subjects don't use up the day.
  const ethics = many(20, { examSlug: "snap", section: "Ethics, Morality and Values", state: "waiting", lastReviewedAt: now, dueAt: istDayStart(now, 1) });
  assert.deepEqual(dailyProgress([...ethics, ...many(40)], "cmat", now), { done: 0, left: 20, goal: 20 });
  assert.deepEqual(pickAhead([...doneToday, ...later], now, 10).map((i) => i.questionId), later.map((i) => i.questionId));
});

test("a backlog of 527 stays at 20 a day: the exam's mistakes are all seen in the first week and reviews don't pile up", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const snap = ["General English", "Quantitative, Data Interpretation & Data Sufficiency", "Analytical & Logical Reasoning"];
  const items = [
    ...many(44),
    ...Array.from({ length: 291 }, (_, i) => item({ examSlug: "nmat", section: ["Language Skills", "Quantitative Skills", "Logical Reasoning"][i % 3] })),
    ...Array.from({ length: 192 }, (_, i) => item({ examSlug: "snap", section: snap[i % 3] })),
  ];
  for (let day = 0; day < 47; day++) {
    const at = new Date(now.getTime() + day * DAY);
    const refresh = () => items.forEach((i) => (i.state = revisionState(i.lastReviewedAt ? { box: i.box, dueAt: i.dueAt!, lastReviewedAt: i.lastReviewedAt } : null, i.lastWrongAt, at)));
    let answered = 0;
    for (refresh(); dailyProgress(items, "cmat", at).left > 0; refresh()) {
      for (const i of pickSitting(items, "cmat", at, Math.min(10, dailyProgress(items, "cmat", at).left))) {
        const r = nextReview(i.box, random() < 0.7, at);
        Object.assign(i, { box: r.box, dueAt: r.dueAt, lastReviewedAt: at });
        answered++;
      }
    }
    assert.equal(answered, DAILY_GOAL);
    if (day === 6) assert.ok(items.filter((i) => i.examSlug === "cmat").every((i) => i.lastReviewedAt));
  }
  assert.ok(items.filter((i) => i.state === "due").length < 40);
  assert.ok(items.filter((i) => i.examSlug === "cmat" && i.box >= LEARNED_BOX).length >= 35);
});

test("questions stay out while the student may still answer them", () => {
  const a = (o: object) => ({ paperId: "p", mode: "MOCK", status: "SUBMITTED", endedAt: now, live: false, pending: false, ...o });
  const old = new Date(now.getTime() - DAY);
  assert.equal(heldBack([a({})]).papers.size, 0);
  assert.deepEqual([...heldBack([a({}), a({ status: "IN_PROGRESS", live: true })]).papers], ["p"]);
  const pending = heldBack([a({ endedAt: old }), a({ pending: true })]);
  // A try finished for good already opened the solutions: a retake left part-way must not hide its mistakes.
  assert.equal(pending.papers.size, 0);
  const allOpen = heldBack([a({ endedAt: old, pending: true }), a({ pending: true })]);
  assert.deepEqual([...allOpen.papers], ["p"]);
  assert.deepEqual(allOpen.waiting.map((w) => w.endedAt), [now]);
  assert.equal(heldBack([a({ endedAt: old, pending: true }), a({})]).papers.size, 0);
  // Running again: held back, but not as "waiting for unanswered questions".
  assert.equal(heldBack([a({ pending: true }), a({ status: "IN_PROGRESS", live: true })]).waiting.length, 0);
});

test("options are hidden only when the question can be worked out without them", () => {
  assert.ok(canHideOptions("A train 120 m long crosses a pole in 6 seconds. What is its speed in km/h?"));
  assert.ok(!canHideOptions("Which of the following is a prime number?"));
  assert.ok(!canHideOptions("He was ______ by the noise."));
  assert.ok(!canHideOptions("Which of the below pendulums will have the highest time period?"));
  assert.ok(!canHideOptions("Find the odd one out."));
});

test("long passages are split from their question; tables and short text are not", () => {
  const long = "Read the passage.\n\n" + "Words and more words. ".repeat(80);
  assert.equal(splitPassage(`${long}\n\nWhat is the main idea?`)?.ask, "What is the main idea?");
  assert.equal(splitPassage("Short passage.\n\nWhat?"), null);
  assert.equal(splitPassage(`${long}\n\n| A | B |\n|---|---|\n| 1 | 2 |`), null);
});
