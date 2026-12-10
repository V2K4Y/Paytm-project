import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { ActivityList } from "../../../components/ActivityList";
import { getActivity } from "../../lib/activity";
import { authOptions } from "../../lib/auth";
import { readDisplayBalance } from "../../lib/balance";
import { formatINR, formatPhone } from "../../lib/money";

export const dynamic = "force-dynamic";

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "Asia/Kolkata",
    }).format(new Date()),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");
  const userId = Number(session.user.id);

  const [balance, activity, user] = await Promise.all([
    readDisplayBalance(userId),
    getActivity(userId, 6),
    db.user.findUnique({ where: { id: userId }, select: { name: true, number: true } }),
  ]);

  const available = balance.amount;
  const locked = balance.locked;
  const name = user?.name?.trim() || "there";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-ink-500">{greeting()}</p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{name}</h1>
        {user?.number ? <p className="mt-1 text-sm text-ink-500">{formatPhone(user.number)}</p> : null}
      </div>

      <section className="overflow-hidden rounded-3xl bg-ink-950 text-white shadow-card">
        <div className="p-6 sm:p-8">
          <p className="text-sm text-white/70">Available balance</p>
          <p className="mt-2 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{formatINR(available)}</p>
          <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-white/60">Locked</dt>
              <dd className="mt-1 font-medium tabular-nums">
                <Link href="/holds" className="underline-offset-2 hover:underline">
                  {formatINR(locked)}
                  <span className="ml-2 text-xs font-semibold text-white/70">Manage</span>
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-white/60">Total</dt>
              <dd className="mt-1 font-medium tabular-nums">{formatINR(available + locked)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-3">
        <Link href="/transfer" className="rounded-2xl border border-ink-200 bg-white p-4 shadow-card">
          <p className="text-sm font-semibold">Add money</p>
          <p className="mt-1 text-xs text-ink-500">From your bank</p>
        </Link>
        <Link href="/p2ptransfer" className="rounded-2xl border border-ink-200 bg-white p-4 shadow-card">
          <p className="text-sm font-semibold">Send</p>
          <p className="mt-1 text-xs text-ink-500">To a person</p>
        </Link>
        <Link href="/transactions" className="rounded-2xl border border-ink-200 bg-white p-4 shadow-card">
          <p className="text-sm font-semibold">History</p>
          <p className="mt-1 text-xs text-ink-500">All activity</p>
        </Link>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent activity</h2>
          <Link href="/transactions" className="text-sm font-semibold text-brand-700">
            View all
          </Link>
        </div>
        <ActivityList items={activity} />
      </section>
    </div>
  );
}
