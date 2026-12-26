// The days left before an exam as an answer sheet: a row for each weekday, a column for each week,
// a bubble for each day. Today is filled in; the exam day is the last one. Server component.
const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 330 * 60_000;
const ROWS = ["M", "T", "W", "T", "F", "S", "S"];
/** More weeks than this do not fit; the sheet then shows the last weeks before the exam. */
const MAX_WEEKS = 14;

/** Day number in India (whole days since 1970). */
const istDay = (d: Date) => Math.floor((d.getTime() + IST_OFFSET_MS) / DAY_MS);
/** Monday = 0 … Sunday = 6 (day 0, 1 January 1970, was a Thursday). */
const weekday = (day: number) => (day + 3) % 7;

export function daysUntil(exam: Date, now = new Date()) {
  return istDay(exam) - istDay(now);
}

export function ExamCalendar({ examDate, now = new Date() }: { examDate: Date; now?: Date }) {
  const today = istDay(now);
  const last = istDay(examDate);
  const lastMonday = last - weekday(last);
  const firstMonday = Math.max(today - weekday(today), lastMonday - (MAX_WEEKS - 1) * 7);
  const weeks = (lastMonday - firstMonday) / 7 + 1;
  const month = (day: number) => new Date(day * DAY_MS).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
  const date = (day: number) => new Date(day * DAY_MS).getUTCDate();

  return (
    <div
      role="img"
      aria-label={`${last - today} days left, a bubble for each`}
      className="inline-grid gap-1 text-white sm:gap-1.5"
      style={{ gridTemplateColumns: `1.25rem repeat(${weeks}, auto)` }}
    >
      <span />
      {Array.from({ length: weeks }, (_, w) => {
        const monday = firstMonday + w * 7;
        // The month's name goes over the week it starts in, and over the first week.
        const starts = w === 0 || date(monday + 6) <= 7;
        return (
          <span key={w} className="h-5 w-7 text-xs font-semibold text-exam-on-dark sm:w-8">
            {starts ? month(w === 0 ? Math.max(monday, today) : monday + 6) : ""}
          </span>
        );
      })}
      {ROWS.map((label, row) => [
        <span key={`r${row}`} className="self-center text-xs font-semibold text-exam-on-dark">
          {label}
        </span>,
        ...Array.from({ length: weeks }, (_, w) => {
          const day = firstMonday + w * 7 + row;
          const base = "flex size-7 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums sm:size-8 sm:text-xs";
          if (day < today || day > last) return <span key={day} className={base} />;
          if (day === last) {
            return (
              <span key={day} className={`${base} bg-white font-bold text-exam-dark outline-2 outline-offset-2 outline-white`}>
                {date(day)}
              </span>
            );
          }
          if (day === today) {
            return (
              <span key={day} className={`${base} bubble-filled bg-exam-pop font-bold text-exam-dark`}>
                {date(day)}
              </span>
            );
          }
          return (
            <span key={day} className={`${base} border-[1.5px] border-white/45`}>
              {date(day)}
            </span>
          );
        }),
      ])}
    </div>
  );
}
