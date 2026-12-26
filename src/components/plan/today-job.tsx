import Link from "next/link";
import { Check } from "lucide-react";
import { EXAM_TIME_ZONE } from "@/lib/exam-date";
import type { StudyPlan } from "@/lib/study-plan";

/** "Sun, 27 Dec" */
export const planDate = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: EXAM_TIME_ZONE });

/** What today's main job says and where it leads. No link once it is done, or when the day has no job but revising. */
export function describeJob({ today: job, daysLeft, days }: StudyPlan, examName: string): { title: string; detail: string; href: string | null; action: string } {
  switch (job.kind) {
    case "paper":
      if (job.done) return { title: `${job.paper.title} taken`, detail: "Tomorrow: go through what you missed.", href: null, action: "" };
      if (job.paper.openAttemptId) return { title: `Finish ${job.paper.title}`, detail: "You have already started it.", href: `/exam/${job.paper.openAttemptId}`, action: "Continue" };
      return { title: `Take ${job.paper.title}`, detail: `As a mock test, in one go: ${job.paper.minutes} minutes.`, href: `/papers/${job.paper.id}`, action: "Open" };
    case "review":
      if (job.finish.pending)
        return { title: `Finish ${job.finish.title}`, detail: "Answer or skip the questions you left, then go through what you missed.", href: `/results/${job.finish.attemptId}`, action: "Open" };
      if (job.target === 0) return { title: `${job.finish.title}: nothing to go through`, detail: "No mistakes in that paper.", href: null, action: "" };
      if (job.done) return { title: `${job.finish.title} gone through`, detail: `${job.finish.redone} of its mistakes redone. They come back over the next days.`, href: null, action: "" };
      return {
        title: `Go through ${job.finish.title}`,
        detail: `Redo what you missed: ${job.finish.redone} of ${job.target} done.`,
        href: `/revise/session?paper=${encodeURIComponent(job.finish.paperId)}`,
        action: job.finish.redone > 0 ? "Continue" : "Start",
      };
    case "light":
      return { title: "A light day", detail: `No new paper. Revise a little and rest: ${examName} is ${daysLeft === 1 ? "tomorrow" : `in ${daysLeft} days`}.`, href: null, action: "" };
    default: {
      const next = days.slice(1).find((d) => d.kind === "paper");
      return { title: "A revision day", detail: next ? `Next paper: ${next.title}, ${planDate(next.date)}.` : "No paper today. Bring back the questions you missed.", href: null, action: "" };
    }
  }
}

/** The first row of the dashboard's "Today" list. */
export function TodayJob({ plan, examName }: { plan: StudyPlan; examName: string }) {
  const { title, detail, href, action } = describeJob(plan, examName);
  const done = (plan.today.kind === "paper" || plan.today.kind === "review") && plan.today.done;
  return (
    <li className="px-5 py-4 flex items-center justify-between gap-4">
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-semibold text-gray-900">
          {done && <Check className="w-4 h-4 shrink-0 text-st-answered" aria-label="Done" />}
          {title}
        </span>
        <span className="block text-sm text-gray-600">{detail}</span>
        <Link href="/plan" className="mt-1 inline-flex items-center min-h-9 text-sm font-semibold text-gray-900 underline underline-offset-4">
          Your {examName} plan
        </Link>
      </span>
      {href && (
        <Link href={href} aria-label={`${action}: ${title}`} className="shrink-0 text-sm font-semibold bg-gray-900 hover:bg-gray-800 text-white px-4 h-10 inline-flex items-center rounded-lg">
          {action} &rarr;
        </Link>
      )}
    </li>
  );
}
