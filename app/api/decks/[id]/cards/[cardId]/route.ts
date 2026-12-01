import { NextResponse } from "next/server";
import { CardEditSchema } from "@/lib/ai/schemas";
import { removeCard, updateCard, verifyEditToken } from "@/lib/db";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string; cardId: string }> };

/** PATCH: edit a card's front/back/topic. Requires the deck's edit token. */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id, cardId } = await params;
  if (!(await verifyEditToken(id, req.headers.get("x-edit-token")))) return jsonError(403, "forbidden", "Only the person who created this deck can edit it.");
  const parsed = CardEditSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "bad-request", "Front and back can't be empty (max 200 / 600 characters).");
  const card = await updateCard(id, cardId, parsed.data);
  return card ? NextResponse.json({ card }) : jsonError(404, "not-found", "Card not found.");
}

/** DELETE: remove a card. Requires the deck's edit token. */
export async function DELETE(req: Request, { params }: Ctx) {
  const { id, cardId } = await params;
  if (!(await verifyEditToken(id, req.headers.get("x-edit-token")))) return jsonError(403, "forbidden", "Only the person who created this deck can edit it.");
  await removeCard(id, cardId);
  return NextResponse.json({ ok: true });
}
