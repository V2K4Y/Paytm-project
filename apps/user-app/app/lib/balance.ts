import db from "@repo/db/client";
import { BALANCE_CACHE_TTL_SECONDS, balanceCacheKey, cacheDel, cacheGet, cacheSet } from "@repo/platform/cache";
import { inc } from "@repo/platform/metrics";

export type WalletBalance = { amount: number; locked: number; total: number };

function isBalance(value: WalletBalance | null): value is WalletBalance {
  return !!value && typeof value.amount === "number" && typeof value.locked === "number" && typeof value.total === "number";
}

export async function readDisplayBalance(userId: number): Promise<WalletBalance> {
  const key = balanceCacheKey(userId);
  const cached = await cacheGet<WalletBalance>(key);
  if (isBalance(cached)) {
    inc("cache", { resource: "balance", result: "hit" });
    return cached;
  }
  inc("cache", { resource: "balance", result: "miss" });
  const balance = await db.balance.findUnique({ where: { userId } });
  const amount = balance?.amount ?? 0;
  const locked = balance?.locked ?? 0;
  const value = { amount, locked, total: amount + locked };
  await cacheSet(key, value, BALANCE_CACHE_TTL_SECONDS);
  return value;
}

export async function invalidateDisplayBalance(userIds: number[]) {
  await cacheDel(userIds.map((userId) => balanceCacheKey(userId)));
}
