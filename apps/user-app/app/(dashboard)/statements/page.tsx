import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { StatementMonth } from "../../../components/StatementMonth";
import { authOptions } from "../../lib/auth";
import { formatINR, formatWhen } from "../../lib/money";
import { getStatement } from "../../lib/statement";

export const dynamic = "force-dynamic";
export const metadata = { title: "Statement · PayTM" };

export default async function StatementPage({ searchParams }: { searchParams: { month?: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");
  const userId = Number(session.user.id);
  const [user, statement] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { name: true, number: true } }),
    getStatement(userId, searchParams.month),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Statement</h1>
          <p className="mt-1 text-sm text-ink-500">
            {user?.name?.trim() || "Wallet"} · {user?.number} · {statement.label}
          </p>
        </div>
        <StatementMonth month={statement.month} />
      </div>

      <dl className="grid gap-3 sm:grid-cols-4">
        {[
          ["Opening", statement.opening],
          ["Money in", statement.credits],
          ["Money out", statement.debits],
          ["Closing", statement.closing],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-ink-200 bg-white p-4 shadow-card">
            <dt className="text-xs text-ink-500">{label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums">{formatINR(Number(value))}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-ink-500">
        Opening and closing use your total balance, including locked money. Locking and releasing do not count as money in or out.
      </p>

      {statement.lines.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-200 bg-white px-6 py-12 text-center">
          <p className="font-medium">No payments this month</p>
        </div>
      ) : (
        <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card">
          {statement.lines.map((line) => (
            <li key={line.id}>
              <Link href={line.href} className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-ink-100 sm:px-5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{line.title}</p>
                  <p className="text-xs text-ink-500">{formatWhen(line.time)}</p>
                </div>
                <p className={`text-sm font-semibold tabular-nums ${line.direction === "credit" ? "text-emerald-700" : "text-ink-950"}`}>
                  {line.direction === "credit" ? "+" : "−"}
                  {formatINR(line.amount)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {statement.truncated ? <p className="text-sm text-ink-500">Showing the latest 100 movements. The totals above include the whole month.</p> : null}
    </div>
  );
}
