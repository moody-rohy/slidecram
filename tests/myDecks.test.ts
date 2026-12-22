import { beforeEach, describe, expect, it } from "vitest";
import { forgetDeck, listMyDecks, rememberDeck, updateDeckExpiry } from "@/lib/client/myDecks";

beforeEach(() => {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  };
  (globalThis as unknown as { window: EventTarget }).window = new EventTarget();
});

const deck = (id: string, createdAt: string, expiresAt: string | null = "2099-01-01T00:00:00Z") => ({ id, title: `Deck ${id}`, cardCount: 10, createdAt, expiresAt });

describe("my decks (local list)", () => {
  it("lists newest first and updates without duplicating", () => {
    rememberDeck(deck("a", "2026-12-01T01:00:00Z"));
    rememberDeck(deck("b", "2026-12-01T02:00:00Z"));
    rememberDeck({ ...deck("a", "2026-12-01T01:00:00Z"), cardCount: 12 });
    const list = listMyDecks();
    expect(list.map((d) => d.id)).toEqual(["b", "a"]);
    expect(list[1].cardCount).toBe(12);
  });

  it("drops expired decks and forgets on request", () => {
    rememberDeck(deck("old", "2026-08-01T00:00:00Z", "2026-10-30T00:00:00Z"));
    rememberDeck(deck("new", "2026-12-01T00:00:00Z"));
    expect(listMyDecks(Date.parse("2026-12-01T00:00:00Z")).map((d) => d.id)).toEqual(["new"]);
    forgetDeck("new");
    expect(listMyDecks()).toEqual([]);
  });

  it("keeps showing decks saved under the old 30-day rule until day 90", () => {
    rememberDeck(deck("a", "2026-12-01T00:00:00Z", "2026-12-31T00:00:00Z"));
    expect(listMyDecks(Date.parse("2027-01-15T00:00:00Z"))[0].expiresAt).toBe("2027-03-01T00:00:00.000Z");
    expect(listMyDecks(Date.parse("2027-03-02T00:00:00Z"))).toEqual([]);
  });

  it("updates the saved expiry only for decks on the list", () => {
    rememberDeck(deck("a", "2026-12-01T00:00:00Z", "2027-03-01T00:00:00Z"));
    updateDeckExpiry("a", "2027-04-30T00:00:00Z");
    updateDeckExpiry("stranger", "2027-04-30T00:00:00Z");
    expect(listMyDecks(Date.parse("2027-04-01T00:00:00Z"))).toEqual([deck("a", "2026-12-01T00:00:00Z", "2027-04-30T00:00:00Z")]);
  });

  it("survives corrupted storage", () => {
    localStorage.setItem("slidecram:my-decks", "{not json");
    expect(listMyDecks()).toEqual([]);
  });
});
