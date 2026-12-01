/**
 * config.js — shared constants. Has no imports, so any module can use it
 * without creating circular dependencies.
 */
export const WIDTH = 960;
export const HEIGHT = 540;

// ---------- Loop ----------
export const FPS_CAP = 60;    // maximum frames processed per second
export const MAX_DT = 0.1;    // seconds; clamps huge jumps (tab switch, breakpoint)

// ---------- Levels ----------
export const TOTAL_LEVELS = 2;

// Placeholder starting values; per-level tuning moves to levels.js later.
export const LEVEL_START = Object.freeze({
  timer: 120, // seconds
  water: 100,
  light: 100,
});

// ---------- Key bindings (KeyboardEvent.code values) ----------
export const KEYS = {
  confirm: ['Enter', 'Space'],
  pause: ['KeyP', 'Escape'],
  toggleDebug: ['KeyF'],
  // Temporary debug shortcuts until real win/lose rules exist.
  debugCompleteLevel: ['Digit1'],
  debugLose: ['Digit2'],
};
