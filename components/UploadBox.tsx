"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { DeckStyle, ProgressEvent } from "@/lib/types";
import { MAX_BYTES, PdfError, PDF_ERRORS } from "@/lib/pdf/extract";
import { readPdfForUpload } from "@/lib/pdf/browser";
import { PPTX_ERRORS, readPptx } from "@/lib/pptx/read";
import { deviceHeaders } from "@/lib/client/deviceId";
import { saveEditToken } from "@/lib/client/editTokens";
import { rememberDeck } from "@/lib/client/myDecks";
import { saveDeckNote } from "@/lib/client/deckNote";
import { freshExpiry } from "@/lib/deckExpiry";

type Status =
  | { kind: "idle" }
  | { kind: "working"; message: string; done?: number; total?: number }
  | { kind: "error"; message: string };

const PPTX_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

const STAGES = ["reading", "embedding", "concepts", "cards", "polishing", "saving"] as const;

export function UploadBox() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [stage, setStage] = useState<(typeof STAGES)[number] | null>(null);
  const [style, setStyle] = useState<DeckStyle>("full");
  const [cloze, setCloze] = useState(false);
  const busy = status.kind === "working";

  async function handle(file: File) {
    if (busy) return;
    const isPptx = /\.pptx$/i.test(file.name) || file.type === PPTX_TYPE;
    if (/\.ppt$/i.test(file.name)) {
      setStatus({ kind: "error", message: "This is an older .ppt file. In PowerPoint use File → Save As → .pptx, then upload that." });
      return;
    }
    if (!isPptx && !/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      setStatus({ kind: "error", message: "Please choose a PDF or PowerPoint (.pptx) file." });
      return;
    }
    if (file.size > MAX_BYTES) {
      setStatus({ kind: "error", message: (isPptx ? PPTX_ERRORS : PDF_ERRORS)["too-large"] });
      return;
    }

    setStage("reading");
    setStatus({ kind: "working", message: "Reading slides…" });
    try {
      const { totalPages, pages } = isPptx
        ? await readPptx(await file.arrayBuffer())
        : await readPdfForUpload(await file.arrayBuffer(), (message) => setStatus({ kind: "working", message }));
      const title = file.name.replace(/\.(pdf|pptx)$/i, "").replace(/[_]+/g, " ").trim().slice(0, 120) || "Lecture slides";

      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...deviceHeaders() },
        body: JSON.stringify({ title, totalPages, style, cloze, pages: pages.map((p) => ({ page: p.page, text: p.text.slice(0, 20_000) })) }),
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
              expiresAt: freshExpiry(),
            });
            if (event.skippedConcepts > 0)
              saveDeckNote(
                event.deckId,
                `${event.skippedConcepts} ${event.skippedConcepts === 1 ? "concept has" : "concepts have"} no cards because the AI had a problem. To cover everything, make the deck again later.`,
              );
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
      {!busy && (
        <div className="mb-5 flex flex-col items-center gap-3">
          <div role="radiogroup" aria-label="Deck size" className="grid w-full max-w-sm grid-cols-2 gap-1 rounded-full bg-surface-2 p-1 text-sm">
            {(
              [
                ["quick", "Quick revision", "about 20 cards"],
                ["full", "Full exam prep", "up to 60 cards"],
              ] as const
            ).map(([value, label, hint]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={style === value}
                onClick={() => setStyle(value)}
                className={`rounded-full px-3 py-1.5 leading-tight ${style === value ? "bg-surface font-medium shadow-tile" : "text-muted hover:text-text"}`}
              >
                {label}
                <span className="block text-[11px] text-muted">{hint}</span>
              </button>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={cloze} onChange={(e) => setCloze(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            Include fill-in-the-blank cards
          </label>
        </div>
      )}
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
        className={`relative rounded-3xl border-2 border-dashed p-8 text-center transition-colors sm:p-10 ${
          dragging ? "border-accent bg-accent-soft" : "border-border bg-bg"
        }`}
      >
        <input
          ref={input}
          id="pdf"
          type="file"
          accept={`application/pdf,.pdf,${PPTX_TYPE},.pptx`}
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handle(f);
          }}
        />
        {!busy ? (
          <>
            <svg className="mx-auto mb-4 text-accent" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 3v5h5M12 18v-6M9 15l3-3 3 3" />
            </svg>
            <label htmlFor="pdf" className="inline-flex cursor-pointer items-center rounded-full bg-accent px-6 py-3 text-[17px] font-medium text-accent-ink hover:brightness-110 focus-within:outline-2">
              Choose your slides
            </label>
            <p className="mt-3 text-sm text-muted">PDF or PowerPoint, or drop it here</p>
            <p className="mt-3 text-xs text-muted">From PowerPoint files, only the text is read. If the pictures or diagrams matter, export a PDF instead.</p>
          </>
        ) : (
          <div role="status" aria-live="polite" className="mx-auto max-w-md">
            <p className="font-medium">{status.message}</p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
              <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.max(6, pct)}%` }} />
            </div>
            <p className="mt-3 text-xs text-muted">This usually takes 30–90 seconds. Keep this tab open.</p>
          </div>
        )}
      </div>

      {status.kind === "error" && (
        <p role="alert" className="mt-4 rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">
          {status.message}
        </p>
      )}

      <p className="mt-4 text-center text-sm text-muted">Your file never leaves your browser. Decks you use are kept; unused ones are deleted within 90 days.</p>
    </div>
  );
}
