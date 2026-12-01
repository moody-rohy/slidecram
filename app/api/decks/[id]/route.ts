import { NextResponse } from "next/server";
import { getDeck } from "@/lib/db";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

/** GET: a deck as JSON (read-only, same data as the share page). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const deck = await getDeck(id).catch(() => null);
  return deck ? NextResponse.json({ deck }, { headers: { "Cache-Control": "no-store" } }) : jsonError(404, "not-found", "Deck not found.");
}
