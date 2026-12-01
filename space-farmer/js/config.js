/**
 * config.js — shared constants. Has no imports, so any module can use it
 * without creating circular dependencies.
 */
export const WIDTH = 960;
export const HEIGHT = 540;

// ---------- Loop ----------
export const FPS_CAP = 60;    // maximum frames processed per second
export const MAX_DT = 0.1;    // seconds; clamps huge jumps (tab switch, breakpoint)

// ---------- Key bindings (KeyboardEvent.code values) ----------
export const KEYS = {
  pause: ['KeyP', 'Escape'],
  toggleFps: ['KeyF'],
};
