/**
 * tutorial.js — the Level 1 step-by-step guide.
 *
 * Each step has:
 *   title / hint   text for the overlay
 *   pickTarget     chooses what the pulsing arrow points at, once, when the step starts
 *                  (so the target doesn't jump around while the player works on it)
 *   isDone         true once the player has actually performed the action
 * A step only advances when isDone passes; then a short "✓" beat plays before the next.
 * The last step is the level goal and stays up until the level is won.
 */
import { CONFIG } from './config.js';

const ADVANCE_DELAY = 0.8; // seconds the "✓ done" state shows before the next step
const AIM_LIT_THRESHOLD = 0.6; // lamp intensity that counts as "aimed at" a pot

export const TUTORIAL_STEPS = Object.freeze([
  {
    id: 'go-to-tank',
    title: 'Move to the water tank',
    hint: 'Walk with A / D (or ← →)',
    pickTarget: (state) => state.entities.tank,
    isDone: (state) => state.nearTank,
  },
  {
    id: 'fill',
    title: 'Press E to fill your canister',
    hint: 'Stand at the tank and press E. Filling stops when the canister is full',
    pickTarget: (state) => state.entities.tank,
    isDone: (state) => !state.fillingCanister
      && state.resources.canister.amount >= CONFIG.resources.canister.pourCost,
  },
  {
    id: 'water',
    title: 'Water the plant',
    hint: 'Walk to the marked pot and press E to pour',
    pickTarget: (state) => driestPot(state),
    isDone: (state) => state.stats.pours >= 1,
  },
  {
    id: 'aim',
    title: 'Aim the lamp at the marked plant',
    hint: 'Hold Z / X, or click the pot. Space switches the lamp on',
    pickTarget: (state) => darkestPot(state),
    isDone: (state, target) => (target?.lightIntensity ?? 0) >= AIM_LIT_THRESHOLD,
  },
  {
    id: 'grow',
    title: 'Grow every plant to MATURE',
    hint: 'Keep each blue bar in the green band and move the light between plants',
    pickTarget: () => null,
    isDone: () => false, // finished by winning the level
    showsGoal: true,
  },
]);

// ---------- State ----------
/** Fresh tutorial state for a level; inactive when the level has no tutorial. */
export function resetTutorial(state, active) {
  state.tutorial = {
    active,
    stepIndex: 0,
    target: null,       // sprite the arrow points at
    completedAt: null,  // animTime when the current step was completed
  };
  if (active) enterStep(state);
}

export function currentStep(state) {
  const tutorial = state.tutorial;
  return tutorial?.active ? TUTORIAL_STEPS[tutorial.stepIndex] ?? null : null;
}

/** True during the short pause after a step is completed. */
export function isStepCompleting(state) {
  return state.tutorial?.completedAt != null;
}

/**
 * Advance only when the player has done the current step.
 * @returns {object|null} the step just completed (for feedback), or null
 */
export function updateTutorial(state) {
  const tutorial = state.tutorial;
  const step = currentStep(state);
  if (!step) return null;

  if (tutorial.completedAt != null) {
    if (state.animTime - tutorial.completedAt >= ADVANCE_DELAY) {
      tutorial.stepIndex += 1;
      tutorial.completedAt = null;
      enterStep(state);
    }
    return null;
  }

  if (step.isDone(state, tutorial.target)) {
    tutorial.completedAt = state.animTime;
    return step;
  }
  return null;
}

function enterStep(state) {
  const step = TUTORIAL_STEPS[state.tutorial.stepIndex];
  state.tutorial.target = step ? step.pickTarget(state) : null;
}

// ---------- Target pickers ----------
function livingPots(state) {
  return state.entities.pots.filter((pot) => !pot.plant.wilted);
}

function driestPot(state) {
  return livingPots(state).reduce((best, pot) => (pot.plant.hydration < best.plant.hydration ? pot : best));
}

/** The pot getting the least lamp light right now (one outside the beam). */
function darkestPot(state) {
  return livingPots(state).reduce((best, pot) => (pot.lightIntensity < best.lightIntensity ? pot : best));
}
