"use client";

import { useState } from "react";

/**
 * Homepage demo: one slide from the sample lecture gets highlighted and turns
 * into the flashcard SlideCram actually generated from it (from the example
 * deck). Click the card to flip it; "Another slide" cycles examples.
 */

type Example = {
  slide: number;
  title: string;
  bullets: string[];
  highlight: number; // index of the bullet the card comes from
  front: string;
  back: string;
};

const EXAMPLES: Example[] = [
  {
    slide: 9,
    title: "Queues",
    bullets: [
      "A queue is a First In, First Out (FIFO) collection: items leave in the order they arrived.",
      "enqueue(x) adds at the rear and dequeue() removes from the front, both O(1).",
      "A circular queue reuses array space by wrapping the rear index around with modulo.",
    ],
    highlight: 0,
    front: "What is a queue?",
    back: "A First In, First Out collection where items leave in the order they arrived. Enqueue adds at the rear and dequeue removes from the front.",
  },
  {
    slide: 5,
    title: "Arrays",
    bullets: [
      "An array stores elements of the same type in one contiguous block of memory.",
      "Access by index is O(1) because the address is computed as base + index × element size.",
      "Inserting or deleting in the middle is O(n) because later elements must be shifted.",
    ],
    highlight: 1,
    front: "Array memory address formula",
    back: "The memory address for an array index is computed using the formula: base + index × element size.",
  },
  {
    slide: 12,
    title: "Tree Traversals",
    bullets: [
      "Pre-order: Root, Left, Right. Used to copy a tree.",
      "In-order: Left, Root, Right. On a BST it visits keys in sorted order.",
      "Level-order visits nodes level by level using a queue (breadth-first).",
    ],
    highlight: 1,
    front: "In-order traversal sequence",
    back: "1) Left subtree 2) Root 3) Right subtree. When performed on a binary search tree, it visits keys in sorted order.",
  },
];

export function HeroDemo() {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const ex = EXAMPLES[i];

  return (
    <figure className="relative mx-auto w-full max-w-[34rem] pb-24 sm:pb-28" aria-label="Example: a lecture slide turned into a flashcard">
      {/* The slide */}
      <div key={`slide-${i}`} className="demo-slide relative rounded-lg bg-surface p-5 pb-16 sm:aspect-[16/10] sm:pb-7 shadow-[0_1px_0_var(--border),0_18px_40px_-24px_rgb(28_27_25/0.45)] ring-1 ring-border sm:p-7">
        <div className="absolute inset-x-0 top-0 h-1.5 rounded-t-lg bg-accent" aria-hidden="true" />
        <p className="font-display text-xl font-bold tracking-tight sm:text-2xl">{ex.title}</p>
        <ul className="mt-3 space-y-2 text-sm leading-snug sm:mt-4 sm:text-base">
          {ex.bullets.map((b, idx) => (
            <li key={idx} className="flex gap-2">
              <span className="mt-[0.45em] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
              <span className={idx === ex.highlight ? "demo-highlight" : "text-muted"}>{b}</span>
            </li>
          ))}
        </ul>
        <span className="absolute bottom-3 right-4 text-xs text-muted">Slide {ex.slide}</span>
      </div>

      {/* The card it became */}
      <button
        key={`card-${i}`}
        type="button"
        onClick={() => setFlipped((f) => !f)}
        className="demo-card flip-scene absolute -bottom-2 right-0 w-[78%] text-left sm:w-[72%]"
        aria-label={`Flashcard. ${flipped ? `Definition: ${ex.back}` : `Term: ${ex.front}`}. Click to flip.`}
      >
        <div className={`flip-card !min-h-[9.5rem] ${flipped ? "is-flipped" : ""}`}>
          <CardFace label="Term" text={ex.front} slide={ex.slide} big />
          <CardFace label="Definition" text={ex.back} slide={ex.slide} back />
        </div>
      </button>

      <figcaption className="absolute bottom-[-2.75rem] left-0 flex items-center gap-3 text-sm text-muted">
        <button
          type="button"
          onClick={() => {
            setFlipped(false);
            setI((x) => (x + 1) % EXAMPLES.length);
          }}
          className="rounded-full border border-border bg-surface px-3 py-1 text-text hover:border-accent"
        >
          Another slide
        </button>
        <span className="hidden sm:inline">Click the card to flip it</span>
      </figcaption>
    </figure>
  );
}

function CardFace({ label, text, slide, big, back }: { label: string; text: string; slide: number; big?: boolean; back?: boolean }) {
  return (
    <div className={`flip-face ${back ? "flip-back" : ""} flex flex-col rounded-xl border-2 border-text bg-bg p-4 shadow-[6px_6px_0_var(--accent)]`}>
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-accent">{label}</span>
        <span className="rounded bg-highlight px-1.5 py-0.5 font-semibold text-[#1c1b19]">from slide {slide}</span>
      </div>
      <p className={big ? "mt-auto pt-3 font-display text-xl font-bold leading-tight tracking-tight" : "mt-2 text-sm leading-relaxed"}>{text}</p>
    </div>
  );
}
