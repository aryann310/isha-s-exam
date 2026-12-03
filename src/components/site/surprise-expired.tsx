import Link from "next/link";
import { Sparkles } from "lucide-react";
import { SiteHeader } from "@/components/site/site-header";
import { SURPRISE_REVIEW_HOURS } from "@/lib/surprise";

/** Shown in place of a surprise test's solutions or advisor once the 24 hours after finishing are up. */
export function SurpriseExpired({ name, isAdmin, title, resultHref }: { name: string; isAdmin: boolean; title?: string; resultHref?: string }) {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <SiteHeader name={name} isAdmin={isAdmin} back={{ href: "/surprise", label: "Surprise Test" }} />
      <main data-exam-theme="surprise" className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center space-y-3">
          <Sparkles className="w-8 h-8 mx-auto text-exam-primary" aria-hidden />
          <h1 className="font-heading text-2xl font-semibold text-gray-900">Solutions for {title ?? "this surprise test"} have been removed</h1>
          <p className="text-gray-600">
            The solutions of a surprise test stay open for {SURPRISE_REVIEW_HOURS} hours after it is finished, and are removed when
            the test is closed. They have been removed; the result stays.
          </p>
          {resultHref && (
            <Link
              href={resultHref}
              className="inline-flex items-center justify-center border border-gray-300 bg-white hover:bg-gray-50 text-gray-900 font-semibold px-5 h-10 rounded-lg mr-2"
            >
              See the result
            </Link>
          )}
          <Link
            href="/surprise"
            className="inline-flex items-center justify-center bg-exam-primary hover:bg-exam-primary-hover text-white font-semibold px-5 h-10 rounded-lg"
          >
            Back to Surprise Test
          </Link>
        </div>
      </main>
    </div>
  );
}
