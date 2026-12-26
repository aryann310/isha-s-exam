import { PageHeader } from "@/components/admin/ui";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { ImportClient } from "@/components/admin/import-client";

export const dynamic = "force-dynamic";

export default async function AdminImportPage() {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") redirect("/login");

  const papers = await prisma.paper.findMany({
    include: { exam: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>

      <div className="w-full">
        <PageHeader title="Bulk import" description="Add many questions to a paper at once from Markdown, JSON or CSV." />

        <ImportClient papers={papers} />
      </div>
    </div>
  );
}
