"use client";

import { useRef, useState } from "react";
import { dayKey } from "@/lib/study/srs";

const plural = (n: number) => `${n} ${n === 1 ? "deck" : "decks"}`;

/** Save "Your decks" to a file, or bring them in from one. The code (with its validator) loads on first use. */
export function BackupRestore({ hasDecks }: { hasDecks: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  async function run(action: () => Promise<string>) {
    setMessage(null);
    try {
      setMessage({ text: await action() });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : "Something went wrong. Please try again.", error: true });
    }
  }

  const download = () =>
    run(async () => {
      const { createBackup } = await import("@/lib/client/backup");
      const url = URL.createObjectURL(new Blob([createBackup()], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `slidecram-backup-${dayKey()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return "Backup saved. Move the file to your other device, open SlideCram there and choose Restore.";
    });

  const restore = (file: File) =>
    run(async () => {
      const { restoreBackup } = await import("@/lib/client/backup");
      const { added, updated, noRoom } = restoreBackup(await file.text());
      const parts = [added && `${plural(added)} added`, updated && `${plural(updated)} already here, with progress combined`].filter(Boolean);
      return [parts.length ? `Restored: ${parts.join(", ")}.` : "", noRoom ? `${plural(noRoom)} left out because your list is full. Remove some and restore again.` : ""].filter(Boolean).join(" ");
    });

  const button = "rounded-full bg-surface-2 px-4 py-1.5 text-sm font-medium hover:brightness-95";
  return (
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-muted hover:text-text">{hasDecks ? "Back up or move to another device" : "Moving from another device? Restore your decks"}</summary>
      <div className="mt-3 rounded-3xl bg-surface p-5 shadow-tile">
        <p className="text-muted">
          {hasDecks
            ? "Your deck list and review progress live only in this browser. A backup file copies them to your phone or laptop. Restoring adds to what's already there."
            : "On your other device, open “Back up or move to another device” under Your decks and save a backup. Then choose that file here."}
        </p>
        <p className="mt-2">
          <strong>Keep the file private.</strong> Anyone who has it can edit your decks. To share with classmates, send a deck&rsquo;s link instead.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {hasDecks && (
            <button type="button" onClick={download} className={button}>
              Save backup
            </button>
          )}
          <button type="button" onClick={() => input.current?.click()} className={button}>
            Restore from file
          </button>
          <input
            ref={input}
            type="file"
            accept="application/json,.json"
            aria-label="Backup file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // so the same file can be chosen again
              if (file) restore(file);
            }}
          />
        </div>
        {message && (
          <p role={message.error ? "alert" : "status"} className={`mt-3 ${message.error ? "text-danger" : ""}`}>
            {message.text}
          </p>
        )}
      </div>
    </details>
  );
}
