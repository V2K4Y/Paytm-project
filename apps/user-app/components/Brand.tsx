import Link from "next/link";

export function Brand({ href = "/", light = false }: { href?: string; light?: boolean }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2.5 font-semibold tracking-tight ${light ? "text-white" : "text-ink-950"}`}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-base font-bold text-ink-950" aria-hidden>
        ₹
      </span>
      PayTM
    </Link>
  );
}
