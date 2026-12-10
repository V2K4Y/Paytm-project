import { readDb } from "@repo/db/client";
import { rateLimit } from "@repo/platform/rate-limit";
import { searchSchema } from "@repo/validators";
import { apiError, apiOk } from "../../../lib/api";
import { getUser } from "../../../lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return apiError("Please sign in again.", 401);

  const limit = await rateLimit(`search:${user.id}`, 30, 60 * 1000);
  if (!limit.ok) {
    return apiError("Too many searches. Try again in a minute.", 429, undefined, {
      "Retry-After": String(limit.retryAfter),
    });
  }

  const query = new URL(request.url).searchParams.get("q") ?? "";
  const parsed = searchSchema.safeParse({ q: query });
  if (!parsed.success) return apiOk([]);

  const users = await readDb.user.findMany({
    where: {
      id: { not: Number(user.id) },
      OR: [
        { number: { contains: parsed.data.q } },
        { name: { contains: parsed.data.q, mode: "insensitive" } },
      ],
    },
    select: { id: true, name: true, number: true },
    take: 8,
    orderBy: { name: "asc" },
  });

  return apiOk(users);
}
