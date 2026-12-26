import Link from "next/link";
import { BrandMark } from "@/components/site/brand";
import { SiteNav } from "@/components/site/site-nav";
import { NotificationBell } from "@/components/site/notification-bell";
import { UserMenu } from "@/components/site/user-menu";

/** Header of the student pages: tabs on wide screens (phones have them at the bottom), alerts and the account menu. */
export function SiteHeader({ name, isAdmin }: { name: string; isAdmin: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/exams" className="flex shrink-0 items-center gap-2.5 text-gray-900">
          <BrandMark className="size-7 text-exam-ink" />
          <span className="font-heading text-lg font-bold md:sr-only lg:not-sr-only">Mock Test Portal</span>
        </Link>
        <div className="hidden min-w-0 flex-1 justify-center md:flex">
          <SiteNav />
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <NotificationBell />
          <UserMenu name={name} isAdmin={isAdmin} />
        </div>
      </div>
    </header>
  );
}
