/**
 * outcome.js — decides when a level is won or lost, and why.
 *
 * WIN   at least `requiredMature` plants are MATURE.
 * LOSE  • the timer reaches 0
 *       • too many plants wilted: fewer living plants than the goal needs
 *       • resources depleted: no water left to pour, none regenerating, and not enough
 *         plants can still mature on the water they already hold
 *
 * The "depleted" check is deliberately optimistic (ideal light, slowest possible
 * drying), so a level is only called lost when winning is genuinely impossible.
 * Light energy can't be permanently depleted: the battery always recharges.
 */
import { CONFIG } from './config.js';
import { STAGE_PROGRESS, PLANT_STAGES } from './plant.js';
import { waterRegenRate } from './resources.js';

/**
 * @returns {null | { won: boolean, reason: string }} null while the level is still in play
 */
export function evaluateOutcome(state) {
  const pots = state.entities.pots;
  const required = state.requiredMature;
  const mature = pots.filter((pot) => pot.plant.isMature).length;
  const alive = pots.filter((pot) => !pot.plant.wilted).length;

  if (mature >= required) {
    return {
      won: true,
      reason: mature === pots.length
        ? `All ${mature} plants reached MATURE`
        : `${mature} of ${pots.length} plants reached MATURE (${required} needed)`,
    };
  }
  if (alive < required) {
    return { won: false, reason: `Too many plants wilted: ${alive} still alive, ${required} needed` };
  }
  if (state.timer <= 0) {
    return { won: false, reason: `Out of time: ${mature} of ${required} plants matured` };
  }
  if (isWaterDepleted(state)) {
    const reachable = mature + countFinishableWithoutWater(state);
    if (reachable < required) {
      return { won: false, reason: `Out of water: only ${reachable} plants can still mature (${required} needed)` };
    }
  }
  return null;
}

/** No full pour left in the tank + canister, and the tank isn't refilling. */
export function isWaterDepleted(state) {
  const { water, canister } = state.resources;
  return waterRegenRate() === 0 && water.amount + canister.amount < CONFIG.resources.canister.pourCost;
}

/**
 * Unfinished living plants that could still reach MATURE on their current hydration,
 * assuming perfect light and the slowest drying this level allows.
 */
function countFinishableWithoutWater(state) {
  const growth = state.growthRules ?? CONFIG.growth;
  const humid = state.environment?.hazards.humid;
  const slowestDecay = growth.hydrationDecay * (humid ? CONFIG.environment.vent.humidDecayFactor : 1);

  return state.entities.pots.filter(({ plant }) => {
    if (plant.wilted || plant.isMature) return false;
    const wetSeconds = Math.max(0, plant.hydration - growth.minHydration) / slowestDecay;
    const growSeconds = Math.min(wetSeconds, state.timer);
    return plant.progress + growSeconds * growth.baseRate >= STAGE_PROGRESS[PLANT_STAGES.MATURE];
  }).length;
}
