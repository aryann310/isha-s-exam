"use server";

// Live proctor actions. Each one checks the admin session first; errors come back as values because
// production builds hide thrown messages from the browser.
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { loadAttemptContext } from "@/server/attempts";
import { getInspectData, getLiveSnapshot, type LiveSnapshot } from "@/server/admin-data";
import { addTime, pauseAttempt, reopenAttempt, resumeAttempt, setTimeLeft, type ControlResult } from "@/server/attempt-control";
import { pushNotification } from "@/server/push";

type Fail = { ok: false; error: string };
const EXPIRED: Fail = { ok: false, error: "Your admin session has expired. Please log in again." };

async function adminSession() {
  const session = await getSession();
  return session && session.role === "ADMIN" ? session : null;
}

export async function adminLiveSnapshotAction(): Promise<{ ok: true; data: LiveSnapshot } | Fail> {
  if (!(await adminSession())) return EXPIRED;
  return { ok: true, data: await getLiveSnapshot() };
}

export async function adminInspectAttemptAction(attemptId: string) {
  if (!(await adminSession())) return EXPIRED;
  const data = await getInspectData(attemptId);
  return data ? { ok: true as const, data } : { ok: false as const, error: "This attempt no longer exists." };
}

/** Loads a running attempt with its clock brought up to date (so changes go to the section the student is in). */
async function withAttempt(attemptId: string, fn: (ctx: NonNullable<Awaited<ReturnType<typeof loadAttemptContext>>>) => Promise<ControlResult>): Promise<ControlResult> {
  const session = await adminSession();
  if (!session) return EXPIRED;
  const ctx = await loadAttemptContext(attemptId, session);
  if (!ctx) return { ok: false, error: "This attempt no longer exists." };
  return fn(ctx);
}

const validMinutes = (m: number, max: number) => Number.isInteger(m) && m >= 1 && m <= max;

/** Adds minutes to a running mock (to the current section on sectional papers). */
export async function adminAddTimeAction(attemptId: string, minutes: number): Promise<ControlResult> {
  if (!validMinutes(minutes, 180)) return { ok: false, error: "Choose between 1 and 180 minutes." };
  return withAttempt(attemptId, (ctx) => addTime(ctx, minutes * 60));
}

/** Sets the time left of a running mock to exactly this many minutes (current section on sectional papers). */
export async function adminSetTimeLeftAction(attemptId: string, minutes: number): Promise<ControlResult> {
  if (!validMinutes(minutes, 300)) return { ok: false, error: "Choose between 1 and 300 minutes." };
  return withAttempt(attemptId, (ctx) => setTimeLeft(ctx, minutes * 60));
}

export async function adminPauseAction(attemptId: string): Promise<ControlResult> {
  return withAttempt(attemptId, pauseAttempt);
}

export async function adminResumeAction(attemptId: string): Promise<ControlResult> {
  return withAttempt(attemptId, resumeAttempt);
}

/**
 * Reopens a finished mock with more time and tells the student (bell, plus a device alert if they turned
 * alerts on), with a link straight back into the test.
 */
export async function adminReopenAction(attemptId: string, minutes: number): Promise<ControlResult> {
  const session = await adminSession();
  if (!session) return EXPIRED;
  if (!validMinutes(minutes, 300)) return { ok: false, error: "Choose between 1 and 300 minutes." };
  const res = await reopenAttempt(attemptId, session, minutes * 60);
  if (!res.ok) return res;

  const attempt = await prisma.attempt.findUnique({ where: { id: attemptId }, select: { userId: true, paper: { select: { title: true } } } });
  if (attempt) {
    try {
      const where = res.section ? ` in ${res.section}` : "";
      const n = await prisma.notification.create({
        data: {
          kind: "CUSTOM",
          title: `Your test is open again: ${attempt.paper.title}`.slice(0, 90),
          body: `You have ${minutes} more minute${minutes === 1 ? "" : "s"}${where}. Your answers are kept; continue where you left off.`,
          link: `/exam/${attemptId}`,
          audience: "SELECTED",
          createdBy: (session.username as string) || (session.name as string) || "Admin",
          recipients: { create: [{ userId: attempt.userId }] },
        },
      });
      await pushNotification(n.id);
    } catch (err) {
      console.error("reopen notice failed:", err);
    }
  }
  return { ok: true, message: res.section ? `Reopened in ${res.section}.` : undefined };
}
