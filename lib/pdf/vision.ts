import type { PageText } from "@/lib/types";
import { wordCount } from "./filter";

/**
 * Decide which slides need Gemini vision:
 * - "ocr": the PDF has no text layer (scanned/printed slides) → read every page.
 * - "diagram": a normal PDF where some slides are mostly a diagram/chart/
 *   screenshot with little text → describe just those slides.
 * Pure so it can be unit-tested; the browser does the rendering.
 */

export const MAX_SCANNED_PAGES = 60;
export const MAX_DIAGRAM_PAGES = 12;

export interface PageInfo {
  textLength: number;
  imageCoverage: number;
}

export type VisionPlan = { mode: "none"; pages: [] } | { mode: "ocr" | "diagram"; pages: number[] };

export function isScanned(texts: PageText[]): boolean {
  const chars = texts.reduce((n, p) => n + p.text.replace(/\s/g, "").length, 0);
  return chars < Math.max(40, texts.length * 5);
}

export function planVision(texts: PageText[], info: PageInfo[]): VisionPlan {
  if (isScanned(texts)) return { mode: "ocr", pages: texts.map((p) => p.page) };

  const candidates = texts
    .map((p, i) => ({ page: p.page, words: wordCount(p.text), coverage: info[i]?.imageCoverage ?? 0 }))
    .filter((p) => p.page > 1 && p.coverage >= 0.25 && p.words < 60)
    .sort((a, b) => b.coverage - a.coverage || a.page - b.page)
    .slice(0, MAX_DIAGRAM_PAGES)
    .map((p) => p.page)
    .sort((a, b) => a - b);
  return candidates.length ? { mode: "diagram", pages: candidates } : { mode: "none", pages: [] };
}

/** Merge vision output into page text. OCR replaces; diagram descriptions append. */
export function mergeVision(texts: PageText[], mode: "ocr" | "diagram", results: { page: number; text: string }[]): PageText[] {
  const byPage = new Map(results.map((r) => [r.page, r.text.trim()]));
  return texts.map((p) => {
    const extra = byPage.get(p.page);
    if (!extra) return p;
    return { page: p.page, text: mode === "ocr" ? extra : `${p.text}\n${extra.startsWith("[Diagram]") ? extra : `[Diagram] ${extra}`}` };
  });
}

export function chunkBatches<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
