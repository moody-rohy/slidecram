import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTables, tables } from "./fakeSupabase";

vi.mock("@supabase/supabase-js", () => import("./fakeSupabase"));

import { GET } from "@/app/api/decks/[id]/cards/[cardId]/source/route";
import { chunkPages } from "@/lib/pdf/chunk";
import { findSlideText } from "@/lib/pdf/slideText";

describe("finding a slide's text in the stored chunks", () => {
  it("returns only that slide", () => {
    const chunks = ["[Slide 1]\nStacks\nLast in, first out\n\n[Slide 2]\nQueues", "[Slide 12]\nTrees"];
    expect(findSlideText(chunks, 1, "T")).toEqual([{ lecture: null, text: "Stacks\nLast in, first out" }]);
    expect(findSlideText(chunks, 2, "T")).toEqual([{ lecture: null, text: "Queues" }]);
    expect(findSlideText(chunks, 3, "T")).toEqual([]);
  });

  it("joins a long slide that was stored in pieces", () => {
    const text = Array.from({ length: 200 }, (_, i) => `Sentence number ${i} here.`).join(" ");
    const chunks = chunkPages([{ page: 4, text }]).map((c) => c.content);
    expect(chunks.length).toBeGreaterThan(1);
    expect(findSlideText(chunks, 4, "T")[0].text.replace(/\s+/g, " ")).toBe(text);
  });

  it("picks the right lecture in a combined deck", () => {
    const chunks = ["Lecture: Data Structures and Algorithms\n[Slide 3]\nStacks", "Lecture: Networks\n[Slide 3]\nRouters"];
    expect(findSlideText(chunks, 3, "Data Structures and A…: Linear")).toEqual([{ lecture: "Data Structures and Algorithms", text: "Stacks" }]);
    expect(findSlideText(chunks, 3, "Networks: Devices")).toEqual([{ lecture: "Networks", text: "Routers" }]);
    // The topic was renamed, so it could be either: show both, labelled.
    expect(findSlideText(chunks, 3, "Exam topics")).toHaveLength(2);
  });
});

describe("GET /api/decks/[id]/cards/[cardId]/source", () => {
  const deckId = "10000000-0000-4000-8000-000000000001";
  const get = async (cardId: string) => {
    const res = await GET(new Request("http://localhost"), { params: Promise.resolve({ id: deckId, cardId }) });
    return { status: res.status, body: await res.json() };
  };

  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "http://fake");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake");
    resetTables();
    const card = { deck_id: deckId, front: "f", back: "b", topic: "T", kind: "definition", position: 0 };
    tables.decks.push({ id: deckId, title: "L1", page_count: 3, is_example: false, created_at: "", expires_at: null });
    tables.cards.push({ ...card, id: "a", source_page: 2 }, { ...card, id: "mine", source_page: 0 }, { ...card, id: "gone", source_page: 9 });
    tables.chunks.push({ id: 1, deck_id: deckId, page: 1, content: "[Slide 1]\nOne\n\n[Slide 2]\nTwo", embedding: "[0.123]" });
  });

  it("returns the slide's text and never the embedding", async () => {
    const { status, body } = await get("a");
    expect(status).toBe(200);
    expect(body).toEqual({ page: 2, slides: [{ lecture: null, text: "Two" }] });
  });

  it("gives 404 for hand-written cards, missing slides, missing cards and expired decks", async () => {
    for (const id of ["mine", "gone", "nope"]) expect((await get(id)).status).toBe(404);
    tables.decks[0].expires_at = new Date(Date.now() - 1000).toISOString();
    expect((await get("a")).status).toBe(404);
  });
});
