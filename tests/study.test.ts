import { describe, expect, it } from "vitest";
import { answerMemorize, buildTest, memorizeScore, rng, shuffle, startMemorize, type StudyCard } from "@/lib/study";

const cards: StudyCard[] = [
  { id: "a", front: "Stack", back: "LIFO", topic: "Linear", sourcePage: 3 },
  { id: "b", front: "Queue", back: "FIFO", topic: "Linear", sourcePage: 4 },
  { id: "c", front: "BST", back: "left < node < right", topic: "Trees", sourcePage: 9 },
  { id: "d", front: "Leaf", back: "node with no children", topic: "Trees", sourcePage: 9 },
  { id: "e", front: "Hash collision", back: "two keys, same index", topic: "Hashing", sourcePage: 7 },
];

describe("shuffle", () => {
  it("is a permutation and deterministic with a seed", () => {
    const s1 = shuffle([1, 2, 3, 4, 5], rng(42));
    const s2 = shuffle([1, 2, 3, 4, 5], rng(42));
    expect(s1).toEqual(s2);
    expect([...s1].sort()).toEqual([1, 2, 3, 4, 5]);
  });
  it("does not mutate the input", () => {
    const input = [1, 2, 3];
    shuffle(input, rng(1));
    expect(input).toEqual([1, 2, 3]);
  });
});

describe("memorize mode", () => {
  it("repeats only missed cards in the next round until all are known", () => {
    let s = startMemorize(["a", "b", "c"]);
    s = answerMemorize(s, true, rng(1)); // a known
    s = answerMemorize(s, false, rng(1)); // b missed
    s = answerMemorize(s, false, rng(1)); // c missed -> round 2
    expect(s.round).toBe(2);
    expect([...s.queue].sort()).toEqual(["b", "c"]);
    s = answerMemorize(s, true, rng(1));
    s = answerMemorize(s, false, rng(1)); // one still missed -> round 3
    expect(s.round).toBe(3);
    expect(s.queue).toHaveLength(1);
    s = answerMemorize(s, true, rng(1));
    expect(s.done).toBe(true);
    expect(s.knownFirstTry).toEqual(["a"]);
    expect([...s.everMissed].sort()).toEqual(["b", "c"]);
    expect(memorizeScore(s, 3)).toBe(33);
  });

  it("finishes in one round when everything is known", () => {
    let s = startMemorize(["a", "b"]);
    s = answerMemorize(s, true);
    s = answerMemorize(s, true);
    expect(s.done).toBe(true);
    expect(memorizeScore(s, 2)).toBe(100);
  });

  it("handles an empty deck and ignores answers after finishing", () => {
    const s = startMemorize([]);
    expect(s.done).toBe(true);
    expect(answerMemorize(s, true)).toBe(s);
    expect(memorizeScore(s, 0)).toBe(0);
  });
});

describe("test mode", () => {
  it("builds questions with the right answer among unique options", () => {
    const qs = buildTest(cards, 10, rng(7));
    expect(qs).toHaveLength(5);
    for (const q of qs) {
      const card = cards.find((c) => c.id === q.cardId)!;
      expect(q.prompt).toBe(card.front);
      expect(q.options[q.answerIndex]).toBe(card.back);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options.length).toBe(4);
    }
  });

  it("prefers distractors from the same topic", () => {
    const q = buildTest(cards, 5, rng(3)).find((x) => x.cardId === "c")!;
    expect(q.options).toContain("node with no children");
  });

  it("works with tiny decks", () => {
    const qs = buildTest(cards.slice(0, 2), 5, rng(1));
    expect(qs).toHaveLength(2);
    expect(qs[0].options).toHaveLength(2);
  });
});
