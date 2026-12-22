"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SwipeCard, type SwipeHandle } from "./SwipeCard";
import { sourceLabel } from "@/lib/cardSource";
import { answerMemorize, buildTest, memorizeScore, shuffle, startMemorize, type MemorizeState, type StudyCard, type TestQuestion } from "@/lib/study";
import { dayKey, nextDue, recordAnswer, reviewQueue, type DeckSrs } from "@/lib/study/srs";
import { loadDeckSrs, saveDeckSrs } from "@/lib/client/srsStore";
import { rememberDeck } from "@/lib/client/myDecks";
import { useKeepAlive } from "@/lib/client/useKeepAlive";

type Mode = "cards" | "memorize" | "review" | "test";
const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "cards", label: "Cards", hint: "Flip through every card" },
  { id: "memorize", label: "Memorize", hint: "Missed cards come back until you know them" },
  { id: "review", label: "Review", hint: "Today's spaced-repetition reviews" },
  { id: "test", label: "Test", hint: "Multiple-choice quiz" },
];

const PREFS_KEY = "slidecram:study-prefs";

function loadPrefs(): { shuffled: boolean; backFirst: boolean } {
  try {
    return { shuffled: false, backFirst: false, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") };
  } catch {
    return { shuffled: false, backFirst: false };
  }
}

export function StudyView({
  deckId,
  title,
  cards: allCards,
  initialMode = "cards",
  createdAt,
  expiresAt: initialExpiresAt,
}: {
  deckId: string;
  title: string;
  cards: StudyCard[];
  initialMode?: Mode;
  createdAt: string;
  expiresAt: string | null;
}) {
  const expiresAt = useKeepAlive(deckId, initialExpiresAt);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [topic, setTopic] = useState("all");
  const [shuffled, setShuffled] = useState(false);
  const [backFirst, setBackFirst] = useState(false);
  const [seed, setSeed] = useState(0); // bump to reshuffle / restart

  useEffect(() => {
    const p = loadPrefs();
    setShuffled(p.shuffled);
    setBackFirst(p.backFirst);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ shuffled, backFirst }));
    } catch {}
  }, [shuffled, backFirst]);

  const topics = useMemo(() => [...new Set(allCards.map((c) => c.topic))], [allCards]);
  const cards = useMemo(() => {
    const filtered = topic === "all" ? allCards : allCards.filter((c) => c.topic === topic);
    return shuffled ? shuffle(filtered) : filtered;
    // seed is a deliberate dependency: bumping it reshuffles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allCards, topic, shuffled, seed]);

  const deckHref = deckId === "example" ? "/deck/example" : `/deck/${deckId}`;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link href={deckHref} className="text-sm text-muted hover:text-text">
            ← Back to deck
          </Link>
          <h1 className="mt-1 truncate font-display text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        </div>
      </div>

      <div role="tablist" aria-label="Study mode" className="mt-5 grid grid-cols-4 gap-1 rounded-full bg-surface-2 p-1">
        {MODES.map((m) => (
          <button
            key={m.id}
            role="tab"
            type="button"
            aria-selected={mode === m.id}
            onClick={() => {
              setMode(m.id);
              setSeed((s) => s + 1);
            }}
            className={`rounded-full px-3 py-2 text-sm font-medium ${mode === m.id ? "bg-surface text-text shadow-tile" : "text-muted hover:text-text"}`}
            title={m.hint}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-muted">Topic</span>
          <select value={topic} onChange={(e) => setTopic(e.target.value)} className="rounded-full border border-border bg-surface px-3 py-1">
            <option value="all">All topics ({allCards.length})</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t} ({allCards.filter((c) => c.topic === t).length})
              </option>
            ))}
          </select>
        </label>
        {mode !== "test" && (
          <>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={shuffled} onChange={(e) => setShuffled(e.target.checked)} className="accent-[var(--accent)]" />
              Shuffle
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={backFirst} onChange={(e) => setBackFirst(e.target.checked)} className="accent-[var(--accent)]" />
              Show definition first
            </label>
          </>
        )}
      </div>

      <div className="mt-6">
        {cards.length === 0 ? (
          <p className="text-center text-muted">No cards in this topic.</p>
        ) : mode === "cards" ? (
          <CardsMode key={`c-${seed}-${topic}`} cards={cards} backFirst={backFirst} onRestart={() => setSeed((s) => s + 1)} />
        ) : mode === "memorize" ? (
          <MemorizeMode key={`m-${seed}-${topic}`} cards={cards} backFirst={backFirst} onRestart={() => setSeed((s) => s + 1)} />
        ) : mode === "review" ? (
          <ReviewMode
            key={`r-${seed}-${topic}`}
            deckId={deckId}
            cards={cards}
            backFirst={backFirst}
            shuffled={shuffled}
            onPractise={() => setMode("memorize")}
            // Decks you review (even a classmate's shared deck) appear in "Your decks" with their due count.
            onFirstAnswer={() => rememberDeck({ id: deckId, title, cardCount: allCards.length, createdAt, expiresAt })}
          />
        ) : (
          <TestMode key={`t-${seed}-${topic}`} cards={cards} onRestart={() => setSeed((s) => s + 1)} />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- shared flip card
function FlipCard({ card, flipped, backFirst, onFlip }: { card: StudyCard; flipped: boolean; backFirst: boolean; onFlip: () => void }) {
  const showingBack = flipped !== backFirst;
  const faceA = backFirst ? card.back : card.front;
  const faceB = backFirst ? card.front : card.back;
  return (
    <button
      type="button"
      onClick={onFlip}
      className="flip-scene block w-full text-left"
      aria-label={`${showingBack ? "Definition" : "Term"}: ${showingBack ? card.back : card.front}. Press Space to flip.`}
    >
      <div className={`flip-card ${flipped ? "is-flipped" : ""}`}>
        <Face side={backFirst ? "Definition" : "Term"} text={faceA} card={card} big={!backFirst} />
        <Face side={backFirst ? "Term" : "Definition"} text={faceB} card={card} big={backFirst} back />
      </div>
    </button>
  );
}

function Face({ side, text, card, big, back }: { side: string; text: string; card: StudyCard; big: boolean; back?: boolean }) {
  return (
    <div className={`flip-face ${back ? "flip-back" : ""} flex flex-col rounded-[2rem] border border-border/60 bg-surface p-6 shadow-float sm:p-10`}>
      <div className="flex items-center justify-between text-xs text-muted">
        <span className="font-medium uppercase tracking-wide">{side}</span>
        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-medium">
          {card.topic} · {sourceLabel(card.sourcePage)}
        </span>
      </div>
      <div className="flex flex-1 items-center justify-center py-6 text-center">
        <p className={big ? "font-display text-2xl font-semibold leading-snug sm:text-3xl" : "max-w-prose whitespace-pre-line text-lg leading-relaxed sm:text-xl"}>{text}</p>
      </div>
      <p className="text-center text-xs text-muted">Tap to flip</p>
    </div>
  );
}

function Progress({ value, total, label }: { value: number; total: number; label: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="mb-3">
      <div className="mb-1 flex justify-between text-sm text-muted">
        <span>{label}</span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Keyboard shortcuts, ignored while typing in a form control. */
function useKeys(handler: (e: KeyboardEvent) => void) {
  const stable = useCallback(handler, [handler]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
      stable(e);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stable]);
}

const Kbd = ({ children }: { children: React.ReactNode }) => <kbd className="rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11px]">{children}</kbd>;

// ---------------------------------------------------------------- Cards mode
function CardsMode({ cards, backFirst, onRestart }: { cards: StudyCard[]; backFirst: boolean; onRestart: () => void }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const swipe = useRef<SwipeHandle>(null);
  // Swiping left reveals the next card, like paging through a stack.
  const canSwipe = (dir: "left" | "right") => (dir === "left" ? i < cards.length - 1 : i > 0);
  const onSwipe = (dir: "left" | "right") => {
    setFlipped(false);
    setI((x) => Math.min(cards.length - 1, Math.max(0, x + (dir === "left" ? 1 : -1))));
  };
  useKeys((e) => {
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      setFlipped((f) => !f);
    } else if (e.key === "ArrowRight") swipe.current?.fling("left");
    else if (e.key === "ArrowLeft") swipe.current?.fling("right");
  });
  const card = cards[i];
  return (
    <div>
      <Progress value={i + 1} total={cards.length} label={`Card ${i + 1} of ${cards.length}`} />
      <SwipeCard handleRef={swipe} tone="nav" canSwipe={canSwipe} onSwipe={onSwipe} leftLabel="Next" rightLabel="Back">
        <FlipCard card={card} flipped={flipped} backFirst={backFirst} onFlip={() => setFlipped((f) => !f)} />
      </SwipeCard>
      <div className="mt-5 flex items-center justify-between gap-2">
        <button type="button" onClick={() => swipe.current?.fling("right")} disabled={i === 0} className="rounded-full bg-surface-2 px-4 py-2.5 hover:brightness-95 disabled:opacity-40">
          Previous
        </button>
        {i === cards.length - 1 ? (
          <button type="button" onClick={onRestart} className="rounded-full bg-accent px-4 py-2.5 font-semibold text-accent-ink hover:opacity-90">
            Start over
          </button>
        ) : (
          <button type="button" onClick={() => swipe.current?.fling("left")} className="rounded-full bg-accent px-4 py-2.5 font-semibold text-accent-ink hover:opacity-90">
            Next card
          </button>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-muted">
        <span className="sm:hidden">Tap to flip, swipe left for the next card</span>
        <span className="hidden sm:inline">
          <Kbd>Space</Kbd> flip, <Kbd>←</Kbd> <Kbd>→</Kbd> previous and next, or drag the card
        </span>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- Memorize mode
function MemorizeMode({ cards, backFirst, onRestart }: { cards: StudyCard[]; backFirst: boolean; onRestart: () => void }) {
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const [state, setState] = useState<MemorizeState>(() => startMemorize(cards.map((c) => c.id)));
  const [flipped, setFlipped] = useState(false);
  const swipe = useRef<SwipeHandle>(null);
  // Right = knew it, left = didn't. Grading only unlocks once the answer is showing.
  const grade = (knew: boolean) => {
    if (!flipped) return setFlipped(true);
    swipe.current?.fling(knew ? "right" : "left");
  };
  const onSwipe = (dir: "left" | "right") => {
    setState((s) => answerMemorize(s, dir === "right"));
    setFlipped(false);
  };
  useKeys((e) => {
    if (state.done) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      setFlipped((f) => !f);
    } else if (e.key === "1" || e.key === "ArrowLeft") grade(false);
    else if (e.key === "2" || e.key === "ArrowRight") grade(true);
  });

  if (state.done) {
    const score = memorizeScore(state, cards.length);
    const missed = state.everMissed.map((id) => byId.get(id)!).filter(Boolean);
    return (
      <Results
        score={score}
        headline={`You knew ${state.knownFirstTry.length} of ${cards.length} cards on the first try`}
        detail={state.round > 1 ? `…and learned the rest in ${state.round - 1} more round${state.round > 2 ? "s" : ""}.` : "Every card first time. Nice."}
        review={missed.map((c) => ({ front: c.front, back: c.back, sourcePage: c.sourcePage }))}
        reviewTitle="Cards you missed at least once"
        onRestart={onRestart}
      />
    );
  }

  const card = byId.get(state.queue[0])!;
  const doneThisRound = cards.length - state.queue.length;
  return (
    <div>
      <Progress
        value={state.round === 1 ? doneThisRound : cards.length - state.queue.length - state.missedThisRound.length}
        total={cards.length}
        label={state.round === 1 ? `Round 1 · ${state.queue.length} left` : `Round ${state.round} · reviewing ${state.queue.length} missed card${state.queue.length === 1 ? "" : "s"}`}
      />
      <SwipeCard handleRef={swipe} tone="grade" canSwipe={() => flipped} onSwipe={onSwipe} leftLabel="Didn't know" rightLabel="Knew it" blockedHint="Flip it first, then swipe">
        <FlipCard card={card} flipped={flipped} backFirst={backFirst} onFlip={() => setFlipped((f) => !f)} />
      </SwipeCard>
      {flipped ? (
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => grade(false)} className="rounded-full bg-danger/10 px-4 py-3 font-semibold text-danger hover:bg-danger/15">
            ✗ Didn&rsquo;t know
          </button>
          <button type="button" onClick={() => grade(true)} className="rounded-full bg-ok/10 px-4 py-3 font-semibold text-ok hover:bg-ok/15">
            ✓ Knew it
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setFlipped(true)} className="mt-5 w-full rounded-full bg-accent px-4 py-3 font-semibold text-accent-ink hover:opacity-90">
          Show answer
        </button>
      )}
      <p className="mt-4 text-center text-xs text-muted">
        <span className="sm:hidden">Tap to flip, then swipe right if you knew it, left if you didn&rsquo;t</span>
        <span className="hidden sm:inline">
          <Kbd>Space</Kbd> flip, then <Kbd>→</Kbd> knew it or <Kbd>←</Kbd> didn&rsquo;t, or drag the card
        </span>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- Review mode (spaced repetition)
function ReviewMode({
  deckId,
  cards,
  backFirst,
  shuffled,
  onPractise,
  onFirstAnswer,
}: {
  deckId: string;
  cards: StudyCard[];
  backFirst: boolean;
  shuffled: boolean;
  onPractise: () => void;
  onFirstAnswer: () => void;
}) {
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const today = dayKey();
  const [srs, setSrs] = useState<DeckSrs | null>(null);
  const [session, setSession] = useState<MemorizeState | null>(null);
  const [counts, setCounts] = useState({ due: 0, fresh: 0 });
  const answered = useRef(new Set<string>());
  const [flipped, setFlipped] = useState(false);
  const swipe = useRef<SwipeHandle>(null);

  useEffect(() => {
    const state = loadDeckSrs(deckId);
    const { due, fresh } = reviewQueue(
      cards.map((c) => c.id),
      state,
      today,
    );
    const ids = [...due, ...fresh];
    setSrs(state);
    setCounts({ due: due.length, fresh: fresh.length });
    setSession(startMemorize(shuffled ? shuffle(ids) : ids));
    // Built once per session; later answers update srs without rebuilding the queue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const grade = (knew: boolean) => {
    if (!flipped) return setFlipped(true);
    swipe.current?.fling(knew ? "right" : "left");
  };
  const onSwipe = (dir: "left" | "right") => {
    if (!session || !srs) return;
    const id = session.queue[0];
    const knew = dir === "right";
    // Only the first answer in a session schedules the card; repeats are practice.
    if (!answered.current.has(id)) {
      answered.current.add(id);
      if (answered.current.size === 1) onFirstAnswer();
      const next = recordAnswer(srs, id, knew, today);
      setSrs(next);
      saveDeckSrs(deckId, next);
    }
    setSession((s) => (s ? answerMemorize(s, knew) : s));
    setFlipped(false);
  };
  useKeys((e) => {
    if (!session || session.done) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      setFlipped((f) => !f);
    } else if (e.key === "1" || e.key === "ArrowLeft") grade(false);
    else if (e.key === "2" || e.key === "ArrowRight") grade(true);
  });

  if (!session || !srs) return null;

  const fmtDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
  const upcoming = nextDue(srs, today);

  if (session.done) {
    const total = counts.due + counts.fresh;
    if (total === 0) {
      return (
        <div className="rounded-[2rem] bg-surface p-8 text-center shadow-tile sm:p-10">
          <p className="font-display text-4xl font-semibold">All caught up.</p>
          <p className="mt-3 text-muted">{upcoming ? `Your next review is on ${fmtDay(upcoming)}.` : "Nothing to review in this topic yet."}</p>
          <button type="button" onClick={onPractise} className="mt-6 rounded-full bg-surface-2 px-5 py-2.5 font-medium hover:brightness-95">
            Practise anyway in Memorize
          </button>
        </div>
      );
    }
    const missed = session.everMissed.length;
    return (
      <div className="rounded-[2rem] bg-surface p-8 text-center shadow-tile sm:p-10" aria-live="polite">
        <p className="font-display text-4xl font-semibold">Done for today.</p>
        <p className="mt-3 text-muted">
          You reviewed {total} card{total === 1 ? "" : "s"}
          {missed ? `, and ${missed} will come back tomorrow` : ", and knew every one"}.
          {upcoming ? ` Next review: ${fmtDay(upcoming)}.` : ""}
        </p>
        <p className="mx-auto mt-6 max-w-md text-sm text-muted">
          {srs.exam && srs.exam > today
            ? "Cards come back sooner than usual because you set an exam date. Cards you miss start again tomorrow."
            : "Cards you know come back after 1, 3, 7, 16 and then 35 days. Cards you miss start again tomorrow."}{" "}
          Progress is saved on this device.
        </p>
      </div>
    );
  }

  const card = byId.get(session.queue[0]);
  if (!card) return null;
  const isNew = !srs.cards[card.id] && !answered.current.has(card.id);
  return (
    <div>
      <Progress
        value={counts.due + counts.fresh - session.queue.length - session.missedThisRound.length}
        total={counts.due + counts.fresh}
        label={session.round === 1 ? `${counts.due} due, ${counts.fresh} new today` : `Going over ${session.queue.length} missed card${session.queue.length === 1 ? "" : "s"}`}
      />
      <SwipeCard handleRef={swipe} tone="grade" canSwipe={() => flipped} onSwipe={onSwipe} leftLabel="Didn't know" rightLabel="Knew it" blockedHint="Flip it first, then swipe">
        <div className="relative">
          {isNew && <span className="absolute -top-2 left-6 z-10 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-ink">New</span>}
          <FlipCard card={card} flipped={flipped} backFirst={backFirst} onFlip={() => setFlipped((f) => !f)} />
        </div>
      </SwipeCard>
      {flipped ? (
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => grade(false)} className="rounded-full bg-danger/10 px-4 py-3 font-semibold text-danger hover:bg-danger/15">
            ✗ Didn&rsquo;t know
          </button>
          <button type="button" onClick={() => grade(true)} className="rounded-full bg-ok/10 px-4 py-3 font-semibold text-ok hover:bg-ok/15">
            ✓ Knew it
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setFlipped(true)} className="mt-5 w-full rounded-full bg-accent px-4 py-3 font-semibold text-accent-ink hover:brightness-110">
          Show answer
        </button>
      )}
      <p className="mt-4 text-center text-xs text-muted">Swipe right if you knew it, left if you didn&rsquo;t. Progress is saved on this device.</p>
    </div>
  );
}

// ---------------------------------------------------------------- Test mode
function TestMode({ cards, onRestart }: { cards: StudyCard[]; onRestart: () => void }) {
  const [questions] = useState<TestQuestion[]>(() => buildTest(cards, 20));
  const [qi, setQi] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const q = questions[qi];
  const finished = qi >= questions.length;

  const choose = (idx: number) => {
    if (picked !== null || finished) return;
    setPicked(idx);
    setAnswers((a) => [...a, idx === q.answerIndex]);
  };
  const next = () => {
    if (picked === null) return;
    setPicked(null);
    setQi((x) => x + 1);
  };
  useKeys((e) => {
    if (finished) return;
    const n = Number(e.key);
    if (n >= 1 && n <= (q?.options.length ?? 0)) choose(n - 1);
    else if (e.key === "Enter" || e.key === "ArrowRight") next();
  });

  if (questions.length < 2) return <p className="text-center text-muted">There aren&rsquo;t enough similar cards here for a fair test. Pick a bigger topic.</p>;

  if (finished) {
    const right = answers.filter(Boolean).length;
    const wrong = questions.filter((_, i) => !answers[i]);
    const byId = new Map(cards.map((c) => [c.id, c]));
    return (
      <Results
        score={Math.round((right / questions.length) * 100)}
        headline={`${right} of ${questions.length} correct`}
        detail={wrong.length ? "Review the ones you missed, then try Memorize mode on them." : "Perfect score."}
        review={wrong.map((w) => {
          const c = byId.get(w.cardId)!;
          return { front: c.front, back: c.back, sourcePage: c.sourcePage };
        })}
        reviewTitle="Questions you got wrong"
        onRestart={onRestart}
      />
    );
  }

  return (
    <div>
      <Progress value={qi} total={questions.length} label={`Question ${qi + 1} of ${questions.length}`} />
      <div className="rounded-[2rem] bg-surface p-6 shadow-tile sm:p-10">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{q.cloze ? "Fill in the blank" : "Which definition matches?"}</p>
        <h2 className="mt-2 font-display text-2xl font-semibold leading-snug">{q.prompt}</h2>
        <ol className="mt-5 grid gap-2">
          {q.options.map((opt, idx) => {
            const state = picked === null ? "idle" : idx === q.answerIndex ? "right" : idx === picked ? "wrong" : "dim";
            return (
              <li key={idx}>
                <button
                  type="button"
                  onClick={() => choose(idx)}
                  disabled={picked !== null}
                  className={`flex w-full items-start gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors ${
                    state === "right"
                      ? "border-[var(--ok)] bg-[color-mix(in_srgb,var(--ok)_12%,transparent)]"
                      : state === "wrong"
                        ? "border-danger bg-danger/10"
                        : state === "dim"
                          ? "border-border opacity-60"
                          : "border-transparent bg-surface-2 hover:bg-accent-soft"
                  }`}
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold">{idx + 1}</span>
                  <span className="leading-relaxed">{opt}</span>
                </button>
              </li>
            );
          })}
        </ol>
        {picked !== null && (
          <div className="mt-4 flex items-center justify-between gap-3" aria-live="polite">
            <p className={picked === q.answerIndex ? "font-medium text-[var(--ok)]" : "font-medium text-danger"}>{picked === q.answerIndex ? "Correct!" : "Not quite. The right answer is highlighted."}</p>
            <button type="button" onClick={next} className="rounded-full bg-accent px-4 py-2 font-medium text-accent-ink hover:opacity-90" autoFocus>
              {qi === questions.length - 1 ? "See results" : "Next →"}
            </button>
          </div>
        )}
      </div>
      <p className="mt-4 hidden text-center text-xs text-muted sm:block">
        <Kbd>1</Kbd>–<Kbd>4</Kbd> choose · <Kbd>Enter</Kbd> next
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- results
function Results({
  score,
  headline,
  detail,
  review,
  reviewTitle,
  onRestart,
}: {
  score: number;
  headline: string;
  detail: string;
  review: { front: string; back: string; sourcePage: number }[];
  reviewTitle: string;
  onRestart: () => void;
}) {
  return (
    <div className="rounded-[2rem] bg-surface p-8 text-center shadow-tile sm:p-10" aria-live="polite">
      <p className="font-display text-5xl font-semibold text-accent">{score}%</p>
      <h2 className="mt-3 text-xl font-semibold">{headline}</h2>
      <p className="mt-1 text-muted">{detail}</p>
      <button type="button" onClick={onRestart} className="mt-5 rounded-full bg-accent px-5 py-2.5 font-medium text-accent-ink hover:opacity-90">
        Study again
      </button>
      {review.length > 0 && (
        <div className="mt-8 text-left">
          <h3 className="text-sm font-semibold">{reviewTitle}</h3>
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
            {review.map((r, i) => (
              <li key={i} className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] sm:gap-4">
                <span className="font-medium">{r.front}</span>
                <span className="text-muted">
                  {r.back} <span className="whitespace-nowrap font-mono text-xs">· {sourceLabel(r.sourcePage)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
