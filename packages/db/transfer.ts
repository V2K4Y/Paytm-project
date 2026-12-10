import crypto from "crypto";
import { formatPaise } from "./money";
import prisma from "./index";

export class TransferError extends Error {
  code:
    | "INSUFFICIENT_FUNDS"
    | "SELF_TRANSFER"
    | "RECIPIENT_NOT_FOUND"
    | "IDEMPOTENCY_CONFLICT"
    | "INVALID_IDEMPOTENCY_KEY";

  constructor(code: TransferError["code"]) {
    super(code);
    this.code = code;
  }
}

export type TransferResult = {
  id: number;
  amount: number;
  timestamp: Date;
  note: string | null;
  fromUserId: number;
  toUserId: number;
  replayed: boolean;
};

const KEY_PATTERN = /^[A-Za-z0-9_-]{8,80}$/;

function requestHash(input: { toUserId: number; amount: number; note: string | null }) {
  return crypto.createHash("sha256").update(`${input.toUserId}|${input.amount}|${input.note ?? ""}`).digest("hex");
}

type IdempotencyRow = { id: number; requestHash: string; transferId: number | null };

export async function transferFunds(input: {
  fromUserId: number;
  toUserId: number;
  amount: number;
  note?: string | null;
  idempotencyKey?: string | null;
}): Promise<TransferResult> {
  if (input.fromUserId === input.toUserId) throw new TransferError("SELF_TRANSFER");
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new TransferError("INSUFFICIENT_FUNDS");
  }

  const note = input.note?.trim() ? input.note.trim() : null;
  const key = input.idempotencyKey?.trim() || null;
  if (key && !KEY_PATTERN.test(key)) throw new TransferError("INVALID_IDEMPOTENCY_KEY");
  const hash = key ? requestHash({ toUserId: input.toUserId, amount: input.amount, note }) : null;

  return prisma.$transaction(
    async (tx) => {
      if (key && hash) {
        await tx.$executeRaw`
          INSERT INTO "IdempotencyKey" ("userId", "key", "requestHash", "createdAt")
          VALUES (${input.fromUserId}, ${key}, ${hash}, CURRENT_TIMESTAMP)
          ON CONFLICT ("userId", "key") DO NOTHING
        `;
        const rows = await tx.$queryRaw<IdempotencyRow[]>`
          SELECT "id", "requestHash", "transferId"
          FROM "IdempotencyKey"
          WHERE "userId" = ${input.fromUserId} AND "key" = ${key}
          FOR UPDATE
        `;
        const existing = rows[0];
        if (!existing) throw new TransferError("IDEMPOTENCY_CONFLICT");
        if (existing.requestHash !== hash) throw new TransferError("IDEMPOTENCY_CONFLICT");
        if (existing.transferId != null) {
          const prior = await tx.p2pTransfer.findUnique({ where: { id: Number(existing.transferId) } });
          if (prior) {
            return {
              id: prior.id,
              amount: prior.amount,
              timestamp: prior.timestamp,
              note: prior.note,
              fromUserId: prior.fromUserId,
              toUserId: prior.toUserId,
              replayed: true,
            };
          }
        }
      }

      const recipient = await tx.user.findUnique({
        where: { id: input.toUserId },
        select: { id: true },
      });
      if (!recipient) throw new TransferError("RECIPIENT_NOT_FOUND");

      // Lock balance rows in id order so two transfers cannot deadlock.
      // Read committed + these row locks is enough; we do not need serializable.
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

      const created = await tx.p2pTransfer.create({
        data: {
          amount: input.amount,
          timestamp: new Date(),
          fromUserId: input.fromUserId,
          toUserId: input.toUserId,
          note,
        },
      });

      if (key) {
        await tx.$executeRaw`
          UPDATE "IdempotencyKey"
          SET "transferId" = ${created.id}
          WHERE "userId" = ${input.fromUserId} AND "key" = ${key}
        `;
      }

      const sender = await tx.user.findUnique({
        where: { id: input.fromUserId },
        select: { name: true, number: true },
      });
      const senderLabel = sender?.name?.trim() || sender?.number || "Someone";
      await tx.notification.create({
        data: {
          userId: input.toUserId,
          title: "Money received",
          body: `${senderLabel} sent you ${formatPaise(input.amount)}.`,
          href: `/transactions/p2p/${created.id}`,
        },
      });

      await tx.outboxEvent.create({
        data: {
          type: "transfer.completed",
          payload: {
            transferId: created.id,
            fromUserId: input.fromUserId,
            toUserId: input.toUserId,
            amount: input.amount,
          },
        },
      });

      return {
        id: created.id,
        amount: created.amount,
        timestamp: created.timestamp,
        note: created.note,
        fromUserId: created.fromUserId,
        toUserId: created.toUserId,
        replayed: false,
      };
    },
    { maxWait: 5_000, timeout: 15_000 },
  );
}
