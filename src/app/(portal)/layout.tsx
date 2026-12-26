import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getFocusExam } from "@/server/focus-exam";
import { SiteHeader } from "@/components/site/site-header";
import { TabBar } from "@/components/site/site-nav";

/**
 * Every student page: the header and (on phones) the tab bar stay in place while pages change under them.
 * The whole portal takes the colours of the exam being prepared for; pages about one exam use that exam's own.
 */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [session, focus] = await Promise.all([getSession(), getFocusExam()]);
  if (!session) redirect("/login");
  return (
    <div data-exam-theme={focus?.theme ?? "main"} className="flex min-h-screen flex-1 flex-col bg-background">
      <SiteHeader name={(session.username as string) || (session.name as string) || "Student"} isAdmin={session.role === "ADMIN"} />
      {children}
      <TabBar />
    </div>
  );
}
