import type { Chunk, PageText } from "@/lib/types";

/**
 * Split kept pages into ~500-token retrieval chunks.
 *
 * Slides are short, so most chunks are 1-3 consecutive slides. Every slide's
 * text is prefixed with a "[Slide N]" marker so that when a chunk is retrieved
 * the model can cite the exact slide, even if the chunk spans several.
 * A chunk's `page` column is its first slide (used for ordering).
 *
 * Token count is approximated as chars / 4, which is close enough for English
 * slide text and avoids shipping a tokenizer.
 */

export const TARGET_TOKENS = 500;
export const approxTokens = (s: string) => Math.ceil(s.length / 4);

export function chunkPages(pages: PageText[], targetTokens = TARGET_TOKENS): Chunk[] {
  const maxChars = targetTokens * 4;
  const chunks: Chunk[] = [];
  let current: Chunk | null = null;

  const flush = () => {
    if (current && current.content.trim()) chunks.push(current);
    current = null;
  };

  for (const { page, text } of pages) {
    const pieces = splitLong(text, maxChars);
    for (const piece of pieces) {
      const block = `[Slide ${page}]\n${piece}`;
      if (current && current.content.length + block.length + 2 > maxChars) flush();
      if (!current) current = { page, content: block };
      else current.content += `\n\n${block}`;
    }
  }
  flush();
  return chunks;
}

/** Split a single long slide on line/sentence boundaries. */
function splitLong(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const parts: string[] = [];
  let buf = "";
  for (const unit of text.split(/(?<=[.!?])\s+|\n/)) {
    if (buf && buf.length + unit.length + 1 > maxChars) {
      parts.push(buf);
      buf = "";
    }
    // A single unbroken unit longer than the limit is hard-split.
    if (unit.length > maxChars) {
      for (let i = 0; i < unit.length; i += maxChars) parts.push(unit.slice(i, i + maxChars));
      continue;
    }
    buf = buf ? `${buf} ${unit}` : unit;
  }
  if (buf) parts.push(buf);
  return parts;
}

/** A condensed outline of the deck for the single concept-extraction call. */
export function buildOutline(pages: PageText[], maxCharsPerPage = 400, maxTotalChars = 60_000): string {
  const perPage = Math.max(120, Math.min(maxCharsPerPage, Math.floor(maxTotalChars / Math.max(1, pages.length))));
  return pages
    .map(({ page, text }) => {
      const flat = text.replace(/\n+/g, " · ");
      return `[Slide ${page}] ${flat.length > perPage ? `${flat.slice(0, perPage)}…` : flat}`;
    })
    .join("\n");
}
