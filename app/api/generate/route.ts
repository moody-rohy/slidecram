import { after } from "next/server";
import type { ProgressEvent } from "@/lib/types";
import { GenerateRequestSchema } from "@/lib/ai/schemas";
import { PipelineError, runPipeline, type VectorStore } from "@/lib/ai/pipeline";
import { AiError } from "@/lib/ai/gemini";
import { promptVersions } from "@/lib/prompts";
import {
  DAILY_DECK_LIMIT,
  consumeRateLimit,
  createDeck,
  deleteDeck,
  deleteExpired,
  hashIp,
  insertCards,
  insertChunks,
  matchChunks,
  newEditToken,
  refundRateLimit,
  setDeckModel,
} from "@/lib/db";
import { clientIp, jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 300; // seconds; the whole pipeline usually takes 30-90 s

/**
 * POST /api/generate
 * Body: { title, totalPages, pages: [{ page, text }] } — text extracted in the
 * browser, so the PDF itself never reaches the server.
 * Response: newline-delimited JSON ProgressEvents, ending in "done" or "error".
 */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(400, "bad-request", "Expected JSON.");
  }
  const parsed = GenerateRequestSchema.safeParse(body);
  if (!parsed.success) return jsonError(400, "bad-request", "The extracted slide text was invalid or too large.");
  const { title, pages, totalPages, style, cloze } = parsed.data;

  const ipHash = hashIp(clientIp(req));
  try {
    if (!(await consumeRateLimit(ipHash))) {
      return jsonError(429, "rate-limit", `You've made ${DAILY_DECK_LIMIT} decks today, which is the daily limit for this free app. It resets at midnight (UTC). Your existing decks are still available from their links.`);
    }
  } catch (err) {
    console.error("rate limit / database error", err);
    return jsonError(503, "db", "The database is unavailable right now. Please try again shortly.");
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: ProgressEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      let deckId: string | null = null;
      try {
        const editToken = newEditToken();
        deckId = await createDeck({ title, pageCount: totalPages, editToken, promptVersions });
        const id = deckId;
        const store: VectorStore = {
          add: (chunks, embeddings) => insertChunks(id, chunks, embeddings),
          match: (embedding, k) => matchChunks(id, embedding, k),
        };
        const { cards, model } = await runPipeline({ title, pages, store, onProgress: send, options: { style, cloze } });
        send({ type: "progress", stage: "saving", message: "Saving your deck…" });
        await insertCards(id, cards);
        await setDeckModel(id, model);
        send({ type: "done", deckId: id, editToken, cardCount: cards.length });
      } catch (err) {
        if (deckId) await deleteDeck(deckId).catch(() => {});
        await refundRateLimit(ipHash).catch(() => {});
        const code = err instanceof AiError || err instanceof PipelineError ? err.code : "internal";
        const message = err instanceof AiError || err instanceof PipelineError ? err.message : "Something went wrong while generating your deck. Please try again.";
        if (code === "internal") console.error("generate failed", err);
        send({ type: "error", code, message });
      } finally {
        controller.close();
      }
    },
  });

  // Opportunistic cleanup of decks past their 30-day expiry (backup for pg_cron).
  after(() => deleteExpired().catch(() => {}));

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
