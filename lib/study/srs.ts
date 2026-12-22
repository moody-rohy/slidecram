/**
 * Spaced repetition: a Leitner-box scheduler.
 *
 * Every card sits in a box from 1 to 5. Knowing it moves it up a box and
 * pushes its next review further out (1, 3, 7, 16, 35 days); missing it
 * drops it back to box 1 (review tomorrow). New cards are introduced at
 * most NEW_PER_DAY per deck per day so a 60-card deck doesn't arrive all at once.
 *
 * With an exam date, intervals shrink so each card still comes back at least
 * twice before it, and new cards are introduced early enough for that.
 *
 * Pure functions here; lib/client/srsStore.ts persists the state in
 * localStorage (per device, no account needed).
 */

export const INTERVAL_DAYS = [1, 3, 7, 16, 35] as const; // after landing in box 1..5
export const MAX_BOX = INTERVAL_DAYS.length;
export const NEW_PER_DAY = 20;

export interface SrsEntry {
  box: number; // 1..5
  due: string; // YYYY-MM-DD (local)
  reviews: number;
  lapses: number;
}

export interface DeckSrs {
  cards: Record<string, SrsEntry>;
  newDay: string; // the day newCount refers to
  newCount: number; // new cards introduced on newDay
  exam?: string; // YYYY-MM-DD, optional
}

export const emptyDeckSrs = (): DeckSrs => ({ cards: {}, newDay: "", newCount: 0 });

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

/** Whole calendar days from one day to another (UTC, so clock changes don't matter). */
export function daysBetween(from: string, to: string): number {
  const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/**
 * Days until a card's next review. Going at most halfway to the day before
 * the exam always leaves room for one more review after it.
 */
export function examInterval(normal: number, today: string, exam: string | undefined): number {
  const left = exam ? daysBetween(today, exam) : 0;
  if (left <= 0) return normal; // no exam, or it has passed
  return Math.max(1, Math.min(normal, Math.floor((left - 1) / 2)));
}

/** Schedule a card after its first answer in a session. */
export function schedule(entry: SrsEntry | undefined, knew: boolean, today: string, exam?: string): SrsEntry {
  const prev = entry ?? { box: 0, due: today, reviews: 0, lapses: 0 };
  const box = knew ? Math.min(MAX_BOX, Math.max(1, prev.box + 1)) : 1;
  return {
    box,
    due: addDays(today, examInterval(INTERVAL_DAYS[box - 1], today, exam)),
    reviews: prev.reviews + 1,
    lapses: prev.lapses + (knew || prev.box === 0 ? 0 : 1),
  };
}

/**
 * Set or remove (null) the exam date. Cards due too late to come back twice
 * are brought forward, spread over the days so they don't all land at once.
 */
export function setExamDate(state: DeckSrs, exam: string | null, today: string): DeckSrs {
  if (!exam) {
    const rest = { ...state };
    delete rest.exam;
    return rest;
  }
  const latest = examInterval(Infinity, today, exam);
  const late = Object.entries(state.cards)
    .filter(([, e]) => daysBetween(today, e.due) > latest)
    .sort(([, a], [, b]) => a.box - b.box || a.due.localeCompare(b.due)); // least known first
  const cards = { ...state.cards };
  late.forEach(([id, e], i) => (cards[id] = { ...e, due: addDays(today, 1 + Math.floor((i * latest) / late.length)) }));
  return { ...state, cards, exam };
}

/** How many of the `unseen` cards may still be introduced today. */
export function newAllowance(state: DeckSrs, today: string, unseen: number): number {
  const introduced = state.newDay === today ? state.newCount : 0;
  const left = state.exam ? daysBetween(today, state.exam) : 0;
  // The last day to start a card and still see it twice more is 3 days before the exam.
  const perDay = left > 0 ? Math.max(NEW_PER_DAY, Math.ceil((unseen + introduced) / Math.max(1, left - 2))) : NEW_PER_DAY;
  return Math.max(0, perDay - introduced);
}

/** Cards to review today: everything due, then new cards up to today's allowance. */
export function reviewQueue(cardIds: string[], state: DeckSrs, today: string): { due: string[]; fresh: string[] } {
  const due = cardIds.filter((id) => state.cards[id] && state.cards[id].due <= today).sort((a, b) => state.cards[a].due.localeCompare(state.cards[b].due));
  const unseen = cardIds.filter((id) => !state.cards[id]);
  const fresh = unseen.slice(0, newAllowance(state, today, unseen.length));
  return { due, fresh };
}

/** Due-today count when only the number of cards is known (homepage summary). */
export function dueCount(state: DeckSrs, totalCards: number, today: string): number {
  const seen = Object.values(state.cards);
  const due = seen.filter((e) => e.due <= today).length;
  const unseen = Math.max(0, totalCards - seen.length);
  return due + Math.min(unseen, newAllowance(state, today, unseen));
}

/** Record a first answer: schedules the card and counts it if it was new. */
export function recordAnswer(state: DeckSrs, cardId: string, knew: boolean, today: string): DeckSrs {
  const isNew = !state.cards[cardId];
  const sameDay = state.newDay === today;
  return {
    ...state,
    cards: { ...state.cards, [cardId]: schedule(state.cards[cardId], knew, today, state.exam) },
    newDay: today,
    newCount: (sameDay ? state.newCount : 0) + (isNew ? 1 : 0),
  };
}

/** Combine progress from two devices: each card keeps the side with more reviews (`a` on a tie). `a`'s exam date wins. */
export function mergeDeckSrs(a: DeckSrs, b: DeckSrs): DeckSrs {
  const cards = { ...a.cards };
  for (const [id, entry] of Object.entries(b.cards)) if (!cards[id] || entry.reviews > cards[id].reviews) cards[id] = entry;
  const exam = a.exam ?? b.exam;
  const base = exam ? { cards, exam } : { cards };
  if (a.newDay === b.newDay) return { ...base, newDay: a.newDay, newCount: Math.max(a.newCount, b.newCount) };
  const later = a.newDay > b.newDay ? a : b;
  return { ...base, newDay: later.newDay, newCount: later.newCount };
}

/** Earliest upcoming review after today, for "all caught up" messages. */
export function nextDue(state: DeckSrs, today: string): string | null {
  const upcoming = Object.values(state.cards)
    .map((e) => e.due)
    .filter((d) => d > today)
    .sort();
  return upcoming[0] ?? null;
}
