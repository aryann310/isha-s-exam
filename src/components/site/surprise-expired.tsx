import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Empty } from "@/components/ui/omr";
import { SURPRISE_REVIEW_HOURS } from "@/lib/surprise";

/** Shown in place of a surprise test's solutions or advisor once the 24 hours after finishing are up. */
export function SurpriseExpired({ title, resultHref }: { title?: string; resultHref?: string }) {
  return (
    <main data-exam-theme="surprise" className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
      <Empty
        icon={Sparkles}
        title={`Solutions for ${title ?? "this surprise test"} have been removed`}
        action={
          <span className="flex flex-wrap justify-center gap-2">
            {resultHref && (
              <Link href={resultHref} className="btn btn-line">
                See the result
              </Link>
            )}
            <Link href="/surprise" className="btn btn-exam">
              Back to Surprise Test
            </Link>
          </span>
        }
      >
        They stay open for {SURPRISE_REVIEW_HOURS} hours after you finish, or until the test is closed. The result stays.
      </Empty>
    </main>
  );
}
