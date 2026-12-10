import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { ReleaseHoldButton } from "../../../../../components/HoldsManager";
import { authOptions } from "../../../../lib/auth";
import { formatINR, formatWhen } from "../../../../lib/money";

export const dynamic = "force-dynamic";

export default async function HoldReceiptPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");
  const id = Number(params.id);
  if (!Number.isInteger(id)) notFound();

  const hold = await db.balanceHold.findUnique({ where: { id } });
  if (!hold || hold.userId !== Number(session.user.id)) notFound();
  const active = hold.status === "Active";

  return (
    <article className="max-w-lg space-y-6">
      <div>
        <p className="text-sm text-ink-500">{active ? "Locked" : "Released"}</p>
        <h1 className="mt-1 text-3xl font-semibold tabular-nums">{formatINR(hold.amount)}</h1>
        <p className="mt-2 text-sm text-ink-700">{hold.reason}</p>
      </div>
      <dl className="space-y-3 rounded-3xl border border-ink-200 bg-white p-6 text-sm shadow-card">
        <Row label="Status" value={active ? "Active" : "Released"} />
        <Row label="Locked on" value={formatWhen(hold.createdAt.toISOString())} />
        <Row label="Released on" value={hold.releasedAt ? formatWhen(hold.releasedAt.toISOString()) : "Still locked"} />
        <Row label="Reference" value={`#${hold.id}`} />
      </dl>
      {active ? <ReleaseHoldButton id={hold.id} /> : null}
      <div className="flex gap-4 text-sm font-semibold">
        <Link href="/holds" className="text-brand-700">
          Manage locks
        </Link>
        <Link href="/transactions" className="text-brand-700">
          History
        </Link>
      </div>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
