import db from "@repo/db/client";
import type { ActivityItem } from "./activity-types";
import { formatPhone } from "./money";

function personLabel(name: string | null, number: string) {
  const trimmed = name?.trim();
  return trimmed || formatPhone(number);
}

export async function getActivity(userId: number, take = 40): Promise<ActivityItem[]> {
  const [transfers, deposits] = await Promise.all([
    db.p2pTransfer.findMany({
      where: { OR: [{ fromUserId: userId }, { toUserId: userId }] },
      orderBy: { timestamp: "desc" },
      take,
      include: {
        fromUser: { select: { name: true, number: true } },
        toUser: { select: { name: true, number: true } },
      },
    }),
    db.onRampTransaction.findMany({
      where: { userId },
      orderBy: { startTime: "desc" },
      take,
    }),
  ]);

  const items: ActivityItem[] = [];

  for (const transfer of transfers) {
    const outgoing = transfer.fromUserId === userId;
    const other = outgoing ? transfer.toUser : transfer.fromUser;
    const label = personLabel(other.name, other.number);
    items.push({
      id: `p2p-${transfer.id}`,
      kind: outgoing ? "sent" : "received",
      title: outgoing ? `Sent to ${label}` : `Received from ${label}`,
      subtitle: [formatPhone(other.number), transfer.note].filter(Boolean).join(" · "),
      amount: transfer.amount,
      direction: outgoing ? "debit" : "credit",
      status: "Success",
      time: transfer.timestamp.toISOString(),
    });
  }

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
    });
  }

  items.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
  return items.slice(0, take);
}
