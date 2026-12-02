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

// ---------- Player movement (pixels, seconds) ----------
export const PLAYER_TUNING = Object.freeze({
  maxSpeed: 170,     // horizontal top speed
  groundAccel: 900,
  airAccel: 420,     // less control while floating
  groundDrag: 7,     // exponential slow-down with no input: quick stop on the floor…
  airDrag: 0.9,      // …long drift in the air
  gravity: 240,      // low gravity
  thrust: 600,       // upward push while W is held (net ≈ gravity - thrust)
  diveAccel: 320,    // extra downward push while S is held in the air
  verticalDrag: 0.6,
  maxRise: 150,
  maxFall: 260,
  wallBounce: 0.25,  // fraction of speed kept (reversed) when hitting a side wall in the air
  walkThreshold: 15, // below this speed on the floor the farmer counts as standing still
  maxTilt: 0.14,     // radians of lean while drifting
});

// ---------- Plants ----------
export const PLANT_RULES = Object.freeze({
  hydrationPerPour: 25, // plant hydration gained from one pour (costs canister.pourCost water)
  pourDuration: 0.4,    // seconds the pour animation takes; no new pour until it ends
  dropletCount: 10,     // droplets per pour (visual only)
});

// ---------- Growth rules (all stats 0-100, rates per second) ----------
export const GROWTH_RULES = Object.freeze({
  // A plant grows only while BOTH are above these thresholds.
  minHydration: 20,
  minLight: 25,

  baseRate: 2.5,          // progress/s in ideal conditions (100 progress = seed → mature in 40s)

  // Too much water slows growth.
  overwaterThreshold: 85, // hydration above this…
  overwaterFactor: 0.4,   // …multiplies the growth rate by this

  // Too little light slows growth: the rate ramps from lowLightFactor at minLight
  // up to full speed at optimalLight.
  optimalLight: 70,
  lowLightFactor: 0.4,

  hydrationDecay: 1.2,    // hydration lost per second (evaporation)
  // Light exposure moves toward (beam intensity × 100): a plant in a weak or distant
  // part of the beam levels off lower than one in the bright core.
  lightGain: 15,          // exposure gained per second while below that target
  lightDecay: 3,          // exposure lost per second while above it: light lingers, so one lamp can tend several plants in turn

  wiltAfter: 5,           // N: seconds at 0 hydration before the plant wilts and dies
  matureIsStable: true,   // mature plants stop using water/light (ready to harvest)
});

// ---------- Aimable grow lamp (angles in degrees, distances in px) ----------
export const LAMP_RULES = Object.freeze({
  maxAngle: 60,        // how far the beam can swing either side of straight down
  coneHalfAngle: 20,   // beam half-width: lights roughly two pots at a time
  coreFraction: 0.6,   // inner part of the cone at full strength; fades to 0 at the edge
  aimSpeed: 70,        // degrees per second the motorized head turns
  refDistance: 250,    // full strength up to this distance from the bulb…
                       // …then inverse-square falloff: (refDistance / distance)²
  beamDrawLength: 520, // how far the visible cone is drawn
});

// ---------- Environment hazards and wall switches (Level 2) ----------
// A level turns hazards on in its data (levels.js `hazards`); switches counter them.
export const ENVIRONMENT_RULES = Object.freeze({
  heater: {
    energyCost: 1.5,         // light energy per second while ON (shares the lamp battery)
    coldGrowthFactor: 0,     // cold-sensitive plants' growth while the heater is OFF (0 = stalled)
  },
  vent: {
    humidDecayFactor: 0.35,  // hydration decay while the vent is OFF: water lingers → over-watering
    ventDecayFactor: 1.8,    // hydration decay while ON: no over-watering, but plants dry faster
  },
  shield: {
    ambientSunlight: 0.5,    // free light through the viewport while the shield is OPEN
  },
  flare: {
    firstAt: 25,             // seconds into the level before the first flare
    interval: 35,            // seconds between flare starts
    warning: 5,              // seconds of warning before each flare
    duration: 6,             // seconds a flare lasts
    hydrationDrain: 8,       // extra hydration lost per second by exposed plants
  },
  minEnergyToSwitchOn: 3,    // battery needed to turn on a switch that costs energy
});

// ---------- Space debris (collision hazard; schedule comes from a seed in the level data) ----------
export const DEBRIS_RULES = Object.freeze({
  telegraph: 1.5,           // seconds of warning (blinking breach + path preview) before each piece
  speed: 95,                // px/s drift speed: slow enough to react, low gravity
  plantHydrationLoss: 25,   // a hit plant loses this much hydration…
  plantProgressLoss: 15,    // …and this much growth (never drops below its current stage)
  playerKnockback: 170,     // px/s shove when the player catches a piece
  canisterSpill: 2,         // water knocked out of the canister on a catch
});

// ---------- Juice (visual only) ----------
export const EFFECT_RULES = Object.freeze({
  screenShake: true,                          // set false for players sensitive to motion
  vignette: true,                             // darkened screen edges framing the scene
  vignetteStrength: 0.6,                      // edge darkness 0..1
  shake: {                                    // [magnitude px, duration s]
    debrisHit: [7, 0.35],
    debrisCaught: [4, 0.2],
    flare: [5, 0.5],
    wilt: [4, 0.3],
    lose: [8, 0.5],
  },
  timerTickBelow: 10,                         // tick sound every second under this many seconds
});

// ---------- Scoring ----------
export const SCORE_RULES = Object.freeze({
  stagePoints: { SPROUT: 10, GROWING: 25, MATURE: 100 }, // each time a plant reaches a stage
  debrisCaught: 20,        // intercepting a piece of debris before it hits a plant
  waterLeftBonus: 0.5,     // end of level: points per unit of water left (tank + canister)
  timeLeftBonus: 2,        // end of level: points per whole second left on the timer
  wastedWaterPenalty: 1,   // points lost per unit of water that overflowed a full plant
  wiltPenalty: 50,         // points lost for each plant that wilts and dies
});

// Per-level setup (timer, pots, starting resources, caps, goal, switches) lives in levels.js.

// ---------- Resources (defaults; each level in levels.js sets its own max/start/capacity) ----------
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

/**
 * Every gameplay tuning value in one place. The named exports above are the same
 * objects, so CONFIG.growth === GROWTH_RULES — tweak a value once and every
 * system sees it.
 */
export const CONFIG = Object.freeze({
  player: PLAYER_TUNING,
  growth: GROWTH_RULES,
  lamp: LAMP_RULES,
  environment: ENVIRONMENT_RULES,
  debris: DEBRIS_RULES,
  effects: EFFECT_RULES,
  scoring: SCORE_RULES,
  plant: PLANT_RULES,
  resources: RESOURCE_RULES,
  interactionRadius: INTERACTION_RADIUS,
  fpsCap: FPS_CAP,
});

// ---------- Input actions → KeyboardEvent.code values ----------
// Game code asks about actions ("interact"), never raw keys, so rebinding happens here only.
export const ACTIONS = Object.freeze({
  moveUp: ['KeyW', 'ArrowUp'],
  moveDown: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  interact: ['KeyE'],
  useTool: ['Space'],       // switch the grow lamp on/off
  aimLeft: ['KeyZ'],        // swing the lamp beam left (hold)
  aimRight: ['KeyX'],       // swing the lamp beam right (hold)
  restart: ['KeyR'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter'],
  menu: ['Escape'],         // menus / result screens: back to the main menu
  instructions: ['KeyI'],   // title menu: open Instructions
  mute: ['KeyM'],           // sound on/off (any screen)
  toggleDebug: ['KeyF'],
  toggleHitboxes: ['KeyH'],
  // Dev panel (devtools.js): ` toggles it; number keys are cheats only while it is open.
  devPanel: ['Backquote'],
  cheatWin: ['Digit1'],
  cheatLose: ['Digit2'],
  cheatSkip: ['Digit3'],
  cheatWater: ['Digit4'],
  cheatLight: ['Digit5'],
  cheatHydrate: ['Digit6'],
  cheatGrow: ['Digit7'],
  cheatTime: ['Digit8'],
  cheatFreeze: ['Digit9'],
  cheatInvincible: ['Digit0'],
});
