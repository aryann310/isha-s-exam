import Link from "next/link";
import { redirect } from "next/navigation";
import { Flag, Lock, MessagesSquare, Users } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/admin-format";
import { Badge, Card, EmptyState, PageHeader, StatCard, btnCls, tableCls } from "@/components/admin/ui";
import { listConversations } from "@/server/chat-history";

export const dynamic = "force-dynamic";

/** Every student's advisor chats, saved, newest first. ?student=<id> shows one student's. */
export default async function AdminChatsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") redirect("/login");
  const raw = (await searchParams).student;
  const studentId = typeof raw === "string" && raw ? raw : undefined;

  const [all, students] = await Promise.all([
    listConversations(),
    prisma.user.findMany({ where: { role: "STUDENT" }, orderBy: { name: "asc" }, select: { id: true, name: true, username: true } }),
  ]);
  const chats = studentId ? all.filter((c) => c.userId === studentId) : all;
  const questions = chats.reduce((t, c) => t + c.questions, 0);
  const openReports = chats.reduce((t, c) => t + c.openReports, 0);
  const people = new Set(chats.map((c) => c.userId)).size;

  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Advisor chats"
        description="Every conversation students have had with the AI advisor, saved. Open one to read it in full."
        actions={<Link href="/admin/advisor" className={btnCls.secondary}>Advisor settings and reports</Link>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Conversations" value={chats.length} icon={MessagesSquare} accent="blue" hint={`${questions} question${questions === 1 ? "" : "s"} asked`} />
        <StatCard label="Students who chatted" value={people} icon={Users} accent="green" />
        <StatCard label="Answers waiting to be checked" value={openReports} icon={Flag} accent="saffron" hint={openReports ? "Reported by students" : "Nothing reported"} href={openReports ? "/admin/advisor" : undefined} />
      </div>

      <Card
        title={studentId ? `Chats of ${students.find((s) => s.id === studentId)?.name ?? "this student"}` : "All chats"}
        action={
          <form className="flex items-center gap-2" action="/admin/advisor/chats">
            <label htmlFor="student" className="sr-only">Student</label>
            <select id="student" name="student" defaultValue={studentId ?? ""} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm">
              <option value="">All students</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.name}{s.username ? ` (@${s.username})` : ""}</option>
              ))}
            </select>
            <button type="submit" className={btnCls.secondary}>Show</button>
          </form>
        }
        bodyClassName="p-0"
      >
        {chats.length === 0 ? (
          <EmptyState title="No chats yet">Chats appear here as soon as a student talks to the advisor.</EmptyState>
        ) : (
          <div className="overflow-x-auto border-t border-slate-200">
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Student</th>
                  <th className={tableCls.th}>Chat about</th>
                  <th className={tableCls.th}>Questions</th>
                  <th className={tableCls.th}>Last message</th>
                  <th className={tableCls.th}><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {chats.map((c) => (
                  <tr key={`${c.userId}:${c.key}`} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-slate-900 whitespace-nowrap`}>
                      <Link href={`/admin/advisor/chats?student=${c.userId}`} className="hover:underline underline-offset-4">{c.student}</Link>
                    </td>
                    <td className={`${tableCls.td} max-w-md`}>
                      <p className="flex flex-wrap items-center gap-1.5 text-slate-900">
                        {c.kind === "general" ? "All tests (analytics tab)" : c.title}
                        {c.testDeleted && <Badge>Test removed</Badge>}
                        {c.openReports > 0 && <Badge tone="amber"><Flag className="size-3" aria-hidden /> {c.openReports} reported</Badge>}
                      </p>
                      {c.closed ? (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><Lock className="size-3" aria-hidden /> Closed with the surprise test&apos;s solutions (24 h after the test)</p>
                      ) : (
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{c.lastRole === "assistant" ? "Advisor: " : "Student: "}{c.lastPreview}</p>
                      )}
                    </td>
                    <td className={`${tableCls.td} tabular-nums text-slate-700`}>{c.questions}</td>
                    <td className={`${tableCls.td} whitespace-nowrap text-slate-600`}>{formatDateTime(c.lastAt)}</td>
                    <td className={`${tableCls.td} text-right`}>
                      {!c.closed && (
                        <Link href={`/admin/advisor/chats/${c.userId}/${c.key}`} className={btnCls.secondary}>Read</Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
