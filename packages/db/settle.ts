import { formatPaise } from "./money";
import prisma from "./index";

export class SettlementError extends Error {
  code: "NOT_FOUND" | "INVALID_STATE" | "USER_MISMATCH" | "AMOUNT_MISMATCH";

  constructor(code: SettlementError["code"]) {
    super(code);
    this.code = code;
  }
}

export async function settleOnRamp(input: { token: string; userId: number; amount: number }) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "OnRampTransaction" WHERE "token" = ${input.token} FOR UPDATE`;
    const txn = await tx.onRampTransaction.findUnique({ where: { token: input.token } });
    if (!txn) throw new SettlementError("NOT_FOUND");
    if (txn.userId !== input.userId) throw new SettlementError("USER_MISMATCH");
    if (txn.amount !== input.amount) throw new SettlementError("AMOUNT_MISMATCH");
    if (txn.status === "Success") return { status: "already" as const };
    if (txn.status !== "Processing") throw new SettlementError("INVALID_STATE");

    const updated = await tx.onRampTransaction.updateMany({
      where: { id: txn.id, status: "Processing" },
      data: { status: "Success" },
    });
    if (updated.count !== 1) throw new SettlementError("INVALID_STATE");

    await tx.balance.upsert({
      where: { userId: txn.userId },
      create: { userId: txn.userId, amount: txn.amount, locked: 0 },
      update: { amount: { increment: txn.amount } },
    });

    await tx.notification.create({
      data: {
        userId: txn.userId,
        title: "Money added",
        body: `${formatPaise(txn.amount)} was added from ${txn.provider}.`,
        href: `/transactions/onramp/${txn.id}`,
      },
    });

    await tx.outboxEvent.create({
      data: {
        type: "onramp.settled",
        payload: { token: txn.token, userId: txn.userId, amount: txn.amount },
      },
    });

    return { status: "settled" as const, amount: txn.amount, userId: txn.userId };
  });
}
