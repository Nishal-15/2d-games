/**
 * resources.js — the limited resources: station water, the carried canister, and light energy.
 *
 * Rules (numbers in config.js RESOURCE_RULES, per-level overrides in levels.js):
 *   WATER     the station tank's supply (global pool). Spent by filling the canister.
 *             Regen rule: a slow recycler trickle, paused briefly after each draw.
 *   CANISTER  what the farmer carries. Limited capacity. Filled from WATER at the
 *             dispenser; poured onto pots in fixed amounts.
 *   LIGHT     battery for the grow lamp. Drains continuously while the lamp is on.
 *             Regen rule: recharges while the lamp is off, after a short delay.
 *
 * useWater / useLight / useCanister are all-or-nothing: they return false and
 * spend nothing when the pool can't cover the full amount.
 *
 * The pools live in the exported `resources` object, which GameState.resources
 * points at, so there is still one source of truth.
 */
import { RESOURCE_RULES } from './config.js';

// Absorbs floating-point dust so "exactly enough" always counts as enough.
const EPSILON = 1e-6;

/** @typedef {{ amount: number, max: number, sinceUse: number }} Pool */

export const resources = {
  water: createPool(0, 0),    // station tank supply
  light: createPool(0, 0),    // lamp battery
  canister: createPool(0, 0), // carried water; max = carry capacity
};

function createPool(amount, max) {
  return { amount, max, sinceUse: Infinity };
}

// ---------- Setup ----------
// Rules for the current level: RESOURCE_RULES merged with the level's overrides.
let activeRules = RESOURCE_RULES;

/**
 * Set every pool for a new level.
 * Any RESOURCE_RULES value can be overridden per level, e.g. `water: { regenRate: 0 }`
 * for a hard cap with no recycler.
 * @param {object} [overrides]  { water: { max, start, … }, light: { … }, canister: { capacity, start, … } }
 */
export function resetResources(overrides = {}) {
  const water = { ...RESOURCE_RULES.water, ...overrides.water };
  const light = { ...RESOURCE_RULES.light, ...overrides.light };
  const canister = { ...RESOURCE_RULES.canister, ...overrides.canister };
  activeRules = { water, light, canister };

  Object.assign(resources.water, createPool(Math.min(water.start, water.max), water.max));
  Object.assign(resources.light, createPool(Math.min(light.start, light.max), light.max));
  Object.assign(resources.canister, createPool(Math.min(canister.start, canister.capacity), canister.capacity));
}

/** Station water regenerated per second this level (0 = hard cap). */
export function waterRegenRate() {
  return activeRules.water.regenRate ?? 0;
}

// ---------- Spending ----------
/** Draw `amount` from the station water supply. False (nothing spent) if there isn't enough. */
export function useWater(amount) {
  return spend(resources.water, amount);
}

/** Spend `amount` light energy. False (nothing spent) if there isn't enough. */
export function useLight(amount) {
  return spend(resources.light, amount);
}

/** Pour `amount` from the carried canister. False (nothing poured) if there isn't enough. */
export function useCanister(amount) {
  return spend(resources.canister, amount);
}

export function canUseLight(amount) {
  return resources.light.amount + EPSILON >= amount;
}

function spend(pool, amount) {
  if (!(amount >= 0)) throw new Error(`[resources] Invalid amount ${amount}`);
  if (pool.amount + EPSILON < amount) return false;
  const left = pool.amount - amount;
  pool.amount = left <= EPSILON ? 0 : left; // snap float dust to a clean empty
  pool.sinceUse = 0;
  return true;
}

/** Add up to `amount`, never past the cap. Returns how much was actually added. */
function addToPool(pool, amount) {
  const added = Math.max(0, Math.min(amount, pool.max - pool.amount));
  pool.amount += added;
  if (pool.max - pool.amount <= EPSILON) pool.amount = pool.max; // snap float dust to a clean full
  return added;
}

// ---------- Canister filling ----------
/**
 * Move water from the station supply into the canister for `dt` seconds.
 * Limited by fill rate, free canister space and the remaining supply.
 * @returns {number} water transferred
 */
export function fillCanister(dt) {
  const { water, canister } = resources;
  const transfer = Math.min(
    activeRules.canister.fillRate * dt,
    canister.max - canister.amount,
    water.amount,
  );
  if (transfer <= 0 || !useWater(transfer)) return 0;
  return addToPool(canister, transfer);
}

export function isCanisterFull() {
  return resources.canister.amount + EPSILON >= resources.canister.max;
}

export function isSupplyEmpty() {
  return resources.water.amount <= EPSILON;
}

// ---------- Per-frame rules ----------
/**
 * Water recycler trickle, lamp drain and battery recharge.
 * @param {{ lampOn: boolean }} world
 * @returns {{ lampDepleted: boolean }} lampDepleted = the battery couldn't cover this frame
 */
export function updateResources(dt, { lampOn }) {
  const { water, light } = resources;
  water.sinceUse += dt;
  light.sinceUse += dt;

  regenerate(water, activeRules.water, dt);

  if (lampOn) {
    return { lampDepleted: !useLight(activeRules.light.drainRate * dt) };
  }
  regenerate(light, activeRules.light, dt);
  return { lampDepleted: false };
}

function regenerate(pool, rules, dt) {
  if (rules.regenRate > 0 && pool.sinceUse >= rules.regenDelay) {
    addToPool(pool, rules.regenRate * dt);
  }
}

// ---------- Queries ----------
/** 0..1 fill of a pool, for meters and gauges. */
export function fillRatio(pool) {
  return pool.max > 0 ? pool.amount / pool.max : 0;
}
