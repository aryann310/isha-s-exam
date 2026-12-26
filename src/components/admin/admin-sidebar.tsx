"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Bell,
  ChartColumn,
  ClipboardList,
  ExternalLink,
  FileText,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageCircle,
  MessagesSquare,
  Radio,
  Upload,
  Users,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/site/brand";
import { ThemeChoice } from "@/components/site/theme";

const NAV = [
  { group: "Monitor", items: [
    { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
    { href: "/admin/live", label: "Live proctor", icon: Radio, live: true },
    { href: "/admin/analytics", label: "Analytics", icon: ChartColumn },
    { href: "/admin/results", label: "Results", icon: ClipboardList },
  ] },
  { group: "Content", items: [
    { href: "/admin/exams", label: "Exams", icon: GraduationCap },
    { href: "/admin/papers", label: "Papers", icon: FileText },
    { href: "/admin/questions", label: "Questions", icon: ListChecks },
    { href: "/admin/import", label: "Bulk import", icon: Upload },
  ] },
  {
    group: "People",
    items: [
      { href: "/admin/users", label: "Students", icon: Users },
      { href: "/admin/advisor", label: "AI advisor", icon: MessageCircle, exact: true },
      { href: "/admin/advisor/chats", label: "Advisor chats", icon: MessagesSquare },
      { href: "/admin/notifications", label: "Notifications", icon: Bell },
    ],
  },
];

export function AdminSidebar({ adminName, liveCount, logout }: { adminName: string; liveCount: number; logout: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(href + "/"));

  const nav = (
    <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-2 [scrollbar-width:thin] [scrollbar-color:rgb(255_255_255/0.2)_transparent]">
      {NAV.map((g) => (
        <div key={g.group}>
          <p className="px-3.5 pb-1.5 text-[13px] text-white/60">{g.group}</p>
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const active = isActive(item.href, "exact" in item ? item.exact : false);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={`flex min-h-9 items-center gap-3 rounded-full px-3.5 text-[15px] transition-colors ${
                      active ? "bg-white font-semibold text-[#17171d]" : "text-white/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="size-[18px] shrink-0" aria-hidden />
                    <span className="flex-1">{item.label}</span>
                    {"live" in item && item.live && liveCount > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#c22a2a] px-2 py-1 text-xs font-bold leading-none tabular-nums text-white">
                        <span className="size-1.5 animate-pulse rounded-full bg-white" />
                        {liveCount}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const footer = (
    <div className="space-y-1 p-3">
      <ThemeChoice onDark />
      <Link href="/exams" className="mt-2 flex min-h-9 items-center gap-3 rounded-full px-3.5 text-[15px] text-white/80 hover:bg-white/10 hover:text-white">
        <ExternalLink className="size-[18px]" aria-hidden /> Student view
      </Link>
      <form action={logout}>
        <button className="flex min-h-9 w-full items-center gap-3 rounded-full px-3.5 text-[15px] text-white/80 hover:bg-white/10 hover:text-white">
          <LogOut className="size-[18px]" aria-hidden /> Log out
        </button>
      </form>
      <p className="truncate px-3.5 pb-1 pt-1.5 text-[13px] text-white/60">Signed in as {adminName}</p>
    </div>
  );

  const brand = (
    <Link href="/admin" className="flex items-center gap-3 font-heading text-lg font-bold text-white">
      <BrandMark className="size-7" /> Portal admin
    </Link>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="sticky top-0 hidden h-dvh w-66 shrink-0 flex-col bg-side lg:flex">
        <div className="flex h-18 items-center px-6">{brand}</div>
        {nav}
        {footer}
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between bg-side px-4 lg:hidden">
        {brand}
        <button type="button" onClick={() => setOpen(true)} className="rounded-full p-2 text-white hover:bg-white/10" aria-label="Open menu">
          <Menu className="size-5" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" className="absolute inset-0 bg-black/50" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col animate-in slide-in-from-left duration-200 bg-side shadow-lift">
            <div className="flex h-14 items-center justify-between px-5">
              {brand}
              <button type="button" onClick={() => setOpen(false)} className="rounded-full p-2 text-white hover:bg-white/10" aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      )}
    </>
  );
}
