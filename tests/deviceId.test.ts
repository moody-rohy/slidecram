import { afterEach, describe, expect, it, vi } from "vitest";
import { deviceHeaders } from "@/lib/client/deviceId";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const storage = () => {
  const store = new Map<string, string>();
  return { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
};
afterEach(() => vi.unstubAllGlobals());

describe("device id", () => {
  it("is random per browser and stays the same", () => {
    vi.stubGlobal("localStorage", storage());
    const first = deviceHeaders()["x-device-id"];
    expect(first).toMatch(UUID);
    expect(deviceHeaders()["x-device-id"]).toBe(first);
    vi.stubGlobal("localStorage", storage());
    expect(deviceHeaders()["x-device-id"]).not.toBe(first);
  });

  it("still works when storage is blocked or randomUUID is missing", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
    });
    vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
    const id = deviceHeaders()["x-device-id"];
    expect(id).toMatch(UUID);
    expect(deviceHeaders()["x-device-id"]).toBe(id);
  });
});
