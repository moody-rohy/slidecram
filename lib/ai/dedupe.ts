/**
 * Quality pass helpers: near-duplicate removal, capping and ordering.
 * Pure functions so they can be unit-tested without the API.
 */

export const DUPLICATE_THRESHOLD = 0.92;
export const MAX_CARDS = 60;

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/**
 * Greedy de-duplication: visit items from most to least important and keep
 * one only if it isn't > threshold similar to anything already kept.
 * Returns kept items in their ORIGINAL order.
 */
export function dedupeByEmbedding<T>(
  items: T[],
  embeddings: number[][],
  importance: (item: T) => number,
  threshold = DUPLICATE_THRESHOLD,
): T[] {
  if (items.length !== embeddings.length) throw new Error("items/embeddings length mismatch");
  const order = items.map((_, i) => i).sort((x, y) => importance(items[y]) - importance(items[x]) || x - y);
  const kept: number[] = [];
  for (const i of order) {
    if (kept.every((k) => cosine(embeddings[i], embeddings[k]) <= threshold)) kept.push(i);
  }
  return kept.sort((a, b) => a - b).map((i) => items[i]);
}

/** Cheap exact-ish duplicate check used before embeddings (saves API calls). */
export function normalizeForCompare(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function dropExactDuplicates<T extends { front: string; back: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((c) => {
    const key = `${normalizeForCompare(c.front)}|${normalizeForCompare(c.back)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Cap to `max`, preferring important cards, then sort by topic (topics in the
 * order they first appear in the slides) and slide number.
 */
export function capAndSort<T extends { topic: string; sourcePage: number; importance: number }>(cards: T[], max = MAX_CARDS): T[] {
  const capped = cards.length > max ? [...cards].map((c, i) => ({ c, i })).sort((a, b) => b.c.importance - a.c.importance || a.i - b.i).slice(0, max).sort((a, b) => a.i - b.i).map((x) => x.c) : [...cards];

  const topicFirstPage = new Map<string, number>();
  for (const c of capped) {
    const key = c.topic.toLowerCase();
    topicFirstPage.set(key, Math.min(topicFirstPage.get(key) ?? Infinity, c.sourcePage));
  }
  return capped
    .map((c, i) => ({ c, i }))
    .sort((a, b) => {
      const ta = topicFirstPage.get(a.c.topic.toLowerCase())!;
      const tb = topicFirstPage.get(b.c.topic.toLowerCase())!;
      return ta - tb || a.c.topic.localeCompare(b.c.topic) || a.c.sourcePage - b.c.sourcePage || a.i - b.i;
    })
    .map((x) => x.c);
}
