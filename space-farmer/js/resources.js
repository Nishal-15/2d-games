/**
 * resources.js — the two limited resources: water and light energy.
 *
 * Rules (numbers in config.js RESOURCE_RULES, per-level overrides in levels.js):
 *   WATER   capped tank on the farmer's pack. Spent in fixed amounts (one pour per pot).
 *           No passive regen. Refill rule: hold E at the water tank to pump from the
 *           station reserve, which is finite for the whole level.
 *   LIGHT   battery for the grow lamp. Drains continuously while the lamp is on.
 *           Regen rule: recharges slowly while the lamp is off, after a short delay.
 *
 * useWater / useLight are all-or-nothing: they return false and spend nothing
 * when the pool can't cover the full amount.
 *
 * The pools live in the exported `resources` object, which GameState.resources
 * points at, so there is still one source of truth.
 */
import { RESOURCE_RULES } from './config.js';

// Absorbs floating-point dust so "exactly enough" always counts as enough.
const EPSILON = 1e-6;

/** @typedef {{ amount: number, max: number, sinceUse: number }} Pool */

export const resources = {
  water: createPool(0, 0),
  light: createPool(0, 0),
  tankReserve: 0,   // water left in the station tank this level
  tankCapacity: 0,  // reserve at level start (for the tank's fill gauge)
};

function createPool(amount, max) {
  return { amount, max, sinceUse: Infinity };
}

// ---------- Setup ----------
/**
 * Fill both pools for a new level.
 * @param {object} [overrides]  { water: { max, start }, light: { max, start }, tankReserve }
 */
export function resetResources(overrides = {}) {
  const water = { ...RESOURCE_RULES.water, ...overrides.water };
  const light = { ...RESOURCE_RULES.light, ...overrides.light };

  Object.assign(resources.water, createPool(Math.min(water.start, water.max), water.max));
  Object.assign(resources.light, createPool(Math.min(light.start, light.max), light.max));
  resources.tankReserve = overrides.tankReserve ?? water.tankReserve;
  resources.tankCapacity = resources.tankReserve;
}

// ---------- Spending ----------
/** Spend `amount` water. Returns false (and spends nothing) if there isn't enough. */
export function useWater(amount) {
  return spend(resources.water, amount);
}

/** Spend `amount` light energy. Returns false (and spends nothing) if there isn't enough. */
export function useLight(amount) {
  return spend(resources.light, amount);
}

export function canUseWater(amount) {
  return resources.water.amount + EPSILON >= amount;
}

export function canUseLight(amount) {
  return resources.light.amount + EPSILON >= amount;
}

function spend(pool, amount) {
  if (!(amount >= 0)) throw new Error(`[resources] Invalid amount ${amount}`);
  if (pool.amount + EPSILON < amount) return false;
  pool.amount = Math.max(0, pool.amount - amount);
  pool.sinceUse = 0;
  return true;
}

/** Add up to `amount`, never past the cap. Returns how much was actually added. */
function addToPool(pool, amount) {
  const added = Math.max(0, Math.min(amount, pool.max - pool.amount));
  pool.amount += added;
  return added;
}

// ---------- Refill / regen ----------
/**
 * Pump water from the station reserve into the pack for `dt` seconds.
 * @returns {number} water actually added (0 when full or the reserve is empty)
 */
export function refillWater(dt) {
  const wanted = Math.min(RESOURCE_RULES.water.refillRate * dt, resources.tankReserve);
  const added = addToPool(resources.water, wanted);
  resources.tankReserve -= added;
  return added;
}

/**
 * Per-frame light rules.
 * @param {number} dt
 * @param {{ lampOn: boolean }} world
 * @returns {{ lampDepleted: boolean }} lampDepleted = the battery couldn't cover this frame
 */
export function updateResources(dt, { lampOn }) {
  const rules = RESOURCE_RULES.light;
  const light = resources.light;
  light.sinceUse += dt;

  if (lampOn) {
    return { lampDepleted: !useLight(rules.drainRate * dt) };
  }
  if (light.sinceUse >= rules.regenDelay) addToPool(light, rules.regenRate * dt);
  return { lampDepleted: false };
}

// ---------- Queries ----------
/** 0..1 fill of a pool, for meters. */
export function fillRatio(pool) {
  return pool.max > 0 ? pool.amount / pool.max : 0;
}

export function tankFillRatio() {
  return resources.tankCapacity > 0 ? resources.tankReserve / resources.tankCapacity : 0;
}
