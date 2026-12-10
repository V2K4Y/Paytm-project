import { apiError, apiOk } from "../../lib/api";
import { readDisplayBalance } from "../../lib/balance";
import { getUser } from "../../lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser();
  if (!user) return apiError("Please sign in again.", 401);

  return apiOk(await readDisplayBalance(Number(user.id)));
}
