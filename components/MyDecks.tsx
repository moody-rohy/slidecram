"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { forgetDeck, listMyDecks, type SavedDeck } from "@/lib/client/myDecks";

const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** Lists decks made in this browser. Renders nothing until there is one. */
export function MyDecks() {
  const [decks, setDecks] = useState<SavedDeck[] | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const load = () => setDecks(listMyDecks());
    load();
    window.addEventListener("slidecram:my-decks", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("slidecram:my-decks", load);
      window.removeEventListener("storage", load);
    };
  }, []);

  if (!decks || decks.length === 0) return null;
  const shown = showAll ? decks : decks.slice(0, 4);

  return (
    <section aria-labelledby="my-decks" className="mx-auto max-w-6xl px-4 pb-16">
      <div className="flex items-end justify-between gap-4">
        <h2 id="my-decks" className="font-display text-2xl font-bold tracking-tight [font-stretch:88%]">
          Your decks
        </h2>
        <p className="text-sm text-muted">Saved on this device only</p>
      </div>
      <ul className="mt-4 divide-y divide-border rounded-xl border border-border bg-surface">
        {shown.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1">
              <Link href={`/deck/${d.id}`} className="block truncate font-semibold hover:text-accent hover:underline">
                {d.title}
              </Link>
              <p className="text-sm text-muted">
                {d.cardCount} cards, made {fmt(d.createdAt)}
                {d.expiresAt ? `, deleted ${fmt(d.expiresAt)}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link href={`/deck/${d.id}/study`} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-accent-ink hover:opacity-90">
                Study
              </Link>
              <Link href={`/deck/${d.id}`} className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-surface-2">
                Open
              </Link>
              <button
                type="button"
                onClick={() => forgetDeck(d.id)}
                className="rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-text"
                aria-label={`Remove ${d.title} from this list`}
                title="Remove from this list (the deck itself isn't deleted)"
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
      {decks.length > 4 && (
        <button type="button" onClick={() => setShowAll((s) => !s)} className="mt-3 text-sm font-semibold text-accent hover:underline">
          {showAll ? "Show fewer" : `Show all ${decks.length} decks`}
        </button>
      )}
    </section>
  );
}
