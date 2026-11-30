// Device alerts for the signed-in user. GET = the site's public push key, POST = save this device's push
// subscription, DELETE = forget it (alerts turned off on this device).
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { vapidKeys } from "@/server/push";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const KEY_RE = /^[A-Za-z0-9_-]{10,200}={0,2}$/;

function readEndpoint(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 1000) return null;
  try {
    return new URL(raw).protocol === "https:" ? raw : null;
  } catch {
    return null;
  }
}

export async function GET() {
  const session = await getSession();
  if (!session) return Response.json({ error: "Please sign in again." }, { status: 401, headers: noStore });
  return Response.json({ publicKey: vapidKeys().publicKey }, { headers: noStore });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Please sign in again." }, { status: 401, headers: noStore });
  let body: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400, headers: noStore });
  }
  const endpoint = readEndpoint(body?.endpoint);
  const p256dh = body?.keys?.p256dh;
  const auth = body?.keys?.auth;
  if (!endpoint || typeof p256dh !== "string" || typeof auth !== "string" || !KEY_RE.test(p256dh) || !KEY_RE.test(auth)) {
    return Response.json({ error: "Bad subscription." }, { status: 400, headers: noStore });
  }
  const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;
  // The same device signing in as someone else moves the alerts to that person.
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, p256dh, auth, userAgent, userId: session.userId },
    update: { p256dh, auth, userAgent, userId: session.userId },
  });
  return new Response(null, { status: 204, headers: noStore });
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Please sign in again." }, { status: 401, headers: noStore });
  let endpoint: string | null = null;
  try {
    endpoint = readEndpoint((await request.json())?.endpoint);
  } catch {
    /* fall through */
  }
  if (!endpoint) return Response.json({ error: "Bad request." }, { status: 400, headers: noStore });
  await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: session.userId } });
  return new Response(null, { status: 204, headers: noStore });
}
