import prisma from "./index";

export class TransferError extends Error {
  code: "INSUFFICIENT_FUNDS" | "SELF_TRANSFER" | "RECIPIENT_NOT_FOUND";

  constructor(code: TransferError["code"]) {
    super(code);
    this.code = code;
  }
}

export async function transferFunds(input: {
  fromUserId: number;
  toUserId: number;
  amount: number;
  note?: string | null;
}) {
  if (input.fromUserId === input.toUserId) throw new TransferError("SELF_TRANSFER");
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new TransferError("INSUFFICIENT_FUNDS");
  }

  return prisma.$transaction(async (tx) => {
    const recipient = await tx.user.findUnique({
      where: { id: input.toUserId },
      select: { id: true },
    });
    if (!recipient) throw new TransferError("RECIPIENT_NOT_FOUND");

    // Lock balance rows in id order so two transfers cannot deadlock.
    const ids = [input.fromUserId, input.toUserId].sort((a, b) => a - b);
    for (const id of ids) {
      await tx.$queryRaw`SELECT "id" FROM "Balance" WHERE "userId" = ${id} FOR UPDATE`;
    }

    const debited = await tx.balance.updateMany({
      where: { userId: input.fromUserId, amount: { gte: input.amount } },
      data: { amount: { decrement: input.amount } },
    });
    if (debited.count !== 1) throw new TransferError("INSUFFICIENT_FUNDS");

    await tx.balance.upsert({
      where: { userId: input.toUserId },
      create: { userId: input.toUserId, amount: input.amount, locked: 0 },
      update: { amount: { increment: input.amount } },
    });

    const note = input.note?.trim() ? input.note.trim() : null;
    return tx.p2pTransfer.create({
      data: {
        amount: input.amount,
        timestamp: new Date(),
        fromUserId: input.fromUserId,
        toUserId: input.toUserId,
        note,
      },
    });
  });
}
