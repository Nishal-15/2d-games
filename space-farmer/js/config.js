/**
 * config.js — shared constants. Has no imports, so any module can use it
 * without creating circular dependencies.
 */
export const WIDTH = 960;
export const HEIGHT = 540;
export const FLOOR_Y = 440; // floor line; sprites stand on it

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

// ---------- Input actions → KeyboardEvent.code values ----------
// Game code asks about actions ("interact"), never raw keys, so rebinding happens here only.
export const ACTIONS = Object.freeze({
  moveUp: ['KeyW', 'ArrowUp'],
  moveDown: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  interact: ['KeyE'],
  useTool: ['Space'],
  restart: ['KeyR'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter'],
  toggleDebug: ['KeyF'],
  // Temporary debug shortcuts until real win/lose rules exist.
  debugCompleteLevel: ['Digit1'],
  debugLose: ['Digit2'],
});
