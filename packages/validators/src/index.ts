import { z } from "zod";
import { MAX_PAISE, MIN_PAISE, rupeesToPaise } from "./money";

export { MAX_PAISE, MIN_PAISE, rupeesToPaise };

export const BANKS = ["HDFC Bank", "Axis Bank", "State Bank of India", "ICICI Bank"] as const;

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number");

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

export const nameSchema = z
  .string()
  .trim()
  .min(2, "Enter your name")
  .max(50, "Name is too long")
  .regex(/^[A-Za-z][A-Za-z .'-]*$/, "Use letters, spaces, apostrophes, or hyphens");

export const optionalEmail = z
  .string()
  .trim()
  .max(120, "Email is too long")
  .refine((value) => value === "" || z.string().email().safeParse(value).success, "Enter a valid email");

export const signupSchema = z
  .object({
    name: nameSchema,
    phone: phoneSchema,
    email: optionalEmail,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const signinSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, "Enter your password").max(72),
});

const amountField = z.string().trim();

function checkAmount(amount: string, ctx: z.RefinementCtx) {
  const paise = rupeesToPaise(amount);
  if (paise == null || paise < MIN_PAISE || paise > MAX_PAISE) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["amount"],
      message: "Enter an amount between ₹1 and ₹1,00,000",
    });
  }
}

export const transferSchema = z
  .object({
    to: phoneSchema,
    amount: amountField,
    note: z.string().trim().max(80, "Note must be 80 characters or fewer").optional().or(z.literal("")),
    idempotencyKey: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{8,80}$/, "Invalid idempotency key")
      .optional(),
  })
  .superRefine((value, ctx) => {
    checkAmount(value.amount, ctx);
  });

export const holdSchema = z
  .object({
    amount: amountField,
    reason: z.string().trim().min(2, "Add a short reason").max(80, "Reason is too long"),
    idempotencyKey: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{8,80}$/, "Invalid idempotency key")
      .optional(),
  })
  .superRefine((value, ctx) => {
    checkAmount(value.amount, ctx);
  });

export const onRampSchema = z
  .object({
    amount: amountField,
    provider: z.enum(BANKS, { errorMap: () => ({ message: "Choose a bank" }) }),
  })
  .superRefine((value, ctx) => {
    checkAmount(value.amount, ctx);
  });

export const profileSchema = z.object({
  name: nameSchema,
  email: optionalEmail,
});

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(72),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    path: ["newPassword"],
    message: "Choose a different password",
  });

export const webhookSchema = z.object({
  token: z.string().trim().min(16, "Invalid token").max(64),
  user_identifier: z.string().trim().regex(/^\d{1,9}$/, "Invalid user"),
  amount: z.string().trim().regex(/^\d{1,8}$/, "Invalid amount"),
});

export const searchSchema = z.object({
  q: z.string().trim().min(2, "Type at least 2 characters").max(40, "Search is too long"),
});

export const tokenSchema = z.object({
  token: z.string().trim().min(16).max(200),
});

export function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && fieldErrors[key] === undefined) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

export function firstFieldMessage(fieldErrors: Record<string, string>, fallback: string) {
  const message = Object.values(fieldErrors)[0];
  return message ?? fallback;
}
