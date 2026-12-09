"use client";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  void error.digest;
  return (
    <div role="alert" className="rounded-3xl border border-ink-200 bg-white p-6 shadow-card">
      <h1 className="text-xl font-semibold">This page did not load</h1>
      <p className="mt-2 text-sm text-ink-500">Try again. If a payment was already confirmed, it will still appear in your history.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-ink-950 px-4 text-sm font-semibold text-white"
      >
        Try again
      </button>
    </div>
  );
}
