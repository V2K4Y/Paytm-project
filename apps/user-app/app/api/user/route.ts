import db from "@repo/db/client";
import { apiError, apiOk, jsonResult, readJson } from "../../lib/api";
import { updateProfile } from "../../lib/services/account";
import { getUser } from "../../lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser();
  if (!user) return apiError("Please sign in again.", 401);

  const profile = await db.user.findUnique({
    where: { id: Number(user.id) },
    select: { id: true, name: true, email: true, number: true, createdAt: true },
  });
  if (!profile) return apiError("Account not found.", 404);
  return apiOk(profile);
}

export async function PATCH(request: Request) {
  return jsonResult(await updateProfile(await readJson(request)));
}
