import assert from "node:assert/strict";
import { test } from "node:test";
import { LEARNED_BOX, nextReview, revisionState } from "../src/lib/revision.ts";
import { dailyProgress, pickChosen, pickSitting, type PlanItem } from "../src/lib/revision-plan.ts";
import { buildPlan, GOAL_PAPER_DAY, GOAL_REVISE_DAY, paperOrder, type PlanFinish, type PlanPaper } from "../src/lib/study-plan.ts";

const DAY = 86_400_000;
const now = new Date("2026-12-26T10:00:00Z");
const examDate = new Date("2027-02-10T18:30:00Z"); // 11 Feb 2027, midnight in India
const day = (d: number) => new Date(now.getTime() + d * DAY);
const paper = (title: string, year: number, openAttemptId: string | null = null): PlanPaper => ({ id: title, title, year, minutes: 180, openAttemptId });
const finish = (paperId: string, at: Date, o: Partial<PlanFinish> = {}): PlanFinish => ({ attemptId: `a-${paperId}`, paperId, title: paperId, endedAt: at, pending: false, mistakes: 25, redone: 0, ...o });
const papers = [paper("Mock 1", 0), paper("2026", 2026), paper("2021", 2021), paper("2022", 2022), paper("2023 S1", 2023), paper("2023 S2", 2023), paper("2024 S1", 2024), paper("2024 S2", 2024), paper("2025 S1", 2025), paper("2025 S2", 2025)];
const plan = (o: Partial<Parameters<typeof buildPlan>[0]> = {}) => buildPlan({ examDate, now, papers, finished: [], ...o })!;

test("oldest papers first, original mocks just before the newest year, one already started before all", () => {
  assert.deepEqual(paperOrder(papers).map((p) => p.title).slice(-3), ["2025 S2", "Mock 1", "2026"]);
  assert.equal(paperOrder([...papers, paper("2024 S3", 2024, "x")])[0].title, "2024 S3");
});

test("all papers fit, each followed by a day to go through it, with light days before the exam", () => {
  const p = plan();
  assert.equal(p.daysLeft, 47);
  assert.equal(p.papersPlanned, 10);
  assert.equal(p.today.kind, "paper");
  assert.equal(p.goal, GOAL_PAPER_DAY);
  p.days.forEach((d, i) => {
    if (d.kind === "paper") assert.deepEqual([p.days[i + 1].kind, p.days[i + 1].title], ["review", d.title]);
  });
  assert.equal(p.days.at(-1)!.kind, "exam");
  assert.equal(p.days.at(-1)!.date.getTime(), examDate.getTime());
  assert.equal(p.days.at(-2)!.kind, "light");
  assert.ok(p.days.filter((d) => d.kind === "paper").every((d) => examDate.getTime() - d.date.getTime() >= 3 * DAY));
});

test("the paper day, then the review, then revision; a missed paper waits for the student", () => {
  const taken = plan({ finished: [finish("2021", now)] });
  assert.deepEqual([taken.today.kind, taken.today.kind === "paper" && taken.today.done], ["paper", true]);
  assert.deepEqual([taken.days[1].kind, taken.days[1].title], ["review", "2021"]);
  const after = (d: number, o: Partial<PlanFinish> = {}) => plan({ now: day(d), finished: [finish("2021", now, o)] });
  assert.equal(after(1).today.kind, "review");
  assert.equal(after(1).goal, GOAL_REVISE_DAY);
  const gone = after(1, { redone: 25 });
  assert.ok(gone.today.kind === "review" && gone.today.done);
  assert.equal(after(2).today.kind, "review"); // left undone: offered again
  assert.equal(after(2, { redone: 25 }).today.kind, "revise");
  assert.equal(after(1, { pending: true, mistakes: 0 }).today.kind, "review");
  assert.equal(after(1, { mistakes: 0 }).today.kind, "revise");
  // Put off, the paper no longer keeps the day's revision small.
  assert.deepEqual([after(4).goal, after(8).goal], [GOAL_PAPER_DAY, GOAL_REVISE_DAY]);
  // Its day comes, and it stays today's job however long she waits.
  for (const d of [6, 9, 15]) {
    const j = after(d).today;
    assert.ok(j.kind === "paper" && !j.done && j.paper.title === (d < 15 ? "2022" : j.paper.title), `day ${d}: ${j.kind}`);
  }
});

test("late on, papers that can't fit are dropped, oldest first; the last days are light; no plan after the exam", () => {
  const late = plan({ now: day(38) }); // 9 days left
  const titles = late.days.filter((d) => d.kind === "paper").map((d) => d.title);
  assert.deepEqual(titles, ["2025 S1", "2025 S2", "Mock 1", "2026"].slice(-titles.length));
  assert.ok(titles.length >= 3);
  assert.equal(plan({ now: day(45) }).today.kind, "light");
  assert.equal(plan({ now: day(46) }).daysLeft, 1);
  assert.equal(buildPlan({ examDate, now: day(47), papers, finished: [] }), null);
  assert.equal(plan({ papers: [] }).today.kind, "revise");
});

for (const start of [1, 2, 3, 4, 5]) test(`followed for 47 days, every paper is taken and its mistakes don't pile up (run ${start})`, () => {
  let seed = start * 7919;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sections = ["Quantitative Techniques and Data Interpretation", "General Awareness", "Logical Reasoning", "Language Comprehension", "Innovation and Entrepreneurship"];
  type Item = PlanItem & { paperId: string; seen: number };
  const items: Item[] = [];
  const add = (examSlug: string, paperId: string, count: number, at: Date) => {
    for (let i = 0; i < count; i++) items.push({ questionId: `q${items.length}`, paperId, examSlug, section: sections[examSlug === "cmat" ? i % 5 : (i % 2) * 2], topic: `t${items.length}`, state: "new", saved: false, box: 0, dueAt: null, lastReviewedAt: null, lastWrongAt: at, seen: 0 });
  };
  add("cmat", "2022", 44, day(-4));
  add("nmat", "n", 403, day(-20));
  const finished = [finish("2022", day(-4))];
  const setStates = (at: Date) => items.forEach((i) => (i.state = revisionState(i.lastReviewedAt ? { box: i.box, dueAt: i.dueAt!, lastReviewedAt: i.lastReviewedAt } : null, i.lastWrongAt, at)));
  let most = 0;
  for (let d = 0; d < 47; d++) {
    const at = day(d);
    setStates(at);
    for (const f of finished) {
      const missed = items.filter((i) => i.paperId === f.paperId);
      Object.assign(f, { mistakes: missed.length, redone: missed.filter((i) => i.lastReviewedAt && i.lastReviewedAt > f.endedAt).length });
    }
    const { today, goal } = plan({ now: at, finished });
    let answered = 0;
    const answer = (list: Item[]) => {
      for (const i of list) {
        const r = nextReview(i.box, random() < Math.min(0.95, 0.6 + 0.1 * i.seen++), at);
        Object.assign(i, { box: r.box, dueAt: r.dueAt, lastReviewedAt: at });
        answered++;
      }
      setStates(at);
    };
    if (today.kind === "review") answer(pickChosen(items.filter((i) => i.paperId === today.finish.paperId), today.target));
    for (let left; (left = dailyProgress(items, "cmat", at, goal).left) > 0; ) answer(pickSitting(items, "cmat", at, Math.min(10, left), goal));
    most = Math.max(most, answered);
    if (today.kind === "paper") {
      add("cmat", today.paper.id, 25, at);
      finished.push(finish(today.paper.id, at));
    }
  }
  setStates(day(47));
  const own = items.filter((i) => i.examSlug === "cmat");
  const learned = own.filter((i) => i.box >= LEARNED_BOX).length;
  const waiting = own.filter((i) => i.state === "due" && i.box < LEARNED_BOX).length;
  if (process.env.SHOW) console.log(`papers ${finished.length}, learned ${learned} of ${own.length}, reviews waiting ${waiting}, most in a day ${most}`);
  assert.equal(finished.length, 10);
  assert.ok(most <= GOAL_REVISE_DAY);
  assert.ok(own.every((i) => i.lastReviewedAt));
  assert.ok(learned >= own.length * 0.7);
  assert.ok(waiting <= 2 * GOAL_REVISE_DAY); // never more than two days' work behind
});
