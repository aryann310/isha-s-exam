"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronDown, X } from "lucide-react";
import { btnCls } from "@/components/admin/ui";
import { themeForExam } from "@/lib/exam-theme";
import {
  createExamAction,
  updateExamAction,
  toggleExamStatusAction,
  deleteExamAction,
} from "@/server/actions/admin";

export interface ExamWithDetails {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  /** Real exam date in IST, as "2026-12-11T09:00" (datetime-local); null = no countdown. */
  examDate: string | null;
  papers: {
    id: string;
    title: string;
    isActive: boolean;
    totalQuestions: number;
    _count: {
      questions: number;
      attempts: number;
    };
  }[];
  _count: {
    papers: number;
  };
}

export function ExamManager({ initialExams }: { initialExams: ExamWithDetails[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingExam, setEditingExam] = useState<ExamWithDetails | null>(null);

  // Form states for creating exam
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isAutoSlug, setIsAutoSlug] = useState(true);

  // Auto-slug generator
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setName(val);
    if (isAutoSlug) {
      setSlug(
        val
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
      );
    }
  };

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsAutoSlug(false);
    setSlug(
      e.target.value
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "")
    );
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        await createExamAction(formData);
        setSuccess(`Exam "${name}" created successfully! You can now publish papers in this exam.`);
        setName("");
        setSlug("");
        setDescription("");
        setIsActive(true);
        setIsAutoSlug(true);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to create exam");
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
        await updateExamAction(formData);
        setSuccess("Exam updated successfully!");
        setEditingExam(null);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to update exam");
      }
    });
  };

  const handleToggle = (examId: string, currentStatus: boolean, examName: string) => {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      try {
        await toggleExamStatusAction(examId, !currentStatus);
        setSuccess(`Exam "${examName}" is now ${!currentStatus ? "Active (Published)" : "Disabled (Draft)"}.`);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to update status");
      }
    });
  };

  const handleDelete = (examId: string, examName: string, paperCount: number) => {
    const msg =
      paperCount > 0
        ? `Are you sure you want to delete "${examName}"? It contains ${paperCount} paper(s) with all their questions and student attempts. This action CANNOT be undone.`
        : `Are you sure you want to delete "${examName}"?`;

    if (!confirm(msg)) {
      return;
    }

    setError(null);
    setSuccess(null);
    startTransition(async () => {
      try {
        await deleteExamAction(examId);
        setSuccess(`Exam "${examName}" was deleted.`);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to delete exam");
      }
    });
  };

  return (
    <div className="space-y-8">
      {/* Alert Notifications */}
      {error && !editingExam && (
        <div className="p-4 rounded-xl text-[13px] font-semibold text-rose-800 bg-rose-50 border border-rose-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => setError(null)}
            className="text-rose-700 hover:text-rose-700 font-bold ml-4"
          >
            <X className="size-4" aria-label="Close" />
          </button>
        </div>
      )}

      {success && !editingExam && (
        <div className="p-4 rounded-xl text-[13px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>{success}</span>
          </div>
          <button
            onClick={() => setSuccess(null)}
            className="text-emerald-700 hover:text-emerald-700 font-bold ml-4"
          >
            <X className="size-4" aria-label="Close" />
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-8 items-start">
        {/* Create Exam Card */}
        <div className="max-lg:order-last min-w-0 bg-card p-5 sm:p-6 rounded-3xl lg:sticky lg:top-6">
          <div className="flex items-center gap-2 mb-4">
            <div>
              <h3 className="font-heading text-xl font-bold text-slate-900">New exam</h3>
              <p className="text-sm text-slate-600">
                For example CMAT, SNAP, CAT, XAT, NMAT, or custom
              </p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="space-y-4 text-[13px] font-semibold">
            <div>
              <label className="block text-slate-700 mb-1">
                Exam Name <span className="text-rose-700">*</span>
              </label>
              <input
                name="name"
                value={name}
                onChange={handleNameChange}
                placeholder="e.g. CMAT, SNAP, XAT, CAT, NMAT"
                required
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm font-semibold text-slate-900 outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 transition-all placeholder:text-slate-400"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-slate-700">
                  URL Slug / Key <span className="text-rose-700">*</span>
                </label>
                {isAutoSlug ? (
                  <span className="text-xs text-slate-400 font-normal">Auto-generated</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoSlug(true);
                      setSlug(name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""));
                    }}
                    className="text-xs text-blue-700 hover:underline"
                  >
                    Reset to auto
                  </button>
                )}
              </div>
              <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-slate-50 focus-within:ring-2 focus-within:ring-slate-900 focus-within:bg-card transition-all">
                <span className="px-2.5 text-[13px] text-slate-400 bg-slate-100 border-r border-slate-200 select-none py-2.5">
                  /exams/
                </span>
                <input
                  name="slug"
                  value={slug}
                  onChange={handleSlugChange}
                  placeholder="e.g. cmat"
                  required
                  className="w-full p-2.5 text-sm font-mono text-slate-900 bg-transparent outline-none"
                />
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Unique identifier used in student exam URL
              </p>
            </div>

            <div>
              <label className="block text-slate-700 mb-1">Description</label>
              <textarea
                name="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Brief description of the exam, eligibility, or year papers covered"
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 transition-all placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-slate-700 mb-1.5">Publish Status</label>
              <div className="grid grid-cols-2 gap-2">
                <label
                  className={`border rounded-lg p-2.5 flex items-center gap-2 cursor-pointer transition-all ${
                    isActive
                      ? "border-emerald-500 bg-emerald-50 text-emerald-900 font-bold"
                      : "border-slate-200 bg-card text-slate-600"
                  }`}
                >
                  <input
                    type="radio"
                    name="isActive"
                    value="true"
                    checked={isActive}
                    onChange={() => setIsActive(true)}
                    className="accent-emerald-600"
                  />
                  <span>Published (Active)</span>
                </label>

                <label
                  className={`border rounded-lg p-2.5 flex items-center gap-2 cursor-pointer transition-all ${
                    !isActive
                      ? "border-amber-500 bg-amber-50 text-amber-900 font-bold"
                      : "border-slate-200 bg-card text-slate-600"
                  }`}
                >
                  <input
                    type="radio"
                    name="isActive"
                    value="false"
                    checked={!isActive}
                    onChange={() => setIsActive(false)}
                    className="accent-amber-600"
                  />
                  <span>Draft (Hidden)</span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="btn btn-solid w-full"
            >
              {isPending ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Creating Exam...
                </>
              ) : (
                <>Create exam</>
              )}
            </button>
          </form>
        </div>

        {/* Existing Exams List */}
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-2">
            <div>
              <h3 className="font-heading text-xl font-bold text-slate-900">
                {initialExams.length} {initialExams.length === 1 ? "exam" : "exams"}
              </h3>
            </div>
            <Link
              href="/admin/papers"
              className="btn btn-sm btn-line bg-card"
            >
              All papers
            </Link>
          </div>

          {initialExams.length === 0 ? (
            <div className="bg-card border border-slate-200 rounded-xl p-12 text-center text-slate-500">
              <p className="font-bold text-slate-800 mb-1">No exams configured yet.</p>
              <p className="text-[13px] text-slate-400">
                Use the form on the left to create your first exam (e.g. CMAT, SNAP, CAT).
              </p>
            </div>
          ) : (
            initialExams.map((exam) => {
              const totalQuestions = exam.papers.reduce(
                (sum, p) => sum + (p._count?.questions || p.totalQuestions || 0),
                0
              );
              const totalAttempts = exam.papers.reduce(
                (sum, p) => sum + (p._count?.attempts || 0),
                0
              );

              return (
                <div key={exam.id} data-exam-theme={themeForExam({ name: exam.name })} className="overflow-hidden rounded-3xl bg-card">
                  <div className="flex flex-wrap items-center justify-between gap-4 bg-exam-dark px-5 py-5 text-white">
                    <div className="min-w-0">
                      <h3 className="font-exam text-3xl font-bold leading-none">{exam.name}</h3>
                      {exam.description && <p className="mt-2 text-sm text-exam-on-dark">{exam.description}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/admin/papers?examId=${exam.id}`} className="btn btn-sm btn-paper">
                        Add a paper
                      </Link>
                      <Link href={`/exams/${exam.slug}`} target="_blank" className="btn btn-sm btn-ghost-paper" title="See the page students see">
                        Student view
                      </Link>
                    </div>
                  </div>

                  <div className="px-5 pb-4 pt-5">
                    <dl className="flex flex-wrap gap-x-10 gap-y-4">
                      {(
                        [
                          ["Papers", exam.papers.length],
                          ["Questions", totalQuestions],
                          ["Attempts", totalAttempts],
                        ] as const
                      ).map(([label, value]) => (
                        <div key={label} className="flex flex-col-reverse">
                          <dt className="mt-1 text-sm text-slate-600">{label}</dt>
                          <dd className="font-heading text-3xl font-bold leading-none tabular-nums text-slate-900">{value.toLocaleString("en-IN")}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-5 text-sm text-slate-600">
                      {exam.isActive ? "Shown to students" : <span className="font-semibold text-amber-800">Hidden from students</span>}
                      {exam.examDate ? ` · Exam day ${exam.examDate.replace("T", ", ")} IST, counted down on the dashboard` : ""} · /exams/{exam.slug}
                    </p>

                    {exam.papers.length > 0 ? (
                      <details className="group mt-4 border-t border-slate-200 pt-4">
                        <summary className="flex w-fit items-center gap-1.5 text-sm font-semibold text-slate-900">
                          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden /> Papers in this exam
                        </summary>
                        <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
                          {exam.papers.map((p) => (
                            <li key={p.id} className="flex justify-between gap-3 border-b border-slate-200 py-2.5 text-sm">
                              <span className={p.isActive ? "text-slate-900" : "text-slate-600"}>
                                {p.title}
                                {!p.isActive && " (hidden)"}
                              </span>
                              <span className="shrink-0 tabular-nums text-slate-600">{p.totalQuestions || p._count?.questions || 0} questions</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : (
                      <p className="mt-4 border-t border-slate-200 pt-4 text-sm text-slate-700">No papers in this exam yet.</p>
                    )}
                  </div>

                  <div className="border-t border-slate-200 px-5 py-3">
                    <div className="-ml-3 flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setError(null);
                          setSuccess(null);
                          setEditingExam(exam);
                        }}
                        className={btnCls.ghost}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggle(exam.id, exam.isActive, exam.name)}
                        className={`${btnCls.ghost} ${exam.isActive ? "" : "text-emerald-700!"}`}
                      >
                        {exam.isActive ? "Hide from students" : "Show to students"}
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDelete(exam.id, exam.name, exam.papers.length)}
                        className={`${btnCls.ghost} text-rose-700!`}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Edit Exam Modal */}
      {editingExam && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-card rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-lift animate-pop my-auto">
            <div className="flex justify-between items-center pb-4 mb-5 border-b border-slate-100">
              <div>
                <h3 className="font-heading text-xl font-bold text-slate-900">Edit Exam Details</h3>
                <p className="text-[13px] text-slate-500 mt-0.5">
                  Update title, URL slug, description, or published state
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingExam(null)}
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
              <input type="hidden" name="examId" value={editingExam.id} />

              <div>
                <label className="block text-slate-700 mb-1">
                  Exam Name <span className="text-rose-700">*</span>
                </label>
                <input
                  name="name"
                  defaultValue={editingExam.name}
                  required
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-sm font-semibold outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1">
                  URL Slug <span className="text-rose-700">*</span>
                </label>
                <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-slate-50 focus-within:ring-2 focus-within:ring-slate-900 focus-within:bg-card">
                  <span className="px-2.5 text-[13px] text-slate-400 bg-slate-100 border-r border-slate-200 select-none py-2.5">
                    /exams/
                  </span>
                  <input
                    name="slug"
                    defaultValue={editingExam.slug}
                    required
                    className="w-full p-2.5 text-sm font-mono text-slate-900 bg-transparent outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1">Description</label>
                <textarea
                  name="description"
                  defaultValue={editingExam.description || ""}
                  rows={3}
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1" htmlFor="edit-exam-date">
                  Real exam date and time (India time)
                </label>
                <input
                  id="edit-exam-date"
                  type="datetime-local"
                  name="examDate"
                  defaultValue={editingExam.examDate ?? ""}
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                />
                <p className="mt-1 text-xs font-normal text-slate-500">
                  Students see a countdown to this on their dashboard. Leave empty for no countdown. Use 12:00 AM if the slot time is not known yet.
                </p>
              </div>

              <div>
                <label className="block text-slate-700 mb-1.5">Status</label>
                <select
                  name="isActive"
                  defaultValue={editingExam.isActive ? "true" : "false"}
                  className="w-full border border-slate-300 rounded-lg p-2.5 bg-card text-sm outline-none hover:border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-300 font-semibold"
                >
                  <option value="true">Active (Published to Students)</option>
                  <option value="false">Disabled (Draft / Hidden)</option>
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingExam(null)}
                  className="btn btn-line bg-card"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="btn btn-solid"
                >
                  {isPending ? "Saving Changes..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
