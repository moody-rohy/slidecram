import { describe, expect, it } from "vitest";
import { addDays, daysBetween, dueCount, emptyDeckSrs, examInterval, recordAnswer, reviewQueue, setExamDate, type DeckSrs } from "@/lib/study/srs";

const T = "2026-12-22";
const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);

/** Studies everything offered each day until the exam. Returns the days each card was seen. */
function studyUntil(exam: string, state: DeckSrs, cards: string[], knew: (id: string, day: string) => boolean) {
  const seen: Record<string, string[]> = Object.fromEntries(cards.map((c) => [c, []]));
  for (let day = T; day < exam; day = addDays(day, 1)) {
    const { due, fresh } = reviewQueue(cards, state, day);
    for (const id of [...due, ...fresh]) {
      state = recordAnswer(state, id, knew(id, day), day);
      seen[id].push(day);
    }
  }
  return seen;
}

describe("interval before an exam", () => {
  it("counts whole days, also across a clock change", () => {
    expect(daysBetween("2026-12-22", "2027-01-01")).toBe(10);
    expect(daysBetween("2026-03-01", "2026-04-01")).toBe(31);
    expect(daysBetween("2026-12-22", "2026-12-20")).toBe(-2);
  });

  it("always leaves room for two more reviews before the exam", () => {
    for (let left = 3; left <= 200; left++)
      for (const normal of [1, 3, 7, 16, 35]) {
        const exam = addDays(T, left);
        const first = examInterval(normal, T, exam);
        const second = examInterval(35, addDays(T, first), exam);
        expect(first).toBeGreaterThanOrEqual(1);
        expect(first).toBeLessThanOrEqual(normal);
        expect(first + second).toBeLessThan(left);
      }
  });

  it("changes nothing without an exam, far from it, or after it", () => {
    for (const exam of [undefined, addDays(T, 100), T, addDays(T, -5)]) expect(examInterval(35, T, exam)).toBe(35);
  });
});

describe("a deck with an exam date", () => {
  it.each([3, 4, 5, 7, 14, 30, 90])("brings all 60 new cards back at least twice when the exam is in %i days", (left) => {
    const exam = addDays(T, left);
    for (const knew of [() => true, () => false, (id: string, day: string) => (id.length + Number(day.slice(-2))) % 3 > 0]) {
      const seen = studyUntil(exam, setExamDate(emptyDeckSrs(), exam, T), ids(60), knew);
      for (const days of Object.values(seen)) expect(days.length).toBeGreaterThanOrEqual(3); // first look + 2 returns
    }
  });

  it("pulls back cards already scheduled past the exam, without piling them on one day", () => {
    const cards = Object.fromEntries(ids(60).map((id) => [id, { box: 5, due: addDays(T, 34), reviews: 6, lapses: 0 }]));
    const exam = addDays(T, 21);
    const state = setExamDate({ cards, newDay: "", newCount: 0 }, exam, T);
    const perDay = Map.groupBy(Object.values(state.cards), (c) => c.due);
    expect([...perDay.values()].map((c) => c.length)).toEqual(Array(10).fill(6)); // 60 cards over the 10 days available
    const seen = studyUntil(exam, state, ids(60), () => true);
    for (const days of Object.values(seen)) expect(days.length).toBeGreaterThanOrEqual(2);
  });

  it("leaves cards that already come back in time, and setting the same date again changes nothing", () => {
    const cards = { soon: { box: 1, due: addDays(T, 1), reviews: 1, lapses: 0 }, overdue: { box: 2, due: addDays(T, -3), reviews: 2, lapses: 0 }, late: { box: 5, due: addDays(T, 30), reviews: 6, lapses: 0 } };
    const once = setExamDate({ cards, newDay: "", newCount: 0 }, addDays(T, 21), T);
    expect(once.cards.soon).toEqual(cards.soon);
    expect(once.cards.overdue).toEqual(cards.overdue);
    expect(setExamDate(once, addDays(T, 21), T)).toEqual(once);
  });

  it("keeps the normal 20 new cards a day when there is time, and more when there isn't", () => {
    const far = setExamDate(emptyDeckSrs(), addDays(T, 60), T);
    expect(reviewQueue(ids(60), far, T).fresh).toHaveLength(20);
    let near = setExamDate(emptyDeckSrs(), addDays(T, 4), T);
    expect(reviewQueue(ids(60), near, T).fresh).toHaveLength(30);
    expect(dueCount(near, 60, T)).toBe(30);
    for (const id of ids(30)) near = recordAnswer(near, id, true, T);
    expect(reviewQueue(ids(60), near, T).fresh).toHaveLength(0); // today's share is done
  });

  it("keeps the date while studying and returns to normal when it is removed or has passed", () => {
    const exam = addDays(T, 10);
    let s = setExamDate(emptyDeckSrs(), exam, T);
    s = recordAnswer(s, "a", true, T);
    expect(s.exam).toBe(exam);
    expect(setExamDate(s, null, T).exam).toBeUndefined();
    const old = { ...s, cards: { a: { box: 4, due: T, reviews: 4, lapses: 0 } } };
    expect(recordAnswer(old, "a", true, addDays(T, 11)).cards.a.due).toBe(addDays(T, 46));
  });
});
