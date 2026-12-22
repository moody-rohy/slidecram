import { NextResponse } from "next/server";
import { isAddedByHand } from "@/lib/cardSource";
import { AiError } from "@/lib/ai/gemini";
import { regenerateCard } from "@/lib/ai/regenerate";
import { consumeRegeneration, getCard, matchChunks, updateCard, verifyEditToken } from "@/lib/db";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string; cardId: string }> };

/** POST: rewrite one card with fresh retrieval (max 40 per deck). */
export async function POST(req: Request, { params }: Ctx) {
  const { id, cardId } = await params;
  if (!(await verifyEditToken(id, req.headers.get("x-edit-token")))) return jsonError(403, "forbidden", "Only the person who created this deck can edit it.");
  const card = await getCard(id, cardId);
  if (!card) return jsonError(404, "not-found", "Card not found.");
  if (isAddedByHand(card)) return jsonError(422, "added-by-hand", "You wrote this card yourself, so there is no slide to regenerate it from. You can still edit it.");
  if (!(await consumeRegeneration(id))) return jsonError(429, "regen-limit", "This deck has reached its 40-regeneration limit. You can still edit cards by hand.");

  try {
    const next = await regenerateCard(card, { match: (e, k) => matchChunks(id, e, k) });
    if (!next) return jsonError(422, "unsupported", "The slides don't support a better version of this card. Try editing it by hand.");
    const updated = await updateCard(id, cardId, next);
    return NextResponse.json({ card: updated });
  } catch (err) {
    if (err instanceof AiError) return jsonError(err.code === "quota" ? 429 : 502, err.code, err.message);
    console.error("regenerate failed", err);
    return jsonError(500, "internal", "Couldn't regenerate this card. Please try again.");
  }
}
