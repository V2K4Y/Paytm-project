import { pingDatabase } from "@repo/db/client";
import { log } from "@repo/platform/log";
import { pingRedis } from "@repo/platform/redis";
import { apiError, apiOk } from "../../lib/api";

export const dynamic = "force-dynamic";

const started = Date.now();

export async function GET() {
  try {
    await pingDatabase();
  } catch (error) {
    log("error", "health database check failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return apiError("database unavailable", 503);
  }
  const redis = await pingRedis();
  return apiOk(
    {
      service: process.env.SERVICE_NAME || "user-app",
      db: "up",
      redis,
      uptimeSeconds: Math.floor((Date.now() - started) / 1000),
    },
    "ok",
  );
}
