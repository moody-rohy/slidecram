import { describe, expect, it } from "vitest";
import { prompts, promptVersions, render } from "@/lib/prompts";
import { CardsResponse, ClozeSchema, GeneratedCardSchema, parseEach } from "@/lib/ai/schemas";

describe("prompt templates", () => {
  it("fill placeholders and fail loudly on missing ones", () => {
    expect(render("Hi {{name}}", { name: "Moody" })).toBe("Hi Moody");
    expect(() => render("Hi {{name}}", {})).toThrow(/name/);
  });

  it("render every template without leftover placeholders", () => {
    const concepts = render(prompts.concepts.system, { maxConcepts: 40, targetConcepts: 27 }) + render(prompts.concepts.user, { title: "t", outline: "o" });
    const block = render(prompts.cards.conceptBlock, { id: 1, name: "n", type: "definition", topic: "t", excerpts: "e" });
    const cards = render(prompts.cards.user, { title: "t", blocks: block });
    const regen = render(prompts.regenerate.user, { front: "f", back: "b", excerpts: "e" });
    const cardsSystem = render(prompts.cards.system, { clozeRule: prompts.cards.clozeOn });
    for (const s of [concepts, cards, regen, cardsSystem, prompts.regenerate.system]) expect(s).not.toMatch(/\{\{/);
  });

  it("are versioned", () => {
    expect(promptVersions).toEqual({ concepts: "concepts.v2", cards: "cards.v2", regenerate: "regenerate.v1", vision: "vision.v1" });
  });
});

describe("LLM output validation", () => {
  it("accepts null cards (unsupported concept) and drops invalid cards", () => {
    const parsed = CardsResponse.parse({
      results: [
        { concept_id: 0, cards: null },
        { concept_id: 1, cards: [{ front: "Stack", back: "LIFO", kind: "definition", source_slide: 3 }, { front: "", back: "x", kind: "definition", source_slide: 3 }] },
      ],
    });
    expect(parsed.results[0].cards).toBeNull();
    expect(parseEach(GeneratedCardSchema, parsed.results[1].cards!)).toHaveLength(1);
  });

  it("accepts cloze cards only when they contain the blank", () => {
    expect(ClozeSchema.safeParse({ front: "A ____ is a LIFO collection.", back: "stack", source_slide: 8 }).success).toBe(true);
    expect(ClozeSchema.safeParse({ front: "A stack is a LIFO collection.", back: "stack", source_slide: 8 }).success).toBe(false);
  });

  it("falls back to 'definition' for an unknown card kind", () => {
    expect(GeneratedCardSchema.parse({ front: "a", back: "b", kind: "weird", source_slide: "4" })).toMatchObject({ kind: "definition", source_slide: 4 });
  });
});
