"use client";

// Light, dark, or the same as the device. Kept in this browser; the script in the root layout applies it
// before the first paint, so the page never flashes.
import { useEffect, useSyncExternalStore } from "react";
import { MonitorSmartphone, Moon, Sun } from "lucide-react";
import { THEME_KEY } from "@/lib/theme-script";

type Choice = "light" | "dark" | "auto";
const listeners = new Set<() => void>();

function read(): Choice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}
function apply() {
  const c = read();
  const dark = c === "dark" || (c === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}
function choose(c: Choice) {
  try {
    if (c === "auto") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, c);
  } catch {
    /* private mode: it lasts until the page is closed */
  }
  apply();
  listeners.forEach((l) => l());
}

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "auto", label: "Auto", icon: MonitorSmartphone },
] as const;

export function ThemeChoice({ onDark = false }: { onDark?: boolean }) {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => "auto" as Choice
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return (
    <div role="group" aria-label="Appearance" className={`grid grid-cols-3 gap-1 rounded-2xl p-1 ${onDark ? "bg-white/10" : "bg-gray-100"}`}>
      {OPTIONS.map(({ value: v, label, icon: Icon }) => {
        const on = value === v;
        const look = onDark ? (on ? "bg-white text-[#17171d]" : "text-white/70 hover:text-white") : on ? "bg-ink text-on-ink" : "text-gray-600 hover:text-gray-900";
        return (
          <button key={v} type="button" aria-pressed={on} onClick={() => choose(v)} className={`flex flex-col items-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${look}`}>
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        );
      })}
    </div>
  );
}
