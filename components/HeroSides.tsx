"use client";

import { motion, useReducedMotion } from "motion/react";

/**
 * Wide-screen hero art that makes the headline literal:
 * lecture slides drift in on the left, flashcards come out on the right.
 * The "Agenda" slide is marked Skipped (the admin filter), and the cards can
 * be grabbed and thrown; they spring back home (velocity-aware, interruptible).
 * Hidden below 1360px, where there's no empty space to fill.
 */

const SLIDES = [
  { title: "Stacks", lines: [92, 78, 85], left: "3%", top: 40, rotate: -7 },
  { title: "Agenda", lines: [60, 70, 52], left: "9%", top: 250, rotate: 4, skipped: true },
  { title: "Hash Tables", lines: [88, 70, 80], left: "1%", top: 450, rotate: -3 },
];

const CARDS = [
  { front: "What is a stack?", slide: 8, right: "3%", top: 30, rotate: 6 },
  { front: "Circular queue", slide: 9, right: "9%", top: 245, rotate: -5 },
  { front: "BST property", slide: 11, right: "2%", top: 455, rotate: 3 },
];

export function HeroSides() {
  const reduce = useReducedMotion();
  const enter = (i: number, from: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, x: from },
          animate: { opacity: 1, x: 0 },
          transition: { type: "spring" as const, bounce: 0, duration: 0.7, delay: 0.15 + i * 0.08 },
        };

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 hidden h-[640px] min-[1360px]:block">
      {SLIDES.map((s, i) => (
        <motion.div key={s.title} {...enter(i, -60)} className="absolute w-56" style={{ left: s.left, top: s.top }}>
          <div
            className={`aspect-[16/10] rounded-2xl bg-surface p-4 shadow-float ${s.skipped ? "opacity-55" : ""}`}
            style={{ transform: `rotate(${s.rotate}deg)` }}
          >
            <p className="font-display text-sm font-semibold">{s.title}</p>
            <div className="mt-3 space-y-2">
              {s.lines.map((w, j) => (
                <div key={j} className="flex items-center gap-1.5">
                  <span className="h-1 w-1 shrink-0 rounded-full bg-muted/50" />
                  <span className={`h-1.5 rounded-full ${j === 0 && !s.skipped ? "bg-highlight" : "bg-surface-2"}`} style={{ width: `${w}%` }} />
                </div>
              ))}
            </div>
            {s.skipped && (
              <span className="absolute bottom-3 right-3 rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger">Skipped</span>
            )}
          </div>
        </motion.div>
      ))}

      {CARDS.map((c, i) => (
        <motion.div key={c.front} {...enter(i, 60)} className="absolute w-52" style={{ right: c.right, top: c.top }}>
          <motion.div
            drag
            dragSnapToOrigin
            dragElastic={0.55}
            dragTransition={{ bounceStiffness: 300, bounceDamping: 22 }}
            whileDrag={{ scale: 1.05, rotate: 0 }}
            whileHover={reduce ? undefined : { scale: 1.02 }}
            style={{ rotate: c.rotate }}
            className="no-press pointer-events-auto flex aspect-[3/2] cursor-grab flex-col rounded-2xl bg-surface p-4 shadow-float active:cursor-grabbing"
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-muted">Term</span>
              <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent">Slide {c.slide}</span>
            </div>
            <p className="mt-auto font-display text-lg font-semibold leading-tight">{c.front}</p>
          </motion.div>
        </motion.div>
      ))}
    </div>
  );
}
