import { NextResponse } from "next/server";
import { isAddedByHand } from "@/lib/cardSource";
import { getChunkTexts, getDeck } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { findSlideText } from "@/lib/pdf/slideText";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string; cardId: string }> };

/** GET: the text of the slide a card is based on. Open to anyone with the deck's link, like the cards. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id, cardId } = await params;
  try {
    const card = (await getDeck(id))?.cards.find((c) => c.id === cardId);
    if (!card || isAddedByHand(card)) return jsonError(404, "not-found", "This card has no slide.");
    const slides = findSlideText(await getChunkTexts(id), card.sourcePage, card.topic);
    if (slides.length === 0) return jsonError(404, "no-text", "The text of this slide wasn't saved.");
    return NextResponse.json({ page: card.sourcePage, slides });
  } catch (err) {
    console.error("slide text failed", err);
    return jsonError(503, "db", "Couldn't load this slide. Please try again.");
  }
}
