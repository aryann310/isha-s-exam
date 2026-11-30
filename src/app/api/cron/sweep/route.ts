// Runs the scheduled work that otherwise only happens when someone has the site open: announcing papers that
// just went live or reached their opening time (with device alerts), and deleting papers past their delete time.
// Called every few minutes by .github/workflows/sweep.yml. It needs no secret: it only does what any signed-in
// page load already triggers, both steps are idempotent, and they are throttled per server instance.
import { announceNewPapers } from "@/server/notifications";
import { purgeExpiredPapers } from "@/server/paper-expiry";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const deleted = await purgeExpiredPapers();
  let announced = 0;
  try {
    announced = await announceNewPapers();
  } catch (err) {
    console.error("sweep: announceNewPapers failed:", err);
    return Response.json({ ok: false }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
  return Response.json({ ok: true, announced, deleted }, { headers: { "Cache-Control": "no-store" } });
}
