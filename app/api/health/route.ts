import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { probeModels } from "@/lib/ai/gemini";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/health: checks configuration and database reachability (no secrets returned). */
export async function GET(req: Request) {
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
  const models = new URL(req.url).searchParams.has("ai") ? await probeModels().catch(() => ({ error: "probe failed" })) : undefined;
  return NextResponse.json({ env, database, models }, { headers: { "Cache-Control": "no-store" } });
}
