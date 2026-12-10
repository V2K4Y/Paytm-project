"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@repo/ui/button";
import { TextInput } from "@repo/ui/textinput";
import { MAX_PAISE, MIN_PAISE, rupeesToPaise } from "@repo/validators/money";
import { createHold, releaseUserHold } from "../app/lib/actions/holds";
import { formatINR, formatWhen } from "../app/lib/money";

export type HoldRow = {
  id: number;
  amount: number;
  reason: string;
  createdAt: string;
};

export function ReleaseHoldButton({ id }: { id: number }) {
  const router = useRouter();
  const [releasing, setReleasing] = useState(false);

  async function onRelease() {
    setReleasing(true);
    const result = await releaseUserHold({ id });
    setReleasing(false);
    if (!result.success) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
    router.refresh();
  }

  return (
    <Button loading={releasing} onClick={() => void onRelease()}>
      Release to available balance
    </Button>
  );
}

export function HoldsManager({ available, holds }: { available: number; holds: HoldRow[] }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [releasing, setReleasing] = useState<number | null>(null);
  const attempt = useRef<{ key: string; amount: string; reason: string } | null>(null);

  function keyFor(amountValue: string, reasonValue: string) {
    const trimmed = reasonValue.trim();
    const current = attempt.current;
    if (current && current.amount === amountValue && current.reason === trimmed) return current.key;
    const key = crypto.randomUUID();
    attempt.current = { key, amount: amountValue, reason: trimmed };
    return key;
  }

  async function onLock(event: FormEvent) {
    event.preventDefault();
    const paise = rupeesToPaise(amount);
    if (paise == null || paise < MIN_PAISE || paise > MAX_PAISE) {
      setError("Enter an amount between ₹1 and ₹1,00,000.");
      return;
    }
    if (reason.trim().length < 2) {
      setError("Add a short reason, so you remember why this money is set aside.");
      return;
    }
    if (paise > available) {
      setError("That amount is more than your available balance.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const result = await createHold({ amount, reason, idempotencyKey: keyFor(amount, reason) });
      if (!result.success) {
        setError(result.message);
        toast.error(result.message);
        return;
      }
      attempt.current = null;
      setAmount("");
      setReason("");
      toast.success(result.message);
      router.refresh();
    } catch {
      setError("Could not lock that money. Try again. Repeating it will not lock the money twice.");
      toast.error("Could not lock that money.");
    } finally {
      setSaving(false);
    }
  }

  async function onRelease(id: number) {
    setReleasing(id);
    const result = await releaseUserHold({ id });
    setReleasing(null);
    if (!result.success) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-ink-200 bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-lg font-semibold">Lock money</h2>
        <p className="mt-1 text-sm text-ink-500">
          Locked money stays in your wallet. It cannot be sent until you release it. Available now {formatINR(available)}.
        </p>
        <form onSubmit={onLock} noValidate className="mt-5 space-y-4">
          {error ? (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          ) : null}
          <TextInput label="Amount" name="amount" value={amount} onChange={setAmount} placeholder="500.00" inputMode="decimal" />
          <TextInput label="Reason" name="reason" value={reason} onChange={setReason} placeholder="Rent for next week" maxLength={80} />
          <Button type="submit" className="w-full" loading={saving}>
            Lock amount
          </Button>
        </form>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Active locks</h2>
        {holds.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink-200 bg-white px-6 py-12 text-center">
            <p className="font-medium text-ink-950">Nothing is locked</p>
            <p className="mt-1 text-sm text-ink-500">When you lock an amount, it shows up here and you can release it.</p>
          </div>
        ) : (
          <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card">
            {holds.map((hold) => (
              <li key={hold.id} className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{hold.reason}</p>
                  <p className="text-xs text-ink-500">
                    {formatINR(hold.amount)} · {formatWhen(hold.createdAt)}
                  </p>
                </div>
                <Button variant="secondary" loading={releasing === hold.id} onClick={() => void onRelease(hold.id)}>
                  Release
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
