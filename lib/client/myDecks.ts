/**
 * "My decks": the decks this browser created, kept in localStorage so the
 * homepage can list them. Nothing leaves the device; clearing site data
 * clears the list (the decks themselves still expire after 30 days).
 */

export interface SavedDeck {
  id: string;
  title: string;
  cardCount: number;
  createdAt: string;
  expiresAt: string | null;
}

const KEY = "slidecram:my-decks";
const MAX = 50;

function read(): SavedDeck[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((d) => d && typeof d.id === "string") : [];
  } catch {
    return [];
  }
}

function write(decks: SavedDeck[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(decks.slice(0, MAX)));
    window.dispatchEvent(new Event("slidecram:my-decks"));
  } catch {}
}

/** Decks that haven't expired yet, newest first. Expired ones are pruned. */
export function listMyDecks(now = Date.now()): SavedDeck[] {
  const all = read();
  const live = all.filter((d) => !d.expiresAt || new Date(d.expiresAt).getTime() > now);
  if (live.length !== all.length) write(live);
  return live.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Add or update a deck (keeps its original position by createdAt). */
export function rememberDeck(deck: SavedDeck) {
  const others = read().filter((d) => d.id !== deck.id);
  write([deck, ...others]);
}

export function forgetDeck(id: string) {
  write(read().filter((d) => d.id !== id));
}
