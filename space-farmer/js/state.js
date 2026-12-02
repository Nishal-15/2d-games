/**
 * state.js — the central GameState object and the state machine around it.
 * Every module reads and writes game data here; nothing keeps its own copy.
 * Level setup lives in levels.js (loadLevel), which fills in the per-level fields.
 */
import { resources } from './resources.js';
import { createLevelScore, levelTotal, scoreEndBonuses } from './scoring.js';
import { createDevState } from './devtools.js';

// ---------- States ----------
export const STATES = Object.freeze({
  MENU: 'MENU',
  INSTRUCTIONS: 'INSTRUCTIONS',
  TUTORIAL_INTRO: 'TUTORIAL_INTRO', // briefing shown before each level
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  WIN: 'WIN',
  LOSE: 'LOSE',
});

// Allowed moves between states. Anything else is a bug and is rejected.
const TRANSITIONS = Object.freeze({
  [STATES.MENU]: [STATES.TUTORIAL_INTRO, STATES.INSTRUCTIONS],
  [STATES.INSTRUCTIONS]: [STATES.MENU],
  [STATES.TUTORIAL_INTRO]: [STATES.PLAYING, STATES.MENU],
  // PLAYING -> PLAYING re-enters the state (restart level).
  [STATES.PLAYING]: [STATES.PLAYING, STATES.PAUSED, STATES.LEVEL_COMPLETE, STATES.WIN, STATES.LOSE],
  [STATES.PAUSED]: [STATES.PLAYING, STATES.MENU],
  // LEVEL_COMPLETE -> TUTORIAL_INTRO = next level's briefing; -> PLAYING = replay
  [STATES.LEVEL_COMPLETE]: [STATES.PLAYING, STATES.MENU, STATES.TUTORIAL_INTRO],
  [STATES.WIN]: [STATES.MENU, STATES.TUTORIAL_INTRO, STATES.PLAYING], // PLAYING = replay final level
  [STATES.LOSE]: [STATES.MENU, STATES.PLAYING],
});

// ---------- The one state object ----------
export const GameState = {
  current: STATES.MENU,
  previous: null,
  stateTime: 0,   // seconds spent in the current state
  animTime: 0,    // seconds of unpaused time, drives background animation
  menuIndex: 0,   // keyboard-selected button on menu screens
  transitions: 0, // counts setState calls (game.js allows one per input frame)

  // Run-wide (kept across levels; reset by resetRun)
  score: 0,         // HUD total = bankedScore + this level's running total
  bankedScore: 0,   // total from levels already completed this run
  levelResults: [], // [{ level, ...levelScore, total }] for each completed level

  // Per level (all reset by levels.js loadLevel)
  level: 1,            // 1-based level number
  levelConfig: null,   // the LEVELS[n] data this level was built from (read-only)
  timer: 0,            // seconds remaining
  timerMax: 0,         // seconds at the start of the level
  requiredMature: 0,   // mature plants needed to clear the level
  growthRules: null,   // CONFIG.growth merged with this level's `growth` overrides
  levelScore: createLevelScore(), // this level's breakdown (scoring.js)
  resources,           // { water, light, canister } — owned by resources.js (same object)
  entities: null,      // { slots, pots, player, tank, lamp }
  switches: [],        // WallSwitch sprites (same array as entities.switches)
  environment: null,   // hazards, flare cycle and shield shutter (environment.js)
  debris: null,        // seeded debris schedule + pieces in flight (debris.js), or null
  nearbySwitch: null,  // wall switch in reach, or null
  outcome: null,       // { won, reason } once the level ends (outcome.js), shown on the result panel
  nearbyPot: null,     // pot within the player's interaction radius (closest), or null
  nearTank: false,     // player is close enough to use the water dispenser
  fillingCanister: false, // dispenser is currently filling the carried canister
  stats: { pours: 0 }, // action counters (the tutorial checks these)
  tutorial: null,      // { active, stepIndex, target, completedAt } (tutorial.js)
  particles: [],       // visual-only droplets/splashes (particles.js)
  popups: [],          // visual-only floating score text (popups.js)
  shake: { magnitude: 0, duration: 0, time: 0, offsetX: 0, offsetY: 0 }, // screen shake (effects.js)

  debug: {
    show: false,         // FPS + state inspector overlay (F)
    showHitboxes: false, // collision boxes, play area and interaction radius (H)
  },
  dev: createDevState(), // cheat panel: { open, freezeTimer, invinciblePlants } (devtools.js)

  // Last-action message and click ripple.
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
  GameState.menuIndex = 0;
  GameState.transitions += 1;
  return true;
}

// ---------- Score ----------
/** Recompute the HUD score after any change to the level breakdown. */
export function refreshScore() {
  GameState.score = GameState.bankedScore + levelTotal(GameState.levelScore);
}

/**
 * Apply end-of-level bonuses, store this level's breakdown and bank its total.
 * @returns {object} the stored level result
 */
export function finishLevelScore() {
  const { levelScore, resources: pools } = GameState;
  scoreEndBonuses(levelScore, {
    waterLeft: pools.water.amount + pools.canister.amount,
    timeLeft: GameState.timer,
  });
  refreshScore();
  const result = { level: GameState.level, ...levelScore, total: levelTotal(levelScore) };
  GameState.levelResults.push(result);
  GameState.bankedScore = GameState.score;
  return result;
}

// ---------- Entity queries ----------
/** All world sprites in back-to-front draw order (lamp last so its light overlays the plants). */
export function getDrawList(state = GameState) {
  const entities = state.entities;
  if (!entities) return [];
  return [entities.tank, ...(entities.switches ?? []), ...entities.pots, entities.player, entities.lamp];
}

/** Sprites that block the player. */
export function getObstacles(state = GameState) {
  return getDrawList(state).filter((sprite) => sprite.solid);
}
