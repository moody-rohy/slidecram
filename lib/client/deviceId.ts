/**
 * A random id for this browser, so the daily limit is per device rather than
 * per network. It says nothing about the person, and is only sent when making
 * or combining decks. The server stores it hashed, for the daily count.
 */
const KEY = "slidecram:device";
let fallback: string | null = null; // when storage is blocked, lasts until the page is closed

function randomId(): string {
  // crypto.randomUUID only exists on https and localhost.
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

export function deviceHeaders(): { "x-device-id": string } {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = randomId();
      localStorage.setItem(KEY, id);
    }
    return { "x-device-id": id };
  } catch {
    fallback ??= randomId();
    return { "x-device-id": fallback };
  }
}
