/**
 * How long decks live. A deck starts with 90 days; opening it when less than
 * 60 remain puts it back to 90. So a deck in use is never deleted, and an
 * unused one is gone 60 to 90 days after it was last opened.
 */
const DAY_MS = 24 * 3600 * 1000;
export const DECK_LIFETIME_DAYS = 90;
export const EXTEND_BELOW_DAYS = 60;

export const daysAfter = (from: number, days: number): string => new Date(from + days * DAY_MS).toISOString();
export const freshExpiry = (now = Date.now()): string => daysAfter(now, DECK_LIFETIME_DAYS);
