"use client";

import { X } from "lucide-react";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Badge, btnCls } from "@/components/admin/ui";
import { PatternSettings } from "@/components/admin/pattern-settings";
import { getPattern, resolvePaperSections, sectionKey } from "@/lib/exam-patterns";
import { ExamBadge } from "@/components/site/exam-badge";
import { themeForPaper } from "@/lib/exam-theme";
import {
  createPaperAction,
  updatePaperAction,
  togglePaperStatusAction,
  deletePaperAction,
} from "@/server/actions/admin";

interface ExamItem {
  id: string;
  name: string;
  slug?: string;
  description: string | null;
}

interface PaperItem {
  id: string;
  examId: string;
  title: string;
  year: number;
  shift: string | null;
  durationSeconds: number;
  correctMarks: number;
  incorrectMarks: number;
  unattemptedMarks: number;
  description: string | null;
  isActive: boolean;
  examPattern: string;
  sectionConfig: string | null;
  titaCorrectMarks: number | null;
  titaIncorrectMarks: number;
  questions: Array<{ section: string | null; questionNumber: number }>;
  exam: { id: string; name: string; slug?: string };
  _count: { questions: number; attempts: number };
}

export function PaperManager({
  exams,
  papers,
  initialExamId,
}: {
  exams: ExamItem[];
  papers: PaperItem[];
  initialExamId?: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingPaper, setEditingPaper] = useState<PaperItem | null>(null);

  const [selectedExamId, setSelectedExamId] = useState<string>(
    initialExamId || exams[0]?.id || ""
  );
  const [examFilter, setExamFilter] = useState<string>(
    initialExamId || "all"
  );
  const [searchQuery, setSearchQuery] = useState<string>("");

  const router = useRouter();

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const formData = new FormData(e.currentTarget);
    const formEl = e.currentTarget;

    startTransition(async () => {
      try {
        const res = await createPaperAction(formData);
        if (res && !res.success) {
          setError(res.error ?? "Couldn't create the paper.");
          return;
        }
        setSuccess("Paper created.");
        formEl.reset();
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to create paper");
      }
    });
  };

  const handleUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        const res = await updatePaperAction(formData);
        if (res && !res.success) {
          setError(res.error ?? "Couldn't update the paper.");
          return;
        }
        setSuccess(
          res && "rescored" in res && res.rescored
            ? `Paper updated. ${res.rescored} completed attempt${res.rescored === 1 ? " was" : "s were"} re-scored with the new marks.`
            : "Paper updated."
        );
        setEditingPaper(null);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to update paper");
      }
    });
  };

  const handleToggle = (paperId: string, currentStatus: boolean, title: string) => {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      try {
        await togglePaperStatusAction(paperId, !currentStatus);
        setSuccess(`"${title}" is now ${!currentStatus ? "Published (Live)" : "Unpublished (Draft)"}.`);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to update status");
      }
    });
  };

  const handleDelete = (paperId: string, title: string) => {
    if (
      !confirm(
        `Are you sure you want to delete "${title}"? All associated questions and attempts will be removed.`
      )
    ) {
      return;
    }
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      try {
        await deletePaperAction(paperId);
        setSuccess(`"${title}" deleted successfully.`);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to delete paper");
      }
    });
  };

  // Filter papers
  const filteredPapers = papers.filter((paper) => {
    const matchesExam = examFilter === "all" || paper.examId === examFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      paper.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      paper.exam.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesExam && matchesSearch;
  });

  return (
    <>
      <div className="grid lg:grid-cols-3 gap-8">
        {/* Create Paper Form */}
        <div className="max-lg:order-last min-w-0 bg-card p-5 sm:p-6 rounded-3xl h-fit lg:sticky lg:top-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-heading text-xl font-bold text-slate-900">New paper</h3>
            <Link
              href="/admin/exams"
              className="text-sm font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900"
            >
              Manage exams
            </Link>
          </div>

          {error && !editingPaper && (
            <div className="mb-4 p-3 text-[13px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
              {error}
            </div>
          )}

          {success && (
            <div className="mb-4 p-3 text-[13px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg">
              {success}
            </div>
          )}

          {exams.length === 0 ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-[13px] text-amber-900 space-y-2">
              <p className="font-bold">No exams created yet.</p>
              <p>You need to create an exam category (like CMAT, SNAP, CAT) before you can publish papers.</p>
              <Link
                href="/admin/exams"
                className="inline-block bg-amber-900 text-white font-bold px-3 py-1.5 rounded-lg text-[13px] hover:bg-amber-800 transition-colors"
              >
                Create an exam
              </Link>
            </div>
          ) : (
            <form onSubmit={handleCreate} className="space-y-4 text-[13px] font-semibold">
              <div>
                <label className="block text-slate-700 mb-1">Target Examination</label>
                <select
                  name="examId"
                  value={exams.some((e) => e.id === selectedExamId) ? selectedExamId : exams[0]?.id || ""}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded-lg p-2.5 bg-card text-slate-900 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} {ex.description ? `— ${ex.description}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 mb-1">Paper Title</label>
                <input
                  name="title"
                  placeholder="e.g. CMAT 2025 Official PYQ Slot 1"
                  required
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 placeholder:text-slate-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1">Year</label>
                  <input
                    name="year"
                    type="number"
                    defaultValue={2025}
                    required
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1">Shift / Slot</label>
                  <input
                    name="shift"
                    placeholder="e.g. Slot 1"
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1">Duration (Mins)</label>
                  <input
                    name="durationMinutes"
                    type="number"
                    defaultValue={60}
                    required
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1">Initial Status</label>
                  <select
                    name="isActive"
                    defaultValue="true"
                    className="w-full border border-slate-300 rounded-lg p-2.5 bg-card text-slate-900 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                  >
                    <option value="true">Published (Active)</option>
                    <option value="false">Draft (Hidden)</option>
                  </select>
                </div>
              </div>

              <PatternSettings />

              <div className="p-3 bg-slate-100 rounded-xl space-y-2">
                <span className="text-xs font-bold text-slate-700 block">
                  Marking Scheme
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-emerald-800 mb-1 font-bold">Correct</label>
                    <input
                      name="correctMarks"
                      type="number"
                      step="0.25"
                      defaultValue={4}
                      required
                      className="w-full border border-slate-300 rounded-lg p-2 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 text-emerald-700 font-bold bg-card"
                    />
                  </div>
                  <div>
                    <label className="block text-rose-800 mb-1 font-bold">Incorrect</label>
                    <input
                      name="incorrectMarks"
                      type="number"
                      step="0.25"
                      defaultValue={-1}
                      required
                      className="w-full border border-slate-300 rounded-lg p-2 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 text-rose-700 font-bold bg-card"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1 font-bold">Blank</label>
                    <input
                      name="unattemptedMarks"
                      type="number"
                      step="0.25"
                      defaultValue={0}
                      className="w-full border border-slate-300 rounded-lg p-2 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 bg-card"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1">Description / Notes</label>
                <textarea
                  name="description"
                  rows={2}
                  placeholder="Optional details or syllabus covered"
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 placeholder:text-slate-400"
                />
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="btn btn-solid w-full"
              >
                {isPending ? "Creating Paper..." : "Create paper"}
              </button>
            </form>
          )}
        </div>

        {/* Existing Papers List */}
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="font-heading text-xl font-bold text-slate-900">
                {filteredPapers.length === papers.length ? `All papers (${papers.length})` : `${filteredPapers.length} of ${papers.length} papers`}
              </h3>
            </div>

            {/* Search Input */}
            <input
              type="text"
              placeholder="Search papers"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search papers"
              className="field h-10! w-full rounded-full! text-sm! sm:w-60"
            />
          </div>

          {/* Exam Filter Tabs */}
          <div className="seg bg-slate-200" role="group" aria-label="Exam">
            <button
              type="button"
              onClick={() => setExamFilter("all")}
              aria-pressed={examFilter === "all"}
            >
              All <span className="font-medium opacity-70">{papers.length}</span>
            </button>
            {exams.map((ex) => {
              const count = papers.filter((p) => p.examId === ex.id).length;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => setExamFilter(ex.id)}
                  aria-pressed={examFilter === ex.id}
                >
                  {ex.name} <span className="font-medium opacity-70">{count}</span>
                </button>
              );
            })}
          </div>

          {filteredPapers.length === 0 ? (
            <div className="bg-card p-8 rounded-2xl text-center text-slate-500">
              <p className="font-bold text-slate-800">No papers found.</p>
              <p className="text-[13px] text-slate-400 mt-1">
                {searchQuery || examFilter !== "all"
                  ? "Try adjusting your search or exam filter."
                  : "Publish your first paper using the form on the left."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 rounded-3xl bg-card px-5">
              {filteredPapers.map((paper) => (
                <li key={paper.id} className="flex flex-col gap-3 py-4 xl:flex-row xl:items-center xl:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                      <ExamBadge theme={themeForPaper(paper, paper.exam.name)}>{paper.exam.name}</ExamBadge>
                      <h3 className="font-semibold text-slate-900">{paper.title}</h3>
                      {!paper.isActive && <Badge tone="amber">Hidden</Badge>}
                    </div>
                    <p className="mt-1.5 text-sm text-slate-600">
                      {[
                        [paper.year, paper.shift].filter(Boolean).join(", "),
                        `${paper.durationSeconds / 60} min`,
                        `${getPattern(paper.examPattern).label} rules`,
                        `+${paper.correctMarks} / ${paper.incorrectMarks}${paper.unattemptedMarks !== 0 ? ` / ${paper.unattemptedMarks > 0 ? "+" : ""}${paper.unattemptedMarks} blank` : ""}`,
                        `${paper._count.attempts} ${paper._count.attempts === 1 ? "attempt" : "attempts"}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>

                  <div className="-ml-3 flex shrink-0 flex-wrap items-center xl:ml-0">
                    <Link href={`/admin/questions?paperId=${paper.id}`} className={btnCls.ghost}>
                      {paper._count.questions} questions
                    </Link>
                    <Link href={`/papers/${paper.id}`} target="_blank" className={btnCls.ghost} title="See the page students see">
                      Preview
                    </Link>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        setError(null);
                        setSuccess(null);
                        setEditingPaper(paper);
                      }}
                      className={btnCls.ghost}
                    >
                      Edit
                    </button>
                    <button type="button" disabled={isPending} onClick={() => handleToggle(paper.id, paper.isActive, paper.title)} className={`${btnCls.ghost} ${paper.isActive ? "" : "text-emerald-700!"}`}>
                      {paper.isActive ? "Unpublish" : "Publish"}
                    </button>
                    <button type="button" disabled={isPending} onClick={() => handleDelete(paper.id, paper.title)} className={`${btnCls.ghost} text-rose-700!`}>
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Edit Paper Modal Dialog */}
      {editingPaper && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-card rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-lift animate-pop my-auto">
            <div className="flex justify-between items-center pb-4 mb-5 border-b border-slate-100">
              <div>
                <h3 className="font-heading text-xl font-bold text-slate-900">
                  Edit Paper & Marking Scheme
                </h3>
                <p className="text-[13px] text-slate-500 mt-0.5">
                  Update title, duration, examination, or marks schema for{" "}
                  <span className="font-semibold text-slate-900">
                    {editingPaper.title}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPaper(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="size-4" aria-label="Close" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 text-[13px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
                {error}
              </div>
            )}

            <form onSubmit={handleUpdate} className="space-y-4 text-[13px] font-semibold">
              <input type="hidden" name="paperId" value={editingPaper.id} />

              <div>
                <label className="block text-slate-700 mb-1">
                  Target Examination
                </label>
                <select
                  name="examId"
                  defaultValue={editingPaper.examId}
                  required
                  className="w-full border border-slate-300 rounded-lg p-2.5 bg-card text-slate-900 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} {ex.description ? `— ${ex.description}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 mb-1">Paper Title</label>
                <input
                  name="title"
                  defaultValue={editingPaper.title}
                  required
                  placeholder="e.g. SNAP 2024 Slot 1 PYQ"
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1">Year</label>
                  <input
                    name="year"
                    type="number"
                    defaultValue={editingPaper.year}
                    required
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1">Shift / Slot</label>
                  <input
                    name="shift"
                    defaultValue={editingPaper.shift || ""}
                    placeholder="e.g. Shift 1"
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1">
                  Duration (Minutes)
                </label>
                <input
                  name="durationMinutes"
                  type="number"
                  defaultValue={Math.round(editingPaper.durationSeconds / 60)}
                  required
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                />
              </div>

              <PatternSettings
                key={editingPaper.id}
                defaultPattern={editingPaper.examPattern}
                defaultTitaCorrect={editingPaper.titaCorrectMarks}
                defaultTitaIncorrect={editingPaper.titaIncorrectMarks}
                durationMinutes={Math.round(editingPaper.durationSeconds / 60)}
                questionSections={[...new Set(editingPaper.questions.map((q) => sectionKey(q.section)))]}
                initialSections={resolvePaperSections(editingPaper, editingPaper.questions).map((s) => ({
                  name: s.name,
                  minutes: s.durationSeconds ? Math.round(s.durationSeconds / 60) : null,
                  correctMarks: s.correctMarks ?? null,
                  incorrectMarks: s.incorrectMarks ?? null,
                }))}
              />

              {/* Marking Schema Section */}
              <div className="p-4 bg-slate-100 rounded-xl space-y-3">
                <span className="text-xs font-bold text-slate-900 block">
                  Marking Scheme Configuration
                </span>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-emerald-800 mb-1 font-bold">
                      Correct (+ marks)
                    </label>
                    <input
                      name="correctMarks"
                      type="number"
                      step="0.25"
                      defaultValue={editingPaper.correctMarks}
                      required
                      className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 text-emerald-700 font-bold bg-card"
                    />
                  </div>
                  <div>
                    <label className="block text-rose-800 mb-1 font-bold">
                      Incorrect (- penalty)
                    </label>
                    <input
                      name="incorrectMarks"
                      type="number"
                      step="0.25"
                      defaultValue={editingPaper.incorrectMarks}
                      required
                      className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 text-rose-700 font-bold bg-card"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">
                      Unattempted
                    </label>
                    <input
                      name="unattemptedMarks"
                      type="number"
                      step="0.25"
                      defaultValue={editingPaper.unattemptedMarks ?? 0}
                      className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 bg-card"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1">
                  Description / Notes
                </label>
                <textarea
                  name="description"
                  rows={2}
                  defaultValue={editingPaper.description || ""}
                  placeholder="Optional details about this question paper"
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingPaper(null)}
                  className="btn btn-line bg-card"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="btn btn-solid"
                >
                  {isPending ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
