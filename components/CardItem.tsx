"use client";

import { useState } from "react";
import { isAddedByHand, sourceLabel } from "@/lib/cardSource";
import type { Card } from "@/lib/types";
import { SlideTextButton } from "./SlideTextButton";

const KIND_LABEL: Record<Card["kind"], string> = {
  definition: "Definition",
  comparison: "Comparison",
  process: "Process",
  formula: "Formula",
  list: "List",
  acronym: "Acronym",
  mnemonic: "Mnemonic",
  cloze: "Fill in the blank",
};

type Props = {
  /** Null when the deck has no stored slide text (the example deck). */
  deckId: string | null;
  card: Card;
  canEdit: boolean;
  onSave: (id: string, patch: { front: string; back: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRegenerate: (id: string) => Promise<void>;
};

export function CardItem({ deckId, card, canEdit, onSave, onDelete, onRegenerate }: Props) {
  const [editing, setEditing] = useState(false);
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const [busy, setBusy] = useState<null | "save" | "delete" | "regen">(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: "save" | "delete" | "regen", fn: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try {
      await fn();
      if (kind === "save") setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  const fieldId = `card-${card.id}`;

  return (
    <li className="flex flex-col rounded-3xl bg-surface p-5 shadow-tile">
      <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted">
        <span className="truncate">
          {card.topic} · {KIND_LABEL[card.kind] ?? card.kind}
        </span>
        {deckId && !isAddedByHand(card) ? (
          <SlideTextButton
            key={card.sourcePage}
            deckId={deckId}
            cardId={card.id}
            page={card.sourcePage}
            label={sourceLabel(card.sourcePage)}
            className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent hover:underline"
          />
        ) : (
          <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent" title={isAddedByHand(card) ? undefined : "Slide this card is based on"}>
            {sourceLabel(card.sourcePage)}
          </span>
        )}
      </div>

      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run("save", () => onSave(card.id, { front: front.trim(), back: back.trim() }));
          }}
          className="flex flex-col gap-2"
        >
          <label htmlFor={`${fieldId}-front`} className="text-xs font-medium text-muted">
            Front
          </label>
          <input id={`${fieldId}-front`} value={front} maxLength={200} required onChange={(e) => setFront(e.target.value)} className="rounded-xl border border-border bg-bg px-3 py-2" />
          <label htmlFor={`${fieldId}-back`} className="text-xs font-medium text-muted">
            Back
          </label>
          <textarea id={`${fieldId}-back`} value={back} maxLength={600} required rows={4} onChange={(e) => setBack(e.target.value)} className="rounded-xl border border-border bg-bg px-3 py-2" />
          <div className="mt-1 flex gap-2">
            <button type="submit" disabled={busy !== null} className="rounded-full bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink disabled:opacity-50">
              {busy === "save" ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setFront(card.front);
                setBack(card.back);
              }}
              className="rounded-full bg-surface-2 px-3 py-1.5 text-sm hover:bg-surface-2"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <h3 className="font-display text-xl font-semibold leading-snug">{card.front}</h3>
          <p className="mt-2 whitespace-pre-line leading-relaxed text-text/90">{card.back}</p>
        </>
      )}

      {canEdit && !editing && (
        <div className="mt-auto flex gap-1 pt-4 text-sm">
          <button
            type="button"
            onClick={() => {
              setFront(card.front);
              setBack(card.back);
              setEditing(true);
            }}
            className="rounded-full px-3 py-1 text-muted hover:bg-surface-2 hover:text-text"
            aria-label={`Edit card: ${card.front}`}
          >
            Edit
          </button>
          {!isAddedByHand(card) && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => run("regen", () => onRegenerate(card.id))}
              className="rounded-full px-3 py-1 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-50"
              aria-label={`Regenerate card: ${card.front}`}
            >
              {busy === "regen" ? "Regenerating…" : "Regenerate"}
            </button>
          )}
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => {
              run("delete", () => onDelete(card.id));
            }}
            className="ml-auto rounded-full px-3 py-1 text-danger hover:bg-danger/10 disabled:opacity-50"
            aria-label={`Delete card: ${card.front}`}
          >
            {busy === "delete" ? "Deleting…" : "Delete"}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
