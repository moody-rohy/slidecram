import { describe, expect, it } from "vitest";
import { capAndSort, cosine, dedupeByEmbedding, dropExactDuplicates } from "@/lib/ai/dedupe";
import { slidesIn } from "@/lib/ai/pipeline";

describe("cosine similarity", () => {
  it("is 1 for identical direction, 0 for orthogonal", () => {
    expect(cosine([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
});

describe("embedding de-duplication", () => {
  const items = [
    { id: "a", importance: 3 },
    { id: "b", importance: 5 }, // near-duplicate of a, more important
    { id: "c", importance: 4 },
  ];
  const vecs = [
    [1, 0, 0],
    [0.99, 0.05, 0], // cos(a,b) ≈ 0.9987 > 0.92
    [0, 1, 0],
  ];

  it("drops the less important of two near-identical cards and keeps order", () => {
    expect(dedupeByEmbedding(items, vecs, (x) => x.importance).map((x) => x.id)).toEqual(["b", "c"]);
  });

  it("keeps cards at or below the 0.92 threshold", () => {
    const v = [
      [1, 0],
      [0.92, Math.sqrt(1 - 0.92 ** 2)], // cos = exactly 0.92
    ];
    expect(dedupeByEmbedding([1, 2], v, () => 1)).toEqual([1, 2]);
  });

  it("drops cards just above the threshold", () => {
    const v = [
      [1, 0],
      [0.93, Math.sqrt(1 - 0.93 ** 2)],
    ];
    expect(dedupeByEmbedding([1, 2], v, () => 1)).toEqual([1]);
  });

  it("throws if lengths differ", () => {
    expect(() => dedupeByEmbedding([1], [], () => 1)).toThrow();
  });

  it("removes exact duplicates ignoring case and punctuation", () => {
    const cards = [
      { front: "Stack", back: "LIFO structure." },
      { front: "stack", back: "LIFO structure" },
      { front: "Queue", back: "FIFO structure" },
    ];
    expect(dropExactDuplicates(cards)).toHaveLength(2);
  });
});

describe("cap and sort", () => {
  const c = (topic: string, sourcePage: number, importance: number) => ({ topic, sourcePage, importance });

  it("orders topics by first appearance, then by slide", () => {
    const sorted = capAndSort([c("Queues", 9, 3), c("Stacks", 4, 3), c("Queues", 8, 3), c("Stacks", 2, 3)]);
    expect(sorted.map((x) => `${x.topic}:${x.sourcePage}`)).toEqual(["Stacks:2", "Stacks:4", "Queues:8", "Queues:9"]);
  });

  it("caps to the most important cards", () => {
    const cards = Array.from({ length: 70 }, (_, i) => c("T", i + 1, i < 10 ? 1 : 4));
    const out = capAndSort(cards, 60);
    expect(out).toHaveLength(60);
    expect(out.every((x) => x.importance === 4)).toBe(true);
  });
});

describe("citation check helper", () => {
  it("collects slide numbers from [Slide N] markers", () => {
    expect([...slidesIn([{ page: 1, content: "[Slide 1]\nx\n\n[Slide 2]\ny" }, { page: 5, content: "[Slide 5]\nz" }])].sort()).toEqual([1, 2, 5]);
  });
});
