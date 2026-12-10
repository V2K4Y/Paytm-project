import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { authOptions } from "../../../../lib/auth";
import { formatINR, formatWhen } from "../../../../lib/money";

export const dynamic = "force-dynamic";

export default async function DepositReceiptPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");
  const id = Number(params.id);
  if (!Number.isInteger(id)) notFound();

  const deposit = await db.onRampTransaction.findUnique({ where: { id } });
  if (!deposit || deposit.userId !== Number(session.user.id)) notFound();

  return (
    <article className="max-w-lg space-y-6">
      <div>
        <p className="text-sm text-ink-500">Added from {deposit.provider}</p>
        <h1 className="mt-1 text-3xl font-semibold tabular-nums">{formatINR(deposit.amount)}</h1>
      </div>
      <dl className="space-y-3 rounded-3xl border border-ink-200 bg-white p-6 text-sm shadow-card">
        <Row label="When" value={formatWhen(deposit.startTime.toISOString())} />
        <Row label="Status" value={deposit.status} />
        <Row label="Reference" value={deposit.token} />
      </dl>
      <Link href="/transactions" className="text-sm font-semibold text-brand-700">
        Back to history
      </Link>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-500">{label}</dt>
      <dd className="max-w-[16rem] break-all text-right font-medium">{value}</dd>
    </div>
  );
}
