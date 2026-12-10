import crypto from "crypto";
import { revalidatePath } from "next/cache";
import db from "@repo/db/client";
import { SettlementError, settleOnRamp } from "@repo/db/settle";
import { TransferError, transferFunds } from "@repo/db/transfer";
import { log } from "@repo/platform/log";
import { inc, observe } from "@repo/platform/metrics";
import { rateLimit } from "@repo/platform/rate-limit";
import {
  firstFieldMessage,
  onRampSchema,
  rupeesToPaise,
  tokenSchema,
  transferSchema,
  zodFieldErrors,
} from "@repo/validators";
import { invalidateDisplayBalance, readDisplayBalance } from "../balance";
import type { ServiceResult } from "../result";
import { getUser } from "../session";

function refreshWallet() {
  revalidatePath("/dashboard");
  revalidatePath("/transfer");
  revalidatePath("/transactions");
  revalidatePath("/p2ptransfer");
  revalidatePath("/profile");
}

function invalidAmount<T>(fieldErrors?: Record<string, string>): ServiceResult<T> {
  return {
    success: false,
    message: "Enter an amount between ₹1 and ₹1,00,000",
    fieldErrors,
    status: 400,
  };
}

export async function sendMoney(input: unknown): Promise<
  ServiceResult<{
    id: number;
    amount: number;
    note: string | null;
    balance: number;
    recipient: { name: string | null; number: string };
  }>
> {
  const user = await getUser();
  if (!user) return { success: false, message: "Please sign in again.", status: 401 };

  const limit = await rateLimit(`p2p:${user.id}`, 8, 60 * 1000);
  if (!limit.ok) {
    return {
      success: false,
      message: "Too many transfers. Try again in a minute.",
      status: 429,
      retryAfter: limit.retryAfter,
    };
  }

  const parsed = transferSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = zodFieldErrors(parsed.error);
    return {
      success: false,
      message: firstFieldMessage(fieldErrors, "Check the transfer."),
      fieldErrors,
      status: 400,
    };
  }

  const amount = rupeesToPaise(parsed.data.amount);
  if (amount == null) return invalidAmount({ amount: "Enter an amount between ₹1 and ₹1,00,000" });

  const toUser = await db.user.findUnique({
    where: { number: parsed.data.to },
    select: { id: true, name: true, number: true },
  });
  if (!toUser) return { success: false, message: "No wallet found for that mobile number.", status: 404 };
  if (toUser.id === Number(user.id)) {
    return { success: false, message: "You cannot send money to yourself.", status: 400 };
  }

  const fromUserId = Number(user.id);
  const started = Date.now();
  try {
    const transfer = await transferFunds({
      fromUserId,
      toUserId: toUser.id,
      amount,
      note: parsed.data.note ?? "",
      idempotencyKey: parsed.data.idempotencyKey,
    });
    await invalidateDisplayBalance([fromUserId, toUser.id]);
    const balance = await readDisplayBalance(fromUserId);
    observe("transfer_duration_ms", Date.now() - started);
    inc("transfer", { result: transfer.replayed ? "replayed" : "ok" });
    log("info", "transfer completed", {
      transferId: transfer.id,
      fromUserId,
      toUserId: toUser.id,
      amount,
      replayed: transfer.replayed,
      durationMs: Date.now() - started,
    });
    refreshWallet();
    return {
      success: true,
      message: "Money sent.",
      data: {
        id: transfer.id,
        amount: transfer.amount,
        note: transfer.note,
        balance: balance.amount,
        recipient: { name: toUser.name, number: toUser.number },
      },
    };
  } catch (error) {
    if (error instanceof TransferError) {
      const insufficient = error.code === "INSUFFICIENT_FUNDS";
      const conflict = error.code === "IDEMPOTENCY_CONFLICT";
      const invalidKey = error.code === "INVALID_IDEMPOTENCY_KEY";
      inc("transfer", { result: error.code.toLowerCase() });
      const message = insufficient
        ? "Insufficient balance."
        : error.code === "SELF_TRANSFER"
          ? "You cannot send money to yourself."
          : conflict
            ? "This transfer was already submitted with different details."
            : invalidKey
              ? "Invalid idempotency key."
              : "No wallet found for that mobile number.";
      return { success: false, message, status: conflict ? 409 : 400 };
    }
    inc("transfer", { result: "error" });
    log("error", "transfer failed", { error: error instanceof Error ? error.message : "unknown" });
    return { success: false, message: "Transfer failed. Nothing was deducted.", status: 500 };
  }
}

export async function createOnRamp(input: unknown): Promise<
  ServiceResult<{ token: string; amount: number; provider: string }>
> {
  const user = await getUser();
  if (!user) return { success: false, message: "Please sign in again.", status: 401 };

  const limit = await rateLimit(`onramp:${user.id}`, 10, 60 * 1000);
  if (!limit.ok) {
    return { success: false, message: "Too many requests. Try again in a minute.", status: 429, retryAfter: limit.retryAfter };
  }

  const parsed = onRampSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = zodFieldErrors(parsed.error);
    return {
      success: false,
      message: firstFieldMessage(fieldErrors, "Check the amount."),
      fieldErrors,
      status: 400,
    };
  }

  const amount = rupeesToPaise(parsed.data.amount);
  if (amount == null) return invalidAmount({ amount: "Enter an amount between ₹1 and ₹1,00,000" });

  const token = crypto.randomBytes(16).toString("hex");
  await db.onRampTransaction.create({
    data: {
      userId: Number(user.id),
      amount,
      status: "Processing",
      startTime: new Date(),
      provider: parsed.data.provider,
      token,
    },
  });
  refreshWallet();
  return {
    success: true,
    message: "Confirm the payment with your bank.",
    data: { token, amount, provider: parsed.data.provider },
  };
}

export async function captureOnRamp(input: unknown): Promise<
  ServiceResult<{ balance: number; amount: number; status: "settled" | "already" }>
> {
  const user = await getUser();
  if (!user) return { success: false, message: "Please sign in again.", status: 401 };

  const limit = await rateLimit(`capture:${user.id}`, 15, 60 * 1000);
  if (!limit.ok) {
    return { success: false, message: "Too many requests. Try again in a minute.", status: 429, retryAfter: limit.retryAfter };
  }

  const parsed = tokenSchema.safeParse(input);
  if (!parsed.success) return { success: false, message: "Invalid payment.", status: 400 };

  const txn = await db.onRampTransaction.findUnique({ where: { token: parsed.data.token } });
  if (!txn || txn.userId !== Number(user.id)) {
    return { success: false, message: "We could not find that payment.", status: 404 };
  }

  try {
    const result = await settleOnRamp({ token: txn.token, userId: txn.userId, amount: txn.amount });
    await invalidateDisplayBalance([txn.userId]);
    const balance = await readDisplayBalance(txn.userId);
    inc("onramp", { result: result.status });
    log("info", "deposit captured", { userId: txn.userId, amount: txn.amount, status: result.status });
    refreshWallet();
    return {
      success: true,
      message: result.status === "already" ? "This payment was already added." : "Money added to your wallet.",
      data: { balance: balance.amount, amount: txn.amount, status: result.status },
    };
  } catch (error) {
    if (error instanceof SettlementError) {
      const status = error.code === "NOT_FOUND" ? 404 : 409;
      return { success: false, message: "This payment could not be completed.", status };
    }
    log("error", "deposit capture failed", { error: error instanceof Error ? error.message : "unknown" });
    return { success: false, message: "Could not add money. Nothing was changed.", status: 500 };
  }
}

export async function cancelOnRamp(input: unknown): Promise<ServiceResult> {
  const user = await getUser();
  if (!user) return { success: false, message: "Please sign in again.", status: 401 };

  const parsed = tokenSchema.safeParse(input);
  if (!parsed.success) return { success: false, message: "Invalid payment.", status: 400 };

  const updated = await db.onRampTransaction.updateMany({
    where: { token: parsed.data.token, userId: Number(user.id), status: "Processing" },
    data: { status: "Failure" },
  });
  if (updated.count !== 1) {
    return { success: false, message: "This payment can no longer be cancelled.", status: 409 };
  }
  refreshWallet();
  return { success: true, message: "Payment cancelled." };
}
