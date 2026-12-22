import type { Card } from "@/lib/types";
import { isAddedByHand } from "@/lib/cardSource";

/**
 * Exporters. Each one has to survive real card text: commas, quotes, tabs,
 * newlines, and the characters Cram uses as syntax ("[" and "|").
 */

type ExportCard = Pick<Card, "front" | "back" | "topic" | "sourcePage">;

/** Collapse all whitespace (incl. newlines and tabs) into single spaces. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- Cram.com
/**
 * Bulk-import text: `term[definition|term[definition`
 * Originally Cram.com's import format (Cram retired on 9 Nov 2026); Quizlet
 * and most flashcard apps accept it with custom separators "[" and "|".
 * - "[" separates term/definition and "|" separates cards, so both are
 *   replaced inside text ("[" → "(", "]" → ")" to keep brackets balanced,
 *   "|" → "/").
 * - Newlines/tabs collapse to a space; no spaces around separators.
 */
export function cramField(s: string): string {
  return oneLine(s.replace(/\[/g, "(").replace(/\]/g, ")").replace(/\|/g, "/"));
}

export function toCram(cards: ExportCard[]): string {
  return cards
    .map((c) => `${cramField(c.front)}[${cramField(c.back)}`)
    .filter((row) => row !== "[")
    .join("|");
}

// ---------------------------------------------------------------- Anki
/**
 * Anki "Import File" with a tab-separated .txt.
 * The `#separator` / `#html` header lines are read by Anki 2.1.55+ so the
 * import dialog is pre-configured. Because `#html:true`, newlines become
 * `<br>` and `& < >` are HTML-escaped. Tabs inside text become spaces. Fields
 * containing a double quote are wrapped in quotes with quotes doubled,
 * which is how Anki's CSV reader expects them.
 */
export function ankiField(s: string): string {
  const html = s
    .trim()
    .replace(/\r\n?/g, "\n")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\t/g, " ")
    .replace(/\n/g, "<br>");
  return html.includes('"') ? `"${html.replace(/"/g, '""')}"` : html;
}

export function toAnki(cards: ExportCard[]): string {
  const header = ["#separator:tab", "#html:true", "#columns:Front\tBack\tTags"];
  const rows = cards.map((c) => [ankiField(c.front), ankiField(c.back), ankiTag(c.topic)].join("\t"));
  return [...header, ...rows].join("\n") + "\n";
}

/** Anki tags are space-separated, so a topic becomes one snake_case tag. */
export function ankiTag(topic: string): string {
  const tag = topic
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "");
  return tag ? `slidecram::${tag}` : "slidecram";
}

// ---------------------------------------------------------------- CSV
/** RFC 4180: quote fields containing , " CR or LF; double inner quotes. */
export function csvField(value: string | number): string {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(cards: ExportCard[]): string {
  const rows = [["front", "back", "topic", "source_slide"], ...cards.map((c) => [c.front, c.back, c.topic, isAddedByHand(c) ? "" : c.sourcePage])];
  // BOM so Excel opens UTF-8 correctly; CRLF per RFC 4180.
  return "﻿" + rows.map((r) => r.map(csvField).join(",")).join("\r\n") + "\r\n";
}

export type ExportFormat = "cram" | "anki" | "csv";

export const EXPORTS: Record<ExportFormat, { label: string; ext: string; mime: string; build: (c: ExportCard[]) => string }> = {
  cram: { label: "Quizlet / text", ext: "txt", mime: "text/plain;charset=utf-8", build: toCram },
  anki: { label: "Anki", ext: "txt", mime: "text/plain;charset=utf-8", build: toAnki },
  csv: { label: "CSV", ext: "csv", mime: "text/csv;charset=utf-8", build: toCsv },
};

export function exportFileName(title: string, format: ExportFormat): string {
  const base = title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "slidecram-deck";
  const suffix = format === "cram" ? "-import" : format === "anki" ? "-anki" : "";
  return `${base}${suffix}.${EXPORTS[format].ext}`;
}
