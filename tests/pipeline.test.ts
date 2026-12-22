import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** What each card-writing call for the batch holding concept 0 does, in order. "ok" once the list runs out. */
const ai = vi.hoisted(() => ({ script: [] as string[], failAll: false, cardCalls: 0, slowMs: 0 }));

vi.mock("@/lib/ai/gemini", () => {
  class AiError extends Error {
    constructor(
      public code: string,
      message: string,
    ) {
      super(message);
    }
  }
  return {
    AiError,
    embed: async (texts: string[]) => texts.map((_, i) => texts.map((__, j) => (i === j ? 1 : 0))),
    generateJson: async ({ schema, user }: { schema: { properties: object }; user: string }) => {
      if ("concepts" in schema.properties)
        return { model: "fake", data: { concepts: Array.from({ length: 12 }, (_, i) => ({ name: `Idea-${i}.`, type: "definition", topic: "T", importance: 3, pages: [1] })) } };
      ai.cardCalls++;
      const ids = Array.from({ length: 12 }, (_, i) => i).filter((i) => user.includes(`Idea-${i}.`));
      const step = ai.failAll ? "timeout" : ids.includes(0) ? (ai.script.shift() ?? "ok") : "ok";
      if (ai.slowMs) vi.setSystemTime(Date.now() + ai.slowMs);
      if (step === "timeout") throw new AiError("upstream", "The AI service had a problem.");
      if (step === "quota") throw new AiError("quota", "The free AI quota is used up.");
      if (step === "invalid") return { model: "fake", data: { wrong: true } };
      return { model: "fake", data: { results: ids.map((id) => ({ concept_id: id, cards: [{ front: `Term ${id}`, back: `Meaning ${id}`, kind: "definition", source_slide: 1 }] })) } };
    },
  };
});

import { MemoryStore, runPipeline } from "@/lib/ai/pipeline";

const run = () =>
  runPipeline({
    title: "L1",
    pages: [{ page: 1, text: "Stacks and queues\nA stack removes the last item first. A queue removes the first item first. Both store items in order." }],
    store: new MemoryStore(),
    onProgress: () => {},
  });

beforeEach(() => Object.assign(ai, { script: [], failAll: false, cardCalls: 0, slowMs: 0 }));
afterEach(() => vi.useRealTimers());

describe("failed card batches", () => {
  it("reports nothing skipped when every batch works", async () => {
    const r = await run();
    expect(r.cards).toHaveLength(12);
    expect(r.skippedConcepts).toBe(0);
    expect(ai.cardCalls).toBe(3);
  });

  it.each(["timeout", "invalid"])("tries a batch again after one %s", async (failure) => {
    ai.script = [failure];
    const r = await run();
    expect(r.cards).toHaveLength(12);
    expect(r.skippedConcepts).toBe(0);
    expect(ai.cardCalls).toBe(4);
  });

  it("tries only once more, then reports the concepts it skipped", async () => {
    ai.script = ["timeout", "invalid"];
    const r = await run();
    expect(r.cards).toHaveLength(7);
    expect(r.skippedConcepts).toBe(5);
    expect(ai.cardCalls).toBe(4);
  });

  it("keeps the deck if the quota runs out during the second try", async () => {
    ai.script = ["timeout", "quota"];
    expect((await run()).skippedConcepts).toBe(5);
  });

  it("still stops straight away when the quota is used up", async () => {
    ai.script = ["quota"];
    await expect(run()).rejects.toMatchObject({ code: "quota" });
  });

  it("doesn't try again when that could run past the server's time limit", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    ai.slowMs = 150_000;
    ai.script = ["timeout"];
    const r = await run();
    expect(r.skippedConcepts).toBe(5);
    expect(ai.cardCalls).toBe(3);
  });

  it("blames the AI, not the slides, when every batch fails", async () => {
    ai.failAll = true;
    await expect(run()).rejects.toMatchObject({ code: "upstream" });
  });
});
