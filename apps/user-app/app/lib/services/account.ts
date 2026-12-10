import bcrypt from "bcrypt";
import db from "@repo/db/client";
import { log } from "@repo/platform/log";
import { rateLimit } from "@repo/platform/rate-limit";
import {
  firstFieldMessage,
  passwordChangeSchema,
  profileSchema,
  signupSchema,
  zodFieldErrors,
} from "@repo/validators";
import { clientKey } from "../request";
import type { ServiceResult } from "../result";
import { getUser } from "../session";

function isUnique(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code: string }).code === "P2002";
}

function uniqueTarget(error: unknown) {
  if (typeof error !== "object" || error === null || !("meta" in error)) return "";
  const target = (error as { meta?: { target?: unknown } }).meta?.target;
  if (Array.isArray(target)) return target.join(" ");
  return typeof target === "string" ? target : "";
}

export async function signup(input: unknown): Promise<ServiceResult<{ phone: string }>> {
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = zodFieldErrors(parsed.error);
    return {
      success: false,
      message: firstFieldMessage(fieldErrors, "Check the form."),
      fieldErrors,
      status: 400,
    };
  }

  const ipLimit = await rateLimit(`signup:ip:${clientKey()}`, 10, 15 * 60 * 1000);
  const phoneLimit = await rateLimit(`signup:phone:${parsed.data.phone}`, 5, 15 * 60 * 1000);
  if (!ipLimit.ok || !phoneLimit.ok) {
    return {
      success: false,
      message: "Too many attempts. Try again in a few minutes.",
      status: 429,
      retryAfter: Math.max(ipLimit.retryAfter, phoneLimit.retryAfter),
    };
  }

  const password = await bcrypt.hash(parsed.data.password, 12);
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;

  try {
    await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: parsed.data.name,
          number: parsed.data.phone,
          email,
          password,
        },
      });
      await tx.balance.create({
        data: { userId: user.id, amount: 0, locked: 0 },
      });
    });
  } catch (error) {
    if (isUnique(error)) {
      if (uniqueTarget(error).includes("email")) {
        return {
          success: false,
          message: "An account with this email already exists.",
          fieldErrors: { email: "An account with this email already exists." },
          status: 409,
        };
      }
      return {
        success: false,
        message: "An account with this mobile number already exists.",
        fieldErrors: { phone: "An account with this mobile number already exists." },
        status: 409,
      };
    }
    log("error", "signup failed", { error: error instanceof Error ? error.message : "unknown" });
    return { success: false, message: "Could not create the account.", status: 500 };
  }

  return { success: true, message: "Account created.", data: { phone: parsed.data.phone } };
}

export async function updateProfile(
  input: unknown,
): Promise<ServiceResult<{ name: string; email: string | null }>> {
  const user = await getUser();
  if (!user) return { success: false, message: "Please sign in again.", status: 401 };

  const limit = await rateLimit(`profile:${user.id}`, 20, 10 * 60 * 1000);
  if (!limit.ok) {
    return {
      success: false,
      message: "Too many updates. Try again in a few minutes.",
      status: 429,
      retryAfter: limit.retryAfter,
    };
  }

  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = zodFieldErrors(parsed.error);
    return {
      success: false,
      message: firstFieldMessage(fieldErrors, "Check the form."),
      fieldErrors,
      status: 400,
    };
  }

  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  try {
    await db.user.update({
      where: { id: Number(user.id) },
      data: { name: parsed.data.name, email },
    });
  } catch (error) {
    if (isUnique(error)) {
      return {
        success: false,
        message: "An account with this email already exists.",
        fieldErrors: { email: "An account with this email already exists." },
        status: 409,
      };
    }
    log("error", "profile update failed", { error: error instanceof Error ? error.message : "unknown" });
    return { success: false, message: "Could not update your profile.", status: 500 };
  }

  return {
    success: true,
    message: "Profile updated.",
    data: { name: parsed.data.name, email },
  };
}

export async function changePassword(input: unknown): Promise<ServiceResult> {
  const user = await getUser();
  if (!user) return { success: false, message: "Please sign in again.", status: 401 };

  const limit = await rateLimit(`password:${user.id}`, 8, 15 * 60 * 1000);
  if (!limit.ok) {
    return {
      success: false,
      message: "Too many attempts. Try again in a few minutes.",
      status: 429,
      retryAfter: limit.retryAfter,
    };
  }

  const parsed = passwordChangeSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = zodFieldErrors(parsed.error);
    return {
      success: false,
      message: firstFieldMessage(fieldErrors, "Check the password form."),
      fieldErrors,
      status: 400,
    };
  }

  const existing = await db.user.findUnique({ where: { id: Number(user.id) } });
  if (!existing) return { success: false, message: "Account not found.", status: 404 };

  const currentOk = await bcrypt.compare(parsed.data.currentPassword, existing.password);
  if (!currentOk) {
    return {
      success: false,
      message: "Current password is incorrect.",
      fieldErrors: { currentPassword: "Current password is incorrect." },
      status: 400,
    };
  }

  const password = await bcrypt.hash(parsed.data.newPassword, 12);
  await db.user.update({
    where: { id: existing.id },
    data: { password },
  });

  return { success: true, message: "Password updated." };
}
