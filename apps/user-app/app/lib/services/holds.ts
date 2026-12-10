import { revalidatePath } from "next/cache";
import { HoldError, lockFunds, releaseHold } from "@repo/db/holds";
import { log } from "@repo/platform/log";
import { inc } from "@repo/platform/metrics";
import { rateLimit } from "@repo/platform/rate-limit";
import { firstFieldMessage, holdSchema, rupeesToPaise, zodFieldErrors } from "@repo/validators";
import { invalidateDisplayBalance, readDisplayBalance } from "../balance";
import type { ServiceResult } from "../result";
import { getUser } from "../session";

function refreshWallet() {
  revalidatePath("/dashboard");
  revalidatePath("/holds");
  revalidatePath("/transfer");
  revalidatePath("/transactions");
  revalidatePath("/p2ptransfer");
}

export async function createHold(input: unknown): Promise<
  ServiceResult<{ id: number; amount: number; reason: string; balance: number; locked: number; replayed: boolean }>
> {
  const user = await getUser();
  if (!user) return { success: false, message: "Please sign in again.", status: 401 };

  const limit = await rateLimit(`hold:${user.id}`, 10, 60 * 1000);
  if (!limit.ok) {
    return { success: false, message: "Too many requests. Try again in a minute.", status: 429, retryAfter: limit.retryAfter };
  }

  const parsed = holdSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = zodFieldErrors(parsed.error);
    return {
      success: false,
      message: firstFieldMessage(fieldErrors, "Check the amount and reason."),
      fieldErrors,
      status: 400,
    };
  }

  const amount = rupeesToPaise(parsed.data.amount);
  if (amount == null) {
    return {
      success: false,
      message: "Enter an amount between ₹1 and ₹1,00,000",
      fieldErrors: { amount: "Enter an amount between ₹1 and ₹1,00,000" },
      status: 400,
    };
  }

  const userId = Number(user.id);
  try {
    const hold = await lockFunds({
      userId,
      amount,
      reason: parsed.data.reason,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    await invalidateDisplayBalance([userId]);
    const balance = await readDisplayBalance(userId);
    inc("hold", { result: hold.replayed ? "replayed" : "locked" });
    log("info", "balance locked", { userId, holdId: hold.id, amount, replayed: hold.replayed });
    refreshWallet();
    return {
      success: true,
      message: hold.replayed ? "This amount was already locked." : "Money locked.",
      data: {
        id: hold.id,
        amount: hold.amount,
        reason: hold.reason,
        balance: balance.amount,
        locked: balance.locked,
        replayed: hold.replayed,
      },
    };
  } catch (error) {
    if (error instanceof HoldError) {
      const conflict = error.code === "IDEMPOTENCY_CONFLICT";
      const message =
        error.code === "INSUFFICIENT_FUNDS"
          ? "That amount is more than your available balance."
          : error.code === "INVALID_REASON"
            ? "Add a short reason."
            : conflict
              ? "This lock was already submitted with different details."
              : "Could not lock that money.";
      return { success: false, message, status: conflict ? 409 : 400 };
    }
    log("error", "lock failed", { error: error instanceof Error ? error.message : "unknown" });
    return { success: false, message: "Could not lock that money. Nothing was changed.", status: 500 };
  }
}

export async function releaseUserHold(input: unknown): Promise<ServiceResult<{ balance: number; locked: number }>> {
  const user = await getUser();
  if (!user) return { success: false, message: "Please sign in again.", status: 401 };

  const limit = await rateLimit(`release:${user.id}`, 20, 60 * 1000);
  if (!limit.ok) {
    return { success: false, message: "Too many requests. Try again in a minute.", status: 429, retryAfter: limit.retryAfter };
  }

  const id = typeof input === "object" && input && "id" in input ? Number((input as { id: unknown }).id) : NaN;
  if (!Number.isInteger(id) || id <= 0) return { success: false, message: "That lock could not be found.", status: 404 };

  const userId = Number(user.id);
  try {
    const result = await releaseHold({ userId, holdId: id });
    await invalidateDisplayBalance([userId]);
    const balance = await readDisplayBalance(userId);
    inc("hold", { result: result.status });
    log("info", "balance released", { userId, holdId: id, status: result.status });
    refreshWallet();
    revalidatePath(`/transactions/hold/${id}`);
    return {
      success: true,
      message: result.status === "already" ? "This money was already released." : "Money released.",
      data: { balance: balance.amount, locked: balance.locked },
    };
  } catch (error) {
    if (error instanceof HoldError) {
      return { success: false, message: "That lock could not be found.", status: 404 };
    }
    log("error", "release failed", { error: error instanceof Error ? error.message : "unknown" });
    return { success: false, message: "Could not release that money. Nothing was changed.", status: 500 };
  }
}
