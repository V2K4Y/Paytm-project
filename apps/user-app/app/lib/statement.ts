import db from "@repo/db/client";

export type StatementLine = {
  id: string;
  href: string;
  title: string;
  time: string;
  amount: number;
  direction: "credit" | "debit";
};

export type Statement = {
  month: string;
  label: string;
  opening: number;
  credits: number;
  debits: number;
  closing: number;
  lines: StatementLine[];
  truncated: boolean;
};

const LINE_CAP = 100;

export function currentMonthKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).format(now);
  return parts.slice(0, 7);
}

export function parseMonth(value: string | undefined, now = new Date()) {
  const fallback = currentMonthKey(now);
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return fallback;
  const month = Number(value.slice(5, 7));
  const year = Number(value.slice(0, 4));
  if (month < 1 || month > 12 || year < 2000 || year > 2100) return fallback;
  return value;
}

function monthBounds(month: string) {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7));
  const start = new Date(`${month}-01T00:00:00+05:30`);
  const nextMonth = index === 12 ? `${year + 1}-01` : `${year}-${String(index + 1).padStart(2, "0")}`;
  const end = new Date(`${nextMonth}-01T00:00:00+05:30`);
  return { start, end };
}

function monthLabel(month: string) {
  const [year, index] = month.split("-");
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(
    new Date(Date.UTC(Number(year), Number(index) - 1, 1)),
  );
}

export async function getStatement(userId: number, monthInput?: string): Promise<Statement> {
  const month = parseMonth(monthInput);
  const { start, end } = monthBounds(month);
  const inMonthSent = { fromUserId: userId, timestamp: { gte: start, lt: end } };
  const inMonthReceived = { toUserId: userId, timestamp: { gte: start, lt: end } };
  const inMonthDeposits = { userId, status: "Success" as const, startTime: { gte: start, lt: end } };
  const [balance, sent, received, deposits, sentSum, receivedSum, depositSum, sentAfter, receivedAfter, depositsAfter] =
    await Promise.all([
      db.balance.findUnique({ where: { userId } }),
      db.p2pTransfer.findMany({
        where: inMonthSent,
        orderBy: { timestamp: "desc" },
        take: LINE_CAP + 1,
        include: { toUser: { select: { name: true, number: true } } },
      }),
      db.p2pTransfer.findMany({
        where: inMonthReceived,
        orderBy: { timestamp: "desc" },
        take: LINE_CAP + 1,
        include: { fromUser: { select: { name: true, number: true } } },
      }),
      db.onRampTransaction.findMany({
        where: inMonthDeposits,
        orderBy: { startTime: "desc" },
        take: LINE_CAP + 1,
      }),
      db.p2pTransfer.aggregate({ where: inMonthSent, _sum: { amount: true } }),
      db.p2pTransfer.aggregate({ where: inMonthReceived, _sum: { amount: true } }),
      db.onRampTransaction.aggregate({ where: inMonthDeposits, _sum: { amount: true } }),
      db.p2pTransfer.aggregate({ where: { fromUserId: userId, timestamp: { gte: end } }, _sum: { amount: true } }),
      db.p2pTransfer.aggregate({ where: { toUserId: userId, timestamp: { gte: end } }, _sum: { amount: true } }),
      db.onRampTransaction.aggregate({
        where: { userId, status: "Success", startTime: { gte: end } },
        _sum: { amount: true },
      }),
    ]);

  const lines: StatementLine[] = [];
  for (const transfer of sent) {
    const who = transfer.toUser.name?.trim() || transfer.toUser.number;
    lines.push({
      id: `p2p-${transfer.id}`,
      href: `/transactions/p2p/${transfer.id}`,
      title: `Sent to ${who}`,
      time: transfer.timestamp.toISOString(),
      amount: transfer.amount,
      direction: "debit",
    });
  }
  for (const transfer of received) {
    const who = transfer.fromUser.name?.trim() || transfer.fromUser.number;
    lines.push({
      id: `p2p-${transfer.id}`,
      href: `/transactions/p2p/${transfer.id}`,
      title: `Received from ${who}`,
      time: transfer.timestamp.toISOString(),
      amount: transfer.amount,
      direction: "credit",
    });
  }
  for (const deposit of deposits) {
    lines.push({
      id: `onramp-${deposit.id}`,
      href: `/transactions/onramp/${deposit.id}`,
      title: `Added from ${deposit.provider}`,
      time: deposit.startTime.toISOString(),
      amount: deposit.amount,
      direction: "credit",
    });
  }
  lines.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
  const truncated = lines.length > LINE_CAP;
  const visible = lines.slice(0, LINE_CAP);

  const credits = (receivedSum._sum.amount ?? 0) + (depositSum._sum.amount ?? 0);
  const debits = sentSum._sum.amount ?? 0;
  const current = (balance?.amount ?? 0) + (balance?.locked ?? 0);
  const afterCredits = (receivedAfter._sum.amount ?? 0) + (depositsAfter._sum.amount ?? 0);
  const afterDebits = sentAfter._sum.amount ?? 0;
  const closing = current - afterCredits + afterDebits;
  const opening = closing - credits + debits;

  return { month, label: monthLabel(month), opening, credits, debits, closing, lines: visible, truncated };
}
