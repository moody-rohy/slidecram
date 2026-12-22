import { NextResponse } from "next/server";
import { CardEditSchema } from "@/lib/ai/schemas";
import { addCard, MAX_DECK_CARDS, verifyEditToken } from "@/lib/db";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** POST: add a hand-written card to the end of the deck. Requires the deck's edit token. */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!(await verifyEditToken(id, req.headers.get("x-edit-token")))) return jsonError(403, "forbidden", "Only the person who created this deck can edit it.");
  const parsed = CardEditSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "bad-request", "Front and back can't be empty (max 200 / 600 characters).");
  try {
    const card = await addCard(id, { ...parsed.data, topic: parsed.data.topic ?? "My cards" });
    return card ? NextResponse.json({ card }, { status: 201 }) : jsonError(409, "deck-full", `This deck is full (${MAX_DECK_CARDS} cards). Delete a card to make room.`);
  } catch (err) {
    console.error("add card failed", err);
    return jsonError(503, "db", "Couldn't save your card. Please try again.");
  }
}
