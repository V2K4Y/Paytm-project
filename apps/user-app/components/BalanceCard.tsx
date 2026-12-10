import Link from "next/link";
import { Card } from "@repo/ui/card";
import { formatINR } from "../app/lib/money";

export function BalanceCard({ amount, locked }: { amount: number; locked: number }) {
  return (
    <Card title="Balance">
      <dl className="space-y-3 text-sm">
        <div className="flex items-center justify-between gap-4 border-b border-ink-100 pb-3">
          <dt className="text-ink-500">Available</dt>
          <dd className="font-semibold tabular-nums">{formatINR(amount)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-b border-ink-100 pb-3">
          <dt className="text-ink-500">Locked</dt>
          <dd className="font-medium tabular-nums">
            <Link href="/holds" className="text-brand-700 underline-offset-2 hover:underline">
              {formatINR(locked)}
            </Link>
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-ink-500">Total</dt>
          <dd className="font-semibold tabular-nums">{formatINR(amount + locked)}</dd>
        </div>
      </dl>
    </Card>
  );
}
