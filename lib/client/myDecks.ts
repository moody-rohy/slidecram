/**
 * "My decks": the decks this browser created, kept in localStorage so the
 * homepage can list them. Nothing leaves the device; clearing site data
 * clears the list (the decks themselves are still deleted once unused, see lib/deckExpiry.ts).
 */
import { freshExpiry } from "@/lib/deckExpiry";

export interface SavedDeck {
  id: string;
  title: string;
  cardCount: number;
  createdAt: string;
  expiresAt: string | null;
}

const KEY = "slidecram:my-decks";
export const MAX_MY_DECKS = 50;

/** Entries saved under the old 30-day rule would vanish from the list while the deck still exists. */
function withMinimumLife(d: SavedDeck): SavedDeck {
  const created = Date.parse(d.createdAt);
  if (!d.expiresAt || Number.isNaN(created)) return d;
  const least = freshExpiry(created);
  return Date.parse(d.expiresAt) < Date.parse(least) ? { ...d, expiresAt: least } : d;
}

function read(): SavedDeck[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((d) => d && typeof d.id === "string").map(withMinimumLife) : [];
  } catch {
    return [];
  }
}

/** Replaces the whole list. False if the browser refused to save it. */
export function saveMyDecks(decks: SavedDeck[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(decks.slice(0, MAX_MY_DECKS)));
    window.dispatchEvent(new Event("slidecram:my-decks"));
    return true;
  } catch {
    return false;
  }
}

/** Decks that haven't expired yet, newest first. Expired ones are pruned. */
export function listMyDecks(now = Date.now()): SavedDeck[] {
  const all = read();
  const live = all.filter((d) => !d.expiresAt || new Date(d.expiresAt).getTime() > now);
  if (live.length !== all.length) saveMyDecks(live);
  return live.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Add or update a deck (keeps its original position by createdAt). */
export function rememberDeck(deck: SavedDeck) {
  const others = read().filter((d) => d.id !== deck.id);
  saveMyDecks([deck, ...others]);
}

/** Store a deck's new expiry, if the deck is on this device's list. */
export function updateDeckExpiry(id: string, expiresAt: string | null) {
  const all = read();
  if (all.some((d) => d.id === id)) saveMyDecks(all.map((d) => (d.id === id ? { ...d, expiresAt } : d)));
}

export function forgetDeck(id: string) {
  saveMyDecks(read().filter((d) => d.id !== id));
}
