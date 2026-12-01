"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform, type AnimationPlaybackControls } from "motion/react";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { DRAG_SLOP, decideSwipe, releaseVelocity, rubberband, type Sample } from "@/lib/study/gesture";

export type SwipeDir = "left" | "right";
export interface SwipeHandle {
  /** Animate the card off in a direction (buttons/keyboard use the same motion as a swipe). */
  fling: (dir: SwipeDir) => void;
}

type Props = {
  children: React.ReactNode;
  /** Called once the card has left the screen. */
  onSwipe: (dir: SwipeDir) => void;
  /** Whether a swipe in this direction is allowed right now; otherwise the card rubber-bands. */
  canSwipe: (dir: SwipeDir) => boolean;
  leftLabel: string;
  rightLabel: string;
  tone: "grade" | "nav";
  /** Shown while dragging when no direction is allowed (e.g. "Flip it first"). */
  blockedHint?: string;
  handleRef?: Ref<SwipeHandle>;
};

/**
 * A card you can throw. Behaviour follows Apple's fluid-interface rules:
 * 1:1 tracking from the grab point, interruptible spring animations that
 * start from the live value, release velocity handed to the spring, momentum
 * projection to decide the outcome, rubber-banding where a swipe isn't
 * allowed, and exit/entry along the swipe direction.
 */
export function SwipeCard({ children, onSwipe, canSwipe, leftLabel, rightLabel, tone, blockedHint, handleRef }: Props) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const enter = useMotionValue(1); // 0..1 entrance progress for the next card
  const rotate = useTransform(x, [-320, 0, 320], reduce ? [0, 0, 0] : [-9, 0, 9]);
  const rightOpacity = useTransform(x, [16, 110], [0, 1]);
  const leftOpacity = useTransform(x, [-110, -16], [1, 0]);
  const scale = useTransform(enter, [0, 1], [0.94, 1]);
  const opacity = useTransform(enter, [0, 1], [0, 1]);

  const anim = useRef<AnimationPlaybackControls | null>(null);
  const gen = useRef(0); // invalidates callbacks from interrupted animations
  const press = useRef<{ id: number; startX: number; startY: number; grab: number; dragging: boolean; samples: Sample[] } | null>(null);
  const suppressClick = useRef(false);
  const [blocked, setBlocked] = useState(false);

  const width = () => box.current?.offsetWidth ?? 360;

  const stop = () => {
    anim.current?.stop();
    gen.current++;
  };

  const settle = (velocity: number) => {
    // Bounce only when the gesture carried momentum (apple-design §4).
    anim.current = animate(x, 0, { type: "spring", bounce: Math.abs(velocity) > 300 ? 0.25 : 0, duration: 0.4, velocity });
  };

  const commit = (dir: SwipeDir, velocity = 0) => {
    stop();
    const my = gen.current;
    if (tone === "grade" && "vibrate" in navigator) navigator.vibrate?.(8); // causal, on the commit frame
    if (reduce) {
      onSwipe(dir);
      x.jump(0);
      enter.jump(0);
      anim.current = animate(enter, 1, { duration: 0.2, ease: "easeOut" });
      return;
    }
    const target = (dir === "right" ? 1 : -1) * (width() * 1.25 + 80);
    anim.current = animate(x, target, { type: "spring", bounce: 0, duration: 0.32, velocity });
    anim.current.finished.then(() => {
      if (gen.current !== my) return; // grabbed again mid-flight
      onSwipe(dir);
      // Spatial consistency: in nav mode the next card arrives from the side it is going to;
      // in grade mode it rises from the stack underneath.
      x.jump(tone === "nav" ? (dir === "left" ? 1 : -1) * 70 : 0);
      enter.jump(0);
      anim.current = animate(x, 0, { type: "spring", bounce: 0, duration: 0.35 });
      animate(enter, 1, { type: "spring", bounce: 0, duration: 0.35 });
    });
  };

  useImperativeHandle(handleRef, () => ({ fling: (dir) => canSwipe(dir) && commit(dir) }));

  // Settle cleanly if the component unmounts mid-animation.
  useEffect(() => () => anim.current?.stop(), []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    stop(); // interrupt: continue from the live on-screen value
    enter.jump(1);
    press.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, grab: e.clientX - x.get(), dragging: false, samples: [{ x: e.clientX, t: e.timeStamp }] };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    if (!p.dragging) {
      if (Math.abs(dx) > DRAG_SLOP && Math.abs(dx) > Math.abs(dy)) {
        p.dragging = true;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } else if (Math.abs(dy) > DRAG_SLOP) {
        press.current = null; // vertical intent: let the page scroll
        settle(0);
        return;
      } else return;
    }
    const raw = e.clientX - p.grab;
    const dir: SwipeDir = raw >= 0 ? "right" : "left";
    const allowed = canSwipe(dir);
    setBlocked(!allowed && !canSwipe(dir === "right" ? "left" : "right"));
    x.set(allowed ? raw : rubberband(raw, width()));
    p.samples.push({ x: e.clientX, t: e.timeStamp });
    if (p.samples.length > 12) p.samples.shift();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null;
    setBlocked(false);
    if (!p || p.id !== e.pointerId || !p.dragging) return;
    suppressClick.current = true;
    const v = releaseVelocity(p.samples);
    const dir = decideSwipe(x.get(), v, width());
    if (dir && canSwipe(dir)) commit(dir, v);
    else settle(v);
  };

  const good = tone === "grade";
  return (
    <div ref={box} className="relative select-none">
      {good && <div aria-hidden="true" className="absolute inset-x-4 -bottom-2.5 top-2.5 rounded-2xl border border-border bg-surface opacity-70" />}
      <motion.div
        style={{ x, rotate, scale, opacity, touchAction: "pan-y" }}
        className="relative cursor-grab active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={(e) => {
          if (suppressClick.current) {
            suppressClick.current = false;
            e.stopPropagation();
            e.preventDefault();
          }
        }}
      >
        {children}
        <motion.span
          aria-hidden="true"
          style={{ opacity: rightOpacity }}
          className={`pointer-events-none absolute left-5 top-14 -rotate-6 rounded-lg border-2 px-3 py-1 text-sm font-bold ${good ? "border-ok bg-bg text-ok" : "border-accent bg-bg text-accent"}`}
        >
          {rightLabel}
        </motion.span>
        <motion.span
          aria-hidden="true"
          style={{ opacity: leftOpacity }}
          className={`pointer-events-none absolute right-5 top-14 rotate-6 rounded-lg border-2 px-3 py-1 text-sm font-bold ${good ? "border-danger bg-bg text-danger" : "border-accent bg-bg text-accent"}`}
        >
          {leftLabel}
        </motion.span>
        {blocked && blockedHint && (
          <span className="pointer-events-none absolute inset-x-0 bottom-12 mx-auto w-max rounded-full bg-text px-3 py-1 text-xs font-semibold text-bg">{blockedHint}</span>
        )}
      </motion.div>
    </div>
  );
}
