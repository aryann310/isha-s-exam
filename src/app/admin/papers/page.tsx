import { getSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/admin/ui";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { PaperManager } from "@/components/admin/paper-manager";

export const dynamic = "force-dynamic";

export default async function AdminPapersPage({
  searchParams,
}: {
  searchParams: Promise<{ examId?: string }>;
}) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") redirect("/login");

  const resolvedSearchParams = await searchParams;

  const [exams, papers] = await Promise.all([
    prisma.exam.findMany({ orderBy: { name: "asc" } }),
    prisma.paper.findMany({
      include: {
        exam: true,
        _count: { select: { questions: true, attempts: true } },
        questions: { select: { section: true, questionNumber: true }, orderBy: { questionNumber: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div>

      <div className="w-full">
        <PageHeader title="Papers" description="Create a paper, set its rules, and choose what students can see." />

        <PaperManager
          exams={exams}
          papers={papers}
          initialExamId={resolvedSearchParams?.examId}
        />
      </div>
    </div>
  );
}
