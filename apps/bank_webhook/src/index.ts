import crypto from "crypto";
import path from "path";
import dotenv from "dotenv";
import express from "express";
import { webhookSchema } from "@repo/validators";
import { SettlementError, settleOnRamp } from "@repo/db/settle";
import { rateLimit } from "./rate-limit";

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env"), override: true });

const app = express();
app.disable("x-powered-by");

const allowedOrigins = (process.env.WEBHOOK_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.header("origin");
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-webhook-secret");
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

app.get("/health", (_req, res) => {
  res.json({ success: true, message: "ok" });
});

app.post("/hdfcWebhook", async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || "local";
  if (!rateLimit(`webhook:${ip}`, 60, 60_000).ok) {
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
    res.json({
      success: true,
      message: result.status === "already" ? "Already captured" : "Captured",
    });
  } catch (error) {
    if (error instanceof SettlementError) {
      const status = error.code === "NOT_FOUND" ? 404 : 409;
      res.status(status).json({ success: false, message: "Payment could not be captured." });
      return;
    }
    console.error(error);
    res.status(500).json({ success: false, message: "Error while processing webhook" });
  }
});

const port = Number(process.env.WEBHOOK_PORT || 3003);
app.listen(port, () => {
  console.log(`Bank webhook listening on ${port}`);
});
