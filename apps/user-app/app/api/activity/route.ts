import { rateLimit } from "@repo/platform/rate-limit";
import { ActivityQueryError, getActivityPage, type ActivityKind } from "../../lib/activity";
import { apiError, apiOk } from "../../lib/api";
import { getUser } from "../../lib/session";

export const dynamic = "force-dynamic";

const kinds = new Set<ActivityKind>(["all", "sent", "received", "deposit", "hold"]);

export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return apiError("Please sign in again.", 401);

  const limitResult = await rateLimit(`activity:${user.id}`, 60, 60 * 1000);
  if (!limitResult.ok) {
    return apiError("Too many requests. Try again in a minute.", 429, undefined, {
      "Retry-After": String(limitResult.retryAfter),
    });
  }

  const url = new URL(request.url);
  const kindParam = url.searchParams.get("kind") ?? "all";
  if (!kinds.has(kindParam as ActivityKind)) return apiError("Unknown filter.", 400);
  const limit = Number(url.searchParams.get("limit") ?? "20");
  const cursor = url.searchParams.get("cursor");

  try {
    const page = await getActivityPage({
      userId: Number(user.id),
      limit: Number.isFinite(limit) ? limit : 20,
      cursor,
      kind: kindParam as ActivityKind,
    });
    return apiOk(page);
  } catch (error) {
    if (error instanceof ActivityQueryError) return apiError("Invalid page.", 400);
    throw error;
  }
}
