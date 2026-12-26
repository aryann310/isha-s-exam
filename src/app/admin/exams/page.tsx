import { getSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/admin/ui";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { ExamManager } from "@/components/admin/exam-manager";
import { toIstInput } from "@/lib/exam-date";

export const dynamic = "force-dynamic";

export default async function AdminExamsPage() {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") redirect("/login");

  const exams = await prisma.exam.findMany({
    include: {
      papers: {
        include: {
          _count: {
            select: { questions: true, attempts: true },
          },
        },
        orderBy: { createdAt: "desc" },
      },
      _count: {
        select: { papers: true },
      },
    },
    orderBy: { name: "asc" },
  });

  return (
    <div>

      <div className="w-full">
        <PageHeader title="Exams" description="Each exam holds its own papers, colours and exam day." />

        <ExamManager initialExams={exams.map((e) => ({ ...e, examDate: toIstInput(e.examDate) || null }))} />
      </div>
    </div>
  );
}
