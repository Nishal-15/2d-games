/**
 * environment.js — level hazards and what the wall switches do about them.
 *
 * Hazards are switched on per level (levels.js `hazards`):
 *   cold         cold-sensitive plants don't grow unless the HEATER is on
 *                  heater cost: drains light energy every second (shares the lamp battery)
 *   humid        water lingers in the soil (slow hydration decay) → easy to over-water
 *                  VENT on: no over-watering, but plants dry out much faster (more water used)
 *   solarFlares  periodic flares through the viewport dry out exposed plants and stop growth
 *                  SHADE SHIELD closed: flares blocked, but the free sunlight is blocked too
 *
 * The growth rules stay generic: this module turns hazards + switches into per-pot
 * modifiers ({ ambient, decayFactor, growthFactor, extraDrain, reason }).
 */
import { CONFIG } from './config.js';
import { VIEWPORT } from './station.js';
import { SWITCH_TYPES } from './switches.js';
import { useLight, canUseLight } from './resources.js';
import { CONDITIONS } from './growth.js';

export const FLARE_PHASES = Object.freeze({ CALM: 'CALM', WARNING: 'WARNING', ACTIVE: 'ACTIVE' });

const NEUTRAL = Object.freeze({ ambient: 0, decayFactor: 1, growthFactor: 1, extraDrain: 0, reason: null });
const SHUTTER_SPEED = 2.5; // shutter open/close animation, fraction per second

/** Fresh environment state for a level. */
export function createEnvironment(hazards = {}) {
  const flare = CONFIG.environment.flare;
  return {
    hazards: { cold: false, humid: false, solarFlares: false, ...hazards },
    flarePhase: FLARE_PHASES.CALM,
    flareTimer: flare.firstAt - flare.warning, // seconds until the current phase ends
    shutter: 0, // 0 = open … 1 = closed (animated toward the shield switch)
  };
}

export function findSwitch(state, type) {
  return state.switches.find((sw) => sw.type === type) ?? null;
}

export function isSwitchOn(state, type) {
  return Boolean(findSwitch(state, type)?.on);
}

/** What a switch costs to run, for the HUD ("−1.5/s"); 0 if free. */
export function switchEnergyCost(type) {
  return type === SWITCH_TYPES.HEATER ? CONFIG.environment.heater.energyCost : 0;
}

/** Can this switch be turned on right now? (Energy-costing switches need some battery.) */
export function canTurnOn(type) {
  return switchEnergyCost(type) === 0 || canUseLight(CONFIG.environment.minEnergyToSwitchOn);
}

// ---------- Per frame ----------
/**
 * Run switch costs and the flare cycle.
 * @returns {Array<{ type: string, sw?: object }>} events: 'switch-starved', 'flare-warning', 'flare-start', 'flare-end'
 */
export function updateEnvironment(dt, state) {
  const env = state.environment;
  const events = [];

  for (const sw of state.switches) {
    const cost = switchEnergyCost(sw.type);
    if (sw.on && cost > 0 && !useLight(cost * dt)) {
      sw.on = false; // battery empty: the switch cuts out
      events.push({ type: 'switch-starved', sw });
    }
  }

  if (env.hazards.solarFlares) updateFlares(dt, env, events);

  const shutterTarget = isSwitchOn(state, SWITCH_TYPES.SHIELD) ? 1 : 0;
  const step = SHUTTER_SPEED * dt;
  env.shutter += Math.max(-step, Math.min(step, shutterTarget - env.shutter));
  return events;
}

/** CALM → WARNING → ACTIVE → CALM, repeating every `interval` seconds. */
function updateFlares(dt, env, events) {
  const rules = CONFIG.environment.flare;
  env.flareTimer -= dt;
  if (env.flareTimer > 0) return;

  switch (env.flarePhase) {
    case FLARE_PHASES.CALM:
      env.flarePhase = FLARE_PHASES.WARNING;
      env.flareTimer += rules.warning;
      events.push({ type: 'flare-warning' });
      break;
    case FLARE_PHASES.WARNING:
      env.flarePhase = FLARE_PHASES.ACTIVE;
      env.flareTimer += rules.duration;
      events.push({ type: 'flare-start' });
      break;
    case FLARE_PHASES.ACTIVE:
      env.flarePhase = FLARE_PHASES.CALM;
      env.flareTimer += rules.interval - rules.warning - rules.duration;
      events.push({ type: 'flare-end' });
      break;
  }
}

/** Seconds until the next flare starts (0 while one is active). */
export function secondsToFlare(env) {
  if (env.flarePhase === FLARE_PHASES.ACTIVE) return 0;
  if (env.flarePhase === FLARE_PHASES.WARNING) return env.flareTimer;
  return env.flareTimer + CONFIG.environment.flare.warning;
}

export function isFlareActive(env) {
  return env?.hazards.solarFlares && env.flarePhase === FLARE_PHASES.ACTIVE;
}

// ---------- Effects on plants ----------
/**
 * How much of the viewport's sunlight / flare reaches a pot: 1 under the window,
 * fading to 0.4 for pots well outside it.
 */
export function sunExposure(pot) {
  const left = VIEWPORT.x;
  const right = VIEWPORT.x + VIEWPORT.w;
  const x = pot.centerX;
  if (x >= left && x <= right) return 1;
  const outside = x < left ? left - x : x - right;
  return Math.max(0.4, 1 - outside / 200);
}

/** Modifiers the growth rules apply to the plant in `pot` this frame. */
export function modifiersFor(pot, state) {
  const env = state.environment;
  if (!env) return NEUTRAL;
  const rules = CONFIG.environment;
  const mods = { ...NEUTRAL };
  const shieldClosed = isSwitchOn(state, SWITCH_TYPES.SHIELD);

  if (env.hazards.humid) {
    mods.decayFactor = isSwitchOn(state, SWITCH_TYPES.VENT) ? rules.vent.ventDecayFactor : rules.vent.humidDecayFactor;
  }

  if (env.hazards.solarFlares && !shieldClosed) {
    const exposure = sunExposure(pot);
    mods.ambient = rules.shield.ambientSunlight * exposure;
    if (env.flarePhase === FLARE_PHASES.ACTIVE) {
      mods.extraDrain = rules.flare.hydrationDrain * exposure;
      mods.growthFactor = 0;
      mods.reason = CONDITIONS.FLARE;
      return mods;
    }
  }

  if (env.hazards.cold && pot.plant.coldSensitive && !isSwitchOn(state, SWITCH_TYPES.HEATER)) {
    mods.growthFactor = rules.heater.coldGrowthFactor;
    mods.reason = CONDITIONS.COLD;
  }
  return mods;
}

export function isPlantCold(pot, state) {
  return Boolean(state.environment?.hazards.cold && pot.plant.coldSensitive
    && !isSwitchOn(state, SWITCH_TYPES.HEATER));
}
