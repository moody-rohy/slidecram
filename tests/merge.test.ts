import { beforeEach, describe, expect, it, vi } from "vitest";
import { missingColumns, resetTables, tables } from "./fakeSupabase";

vi.mock("@supabase/supabase-js", () => import("./fakeSupabase"));
// One axis per card, so no two cards look alike.
vi.mock("@/lib/ai/gemini", () => ({
  AiError: class extends Error {},
  embed: async (texts: string[]) => texts.map((_, i) => texts.map((__, j) => (i === j ? 1 : 0))),
}));

import { POST } from "@/app/api/decks/merge/route";
import { getDeck, insertCards } from "@/lib/db";

const lectureId = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function addLecture(n: number, count: number, importance: (i: number) => number | null = () => null) {
  tables.decks.push({ id: lectureId(n), title: `L${n}`, page_count: 10, is_example: false, created_at: new Date().toISOString(), expires_at: null });
  for (let i = 0; i < count; i++)
    tables.cards.push({ id: `${n}-${i}`, deck_id: lectureId(n), front: `L${n} term ${i}`, back: `L${n} meaning ${i}`, topic: "T", kind: "definition", source_page: i + 1, position: i, importance: importance(i) });
}

async function combine(...ns: number[]) {
  const res = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ ids: ns.map(lectureId) }) }));
  expect(res.status).toBe(200);
  const body = await res.json();
  return { body, rows: tables.cards.filter((c) => c.deck_id === body.deckId) };
}
const lectureOf = (r: Record<string, unknown>) => String(r.front).split(" ")[0];

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "http://fake");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake");
  resetTables();
  missingColumns.clear();
});

describe("combining decks", () => {
  it("gives every lecture a fair share and says how many cards were left out", async () => {
    for (const n of [1, 2, 3, 4, 5]) addLecture(n, 60);
    const { body, rows } = await combine(1, 2, 3, 4, 5);
    expect(rows).toHaveLength(150);
    for (const n of [1, 2, 3, 4, 5]) expect(rows.filter((r) => lectureOf(r) === `L${n}`)).toHaveLength(30);
    expect(body).toMatchObject({ cardCount: 150, leftOut: 150 });
    // Back in lecture order, then slide order.
    expect(rows.map((r) => [Number(lectureOf(r).slice(1)), r.source_page as number])).toEqual(
      rows.map((r) => [Number(lectureOf(r).slice(1)), r.source_page as number]).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    );
    expect(rows.map((r) => r.position)).toEqual(rows.map((_, i) => i));
  });

  it("keeps the most important cards of each lecture, and their importance", async () => {
    // The important cards come last in the lecture.
    for (const n of [1, 2, 3]) addLecture(n, 60, (i) => (i >= 10 ? 5 : 1));
    const { rows } = await combine(1, 2, 3);
    expect(rows).toHaveLength(150);
    expect(rows.every((r) => r.importance === 5)).toBe(true);
  });

  it("leaves nothing out when everything fits", async () => {
    addLecture(1, 3);
    addLecture(2, 4);
    const { body, rows } = await combine(1, 2);
    expect(rows).toHaveLength(7);
    expect(body.leftOut).toBe(0);
  });

  it("works before the importance column exists", async () => {
    missingColumns.add("importance");
    addLecture(1, 100);
    addLecture(2, 100);
    const { rows } = await combine(1, 2);
    expect(rows.filter((r) => lectureOf(r) === "L2")).toHaveLength(75);
    expect("importance" in rows[0]).toBe(false);
  });
});

describe("card importance", () => {
  it("is saved with new cards but not sent to the browser", async () => {
    addLecture(1, 0);
    await insertCards(lectureId(1), [{ front: "a", back: "b", topic: "t", kind: "definition", sourcePage: 1, position: 0, importance: 4 }]);
    expect(tables.cards[0].importance).toBe(4);
    expect((await getDeck(lectureId(1)))!.cards[0]).not.toHaveProperty("importance");
  });
});
