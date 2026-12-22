import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { counters, resetTables } from "./fakeSupabase";

vi.mock("@supabase/supabase-js", () => import("./fakeSupabase"));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {} }));
const pipeline = vi.hoisted(() => ({ fail: false }));
vi.mock("@/lib/ai/pipeline", () => ({
  PipelineError: class extends Error {},
  runPipeline: async () => {
    if (pipeline.fail) throw new Error("AI down");
    return { model: "fake", skippedConcepts: 0, cards: [{ front: "a", back: "b", topic: "t", kind: "definition", sourcePage: 1, position: 0 }] };
  },
}));
vi.mock("@/lib/ai/gemini", () => ({ AiError: class extends Error {}, generateJson: async () => ({ data: { pages: [] } }) }));

import { POST as generate } from "@/app/api/generate/route";
import { POST as vision } from "@/app/api/vision/route";

const device = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function post(route: (req: Request) => Promise<Response>, body: object, deviceId: string | null, ip: string) {
  const headers: Record<string, string> = { "x-forwarded-for": ip };
  if (deviceId) headers["x-device-id"] = deviceId;
  const res = await route(new Request("http://localhost/api", { method: "POST", headers, body: JSON.stringify(body) }));
  const text = await res.text(); // also waits for the stream, and so for any refund
  return { status: res.status, message: res.status === 429 ? (JSON.parse(text).error.message as string) : text };
}
const makeDeck = (deviceId: string | null, ip = "1.1.1.1") => post(generate, { title: "L1", totalPages: 1, pages: [{ page: 1, text: "hello" }] }, deviceId, ip);
const readSlide = (deviceId: string, ip = "1.1.1.1") => post(vision, { mode: "ocr", images: [{ page: 1, dataUrl: "data:image/png;base64,AA" }] }, deviceId, ip);

/** Keep going until refused; returns how many got through and why it stopped. */
async function untilRefused(send: (i: number) => Promise<{ status: number; message: string }>, max = 2000) {
  for (let i = 0; i < max; i++) {
    const res = await send(i);
    if (res.status === 429) return { allowed: i, message: res.message };
    expect(res.status).toBe(200);
  }
  throw new Error("never refused");
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "http://localhost");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test");
  vi.stubEnv("DAILY_DECK_CAP", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  pipeline.fail = false;
  resetTables();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("daily deck limits", () => {
  it("gives two devices on one network 5 decks each", async () => {
    for (const d of [1, 2]) {
      const { allowed, message } = await untilRefused(() => makeDeck(device(d)));
      expect(allowed).toBe(5);
      expect(message).toMatch(/this device/i);
    }
  });

  it("stops a script that rotates device ids at 40", async () => {
    const { allowed, message } = await untilRefused((i) => makeDeck(device(i)));
    expect(allowed).toBe(40);
    expect(message).toMatch(/network/i);
    const keys = counters.size;
    await makeDeck(device(999));
    expect(counters.size).toBe(keys); // refused ids don't pile up rows
  });

  it("follows a device across networks", async () => {
    expect((await untilRefused((i) => makeDeck(device(1), `2.2.2.${i}`))).allowed).toBe(5);
  });

  it("caps everyone together at 200 by default, or DAILY_DECK_CAP", async () => {
    const all = await untilRefused((i) => makeDeck(device(i), `3.3.3.${i}`));
    expect(all.allowed).toBe(200);
    expect(all.message).toMatch(/everyone/i);
    resetTables();
    vi.stubEnv("DAILY_DECK_CAP", "3");
    expect((await untilRefused((i) => makeDeck(device(i), `3.3.3.${i}`))).allowed).toBe(3);
  });

  it("falls back to 200 when DAILY_DECK_CAP isn't a number", async () => {
    vi.stubEnv("DAILY_DECK_CAP", "lots");
    expect((await untilRefused((i) => makeDeck(device(i), `3.3.3.${i}`))).allowed).toBe(200);
  });

  it("shares 5 decks between requests from one network that send no valid id", async () => {
    expect((await untilRefused((i) => makeDeck(i % 2 ? null : `fake-${i}`))).allowed).toBe(5);
    expect((await makeDeck(device(1))).status).toBe(200);
  });

  it("gives everything back when making a deck fails", async () => {
    pipeline.fail = true;
    for (let i = 0; i < 8; i++) expect((await makeDeck(device(1))).status).toBe(200);
    expect([...counters.values()].every((n) => n === 0)).toBe(true);
  });

  it("doesn't count refused tries against the network or everyone", async () => {
    for (let i = 0; i < 60; i++) await makeDeck(device(1));
    expect([...counters.values()]).toEqual([5, 5, 5]);
    expect((await makeDeck(device(2))).status).toBe(200);
  });
});

describe("daily slide-reading limits", () => {
  it("scales the same way: 40 per device, 320 per network, 8 per deck overall", async () => {
    const one = await untilRefused(() => readSlide(device(1)));
    expect(one.allowed).toBe(40);
    expect(one.message).toMatch(/this device/i);
    resetTables();
    const network = await untilRefused((i) => readSlide(device(i)));
    expect(network.allowed).toBe(320);
    expect(network.message).toMatch(/network/i);
    resetTables();
    const all = await untilRefused((i) => readSlide(device(i), `4.4.${i >> 8}.${i & 255}`));
    expect(all.allowed).toBe(1600);
    expect(all.message).toMatch(/everyone/i);
  });

  it("doesn't use up deck limits", async () => {
    await untilRefused(() => readSlide(device(1)));
    expect((await makeDeck(device(1))).status).toBe(200);
  });
});
