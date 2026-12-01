import "server-only";
import { NextResponse } from "next/server";

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
}

export const jsonError = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });
