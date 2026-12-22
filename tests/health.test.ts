import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const probeModels = vi.hoisted(() => vi.fn(async () => ({ "some-model": "ok" })));
vi.mock("@/lib/ai/gemini", () => ({ probeModels }));
vi.mock("@/lib/db", () => ({ db: () => ({ from: () => ({ select: () => ({ limit: async () => ({ error: null }) }) }) }) }));

import { GET } from "@/app/api/health/route";

const SECRET = "correct-horse-battery";
const get = (query = "", secret?: string) => GET(new Request(`http://localhost/api/health${query}`, { headers: secret === undefined ? {} : { "x-health-secret": secret } }));

beforeEach(() => {
  probeModels.mockClear();
  vi.stubEnv("HEALTH_SECRET", SECRET);
});
afterEach(() => vi.unstubAllEnvs());

describe("health check", () => {
  it("stays open without ?ai, and never calls the models", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect((await res.json()).database).toBe("ok");
    expect(probeModels).not.toHaveBeenCalled();
  });

  it.each(["?ai", "?ai=1", "?x=1&ai="])("refuses %s without the right secret", async (query) => {
    for (const secret of [undefined, "", "wrong", `${SECRET}x`]) expect((await get(query, secret)).status).toBe(401);
    expect(probeModels).not.toHaveBeenCalled();
  });

  it("refuses the secret in the URL, where it would end up in logs", async () => {
    expect((await get(`?ai&secret=${SECRET}`)).status).toBe(401);
    expect(probeModels).not.toHaveBeenCalled();
  });

  it("checks the models with the right secret", async () => {
    const res = await get("?ai", SECRET);
    expect(res.status).toBe(200);
    expect((await res.json()).models).toEqual({ "some-model": "ok" });
    expect(probeModels).toHaveBeenCalledTimes(1);
  });

  it.each(["", "   "])("stays locked when HEALTH_SECRET is %j", async (value) => {
    vi.stubEnv("HEALTH_SECRET", value);
    expect((await get("?ai", value)).status).toBe(401);
    expect((await get("?ai")).status).toBe(401);
    expect(probeModels).not.toHaveBeenCalled();
    expect((await get()).status).toBe(200);
  });
});
