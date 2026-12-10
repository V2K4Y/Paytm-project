"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@repo/ui/button";
import { markRead } from "../app/lib/actions/notifications";
import { formatWhen } from "../app/lib/money";

export type AlertItem = {
  id: number;
  title: string;
  body: string;
  href: string;
  time: string;
  unread: boolean;
};

export function NotificationList({ items }: { items: AlertItem[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const unread = items.some((item) => item.unread);

  async function mark(id?: number) {
    setPending(true);
    const result = await markRead(id ? { id } : {});
    setPending(false);
    if (!result.success) {
      toast.error(result.message);
      return;
    }
    router.refresh();
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-ink-200 bg-white px-6 py-12 text-center">
        <p className="font-medium text-ink-950">No alerts yet</p>
        <p className="mt-1 text-sm text-ink-500">When someone pays you, or a bank transfer lands, it shows up here.</p>
      </div>
    );
  }

  return (
    <div>
      {unread ? (
        <div className="mb-4 flex justify-end">
          <Button variant="secondary" loading={pending} onClick={() => void mark()}>
            Mark all read
          </Button>
        </div>
      ) : null}
      <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              onClick={(event) => {
                if (!item.unread) return;
                event.preventDefault();
                void markRead({ id: item.id }).then((result) => {
                  if (!result.success) {
                    toast.error(result.message);
                    return;
                  }
                  router.push(item.href);
                  router.refresh();
                });
              }}
              className="block px-4 py-3.5 hover:bg-ink-100 sm:px-5"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-ink-950">{item.title}</p>
                {item.unread ? <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-500" aria-label="Unread" /> : null}
              </div>
              <p className="mt-1 text-sm text-ink-700">{item.body}</p>
              <p className="mt-1 text-xs text-ink-500">{formatWhen(item.time)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
