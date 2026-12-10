"use client";

import { useRouter } from "next/navigation";

export function StatementMonth({ month }: { month: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-3 print:hidden">
      <label className="text-sm font-medium text-ink-700" htmlFor="statement-month">
        Month
      </label>
      <input
        id="statement-month"
        type="month"
        value={month}
        onChange={(event) => {
          const next = event.target.value;
          if (next) router.push(`/statements?month=${next}`);
        }}
        className="h-11 rounded-xl border border-ink-200 bg-white px-3 text-sm"
      />
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex h-11 items-center rounded-xl border border-ink-200 bg-white px-4 text-sm font-semibold"
      >
        Print
      </button>
    </div>
  );
}
