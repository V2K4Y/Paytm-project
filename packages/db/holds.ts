import prisma from "./index";

export class HoldError extends Error {
  code: "INSUFFICIENT_FUNDS" | "NOT_FOUND" | "IDEMPOTENCY_CONFLICT" | "INVALID_IDEMPOTENCY_KEY" | "INVALID_REASON";

  constructor(code: HoldError["code"]) {
    super(code);
    this.code = code;
  }
}

const KEY_PATTERN = /^[A-Za-z0-9_-]{8,80}$/;

type HoldRow = {
  id: number;
  userId: number;
  amount: number;
  reason: string;
  status: "Active" | "Released";
};

function cleanReason(reason: string) {
  const trimmed = reason.trim();
  if (trimmed.length < 2 || trimmed.length > 80) throw new HoldError("INVALID_REASON");
  return trimmed;
}

export async function lockFunds(input: {
  userId: number;
  amount: number;
  reason: string;
  idempotencyKey?: string | null;
}) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new HoldError("INSUFFICIENT_FUNDS");
  const reason = cleanReason(input.reason);
  const key = input.idempotencyKey?.trim() || null;
  if (key && !KEY_PATTERN.test(key)) throw new HoldError("INVALID_IDEMPOTENCY_KEY");

  return prisma.$transaction(
    async (tx) => {
      if (key) {
        const inserted = await tx.$executeRaw`
          INSERT INTO "BalanceHold" ("userId", "amount", "reason", "status", "idempotencyKey", "createdAt")
          VALUES (${input.userId}, ${input.amount}, ${reason}, 'Active'::"HoldStatus", ${key}, CURRENT_TIMESTAMP)
          ON CONFLICT ("userId", "idempotencyKey") DO NOTHING
        `;
        if (inserted === 0) {
          const rows = await tx.$queryRaw<HoldRow[]>`
            SELECT "id", "userId", "amount", "reason", "status"
            FROM "BalanceHold"
            WHERE "userId" = ${input.userId} AND "idempotencyKey" = ${key}
            FOR UPDATE
          `;
          const existing = rows[0];
          if (!existing) throw new HoldError("IDEMPOTENCY_CONFLICT");
          if (Number(existing.amount) !== input.amount || existing.reason !== reason) {
            throw new HoldError("IDEMPOTENCY_CONFLICT");
          }
          return {
            id: Number(existing.id),
            amount: Number(existing.amount),
            reason: existing.reason,
            replayed: true,
          };
        }
      }

      await tx.$queryRaw`SELECT "id" FROM "Balance" WHERE "userId" = ${input.userId} FOR UPDATE`;
      const moved = await tx.balance.updateMany({
        where: { userId: input.userId, amount: { gte: input.amount } },
        data: { amount: { decrement: input.amount }, locked: { increment: input.amount } },
      });
      if (moved.count !== 1) throw new HoldError("INSUFFICIENT_FUNDS");

      let holdId: number;
      if (key) {
        const rows = await tx.$queryRaw<Array<{ id: number }>>`
          SELECT "id" FROM "BalanceHold"
          WHERE "userId" = ${input.userId} AND "idempotencyKey" = ${key}
        `;
        const row = rows[0];
        if (!row) throw new HoldError("IDEMPOTENCY_CONFLICT");
        holdId = Number(row.id);
      } else {
        const created = await tx.balanceHold.create({
          data: { userId: input.userId, amount: input.amount, reason, status: "Active" },
        });
        holdId = created.id;
      }

      await tx.outboxEvent.create({
        data: {
          type: "hold.updated",
          payload: { userId: input.userId, holdId, amount: input.amount },
        },
      });

      return { id: holdId, amount: input.amount, reason, replayed: false };
    },
    { maxWait: 5_000, timeout: 15_000 },
  );
}

export async function releaseHold(input: { userId: number; holdId: number }) {
  if (!Number.isInteger(input.holdId) || input.holdId <= 0) throw new HoldError("NOT_FOUND");

  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<HoldRow[]>`
      SELECT "id", "userId", "amount", "reason", "status"
      FROM "BalanceHold"
      WHERE "id" = ${input.holdId}
      FOR UPDATE
    `;
    const hold = rows[0];
    if (!hold || Number(hold.userId) !== input.userId) throw new HoldError("NOT_FOUND");
    const amount = Number(hold.amount);
    if (hold.status === "Released") {
      return { id: Number(hold.id), amount, reason: hold.reason, status: "already" as const };
    }

    await tx.$queryRaw`SELECT "id" FROM "Balance" WHERE "userId" = ${input.userId} FOR UPDATE`;
    const moved = await tx.balance.updateMany({
      where: { userId: input.userId, locked: { gte: amount } },
      data: { locked: { decrement: amount }, amount: { increment: amount } },
    });
    if (moved.count !== 1) throw new HoldError("INSUFFICIENT_FUNDS");

    await tx.balanceHold.update({
      where: { id: Number(hold.id) },
      data: { status: "Released", releasedAt: new Date() },
    });
    await tx.outboxEvent.create({
      data: {
        type: "hold.updated",
        payload: { userId: input.userId, holdId: Number(hold.id), amount },
      },
    });

    return { id: Number(hold.id), amount, reason: hold.reason, status: "released" as const };
  });
}
