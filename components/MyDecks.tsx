"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BackupRestore } from "@/components/BackupRestore";
import { deviceHeaders } from "@/lib/client/deviceId";
import { forgetDeck, listMyDecks, rememberDeck, type SavedDeck } from "@/lib/client/myDecks";
import { saveDeckNote } from "@/lib/client/deckNote";
import { freshExpiry } from "@/lib/deckExpiry";
import { saveEditToken } from "@/lib/client/editTokens";
import { loadDeckSrs } from "@/lib/client/srsStore";
import { dayKey, dueCount } from "@/lib/study/srs";

const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** Lists decks made in this browser. Until there is one, only offers to restore a backup. */
export function MyDecks() {
  const [decks, setDecks] = useState<SavedDeck[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [due, setDue] = useState<Record<string, number>>({});
  const router = useRouter();
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [merging, setMerging] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);

  async function combine() {
    setMerging(true);
    setMergeError(null);
    try {
      const res = await fetch("/api/decks/merge", { method: "POST", headers: { "Content-Type": "application/json", ...deviceHeaders() }, body: JSON.stringify({ ids: picked }) });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Couldn't combine those decks.");
      saveEditToken(body.deckId, body.editToken);
      rememberDeck({
        id: body.deckId,
        title: body.title,
        cardCount: body.cardCount,
        createdAt: new Date().toISOString(),
        expiresAt: freshExpiry(),
      });
      if (body.leftOut > 0)
        saveDeckNote(
          body.deckId,
          `Combined decks hold up to ${body.cardCount} cards, so ${body.leftOut} ${body.leftOut === 1 ? "card was" : "cards were"} left out. Every lecture kept a fair share.`,
        );
      router.push(`/deck/${body.deckId}`);
    } catch (e) {
      setMergeError(e instanceof Error ? e.message : "Couldn't combine those decks.");
      setMerging(false);
    }
  }

  useEffect(() => {
    const load = () => {
      const list = listMyDecks();
      const today = dayKey();
      setDecks(list);
      setDue(Object.fromEntries(list.map((d) => [d.id, dueCount(loadDeckSrs(d.id), d.cardCount, today)])));
    };
    load();
    for (const ev of ["slidecram:my-decks", "slidecram:srs", "storage"]) window.addEventListener(ev, load);
    return () => {
      for (const ev of ["slidecram:my-decks", "slidecram:srs", "storage"]) window.removeEventListener(ev, load);
    };
  }, []);

  if (!decks) return null;
  const shown = showAll || selecting ? decks : decks.slice(0, 4);
  const totalDue = Object.values(due).reduce((a, b) => a + b, 0);
  const decksDue = decks.filter((d) => due[d.id] > 0);

  // BackupRestore stays in one place so its message survives the first deck appearing.
  return (
    <div className="mx-auto max-w-2xl px-5 pb-8">
      {decks.length > 0 && (
        <section aria-labelledby="my-decks">
          <div className="flex items-end justify-between gap-4">
            <h2 id="my-decks" className="font-display text-2xl font-semibold">
              Your decks
            </h2>
            {decks.length >= 2 ? (
              <button
                type="button"
                onClick={() => {
                  setSelecting((v) => !v);
                  setPicked([]);
                  setMergeError(null);
                }}
                className="rounded-full px-3 py-1 text-sm font-medium text-accent hover:bg-accent-soft"
              >
                {selecting ? "Cancel" : "Combine into an exam deck"}
              </button>
            ) : (
              <p className="text-sm text-muted">Saved on this device only</p>
            )}
          </div>
          {totalDue > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-accent p-5 text-accent-ink">
              <div>
                <p className="font-display text-xl font-semibold">
                  {totalDue} card{totalDue === 1 ? "" : "s"} to review today
                </p>
                <p className="text-sm opacity-85">
                  Across {decksDue.length} deck{decksDue.length === 1 ? "" : "s"}. A few minutes a day beats cramming the night before.
                </p>
              </div>
              <Link href={`/deck/${decksDue[0].id}/study?mode=review`} className="rounded-full bg-white px-5 py-2 font-medium text-[#1d1d1f] hover:bg-white/90">
                Start reviewing
              </Link>
            </div>
          )}
          <ul className="mt-4 divide-y divide-border overflow-hidden rounded-3xl bg-surface shadow-tile">
            {shown.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                {selecting && (
                  <input
                    type="checkbox"
                    aria-label={`Include ${d.title}`}
                    checked={picked.includes(d.id)}
                    onChange={(e) => setPicked((p) => (e.target.checked ? [...p, d.id] : p.filter((x) => x !== d.id)))}
                    className="h-5 w-5 accent-[var(--accent)]"
                  />
                )}
                <div className={`min-w-0 flex-1 ${selecting ? "" : "basis-full sm:basis-0"}`}>
                  <Link href={`/deck/${d.id}`} className="block truncate font-semibold hover:text-accent hover:underline">
                    {d.title}
                  </Link>
                  <p className="text-sm text-muted">
                    {d.cardCount} cards, made {fmt(d.createdAt)}
                    {d.expiresAt ? `, kept until ${fmt(d.expiresAt)}` : ""}
                  </p>
                </div>
                <div className={`flex items-center gap-2 ${selecting ? "hidden" : ""}`}>
                  <Link href={`/deck/${d.id}/study?mode=review`} className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink hover:brightness-110">
                    {due[d.id] ? `Review ${due[d.id]}` : "Study"}
                  </Link>
                  <Link href={`/deck/${d.id}`} className="rounded-full bg-surface-2 px-4 py-1.5 text-sm font-medium hover:brightness-95">
                    Open
                  </Link>
                  <button
                    type="button"
                    onClick={() => forgetDeck(d.id)}
                    className="rounded-full px-3 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-text"
                    aria-label={`Remove ${d.title} from this list`}
                    title="Remove from this list (the deck itself isn't deleted)"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {selecting && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-surface p-5 shadow-tile">
              <p className="text-sm text-muted">
                Pick the lectures for your exam. Cards are labelled by lecture and duplicates across lectures are removed. Holds up to 150 cards, shared fairly between lectures. Counts as one deck.
              </p>
              <button
                type="button"
                disabled={picked.length < 2 || merging}
                onClick={combine}
                className="rounded-full bg-accent px-5 py-2 font-medium text-accent-ink hover:brightness-110 disabled:opacity-40"
              >
                {merging ? "Combining…" : picked.length >= 2 ? `Combine ${picked.length} decks` : "Pick at least 2"}
              </button>
              {mergeError && (
                <p role="alert" className="w-full text-sm text-danger">
                  {mergeError}
                </p>
              )}
            </div>
          )}
          {!selecting && decks.length > 4 && (
            <button type="button" onClick={() => setShowAll((s) => !s)} className="mt-3 text-sm font-semibold text-accent hover:underline">
              {showAll ? "Show fewer" : `Show all ${decks.length} decks`}
            </button>
          )}
        </section>
      )}
      {!selecting && <BackupRestore hasDecks={decks.length > 0} />}
    </div>
  );
}
