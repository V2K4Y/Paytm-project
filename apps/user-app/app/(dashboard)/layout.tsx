import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { AppbarClient } from "../../components/AppbarClient";
import { MobileNav, SidebarNav } from "../../components/NavLinks";
import { authOptions } from "../lib/auth";

export default async function Layout({ children }: { children: React.ReactNode }): Promise<JSX.Element> {
  const session = await getServerSession(authOptions);
  const unread = session?.user?.id
    ? await db.notification.count({ where: { userId: Number(session.user.id), readAt: null } })
    : 0;

  return (
    <div className="min-h-screen">
      <AppbarClient unread={unread} />
      <div className="mx-auto grid max-w-6xl md:grid-cols-[220px_minmax(0,1fr)]">
        <SidebarNav />
        <main id="main" className="min-w-0 px-4 py-6 pb-28 md:px-6 md:pb-12">
          {children}
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
