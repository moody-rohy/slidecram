/**
 * Generates the homepage example deck from
 * public/sample/intro-to-data-structures.pdf using the real pipeline.
 *
 *   npm run example
 *     Runs the pipeline locally with an in-memory vector store
 *     (needs only GEMINI_API_KEY in .env.local).
 *
 *   npm run example:from -- https://<site>/deck/<id>
 *     Copies a deck that the live site generated from the sample PDF
 *     (no API key needed locally).
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { Deck } from "@/lib/types";

const OUT = "lib/example/example-deck.json";
const TITLE = "Introduction to Data Structures";

function save(deck: Deck, model: string | null) {
  const example: Deck = { ...deck, id: "example", title: TITLE, isExample: true, expiresAt: null };
  writeFileSync(OUT, JSON.stringify({ model, deck: example }, null, 2) + "\n");
  console.log(`Wrote ${example.cards.length} cards to ${OUT}`);
}

async function fromUrl(url: string) {
  const m = url.match(/^(https?:\/\/[^/]+)\/deck\/([0-9a-f-]{36})/i);
  if (!m) throw new Error("Expected a URL like https://example.vercel.app/deck/<uuid>");
  const res = await fetch(`${m[1]}/api/decks/${m[2]}`);
  if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
  const { deck } = (await res.json()) as { deck: Deck };
  save(deck, null);
}

async function local() {
  const { extractPages } = await import("@/lib/pdf/extract");
  const { MemoryStore, runPipeline } = await import("@/lib/ai/pipeline");
  const { filterPages } = await import("@/lib/pdf/filter");
  const { randomUUID } = await import("node:crypto");

  const { totalPages, pages } = await extractPages(readFileSync("public/sample/intro-to-data-structures.pdf"));
  const { dropped } = filterPages(pages);
  console.log(`Extracted ${totalPages} slides; filter dropped: ${dropped.map((d) => `${d.page} (${d.reason})`).join(", ")}`);

  const { cards, model } = await runPipeline({ title: TITLE, pages, store: new MemoryStore(), onProgress: (e) => console.log(`  ${e.message}`) });
  save(
    { id: "example", title: TITLE, pageCount: totalPages, createdAt: new Date().toISOString(), expiresAt: null, isExample: true, cards: cards.map((c) => ({ ...c, importance: undefined, id: randomUUID() })) },
    model,
  );
}

const url = process.argv[2];
(url ? fromUrl(url) : local()).catch((err) => {
  console.error(err);
  process.exit(1);
});
