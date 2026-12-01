/**
 * config.js — shared constants. Has no imports, so any module can use it
 * without creating circular dependencies.
 */
export const WIDTH = 960;
export const HEIGHT = 540;
export const FLOOR_Y = 440; // floor line; sprites stand on it
export const CEILING_Y = 36; // bottom edge of the ceiling band
export const PILLAR_W = 34;  // side pillars (room walls)

// Area the player may move in: between the pillars, below the ceiling, above the floor.
export const PLAY_AREA = Object.freeze({
  left: PILLAR_W,
  right: WIDTH - PILLAR_W,
  top: CEILING_Y + 8,
  bottom: FLOOR_Y,
});

// ---------- Loop ----------
export const FPS_CAP = 60;    // maximum frames processed per second
export const MAX_DT = 0.1;    // seconds; clamps huge jumps (tab switch, breakpoint)

// ---------- Interaction ----------
export const INTERACTION_RADIUS = 36; // px from player hitbox center to a pot's bounds

// ---------- Plants ----------
export const PLANT_RULES = Object.freeze({
  hydrationPerPour: 25, // plant hydration gained from one pour (costs canister.pourCost water)
});

// ---------- Levels ----------
export const TOTAL_LEVELS = 2;

// Placeholder starting values; per-level tuning moves to levels.js later.
export const LEVEL_START = Object.freeze({
  timer: 120, // seconds
});

// ---------- Resources (defaults; levels.js may override max/start/capacity) ----------
export const RESOURCE_RULES = Object.freeze({
  water: {            // station tank supply (the global water pool)
    max: 200,
    start: 200,
    regenRate: 0.5,   // recycler trickle per second…
    regenDelay: 2,    // …resuming this many seconds after the last draw
  },
  canister: {         // water the farmer carries
    capacity: 40,     // carry limit
    start: 0,         // levels start with an empty canister
    fillRate: 25,     // per second while filling at the dispenser
    pourCost: 10,     // water per pour on a pot
  },
  light: {
    max: 100,         // lamp battery capacity
    start: 100,
    drainRate: 4,     // per second while the lamp is on
    regenRate: 6,     // per second while the lamp is off…
    regenDelay: 1.5,  // …once it has been off this many seconds
    minToSwitchOn: 5, // battery needed to turn the lamp back on
  },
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
  toggleHitboxes: ['KeyH'],
  // Temporary debug shortcuts until real win/lose rules exist.
  debugCompleteLevel: ['Digit1'],
  debugLose: ['Digit2'],
});
