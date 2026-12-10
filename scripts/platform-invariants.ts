import { compareActivity, decodeCursor, encodeCursor, isOlderThan, type ActivityCursor } from "../apps/user-app/app/lib/activity-cursor";
import { cacheDel, cacheGet, cacheSet } from "../packages/platform/src/cache";
import { inc, observe, renderMetrics } from "../packages/platform/src/metrics";
import { rateLimit } from "../packages/platform/src/rate-limit";
import { disconnectRedis, pingRedis } from "../packages/platform/src/redis";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function cursor(t: number, s: ActivityCursor["s"], i: number): ActivityCursor {
  return { t, s, i };
}

async function testMemoryLimiter() {
  delete process.env.REDIS_URL;
  const key = `memory:${Date.now()}`;
  const first = await rateLimit(key, 2, 60_000);
  const second = await rateLimit(key, 2, 60_000);
  const third = await rateLimit(key, 2, 60_000);
  assert(first.ok && first.remaining === 1, "first memory token should pass");
  assert(second.ok && second.remaining === 0, "second memory token should pass");
  assert(!third.ok && third.retryAfter >= 1, "third memory token should be blocked");
}

async function testRedisLimiter() {
  process.env.REDIS_URL = process.env.REDIS_URL_TEST || "redis://127.0.0.1:6379";
  const status = await pingRedis();
  if (status !== "up") {
    console.log("redis rate limit skipped (redis is not running)");
    return;
  }
  const key = `redis:${Date.now()}:${Math.floor(Math.random() * 1_000_000)}`;
  const results = await Promise.all(Array.from({ length: 10 }, () => rateLimit(key, 5, 60_000)));
  const allowed = results.filter((result) => result.ok).length;
  assert(allowed === 5, `expected redis to allow 5 of 10, got ${allowed}`);
  await cacheSet("balance:1", { amount: 10, locked: 0, total: 10 }, 30);
  const cached = await cacheGet<{ amount: number }>("balance:1");
  assert(cached?.amount === 10, "cache did not return the balance");
  await cacheDel(["balance:1"]);
  assert((await cacheGet("balance:1")) === null, "cache delete did not remove the balance");
  console.log("redis rate limit and cache passed");
}

function testCursors() {
  const items = [
    cursor(2_000, "p2p", 2),
    cursor(2_000, "onramp", 9),
    cursor(2_000, "p2p", 1),
    cursor(1_000, "onramp", 1),
    cursor(3_000, "p2p", 1),
  ];
  const sorted = [...items].sort(compareActivity);
  assert(sorted[0]?.t === 3_000, "newest item should be first");
  assert(sorted[1]?.s === "p2p" && sorted[1]?.i === 2, "higher transfer id should lead the tie");
  assert(sorted[2]?.s === "p2p" && sorted[2]?.i === 1, "lower transfer id should follow");
  assert(sorted[3]?.s === "onramp", "a deposit at the same time should follow transfers");
  const encoded = encodeCursor(sorted[1]!);
  const decoded = decodeCursor(encoded);
  assert(decoded?.t === sorted[1]?.t && decoded?.i === sorted[1]?.i, "cursor did not round-trip");
  assert(decodeCursor("@@@") === null, "garbage cursor should be rejected");
  const older = items.filter((item) => sorted[1] && isOlderThan(item, sorted[1]));
  assert(older.length === 3, "items after the cursor were not marked older");
}

function testMetrics() {
  inc("transfer_test_total", { result: "ok" });
  observe("transfer_test_ms", 12);
  const text = renderMetrics();
  assert(text.includes("transfer_test_total"), "counter missing from metrics");
  assert(text.includes('transfer_test_ms_bucket{le="10"} 0'), "histogram bucket missing");
  assert(text.includes('transfer_test_ms_bucket{le="25"} 1'), "histogram did not count the sample");
  assert(text.includes("transfer_test_ms_count 1"), "histogram count missing");
}

async function main() {
  testCursors();
  testMetrics();
  await testMemoryLimiter();
  await testRedisLimiter();
  console.log("platform invariants passed");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectRedis();
  });
