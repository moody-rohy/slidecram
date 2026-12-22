/** Scoring rules for scripts/eval.ts. Pure functions, so they can be tested without the AI. */
import { cosine } from "@/lib/ai/dedupe";
import { extractPages } from "@/lib/pdf/extract";
import { mergeVision } from "@/lib/pdf/vision";
import type { PageText } from "@/lib/types";
import { buildSlidesPdf } from "../slides-pdf";
import type { EvalLecture } from "./lectures";

/** Two cards more alike than this count as duplicates (the pipeline itself removes pairs above 0.92). */
export const NEAR_DUPLICATE = 0.88;

type CardText = { front: string; back: string };
const textOf = (c: CardText) => `${c.front}\n${c.back}`;

/** The slide text the pipeline would get in production: through a real PDF, with diagram descriptions added. */
export async function lecturePages(lecture: EvalLecture): Promise<{ totalPages: number; pages: PageText[] }> {
  const { totalPages, pages } = await extractPages(await buildSlidesPdf(lecture.slides, lecture.title));
  const described = Object.entries(lecture.diagrams ?? {}).map(([page, text]) => ({ page: Number(page), text }));
  return { totalPages, pages: described.length ? mergeVision(pages, "diagram", described) : pages };
}

/** Names of expected concepts that no single card covers. */
export function missingConcepts(expected: EvalLecture["expected"], cards: CardText[]): string[] {
  return expected.filter((e) => !cards.some((c) => e.match.every((re) => re.test(textOf(c))))).map((e) => e.name);
}

export function adminCards<T extends CardText>(admin: RegExp[], cards: T[]): T[] {
  return cards.filter((c) => admin.some((re) => re.test(textOf(c))));
}

/** Cards that repeat an earlier card, by meaning. */
export function duplicateCards<T>(cards: T[], embeddings: number[][], threshold = NEAR_DUPLICATE): T[] {
  return cards.filter((_, i) => embeddings.slice(0, i).some((e) => cosine(e, embeddings[i]) > threshold));
}

export interface LectureResult {
  id: string;
  cards: number;
  expected: number;
  missing: string[];
  judged: number;
  unsupported: { front: string; reason: string }[];
  leaked: string[];
  duplicates: string[];
  skippedConcepts: number;
  seconds: number;
  calls: number;
}

const pct = (part: number, whole: number) => (whole === 0 ? "n/a" : `${Math.round((part / whole) * 100)}% (${part}/${whole})`);

export function toMarkdown(results: LectureResult[], meta: { date: string; models: string }): string {
  const row = (name: string, r: Omit<LectureResult, "id" | "missing" | "unsupported" | "leaked" | "duplicates"> & { missing: number; unsupported: number; leaked: number; duplicates: number }) =>
    `| ${name} | ${pct(r.expected - r.missing, r.expected)} | ${pct(r.judged - r.unsupported, r.judged)} | ${r.leaked} | ${r.duplicates} | ${r.cards} | ${r.skippedConcepts} | ${r.seconds} s | ${r.calls} |`;
  const counts = results.map((r) => ({ ...r, missing: r.missing.length, unsupported: r.unsupported.length, leaked: r.leaked.length, duplicates: r.duplicates.length }));
  const sum = (key: "cards" | "expected" | "missing" | "judged" | "unsupported" | "leaked" | "duplicates" | "skippedConcepts" | "seconds" | "calls") => counts.reduce((n, r) => n + r[key], 0);
  const total = { cards: sum("cards"), expected: sum("expected"), missing: sum("missing"), judged: sum("judged"), unsupported: sum("unsupported"), leaked: sum("leaked"), duplicates: sum("duplicates"), skippedConcepts: sum("skippedConcepts"), seconds: sum("seconds"), calls: sum("calls") };
  const list = (label: string, items: string[]) => (items.length ? [`- ${label}: ${items.join("; ")}`] : []);
  return [
    `Run on ${meta.date} with ${meta.models}.`,
    "",
    "| Lecture | Concepts covered | Supported by cited slide | Admin cards | Duplicates | Cards | Concepts skipped | Time | AI calls |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...counts.map((r) => row(r.id, r)),
    row("**All**", total),
    "",
    ...results.flatMap((r) => {
      const lines = [
        ...list("Not covered", r.missing),
        ...list("Not supported", r.unsupported.map((u) => `"${u.front}" (${u.reason})`)),
        ...list("Admin content", r.leaked),
        ...list("Duplicates", r.duplicates),
        ...(r.judged < r.cards ? [`- Not judged: ${r.cards - r.judged} cards`] : []),
      ];
      return lines.length ? [`**${r.id}**`, "", ...lines, ""] : [];
    }),
  ].join("\n");
}
