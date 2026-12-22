"use client";

import { useEffect, useState, type FormEvent } from "react";
import { loadDeckSrs, saveDeckSrs } from "@/lib/client/srsStore";
import { addDays, dayKey, daysBetween, setExamDate } from "@/lib/study/srs";

const fmt = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });

function describe(exam: string, left: number): string {
  if (left < 0) return "This exam has passed, so reviews are back to their normal spacing.";
  if (left === 0) return "Your exam is today. Good luck!";
  if (left === 1) return "Your exam is tomorrow, so every card is ready to go over today.";
  if (left === 2) return "Your exam is in 2 days. There's time to see every card today and once more tomorrow.";
  return `Your exam is in ${left} days (${fmt(exam)}). Do your reviews each day and every card comes back at least twice before then.`;
}

/** Optional exam date for a deck, kept in this browser with its review progress. */
export function ExamDate({ deckId }: { deckId: string }) {
  const [exam, setExam] = useState<string | null | undefined>(undefined); // undefined until loaded
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => setExam(loadDeckSrs(deckId).exam ?? null), [deckId]);
  if (exam === undefined) return null;
  const today = dayKey();

  function save(date: string | null) {
    const ok = saveDeckSrs(deckId, setExamDate(loadDeckSrs(deckId), date, today));
    setError(!ok);
    if (!ok) return;
    setExam(date);
    setEditing(false);
  }

  const link = "font-medium text-accent hover:underline";
  return (
    <div className="mt-4 border-t border-border pt-4 text-sm">
      {editing ? (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            save(draft);
          }}
          className="flex flex-wrap items-center gap-x-3 gap-y-2"
        >
          <label htmlFor="exam-date" className="font-medium">
            Exam date
          </label>
          <input
            id="exam-date"
            type="date"
            required
            autoFocus
            min={addDays(today, 1)}
            max={addDays(today, 730)}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="rounded-xl border border-border bg-bg px-3 py-2"
          />
          <button type="submit" className="rounded-full bg-accent px-4 py-2 font-medium text-accent-ink hover:brightness-110">
            Save
          </button>
          <button type="button" onClick={() => setEditing(false)} className="rounded-full bg-surface-2 px-4 py-2 font-medium hover:brightness-95">
            Cancel
          </button>
        </form>
      ) : exam ? (
        <p>
          {describe(exam, daysBetween(today, exam))}{" "}
          <span className="whitespace-nowrap">
            <button
              type="button"
              onClick={() => {
                setDraft(exam);
                setEditing(true);
              }}
              className={link}
            >
              Change
            </button>
            {" · "}
            <button type="button" onClick={() => save(null)} className={link}>
              Remove
            </button>
          </span>
        </p>
      ) : (
        <button
          type="button"
          onClick={() => {
            setDraft("");
            setEditing(true);
          }}
          className={link}
        >
          Set an exam date
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-danger">
          Your browser&rsquo;s storage is full or blocked, so the date couldn&rsquo;t be saved.
        </p>
      )}
    </div>
  );
}
