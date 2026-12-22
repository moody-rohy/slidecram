import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTables, tables } from "./fakeSupabase";

vi.mock("@supabase/supabase-js", () => import("./fakeSupabase"));

import { POST as addCard } from "@/app/api/decks/[id]/cards/route";
import { POST as regenerate } from "@/app/api/decks/[id]/cards/[cardId]/regenerate/route";
import { sourceLabel } from "@/lib/cardSource";
import { MAX_DECK_CARDS, sha256 } from "@/lib/db";
import { EXPORTS } from "@/lib/export";

const deckId = "10000000-0000-4000-8000-000000000001";
const card = (position: number) => ({ id: `c${position}`, deck_id: deckId, front: "f", back: "b", topic: "T", kind: "definition", source_page: 3, position });

async function add(body: unknown, token = "secret") {
  const req = new Request("http://localhost/api", { method: "POST", headers: { "x-edit-token": token }, body: JSON.stringify(body) });
  const res = await addCard(req, { params: Promise.resolve({ id: deckId }) });
  return { status: res.status, body: await res.json() };
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "http://fake");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake");
  resetTables();
  tables.decks.push({ id: deckId, title: "L1", edit_token_hash: sha256("secret"), expires_at: null, regen_count: 0 });
  tables.cards.push(card(0), card(7));
});

describe("adding my own card", () => {
  it("puts it at the end of the deck, marked as added by hand", async () => {
    const { status, body } = await add({ front: " Big-O ", back: "Growth rate", topic: "Speed" });
    expect(status).toBe(201);
    expect(body.card).toMatchObject({ front: "Big-O", back: "Growth rate", topic: "Speed", kind: "definition", sourcePage: 0, position: 8 });
    expect(body.card.id).toBeTruthy();
    expect(tables.cards).toHaveLength(3);
  });

  it("uses a default topic", async () => {
    expect((await add({ front: "a", back: "b" })).body.card.topic).toBe("My cards");
  });

  it("needs the edit token", async () => {
    expect((await add({ front: "a", back: "b" }, "wrong")).status).toBe(403);
    expect(tables.cards).toHaveLength(2);
  });

  it.each([{ front: " ", back: "b" }, { front: "a".repeat(201), back: "b" }, { front: "a", back: "b".repeat(601) }, null])("refuses empty or oversized cards", async (body) => {
    expect((await add(body)).status).toBe(400);
    expect(tables.cards).toHaveLength(2);
  });

  it("stops when the deck is full", async () => {
    tables.cards = Array.from({ length: MAX_DECK_CARDS }, (_, i) => card(i));
    const { status, body } = await add({ front: "a", back: "b" });
    expect(status).toBe(409);
    expect(body.error.message).toContain(String(MAX_DECK_CARDS));
  });

  it("can't be regenerated, and doesn't use up a regeneration", async () => {
    const { id } = (await add({ front: "a", back: "b" })).body.card;
    const res = await regenerate(new Request("http://localhost", { method: "POST", headers: { "x-edit-token": "secret" } }), { params: Promise.resolve({ id: deckId, cardId: id }) });
    expect(res.status).toBe(422);
    expect(tables.decks[0].regen_count).toBe(0);
  });

  it("shows no slide number", () => {
    expect(sourceLabel(0)).toBe("Added by you");
    expect(sourceLabel(4)).toBe("Slide 4");
    const csv = EXPORTS.csv.build([{ front: "a", back: "b", topic: "t", sourcePage: 0 }]);
    expect(csv.trim().split(/\r?\n/)[1]).toBe("a,b,t,");
  });
});
