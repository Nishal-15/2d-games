/**
 * growth.js — the rules that change plants over time. All numbers come from CONFIG.growth.
 *
 * Every frame, for each living plant:
 *   1. Light exposure moves toward the lamp's intensity at the pot (cone + distance falloff).
 *   2. Hydration decays (evaporation).
 *   3. If hydration sits at 0 for `wiltAfter` seconds, the plant wilts and dies (permanent).
 *   4. Growth: only when hydration > minHydration AND light > minLight.
 *        - low light (between minLight and optimalLight) slows growth
 *        - overwatering (hydration > overwaterThreshold) slows growth
 * Mature plants are stable (stop consuming) when matureIsStable is true.
 */
import { CONFIG } from './config.js';

/** Why a plant is (or isn't) growing right now — shown on the plant card. */
export const CONDITIONS = Object.freeze({
  GROWING: 'GROWING',
  LOW_LIGHT: 'LOW_LIGHT',     // growing, slowed
  OVERWATERED: 'OVERWATERED', // growing, slowed
  THIRSTY: 'THIRSTY',         // not growing: hydration too low
  DARK: 'DARK',               // not growing: light too low
  DRYING: 'DRYING',           // hydration at 0, wilt countdown running
  COLD: 'COLD',               // not growing: cold-sensitive and the heater is off
  FLARE: 'FLARE',             // not growing: scorched by a solar flare
  MATURE: 'MATURE',
  DEAD: 'DEAD',
});

/**
 * Per-plant adjustments from the environment (environment.js). Neutral by default.
 *   ambient      extra light intensity (0..1) added to the lamp's, e.g. sunlight
 *   decayFactor  multiplies hydration decay (humid air < 1, vent > 1)
 *   growthFactor multiplies the growth rate (0 = stalled)
 *   extraDrain   extra hydration lost per second (solar flare)
 *   reason       condition to report when growthFactor holds growth back
 */
export const NEUTRAL_MODIFIERS = Object.freeze({ ambient: 0, decayFactor: 1, growthFactor: 1, extraDrain: 0, reason: null });

/**
 * Apply the growth rules to every pot.
 * @param {(pot) => object} [getModifiers]  environment modifiers per pot
 * @param {object} [rules]  growth rules for this level (CONFIG.growth + level overrides)
 * @returns {Array<{ pot, type: 'stage'|'wilted', stage?: string }>} things worth telling the player
 */
export function updateGrowth(dt, pots, lamp, getModifiers = () => NEUTRAL_MODIFIERS, rules = CONFIG.growth) {
  const events = [];
  for (const pot of pots) {
    const plant = pot.plant;
    if (!plant) continue;
    const mods = getModifiers(pot);
    // Total light reaching the plant: lamp beam + ambient (e.g. sunlight), capped at full.
    pot.lightIntensity = Math.min(1, lightIntensityAt(pot, lamp) + mods.ambient); // also read by the UI glow
    const event = updatePlant(plant, dt, pot.lightIntensity, mods, rules);
    if (event?.type === 'stage') {
      // One event per stage crossed, so a big step never skips a stage's points.
      for (const stage of event.stages) events.push({ pot, type: 'stage', stage });
    } else if (event) {
      events.push({ pot, ...event });
    }
  }
  return events;
}

/** Lamp light (0..1) reaching the plant in this pot, measured at the leaves. */
export function lightIntensityAt(pot, lamp) {
  if (!lamp) return 0;
  return lamp.intensityAt(pot.centerX, pot.y + pot.h - 40);
}

/**
 * One plant, one frame.
 * @param {number|boolean} light  light intensity at the plant, 0..1 (true/false accepted)
 * @param {object} [mods]  environment modifiers (see NEUTRAL_MODIFIERS)
 * @returns {null | { type: 'stage', stage: string } | { type: 'wilted' }}
 */
export function updatePlant(plant, dt, light, mods = NEUTRAL_MODIFIERS, rules = CONFIG.growth) {
  if (plant.wilted) {
    setCondition(plant, CONDITIONS.DEAD, 0);
    return null;
  }
  if (plant.isMature && rules.matureIsStable) {
    setCondition(plant, CONDITIONS.MATURE, 0);
    return null;
  }

  updateLightExposure(plant, Number(light), dt, rules);
  const loss = rules.hydrationDecay * mods.decayFactor + mods.extraDrain;
  plant.hydration = clamp(plant.hydration - loss * dt);

  if (updateDrying(plant, dt, rules)) {
    setCondition(plant, CONDITIONS.DEAD, 0);
    return { type: 'wilted' };
  }

  let { rate, condition } = growthRate(plant, rules);
  if (rate > 0 && mods.growthFactor < 1) {
    rate *= mods.growthFactor;
    condition = mods.reason ?? condition;
  }
  setCondition(plant, plant.dryTime > 0 ? CONDITIONS.DRYING : condition, rate);
  const entered = rate > 0 ? plant.grow(rate * dt) : [];
  if (entered.length) return { type: 'stage', stage: entered.at(-1), stages: entered };
  return null;
}

/**
 * Current growth speed (progress per second) and the reason for it.
 * Pure: reads the plant, changes nothing.
 */
export function growthRate(plant, rules = CONFIG.growth) {
  if (plant.hydration <= rules.minHydration) return { rate: 0, condition: CONDITIONS.THIRSTY };
  if (plant.light <= rules.minLight) return { rate: 0, condition: CONDITIONS.DARK };

  let rate = rules.baseRate;
  let condition = CONDITIONS.GROWING;

  if (plant.light < rules.optimalLight) {
    const t = (plant.light - rules.minLight) / (rules.optimalLight - rules.minLight);
    rate *= rules.lowLightFactor + (1 - rules.lowLightFactor) * t;
    condition = CONDITIONS.LOW_LIGHT;
  }
  if (plant.hydration > rules.overwaterThreshold) {
    rate *= rules.overwaterFactor;
    condition = CONDITIONS.OVERWATERED;
  }
  return { rate, condition };
}

/** Seconds left before a drying plant wilts (null when it isn't drying). */
export function wiltCountdown(plant, rules = CONFIG.growth) {
  return plant.dryTime > 0 && !plant.wilted ? Math.max(0, rules.wiltAfter - plant.dryTime) : null;
}

// ---------- Helpers ----------
/**
 * Exposure moves toward intensity × 100 — rising at lightGain, falling at lightDecay —
 * so a dimly lit plant settles at a lower level instead of creeping up to 100.
 */
function updateLightExposure(plant, intensity, dt, rules) {
  const target = clamp(intensity * 100);
  if (plant.light < target) plant.light = Math.min(target, plant.light + rules.lightGain * dt);
  else plant.light = Math.max(target, plant.light - rules.lightDecay * dt);
}

/** Tracks time spent at 0 hydration; returns true on the frame the plant wilts. */
function updateDrying(plant, dt, rules) {
  if (plant.hydration > 0) {
    plant.dryTime = 0;
    return false;
  }
  plant.dryTime += dt;
  if (plant.dryTime < rules.wiltAfter) return false;
  plant.wilt();
  return true;
}

function setCondition(plant, condition, rate) {
  plant.condition = condition;
  plant.growthRate = rate;
}

function clamp(value) {
  return Math.max(0, Math.min(100, value));
}
