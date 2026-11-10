"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@repo/ui/button";
import { cancelOnRamp, captureOnRamp } from "../app/lib/actions/captureOnRamp";
import { formatINR } from "../app/lib/money";

type CheckoutTxn = {
  token: string;
  amount: number;
  provider: string;
  status: string;
};

export function CheckoutCard({ txn }: { txn: CheckoutTxn | null }) {
  const router = useRouter();
  const [loading, setLoading] = useState<"pay" | "cancel" | null>(null);
  const [done, setDone] = useState<{ amount: number; balance: number; message: string } | null>(null);
  const [error, setError] = useState("");

  if (!txn) {
    return (
      <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-card">
        <h1 className="text-xl font-semibold">Payment not found</h1>
        <p className="mt-2 text-sm text-ink-500">Start again from Add money. This link may have expired or belong to another wallet.</p>
        <Link href="/transfer" className="mt-6 inline-flex text-sm font-semibold text-brand-700">
          Back to add money
        </Link>
      </div>
    );
  }

  if (done || txn.status === "Success") {
    const message = done?.message ?? "This payment was already added.";
    return (
      <div className="rounded-3xl border border-ink-200 bg-white p-6 text-center shadow-card">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-2xl text-emerald-700" aria-hidden>
          ✓
        </div>
        <h1 className="mt-4 text-2xl font-semibold">{message}</h1>
        <p className="mt-2 text-sm text-ink-500">{formatINR(done?.amount ?? txn.amount)} from {txn.provider}</p>
        {done ? <p className="mt-4 text-sm text-ink-700">New balance {formatINR(done.balance)}</p> : null}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link href="/dashboard" className="inline-flex h-11 items-center justify-center rounded-xl bg-ink-950 px-4 text-sm font-semibold text-white">
            Go to dashboard
          </Link>
          <Link href="/transactions" className="inline-flex h-11 items-center justify-center rounded-xl border border-ink-200 px-4 text-sm font-semibold">
            View history
          </Link>
        </div>
      </div>
    );
  }

  if (txn.status === "Failure") {
    return (
      <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-card">
        <h1 className="text-xl font-semibold">Payment cancelled</h1>
        <p className="mt-2 text-sm text-ink-500">No money was added for this attempt.</p>
        <Link href="/transfer" className="mt-6 inline-flex text-sm font-semibold text-brand-700">
          Try again
        </Link>
      </div>
    );
  }

  async function pay() {
    if (!txn) return;
    setError("");
    setLoading("pay");
    const result = await captureOnRamp({ token: txn.token });
    setLoading(null);
    if (!result.success || !result.data) {
      setError(result.message);
      toast.error(result.message);
      return;
    }
    setDone({ amount: result.data.amount, balance: result.data.balance, message: result.message });
    toast.success(result.message);
    router.refresh();
  }

  async function cancel() {
    if (!txn) return;
    setError("");
    setLoading("cancel");
    const result = await cancelOnRamp({ token: txn.token });
    setLoading(null);
    if (!result.success) {
      setError(result.message);
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
    router.refresh();
  }

  return (
    <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{txn.provider} · simulated</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Confirm payment</h1>
      <p className="mt-2 text-sm text-ink-500">Review the amount, then add it to your PayTM wallet. You can cancel before confirming.</p>
      <p className="mt-6 text-4xl font-semibold tabular-nums">{formatINR(txn.amount)}</p>
      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button onClick={() => void pay()} loading={loading === "pay"} disabled={loading !== null} className="flex-1">
          Pay {formatINR(txn.amount)}
        </Button>
        <Button variant="secondary" onClick={() => void cancel()} loading={loading === "cancel"} disabled={loading !== null} className="flex-1">
          Cancel
        </Button>
      </div>
    </div>
  );
}
