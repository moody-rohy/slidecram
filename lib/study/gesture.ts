/**
 * Gesture physics for swipeable study cards, following Apple's
 * "Designing Fluid Interfaces" (WWDC 2018) as translated in the apple-design
 * skill: momentum projection, rubber-banding and release velocity.
 */

/** Distance a flick would travel if it decelerated like iOS scrolling. */
export function project(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Progressive resistance past a boundary (never a hard stop). */
export function rubberband(offset: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0;
  return (offset * dimension * constant) / (dimension + constant * Math.abs(offset));
}

export interface Sample {
  x: number;
  t: number; // ms
}

/** Release velocity (px/s) from the last ~100ms of pointer samples. */
export function releaseVelocity(samples: Sample[], windowMs = 100): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  let first = samples[samples.length - 2];
  for (let i = samples.length - 2; i >= 0; i--) {
    if (last.t - samples[i].t > windowMs) break;
    first = samples[i];
  }
  const dt = last.t - first.t;
  return dt > 0 ? ((last.x - first.x) / dt) * 1000 : 0;
}

/**
 * Decide the outcome from where the gesture is *going*, not where it was
 * released: commit when the projected endpoint passes half the card width.
 */
export function decideSwipe(x: number, velocity: number, width: number, threshold = 0.5): "left" | "right" | null {
  const projected = x + project(velocity);
  if (projected > width * threshold) return "right";
  if (projected < -width * threshold) return "left";
  return null;
}

/** Hysteresis: ignore tiny movements so taps still flip the card. */
export const DRAG_SLOP = 10;
