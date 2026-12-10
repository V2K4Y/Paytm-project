import type { Redis } from "ioredis";
import { log } from "./log";

let client: Redis | null = null;
let opening: Promise<Redis | null> | null = null;
let lastErrorLog = 0;

export function redisConfigured() {
  return Boolean(process.env.REDIS_URL?.trim());
}

export async function ensureRedis(): Promise<Redis | null> {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (client?.status === "ready") return client;
  if (!opening) {
    opening = open(url).finally(() => {
      opening = null;
    });
  }
  return opening;
}

async function open(url: string): Promise<Redis | null> {
  if (!client || client.status === "end") {
    const { default: RedisClient } = await import("ioredis");
    client = new RedisClient(url, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 300,
      lazyConnect: true,
      retryStrategy(times) {
        return Math.min(times * 200, 2000);
      },
    });
    client.on("error", (error: Error) => {
      const now = Date.now();
      if (now - lastErrorLog < 10_000) return;
      lastErrorLog = now;
      log("warn", "redis error", { error: error.message });
    });
  }
  try {
    if (client.status === "wait") await client.connect();
    return client.status === "ready" ? client : null;
  } catch (error) {
    log("warn", "redis unavailable", { error: error instanceof Error ? error.message : "unknown" });
    return null;
  }
}

export async function disconnectRedis() {
  if (!client) return;
  const current = client;
  client = null;
  try {
    await current.quit();
  } catch {
    current.disconnect();
  }
}

export async function pingRedis(): Promise<"disabled" | "up" | "down"> {
  if (!redisConfigured()) return "disabled";
  const redis = await ensureRedis();
  if (!redis) return "down";
  try {
    const pong = await redis.ping();
    return pong === "PONG" ? "up" : "down";
  } catch {
    return "down";
  }
}
