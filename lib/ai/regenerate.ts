import "server-only";
import type { Card, CardKind } from "@/lib/types";
import { prompts, render } from "@/lib/prompts";
import { embed, generateJson } from "./gemini";
import { GeneratedCardSchema, RegenerateResponse } from "./schemas";
import { slidesIn, TOP_K, type VectorStore } from "./pipeline";

/** Rewrite one card using fresh retrieval around its current content. */
export async function regenerateCard(card: Card, store: Pick<VectorStore, "match">): Promise<Pick<Card, "front" | "back" | "kind" | "sourcePage"> | null> {
  const [vec] = await embed([`${card.front} — ${card.back}`], "RETRIEVAL_QUERY");
  const excerpts = await store.match(vec, TOP_K);
  if (excerpts.length === 0) return null;

  const { data } = await generateJson({
    system: prompts.regenerate.system,
    user: render(prompts.regenerate.user, {
      front: card.front,
      back: card.back,
      excerpts: excerpts.map((e) => e.content).join("\n---\n"),
    }),
    schema: prompts.regenerate.responseJsonSchema,
    temperature: 0.8,
  });
  const parsed = RegenerateResponse.safeParse(data);
  if (!parsed.success || !parsed.data.card) return null;
  const c = GeneratedCardSchema.safeParse(parsed.data.card);
  if (!c.success || !slidesIn(excerpts).has(c.data.source_slide)) return null;
  return { front: c.data.front, back: c.data.back, kind: c.data.kind as CardKind, sourcePage: c.data.source_slide };
}
