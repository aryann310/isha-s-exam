// Limits password guessing: after too many failed sign-ins the same address has to wait. Counted per
// account + address, so nobody can lock a student out from somewhere else, and per address, so one machine
// can't try many usernames. If the counter can't be read or written, sign-in still works.
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";

const WINDOW_MINUTES = 15;
const MAX_PER_USER = 8;
/** High enough for a whole class on one Wi-Fi. */
const MAX_PER_ADDRESS = 200;

const hash = (s: string) => createHash("sha256").update(`login-throttle\n${s}`).digest("hex");

async function clientAddress(): Promise<string> {
  const h = await headers();
  // Set by Vercel itself, so a visitor can't fake them there.
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** Counts one attempt and returns the total in the current window. */
async function count(key: string): Promise<number> {
  const rows = await prisma.$queryRaw<Array<{ fails: number }>>`
    INSERT INTO "LoginThrottle" ("key", "fails", "windowStart") VALUES (${key}, 1, now() AT TIME ZONE 'utc')
    ON CONFLICT ("key") DO UPDATE SET
      "fails" = CASE WHEN "LoginThrottle"."windowStart" < (now() AT TIME ZONE 'utc') - make_interval(mins => ${WINDOW_MINUTES}::int) THEN 1 ELSE "LoginThrottle"."fails" + 1 END,
      "windowStart" = CASE WHEN "LoginThrottle"."windowStart" < (now() AT TIME ZONE 'utc') - make_interval(mins => ${WINDOW_MINUTES}::int) THEN now() AT TIME ZONE 'utc' ELSE "LoginThrottle"."windowStart" END
    RETURNING "fails"`;
  return Number(rows[0]?.fails ?? 0);
}

export interface LoginGate {
  blocked: boolean;
  /** Call after a correct password: this sign-in doesn't count against the limit. */
  clear: () => Promise<void>;
}

/**
 * Counts this sign-in before the password is checked, so attempts sent at the same moment all count.
 * `account` is the user's id (username and email then share one count), or the typed text if there is no such user.
 */
export async function loginGate(account: string): Promise<LoginGate> {
  try {
    const address = await clientAddress();
    const userKey = hash(`user\n${account.toLowerCase()}\n${address}`);
    const addressKey = hash(`address\n${address}`);
    const [byUser, byAddress] = await Promise.all([count(userKey), count(addressKey)]);
    return {
      blocked: byUser > MAX_PER_USER || byAddress > MAX_PER_ADDRESS,
      clear: async () => {
        try {
          const old = new Date(Date.now() - 24 * 3600_000);
          await prisma.loginThrottle.deleteMany({ where: { OR: [{ key: userKey }, { windowStart: { lt: old } }] } });
          await prisma.loginThrottle.updateMany({ where: { key: addressKey, fails: { gt: 0 } }, data: { fails: { decrement: 1 } } });
        } catch (err) {
          console.error("login throttle: clear failed:", err);
        }
      },
    };
  } catch (err) {
    console.error("login throttle: count failed:", err);
    return { blocked: false, clear: async () => undefined };
  }
}

export const LOGIN_BLOCKED = `Too many failed sign-ins. Please wait ${WINDOW_MINUTES} minutes and try again.`;
