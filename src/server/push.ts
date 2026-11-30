// Device alerts (Web Push): a notification shows on the student's phone or computer even when the site is
// closed. The browser gives us a push subscription (an endpoint at Google/Apple/Mozilla plus two keys); we
// sign each send with our VAPID key pair so the push service knows it comes from this site.
//
// The VAPID key pair is derived from the database connection string, like the session key, so there is no
// extra secret to manage (VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY override it). If the database password is
// rotated the keys change: old subscriptions are then refused by the push service, deleted here, and each
// device subscribes again with the new key the next time the site is opened.
import { createECDH, createHash } from "node:crypto";
import webpush from "web-push";
import { prisma } from "@/lib/prisma";

let cachedKeys: { publicKey: string; privateKey: string } | null = null;

export function vapidKeys() {
  if (cachedKeys) return cachedKeys;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (pub && priv) return (cachedKeys = { publicKey: pub, privateKey: priv });
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) throw new Error("Server misconfigured: DATABASE_URL is not set.");
  // A hash is a valid P-256 private key except with negligible probability; try the next one if not.
  for (let i = 0; i < 8; i++) {
    const seed = createHash("sha256").update(`exam-portal-vapid-v1\n${i}\n${dbUrl}`).digest();
    try {
      const ecdh = createECDH("prime256v1");
      ecdh.setPrivateKey(seed);
      cachedKeys = { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: seed.toString("base64url") };
      return cachedKeys;
    } catch {
      /* out of range for the curve: next seed */
    }
  }
  throw new Error("Could not derive push keys.");
}

function subject() {
  if (process.env.VAPID_SUBJECT) return process.env.VAPID_SUBJECT;
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "https://isha-s-exam.vercel.app";
}

export interface PushMessage {
  title: string;
  body: string;
  url?: string | null;
  tag?: string;
}

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

/** Sends one message to the given devices. Devices the push service no longer knows are deleted. Never throws. */
async function sendToDevices(subs: Sub[], msg: PushMessage): Promise<{ devices: number; delivered: number }> {
  if (subs.length === 0) return { devices: 0, delivered: 0 };
  const keys = vapidKeys();
  const payload = JSON.stringify({ title: msg.title, body: msg.body, url: msg.url || "/exams", tag: msg.tag });
  const options = {
    vapidDetails: { subject: subject(), publicKey: keys.publicKey, privateKey: keys.privateKey },
    TTL: 24 * 3600, // a phone that is off gets it when it comes back, for up to a day
    urgency: "high" as const,
    timeout: 10_000,
  };

  const results = await Promise.allSettled(
    subs.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options))
  );
  const delivered: string[] = [];
  const gone: string[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") return delivered.push(subs[i].id);
    const status = (r.reason as { statusCode?: number })?.statusCode;
    // 404/410: the device unsubscribed or the app was removed. 401/403: subscribed with an older key.
    if (status === 404 || status === 410 || status === 401 || status === 403) gone.push(subs[i].id);
    else console.warn(`push to ${new URL(subs[i].endpoint).host} failed:`, status ?? (r.reason instanceof Error ? r.reason.message : r.reason));
  });
  try {
    if (gone.length) await prisma.pushSubscription.deleteMany({ where: { id: { in: gone } } });
    if (delivered.length) await prisma.pushSubscription.updateMany({ where: { id: { in: delivered } }, data: { lastPushAt: new Date() } });
  } catch (err) {
    console.error("push bookkeeping failed:", err);
  }
  return { devices: subs.length, delivered: delivered.length };
}

const SUB_SELECT = { id: true, endpoint: true, p256dh: true, auth: true } as const;

/** Push a notification from the bell to the devices of everyone it is meant for. Never throws. */
export async function pushNotification(notificationId: string): Promise<{ devices: number; delivered: number }> {
  try {
    const n = await prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, title: true, body: true, link: true, audience: true, recipients: { select: { userId: true } } },
    });
    if (!n) return { devices: 0, delivered: 0 };
    const subs = await prisma.pushSubscription.findMany({
      where: { user: { isActive: true, ...(n.audience === "SELECTED" ? { id: { in: n.recipients.map((r) => r.userId) } } : {}) } },
      select: SUB_SELECT,
    });
    return await sendToDevices(subs, { title: n.title, body: n.body, url: n.link, tag: n.id });
  } catch (err) {
    console.error("pushNotification failed:", err);
    return { devices: 0, delivered: 0 };
  }
}

/** A test alert to one person's own devices (from the admin page). */
export async function pushTestToUser(userId: string) {
  try {
    const subs = await prisma.pushSubscription.findMany({ where: { userId }, select: SUB_SELECT });
    return await sendToDevices(subs, {
      title: "Test alert",
      body: "Device alerts are working on this device. New papers and messages will show up like this.",
      url: "/admin/notifications",
      tag: `test-${Date.now()}`,
    });
  } catch (err) {
    console.error("pushTestToUser failed:", err);
    return { devices: 0, delivered: 0 };
  }
}
