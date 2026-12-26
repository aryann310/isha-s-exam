// The exam being prepared for next (the nearest Exam.examDate that is not over). The portal wears its colours.
import { cache } from "react";
import { examDayStatus } from "@/lib/exam-date";
import { themeForExam, type ExamTheme } from "@/lib/exam-theme";
import { prisma } from "@/lib/prisma";

export interface FocusExam {
  name: string;
  slug: string;
  theme: ExamTheme;
}

// Asked for on every student page and changed a few times a year, so a minute-old answer is fine.
const KEEP_MS = 60_000;
let kept: { at: number; value: FocusExam | null } | null = null;

export const getFocusExam = cache(async (): Promise<FocusExam | null> => {
  const now = new Date();
  if (kept && now.getTime() - kept.at < KEEP_MS) return kept.value;
  try {
    const exams = await prisma.exam.findMany({
      where: { isActive: true, examDate: { gte: new Date(now.getTime() - 86_400_000) } },
      orderBy: { examDate: "asc" },
      select: { name: true, slug: true, examDate: true, papers: { select: { examPattern: true }, take: 5 } },
    });
    const next = exams.find((e) => e.examDate && examDayStatus(e.examDate, now) !== "past");
    kept = { at: now.getTime(), value: next ? { name: next.name, slug: next.slug, theme: themeForExam(next) } : null };
    return kept.value;
  } catch (err) {
    // Only colours depend on this: the page still opens, in the neutral theme.
    console.error("focus exam:", err);
    return null;
  }
});
