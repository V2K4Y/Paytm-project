export function Card({
  title,
  children,
  action,
  className = "",
}: {
  title?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <section className={`rounded-2xl border border-ink-200 bg-white p-5 shadow-card sm:p-6 ${className}`}>
      {title ? (
        <header className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-base font-semibold text-ink-950">{title}</h2>
          {action}
        </header>
      ) : null}
      <div>{children}</div>
    </section>
  );
}
