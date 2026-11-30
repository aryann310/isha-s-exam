"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Share, X } from "lucide-react";

// Device alerts (Web Push) on this browser: register the service worker, ask permission, subscribe and save the
// subscription. Once allowed, every page load re-checks the subscription quietly (a changed server key or a
// different student on the same device is fixed then).

export type AlertsState = "loading" | "unsupported" | "ios-install" | "blocked" | "off" | "on";

const OFF_KEY = "device-alerts-off"; // the student turned alerts off here: don't quietly turn them back on
const LATER_KEY = "device-alerts-later"; // "Not now" on the prompt: when it was dismissed
const LATER_MS = 3 * 24 * 3600 * 1000;

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}
function supported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function keyBytes(base64url: string) {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array) {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

async function serverKey(): Promise<Uint8Array | null> {
  const res = await fetch("/api/push", { cache: "no-store" });
  if (!res.ok) return null;
  return keyBytes(((await res.json()) as { publicKey: string }).publicKey);
}

/** Make sure this browser holds a subscription for the current server key and the server has it. */
async function ensureSubscribed(reg: ServiceWorkerRegistration, key: Uint8Array) {
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options.applicationServerKey, key)) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key as BufferSource });
  const res = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
  if (!res.ok) throw new Error("Could not save the subscription");
}

export function useDeviceAlerts() {
  const [state, setState] = useState<AlertsState>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reg = useRef<ServiceWorkerRegistration | null>(null);
  const key = useRef<Uint8Array | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!supported()) {
        if (!cancelled) setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
        return;
      }
      try {
        reg.current = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        key.current = await serverKey();
        const perm = Notification.permission;
        if (perm === "denied") return void (!cancelled && setState("blocked"));
        if (perm === "granted" && read(OFF_KEY) !== "1" && key.current) {
          await ensureSubscribed(reg.current, key.current);
          if (!cancelled) setState("on");
          return;
        }
        if (!cancelled) setState("off");
      } catch (err) {
        console.warn("device alerts:", err);
        if (!cancelled) setState("off");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = useCallback(async () => {
    setError(null);
    // Asked first, straight from the tap: Safari only shows the question for a direct user action.
    const ask = Notification.requestPermission();
    setBusy(true);
    try {
      const perm = await ask;
      if (perm === "denied") return setState("blocked");
      if (perm !== "granted") return setState("off");
      reg.current ??= await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      key.current ??= await serverKey();
      if (!key.current) throw new Error("no key");
      await ensureSubscribed(reg.current, key.current);
      store(OFF_KEY, null);
      store(LATER_KEY, null);
      setState("on");
    } catch (err) {
      console.warn("device alerts:", err);
      setError("Couldn't turn alerts on. Please try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const sub = await reg.current?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe().catch(() => {});
      }
      store(OFF_KEY, "1");
      setState("off");
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, error, enable, disable };
}

export type DeviceAlerts = ReturnType<typeof useDeviceAlerts>;

/** One line at the top of the bell panel: alerts on this device, with a switch. */
export function DeviceAlertsRow({ alerts }: { alerts: DeviceAlerts }) {
  const { state, busy, error, enable, disable } = alerts;
  if (state === "loading") return null;
  const btn = "shrink-0 text-xs font-semibold px-3 h-8 rounded-lg disabled:opacity-50";
  let text: React.ReactNode;
  let action: React.ReactNode = null;
  if (state === "on") {
    text = (
      <>
        <span className="font-semibold text-gray-900">Alerts on this device: on.</span> New papers pop up even when this site is closed.
      </>
    );
    action = (
      <button type="button" disabled={busy} onClick={disable} className={`${btn} border border-gray-300 text-gray-800 hover:bg-gray-100`}>
        Turn off
      </button>
    );
  } else if (state === "off") {
    text = "Get an alert on this device the moment a new paper is out, even when this site is closed.";
    action = (
      <button type="button" disabled={busy} onClick={enable} className={`${btn} bg-gray-900 text-white hover:bg-gray-800`}>
        {busy ? "Turning on…" : "Turn on"}
      </button>
    );
  } else if (state === "ios-install") {
    text = <IosSteps />;
  } else if (state === "blocked") {
    text = "Alerts are blocked for this site. To get them, allow notifications for this site in your browser settings.";
  } else {
    text = "This browser can't show device alerts. Chrome, Edge, Firefox or Safari can.";
  }
  return (
    <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
      <div className="flex items-start gap-3">
        <BellRing className="w-4 h-4 mt-0.5 shrink-0 text-gray-700" aria-hidden />
        <p className="flex-1 text-xs text-gray-700 leading-relaxed">{text}</p>
        {action}
      </div>
      {error && <p className="mt-1.5 text-xs text-st-not-answered-text">{error}</p>}
    </div>
  );
}

function IosSteps() {
  return (
    <>
      <span className="font-semibold text-gray-900">On iPhone:</span> tap <Share className="inline w-3.5 h-3.5 -mt-0.5" aria-label="Share" /> Share, then{" "}
      <span className="font-semibold">Add to Home Screen</span>. Open Mock Tests from your Home Screen and turn on alerts there.
    </>
  );
}

/** A one-time card inviting the student to turn alerts on (or, on iPhone, to add the site to the Home Screen). */
export function DeviceAlertsPrompt({ alerts, hidden }: { alerts: DeviceAlerts; hidden: boolean }) {
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => {
      const later = Number(read(LATER_KEY) || 0);
      setDismissed(read(OFF_KEY) === "1" || Date.now() - later < LATER_MS);
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const { state, busy, error, enable } = alerts;
  const show = !hidden && !dismissed && (state === "off" || state === "ios-install");
  if (!show) return null;
  const later = () => {
    store(LATER_KEY, String(Date.now()));
    setDismissed(true);
  };
  return (
    <div role="dialog" aria-label="Turn on alerts" className="fixed bottom-4 left-4 right-4 sm:left-auto sm:w-96 z-50 bg-white border border-gray-200 rounded-2xl shadow-2xl p-4 flex gap-3">
      <span className="w-9 h-9 shrink-0 rounded-full bg-gray-900 text-white flex items-center justify-center">
        <BellRing className="w-4 h-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-gray-900">{state === "ios-install" ? "Get alerts on your iPhone" : "Get alerts on this device"}</p>
        <p className="text-sm text-gray-600 mt-0.5">
          {state === "ios-install" ? <IosSteps /> : "We'll tell you the moment a new paper is released, even when this site is closed."}
        </p>
        {error && <p className="mt-1 text-xs text-st-not-answered-text">{error}</p>}
        <div className="mt-2.5 flex items-center gap-2">
          {state === "off" && (
            <button type="button" disabled={busy} onClick={enable} className="text-sm font-semibold bg-gray-900 text-white hover:bg-gray-800 px-3 h-8 inline-flex items-center rounded-lg disabled:opacity-50">
              {busy ? "Turning on…" : "Turn on alerts"}
            </button>
          )}
          <button type="button" onClick={later} className="text-sm font-medium text-gray-600 hover:text-gray-900 px-2 h-8">
            {state === "ios-install" ? "Got it" : "Not now"}
          </button>
        </div>
      </div>
      <button type="button" onClick={later} className="self-start text-gray-400 hover:text-gray-700" aria-label="Close">
        <X className="w-4 h-4" aria-hidden />
      </button>
    </div>
  );
}
