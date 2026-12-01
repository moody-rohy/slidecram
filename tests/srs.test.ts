import { describe, expect, it } from "vitest";
import { addDays, dueCount, emptyDeckSrs, nextDue, recordAnswer, reviewQueue, schedule, NEW_PER_DAY } from "@/lib/study/srs";

const T = "2026-12-01";

describe("dates", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-02-27", 3)).toBe("2026-03-02");
  });
});

describe("Leitner scheduling", () => {
  it("moves up a box and spaces reviews out when known", () => {
    let e = schedule(undefined, true, T);
    expect(e).toMatchObject({ box: 1, due: "2026-12-02", reviews: 1, lapses: 0 });
    e = schedule(e, true, "2026-12-02");
    expect(e).toMatchObject({ box: 2, due: "2026-12-05" });
    e = schedule(e, true, "2026-12-05");
    expect(e).toMatchObject({ box: 3, due: "2026-12-12" });
  });

  it("caps at the top box", () => {
    let e = schedule(undefined, true, T);
    for (let i = 0; i < 10; i++) e = schedule(e, true, T);
    expect(e.box).toBe(5);
    expect(e.due).toBe(addDays(T, 35));
  });

  it("drops to box 1 and counts a lapse when missed", () => {
    let e = schedule(undefined, true, T);
    e = schedule(e, true, T);
    e = schedule(e, false, T);
    expect(e).toMatchObject({ box: 1, due: "2026-12-02", lapses: 1 });
    expect(schedule(undefined, false, T).lapses).toBe(0); // first sight isn't a lapse
  });
});

describe("daily queue", () => {
  const ids = Array.from({ length: 30 }, (_, i) => `c${i}`);

  it("limits new cards per day and puts due cards first", () => {
    let s = emptyDeckSrs();
    const q1 = reviewQueue(ids, s, T);
    expect(q1.due).toEqual([]);
    expect(q1.fresh).toHaveLength(NEW_PER_DAY);

    for (const id of q1.fresh) s = recordAnswer(s, id, true, T);
    expect(reviewQueue(ids, s, T).fresh).toHaveLength(0); // allowance used up today
    const tomorrow = reviewQueue(ids, s, "2026-12-02");
    expect(tomorrow.due).toHaveLength(NEW_PER_DAY);
    expect(tomorrow.fresh).toHaveLength(10);
    expect(dueCount(s, 30, "2026-12-02")).toBe(30);
    expect(dueCount(s, 30, T)).toBe(0);
    expect(nextDue(s, T)).toBe("2026-12-02");
  });

  it("resets the new-card allowance on a new day", () => {
    let s = emptyDeckSrs();
    s = recordAnswer(s, "a", true, T);
    expect(s.newCount).toBe(1);
    s = recordAnswer(s, "b", true, "2026-12-02");
    expect(s).toMatchObject({ newDay: "2026-12-02", newCount: 1 });
  });
});
