"use client";

import { useState } from "react";
import type { ActivityItem } from "../app/lib/activity-types";
import { ActivityList } from "./ActivityList";

const filters = [
  { id: "all", label: "All" },
  { id: "sent", label: "Sent" },
  { id: "received", label: "Received" },
  { id: "deposit", label: "Added" },
] as const;

export function TransactionBrowser({ items }: { items: ActivityItem[] }) {
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const visible = items.filter((item) => filter === "all" || item.kind === filter);

  return (
    <div>
      <div role="tablist" aria-label="Filter transactions" className="mb-4 flex gap-2 overflow-x-auto">
        {filters.map((item) => {
          const selected = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setFilter(item.id)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${selected ? "bg-ink-950 text-white" : "bg-white text-ink-700 ring-1 ring-ink-200"}`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <ActivityList
        items={visible}
        emptyTitle={filter === "all" ? "No transactions yet" : "Nothing in this view"}
        emptyBody={filter === "all" ? "Add money or send a payment, and it will show up here." : "Try another filter to see the rest of your activity."}
      />
    </div>
  );
}
