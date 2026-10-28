export default function Loading() {
  return (
    <div className="animate-pulse space-y-4" aria-hidden>
      <div className="h-4 w-28 rounded bg-ink-200" />
      <div className="h-8 w-48 rounded-lg bg-ink-200" />
      <div className="h-44 rounded-3xl bg-ink-200" />
      <div className="h-28 rounded-2xl bg-white" />
      <div className="h-40 rounded-2xl bg-white" />
    </div>
  );
}
