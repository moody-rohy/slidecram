/**
 * The deck creator gets a secret edit token. It lives only in their browser's
 * localStorage; anyone else with the share link gets a read-only view.
 */
const key = (deckId: string) => `slidecram:edit:${deckId}`;

export function saveEditToken(deckId: string, token: string) {
  try {
    localStorage.setItem(key(deckId), token);
  } catch {}
}

export function getEditToken(deckId: string): string | null {
  try {
    return localStorage.getItem(key(deckId));
  } catch {
    return null;
  }
}
