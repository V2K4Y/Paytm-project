import { inc } from "./metrics";
import { log } from "./log";
import { ensureRedis, redisConfigured } from "./redis";

export type RateLimitResult = { ok: boolean; remaining: number; retryAfter: number };

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

// Fixed window: a burst at the boundary can be twice the limit. That matches
// the previous in-process limiter and stays a single Redis round trip.
const SCRIPT = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("PTTL", KEYS[1])
if ttl < 0 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {current, ttl}
`;

function memoryRateLimit(key: string, limit: number, windowMs: number, now: number): RateLimitResult {
  if (buckets.size > 5000) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(bucketKey);
    }
  }
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfter: 0 };
  }
  if (existing.count >= limit) {
    return { ok: false, remaining: 0, retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
  }
  existing.count += 1;
  return { ok: true, remaining: limit - existing.count, retryAfter: 0 };
}

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  if (redisConfigured()) {
    const redis = await ensureRedis();
    if (redis) {
      try {
        const raw = (await redis.eval(SCRIPT, 1, `rl:${key}`, String(windowMs))) as [number, number];
        const current = Number(raw[0]);
        const ttl = Number(raw[1]);
        const ok = current <= limit;
        if (!ok) inc("rate_limit", { result: "blocked", backend: "redis" });
        return {
          ok,
          remaining: Math.max(0, limit - current),
          retryAfter: ok ? 0 : Math.max(1, Math.ceil(ttl / 1000)),
        };
      } catch (error) {
        log("warn", "redis rate limit failed, using process memory", {
          error: error instanceof Error ? error.message : "unknown",
        });
      }
    }
  }
  const result = memoryRateLimit(key, limit, windowMs, Date.now());
  if (!result.ok) inc("rate_limit", { result: "blocked", backend: "memory" });
  return result;
}
