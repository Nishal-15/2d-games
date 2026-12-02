/**
 * levels.js — every level described as data, plus loadLevel(n) which rebuilds
 * the whole level from that data.
 *
 * A level entry:
 *   name            shown on the HUD and the level briefing
 *   intro           briefing lines shown before the level starts
 *   timer           seconds on the countdown
 *   tutorial        true to run the step-by-step guide (tutorial.js)
 *   requiredMature  mature plants needed to clear the level (the win condition)
 *   pots            { count, centerX, spacing }: an evenly spaced row of pot slots
 *                   (or `slots: [{ x }, …]` to place them by hand)
 *   plants          optional per-slot start: stage name, Plant options, or null (empty slot).
 *                   Missing entries default to SEED.
 *   resources       starting amounts and caps:
 *                   { water: { max, start }, light: { max, start }, canister: { capacity, start } }
 *   hazards         { cold, humid, solarFlares } — environment problems (environment.js)
 *   debris          optional { seed, firstAt, minGap, maxGap }: seeded space-debris schedule (debris.js)
 *   switches        wall levers the player toggles with E ({ id, type, label, x, startsOn });
 *                   type is a SWITCH_TYPES value: heater, vent or shield
 *   tank, player, lamp   positions ({ x } / { y, angle, tuning? })
 *   growth          optional overrides of CONFIG.growth for this level (difficulty tuning)
 *   lamp.tuning     optional overrides of CONFIG.lamp (e.g. a wider, more forgiving beam)
 */
import { FLOOR_Y, CEILING_Y, PLAY_AREA, CONFIG } from './config.js';
import { GameState, refreshScore } from './state.js';
import { resetResources } from './resources.js';
import { createLevelScore } from './scoring.js';
import { resetTutorial } from './tutorial.js';
import { WallSwitch, SWITCH_TYPES } from './switches.js';
import { createEnvironment } from './environment.js';
import { createDebrisState } from './debris.js';
import { createShake } from './effects.js';
import { Player } from './player.js';
import { Plant, PLANT_STAGES } from './plant.js';
import { PlantPot, POT_WIDTH, POT_HEIGHT } from './pot.js';
import { WaterTank, Lamp } from './equipment.js';

const { SEED } = PLANT_STAGES;

export const SLOT_COUNT_RANGE = Object.freeze({ min: 2, max: 6 });

// ---------- Level data ----------
export const LEVELS = deepFreeze({
  1: {
    name: 'Tutorial Pod',
    intro: [
      'Your greenhouse pod has limited water and light.',
      'Follow the steps at the top of the screen: the green arrow shows where to go next.',
    ],
    tutorial: true,         // step-by-step guide (tutorial.js)
    timer: 300,             // long timer: 5 minutes
    requiredMature: 3,      // win = every plant MATURE
    pots: { count: 3, centerX: 590, spacing: 120 },
    resources: {            // generous: plenty of water, a fast recycler, a bigger battery and canister
      water: { max: 300, start: 300, regenRate: 1 },
      light: { max: 150, start: 150 },
      canister: { capacity: 50, start: 0 },
    },
    switches: [],
    tank: { x: 50 },
    player: { x: 180 },
    // Pivot height, starting aim (degrees, + = right) and a wider, softer beam:
    // aiming still helps, but a straight-down lamp reaches every pot a little.
    lamp: { y: 140, angle: 0, tuning: { coneHalfAngle: 32, coreFraction: 0.5 } },
  },
  2: {
    name: 'Rationed Bay',
    intro: [
      'Water is hard-capped here: no recycler, so every pour counts.',
      'Pull the wall levers with E: Heater for ❄ plants (drains the battery), Vent against over-watering, Shield against solar flares (it also blocks sunlight).',
      'Debris breaks in through the right wall. Stand in its path to protect the marked plant.',
    ],
    timer: 165,             // shorter than the tutorial's 300
    requiredMature: 4,      // win = 4 of the 5 plants MATURE
    pots: { count: 5, centerX: 650, spacing: 96 },
    plants: [SEED, { stage: SEED, coldSensitive: true }, SEED, { stage: SEED, coldSensitive: true }, SEED],
    resources: {            // hard cap: a small tank and NO recycler — every drop counts
      water: { max: 150, start: 150, regenRate: 0 },
      light: { max: 90, start: 90 },
      canister: { capacity: 30, start: 0 },
    },
    growth: {               // "Hard": plants dry out and lose light faster than in the tutorial
      hydrationDecay: 1.6,
      lightDecay: 5,
    },
    hazards: { cold: true, humid: true, solarFlares: true },
    // Seeded debris schedule: same seed → same pieces, times and targets every attempt.
    debris: { seed: 20260192, firstAt: 15, minGap: 16, maxGap: 24 },
    switches: [
      { id: 'heater', type: SWITCH_TYPES.HEATER, label: 'Heater', x: 205, startsOn: false },
      { id: 'vent', type: SWITCH_TYPES.VENT, label: 'Vent', x: 265, startsOn: false },
      { id: 'shield', type: SWITCH_TYPES.SHIELD, label: 'Shield', x: 325, startsOn: false },
    ],
    tank: { x: 50 },
    player: { x: 140 },
    lamp: { y: 140, angle: 0 },
  },
});

export const TOTAL_LEVELS = Object.keys(LEVELS).length;

export function isFinalLevel(n = GameState.level) {
  return n >= TOTAL_LEVELS;
}

export function getLevel(n) {
  const level = LEVELS[n];
  if (!level) throw new Error(`[levels] No level ${n}`);
  return level;
}

// ---------- Loading ----------
/** Start a brand-new run at level 1. */
export function resetRun() {
  GameState.bankedScore = 0;
  GameState.levelResults = [];
  loadLevel(1);
}

/**
 * Fully reset everything a level owns and rebuild it from LEVELS[n]:
 * entities, resources, timer, goal, switches, level score, effects and interaction state.
 * Run-wide values (banked score, completed level results, debug toggles) are kept.
 */
export function loadLevel(n) {
  const level = getLevel(n);
  validateLevel(n, level);

  GameState.level = n;
  GameState.levelConfig = level;
  GameState.timer = level.timer;
  GameState.timerMax = level.timer;
  GameState.requiredMature = level.requiredMature;
  GameState.growthRules = Object.freeze({ ...CONFIG.growth, ...level.growth }); // per-level difficulty

  resetResources(level.resources);
  GameState.entities = buildScene(level);
  GameState.switches = GameState.entities.switches;
  GameState.environment = createEnvironment(level.hazards);
  GameState.debris = createDebrisState(level.debris, level.timer);
  GameState.nearbySwitch = null;
  GameState.outcome = null;

  GameState.levelScore = createLevelScore(); // replaying a level discards its unbanked points
  refreshScore();
  GameState.stats = { pours: 0 };
  resetTutorial(GameState, Boolean(level.tutorial));

  GameState.nearbyPot = null;
  GameState.nearTank = false;
  GameState.fillingCanister = false;
  GameState.particles.length = 0;
  GameState.popups.length = 0;
  Object.assign(GameState.shake, createShake());
  GameState.feedback.lastAction = null;
  GameState.feedback.click = null;
}

// ---------- Scene building ----------
/** Evenly spaced row of slot positions centered on `centerX`. */
export function slotRow({ count, centerX, spacing, y = FLOOR_Y }) {
  const start = centerX - ((count - 1) * spacing) / 2;
  return Array.from({ length: count }, (_, i) => ({ x: start + i * spacing, y }));
}

function slotPositions(level) {
  return level.slots
    ? level.slots.map((slot) => ({ x: slot.x, y: slot.y ?? FLOOR_Y }))
    : slotRow(level.pots);
}

/**
 * Build every sprite for a level from its data.
 * @returns {{ slots: object[], pots: PlantPot[], switches: WallSwitch[], player: Player, tank: WaterTank, lamp: Lamp }}
 */
export function buildScene(level) {
  const slots = slotPositions(level).map((pos, index) => {
    const plantConfig = level.plants?.[index] === undefined ? PLANT_STAGES.SEED : level.plants[index];
    const pot = plantConfig === null
      ? null
      : new PlantPot(pos.x - POT_WIDTH / 2, pos.y - POT_HEIGHT, { plant: createPlant(plantConfig) });
    if (pot) pot.slotIndex = index;
    return { index, x: pos.x, y: pos.y, pot };
  });

  // One aimable lamp over the middle of the row; its narrow beam lights only part of it.
  const xs = slots.map((slot) => slot.x);
  const lamp = new Lamp((Math.min(...xs) + Math.max(...xs)) / 2, level.lamp.y, {
    cordTop: CEILING_Y,
    angle: (level.lamp.angle ?? 0) * (Math.PI / 180),
    tuning: { ...CONFIG.lamp, ...level.lamp.tuning }, // per-level beam overrides
  });

  const tank = new WaterTank(level.tank.x, 0, { level: 1 }); // gauge follows the supply each frame
  tank.y = FLOOR_Y - tank.h;
  const player = new Player(level.player.x, 0);
  player.y = FLOOR_Y - player.h;

  return {
    slots,
    pots: slots.map((slot) => slot.pot).filter(Boolean),
    switches: (level.switches ?? []).map((data) => new WallSwitch(data)),
    player,
    tank,
    lamp,
  };
}

/** A stage name ('SEED') or a full options object ({ stage, hydration, … }). */
function createPlant(config) {
  return new Plant(typeof config === 'string' ? { stage: config } : config);
}

// ---------- Validation ----------
/** Catch data mistakes early with clear console warnings. */
export function validateLevel(n, level) {
  const warn = (message) => console.warn(`[levels] Level ${n}: ${message}`);
  const slots = slotPositions(level);
  const plantCount = slots.filter((_, i) => level.plants?.[i] !== null).length;

  if (!(level.timer > 0)) warn(`timer must be positive (got ${level.timer})`);
  if (!(level.requiredMature >= 1 && level.requiredMature <= plantCount)) {
    warn(`requiredMature ${level.requiredMature} must be between 1 and the ${plantCount} planted pots`);
  }
  for (const [pool, { max, start, capacity }] of Object.entries(level.resources ?? {})) {
    const cap = max ?? capacity;
    if (start > cap) warn(`${pool} starts at ${start}, above its cap ${cap}`);
  }
  if (level.debris) {
    const { seed, minGap, maxGap } = level.debris;
    if (!Number.isInteger(seed)) warn('debris.seed must be an integer so the schedule is repeatable');
    if (!(minGap > CONFIG.debris.telegraph && maxGap >= minGap)) {
      warn(`debris gaps must exceed the ${CONFIG.debris.telegraph}s warning and maxGap ≥ minGap`);
    }
  }
  validateSlots(n, slots, warn);
}

function validateSlots(n, slots, warn) {
  const { min, max } = SLOT_COUNT_RANGE;
  if (slots.length < min || slots.length > max) warn(`${slots.length} pots; expected ${min}-${max}`);

  const sorted = [...slots].sort((a, b) => a.x - b.x);
  sorted.forEach((slot, i) => {
    if (slot.x - POT_WIDTH / 2 < PLAY_AREA.left || slot.x + POT_WIDTH / 2 > PLAY_AREA.right) {
      warn(`pot at x=${slot.x} is outside the play area`);
    }
    if (i > 0 && slot.x - sorted[i - 1].x < POT_WIDTH) {
      warn(`pots at x=${sorted[i - 1].x} and x=${slot.x} overlap`);
    }
  });
}

// ---------- Helpers ----------
/** Freeze nested level data so a running level can never edit the template. */
function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
