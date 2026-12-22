/**
 * Measures deck quality on the sample lectures in scripts/eval/lectures.ts,
 * using the real pipeline and an in-memory vector store (no database).
 *
 *   npm run eval                                  print the report
 *   npm run eval -- --out docs/eval-baseline.md   save it as well
 *   npm run eval -- --only maths                  one lecture
 *   npm run eval -- --max-calls 80                raise the safety cap
 *
 * Needs GEMINI_API_KEY in .env.local. A full run makes about 45 AI calls and
 * stops at 50 by default, because the free tier is shared with the live site.
 * The AI's answers vary, so small differences between runs mean nothing.
 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { z } from "zod";
import type { PageText } from "@/lib/types";
import { lectures, type EvalLecture } from "./eval/lectures";
import { adminCards, duplicateCards, lecturePages, missingConcepts, toMarkdown, type LectureResult } from "./eval/score";

const CARDS_PER_JUDGE_CALL = 15;

const { values: args } = parseArgs({ options: { out: { type: "string" }, only: { type: "string" }, "max-calls": { type: "string", default: "50" } } });
const maxCalls = Number(args["max-calls"]);

// Count every request to the AI, retries included, and refuse to go past the cap.
let calls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (/:(generateContent|embedContent|batchEmbedContents)/.test(url)) {
    if (calls >= maxCalls) throw new Error(`Stopped at ${maxCalls} AI calls (--max-calls).`);
    calls++;
  }
  return realFetch(input, init);
};

const Verdicts = z.object({ verdicts: z.array(z.object({ card: z.coerce.number().int(), supported: z.boolean(), reason: z.string() })) });
const verdictSchema = {
  type: "object",
  properties: {
    verdicts: {
      type: "array",
      items: {
        type: "object",
        properties: { card: { type: "integer" }, supported: { type: "boolean" }, reason: { type: "string" } },
        required: ["card", "supported", "reason"],
      },
    },
  },
  required: ["verdicts"],
};

type JudgeCard = { front: string; back: string; sourcePage: number };

/** Ask a second model call whether each card is backed up by the slide it cites. */
async function judge(cards: JudgeCard[], pages: PageText[]) {
  const { generateJson } = await import("@/lib/ai/gemini");
  const slide = new Map(pages.map((p) => [p.page, p.text]));
  const verdicts = new Map<number, { supported: boolean; reason: string }>();
  for (let start = 0; start < cards.length; start += CARDS_PER_JUDGE_CALL) {
    const batch = cards.slice(start, start + CARDS_PER_JUDGE_CALL);
    try {
      const { data } = await generateJson({
        system:
          "You check flashcards against lecture slides. A card is supported only if everything its answer claims is stated on the slide shown with it, or follows directly from that slide. Rewording is fine. Extra facts that are true but not on the slide make it unsupported. Judge every card and give a reason of at most 12 words.",
        user: batch.map((c, i) => `### Card ${start + i}\nQuestion: ${c.front}\nAnswer: ${c.back}\nSlide ${c.sourcePage}:\n${slide.get(c.sourcePage) ?? "(no such slide)"}`).join("\n\n"),
        schema: verdictSchema,
        temperature: 0,
      });
      for (const v of Verdicts.parse(data).verdicts) if (v.card >= start && v.card < start + batch.length) verdicts.set(v.card, v);
    } catch (err) {
      console.warn(`  judging failed for ${batch.length} cards: ${(err as Error).message}`);
    }
  }
  return verdicts;
}

async function evaluate(lecture: EvalLecture): Promise<LectureResult> {
  const { MemoryStore, runPipeline } = await import("@/lib/ai/pipeline");
  const { embed } = await import("@/lib/ai/gemini");
  const { pages } = await lecturePages(lecture);
  const callsBefore = calls;

  const started = Date.now();
  const { cards, skippedConcepts } = await runPipeline({ title: lecture.title, pages, store: new MemoryStore(), onProgress: () => {} });
  const seconds = Math.round((Date.now() - started) / 1000);

  const verdicts = await judge(cards, pages);
  const vectors = await embed(cards.map((c) => `${c.front}: ${c.back}`), "SEMANTIC_SIMILARITY");
  return {
    id: lecture.id,
    cards: cards.length,
    expected: lecture.expected.length,
    missing: missingConcepts(lecture.expected, cards),
    judged: verdicts.size,
    unsupported: [...verdicts].filter(([, v]) => !v.supported).map(([i, v]) => ({ front: cards[i].front, reason: v.reason })),
    leaked: adminCards(lecture.admin, cards).map((c) => c.front),
    duplicates: duplicateCards(cards, vectors).map((c) => c.front),
    skippedConcepts,
    seconds,
    calls: calls - callsBefore,
  };
}

async function main() {
  const chosen = lectures.filter((l) => !args.only || l.id === args.only);
  if (chosen.length === 0) throw new Error(`No lecture called "${args.only}". Pick one of: ${lectures.map((l) => l.id).join(", ")}`);
  if (!Number.isInteger(maxCalls) || maxCalls < 1) throw new Error("--max-calls must be a whole number above 0.");
  const { generationModels } = await import("@/lib/ai/gemini");

  const results: LectureResult[] = [];
  for (const lecture of chosen) {
    console.log(`${lecture.title}…`);
    results.push(await evaluate(lecture));
  }
  const report = toMarkdown(results, { date: new Date().toISOString().slice(0, 10), models: generationModels()[0] });
  console.log(`\n${report}`);
  if (args.out) {
    writeFileSync(args.out, `# Deck quality\n\nMade by \`npm run eval\`. See scripts/eval.ts for how each number is measured.\n\n${report}`);
    console.log(`Saved to ${args.out}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
