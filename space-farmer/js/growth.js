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
  MATURE: 'MATURE',
  DEAD: 'DEAD',
});

/**
 * Apply the growth rules to every pot.
 * @returns {Array<{ pot, type: 'stage'|'wilted', stage?: string }>} things worth telling the player
 */
export function updateGrowth(dt, pots, lamp) {
  const events = [];
  for (const pot of pots) {
    const plant = pot.plant;
    if (!plant) continue;
    pot.lightIntensity = lightIntensityAt(pot, lamp); // also read by the UI glow
    const event = updatePlant(plant, dt, pot.lightIntensity);
    if (event) events.push({ pot, ...event });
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
 * @param {number|boolean} light  lamp intensity at the plant, 0..1 (true/false accepted)
 * @returns {null | { type: 'stage', stage: string } | { type: 'wilted' }}
 */
export function updatePlant(plant, dt, light, rules = CONFIG.growth) {
  if (plant.wilted) {
    setCondition(plant, CONDITIONS.DEAD, 0);
    return null;
  }
  if (plant.isMature && rules.matureIsStable) {
    setCondition(plant, CONDITIONS.MATURE, 0);
    return null;
  }

  updateLightExposure(plant, Number(light), dt, rules);
  plant.hydration = clamp(plant.hydration - rules.hydrationDecay * dt);

  if (updateDrying(plant, dt, rules)) {
    setCondition(plant, CONDITIONS.DEAD, 0);
    return { type: 'wilted' };
  }

  const { rate, condition } = growthRate(plant, rules);
  setCondition(plant, plant.dryTime > 0 ? CONDITIONS.DRYING : condition, rate);
  if (rate > 0 && plant.grow(rate * dt)) return { type: 'stage', stage: plant.stage };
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
