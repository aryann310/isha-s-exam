import assert from "node:assert/strict";
import { test } from "node:test";
import { computeTiming } from "../src/lib/attempt-timing.ts";
import { getPattern, isAnswerCorrect, marksFor, resolvePaperSections } from "../src/lib/exam-patterns.ts";

const T0 = new Date("2026-12-26T04:00:00Z");
const after = (min: number) => new Date(T0.getTime() + min * 60_000);
const base = { mode: "MOCK", startedAt: T0, endsAt: after(120), sectionOrder: null, currentSection: 0, sectionStartedAt: T0, sectionExtraSeconds: 0 };
const nmat = getPattern("NMAT");
const nmatPaper = { examPattern: "NMAT", sectionConfig: null } as Parameters<typeof resolvePaperSections>[0];
const nmatQuestions = nmat.sections.map((s, i) => ({ section: s.name, questionNumber: i + 1 }));
const sections = resolvePaperSections(nmatPaper, nmatQuestions);

test("answers: options, blanks and typed answers", () => {
  assert.equal(isAnswerCorrect("MCQ", "B", "B"), true);
  assert.equal(isAnswerCorrect("MCQ", "B", "C"), false);
  assert.equal(isAnswerCorrect("MCQ", "B", null), false);
  assert.equal(isAnswerCorrect("TITA", "12|12.5", "12.5"), true);
  assert.equal(isAnswerCorrect("TITA", "12", "13"), false);
});

test("marks: quarter negative marks are kept exactly", () => {
  const paper = { correctMarks: 1, incorrectMarks: -0.25, unattemptedMarks: 0, titaCorrectMarks: null, titaIncorrectMarks: 0, sectionConfig: null };
  assert.deepEqual(marksFor(paper, "MCQ"), { correct: 1, incorrect: -0.25 });
  assert.deepEqual(marksFor(paper, "TITA"), { correct: 1, incorrect: 0 });
});

test("sectional clock: opens the next section when time runs out, and ends after the last", () => {
  const first = sections[0].durationSeconds! / 60;
  const total = sections.reduce((t, s) => t + s.durationSeconds!, 0) / 60;
  assert.equal(computeTiming(base, sections, nmat, after(first - 1)).state.currentSection, 0);
  const moved = computeTiming(base, sections, nmat, after(first + 1));
  assert.equal(moved.state.currentSection, 1);
  assert.equal(moved.changed, true);
  assert.equal(computeTiming(base, sections, nmat, after(total - 1)).state.finished, false);
  assert.equal(computeTiming(base, sections, nmat, after(total)).state.finished, true);
});

test("a paused test never runs out", () => {
  const { state } = computeTiming({ ...base, pausedAt: after(5) }, sections, nmat, after(10_000));
  assert.equal(state.finished, false);
  assert.equal(state.currentSection, 0);
});

test("single clock ends exactly at the deadline; practice has none", () => {
  const snap = getPattern("SNAP");
  assert.equal(computeTiming({ ...base, endsAt: after(60) }, [], snap, after(59)).state.finished, false);
  assert.equal(computeTiming({ ...base, endsAt: after(60) }, [], snap, after(60)).state.finished, true);
  assert.equal(computeTiming({ ...base, mode: "PRACTICE" }, [], snap, after(99_999)).state.finished, false);
});
