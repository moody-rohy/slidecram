import { describe, expect, it } from "vitest";
import { filterPages } from "@/lib/pdf/filter";
import { lectures } from "@/scripts/eval/lectures";
import { adminCards, duplicateCards, lecturePages, missingConcepts, toMarkdown } from "@/scripts/eval/score";

describe.each(lectures)("eval lecture: $id", (lecture) => {
  it("states every expected concept on one slide the filter keeps", async () => {
    const { pages } = await lecturePages(lecture);
    const { kept } = filterPages(pages);
    expect(missingConcepts(lecture.expected, kept.map((p) => ({ front: "", back: p.text })))).toEqual([]);
  });

  it("uses each admin pattern", async () => {
    const all = (await lecturePages(lecture)).pages.map((p) => p.text).join("\n");
    if (lecture.id !== "diagrams") for (const re of lecture.admin) expect(all).toMatch(re);
  });
});

describe("eval scoring", () => {
  it("needs all patterns on the same card", () => {
    const expected = [{ name: "Osmosis", match: [/osmosis/i, /water/i] }];
    expect(missingConcepts(expected, [{ front: "Osmosis", back: "?" }, { front: "Water", back: "wet" }])).toEqual(["Osmosis"]);
    expect(missingConcepts(expected, [{ front: "Osmosis", back: "Net movement of water" }])).toEqual([]);
  });

  it("finds admin and duplicate cards", () => {
    const cards = [{ front: "Stack", back: "LIFO" }, { front: "Exam", back: "Worth 50%" }, { front: "A stack is", back: "LIFO" }];
    expect(adminCards([/50%/], cards)).toEqual([cards[1]]);
    expect(duplicateCards(cards, [[1, 0], [0, 1], [0.99, 0.1]])).toEqual([cards[2]]);
  });

  it("reports totals and the cards that went wrong", () => {
    const md = toMarkdown(
      [
        { id: "a", cards: 10, expected: 4, missing: ["X"], judged: 10, unsupported: [{ front: "Q", reason: "made up" }], leaked: [], duplicates: [], skippedConcepts: 0, seconds: 20, calls: 9 },
        { id: "b", cards: 5, expected: 4, missing: [], judged: 0, unsupported: [], leaked: [], duplicates: [], skippedConcepts: 5, seconds: 10, calls: 3 },
      ],
      { date: "2026-12-22", models: "fake" },
    );
    expect(md).toContain("| a | 75% (3/4) | 90% (9/10) | 0 | 0 | 10 | 0 | 20 s | 9 |");
    expect(md).toContain("| **All** | 88% (7/8) | 90% (9/10) | 0 | 0 | 15 | 5 | 30 s | 12 |");
    expect(md).toContain('"Q" (made up)');
    expect(md).toContain("Not judged: 5 cards");
  });
});
