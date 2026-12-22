import { NextResponse } from "next/server";
import { touchDeck } from "@/lib/db";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

/**
 * POST: the deck was opened in a browser, so keep it alive (see lib/deckExpiry.ts).
 * Called from client code rather than page rendering, so link-preview bots
 * don't extend decks. No edit token: a classmate studying a shared deck counts.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const deck = await touchDeck(id);
    return deck ? NextResponse.json(deck) : jsonError(404, "not-found", "Deck not found.");
  } catch (err) {
    console.error("touch failed", err);
    return jsonError(503, "db", "The database is unavailable right now.");
  }
}
