import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Countdown } from "@/components/site/countdown";
import { daysUntil, ExamCalendar } from "@/components/site/exam-calendar";
import { examDayStatus, formatExamDate } from "@/lib/exam-date";
import { inDays } from "@/lib/revision";
import type { ExamTheme } from "@/lib/exam-theme";

export interface ExamDay {
  name: string;
  slug: string;
  theme: ExamTheme;
  examDate: Date;
  mockCount: number;
}

function greeting(now: Date) {
  const hour = Math.floor((now.getTime() + 330 * 60_000) / 3_600_000) % 24; // India time
  return hour < 4 ? "Still up" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/**
 * Top of the dashboard: the countdown to the next real exam, in that exam's colours. On the day itself it wishes
 * good luck; with no exam date set it is a plain welcome. Later exams are listed underneath.
 */
export function ExamHero({ exams, studentName, now = new Date() }: { exams: ExamDay[]; studentName: string; now?: Date }) {
  const [exam, ...later] = exams;
  const first = studentName.split(/[\s_.-]+/)[0] || studentName;
  const name = first.charAt(0).toUpperCase() + first.slice(1);

  if (!exam) {
    return (
      <section className="bg-exam-dark text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <p className="text-lg text-exam-on-dark">
            {greeting(now)}, {name}
          </p>
          <h1 className="mt-2 max-w-2xl font-heading text-5xl font-extrabold leading-none sm:text-6xl">What will you practise today?</h1>
        </div>
      </section>
    );
  }

  const today = examDayStatus(exam.examDate, now) === "today";
  const days = daysUntil(exam.examDate, now);
  const { day, time } = formatExamDate(exam.examDate);
  return (
    <section aria-label={`${exam.name} countdown`} data-exam-theme={exam.theme} className="bg-exam-dark text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="text-lg text-exam-on-dark">
            {greeting(now)}, {name}
          </p>
          {today ? (
            <>
              <h1 className="mt-2 font-heading text-5xl font-extrabold leading-none sm:text-7xl">
                It&apos;s {exam.name} day.
                <br />
                All the best!
              </h1>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-exam-on-dark">
                Stay calm, read every question carefully, keep an eye on the clock, and trust your preparation.
              </p>
            </>
          ) : (
            <>
              <h1 className="mt-1 font-heading font-extrabold leading-[0.85]">
                <span className="block text-[7.5rem] tracking-[-0.04em] sm:text-[11rem]">{days < 1 ? "Today" : days}</span>
                <span className="mt-3 block text-3xl leading-tight sm:text-4xl">
                  {days < 1 ? "is" : days === 1 ? "day to" : "days to"} {exam.name}
                </span>
              </h1>
              <p className="mt-3 text-exam-on-dark">
                {day}
                {time ? `, ${time}` : ""} · <Countdown target={exam.examDate.toISOString()} doneLabel="It's exam time!" /> left
              </p>
              <Link href={`/exams/${exam.slug}`} className="btn btn-paper btn-lg mt-7">
                {exam.mockCount > 0 ? `Practise with ${exam.mockCount} ${exam.name} ${exam.mockCount === 1 ? "paper" : "papers"}` : `Open ${exam.name}`}
                <ArrowRight className="size-5" aria-hidden />
              </Link>
            </>
          )}
          {later.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2">
              {later.map((e) => (
                <li key={e.slug}>
                  <Link href={`/exams/${e.slug}`} className="btn btn-sm btn-ghost-paper">
                    {e.name} {inDays(daysUntil(e.examDate, now))}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        {!today && days > 1 && (
          <div className="hidden md:block md:px-1">
            <ExamCalendar examDate={exam.examDate} now={now} />
          </div>
        )}
      </div>
    </section>
  );
}
