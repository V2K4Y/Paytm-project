import { jsonResult, readJson } from "../../lib/api";
import { sendMoney } from "../../lib/services/wallet";

export async function POST(request: Request) {
  const body = await readJson(request);
  const headerKey = request.headers.get("idempotency-key")?.trim();
  const input =
    body && typeof body === "object" && !Array.isArray(body)
      ? {
          ...body,
          idempotencyKey: headerKey || (body as { idempotencyKey?: unknown }).idempotencyKey,
        }
      : body;
  return jsonResult(await sendMoney(input));
}
