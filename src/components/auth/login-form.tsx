"use client";

import { useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { loginAction } from "@/server/actions/auth";
import { BrandMark } from "@/components/site/brand";
import { BookletBubbles } from "@/components/site/booklet";
import { NameGrid } from "@/components/auth/name-grid";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState("");
  const [show, setShow] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      const result = await loginAction(formData);
      if (result?.success) {
        window.location.href = result.role === "ADMIN" ? "/admin" : "/exams";
        return;
      }
      setError(result?.error ?? "Could not sign you in. Try again.");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    }
    setLoading(false);
  }

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <div className="relative flex shrink-0 flex-col justify-between overflow-hidden bg-exam-dark px-6 pb-20 pt-6 text-white sm:px-10 lg:w-[46%] lg:p-0">
        <BookletBubbles seed={2} className="-right-16 top-9 size-60! lg:hidden" />
        <p className="relative flex items-center gap-3 font-heading text-xl font-bold lg:absolute lg:left-12 lg:top-10 lg:z-10">
          <BrandMark className="size-9" /> Mock Test Portal
        </p>
        <NameGrid name={username || "good luck"} className="absolute bottom-0 left-1/2 top-28 hidden h-[calc(100%-9rem)] w-[calc(100%-6rem)] -translate-x-1/2 lg:block" />
      </div>

      <main className="flex flex-1 flex-col justify-center px-6 py-10 sm:px-10 lg:px-20">
        <div className="mx-auto w-full max-w-sm lg:mx-0">
          <h1 className="font-heading text-5xl font-extrabold leading-none text-gray-900 sm:text-6xl">Sign in</h1>
          <p className="mt-4 text-lg text-gray-600">Use the account you were given.</p>
          <form onSubmit={handleSubmit} className="mt-9 space-y-5">
            {error && (
              <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-st-not-answered-text">
                {error}
              </p>
            )}
            <div>
              <label className="mb-2 block font-semibold text-gray-900" htmlFor="username">
                Username
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="field h-13!"
              />
            </div>
            <div>
              <label className="mb-2 block font-semibold text-gray-900" htmlFor="password">
                Password
              </label>
              <span className="relative block">
                <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="field h-13! pr-13!" />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1.5 flex size-10 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                >
                  {show ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
                </button>
              </span>
            </div>
            <button type="submit" disabled={loading} className="btn btn-exam btn-lg mt-3 w-full">
              {loading ? "Signing in…" : "Sign in"} {!loading && <ArrowRight className="size-5" aria-hidden />}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
