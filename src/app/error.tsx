"use client";

import Link from "next/link";
import { useEffect } from "react";
import { MessagePage } from "@/components/site/message-page";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Global Error Caught:", error);
  }, [error]);

  return (
    <MessagePage
      title="This page did not load"
      actions={
        <>
          <button type="button" onClick={() => reset()} className="btn btn-paper btn-lg">
            Try again
          </button>
          <Link href="/exams" className="btn btn-ghost-paper btn-lg">
            Back to exams
          </Link>
        </>
      }
    >
      <p>Your saved answers are safe. Try again; if it keeps happening, tell your admin what is written here:</p>
      <p className="mt-4 max-h-40 overflow-auto rounded-2xl bg-black/20 px-4 py-3 font-mono text-sm text-white">
        {error.message || "Unknown error"}
        {error.digest && ` (${error.digest})`}
      </p>
    </MessagePage>
  );
}
