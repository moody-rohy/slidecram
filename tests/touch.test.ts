import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteExpiredRows, resetTables, tables } from "./fakeSupabase";

vi.mock("@supabase/supabase-js", () => import("./fakeSupabase"));

import { createDeck, getDeck } from "@/lib/db";
import { POST } from "@/app/api/decks/[id]/touch/route";

const DAY = 24 * 3600 * 1000;
const START = Date.parse("2026-12-22T00:00:00Z");
const goToDay = (n: number) => vi.setSystemTime(START + n * DAY);
const newDeck = () => createDeck({ title: "Lecture 1", pageCount: 10, editToken: "t", promptVersions: {} });
const touch = (id: string) => POST(new Request(`http://localhost/api/decks/${id}/touch`, { method: "POST" }), { params: Promise.resolve({ id }) });
const daysLeft = (iso: string) => (Date.parse(iso) - Date.now()) / DAY;

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "http://localhost");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test");
  vi.useFakeTimers({ toFake: ["Date"] });
  goToDay(0);
  resetTables();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("keeping used decks alive", () => {
  it("starts new decks at 90 days, even while the database default is still 30", async () => {
    const id = await newDeck();
    expect(daysLeft((await getDeck(id))!.expiresAt!)).toBe(90);
  });

  it("keeps a deck opened on day 29, and regularly after that, past day 100", async () => {
    const id = await newDeck();
    for (const day of [29, 45, 60, 75, 90, 100]) {
      goToDay(day);
      deleteExpiredRows();
      expect((await touch(id)).status, `day ${day}`).toBe(200);
    }
    expect(await getDeck(id)).not.toBeNull();
  });

  it("deletes a deck nobody opens", async () => {
    const id = await newDeck();
    goToDay(89);
    deleteExpiredRows();
    expect(await getDeck(id)).not.toBeNull();
    goToDay(91);
    deleteExpiredRows();
    expect(await getDeck(id)).toBeNull();
  });

  it("only extends when less than 60 days remain", async () => {
    const id = await newDeck();
    goToDay(29); // 61 days left
    expect(daysLeft((await (await touch(id)).json()).expiresAt)).toBe(61);
    goToDay(31); // 59 days left
    expect(daysLeft((await (await touch(id)).json()).expiresAt)).toBe(90);
  });

  it("extends decks made under the old 30-day rule", async () => {
    const id = await newDeck();
    tables.decks[0].expires_at = new Date(START + 30 * DAY).toISOString();
    goToDay(29);
    expect(daysLeft((await (await touch(id)).json()).expiresAt)).toBe(90);
  });

  it("never gives a deck without an expiry one", async () => {
    const id = await newDeck();
    tables.decks[0].expires_at = null;
    goToDay(200);
    expect((await (await touch(id)).json()).expiresAt).toBeNull();
    expect(tables.decks[0].expires_at).toBeNull();
  });

  it("doesn't revive an expired deck, and rejects unknown ids", async () => {
    const id = await newDeck();
    goToDay(91);
    expect((await touch(id)).status).toBe(404);
    expect((await touch("example")).status).toBe(404);
    expect((await touch("00000000-0000-4000-8000-999999999999")).status).toBe(404);
  });
});
