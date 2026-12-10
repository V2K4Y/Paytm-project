"use server";

import { markNotificationsRead } from "../services/notifications";

export async function markRead(input: unknown) {
  return markNotificationsRead(input);
}
