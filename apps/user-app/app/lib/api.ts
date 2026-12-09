import { NextResponse } from "next/server";
import type { ServiceResult } from "./result";

export function apiOk<T>(data: T, message?: string, status = 200) {
  return NextResponse.json({ success: true, message, data }, { status });
}

export function apiError(message: string, status = 400, fieldErrors?: Record<string, string>) {
  return NextResponse.json({ success: false, message, fieldErrors }, { status });
}

export function jsonResult<T>(result: ServiceResult<T>) {
  if (result.success) return apiOk(result.data ?? null, result.message);
  return apiError(result.message, result.status ?? 400, result.fieldErrors);
}

export async function readJson(request: Request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
