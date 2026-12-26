"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LogOut, Settings2 } from "lucide-react";
import { logoutAction } from "@/server/actions/auth";
import { ThemeChoice } from "@/components/site/theme";

/** The account button: who is signed in, light or dark, the admin panel (admins) and signing out. */
export function UserMenu({ name, isAdmin }: { name: string; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const row = "flex h-11 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-gray-800 hover:bg-gray-100";
  return (
    <div ref={wrap} className="relative">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Account: ${name}`}
        className="flex size-10 items-center justify-center rounded-full bg-exam-primary font-heading text-base font-bold text-white transition-colors hover:bg-exam-primary-hover"
      >
        {name.slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 origin-top-right animate-pop rounded-3xl bg-lift p-2 shadow-lift">
          <p className="truncate px-3 pb-2 pt-1.5 text-sm text-gray-600">
            Signed in as <strong className="font-semibold text-gray-900">{name}</strong>
          </p>
          <ThemeChoice />
          <div className="mt-2">
            {isAdmin && (
              <Link href="/admin" className={row}>
                <Settings2 className="size-[18px]" aria-hidden /> Admin panel
              </Link>
            )}
            <form action={logoutAction}>
              <button className={row}>
                <LogOut className="size-[18px]" aria-hidden /> Sign out
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
