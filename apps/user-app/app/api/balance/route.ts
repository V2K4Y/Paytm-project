import db from "@repo/db/client";
import { apiError, apiOk } from "../../lib/api";
import { getUser } from "../../lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser();
  if (!user) return apiError("Please sign in again.", 401);

  const balance = await db.balance.findUnique({ where: { userId: Number(user.id) } });
  const amount = balance?.amount ?? 0;
  const locked = balance?.locked ?? 0;
  return apiOk({ amount, locked, total: amount + locked });
}
