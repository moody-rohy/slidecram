/**
 * Study-mode logic, kept free of React so it can be unit-tested.
 *
 * Modelled on how Cram.com's study modes worked (Cram retired on 9 Nov 2026):
 * - Cards: flip through the whole set, optionally shuffled or back-first.
 * - Memorize: mark each card right/wrong; the next round repeats only the
 *   cards you missed, until none are left. Score shown at the end.
 * - Test: multiple-choice questions whose wrong options are other cards'
 *   answers from the same deck.
 */
import type { CardKind } from "@/lib/types";

export interface StudyCard {
  id: string;
  front: string;
  back: string;
  topic: string;
  kind: CardKind;
  sourcePage: number;
}

/** Deterministic PRNG (mulberry32) so shuffles are testable with a seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle returning a new array. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------------------------------------------------------------- Memorize
export interface MemorizeState {
  round: number;
  queue: string[]; // card ids left in this round
  missedThisRound: string[];
  knownFirstTry: string[]; // right on first sight (for the score)
  everMissed: string[];
  done: boolean;
}

export function startMemorize(ids: string[]): MemorizeState {
  return { round: 1, queue: [...ids], missedThisRound: [], knownFirstTry: [], everMissed: [], done: ids.length === 0 };
}

/** Record an answer for the card at the front of the queue. */
export function answerMemorize(state: MemorizeState, knew: boolean, random: () => number = Math.random): MemorizeState {
  if (state.done || state.queue.length === 0) return state;
  const [current, ...rest] = state.queue;
  const missedThisRound = knew ? state.missedThisRound : [...state.missedThisRound, current];
  const everMissed = knew || state.everMissed.includes(current) ? state.everMissed : [...state.everMissed, current];
  const knownFirstTry = knew && state.round === 1 ? [...state.knownFirstTry, current] : state.knownFirstTry;

  if (rest.length > 0) return { ...state, queue: rest, missedThisRound, everMissed, knownFirstTry };
  // End of round: repeat only the misses (shuffled), or finish.
  if (missedThisRound.length === 0) return { ...state, queue: [], missedThisRound: [], everMissed, knownFirstTry, done: true };
  return { round: state.round + 1, queue: shuffle(missedThisRound, random), missedThisRound: [], everMissed, knownFirstTry, done: false };
}

/** Percentage known on the first try (Cram's end-of-session score). */
export function memorizeScore(state: MemorizeState, total: number): number {
  return total === 0 ? 0 : Math.round((state.knownFirstTry.length / total) * 100);
}

// ---------------------------------------------------------------- Test (multiple choice)
export interface TestQuestion {
  cardId: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  /** Fill-in-the-blank: the options complete the sentence instead of defining a term. */
  cloze: boolean;
}

const sameAnswer = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Build multiple-choice questions: the correct back plus up to 3 distinct
 * backs from other cards, preferring cards from the same topic (harder,
 * more exam-like distractors).
 *
 * Fill-in-the-blank answers are a word or two and other answers are whole
 * sentences, so the two are never mixed: the odd one out would give the answer
 * away. A card with no fair wrong option is skipped and another takes its place.
 */
export function buildTest(cards: StudyCard[], count: number, random: () => number = Math.random): TestQuestion[] {
  const questions: TestQuestion[] = [];
  for (const card of shuffle(cards, random)) {
    if (questions.length >= count) break;
    const cloze = card.kind === "cloze";
    const others = cards.filter((c) => c.id !== card.id && (c.kind === "cloze") === cloze);
    const sameTopic = shuffle(others.filter((c) => c.topic === card.topic), random);
    const otherTopic = shuffle(others.filter((c) => c.topic !== card.topic), random);
    const answers = [card.back];
    for (const c of [...sameTopic, ...otherTopic]) {
      if (answers.length >= 4) break;
      if (!answers.some((a) => sameAnswer(a, c.back))) answers.push(c.back);
    }
    if (answers.length < 2) continue;
    const options = shuffle(answers, random);
    questions.push({ cardId: card.id, prompt: card.front, options, answerIndex: options.indexOf(card.back), cloze });
  }
  return questions;
}
