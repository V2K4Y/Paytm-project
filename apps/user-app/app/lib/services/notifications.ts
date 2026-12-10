import { revalidatePath } from "next/cache";
import db from "@repo/db/client";
import { rateLimit } from "@repo/platform/rate-limit";
import type { ServiceResult } from "../result";
import { getUser } from "../session";

export async function markNotificationsRead(input: unknown): Promise<ServiceResult<{ updated: number }>> {
  const user = await getUser();
  if (!user) return { success: false, message: "Please sign in again.", status: 401 };

  const limit = await rateLimit(`notify-read:${user.id}`, 30, 60 * 1000);
  if (!limit.ok) {
    return { success: false, message: "Too many requests. Try again in a minute.", status: 429, retryAfter: limit.retryAfter };
  }

  const id = typeof input === "object" && input && "id" in input ? Number((input as { id: unknown }).id) : null;
  const userId = Number(user.id);
  const updated = await db.notification.updateMany({
    where: {
      userId,
      readAt: null,
      ...(id != null && Number.isInteger(id) && id > 0 ? { id } : {}),
    },
    data: { readAt: new Date() },
  });
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  return { success: true, message: "Marked as read.", data: { updated: updated.count } };
}
