import { NextResponse } from "next/server";
import db from "@repo/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ success: true, message: "ok", data: { service: "merchant-app", db: "up" } });
  } catch {
    return NextResponse.json({ success: false, message: "database unavailable" }, { status: 503 });
  }
}
