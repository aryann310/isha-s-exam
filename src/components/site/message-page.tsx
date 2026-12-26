// A page with one message on it (not found, something went wrong).
import type { ReactNode } from "react";
import { BookletBubbles } from "@/components/site/booklet";

export function MessagePage({ title, children, actions }: { title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <main className="relative flex min-h-dvh flex-1 flex-col justify-center overflow-hidden bg-exam-dark px-6 py-16 text-white sm:px-12 lg:px-24">
      <BookletBubbles seed={1} className="-right-20 -top-20 size-[34rem]! opacity-60 max-sm:-right-40" />
      <div className="relative max-w-xl">
        <h1 className="font-heading text-6xl font-extrabold leading-[0.95] sm:text-8xl">{title}</h1>
        <div className="mt-6 text-lg leading-relaxed text-exam-on-dark">{children}</div>
        <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
      </div>
    </main>
  );
}
