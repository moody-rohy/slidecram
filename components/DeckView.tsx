"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Card, Deck } from "@/lib/types";
import { EXPORTS, exportFileName, type ExportFormat } from "@/lib/export";
import { clearDeckNote, getDeckNote } from "@/lib/client/deckNote";
import { getEditToken, saveEditToken } from "@/lib/client/editTokens";
import { rememberDeck } from "@/lib/client/myDecks";
import { useKeepAlive } from "@/lib/client/useKeepAlive";
import { useDueCount } from "@/lib/client/srsStore";
import { isAddedByHand } from "@/lib/cardSource";
import { AddCard } from "./AddCard";
import { CardItem } from "./CardItem";
import { ExamDate } from "./ExamDate";
import { SlideTextButton } from "./SlideTextButton";

export function DeckView({ deck }: { deck: Deck }) {
  const [cards, setCards] = useState<Card[]>(deck.cards);
  const [topic, setTopic] = useState<string>("all");
  const [token, setToken] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ msg: string; undo?: () => void } | null>(null);
  const [madeNote, setMadeNote] = useState<string | null>(null);
  // Deletes wait a few seconds so they can be undone (forgiveness over confirm dialogs).
  const pendingDeletes = useRef(new Map<string, { card: Card; index: number; timer: ReturnType<typeof setTimeout> }>());
  const [view, setView] = useState<"grid" | "list">("grid");
  const expiresAt = useKeepAlive(deck.isExample ? "example" : deck.id, deck.expiresAt);

  // Pick up the edit token from localStorage, or from a private "#edit=" link.
  useEffect(() => {
    if (deck.isExample) return;
    const m = window.location.hash.match(/edit=([\w-]+)/);
    if (m) {
      saveEditToken(deck.id, m[1]);
      history.replaceState(null, "", window.location.pathname);
    }
    const t = getEditToken(deck.id);
    setToken(t);
    // The creator's decks show up in "Your decks" on the homepage (also backfills older decks).
    if (t) rememberDeck({ id: deck.id, title: deck.title, cardCount: cards.length, createdAt: deck.createdAt, expiresAt });
  }, [deck.id, deck.isExample, deck.title, cards.length, deck.createdAt, expiresAt]);

  useEffect(() => setMadeNote(getDeckNote(deck.id)), [deck.id]);

  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of cards) counts.set(c.topic, (counts.get(c.topic) ?? 0) + 1);
    return [...counts.entries()];
  }, [cards]);

  const visible = topic === "all" ? cards : cards.filter((c) => c.topic === topic);
  const canEdit = Boolean(token) && !deck.isExample;

  function flash(msg: string, undo?: () => void) {
    const n = { msg, undo };
    setNotice(n);
    setTimeout(() => setNotice((cur) => (cur === n ? null : cur)), undo ? 6000 : 3000);
  }

  function download(format: ExportFormat) {
    const spec = EXPORTS[format];
    const blob = new Blob([spec.build(visible)], { type: spec.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFileName(topic === "all" ? deck.title : `${deck.title} ${topic}`, format);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copy(text: string, msg: string) {
    try {
      await navigator.clipboard.writeText(text);
      flash(msg);
    } catch {
      window.prompt("Copy this link:", text);
    }
  }

  async function api(cardId: string, method: "PATCH" | "DELETE" | "POST", body?: object, suffix = ""): Promise<Card | null> {
    const res = await fetch(`/api/decks/${deck.id}/cards${cardId && `/${cardId}`}${suffix}`, {
      method,
      headers: { "Content-Type": "application/json", "x-edit-token": token ?? "" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error?.message ?? "That didn't work. Please try again.");
    return data?.card ?? null;
  }

  const onAdd = async (card: { front: string; back: string; topic?: string }) => {
    const added = await api("", "POST", card);
    if (added) setCards((cs) => [...cs, added]);
    flash("Card added to the end of the deck");
  };
  const onSave = async (id: string, patch: { front: string; back: string }) => {
    const updated = await api(id, "PATCH", patch);
    if (updated) setCards((cs) => cs.map((c) => (c.id === id ? updated : c)));
    flash("Card saved");
  };
  const sendDelete = useCallback(
    (id: string, keepalive = false) =>
      fetch(`/api/decks/${deck.id}/cards/${id}`, { method: "DELETE", headers: { "x-edit-token": token ?? "" }, keepalive }).catch(() => {}),
    [deck.id, token],
  );
  const onDelete = async (id: string) => {
    const index = cards.findIndex((c) => c.id === id);
    const card = cards[index];
    if (!card) return;
    setCards((cs) => cs.filter((c) => c.id !== id));
    const timer = setTimeout(() => {
      pendingDeletes.current.delete(id);
      sendDelete(id);
    }, 6000);
    pendingDeletes.current.set(id, { card, index, timer });
    flash("Card deleted", () => {
      const p = pendingDeletes.current.get(id);
      if (!p) return;
      clearTimeout(p.timer);
      pendingDeletes.current.delete(id);
      setCards((cs) => {
        const next = [...cs];
        next.splice(Math.min(p.index, next.length), 0, p.card);
        return next;
      });
      setNotice(null);
    });
  };
  // If the page is closed during the undo window, send the deletes anyway.
  useEffect(() => {
    const pending = pendingDeletes.current;
    const flush = () => {
      for (const [id, p] of pending) {
        clearTimeout(p.timer);
        sendDelete(id, true);
      }
      pending.clear();
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [sendDelete]);
  const onRegenerate = async (id: string) => {
    const updated = await api(id, "POST", undefined, "/regenerate");
    if (updated) setCards((cs) => cs.map((c) => (c.id === id ? updated : c)));
    flash("Card regenerated");
  };

  const due = useDueCount(deck.isExample ? "example" : deck.id, cards.length);
  const studyHref = (mode: string) => `/deck/${deck.isExample ? "example" : deck.id}/study${mode === "cards" ? "" : `?mode=${mode}`}`;
  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/deck/${deck.id}` : "";
  const expires = expiresAt ? new Date(expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {deck.isExample && <p className="mb-2 inline-block rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">Example deck</p>}
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{deck.title}</h1>
          <p className="mt-2 text-sm text-muted">
            {cards.length} cards from {deck.pageCount} slides
            {expires && <> · kept until {expires}, longer if you keep using it</>}
            {!deck.isExample && !canEdit && <> · view only</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!deck.isExample && (
            <button type="button" onClick={() => copy(shareUrl, "Share link copied (view only)")} className="rounded-full bg-surface-2 px-3 py-2 text-sm hover:bg-surface-2">
              Copy share link
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => copy(`${shareUrl}#edit=${token}`, "Private edit link copied. Keep it to yourself")}
              className="rounded-full bg-surface-2 px-3 py-2 text-sm hover:bg-surface-2"
              title="Open this on another device to keep editing"
            >
              Copy edit link
            </button>
          )}
        </div>
      </div>

      {madeNote && (
        <div role="status" className="mt-6 flex items-start justify-between gap-4 rounded-3xl bg-accent-soft p-5 text-sm">
          <p>{madeNote}</p>
          <button
            type="button"
            onClick={() => {
              clearDeckNote(deck.id);
              setMadeNote(null);
            }}
            className="shrink-0 font-medium text-accent hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <section aria-labelledby="study-h" className="mt-6 rounded-3xl bg-surface p-5 shadow-tile sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="study-h" className="font-semibold">
              Study these cards
            </h2>
            <p className="text-sm text-muted">Review brings each card back just before you&rsquo;d forget it. Progress is saved on this device.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={studyHref("review")} className="rounded-full bg-accent px-4 py-2 font-medium text-accent-ink hover:brightness-110">
              {due ? `Review ${due} today` : "Review"}
            </Link>
            <Link href={studyHref("cards")} className="rounded-full bg-surface-2 px-4 py-2 font-medium hover:brightness-95">
              Cards
            </Link>
            <Link href={studyHref("memorize")} className="rounded-full bg-surface-2 px-4 py-2 font-medium hover:brightness-95">
              Memorize
            </Link>
            <Link href={studyHref("test")} className="rounded-full bg-surface-2 px-4 py-2 font-medium hover:brightness-95">
              Test
            </Link>
          </div>
        </div>
        <ExamDate deckId={deck.isExample ? "example" : deck.id} />
      </section>

      <section aria-labelledby="export-h" className="mt-4 rounded-3xl bg-surface p-5 shadow-tile sm:p-6">
        <h2 id="export-h" className="text-sm font-semibold">
          Export {topic === "all" ? "all cards" : `“${topic}” (${visible.length} cards)`}
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(EXPORTS) as ExportFormat[]).map((f) => (
            <button key={f} type="button" onClick={() => download(f)} disabled={visible.length === 0} className="rounded-full bg-surface-2 px-4 py-2 text-sm font-medium hover:brightness-95 disabled:opacity-50">
              {EXPORTS[f].label}
            </button>
          ))}
          <button type="button" onClick={() => copy(EXPORTS.cram.build(visible), "Import text copied")} disabled={visible.length === 0} className="rounded-full bg-surface-2 px-4 py-2 text-sm hover:bg-surface-2 disabled:opacity-50">
            Copy import text
          </button>
        </div>
        <details className="mt-3 text-sm text-muted">
          <summary className="cursor-pointer select-none hover:text-text">How to import</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              <strong className="text-text">Quizlet / text:</strong> cards as <code>term[definition|term[definition</code>. In Quizlet: Create → Import, set &ldquo;between term and definition&rdquo; to custom <code>[</code> and &ldquo;between cards&rdquo; to custom <code>|</code>. (This was Cram.com&rsquo;s format; Cram closed on 9 Nov 2026.)
            </li>
            <li>
              <strong className="text-text">Anki:</strong> File → Import → pick the .txt. Separator and HTML are detected automatically; topics become tags.
            </li>
            <li>
              <strong className="text-text">CSV:</strong> opens in Excel/Google Sheets or Quizlet-style importers (front, back, topic, source slide).
            </li>
          </ul>
        </details>
      </section>

      <div className="mt-6 flex flex-wrap items-start justify-between gap-3">
      {topics.length > 1 ? (
        <div role="group" aria-label="Filter by topic">
          <div className="flex flex-wrap gap-2">
            <TopicChip active={topic === "all"} onClick={() => setTopic("all")} label="All" count={cards.length} />
            {topics.map(([t, n]) => (
              <TopicChip key={t} active={topic === t} onClick={() => setTopic(t)} label={t} count={n} />
            ))}
          </div>
        </div>
      ) : (
        <span />
      )}
        <div role="group" aria-label="Layout" className="flex shrink-0 rounded-full bg-surface-2 p-1 text-sm">
          {(["grid", "list"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`rounded-full px-4 py-1 ${view === v ? "bg-surface font-medium shadow-tile" : "text-muted hover:text-text"}`}>
              {v === "grid" ? "Cards" : "List"}
            </button>
          ))}
        </div>
      </div>

      {canEdit && <AddCard topics={topics.map(([t]) => t)} defaultTopic={topic === "all" ? "" : topic} onAdd={onAdd} />}

      {view === "grid" ? (
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {visible.map((c) => (
            <CardItem key={c.id} deckId={deck.isExample ? null : deck.id} card={c} canEdit={canEdit} onSave={onSave} onDelete={onDelete} onRegenerate={onRegenerate} />
          ))}
        </ul>
      ) : (
        <div className="mt-6 overflow-hidden rounded-3xl bg-surface shadow-tile">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="w-[34%] px-4 py-2 font-medium">Term</th>
                <th scope="col" className="px-4 py-2 font-medium">Definition</th>
                <th scope="col" className="w-24 px-4 py-2 text-right font-medium">Slide</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((c) => (
                <tr key={c.id} className="align-top">
                  <th scope="row" className="px-4 py-3 font-semibold">{c.front}</th>
                  <td className="whitespace-pre-line px-4 py-3 leading-relaxed">{c.back}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-muted">{isAddedByHand(c) ? (
                      "Added by you"
                    ) : deck.isExample ? (
                      c.sourcePage
                    ) : (
                      <SlideTextButton key={c.sourcePage} deckId={deck.id} cardId={c.id} page={c.sourcePage} label={String(c.sourcePage)} className="px-2 text-accent hover:underline" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {visible.length === 0 && <p className="mt-10 text-center text-muted">No cards here.</p>}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 flex justify-center px-4">
        {notice && (
          <div className="toast pointer-events-auto flex items-center gap-4 rounded-full bg-text px-4 py-2.5 text-sm text-bg shadow-lg">
            <span>{notice.msg}</span>
            {notice.undo && (
              <button type="button" onClick={notice.undo} className="rounded-full px-3 py-0.5 font-semibold text-[#2997ff] hover:bg-white/10">
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TopicChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-3.5 py-1.5 text-sm ${active ? "border-accent bg-accent text-accent-ink" : "border-transparent bg-surface shadow-tile hover:brightness-95"}`}
    >
      {label} <span className={active ? "opacity-80" : "text-muted"}>{count}</span>
    </button>
  );
}
