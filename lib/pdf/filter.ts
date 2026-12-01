import type { PageText } from "@/lib/types";

/**
 * Rule-based pre-filter for slides that never contain exam content.
 *
 * Running cheap rules before any LLM call saves tokens (and free-tier quota)
 * and stops the model from ever seeing "Office hours: Tue 2pm" and turning it
 * into a flashcard. The LLM prompts also forbid admin cards, so this is a
 * first line of defence, not the only one.
 */

/** Pages with fewer meaningful words than this are title/divider slides. */
export const MIN_WORDS = 8;

/** Headings that mark a whole slide as admin / housekeeping. */
const ADMIN_HEADINGS: RegExp[] = [
  /^\s*(learning\s+outcomes?|learning\s+objectives?|lesson\s+objectives?)\b/i,
  /^\s*(agenda|outline|contents|table\s+of\s+contents|overview\s+of\s+today|today'?s\s+(topics|lecture))\b/i,
  /^\s*(assessment|assessments|grading|marking\s+scheme|marks\s+distribution|coursework|assignment\s+(brief|submission))\b/i,
  /^\s*(module\s+(information|details|synopsis)|course\s+(information|details)|teaching\s+plan|weekly\s+schedule)\b/i,
  /^\s*(references?|bibliography|further\s+reading|recommended\s+(reading|texts?))\b/i,
  /^\s*(questions\??|q\s*&\s*a|any\s+questions\??|thank\s+you|the\s+end|summary\s+of\s+today)\s*[.!?]*\s*$/i,
  /^\s*(lecturer|instructor|contact\s+(details|information)|consultation\s+hours|office\s+hours)\b/i,
];

/** Signals of lecturer contact / admin info anywhere on the slide. */
const CONTACT_SIGNALS: RegExp[] = [
  /[\w.+-]+@[\w-]+\.[\w.]+/, // e-mail address
  /\b(office|consultation)\s+hours?\b/i,
  /\b(room|block|level)\s+[A-Z]?-?\d/i,
  /\b(tel|phone|ext)\.?\s*[:+]?\s*\d/i,
  /\b(TP|week)\s*\d+\b.*\b(submission|deadline|due)\b/i,
];

export function wordCount(text: string): number {
  return (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
}

/** Footer lines like "5", "Page 5", "5 / 30", "Slide 5 of 30". */
const PAGE_NUMBER_LINE = /^(?:(?:page|slide)\s*)?\d{1,3}(?:\s*(?:\/|of)\s*\d{1,3})?$/i;

export function normalizeWhitespace(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .split("\n")
    .filter((line) => !PAGE_NUMBER_LINE.test(line.trim()))
    .join("\n")
    .trim();
}

/** Short cover slides such as "Data Structures · Lecture 3 · Week 5". */
const TITLE_SLIDE = /\b(lecture|week|chapter|topic|module|lesson|unit|session)\s*\d+\b/i;

export type FilterReason = "empty" | "too-short" | "title-slide" | "admin-heading" | "contact-details";

export function classifyPage(text: string): FilterReason | null {
  const clean = normalizeWhitespace(text);
  if (!clean) return "empty";
  const words = wordCount(clean);
  if (words < MIN_WORDS) return "too-short";
  if (words < 16 && TITLE_SLIDE.test(clean)) return "title-slide";

  const firstLine = clean.split("\n").find((l) => l.trim().length > 0) ?? "";
  if (ADMIN_HEADINGS.some((re) => re.test(firstLine))) return "admin-heading";

  // Contact details only disqualify short slides: a long content slide may
  // legitimately mention "e-mail" (e.g. an SMTP lecture).
  const contactHits = CONTACT_SIGNALS.filter((re) => re.test(clean)).length;
  if (contactHits >= 2 || (contactHits >= 1 && words < 40)) return "contact-details";

  return null;
}

export interface FilterResult {
  kept: PageText[];
  dropped: { page: number; reason: FilterReason }[];
}

export function filterPages(pages: PageText[]): FilterResult {
  const kept: PageText[] = [];
  const dropped: FilterResult["dropped"] = [];
  for (const p of pages) {
    const reason = classifyPage(p.text);
    if (reason) dropped.push({ page: p.page, reason });
    else kept.push({ page: p.page, text: normalizeWhitespace(p.text) });
  }
  return { kept, dropped };
}
