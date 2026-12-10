import { balanceCacheKey, cacheDel } from "@repo/platform/cache";
import { log } from "@repo/platform/log";
import { inc } from "@repo/platform/metrics";
import prisma from "./index";

type Row = { id: number; type: string; payload: unknown; attempts: number };

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try {
      return asRecord(JSON.parse(value));
    } catch {
      return null;
    }
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function integer(value: unknown) {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return null;
}

async function applyEvent(row: { id: number; type: string; payload: unknown }) {
  const payload = asRecord(row.payload);
  if (row.type === "transfer.completed" && payload) {
    const fromUserId = integer(payload.fromUserId);
    const toUserId = integer(payload.toUserId);
    if (fromUserId == null || toUserId == null) throw new Error("bad transfer payload");
    await cacheDel([balanceCacheKey(fromUserId), balanceCacheKey(toUserId)]);
    inc("outbox_events", { type: "transfer.completed", result: "ok" });
    log("info", "transfer side effects applied", { transferId: payload.transferId, fromUserId, toUserId });
    return;
  }
  if (row.type === "hold.updated" && payload) {
    const userId = integer(payload.userId);
    if (userId == null) throw new Error("bad hold payload");
    await cacheDel([balanceCacheKey(userId)]);
    inc("outbox_events", { type: "hold.updated", result: "ok" });
    log("info", "hold side effects applied", { userId, holdId: payload.holdId });
    return;
  }
  if (row.type === "onramp.settled" && payload) {
    const userId = integer(payload.userId);
    if (userId == null) throw new Error("bad deposit payload");
    await cacheDel([balanceCacheKey(userId)]);
    inc("outbox_events", { type: "onramp.settled", result: "ok" });
    log("info", "deposit side effects applied", { userId });
    return;
  }
  inc("outbox_events", { type: row.type || "unknown", result: "dropped" });
  log("warn", "dropping unknown outbox event", { id: row.id, type: row.type });
}

export async function processOutboxBatch(limit = 20) {
  let handled = 0;
  for (let n = 0; n < limit; n += 1) {
    const did = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Row[]>`
        SELECT "id", "type", "payload", "attempts"
        FROM "OutboxEvent"
        WHERE "processedAt" IS NULL
          AND "availableAt" <= CURRENT_TIMESTAMP
          AND "attempts" < 8
        ORDER BY "id"
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      `;
      const row = rows[0];
      if (!row) return false;
      const id = Number(row.id);
      const attempts = Number(row.attempts);
      try {
        await applyEvent({ id, type: row.type, payload: row.payload });
        await tx.outboxEvent.update({
          where: { id },
          data: { processedAt: new Date(), attempts: { increment: 1 } },
        });
      } catch (error) {
        const nextAttempts = attempts + 1;
        const delayMs = Math.min(60_000, 500 * 2 ** nextAttempts);
        await tx.outboxEvent.update({
          where: { id },
          data: { attempts: nextAttempts, availableAt: new Date(Date.now() + delayMs) },
        });
        inc("outbox_events", { type: row.type, result: "retry" });
        log("error", "outbox event failed", {
          id,
          type: row.type,
          attempts: nextAttempts,
          error: error instanceof Error ? error.message : "unknown",
        });
      }
      return true;
    });
    if (!did) break;
    handled += 1;
  }
  return handled;
}

export async function expireStaleOnRamps(olderThanMinutes: number) {
  const minutes = Number.isFinite(olderThanMinutes) && olderThanMinutes > 0 ? olderThanMinutes : 60;
  const cutoff = new Date(Date.now() - minutes * 60 * 1000);
  const result = await prisma.onRampTransaction.updateMany({
    where: { status: "Processing", startTime: { lt: cutoff } },
    data: { status: "Failure" },
  });
  if (result.count > 0) {
    inc("onramp_expired", {}, result.count);
    log("info", "expired stale deposits", { count: result.count });
  }
  return result.count;
}

export async function purgeIdempotencyKeys(olderThanHours: number) {
  const hours = Number.isFinite(olderThanHours) && olderThanHours > 0 ? olderThanHours : 24;
  const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
  const result = await prisma.idempotencyKey.deleteMany({ where: { createdAt: { lt: cutoff } } });
  if (result.count > 0) log("info", "purged idempotency keys", { count: result.count });
  return result.count;
}
