/**
 * state.js — the central GameState object and the state machine around it.
 * Every module reads and writes game data here; nothing keeps its own copy.
 */
import { TOTAL_LEVELS, LEVEL_START } from './config.js';
import { buildScene, getLayout } from './levels.js';
import { resources, resetResources } from './resources.js';
import { createLevelScore, levelTotal, scoreEndBonuses } from './scoring.js';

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
  // PLAYING -> PLAYING re-enters the state (restart level).
  [STATES.PLAYING]: [STATES.PLAYING, STATES.PAUSED, STATES.LEVEL_COMPLETE, STATES.WIN, STATES.LOSE],
  [STATES.PAUSED]: [STATES.PLAYING, STATES.MENU],
  [STATES.LEVEL_COMPLETE]: [STATES.PLAYING, STATES.MENU],
  [STATES.WIN]: [STATES.MENU, STATES.TUTORIAL_INTRO],
  [STATES.LOSE]: [STATES.MENU, STATES.PLAYING],
});

// ---------- The one state object ----------
export const GameState = {
  current: STATES.MENU,
  previous: null,
  stateTime: 0,   // seconds spent in the current state
  animTime: 0,    // seconds of unpaused time, drives background animation

  level: 1,       // 1-based level number
  score: 0,       // run total shown on the HUD = bankedScore + this level's running total
  bankedScore: 0, // total from levels already completed this run
  levelScore: createLevelScore(), // this level's breakdown (scoring.js)
  levelResults: [], // [{ level, ...levelScore, total }] for each completed level
  timer: 0,       // seconds remaining in the current level

  // { water, light, canister } — owned by resources.js (same object).
  resources,

  entities: null, // { slots, pots, player, tank, lamp } — built per level by levels.js
  nearbyPot: null, // pot within the player's interaction radius (closest), or null
  nearTank: false, // player is close enough to use the water dispenser
  fillingCanister: false, // dispenser is currently filling the carried canister
  particles: [],          // visual-only droplets/splashes (particles.js)
  popups: [],             // visual-only floating score text (popups.js)

  debug: {
    show: false,         // FPS + state inspector overlay (F)
    showHitboxes: false, // collision boxes, play area and interaction radius (H)
  },

  // Visual feedback for input until real gameplay consumes it.
  feedback: {
    lastAction: null, // { label, at } — at = animTime when it happened
    click: null,      // { x, y, at }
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
  GameState.bankedScore = 0;
  GameState.levelResults = [];
  loadLevel(1);
}

/** Recompute the HUD score after any change to the level breakdown. */
export function refreshScore() {
  GameState.score = GameState.bankedScore + levelTotal(GameState.levelScore);
}

/**
 * Apply end-of-level bonuses, store this level's breakdown and bank its total.
 * @returns {object} the stored level result
 */
export function finishLevelScore() {
  const { levelScore, resources } = GameState;
  scoreEndBonuses(levelScore, {
    waterLeft: resources.water.amount + resources.canister.amount,
    timeLeft: GameState.timer,
  });
  refreshScore();
  const result = { level: GameState.level, ...levelScore, total: levelTotal(levelScore) };
  GameState.levelResults.push(result);
  GameState.bankedScore = GameState.score;
  return result;
}

/** Load the starting values for `level`. */
export function loadLevel(level) {
  GameState.level = level;
  GameState.timer = LEVEL_START.timer;
  resetResources(getLayout(level).resources);
  GameState.entities = buildScene(level);
  GameState.nearbyPot = null;
  GameState.nearTank = false;
  GameState.fillingCanister = false;
  GameState.particles.length = 0;
  GameState.popups.length = 0;
  GameState.levelScore = createLevelScore(); // replaying a level discards its unbanked points
  refreshScore();
  GameState.feedback.lastAction = null;
  GameState.feedback.click = null;
}

/** All world sprites in back-to-front draw order (lamp last so its light overlays the plants). */
export function getDrawList(state = GameState) {
  const entities = state.entities;
  if (!entities) return [];
  return [entities.tank, ...entities.pots, entities.player, entities.lamp];
}

/** Sprites that block the player. */
export function getObstacles(state = GameState) {
  return getDrawList(state).filter((sprite) => sprite.solid);
}

export function isFinalLevel() {
  return GameState.level >= TOTAL_LEVELS;
}
