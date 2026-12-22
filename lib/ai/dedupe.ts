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

/** Used for cards saved before importance was stored: the middle of the 1-5 scale. */
export const DEFAULT_IMPORTANCE = 3;

/**
 * Cap a combined deck fairly: lectures take turns, each giving its most
 * important remaining card, until `max` are picked. Equally important cards
 * take turns by topic. Returns the picked cards in their ORIGINAL order.
 */
export function pickFairly<T extends { lecture: number; topic: string; importance: number }>(cards: T[], max: number): T[] {
  if (cards.length <= max) return cards;
  const lectures = new Map<number, { i: number; importance: number; nthInTopic: number }[]>();
  const seenInTopic = new Map<string, number>();
  cards.forEach((c, i) => {
    const key = `${c.lecture}|${c.topic}|${c.importance}`;
    const nthInTopic = seenInTopic.get(key) ?? 0;
    seenInTopic.set(key, nthInTopic + 1);
    const queue = lectures.get(c.lecture) ?? [];
    queue.push({ i, importance: c.importance, nthInTopic });
    lectures.set(c.lecture, queue);
  });
  const queues = [...lectures.values()].map((q) => q.sort((a, b) => b.importance - a.importance || a.nthInTopic - b.nthInTopic || a.i - b.i));
  const picked: number[] = [];
  for (let round = 0; picked.length < max; round++) {
    for (const q of queues) if (q[round] && picked.length < max) picked.push(q[round].i);
  }
  return picked.sort((a, b) => a - b).map((i) => cards[i]);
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
