import type { Prisma } from "@prisma/client";
import db from "@repo/db/client";
import type { ActivityItem } from "./activity-types";
import { type ActivityCursor, compareActivity, decodeCursor, encodeCursor } from "./activity-cursor";
import { formatPhone } from "./money";

function personLabel(name: string | null, number: string) {
  const trimmed = name?.trim();
  return trimmed || formatPhone(number);
}

export class ActivityQueryError extends Error {
  code = "BAD_CURSOR" as const;
}

export type ActivityKind = "all" | "sent" | "received" | "deposit" | "hold";

export type ActivityPage = {
  items: ActivityItem[];
  nextCursor: string | null;
};

const MAX_LIMIT = 50;

function cursorOf(item: ActivityItem): ActivityCursor {
  const dash = item.id.indexOf("-");
  const prefix = item.id.slice(0, dash);
  const source = prefix === "onramp" ? "onramp" : prefix === "hold" ? "hold" : "p2p";
  return { t: new Date(item.time).getTime(), s: source, i: Number(item.id.slice(dash + 1)) };
}

// SQL form of isOlderThan() in activity-cursor.ts. Keep the two in step.
function p2pOlder(cursor: ActivityCursor): Prisma.p2pTransferWhereInput {
  const time = new Date(cursor.t);
  if (cursor.s !== "p2p") return { timestamp: { lt: time } };
  return { OR: [{ timestamp: { lt: time } }, { timestamp: time, id: { lt: cursor.i } }] };
}

function holdOlder(cursor: ActivityCursor): Prisma.BalanceHoldWhereInput {
  const time = new Date(cursor.t);
  if (cursor.s === "p2p") return { OR: [{ createdAt: { lt: time } }, { createdAt: time }] };
  if (cursor.s === "onramp") return { createdAt: { lt: time } };
  return { OR: [{ createdAt: { lt: time } }, { createdAt: time, id: { lt: cursor.i } }] };
}

function onrampOlder(cursor: ActivityCursor): Prisma.OnRampTransactionWhereInput {
  const time = new Date(cursor.t);
  if (cursor.s !== "onramp") return { OR: [{ startTime: { lt: time } }, { startTime: time }] };
  return { OR: [{ startTime: { lt: time } }, { startTime: time, id: { lt: cursor.i } }] };
}

function transferItem(
  transfer: {
    id: number;
    amount: number;
    timestamp: Date;
    note: string | null;
    fromUserId: number;
    toUser: { name: string | null; number: string };
    fromUser: { name: string | null; number: string };
  },
  userId: number,
): ActivityItem {
  const outgoing = transfer.fromUserId === userId;
  const other = outgoing ? transfer.toUser : transfer.fromUser;
  const label = personLabel(other.name, other.number);
  return {
    id: `p2p-${transfer.id}`,
    kind: outgoing ? "sent" : "received",
    title: outgoing ? `Sent to ${label}` : `Received from ${label}`,
    subtitle: [formatPhone(other.number), transfer.note].filter(Boolean).join(" · "),
    amount: transfer.amount,
    direction: outgoing ? "debit" : "credit",
    status: "Success",
    time: transfer.timestamp.toISOString(),
    href: `/transactions/p2p/${transfer.id}`,
  };
}

export async function getActivityPage(input: {
  userId: number;
  limit?: number;
  cursor?: string | null;
  kind?: ActivityKind;
}): Promise<ActivityPage> {
  const limit = Math.min(MAX_LIMIT, Math.max(1, input.limit ?? 20));
  const kind = input.kind ?? "all";
  const cursor = input.cursor ? decodeCursor(input.cursor) : null;
  if (input.cursor && !cursor) throw new ActivityQueryError("Invalid page");

  const take = limit + 1;
  const userSelect = { name: true, number: true } as const;
  const items: ActivityItem[] = [];

  if (kind === "all" || kind === "sent") {
    const sent = await db.p2pTransfer.findMany({
      where: {
        fromUserId: input.userId,
        ...(cursor ? p2pOlder(cursor) : {}),
      },
      orderBy: [{ timestamp: "desc" }, { id: "desc" }],
      take,
      include: { fromUser: { select: userSelect }, toUser: { select: userSelect } },
    });
    for (const transfer of sent) items.push(transferItem(transfer, input.userId));
  }

  if (kind === "all" || kind === "received") {
    const received = await db.p2pTransfer.findMany({
      where: {
        toUserId: input.userId,
        ...(cursor ? p2pOlder(cursor) : {}),
      },
      orderBy: [{ timestamp: "desc" }, { id: "desc" }],
      take,
      include: { fromUser: { select: userSelect }, toUser: { select: userSelect } },
    });
    for (const transfer of received) items.push(transferItem(transfer, input.userId));
  }

  if (kind === "all" || kind === "hold") {
    const holds = await db.balanceHold.findMany({
      where: {
        userId: input.userId,
        ...(cursor ? holdOlder(cursor) : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
    });
    for (const hold of holds) {
      const released = hold.status === "Released";
      items.push({
        id: `hold-${hold.id}`,
        kind: "hold",
        title: `Locked · ${hold.reason}`,
        subtitle: released ? "Released back to available balance" : "Set aside. This cannot be sent.",
        amount: hold.amount,
        direction: "hold",
        status: released ? "Released" : "Active",
        time: hold.createdAt.toISOString(),
        href: `/transactions/hold/${hold.id}`,
      });
    }
  }

  if (kind === "all" || kind === "deposit") {
    const deposits = await db.onRampTransaction.findMany({
      where: {
        userId: input.userId,
        ...(cursor ? onrampOlder(cursor) : {}),
      },
      orderBy: [{ startTime: "desc" }, { id: "desc" }],
      take,
    });
    for (const deposit of deposits) {
      items.push({
        id: `onramp-${deposit.id}`,
        kind: "deposit",
        title: `Added from ${deposit.provider}`,
        subtitle: "Bank transfer",
        amount: deposit.amount,
        direction: "credit",
        status: deposit.status,
        time: deposit.startTime.toISOString(),
        href: `/transactions/onramp/${deposit.id}`,
      });
    }
  }

  items.sort((a, b) => compareActivity(cursorOf(a), cursorOf(b)));
  const page = items.slice(0, limit);
  const last = page[page.length - 1];
  const nextCursor = items.length > limit && last ? encodeCursor(cursorOf(last)) : null;
  return { items: page, nextCursor };
}

export async function getActivity(userId: number, take = 40): Promise<ActivityItem[]> {
  const page = await getActivityPage({ userId, limit: take });
  return page.items;
}
