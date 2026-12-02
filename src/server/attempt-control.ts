// Admin control over a mock test's clock: pause and resume, set the time left, and reopen a finished test with
// more time. Not a "use server" module: the admin actions in src/server/actions/admin-live.ts call these after
// checking the admin session.
//
// Every change is written with a guard on the attempt's status (and section), so a student who submits or
// moves to the next section at the same moment never ends up with a clock that was based on an older state.
import { prisma } from "@/lib/prisma";
import { computeTiming } from "@/lib/attempt-timing";
import { loadAttemptContext, type AttemptContext } from "@/server/attempts";

export const PAUSED_MESSAGE = "The test is paused by the invigilator. Your time has stopped and nothing can be answered until it resumes.";

export type ControlResult = { ok: true; message?: string } | { ok: false; error: string };

const RACE = "The student's test just changed (new section or submitted). Please try again.";

function notTimed(ctx: AttemptContext): string | null {
  if (ctx.attempt.status !== "IN_PROGRESS") return "This test has already ended.";
  if (ctx.attempt.mode !== "MOCK") return "Practice sessions have no time limit.";
  if (!ctx.timing.overallDeadline) return "This test has no time limit.";
  return null;
}

/** The moment the clock is read at: now, or the moment of the pause while paused. */
function clockNow(ctx: AttemptContext) {
  return ctx.attempt.pausedAt?.getTime() ?? Date.now();
}

/** Time left in the open section (sectional papers) or the whole test, in ms. */
export function timeLeftMs(ctx: AttemptContext): number | null {
  const d = ctx.timing.sectional ? ctx.timing.sectionDeadline : ctx.timing.overallDeadline;
  return d ? d.getTime() - clockNow(ctx) : null;
}

/** The section fields as the clock has them now, written back with any change so they never go stale. */
function sectionFields(ctx: AttemptContext) {
  const t = ctx.timing;
  return t.sectional
    ? { currentSection: t.currentSection, sectionStartedAt: t.sectionStartedAt, sectionExtraSeconds: t.sectionExtraSeconds }
    : {};
}

async function writeIfUnchanged(ctx: AttemptContext, data: Record<string, unknown>, extraWhere: Record<string, unknown> = {}) {
  const { count } = await prisma.attempt.updateMany({
    where: { id: ctx.attempt.id, status: "IN_PROGRESS", currentSection: ctx.attempt.currentSection, ...extraWhere },
    data,
  });
  return count === 1;
}

/**
 * Sets the time left to exactly `seconds`: for the open section on sectional papers (later sections keep their
 * own time), otherwise for the whole test. Works while paused too (the student then gets that time on resume).
 */
export async function setTimeLeft(ctx: AttemptContext, seconds: number): Promise<ControlResult> {
  const bad = notTimed(ctx);
  if (bad) return { ok: false, error: bad };
  const t = ctx.timing;
  const target = clockNow(ctx) + seconds * 1000;
  let data: Record<string, unknown>;
  if (t.sectional && t.sectionDeadline) {
    const delta = Math.round((target - t.sectionDeadline.getTime()) / 1000);
    data = { ...sectionFields(ctx), sectionExtraSeconds: t.sectionExtraSeconds + delta, endsAt: new Date(t.overallDeadline!.getTime() + delta * 1000) };
  } else {
    data = { endsAt: new Date(target) };
  }
  return (await writeIfUnchanged(ctx, data)) ? { ok: true } : { ok: false, error: RACE };
}

/** Adds minutes to the time left (open section on sectional papers). */
export async function addTime(ctx: AttemptContext, seconds: number): Promise<ControlResult> {
  const left = timeLeftMs(ctx);
  if (left === null) return { ok: false, error: notTimed(ctx) ?? "This test has no time limit." };
  return setTimeLeft(ctx, Math.max(0, Math.round(left / 1000)) + seconds);
}

/** Freezes the clock. The student's screen shows that the test is paused and nothing can be answered. */
export async function pauseAttempt(ctx: AttemptContext): Promise<ControlResult> {
  const bad = notTimed(ctx);
  if (bad) return { ok: false, error: bad };
  if (ctx.attempt.pausedAt) return { ok: true, message: "Already paused." };
  const ok = await writeIfUnchanged(ctx, { ...sectionFields(ctx), endsAt: ctx.timing.overallDeadline, pausedAt: new Date() }, { pausedAt: null });
  return ok ? { ok: true } : { ok: false, error: RACE };
}

/** Restarts the clock: every deadline moves on by the time the test stood paused. */
export async function resumeAttempt(ctx: AttemptContext): Promise<ControlResult> {
  if (ctx.attempt.status !== "IN_PROGRESS") return { ok: false, error: "This test has already ended." };
  const pausedAt = ctx.attempt.pausedAt;
  if (!pausedAt) return { ok: true, message: "The test is not paused." };
  const t = ctx.timing;
  const secs = Math.max(0, Math.round((Date.now() - pausedAt.getTime()) / 1000));
  const shift = (d: Date | null) => (d ? new Date(d.getTime() + secs * 1000) : d);
  const ok = await writeIfUnchanged(
    ctx,
    {
      ...sectionFields(ctx),
      ...(t.sectional ? { sectionStartedAt: shift(t.sectionStartedAt) } : {}),
      endsAt: shift(t.overallDeadline),
      pausedAt: null,
      pausedSeconds: ctx.attempt.pausedSeconds + secs,
    },
    { pausedAt }
  );
  return ok ? { ok: true } : { ok: false, error: RACE };
}

/**
 * Reopens a finished mock with `seconds` more time. The student continues in the section they were in when the
 * test ended (sectional papers; later sections then get their normal time), with all their answers kept.
 * The result, solutions and advisor close again until the test is submitted once more.
 */
export async function reopenAttempt(attemptId: string, session: Record<string, unknown>, seconds: number): Promise<ControlResult & { section?: string | null }> {
  const ctx = await loadAttemptContext(attemptId, session);
  if (!ctx) return { ok: false, error: "This attempt no longer exists." };
  const a = ctx.attempt;
  if (a.status === "IN_PROGRESS") return { ok: false, error: "This test is still running. Use Time to add minutes." };
  if (a.mode !== "MOCK") return { ok: false, error: "Only mock tests can be reopened." };

  const now = new Date();
  const ended = a.submittedAt ?? now;
  let data: Record<string, unknown>;
  let section: string | null = null;
  if (ctx.timing.sectional) {
    // The section that was open when the test ended.
    const atEnd = computeTiming({ ...a, pausedAt: null }, ctx.sections, ctx.pattern, new Date(ended.getTime() - 1000)).state;
    const idx = atEnd.currentSection;
    const order = atEnd.order;
    const dur = (name: string) => ctx.sections.find((s) => s.name === name)?.durationSeconds ?? 0;
    section = order[idx] ?? null;
    let later = 0;
    for (let i = idx + 1; i < order.length; i++) later += dur(order[i]);
    data = {
      currentSection: idx,
      sectionStartedAt: now,
      sectionExtraSeconds: seconds - dur(order[idx]),
      endsAt: new Date(now.getTime() + (seconds + later) * 1000),
    };
  } else {
    data = { endsAt: new Date(now.getTime() + seconds * 1000) };
  }
  const gap = Math.max(0, Math.round((now.getTime() - ended.getTime()) / 1000));
  const { count } = await prisma.attempt.updateMany({
    where: { id: attemptId, status: a.status, submittedAt: a.submittedAt },
    data: { ...data, status: "IN_PROGRESS", submittedAt: null, pausedAt: null, pausedSeconds: a.pausedSeconds + gap, untimedEndedAt: null },
  });
  if (count !== 1) return { ok: false, error: "This attempt just changed. Please try again." };
  return { ok: true, section };
}
