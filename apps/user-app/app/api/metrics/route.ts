import { metricsAuthorized, renderMetrics } from "@repo/platform/metrics";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  if (!metricsAuthorized(request.headers.get("authorization"))) {
    return new Response("unauthorized\n", { status: 401, headers: { "content-type": "text/plain" } });
  }
  return new Response(renderMetrics(), {
    status: 200,
    headers: { "content-type": "text/plain; version=0.0.4; charset=utf-8" },
  });
}
