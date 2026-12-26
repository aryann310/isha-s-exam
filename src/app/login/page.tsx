import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { LoginForm } from "@/components/auth/login-form";
import { getFocusExam } from "@/server/focus-exam";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getSession();

  if (session) {
    if (session.role === "ADMIN") {
      redirect("/admin");
    }
    redirect("/exams");
  }

  const focus = await getFocusExam();
  return (
    <div data-exam-theme={focus?.theme ?? "main"} className="flex-1">
      <LoginForm />
    </div>
  );
}
