"use client";

import { useState } from "react";
import type { ActivityItem } from "../app/lib/activity-types";
import { ActivityList } from "./ActivityList";

const filters = [
  { id: "all", label: "All" },
  { id: "sent", label: "Sent" },
  { id: "received", label: "Received" },
  { id: "deposit", label: "Added" },
  { id: "hold", label: "Locked" },
] as const;

type Filter = (typeof filters)[number]["id"];

type Page = { items: ActivityItem[]; nextCursor: string | null };

export function TransactionBrowser({
  initialItems,
  initialCursor,
}: {
  initialItems: ActivityItem[];
  initialCursor: string | null;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function load(nextFilter: Filter, nextCursor: string | null, append: boolean) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ kind: nextFilter, limit: "20" });
      if (nextCursor) params.set("cursor", nextCursor);
      const response = await fetch(`/api/activity?${params.toString()}`);
      const body = (await response.json()) as { success?: boolean; message?: string; data?: Page };
      const page = body.data;
      if (!response.ok || !body.success || !page) {
        setError(body.message ?? "Could not load activity.");
        return;
      }
      setItems((current) => (append ? [...current, ...page.items] : page.items));
      setCursor(page.nextCursor);
    } catch {
      setError("Could not load activity.");
    } finally {
      setLoading(false);
    }
  }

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
              disabled={loading}
              onClick={() => {
                if (item.id === filter) return;
                setFilter(item.id);
                void load(item.id, null, false);
              }}
              className={`rounded-full px-3 py-1.5 text-sm font-medium disabled:opacity-60 ${selected ? "bg-ink-950 text-white" : "bg-white text-ink-700 ring-1 ring-ink-200"}`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <ActivityList
        items={items}
        emptyTitle={filter === "all" ? "No transactions yet" : "Nothing in this view"}
        emptyBody={
          filter === "all"
            ? "Add money or send a payment, and it will show up here."
            : "Try another filter to see the rest of your activity."
        }
      />
      {cursor ? (
        <button
          type="button"
          className="mt-4 w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-950 disabled:opacity-60"
          disabled={loading}
          onClick={() => void load(filter, cursor, true)}
        >
          {loading ? "Loading…" : "Load more"}
        </button>
      ) : null}
    </div>
  );
}
