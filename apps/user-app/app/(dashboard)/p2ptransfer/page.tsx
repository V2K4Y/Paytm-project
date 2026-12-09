import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { ActivityList } from "../../../components/ActivityList";
import { SendMoneyCard } from "../../../components/SendMoney";
import { getActivity } from "../../lib/activity";
import { authOptions } from "../../lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Send money · PayTM" };

export default async function P2PPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");
  const userId = Number(session.user.id);

  const [balance, activity] = await Promise.all([
    db.balance.findUnique({ where: { userId } }),
    getActivity(userId, 8),
  ]);
  const transfers = activity.filter((item) => item.kind === "sent" || item.kind === "received");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Send money</h1>
        <p className="mt-1 text-sm text-ink-500">Pay another PayTM wallet. You will confirm before anything moves.</p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SendMoneyCard balance={balance?.amount ?? 0} />
        <div>
          <h2 className="mb-3 text-lg font-semibold">Recent transfers</h2>
          <ActivityList
            items={transfers}
            emptyTitle="No transfers yet"
            emptyBody="People you pay, and people who pay you, show up here."
          />
        </div>
      </div>
    </div>
  );
}
