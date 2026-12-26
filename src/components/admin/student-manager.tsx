"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { createStudentAction, deleteStudentAction, setStudentActiveAction, type StudentFormState } from "@/server/actions/admin";
import { Badge, Card, btnCls, tableCls } from "@/components/admin/ui";

export interface StudentRow {
  id: string;
  name: string;
  username: string | null;
  email: string;
  role: string;
  isActive: boolean;
  attempts: number;
  joined: string;
  /** Asked for more AI advisor messages (handled on /admin/advisor). */
  advisorRequested?: boolean;
}

const field = "w-full rounded-lg border border-slate-200 bg-card px-3 py-2 text-sm focus:border-slate-400 focus:outline-none";

export function StudentManager({ users }: { users: StudentRow[] }) {
  const [state, formAction, adding] = useActionState<StudentFormState, FormData>(createStudentAction, {});
  const [formKey, setFormKey] = useState(0);
  const [lastOk, setLastOk] = useState<StudentFormState | null>(null);
  const [busy, start] = useTransition();
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<StudentRow | null>(null);

  // Clear the form after a successful add (new key = fresh inputs).
  if (state.ok && state !== lastOk) {
    setLastOk(state);
    setFormKey((k) => k + 1);
  }

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText: string) =>
    start(async () => {
      try {
        const res = await fn();
        setNotice(res.ok ? { tone: "ok", text: okText } : { tone: "err", text: res.error ?? "That didn't work." });
      } catch {
        setNotice({ tone: "err", text: "That didn't work. Please try again." });
      }
    });

  return (
    <div className="grid gap-6 xl:grid-cols-[19rem_minmax(0,1fr)]">
      <Card title="Add a student" description="They can sign in with the username or the email address." className="h-fit">
        <form key={formKey} action={formAction} className="space-y-3 text-sm">
          <label className="block space-y-1">
            <span className="text-slate-700">Full name</span>
            <input name="name" required maxLength={80} placeholder="e.g. Aryan Sharma" className={field} />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-700">Email</span>
            <input name="email" type="email" required placeholder="student@example.com" className={field} />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-700">Username <span className="text-slate-500">(optional; without one, the part of the email before @)</span></span>
            <input name="username" pattern="[A-Za-z0-9._\-]{3,32}" placeholder="e.g. aryan.sharma" className={field} />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-700">Password <span className="text-slate-400">(at least 8 characters)</span></span>
            <input name="password" type="password" required minLength={8} autoComplete="new-password" className={field} />
          </label>
          {state.error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">{state.error}</p>}
          {state.ok && state.message && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">{state.message}</p>}
          <button type="submit" disabled={adding} className={`${btnCls.primary} w-full justify-center`}>
            {adding ? "Adding…" : "Add student"}
          </button>
        </form>
      </Card>

      <div className="space-y-3 min-w-0">
        {notice && (
          <p className={`rounded-lg border px-3 py-2 text-sm ${notice.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
            {notice.text}
          </p>
        )}
        <Card title={`Accounts (${users.length})`} bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Name</th>
                  <th className={tableCls.th}>Role</th>
                  <th className={`${tableCls.th} text-right`}>Attempts</th>
                  <th className={`${tableCls.th} hidden 2xl:table-cell`}>Joined</th>
                  <th className={`${tableCls.th} text-right`} />
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {users.map((u) => (
                  <tr key={u.id} className={tableCls.tr}>
                    <td className={tableCls.td}>
                      <p className="flex items-center gap-2 font-semibold whitespace-nowrap text-slate-900">
                        {u.name} {!u.isActive && <Badge tone="red">Access revoked</Badge>}
                      </p>
                      <p className="mt-0.5 text-[13px] text-slate-600">{u.username ?? "No username"}</p>
                      <p className="text-[13px] whitespace-nowrap text-slate-600">{u.email}</p>
                    </td>
                    <td className={tableCls.td}>
                      <span className="inline-flex flex-wrap gap-1">
                        {u.role === "ADMIN" ? <Badge>Admin</Badge> : <Badge tone="blue">Student</Badge>}
                        {u.advisorRequested && (
                          <Link href="/admin/advisor">
                            <Badge tone="amber">Wants more advisor messages</Badge>
                          </Link>
                        )}
                      </span>
                    </td>
                    <td className={`${tableCls.td} text-right tabular-nums`}>{u.attempts}</td>
                    <td className={`${tableCls.td} hidden whitespace-nowrap text-slate-600 2xl:table-cell`}>{u.joined}</td>
                    <td className={`${tableCls.td} whitespace-nowrap text-right`}>
                      {u.role === "STUDENT" && (
                        <div className="inline-flex gap-1">
                          <Link href={`/analytics?student=${u.id}`} className={btnCls.ghost}>
                            Analytics
                          </Link>
                          {u.isActive ? (
                            <button type="button" disabled={busy} className={btnCls.ghost} onClick={() => run(() => setStudentActiveAction(u.id, false), `${u.name} can no longer sign in. Their history is kept.`)}>
                              Revoke access
                            </button>
                          ) : (
                            <button type="button" disabled={busy} className={btnCls.ghost} onClick={() => run(() => setStudentActiveAction(u.id, true), `${u.name} can sign in again.`)}>
                              Restore access
                            </button>
                          )}
                          <button type="button" disabled={busy} className={`${btnCls.ghost} text-rose-700`} onClick={() => setConfirmDelete(u)}>
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="alertdialog" aria-modal="true">
          <button type="button" className="absolute inset-0 bg-black/50" aria-label="Cancel" onClick={() => setConfirmDelete(null)} />
          <div className="relative w-full max-w-sm rounded-3xl bg-card p-6 shadow-lift animate-pop">
            <h2 className="font-heading text-xl font-bold text-slate-900">Delete {confirmDelete.name}?</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              The account and all {confirmDelete.attempts} of their test attempts are removed permanently. This can&apos;t be undone. To only stop them signing in, use Revoke access instead.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={btnCls.secondary} onClick={() => setConfirmDelete(null)} autoFocus>Cancel</button>
              <button
                type="button"
                className={btnCls.danger}
                onClick={() => {
                  const u = confirmDelete;
                  setConfirmDelete(null);
                  run(() => deleteStudentAction(u.id), `${u.name} and their attempts were deleted.`);
                }}
              >
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
