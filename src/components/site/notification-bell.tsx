"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Bell, FileText, Megaphone, X } from "lucide-react";
import { DeviceAlertsPrompt, DeviceAlertsRow, useDeviceAlerts } from "@/components/site/device-alerts";

interface Item {
  id: string;
  kind: "PAPER" | "CUSTOM";
  title: string;
  body: string;
  link: string | null;
  createdAt: string;
  unread: boolean;
}

const POLL_MS = 60_000;
const TOASTED_KEY = "notif-toasted";
const TOAST_MS = 15_000;

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

function readToasted() {
  try {
    return localStorage.getItem(TOASTED_KEY);
  } catch {
    return null;
  }
}
function writeToasted(id: string) {
  try {
    localStorage.setItem(TOASTED_KEY, id);
  } catch {
    /* private mode: the toast may show again, which is harmless */
  }
}

/** Opens a notification's link: portal paths in the same tab, outside addresses in a new one. */
function ItemLink({ item, className, children, onClick }: { item: Item; className: string; children: React.ReactNode; onClick?: () => void }) {
  if (!item.link) return null;
  if (item.link.startsWith("/")) {
    return (
      <Link href={item.link} className={className} onClick={onClick}>
        {children}
      </Link>
    );
  }
  return (
    <a href={item.link} target="_blank" rel="noopener noreferrer" className={className} onClick={onClick}>
      {children}
    </a>
  );
}

const cta = (item: Item) => (item.kind === "PAPER" ? "Open the test" : "Open");

/** The bell in the site header: unread count, a panel with the latest messages, and a toast for a new one. */
export function NotificationBell() {
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [toast, setToast] = useState<Item | null>(null);
  const alerts = useDeviceAlerts();
  // On phones the panel is fixed to the screen, just under the bell (the header may wrap onto two rows).
  const [phoneTop, setPhoneTop] = useState<number | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const openRef = useRef(false);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { unread: number; items: Item[] };
      setLoaded(true);
      // While the panel is open the list stays as it is, so nothing jumps under the reader.
      if (openRef.current) return;
      setItems(data.items);
      setUnread(data.unread);
      const newest = data.items.find((i) => i.unread);
      if (newest && readToasted() !== newest.id) {
        writeToasted(newest.id);
        setToast(newest);
      }
    } catch {
      /* offline: try again on the next tick */
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    if (next && wrap.current) setPhoneTop(window.innerWidth < 640 ? wrap.current.getBoundingClientRect().bottom + 8 : null);
    setOpen(next);
    setToast(null);
    if (next && unread > 0) {
      setUnread(0);
      fetch("/api/notifications", { method: "POST" }).catch(() => {});
    }
    // Closing clears the "new" dots on what was just read.
    if (!next) setItems((list) => list.map((i) => (i.unread ? { ...i, unread: false } : i)));
  }

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
        className={`relative inline-flex size-10 items-center justify-center rounded-full transition-colors ${open ? "bg-gray-100 text-gray-900" : "text-gray-700 hover:bg-gray-100"}`}
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute right-0 top-0 h-[18px] min-w-[18px] rounded-full bg-st-not-answered px-1 text-center text-[11px] font-bold leading-[18px] text-white ring-2 ring-background tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          style={phoneTop !== null ? { top: phoneTop } : undefined}
          className="fixed inset-x-3 top-16 z-50 animate-pop overflow-hidden rounded-3xl bg-lift shadow-lift sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-104 sm:origin-top-right"
        >
          <div className="flex items-center justify-between py-3 pl-5 pr-3">
            <h2 className="font-heading text-xl font-bold text-gray-900">Notifications</h2>
            <button type="button" onClick={toggle} className="flex size-9 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100 hover:text-gray-900" aria-label="Close notifications">
              <X className="w-4 h-4" aria-hidden />
            </button>
          </div>
          <DeviceAlertsRow alerts={alerts} />
          {items.length === 0 ? (
            <p className="px-5 py-12 text-center text-gray-600">
              {loaded ? "No notifications yet. You'll hear here when a new paper is released." : "Loading…"}
            </p>
          ) : (
            <ul className="max-h-[min(65dvh,30rem)] divide-y divide-gray-200 overflow-y-auto">
              {items.map((item) => {
                const Icon = item.kind === "PAPER" ? FileText : Megaphone;
                return (
                  <li key={item.id} className={`flex gap-3.5 px-5 py-4 ${item.unread ? "bg-exam-tint" : ""}`}>
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-full ${item.kind === "PAPER" ? "bg-exam-primary text-white" : "bg-gray-200 text-gray-900"}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-start gap-2 font-semibold text-gray-900">
                        <span className="flex-1">{item.title}</span>
                        {item.unread && <span className="mt-1.5 w-2 h-2 shrink-0 rounded-full bg-st-not-answered" aria-label="New" />}
                      </p>
                      <p className="mt-0.5 whitespace-pre-line text-sm text-gray-700 break-words">{item.body}</p>
                      <div className="mt-1.5 flex items-center justify-between gap-3">
                        <span className="text-sm text-gray-600">{ago(item.createdAt)}</span>
                        <ItemLink item={item} onClick={() => setOpen(false)} className="inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-exam-ink underline-offset-4 hover:underline">
                          {cta(item)} <ArrowRight className="size-3.5" aria-hidden />
                        </ItemLink>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {toast && !open && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex animate-rise gap-3.5 rounded-3xl p-5 shadow-lift sm:left-auto sm:right-5 sm:w-104 md:bottom-5 bg-exam-dark text-white"
        >
          <span className="size-10 shrink-0 rounded-full bg-white/15 flex items-center justify-center">
            {toast.kind === "PAPER" ? <FileText className="w-4 h-4" aria-hidden /> : <Megaphone className="w-4 h-4" aria-hidden />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{toast.title}</p>
            <p className="mt-0.5 text-sm text-exam-on-dark line-clamp-3 break-words">{toast.body}</p>
            <div className="mt-3.5 flex items-center gap-1.5">
              <ItemLink item={toast} onClick={() => setToast(null)} className="btn btn-paper btn-sm">
                {cta(toast)}
              </ItemLink>
              <button type="button" onClick={toggle} className="btn btn-sm text-white hover:bg-white/15">
                See all
              </button>
            </div>
          </div>
          <button type="button" onClick={() => setToast(null)} className="-mr-2 -mt-2 flex size-9 shrink-0 items-center justify-center self-start rounded-full text-white hover:bg-white/15" aria-label="Dismiss">
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>
      )}
      <DeviceAlertsPrompt alerts={alerts} hidden={open || !!toast} />
    </div>
  );
}
