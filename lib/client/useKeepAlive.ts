"use client";

import { useEffect, useState } from "react";
import { updateDeckExpiry } from "./myDecks";

/**
 * Tells the server this deck is in use, which extends it when it's getting
 * old, and returns the current expiry. Failure is fine (offline, say): the
 * next visit tries again.
 */
export function useKeepAlive(deckId: string, initial: string | null): string | null {
  const [expiresAt, setExpiresAt] = useState(initial);
  useEffect(() => {
    if (deckId === "example") return;
    let active = true;
    fetch(`/api/decks/${deckId}/touch`, { method: "POST" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { expiresAt: string | null } | null) => {
        if (!body) return;
        updateDeckExpiry(deckId, body.expiresAt);
        if (active) setExpiresAt(body.expiresAt);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [deckId]);
  return expiresAt;
}
