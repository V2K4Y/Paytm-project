import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { authOptions } from "../../../../lib/auth";
import { formatINR, formatPhone, formatWhen } from "../../../../lib/money";

export const dynamic = "force-dynamic";

export default async function TransferReceiptPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");
  const id = Number(params.id);
  if (!Number.isInteger(id)) notFound();

  const transfer = await db.p2pTransfer.findUnique({
    where: { id },
    include: {
      fromUser: { select: { id: true, name: true, number: true } },
      toUser: { select: { id: true, name: true, number: true } },
    },
  });
  const userId = Number(session.user.id);
  if (!transfer || (transfer.fromUserId !== userId && transfer.toUserId !== userId)) notFound();

  const outgoing = transfer.fromUserId === userId;
  const other = outgoing ? transfer.toUser : transfer.fromUser;
  const name = other.name?.trim() || "PayTM user";

  return (
    <article className="max-w-lg space-y-6">
      <div>
        <p className="text-sm text-ink-500">{outgoing ? "You sent" : "You received"}</p>
        <h1 className="mt-1 text-3xl font-semibold tabular-nums">{formatINR(transfer.amount)}</h1>
      </div>
      <dl className="space-y-3 rounded-3xl border border-ink-200 bg-white p-6 text-sm shadow-card">
        <Row label={outgoing ? "To" : "From"} value={`${name} · ${formatPhone(other.number)}`} />
        <Row label="When" value={formatWhen(transfer.timestamp.toISOString())} />
        <Row label="Note" value={transfer.note || "No note"} />
        <Row label="Reference" value={`#${transfer.id}`} />
        <Row label="Status" value="Success" />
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
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
