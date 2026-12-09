"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  void error.digest;
  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4">
      <h1 className="text-3xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink-500">We could not load this page. Your balance was not changed by this error.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 inline-flex h-11 w-fit items-center justify-center rounded-xl bg-ink-950 px-4 text-sm font-semibold text-white"
      >
        Try again
      </button>
    </main>
  );
}
