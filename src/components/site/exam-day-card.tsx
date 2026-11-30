import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { Countdown } from "@/components/site/countdown";
import { examDayStatus, formatExamDate } from "@/lib/exam-date";
import type { ExamTheme } from "@/lib/exam-theme";

/**
 * Dashboard banner counting down to the real exam (Exam.examDate), in that exam's own colours and font.
 * On the day itself it turns into a good-luck message; after that day it disappears.
 */
export function ExamDayCard({
  exam,
  studentName,
  now = new Date(),
}: {
  exam: { name: string; slug: string; theme: ExamTheme; examDate: Date; mockCount: number };
  studentName: string;
  now?: Date;
}) {
  const status = examDayStatus(exam.examDate, now);
  if (status === "past") return null;
  const { day, time } = formatExamDate(exam.examDate);
  const firstName = studentName.split(/[\s_.-]+/)[0] || studentName;

  return (
    <section
      aria-label={`${exam.name} exam countdown`}
      data-exam-theme={exam.theme}
      className="relative overflow-hidden rounded-2xl bg-exam-dark text-white"
    >
      {/* Large exam name as a quiet backdrop. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-4 -bottom-10 font-exam font-bold text-[9rem] leading-none text-white/[0.06] select-none"
      >
        {exam.name}
      </span>

      <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6 px-6 sm:px-8 py-7">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-2 rounded-md bg-white px-2 py-1 font-exam text-xs font-bold leading-none text-exam-dark">
            {exam.name} {status === "today" ? "· TODAY" : "· EXAM DAY"}
          </span>
          {status === "today" ? (
            <>
              <h2 className="font-exam text-2xl sm:text-3xl font-bold">It&apos;s {exam.name} day. All the best, {firstName}!</h2>
              <p className="text-exam-on-dark leading-relaxed max-w-xl">
                Stay calm, read every question carefully, keep an eye on the clock, and trust your preparation.
              </p>
            </>
          ) : (
            <>
              <h2 className="font-exam text-2xl sm:text-3xl font-bold">Your {exam.name} countdown</h2>
              <p className="flex items-center gap-2 text-exam-on-dark">
                <CalendarDays className="w-4 h-4 shrink-0" aria-hidden />
                {day}
                {time ? ` · ${time}` : ""}
              </p>
            </>
          )}
        </div>

        {status === "upcoming" && (
          <div className="flex flex-col items-start lg:items-end gap-4">
            <Countdown target={exam.examDate.toISOString()} size="lg" doneLabel="It's exam time!" />
            <Link
              href={`/exams/${exam.slug}`}
              className="inline-flex items-center justify-center rounded-lg bg-white px-4 h-10 text-sm font-semibold text-exam-dark hover:bg-exam-tint"
            >
              {exam.mockCount > 0 ? `Practise with ${exam.mockCount} ${exam.name} ${exam.mockCount === 1 ? "mock" : "mocks"}` : `Open ${exam.name}`} &rarr;
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
