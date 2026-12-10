import crypto from "crypto";
import path from "path";
import dotenv from "dotenv";
import express from "express";
import prisma, { pingDatabase } from "@repo/db/client";
import { SettlementError, settleOnRamp } from "@repo/db/settle";
import { log } from "@repo/platform/log";
import { inc, metricsAuthorized, renderMetrics } from "@repo/platform/metrics";
import { disconnectRedis, pingRedis } from "@repo/platform/redis";
import { serveUntilStopped } from "@repo/platform/shutdown";
import { rateLimit } from "@repo/platform/rate-limit";
import { webhookSchema } from "@repo/validators";
import { balanceCacheKey, cacheDel } from "@repo/platform/cache";

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env"), override: true });
process.env.SERVICE_NAME ||= "bank-webhook";

const app = express();
app.disable("x-powered-by");
if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);

const allowedOrigins = (process.env.WEBHOOK_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const started = Date.now();

function requestId(header: string | undefined) {
  if (header && /^[A-Za-z0-9_-]{8,80}$/.test(header)) return header;
  return crypto.randomBytes(8).toString("hex");
}

app.use((req, res, next) => {
  const id = requestId(req.header("x-request-id"));
  res.setHeader("x-request-id", id);
  const origin = req.header("origin");
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-webhook-secret, x-request-id");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: "16kb" }));

function secretOk(header: string | undefined) {
  const expected = process.env.WEBHOOK_SECRET ?? "";
  if (expected.length < 8 || !header) return false;
  const left = Buffer.from(header);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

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
      service: process.env.SERVICE_NAME,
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

app.post("/hdfcWebhook", async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || "local";
  const limit = await rateLimit(`webhook:${ip}`, 60, 60_000);
  if (!limit.ok) {
    res.setHeader("Retry-After", String(limit.retryAfter));
    res.status(429).json({ success: false, message: "Too many requests." });
    return;
  }
  if (!secretOk(req.header("x-webhook-secret"))) {
    res.status(401).json({ success: false, message: "Unauthorized." });
    return;
  }

  const parsed = webhookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid payment payload." });
    return;
  }

  try {
    const result = await settleOnRamp({
      token: parsed.data.token,
      userId: Number(parsed.data.user_identifier),
      amount: Number(parsed.data.amount),
    });
    await cacheDel([balanceCacheKey(Number(parsed.data.user_identifier))]);
    inc("webhook_capture", { result: result.status });
    log("info", "webhook capture", {
      requestId: res.getHeader("x-request-id"),
      userId: Number(parsed.data.user_identifier),
      status: result.status,
    });
    res.json({
      success: true,
      message: result.status === "already" ? "Already captured" : "Captured",
    });
  } catch (error) {
    if (error instanceof SettlementError) {
      const status = error.code === "NOT_FOUND" ? 404 : 409;
      inc("webhook_capture", { result: error.code.toLowerCase() });
      res.status(status).json({ success: false, message: "Payment could not be captured." });
      return;
    }
    inc("webhook_capture", { result: "error" });
    log("error", "webhook failed", { error: error instanceof Error ? error.message : "unknown" });
    res.status(500).json({ success: false, message: "Error while processing webhook" });
  }
});

const port = Number(process.env.WEBHOOK_PORT || 3003);
const server = app.listen(port, () => {
  log("info", "bank webhook listening", { port });
});

serveUntilStopped(server, async () => {
  await prisma.$disconnect();
  await disconnectRedis();
});
