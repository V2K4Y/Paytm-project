import Link from "next/link";
import type { ActivityItem } from "../app/lib/activity-types";
import { formatINR, formatWhen } from "../app/lib/money";

function statusClass(status: string | null) {
  if (status === "Success" || status === "Released") return "bg-emerald-50 text-emerald-700";
  if (status === "Processing" || status === "Active") return "bg-amber-50 text-amber-700";
  if (status === "Failure") return "bg-rose-50 text-rose-700";
  return "bg-ink-100 text-ink-700";
}

export function ActivityList({
  items,
  emptyTitle = "No transactions yet",
  emptyBody = "Add money or send a payment, and it will show up here.",
}: {
  items: ActivityItem[];
  emptyTitle?: string;
  emptyBody?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-ink-200 bg-white px-6 py-12 text-center">
        <p className="font-medium text-ink-950">{emptyTitle}</p>
        <p className="mt-1 text-sm text-ink-500">{emptyBody}</p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card">
      {items.map((item) => {
        const failed = item.status === "Failure";
        const credit = item.direction === "credit" && !failed;
        const held = item.direction === "hold";
        return (
          <li key={item.id}>
            <Link href={item.href} className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100 sm:px-5">
              <div
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold ${credit ? "bg-emerald-50 text-emerald-700" : held ? "bg-amber-50 text-amber-700" : "bg-ink-100 text-ink-700"}`}
                aria-hidden
              >
                {item.direction === "debit" ? "↑" : held ? "•" : "↓"}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink-950">{item.title}</p>
                <p className="truncate text-xs text-ink-500">
                  {item.subtitle} · {formatWhen(item.time)}
                </p>
              </div>
              <div className="text-right">
                <p className={`text-sm font-semibold tabular-nums ${credit ? "text-emerald-700" : "text-ink-950"} ${failed ? "line-through opacity-60" : ""}`}>
                  {held ? "" : item.direction === "debit" ? "−" : "+"}
                  {formatINR(item.amount)}
                </p>
                {item.status && (item.kind === "deposit" || item.kind === "hold") ? (
                  <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClass(item.status)}`}>
                    {item.status}
                  </span>
                ) : null}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
