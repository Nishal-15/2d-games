/**
 * rng.js — small seeded pseudo-random generator (mulberry32).
 * The same seed always produces the same sequence, so hazards are identical
 * on every attempt of a level: fair, learnable and testable.
 */
export function createRng(seed) {
  let state = seed >>> 0;

  /** Next float in [0, 1). */
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    /** Float in [min, max). */
    range: (min, max) => min + next() * (max - min),
  };
}
