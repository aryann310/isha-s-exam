// The test screen's clock check (every few seconds): whether the test is still running, paused by the
// invigilator, which section is open, and the current deadline (an admin may have added or set the time).
import { getSession } from "@/lib/auth/session";
import { loadAttemptContext } from "@/server/attempts";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ attemptId: string }> }) {
  const headers = { "Cache-Control": "no-store" };
  const session = await getSession();
  if (!session) return Response.json({ error: "Please sign in again." }, { status: 401, headers });
  const { attemptId } = await params;
  const ctx = await loadAttemptContext(attemptId, session);
  if (!ctx) return Response.json({ error: "Not found" }, { status: 404, headers });
  const t = ctx.timing;
  const deadline = t.sectional ? t.sectionDeadline : t.overallDeadline;
  const pausedAt = ctx.attempt.pausedAt;
  return Response.json(
    {
      status: ctx.attempt.status,
      section: t.currentSection,
      deadline: deadline?.toISOString() ?? null,
      paused: !!pausedAt,
      // While paused the time left stands still; this is it.
      pausedLeft: pausedAt && deadline ? Math.max(0, Math.floor((deadline.getTime() - pausedAt.getTime()) / 1000)) : null,
      serverNow: new Date().toISOString(),
    },
    { headers }
  );
}
