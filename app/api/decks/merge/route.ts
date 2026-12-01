import { NextResponse } from "next/server";
import { MergeRequestSchema } from "@/lib/ai/schemas";
import { embed, AiError } from "@/lib/ai/gemini";
import { dedupeByEmbedding, dropExactDuplicates } from "@/lib/ai/dedupe";
import { promptVersions } from "@/lib/prompts";
import { consumeRateLimit, createDeck, deleteDeck, getChunkRows, getDeck, hashIp, insertCards, insertChunkRows, newEditToken, refundRateLimit } from "@/lib/db";
import { clientIp, jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_MERGED_CARDS = 150;

const short = (title: string, n = 22) => (title.length > n ? `${title.slice(0, n - 1).trimEnd()}…` : title);

/**
 * POST /api/decks/merge  { ids: [deckId, …] }
 * Builds one revision deck from several lectures: copies their cards and RAG
 * chunks (so "regenerate" still works), labels topics by lecture, and removes
 * near-duplicate cards across lectures. Counts as one deck for the daily limit.
 */
export async function POST(req: Request) {
  const parsed = MergeRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "bad-request", "Pick between 2 and 10 decks to combine.");
  const ids = [...new Set(parsed.data.ids)];

  const decks = (await Promise.all(ids.map((id) => getDeck(id).catch(() => null)))).filter((d) => d && !d.isExample) as NonNullable<Awaited<ReturnType<typeof getDeck>>>[];
  if (decks.length < 2) return jsonError(404, "not-found", "Some of those decks have expired or no longer exist.");

  const ipHash = hashIp(clientIp(req));
  try {
    if (!(await consumeRateLimit(ipHash))) return jsonError(429, "rate-limit", "You've reached today's limit of 5 new decks. Combining counts as one. Try again tomorrow.");
  } catch {
    return jsonError(503, "db", "The database is unavailable right now. Please try again shortly.");
  }

  let newId: string | null = null;
  try {
    // Lecture-labelled cards, in lecture order.
    let cards = decks.flatMap((d) =>
      d.cards.map((c) => ({
        front: c.front,
        back: c.back,
        kind: c.kind,
        sourcePage: c.sourcePage,
        topic: `${short(d.title)}: ${c.topic}`.slice(0, 60),
        importance: 1,
      })),
    );
    cards = dropExactDuplicates(cards);
    if (cards.length > 1) {
      const vecs = await embed(cards.map((c) => `${c.front}: ${c.back}`), "SEMANTIC_SIMILARITY");
      cards = dedupeByEmbedding(cards, vecs, () => 1);
    }
    cards = cards.slice(0, MAX_MERGED_CARDS);

    const title = `Exam deck: ${decks.map((d) => short(d.title, 30)).join(" + ")}`.slice(0, 120);
    const editToken = newEditToken();
    newId = await createDeck({ title, pageCount: decks.reduce((n, d) => n + d.pageCount, 0), editToken, promptVersions: { ...promptVersions, merged: ids } });
    const id = newId;

    // Copy retrieval chunks, tagged with their lecture, so regeneration stays grounded.
    const rows = (await Promise.all(decks.map(async (d) => (await getChunkRows(d.id)).map((r) => ({ ...r, content: `Lecture: ${d.title}\n${r.content}` }))))).flat();
    await insertChunkRows(id, rows);
    await insertCards(
      id,
      cards.map((c, position) => ({ front: c.front, back: c.back, topic: c.topic, kind: c.kind, sourcePage: c.sourcePage, position })),
    );
    return NextResponse.json({ deckId: id, editToken, title, cardCount: cards.length });
  } catch (err) {
    if (newId) await deleteDeck(newId).catch(() => {});
    await refundRateLimit(ipHash).catch(() => {});
    if (err instanceof AiError) return jsonError(err.code === "quota" ? 429 : 502, err.code, err.message);
    console.error("merge failed", err);
    return jsonError(500, "internal", "Couldn't combine those decks. Please try again.");
  }
}
