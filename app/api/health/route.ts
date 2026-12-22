import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { probeModels } from "@/lib/ai/gemini";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** True only when HEALTH_SECRET is set and the x-health-secret header matches it. */
function hasHealthSecret(req: Request): boolean {
  const secret = process.env.HEALTH_SECRET?.trim();
  const given = req.headers.get("x-health-secret");
  if (!secret || !given) return false;
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(given), hash(secret));
}

/**
 * GET /api/health: checks configuration and database reachability (no secrets returned).
 * Open to anyone, because the keep-alive workflow uses it. Adding ?ai also calls
 * every Gemini model, which spends quota, so that needs the x-health-secret header.
 */
export async function GET(req: Request) {
  const checkModels = new URL(req.url).searchParams.has("ai");
  if (checkModels && !hasHealthSecret(req)) return jsonError(401, "unauthorized", "Checking the AI models needs the x-health-secret header.");

  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").replace(/\s+/g, "");
  const env = {
    gemini: Boolean(process.env.GEMINI_API_KEY),
    supabaseUrl: Boolean(process.env.SUPABASE_URL),
    supabaseKeyKind: key.startsWith("sb_secret_") ? "secret" : key.startsWith("sb_publishable_") ? "publishable (wrong key)" : key ? "legacy-jwt" : "missing",
  };
  let database = "ok";
  try {
    const { error } = await db().from("decks").select("id", { head: true, count: "exact" }).limit(1);
    // Only report the error code, never the message: messages can echo request headers (i.e. keys).
    if (error) database = `error ${error.code ?? "unknown"}`;
  } catch {
    database = "error (see server logs)";
  }
  const models = checkModels ? await probeModels().catch(() => ({ error: "probe failed" })) : undefined;
  return NextResponse.json({ env, database, models }, { headers: { "Cache-Control": "no-store" } });
}
