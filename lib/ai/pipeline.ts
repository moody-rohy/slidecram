import "server-only";
import type { Card, CardKind, Chunk, Concept, DeckOptions, PageText, ProgressEvent } from "@/lib/types";
import { filterPages } from "@/lib/pdf/filter";
import { buildOutline, chunkPages } from "@/lib/pdf/chunk";
import { prompts, render } from "@/lib/prompts";
import { AiError, embed, generateJson } from "./gemini";
import { CardsResponse, ClozeSchema, ConceptSchema, ConceptsResponse, GeneratedCardSchema, parseEach } from "./schemas";
import { capAndSort, dedupeByEmbedding, dropExactDuplicates, MAX_CARDS } from "./dedupe";

/**
 * The SlideCram pipeline:
 *   filter → chunk → embed → store (pgvector)
 *   → concept extraction (1 call over an outline)
 *   → per-concept retrieval (top 4 chunks) → grounded card writing (batched)
 *   → validate + citation check → de-duplicate (cos > 0.92) → cap 60 → sort
 */

export const MAX_CONCEPTS = 40;

/** Deck-size presets chosen on upload. */
export const STYLE_LIMITS = {
  quick: { concepts: 14, cards: 20 },
  full: { concepts: MAX_CONCEPTS, cards: MAX_CARDS },
} as const;
export const TOP_K = 4;
const CONCEPTS_PER_CALL = 5;
const CONCURRENCY = 2;
/**
 * A failed batch is only tried again this early in the run. One call can take
 * minutes when every model times out, and the server stops the run at 300 s,
 * which would lose the whole deck instead of one batch.
 */
const RETRY_UNTIL_MS = 100_000;

/** Where chunks live. Supabase/pgvector in production, in-memory for scripts. */
export interface VectorStore {
  add(chunks: Chunk[], embeddings: number[][]): Promise<void>;
  match(embedding: number[], k: number): Promise<Chunk[]>;
}

export class PipelineError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export type DraftCard = Omit<Card, "id" | "position"> & { importance: number };

type Progress = (e: Extract<ProgressEvent, { type: "progress" }>) => void;

/** Slide numbers mentioned via [Slide N] markers in retrieved text. */
export function slidesIn(chunks: Chunk[]): Set<number> {
  const set = new Set<number>();
  for (const c of chunks) for (const m of c.content.matchAll(/\[Slide (\d+)\]/g)) set.add(Number(m[1]));
  return set;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

export async function extractConcepts(title: string, kept: PageText[], maxConcepts = MAX_CONCEPTS): Promise<{ concepts: Concept[]; model: string }> {
  const validPages = new Set(kept.map((p) => p.page));
  const { data, model } = await generateJson({
    system: render(prompts.concepts.system, { maxConcepts, targetConcepts: Math.min(maxConcepts, Math.max(6, kept.length * 3)) }),
    user: render(prompts.concepts.user, { title, outline: buildOutline(kept) }),
    schema: prompts.concepts.responseJsonSchema,
    temperature: 0.2,
  });
  const parsed = ConceptsResponse.safeParse(data);
  if (!parsed.success) throw new AiError("invalid-output", "Concept list failed validation.");

  const concepts = parseEach(ConceptSchema, parsed.data.concepts)
    .map((c) => ({ ...c, pages: c.pages.filter((p) => validPages.has(p)) }))
    .sort((a, b) => b.importance - a.importance)
    .slice(0, maxConcepts)
    .map((c, id) => ({ ...c, id }));
  return { concepts, model };
}

async function writeCardsForBatch(title: string, batch: { concept: Concept; excerpts: Chunk[] }[], cloze = false): Promise<DraftCard[]> {
  const blocks = batch
    .map(({ concept, excerpts }) =>
      render(prompts.cards.conceptBlock, {
        id: concept.id,
        name: concept.name,
        type: concept.type,
        topic: concept.topic,
        excerpts: excerpts.map((e) => e.content).join("\n---\n"),
      }),
    )
    .join("\n\n");

  const { data } = await generateJson({
    system: render(prompts.cards.system, { clozeRule: cloze ? prompts.cards.clozeOn : prompts.cards.clozeOff }),
    user: render(prompts.cards.user, { title, blocks }),
    schema: cloze ? prompts.cards.responseJsonSchemaCloze : prompts.cards.responseJsonSchema,
    temperature: 0.4,
  });
  const parsed = CardsResponse.safeParse(data);
  if (!parsed.success) throw new AiError("invalid-output", "Card batch failed validation.");

  const byId = new Map(batch.map((b) => [b.concept.id, b]));
  const cards: DraftCard[] = [];
  for (const result of parsed.data.results) {
    const entry = byId.get(result.concept_id);
    if (!entry || !result.cards) continue; // null = "slides don't support it"
    const allowed = slidesIn(entry.excerpts);
    for (const c of parseEach(GeneratedCardSchema, result.cards).slice(0, 2)) {
      // Citation check: the cited slide must be one we actually retrieved.
      if (!allowed.has(c.source_slide)) continue;
      cards.push({
        front: c.front,
        back: c.back,
        kind: c.kind as CardKind,
        topic: entry.concept.topic,
        sourcePage: c.source_slide,
        importance: entry.concept.importance,
      });
    }
    if (cloze && result.cloze) {
      const c = ClozeSchema.safeParse(result.cloze);
      if (c.success && allowed.has(c.data.source_slide)) {
        cards.push({ front: c.data.front, back: c.data.back, kind: "cloze", topic: entry.concept.topic, sourcePage: c.data.source_slide, importance: entry.concept.importance });
      }
    }
  }
  return cards;
}

export async function runPipeline(opts: {
  title: string;
  pages: PageText[];
  store: VectorStore;
  onProgress: Progress;
  options?: DeckOptions;
}): Promise<{ cards: (Omit<Card, "id"> & { importance: number })[]; model: string; skippedConcepts: number }> {
  const startedAt = Date.now();
  const { title, store, onProgress } = opts;
  const options: DeckOptions = opts.options ?? { style: "full", cloze: false };
  const limits = STYLE_LIMITS[options.style];

  // 1. Extract (done in the browser) + rule-based filter
  onProgress({ type: "progress", stage: "reading", message: "Reading slides…" });
  const { kept } = filterPages(opts.pages);
  if (kept.length === 0) throw new PipelineError("no-content", "We couldn't find any lecture content in this PDF (only title, agenda or admin slides).");

  // 2. Chunk & embed
  onProgress({ type: "progress", stage: "embedding", message: `Indexing ${kept.length} slides…` });
  const chunks = chunkPages(kept);
  const chunkVecs = await embed(chunks.map((c) => c.content), "RETRIEVAL_DOCUMENT");
  await store.add(chunks, chunkVecs);

  // 3. Concepts
  onProgress({ type: "progress", stage: "concepts", message: "Finding key concepts…" });
  const { concepts, model } = await extractConcepts(title, kept, limits.concepts);
  if (concepts.length === 0) throw new PipelineError("no-concepts", "We couldn't find exam-relevant concepts in these slides.");

  // 4. Retrieval per concept, then grounded card writing in batches
  const queryVecs = await embed(
    concepts.map((c) => `${c.name} — ${c.topic}`),
    "RETRIEVAL_QUERY",
  );
  const retrieved = await mapLimit(concepts, 6, (c, i) => store.match(queryVecs[i], TOP_K));
  const items = concepts.map((concept, i) => ({ concept, excerpts: retrieved[i] })).filter((x) => x.excerpts.length > 0);

  const batches: (typeof items)[] = [];
  for (let i = 0; i < items.length; i += CONCEPTS_PER_CALL) batches.push(items.slice(i, i + CONCEPTS_PER_CALL));

  let conceptsDone = 0;
  let cardsSoFar = 0;
  let skippedConcepts = 0;
  onProgress({ type: "progress", stage: "cards", message: `Writing cards (0/${items.length} concepts)…`, done: 0, total: items.length });
  const results = await mapLimit(batches, CONCURRENCY, async (batch) => {
    let cards: DraftCard[] = [];
    try {
      cards = await writeCardsForBatch(title, batch, options.cloze);
    } catch (err) {
      // Quota/config errors are fatal; anything else gets one more try, then
      // loses this batch rather than the deck.
      if (err instanceof AiError && (err.code === "quota" || err.code === "config")) throw err;
      const retried = Date.now() - startedAt < RETRY_UNTIL_MS ? await writeCardsForBatch(title, batch, options.cloze).catch(() => null) : null;
      if (retried) cards = retried;
      else skippedConcepts += batch.length;
    }
    conceptsDone += batch.length;
    cardsSoFar += cards.length;
    onProgress({
      type: "progress",
      stage: "cards",
      message: `Writing cards (${conceptsDone}/${items.length} concepts, ${cardsSoFar} cards)…`,
      done: conceptsDone,
      total: items.length,
    });
    return cards;
  });

  // 5. Quality pass
  onProgress({ type: "progress", stage: "polishing", message: "Removing duplicates and sorting…" });
  let drafts = dropExactDuplicates(results.flat());
  if (drafts.length === 0 && skippedConcepts > 0) throw new AiError("upstream", "The AI service had a problem writing your cards. Please try again.");
  if (drafts.length === 0) throw new PipelineError("no-cards", "The slides didn't contain enough detail to write grounded flashcards.");
  if (drafts.length > 1) {
    const vecs = await embed(drafts.map((c) => `${c.front}: ${c.back}`), "SEMANTIC_SIMILARITY");
    drafts = dedupeByEmbedding(drafts, vecs, (c) => c.importance);
  }
  const sorted = capAndSort(drafts, limits.cards);
  return {
    cards: sorted.map((c, position) => ({ front: c.front, back: c.back, topic: c.topic, kind: c.kind, sourcePage: c.sourcePage, position, importance: c.importance })),
    model,
    skippedConcepts,
  };
}

/** In-memory store (used by scripts/build-example.ts; no database needed). */
export class MemoryStore implements VectorStore {
  private items: { chunk: Chunk; vec: number[] }[] = [];
  async add(chunks: Chunk[], embeddings: number[][]) {
    chunks.forEach((chunk, i) => this.items.push({ chunk, vec: embeddings[i] }));
  }
  async match(embedding: number[], k: number) {
    const dot = (a: number[]) => a.reduce((s, x, i) => s + x * embedding[i], 0);
    return [...this.items].sort((a, b) => dot(b.vec) - dot(a.vec)).slice(0, k).map((x) => x.chunk);
  }
}
