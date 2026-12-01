import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/health: checks configuration and database reachability (no secrets returned). */
export async function GET() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const env = {
    gemini: Boolean(process.env.GEMINI_API_KEY),
    supabaseUrl: Boolean(process.env.SUPABASE_URL),
    supabaseKeyKind: key.startsWith("sb_secret_") ? "secret" : key.startsWith("sb_publishable_") ? "publishable (wrong key)" : key ? "legacy-jwt" : "missing",
  };
  let database = "ok";
  try {
    const { error } = await db().from("decks").select("id", { head: true, count: "exact" }).limit(1);
    if (error) database = `${error.code ?? ""} ${error.message}`.trim();
  } catch (err) {
    database = err instanceof Error ? err.message : "error";
  }
  return NextResponse.json({ env, database }, { headers: { "Cache-Control": "no-store" } });
}
