import { inc } from "./metrics";
import { ensureRedis } from "./redis";

export const BALANCE_CACHE_TTL_SECONDS = 3;

export function balanceCacheKey(userId: number) {
  return `balance:${userId}`;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const redis = await ensureRedis();
  if (!redis) return null;
  try {
    const raw = await redis.get(`cache:${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    inc("cache_error", { op: "get" });
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number) {
  const redis = await ensureRedis();
  if (!redis) return;
  try {
    await redis.set(`cache:${key}`, JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    inc("cache_error", { op: "set" });
  }
}

export async function cacheDel(keys: string[]) {
  if (keys.length === 0) return;
  const redis = await ensureRedis();
  if (!redis) return;
  try {
    await redis.del(...keys.map((key) => `cache:${key}`));
  } catch {
    inc("cache_error", { op: "del" });
  }
}
