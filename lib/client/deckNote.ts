/**
 * A one-off message about how a deck was made (such as cards that were left
 * out), shown on the deck page until it is dismissed or the tab is closed.
 */
const key = (deckId: string) => `slidecram:note:${deckId}`;

export function saveDeckNote(deckId: string, note: string) {
  try {
    sessionStorage.setItem(key(deckId), note);
  } catch {}
}

export function getDeckNote(deckId: string): string | null {
  try {
    return sessionStorage.getItem(key(deckId));
  } catch {
    return null;
  }
}

export function clearDeckNote(deckId: string) {
  try {
    sessionStorage.removeItem(key(deckId));
  } catch {}
}
