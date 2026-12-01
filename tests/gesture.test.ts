import { describe, expect, it } from "vitest";
import { decideSwipe, project, releaseVelocity, rubberband } from "@/lib/study/gesture";

describe("momentum projection", () => {
  it("matches Apple's exponential-decay formula", () => {
    expect(project(1000)).toBeCloseTo((1 * 0.998) / 0.002, 5); // 499px for 1000px/s
    expect(project(0)).toBe(0);
    expect(project(-500)).toBeCloseTo(-249.5, 5);
  });
});

describe("rubber-banding", () => {
  it("follows less the further you pull, and keeps direction", () => {
    const w = 400;
    const a = rubberband(50, w);
    const b = rubberband(200, w);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(50);
    expect(b - a).toBeLessThan(150); // diminishing returns
    expect(rubberband(-50, w)).toBeCloseTo(-a);
    expect(Math.abs(rubberband(10_000, w))).toBeLessThan(w); // never escapes the bound
  });
});

describe("release velocity", () => {
  it("uses only the recent samples", () => {
    const samples = [
      { x: 0, t: 0 },
      { x: 5, t: 200 }, // old, slow
      { x: 15, t: 250 },
      { x: 45, t: 300 },
    ];
    expect(releaseVelocity(samples)).toBeCloseTo(((45 - 5) / 100) * 1000);
  });
  it("is zero without movement data", () => {
    expect(releaseVelocity([{ x: 3, t: 10 }])).toBe(0);
  });
});

describe("swipe decision", () => {
  const w = 400;
  it("commits on a long drag or a short flick, not a slow nudge", () => {
    expect(decideSwipe(250, 0, w)).toBe("right");
    expect(decideSwipe(60, 900, w)).toBe("right"); // flick: 60 + 449 > 200
    expect(decideSwipe(-60, -900, w)).toBe("left");
    expect(decideSwipe(120, 50, w)).toBeNull(); // 120 + 25 < 200
  });
  it("lets a flick back cancel a drag", () => {
    expect(decideSwipe(180, -500, w)).toBeNull(); // 180 - 249.5 = -69.5: returns to centre
    expect(decideSwipe(180, -900, w)).toBe("left"); // a hard flick back throws it the other way
  });
});
