"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ProgressEvent } from "@/lib/types";
import { MAX_BYTES, PdfError, PDF_ERRORS, extractPages } from "@/lib/pdf/extract";
import { saveEditToken } from "@/lib/client/editTokens";
import { rememberDeck } from "@/lib/client/myDecks";

type Status =
  | { kind: "idle" }
  | { kind: "working"; message: string; done?: number; total?: number }
  | { kind: "error"; message: string };

const STAGES = ["reading", "embedding", "concepts", "cards", "polishing", "saving"] as const;

export function UploadBox() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [stage, setStage] = useState<(typeof STAGES)[number] | null>(null);
  const busy = status.kind === "working";

  async function handle(file: File) {
    if (busy) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      setStatus({ kind: "error", message: "Please choose a PDF file. In PowerPoint use File → Export → PDF." });
      return;
    }
    if (file.size > MAX_BYTES) {
      setStatus({ kind: "error", message: PDF_ERRORS["too-large"] });
      return;
    }

    setStage("reading");
    setStatus({ kind: "working", message: "Reading slides…" });
    try {
      const { totalPages, pages } = await extractPages(await file.arrayBuffer());
      const title = file.name.replace(/\.pdf$/i, "").replace(/[_]+/g, " ").trim().slice(0, 120) || "Lecture slides";

      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, totalPages, pages: pages.map((p) => ({ page: p.page, text: p.text.slice(0, 20_000) })) }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message ?? "The server couldn't start generating. Please try again.");
      }

      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as ProgressEvent;
          if (event.type === "progress") {
            setStage(event.stage);
            setStatus({ kind: "working", message: event.message, done: event.done, total: event.total });
          } else if (event.type === "error") {
            throw new Error(event.message);
          } else if (event.type === "done") {
            saveEditToken(event.deckId, event.editToken);
            rememberDeck({
              id: event.deckId,
              title,
              cardCount: event.cardCount,
              createdAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
            });
            setStatus({ kind: "working", message: `Done! ${event.cardCount} cards. Opening your deck…` });
            router.push(`/deck/${event.deckId}`);
            return;
          }
        }
      }
      throw new Error("The connection closed before the deck was finished. Please try again.");
    } catch (err) {
      setStage(null);
      const message = err instanceof PdfError || err instanceof Error ? err.message : "Something went wrong.";
      setStatus({ kind: "error", message });
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  const stageIndex = stage ? STAGES.indexOf(stage) : -1;
  const pct = status.kind === "working" ? Math.round(((stageIndex + (status.total ? (status.done ?? 0) / status.total : 0.4)) / STAGES.length) * 100) : 0;

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handle(f);
        }}
        className={`relative rounded-2xl border-2 border-dashed bg-surface p-8 text-center transition-colors sm:p-10 ${
          dragging ? "border-accent bg-accent-soft" : "border-border"
        }`}
      >
        <input
          ref={input}
          id="pdf"
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handle(f);
          }}
        />
        {!busy ? (
          <>
            <svg className="mx-auto mb-3 text-accent" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 3v5h5M12 18v-6M9 15l3-3 3 3" />
            </svg>
            <label htmlFor="pdf" className="inline-flex cursor-pointer items-center rounded-lg bg-accent px-5 py-3 font-medium text-accent-ink shadow-sm hover:opacity-90 focus-within:outline-2">
              Choose lecture slides (PDF)
            </label>
            <p className="mt-3 text-sm text-muted">or drag and drop it here · up to 25 MB / 150 slides</p>
          </>
        ) : (
          <div role="status" aria-live="polite" className="mx-auto max-w-md">
            <p className="font-medium">{status.message}</p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
              <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.max(6, pct)}%` }} />
            </div>
            <p className="mt-3 text-xs text-muted">This usually takes 30–90 seconds. Keep this tab open.</p>
          </div>
        )}
      </div>

      {status.kind === "error" && (
        <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {status.message}
        </p>
      )}

      <p className="mt-4 text-sm text-muted">
        <strong className="text-text">Privacy:</strong> your PDF is read in your browser and is never uploaded or stored. Only the extracted slide text is sent to
        generate cards, and the deck (text chunks and cards) is deleted automatically after 30 days.
      </p>
    </div>
  );
}
