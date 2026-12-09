import { headers } from "next/headers";

export function clientKey() {
  try {
    const forwarded = headers().get("x-forwarded-for");
    return forwarded?.split(",")[0]?.trim() || "local";
  } catch {
    return "local";
  }
}
