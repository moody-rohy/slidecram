"use client";

import { useRef, useState } from "react";
import type { SlideText } from "@/lib/pdf/slideText";

/** A "Slide N" label that opens the slide's text, so a card can be checked against the lecture. */
export function SlideTextButton({ deckId, cardId, page, label, className }: { deckId: string; cardId: string; page: number; label: string; className: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [slides, setSlides] = useState<SlideText[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    dialog.current?.showModal();
    if (slides) return;
    setError(null);
    try {
      const res = await fetch(`/api/decks/${deckId}/cards/${cardId}/source`);
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message);
      setSlides(body.slides);
    } catch (e) {
      // A failed fetch (offline) has a technical message, so use our own.
      setError(e instanceof Error && !(e instanceof TypeError) && e.message ? e.message : "Couldn't load this slide. Check your connection and try again.");
    }
  }

  return (
    <>
      <button type="button" onClick={open} aria-label={`Show the text of slide ${page}`} title="Show this slide's text" className={className}>
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-label={`Slide ${page}`}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close(); // a click on the backdrop
        }}
        className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-3xl bg-surface p-0 text-left font-sans text-text shadow-float backdrop:bg-black/50"
      >
        <div className="flex max-h-[80dvh] flex-col p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-semibold">Slide {page}</h2>
            <button type="button" onClick={() => dialog.current?.close()} className="rounded-full bg-surface-2 px-4 py-1.5 text-sm font-medium hover:brightness-95">
              Close
            </button>
          </div>
          <div className="mt-4 overflow-y-auto text-base font-normal" aria-live="polite">
            {error ? (
              <p className="text-danger">{error}</p>
            ) : !slides ? (
              <p className="text-muted">Loading…</p>
            ) : (
              slides.map((s, i) => (
                <div key={i} className="mb-4">
                  {s.lecture && <p className="mb-1 text-xs font-medium text-muted">{s.lecture}</p>}
                  <p className="whitespace-pre-line break-words leading-relaxed">{s.text}</p>
                </div>
              ))
            )}
          </div>
          <p className="mt-3 text-xs text-muted">Text only. Open your own slides to see pictures and layout.</p>
        </div>
      </dialog>
    </>
  );
}
