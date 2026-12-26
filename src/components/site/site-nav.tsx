"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, House, MessagesSquare, RotateCcw, Sparkles } from "lucide-react";

/** The student's five places. A paper, result or solution belongs to Exams. */
const TABS = [
  { href: "/exams", label: "Exams", icon: House, match: ["/exams", "/papers", "/results", "/solutions"] },
  { href: "/revise", label: "Revise", icon: RotateCcw, match: ["/revise"] },
  { href: "/surprise", label: "Surprise", icon: Sparkles, match: ["/surprise"] },
  { href: "/analytics", label: "Analytics", icon: BarChart3, match: ["/analytics"] },
  { href: "/chats", label: "Chats", icon: MessagesSquare, match: ["/chats"] },
];

function useActive() {
  const path = usePathname() ?? "";
  return (match: string[]) => match.some((m) => path === m || path.startsWith(m + "/"));
}

/** Tabs in the header (tablet and up). */
export function SiteNav() {
  const active = useActive();
  return (
    <nav aria-label="Sections" className="flex items-center gap-1">
      {TABS.map(({ href, label, icon: Icon, match }) => {
        const on = active(match);
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[15px] font-semibold transition-colors ${
              on ? "bg-exam-tint text-exam-ink" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            }`}
          >
            <Icon className="size-[17px]" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Tabs at the bottom of the screen on phones, within reach of the thumb. */
export function TabBar() {
  const active = useActive();
  return (
    <nav data-tabbar aria-label="Sections" className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {TABS.map(({ href, label, icon: Icon, match }) => {
          const on = active(match);
          return (
            <li key={href}>
              <Link href={href} aria-current={on ? "page" : undefined} className={`flex h-17 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${on ? "text-exam-ink" : "text-gray-600"}`}>
                <span className={`flex h-7 w-13 items-center justify-center rounded-full transition-colors ${on ? "bg-exam-tint" : ""}`}>
                  <Icon className="size-5" strokeWidth={on ? 2.4 : 2} aria-hidden />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
