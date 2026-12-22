"use client";

import { useRef, useState } from "react";

type NewCard = { front: string; back: string; topic?: string };

/** "Add a card" button that opens a small form. Stays open so several cards can be added in a row. */
export function AddCard({ topics, defaultTopic, onAdd }: { topics: string[]; defaultTopic: string; onAdd: (card: NewCard) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const frontInput = useRef<HTMLInputElement>(null);

  if (!open)
    return (
      <button
        type="button"
        onClick={() => {
          setTopic(defaultTopic);
          setOpen(true);
        }}
        className="mt-6 rounded-full bg-surface-2 px-4 py-2 text-sm font-medium hover:brightness-95"
      >
        + Add a card
      </button>
    );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onAdd({ front: front.trim(), back: back.trim(), topic: topic.trim() || undefined });
      setFront("");
      setBack("");
      frontInput.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const field = "rounded-xl border border-border bg-bg px-3 py-2";
  return (
    <form onSubmit={submit} aria-labelledby="add-card-h" className="mt-6 flex flex-col gap-2 rounded-3xl bg-surface p-5 shadow-tile">
      <h2 id="add-card-h" className="font-semibold">
        Add a card
      </h2>
      <label htmlFor="add-front" className="text-xs font-medium text-muted">
        Front
      </label>
      <input ref={frontInput} id="add-front" autoFocus value={front} maxLength={200} required onChange={(e) => setFront(e.target.value)} className={field} />
      <label htmlFor="add-back" className="text-xs font-medium text-muted">
        Back
      </label>
      <textarea id="add-back" value={back} maxLength={600} required rows={3} onChange={(e) => setBack(e.target.value)} className={field} />
      <label htmlFor="add-topic" className="text-xs font-medium text-muted">
        Topic (optional)
      </label>
      <input id="add-topic" value={topic} maxLength={60} list="add-topics" placeholder="My cards" onChange={(e) => setTopic(e.target.value)} className={field} />
      <datalist id="add-topics">
        {topics.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-1 flex gap-2">
        <button type="submit" disabled={busy || !front.trim() || !back.trim()} className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink disabled:opacity-50">
          {busy ? "Adding…" : "Add card"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-surface-2 px-4 py-1.5 text-sm hover:brightness-95">
          Done
        </button>
      </div>
    </form>
  );
}
