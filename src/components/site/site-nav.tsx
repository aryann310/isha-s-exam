"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, MessagesSquare, RotateCcw, Sparkles } from "lucide-react";

/** Student tabs in the site header: the exam list, the Surprise Test, revision of past mistakes, the student's analytics and advisor chats. */
export function SiteNav() {
  const path = usePathname() ?? "";
  const surprise = path.startsWith("/surprise");
  const analytics = path.startsWith("/analytics");
  const revise = path.startsWith("/revise");
  const chats = path.startsWith("/chats");
  const exams = !surprise && (path.startsWith("/exams") || path.startsWith("/plan"));
  const tab = "inline-flex items-center gap-1.5 h-9 px-2 sm:px-3 rounded-lg text-[13px] sm:text-sm font-semibold whitespace-nowrap transition-colors";
  return (
    <nav aria-label="Sections" className="flex items-center justify-between sm:justify-start sm:gap-1 min-w-0 overflow-x-auto [scrollbar-width:none]">
      <Link
        href="/exams"
        aria-current={exams ? "page" : undefined}
        className={`${tab} ${exams ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100"}`}
      >
        Exams
      </Link>
      <Link
        href="/surprise"
        aria-current={surprise ? "page" : undefined}
        data-exam-theme="surprise"
        className={`${tab} ${surprise ? "bg-exam-primary text-white" : "text-exam-primary hover:bg-exam-tint"}`}
      >
        <Sparkles className="w-4 h-4 hidden sm:block" aria-hidden />
        Surprise
      </Link>
      <Link
        href="/revise"
        aria-current={revise ? "page" : undefined}
        className={`${tab} ${revise ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100"}`}
      >
        <RotateCcw className="w-4 h-4 hidden sm:block" aria-hidden />
        Revise
      </Link>
      <Link
        href="/analytics"
        aria-current={analytics ? "page" : undefined}
        className={`${tab} ${analytics ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100"}`}
      >
        <BarChart3 className="w-4 h-4 hidden sm:block" aria-hidden />
        Analytics
      </Link>
      <Link
        href="/chats"
        aria-current={chats ? "page" : undefined}
        className={`${tab} ${chats ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100"}`}
      >
        <MessagesSquare className="w-4 h-4 hidden sm:block" aria-hidden />
        Chats
      </Link>
    </nav>
  );
}
