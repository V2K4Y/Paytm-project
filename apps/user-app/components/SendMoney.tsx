"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@repo/ui/button";
import { TextInput } from "@repo/ui/textinput";
import { MAX_PAISE, MIN_PAISE, rupeesToPaise } from "@repo/validators/money";
import { sendMoney } from "../app/lib/actions/p2ptransfer";
import { formatINR, formatPhone } from "../app/lib/money";

type Person = { id: number; name: string | null; number: string };

type Receipt = {
  id: number;
  amount: number;
  balance: number;
  note: string | null;
  recipient: { name: string | null; number: string };
};

export function SendMoneyCard({ balance }: { balance: number }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<Person | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [review, setReview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [available, setAvailable] = useState(balance);
  const attempt = useRef<{ key: string; to: string; amount: string; note: string } | null>(null);

  useEffect(() => {
    setAvailable(balance);
  }, [balance]);

  useEffect(() => {
    const text = query.trim();
    if (selected && text === selected.number) {
      setResults([]);
      setSearching(false);
      return;
    }
    if (text.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const handle = setTimeout(() => {
      setSearching(true);
      void fetch(`/api/users/search?q=${encodeURIComponent(text)}`, { signal: controller.signal })
        .then(async (response) => {
          const body = (await response.json()) as { success?: boolean; data?: Person[] };
          if (body.success) setResults(body.data ?? []);
        })
        .catch((fetchError: unknown) => {
          if (fetchError instanceof DOMException && fetchError.name === "AbortError") return;
        })
        .finally(() => setSearching(false));
    }, 300);

    return () => {
      clearTimeout(handle);
      controller.abort();
    };
  }, [query, selected]);

  useEffect(() => {
    if (!review) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) setReview(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [review, submitting]);

  function choose(person: Person) {
    setSelected(person);
    setQuery(person.number);
    setResults([]);
    setError("");
  }

  function openReview(event: FormEvent) {
    event.preventDefault();
    if (!selected) {
      setError("Choose a person to pay.");
      return;
    }
    const paise = rupeesToPaise(amount);
    if (paise == null || paise < MIN_PAISE || paise > MAX_PAISE) {
      setError("Enter an amount between ₹1 and ₹1,00,000.");
      return;
    }
    if (paise > available) {
      setError("That amount is more than your available balance.");
      return;
    }
    setError("");
    setReview(true);
  }

  function idempotencyKeyFor(to: string, amountValue: string, noteValue: string) {
    const trimmed = noteValue.trim();
    const current = attempt.current;
    if (current && current.to === to && current.amount === amountValue && current.note === trimmed) return current.key;
    const key = crypto.randomUUID();
    attempt.current = { key, to, amount: amountValue, note: trimmed };
    return key;
  }

  async function confirm() {
    if (!selected) return;
    const idempotencyKey = idempotencyKeyFor(selected.number, amount, note);
    setSubmitting(true);
    try {
      const result = await sendMoney({ to: selected.number, amount, note, idempotencyKey });
      if (!result.success || !result.data) {
        setError(result.message);
        setReview(false);
        toast.error(result.message);
        return;
      }
      attempt.current = null;
      setReceipt(result.data);
      setAvailable(result.data.balance);
      setReview(false);
      toast.success("Money sent");
      router.refresh();
    } catch {
      setError("Could not confirm the transfer. Try again. Repeating it will not send the money twice.");
      setReview(false);
      toast.error("Could not confirm the transfer. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (receipt) {
    const name = receipt.recipient.name?.trim() || "PayTM user";
    return (
      <section className="rounded-3xl border border-ink-200 bg-white p-6 text-center shadow-card">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-2xl text-emerald-700" aria-hidden>
          ✓
        </div>
        <h2 className="mt-4 text-2xl font-semibold">Sent {formatINR(receipt.amount)}</h2>
        <p className="mt-2 text-sm text-ink-500">
          to {name} · {formatPhone(receipt.recipient.number)}
        </p>
        {receipt.note ? <p className="mt-2 text-sm text-ink-700">Note: {receipt.note}</p> : null}
        <p className="mt-4 text-sm text-ink-700">Reference #{receipt.id}</p>
        <p className="text-sm text-ink-500">Balance left {formatINR(receipt.balance)}</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button
            onClick={() => {
              setReceipt(null);
              setSelected(null);
              setQuery("");
              setAmount("");
              setNote("");
            }}
          >
            Send again
          </Button>
          <Link href="/transactions" className="inline-flex h-11 items-center justify-center rounded-xl border border-ink-200 px-4 text-sm font-semibold">
            View history
          </Link>
        </div>
      </section>
    );
  }

  const paise = rupeesToPaise(amount);

  return (
    <section className="rounded-3xl border border-ink-200 bg-white p-5 shadow-card sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Send money</h2>
          <p className="mt-1 text-sm text-ink-500">Search by name or mobile number.</p>
        </div>
        <p className="text-right text-sm text-ink-500">
          Available
          <span className="mt-1 block font-semibold tabular-nums text-ink-950">{formatINR(available)}</span>
        </p>
      </div>

      <form onSubmit={openReview} noValidate className="mt-5 space-y-4">
        {error ? (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        ) : null}
        <div className="relative">
          <TextInput
            label="Pay to"
            name="recipient"
            value={query}
            onChange={(value) => {
              setQuery(value);
              if (selected && value !== selected.number) setSelected(null);
            }}
            placeholder="Name or 10-digit mobile"
            autoComplete="off"
          />
          {searching ? <p className="mt-1 text-xs text-ink-500">Searching…</p> : null}
          {results.length > 0 ? (
            <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-ink-200 bg-white shadow-card">
              {results.map((person) => (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => choose(person)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-ink-100"
                  >
                    <span className="text-sm font-medium">{person.name?.trim() || "PayTM user"}</span>
                    <span className="text-xs text-ink-500">{formatPhone(person.number)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {selected ? (
          <div className="flex items-center justify-between rounded-xl bg-brand-50 px-3 py-2 text-sm">
            <span>
              Paying <span className="font-semibold">{selected.name?.trim() || "PayTM user"}</span>
              <span className="text-ink-500"> · {formatPhone(selected.number)}</span>
            </span>
            <button
              type="button"
              className="font-medium text-brand-700"
              onClick={() => {
                setSelected(null);
                setQuery("");
              }}
            >
              Clear
            </button>
          </div>
        ) : null}

        <TextInput label="Amount" name="amount" value={amount} onChange={setAmount} placeholder="100.00" inputMode="decimal" />
        <TextInput label="Note (optional)" name="note" value={note} onChange={setNote} placeholder="Dinner" maxLength={80} />
        <Button type="submit" className="w-full" disabled={!selected}>
          Review transfer
        </Button>
      </form>

      {review && selected && paise ? (
        <div className="fixed inset-0 z-50 grid place-items-end bg-ink-950/50 p-4 sm:place-items-center" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-title"
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-card"
          >
            <h3 id="review-title" className="text-lg font-semibold">
              Confirm transfer
            </h3>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-500">To</dt>
                <dd className="text-right font-medium">
                  {selected.name?.trim() || "PayTM user"}
                  <span className="block text-xs font-normal text-ink-500">{formatPhone(selected.number)}</span>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-500">Amount</dt>
                <dd className="font-semibold tabular-nums">{formatINR(paise)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-500">Balance after</dt>
                <dd className="tabular-nums">{formatINR(available - paise)}</dd>
              </div>
              {note.trim() ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-500">Note</dt>
                  <dd className="max-w-[14rem] text-right">{note.trim()}</dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-6 flex gap-3">
              <Button variant="secondary" className="flex-1" disabled={submitting} onClick={() => setReview(false)}>
                Back
              </Button>
              <Button className="flex-1" loading={submitting} onClick={() => void confirm()}>
                Send {formatINR(paise)}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
