import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { HoldsManager } from "../../../components/HoldsManager";
import { authOptions } from "../../lib/auth";
import { readDisplayBalance } from "../../lib/balance";

export const dynamic = "force-dynamic";
export const metadata = { title: "Locked money · PayTM" };

export default async function HoldsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");
  const userId = Number(session.user.id);

  const [balance, holds] = await Promise.all([
    readDisplayBalance(userId),
    db.balanceHold.findMany({
      where: { userId, status: "Active" },
      orderBy: { createdAt: "desc" },
      select: { id: true, amount: true, reason: true, createdAt: true },
    }),
  ]);

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Locked money</h1>
        <p className="mt-1 text-sm text-ink-500">
          Set money aside so a payment cannot use it. Your total balance does not change.
        </p>
      </div>
      <HoldsManager
        available={balance.amount}
        holds={holds.map((hold) => ({
          id: hold.id,
          amount: hold.amount,
          reason: hold.reason,
          createdAt: hold.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
