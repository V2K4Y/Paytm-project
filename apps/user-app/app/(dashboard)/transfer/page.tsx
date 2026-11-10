import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { ActivityList } from "../../../components/ActivityList";
import { AddMoney } from "../../../components/AddMoneyCard";
import { BalanceCard } from "../../../components/BalanceCard";
import { getActivity } from "../../lib/activity";
import { authOptions } from "../../lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add money · PayTM" };

export default async function TransferPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");
  const userId = Number(session.user.id);

  const [balance, activity] = await Promise.all([
    db.balance.findUnique({ where: { userId } }),
    getActivity(userId, 8),
  ]);
  const deposits = activity.filter((item) => item.kind === "deposit");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Add money</h1>
        <p className="mt-1 text-sm text-ink-500">Move money from a bank into your wallet.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <AddMoney />
        <div className="space-y-6">
          <BalanceCard amount={balance?.amount ?? 0} locked={balance?.locked ?? 0} />
          <div>
            <h2 className="mb-3 text-lg font-semibold">Recent top ups</h2>
            <ActivityList
              items={deposits}
              emptyTitle="No bank transfers yet"
              emptyBody="A payment shows here after you confirm it on the bank screen."
            />
          </div>
        </div>
      </div>
    </div>
  );
}
