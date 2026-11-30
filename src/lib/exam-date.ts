// The real exam's date (Exam.examDate), shown as a countdown on the students' dashboard.
// Admins enter it in India time; it is stored as an instant (UTC).

export const EXAM_TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60_000; // India has no daylight saving: always UTC+05:30.

/** "2026-12-11T09:00" (IST, for a datetime-local input) from a stored instant. */
export function toIstInput(date: Date | null | undefined): string {
  if (!date) return "";
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);
}

/** Parses a datetime-local value typed in IST ("2026-12-11T09:00" or "2026-12-11"). Empty → null. */
export function parseIstInput(value: string | null | undefined): Date | null {
  const v = (value ?? "").trim();
  if (!v) return null;
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/);
  if (!m) throw new Error("Exam date must look like 2026-12-11 or 2026-12-11T09:00");
  const [, y, mo, d, h = "00", mi = "00"] = m;
  return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi) - IST_OFFSET_MS);
}

/** End of the exam's calendar day in IST (the countdown gives way to "exam day" until then). */
function endOfIstDay(date: Date): Date {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1) - IST_OFFSET_MS);
}

/** "upcoming" before the exam time, "today" from then until the end of that day (IST), else "past". */
export function examDayStatus(examDate: Date, now = new Date()): "upcoming" | "today" | "past" {
  if (now < examDate) return "upcoming";
  return now < endOfIstDay(examDate) ? "today" : "past";
}

/** "Friday, 11 December 2026" and, when a time is set, "9:00 am" (IST). */
export function formatExamDate(date: Date): { day: string; time: string | null } {
  const day = date.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: EXAM_TIME_ZONE });
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const midnight = ist.getUTCHours() === 0 && ist.getUTCMinutes() === 0;
  const time = midnight ? null : date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: EXAM_TIME_ZONE });
  return { day, time };
}
