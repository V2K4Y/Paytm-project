import path from "path";
import dotenv from "dotenv";
import express from "express";
import prisma, { pingDatabase } from "@repo/db/client";
import { expireStaleOnRamps, processOutboxBatch, purgeIdempotencyKeys } from "@repo/db/outbox";
import { log } from "@repo/platform/log";
import { metricsAuthorized, renderMetrics } from "@repo/platform/metrics";
import { disconnectRedis, pingRedis } from "@repo/platform/redis";
import { serveUntilStopped } from "@repo/platform/shutdown";

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env"), override: true });
process.env.SERVICE_NAME ||= "worker";

const app = express();
app.disable("x-powered-by");

const started = Date.now();
let running = true;
let timer: NodeJS.Timeout | null = null;
let ticks = 0;

app.get("/health", async (_req, res) => {
  try {
    await pingDatabase();
  } catch (error) {
    log("error", "health database check failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    res.status(503).json({ success: false, message: "database unavailable" });
    return;
  }
  const redis = await pingRedis();
  res.json({
    success: true,
    message: "ok",
    data: {
      service: "worker",
      db: "up",
      redis,
      uptimeSeconds: Math.floor((Date.now() - started) / 1000),
    },
  });
});

app.get("/metrics", (req, res) => {
  if (!metricsAuthorized(req.header("authorization") ?? null)) {
    res.status(401).type("text/plain").send("unauthorized\n");
    return;
  }
  res.type("text/plain; version=0.0.4; charset=utf-8").send(renderMetrics());
});

async function loop() {
  if (!running) return;
  try {
    const handled = await processOutboxBatch(20);
    ticks += 1;
    if (ticks % 60 === 0) {
      const minutes = Number(process.env.ONRAMP_EXPIRE_MINUTES || 60);
      const hours = Number(process.env.IDEMPOTENCY_TTL_HOURS || 24);
      await expireStaleOnRamps(minutes);
      await purgeIdempotencyKeys(hours);
    }
    const delay = handled >= 20 ? 0 : Number(process.env.WORKER_POLL_MS || 500);
    timer = setTimeout(() => void loop(), delay);
  } catch (error) {
    log("error", "worker loop failed", { error: error instanceof Error ? error.message : "unknown" });
    timer = setTimeout(() => void loop(), 1000);
  }
}

const port = Number(process.env.WORKER_PORT || 3004);
const server = app.listen(port, () => {
  log("info", "worker listening", { port });
  void loop();
});

serveUntilStopped(server, async () => {
  running = false;
  if (timer) clearTimeout(timer);
  await prisma.$disconnect();
  await disconnectRedis();
});
