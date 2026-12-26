import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import type { PlanDay } from "@/lib/study-plan";
import { SiteHeader } from "@/components/site/site-header";
import { describeJob, planDate } from "@/components/plan/today-job";
import { getRevision } from "@/server/revision";

export const dynamic = "force-dynamic";


function label(day: PlanDay, examName: string): string {
  switch (day.kind) {
    case "paper":
      return day.title!;
    case "review":
      return `Go through ${day.title}`;
    case "light":
      return "Light revision, no new paper";
    case "exam":
      return `${examName} exam`;
    default:
      return "Revise your mistakes";
  }
}

export default async function PlanPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const { plan, focus } = await getRevision(session.userId as string);
  if (!plan || !focus) redirect("/exams");
  const job = describeJob(plan, focus.name);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <SiteHeader name={(session.username as string) || (session.name as string) || "Student"} isAdmin={session.role === "ADMIN"} back={{ href: "/exams", label: "Exams" }} />
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold text-gray-900">Your {focus.name} plan</h1>
          <p className="text-gray-600 mt-2 max-w-2xl leading-relaxed">
            {plan.papersPlanned > 0 && `${plan.papersPlanned} more ${plan.papersPlanned === 1 ? "paper" : "papers"} before ${planDate(plan.days.at(-1)!.date)}. `}
            Take a paper, go through it the next day, and revise in between. If you miss a day, the plan moves with you.
          </p>
        </div>

        <section aria-labelledby="today" className="bg-gray-900 text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <h2 id="today" className="font-semibold text-gray-300">
              Today
            </h2>
            <p className="mt-1 text-2xl sm:text-3xl font-bold">{job.title}</p>
            <p className="mt-2 text-gray-300">{job.detail}</p>
          </div>
          <Link href={job.href ?? "/revise"} className="inline-flex items-center justify-center bg-white text-gray-900 hover:bg-gray-100 font-semibold px-6 h-12 rounded-lg shrink-0">
            {job.href ? job.action : "Go to Revise"} &rarr;
          </Link>
        </section>

        <section aria-labelledby="ahead">
          <h2 id="ahead" className="font-heading text-2xl font-semibold text-gray-900">
            Coming up
          </h2>
          <ol className="mt-4 bg-white border border-gray-200 rounded-2xl divide-y divide-gray-200">
            {plan.days.slice(1).map((d) => {
              const main = d.kind === "paper" || d.kind === "exam";
              return (
                <li key={d.date.toISOString()} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-baseline gap-x-6 gap-y-0.5">
                  <span className="sm:w-56 shrink-0 text-sm text-gray-600 tabular-nums">
                    {planDate(d.date)}
                    {d.until && ` to ${planDate(d.until)}`}
                  </span>
                  <span className={main ? "font-semibold text-gray-900" : "text-gray-700"}>{label(d, focus.name)}</span>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-sm text-gray-600">Papers go from older years to the newest, so the ones closest to the real exam come last.</p>
        </section>
      </main>
    </div>
  );
}
