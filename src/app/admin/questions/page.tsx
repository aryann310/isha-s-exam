import { PageHeader, btnCls, filterFieldCls } from "@/components/admin/ui";
import { FilterForm } from "@/components/admin/filter-form";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import Link from "next/link";
import { deleteQuestionAction } from "@/server/actions/admin";
import { renderMarkdownWithMath } from "@/lib/render-markdown";
import { parseQuestionOptions } from "@/lib/parse-markdown-questions";
import { QuestionEditorForm } from "@/components/admin/question-editor-form";

export const dynamic = "force-dynamic";

export default async function AdminQuestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ paperId?: string; editId?: string }>;
}) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") redirect("/login");

  const resolvedParams = await searchParams;
  const papers = await prisma.paper.findMany({
    include: { exam: true },
    orderBy: { createdAt: "desc" },
  });

  const selectedPaperId = resolvedParams.paperId || (papers.length > 0 ? papers[0].id : "");

  const questions = selectedPaperId
    ? await prisma.question.findMany({
        where: { paperId: selectedPaperId },
        orderBy: [{ questionNumber: "asc" }, { id: "asc" }],
      })
    : [];

  const currentPaper = papers.find((p) => p.id === selectedPaperId);
  const editingQuestion = resolvedParams.editId
    ? questions.find((q) => q.id === resolvedParams.editId)
    : null;

  const editOptions = editingQuestion
    ? parseQuestionOptions(editingQuestion.options)
    : { A: "", B: "", C: "", D: "" };

  const nextQuestionNumber =
    questions.length > 0
      ? Math.max(...questions.map((q) => q.questionNumber)) + 1
      : 1;

  return (
    <div>

      <div className="w-full">
        <PageHeader
          title="Questions"
          description="Add, edit and check the questions of one paper."
          actions={
            <FilterForm>
              <select name="paperId" aria-label="Paper" defaultValue={selectedPaperId} className={`${filterFieldCls} max-w-80 font-semibold`}>
                {papers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.exam.name}: {p.title}
                  </option>
                ))}
              </select>
            </FilterForm>
          }
        />

        <div className="grid gap-6 xl:grid-cols-[24rem_minmax(0,1fr)]">
          {/* Question Form (Create / Edit with Integrated Diagram Support) */}
          <QuestionEditorForm
            key={editingQuestion ? `edit-${editingQuestion.id}` : `new-${selectedPaperId}-${nextQuestionNumber}`}
            paperId={selectedPaperId}
            currentPaperTitle={currentPaper?.title}
            editingQuestion={editingQuestion}
            nextQuestionNumber={nextQuestionNumber}
            initialOptions={editOptions}
          />

          {/* Questions List */}
          <div className="min-w-0 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-heading text-xl font-bold text-slate-900">
                {questions.length} {questions.length === 1 ? "question" : "questions"}
              </h3>
              <Link
                href="/admin/import"
                className="text-sm font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900"
              >
                Bulk import
              </Link>
            </div>

            {questions.length === 0 ? (
              <div className="bg-card p-8 rounded-2xl text-center text-sm text-slate-500">
                No questions found in this paper. Use the form on the left or Bulk Import to add questions.
              </div>
            ) : (
              questions.map((q) => {
                const opts = parseQuestionOptions(q.options);

                const isCurrentlyEditing = q.id === editingQuestion?.id;

                return (
                  <div
                    key={q.id}
                    className={`space-y-4 rounded-3xl bg-card p-5 ${isCurrentlyEditing ? "ring-3 ring-slate-900" : ""}`}
                  >
                    <div className="flex justify-between items-start gap-4">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <span className="font-heading text-xl font-bold text-slate-900">
                          Question {q.questionNumber}
                        </span>
                        {q.section && (
                          <span className="chip">
                            {q.section}
                          </span>
                        )}
                        {q.difficulty && (
                          <span className="text-sm text-slate-600">
                            {q.difficulty}
                          </span>
                        )}
                      </div>

                      <div className="-mr-2 -mt-1 flex items-center">
                        <Link
                          href={`/admin/questions?paperId=${selectedPaperId}&editId=${q.id}`}
                          className={btnCls.ghost}
                        >
                          Edit
                        </Link>

                        <form
                          action={async () => {
                            "use server";
                            await deleteQuestionAction(q.id);
                          }}
                        >
                          <button
                            type="submit"
                            className={`${btnCls.ghost} text-rose-700!`}
                          >
                            Delete
                          </button>
                        </form>
                      </div>
                    </div>

                    <div
                      className="prose max-w-none text-base text-slate-900"
                      dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(q.questionText) }}
                    />

                    {q.questionType === "TITA" ? (
                      <div className="rounded-xl bg-emerald-50 px-3.5 py-2.5 font-semibold text-emerald-900">
                        Typed answer (TITA): <span className="font-mono">{q.correctAnswer.split("|").join(" or ")}</span>
                      </div>
                    ) : (
                    <div className="grid gap-2 text-[15px] sm:grid-cols-2">
                      {Object.entries(opts).map(([key, val]) => (
                        <div
                          key={key}
                          className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 ${
                            q.correctAnswer === key
                              ? "bg-emerald-50 font-semibold text-emerald-900"
                              : "bg-slate-100 text-slate-800"
                          }`}
                        >
                          <span className="font-bold">{key}</span>
                          <span dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(val as string) }} />
                        </div>
                      ))}
                    </div>
                    )}

                    {q.explanation && (
                      <details className="group">
                        <summary className="w-fit text-sm font-semibold text-slate-900 underline-offset-4 hover:underline">Solution</summary>
                        <div className="prose mt-3 max-w-none text-[15px] text-slate-700" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(q.explanation) }} />
                      </details>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
