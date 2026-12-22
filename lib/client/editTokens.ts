/**
 * The deck creator gets a secret edit token. It lives only in their browser's
 * localStorage; anyone else with the share link gets a read-only view.
 */
const key = (deckId: string) => `slidecram:edit:${deckId}`;

/** False if the browser refused to save it. */
export function saveEditToken(deckId: string, token: string): boolean {
  try {
    localStorage.setItem(key(deckId), token);
    return true;
  } catch {
    return false;
  }
}

export function getEditToken(deckId: string): string | null {
  try {
    return localStorage.getItem(key(deckId));
  } catch {
    return null;
  }
}
