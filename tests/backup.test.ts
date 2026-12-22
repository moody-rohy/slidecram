import { beforeEach, describe, expect, it } from "vitest";
import { createBackup, restoreBackup } from "@/lib/client/backup";
import { getEditToken, saveEditToken } from "@/lib/client/editTokens";
import { listMyDecks, rememberDeck } from "@/lib/client/myDecks";
import { loadDeckSrs, saveDeckSrs } from "@/lib/client/srsStore";
import { emptyDeckSrs, mergeDeckSrs, type DeckSrs } from "@/lib/study/srs";

let store: Map<string, string>;
let full = false;
beforeEach(() => {
  store = new Map();
  full = false;
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error("QuotaExceededError");
      store.set(k, v);
    },
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  };
  (globalThis as unknown as { window: EventTarget }).window = new EventTarget();
});

const uuid = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const token = (c: string) => c.repeat(32);
const deck = (n: number, over = {}) => ({ id: uuid(n), title: `Deck ${n}`, cardCount: 10, createdAt: "2026-12-01T00:00:00.000Z", expiresAt: "2099-01-01T00:00:00.000Z", ...over });
const entry = (reviews: number, box = 2, due = "2026-12-25") => ({ box, due, reviews, lapses: 0 });
const srs = (cards: DeckSrs["cards"], newDay = "2026-12-22", newCount = 1): DeckSrs => ({ cards, newDay, newCount });

describe("backup and restore", () => {
  it("moves decks, progress and edit keys to an empty device", () => {
    rememberDeck(deck(1));
    rememberDeck(deck(2));
    saveEditToken(uuid(1), token("a"));
    saveDeckSrs(uuid(1), srs({ [uuid(91)]: entry(3) }));
    const file = createBackup();
    const before = listMyDecks();
    store.clear();

    expect(restoreBackup(file)).toEqual({ added: 2, updated: 0, noRoom: 0 });
    expect(listMyDecks()).toEqual(before);
    expect(getEditToken(uuid(1))).toBe(token("a"));
    expect(getEditToken(uuid(2))).toBeNull();
    expect(loadDeckSrs(uuid(1)).cards[uuid(91)]).toEqual(entry(3));
  });

  it("carries the exam date over, and keeps this device's own date if it has one", () => {
    rememberDeck(deck(1));
    saveDeckSrs(uuid(1), { ...emptyDeckSrs(), exam: "2027-01-10" });
    const file = createBackup();
    store.clear();
    const now = Date.parse("2026-12-22T12:00:00");
    saveDeckSrs(uuid(1), srs({ [uuid(91)]: entry(6, 5, "2027-01-20") }));
    restoreBackup(file, now);
    expect(loadDeckSrs(uuid(1)).exam).toBe("2027-01-10");
    expect(loadDeckSrs(uuid(1)).cards[uuid(91)].due < "2027-01-01").toBe(true);
    saveDeckSrs(uuid(1), { ...emptyDeckSrs(), exam: "2027-02-02" });
    restoreBackup(file, now);
    expect(loadDeckSrs(uuid(1)).exam).toBe("2027-02-02");
  });

  it("holds nothing but the decks, progress and edit keys", () => {
    rememberDeck(deck(1));
    store.set("slidecram:device", "secret-device-id");
    expect(createBackup()).not.toContain("secret-device-id");
  });

  it("adds to what is here and never replaces an edit key", () => {
    rememberDeck(deck(1, { title: "From phone" }));
    saveEditToken(uuid(1), token("p"));
    saveDeckSrs(uuid(1), srs({ [uuid(91)]: entry(5), [uuid(92)]: entry(1) }));
    const file = createBackup();
    store.clear();
    rememberDeck(deck(1, { title: "Here" }));
    rememberDeck(deck(3));
    saveEditToken(uuid(1), token("h"));
    saveDeckSrs(uuid(1), srs({ [uuid(92)]: entry(4), [uuid(93)]: entry(1) }));

    expect(restoreBackup(file)).toEqual({ added: 0, updated: 1, noRoom: 0 });
    expect(listMyDecks().map((d) => d.title).sort()).toEqual(["Deck 3", "Here"]);
    expect(getEditToken(uuid(1))).toBe(token("h"));
    const { cards } = loadDeckSrs(uuid(1));
    expect([91, 92, 93].map((n) => cards[uuid(n)].reviews)).toEqual([5, 4, 1]);
  });

  it("says when the list is full, and saves nothing for decks that don't fit", () => {
    rememberDeck(deck(99));
    saveEditToken(uuid(99), token("z"));
    const file = createBackup();
    store.clear();
    for (let i = 1; i <= 50; i++) rememberDeck(deck(i));
    expect(restoreBackup(file)).toEqual({ added: 0, updated: 0, noRoom: 1 });
    expect(listMyDecks()).toHaveLength(50);
    expect(getEditToken(uuid(99))).toBeNull();
  });

  it("leaves out decks that have expired", () => {
    const file = JSON.stringify({ app: "slidecram", version: 1, decks: [deck(1, { createdAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-04-01T00:00:00.000Z" })] });
    expect(() => restoreBackup(file, Date.parse("2026-12-22"))).toThrow(/expired/);
  });

  it("refuses anything that isn't a valid backup and changes nothing", () => {
    const good = { app: "slidecram", version: 1, decks: [deck(1)] };
    const card = (e: unknown, id = uuid(91)) => ({ ...good, decks: [{ ...deck(1), progress: { cards: { [id]: e }, newDay: "", newCount: 0 } }] });
    const bad: unknown[] = [
      {}, [], null, { ...good, app: "other" }, { ...good, version: 2 }, { ...good, decks: [] },
      { ...good, decks: [deck(1, { id: "../../evil" })] },
      { ...good, decks: [deck(1, { title: "x".repeat(500) })] },
      { ...good, decks: [deck(1, { cardCount: -1 })] },
      { ...good, decks: [deck(1, { createdAt: "yesterday" })] },
      { ...good, decks: [deck(1, { editToken: "<script>" })] },
      card(entry(1, 9)), card(entry(1, 2, "2026-99-99")), card(entry(-1)), card(entry(1), "not-a-card"),
    ];
    for (const b of bad) expect(() => restoreBackup(JSON.stringify(b)), JSON.stringify(b)).toThrow(/backup/);
    expect(() => restoreBackup("not json")).toThrow(/backup/);
    expect(() => restoreBackup(" ".repeat(6_000_000))).toThrow(/backup/);
    expect(store.size).toBe(0);
  });

  it("says so when the browser has no space to save it", () => {
    rememberDeck(deck(1));
    const file = createBackup();
    store.clear();
    full = true;
    expect(() => restoreBackup(file)).toThrow(/storage/);
  });
});

describe("merging review progress", () => {
  it("counts today's new cards once and keeps the later day", () => {
    expect(mergeDeckSrs(srs({}, "2026-12-22", 5), srs({}, "2026-12-22", 8)).newCount).toBe(8);
    expect(mergeDeckSrs(srs({}, "2026-12-22", 5), srs({}, "2026-12-20", 20))).toMatchObject({ newDay: "2026-12-22", newCount: 5 });
    expect(mergeDeckSrs(srs({}, "", 0), srs({}, "2026-12-20", 20))).toMatchObject({ newDay: "2026-12-20", newCount: 20 });
  });
});
