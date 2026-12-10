import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { NotificationList } from "../../../components/NotificationList";
import { authOptions } from "../../lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Alerts · PayTM" };

export default async function NotificationsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");

  const rows = await db.notification.findMany({
    where: { userId: Number(session.user.id) },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Alerts</h1>
        <p className="mt-1 text-sm text-ink-500">Payments you received, and money added from your bank.</p>
      </div>
      <NotificationList
        items={rows.map((row) => ({
          id: row.id,
          title: row.title,
          body: row.body,
          href: row.href,
          time: row.createdAt.toISOString(),
          unread: row.readAt == null,
        }))}
      />
    </div>
  );
}
