/**
 * Spaced repetition: a Leitner-box scheduler.
 *
 * Every card sits in a box from 1 to 5. Knowing it moves it up a box and
 * pushes its next review further out (1, 3, 7, 16, 35 days); missing it
 * drops it back to box 1 (review tomorrow). New cards are introduced at
 * most NEW_PER_DAY per deck per day so a 60-card deck doesn't arrive all at once.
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

/** Schedule a card after its first answer in a session. */
export function schedule(entry: SrsEntry | undefined, knew: boolean, today: string): SrsEntry {
  const prev = entry ?? { box: 0, due: today, reviews: 0, lapses: 0 };
  const box = knew ? Math.min(MAX_BOX, Math.max(1, prev.box + 1)) : 1;
  return {
    box,
    due: addDays(today, INTERVAL_DAYS[box - 1]),
    reviews: prev.reviews + 1,
    lapses: prev.lapses + (knew || prev.box === 0 ? 0 : 1),
  };
}

/** How many new cards may still be introduced today. */
export function newAllowance(state: DeckSrs, today: string): number {
  return Math.max(0, NEW_PER_DAY - (state.newDay === today ? state.newCount : 0));
}

/** Cards to review today: everything due, then new cards up to today's allowance. */
export function reviewQueue(cardIds: string[], state: DeckSrs, today: string): { due: string[]; fresh: string[] } {
  const due = cardIds.filter((id) => state.cards[id] && state.cards[id].due <= today).sort((a, b) => state.cards[a].due.localeCompare(state.cards[b].due));
  const fresh = cardIds.filter((id) => !state.cards[id]).slice(0, newAllowance(state, today));
  return { due, fresh };
}

/** Due-today count when only the number of cards is known (homepage summary). */
export function dueCount(state: DeckSrs, totalCards: number, today: string): number {
  const seen = Object.values(state.cards);
  const due = seen.filter((e) => e.due <= today).length;
  const unseen = Math.max(0, totalCards - seen.length);
  return due + Math.min(unseen, newAllowance(state, today));
}

/** Record a first answer: schedules the card and counts it if it was new. */
export function recordAnswer(state: DeckSrs, cardId: string, knew: boolean, today: string): DeckSrs {
  const isNew = !state.cards[cardId];
  const sameDay = state.newDay === today;
  return {
    cards: { ...state.cards, [cardId]: schedule(state.cards[cardId], knew, today) },
    newDay: today,
    newCount: (sameDay ? state.newCount : 0) + (isNew ? 1 : 0),
  };
}

/** Combine progress from two devices: each card keeps the side with more reviews (`a` on a tie). */
export function mergeDeckSrs(a: DeckSrs, b: DeckSrs): DeckSrs {
  const cards = { ...a.cards };
  for (const [id, entry] of Object.entries(b.cards)) if (!cards[id] || entry.reviews > cards[id].reviews) cards[id] = entry;
  if (a.newDay === b.newDay) return { cards, newDay: a.newDay, newCount: Math.max(a.newCount, b.newCount) };
  const later = a.newDay > b.newDay ? a : b;
  return { cards, newDay: later.newDay, newCount: later.newCount };
}

/** Earliest upcoming review after today, for "all caught up" messages. */
export function nextDue(state: DeckSrs, today: string): string | null {
  const upcoming = Object.values(state.cards)
    .map((e) => e.due)
    .filter((d) => d > today)
    .sort();
  return upcoming[0] ?? null;
}
