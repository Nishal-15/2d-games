/**
 * state.js — the central GameState object and the state machine around it.
 * Every module reads and writes game data here; nothing keeps its own copy.
 */
import { TOTAL_LEVELS, LEVEL_START } from './config.js';

// ---------- States ----------
export const STATES = Object.freeze({
  MENU: 'MENU',
  TUTORIAL_INTRO: 'TUTORIAL_INTRO',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  WIN: 'WIN',
  LOSE: 'LOSE',
});

// Allowed moves between states. Anything else is a bug and is rejected.
const TRANSITIONS = Object.freeze({
  [STATES.MENU]: [STATES.TUTORIAL_INTRO],
  [STATES.TUTORIAL_INTRO]: [STATES.PLAYING, STATES.MENU],
  [STATES.PLAYING]: [STATES.PAUSED, STATES.LEVEL_COMPLETE, STATES.WIN, STATES.LOSE],
  [STATES.PAUSED]: [STATES.PLAYING, STATES.MENU],
  [STATES.LEVEL_COMPLETE]: [STATES.PLAYING, STATES.MENU],
  [STATES.WIN]: [STATES.MENU],
  [STATES.LOSE]: [STATES.MENU],
});

// ---------- The one state object ----------
export const GameState = {
  current: STATES.MENU,
  previous: null,
  stateTime: 0,   // seconds spent in the current state
  animTime: 0,    // seconds of unpaused time, drives background animation

  level: 1,       // 1-based level number
  score: 0,
  timer: 0,       // seconds remaining in the current level
  water: 0,       // remaining water units
  light: 0,       // remaining light units

  debug: {
    show: false,  // FPS + state inspector overlay
  },
};

/**
 * Move to `next` if the transition is allowed.
 * @returns {boolean} true if the state changed
 */
export function setState(next) {
  const from = GameState.current;
  if (!TRANSITIONS[from]?.includes(next)) {
    console.warn(`[GameState] Blocked transition ${from} -> ${next}`);
    return false;
  }
  GameState.previous = from;
  GameState.current = next;
  GameState.stateTime = 0;
  return true;
}

/** Reset everything for a brand-new run, starting at level 1. */
export function resetRun() {
  GameState.score = 0;
  loadLevel(1);
}

/** Load the starting values for `level`. */
export function loadLevel(level) {
  GameState.level = level;
  GameState.timer = LEVEL_START.timer;
  GameState.water = LEVEL_START.water;
  GameState.light = LEVEL_START.light;
}

export function isFinalLevel() {
  return GameState.level >= TOTAL_LEVELS;
}
