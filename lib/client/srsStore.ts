import { useEffect, useState } from "react";
import { dayKey, dueCount, emptyDeckSrs, type DeckSrs } from "@/lib/study/srs";

/** Per-device spaced-repetition state, one localStorage entry per deck. */
const key = (deckId: string) => `slidecram:srs:${deckId}`;

export function loadDeckSrs(deckId: string): DeckSrs {
  try {
    const raw = JSON.parse(localStorage.getItem(key(deckId)) ?? "null");
    return raw && typeof raw === "object" && raw.cards ? { ...emptyDeckSrs(), ...raw } : emptyDeckSrs();
  } catch {
    return emptyDeckSrs();
  }
}

/** False if the browser refused to save it. */
export function saveDeckSrs(deckId: string, state: DeckSrs): boolean {
  try {
    localStorage.setItem(key(deckId), JSON.stringify(state));
    window.dispatchEvent(new Event("slidecram:srs"));
    return true;
  } catch {
    return false;
  }
}

/** Live "due today" count for a deck (null until loaded on the client). */
export function useDueCount(deckId: string, totalCards: number): number | null {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    const load = () => setN(dueCount(loadDeckSrs(deckId), totalCards, dayKey()));
    load();
    window.addEventListener("slidecram:srs", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("slidecram:srs", load);
      window.removeEventListener("storage", load);
    };
  }, [deckId, totalCards]);
  return n;
}
