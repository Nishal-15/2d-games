/**
 * devtools.js — developer / playtest cheat panel.
 *
 * Toggle with ` (backquote), or open the page with ?dev in the URL.
 * Cheat keys only work while the panel is open, so they can't fire by accident.
 * Any level where a cheat was used is flagged (levelScore.cheated) and the
 * result screen says so — playtest scores never pass for real ones.
 */
import { THEME } from './theme.js';

/** Cheat list: action name (config.js ACTIONS), key label, description. */
export const CHEATS = Object.freeze([
  { action: 'cheatWin', key: '1', label: 'Complete level', run: (api) => api.completeLevel() },
  { action: 'cheatLose', key: '2', label: 'Fail level', run: (api) => api.failLevel() },
  { action: 'cheatSkip', key: '3', label: 'Skip to next level', run: (api) => api.skipLevel() },
  {
    action: 'cheatWater',
    key: '4',
    label: 'Fill water (tank + canister)',
    run: (api, s) => {
      fillPool(s.resources.water);
      fillPool(s.resources.canister);
    },
  },
  { action: 'cheatLight', key: '5', label: 'Fill light battery', run: (api, s) => fillPool(s.resources.light) },
  { action: 'cheatHydrate', key: '6', label: 'Water every plant', run: (api, s) => forLiving(s, (p) => { p.hydration = 70; p.dryTime = 0; }) },
  { action: 'cheatGrow', key: '7', label: 'Grow every plant +25%', run: (api, s) => forLiving(s, (p) => p.grow(25)) },
  { action: 'cheatTime', key: '8', label: 'Add 60 s to the timer', run: (api, s) => { s.timer += 60; } },
  { action: 'cheatFreeze', key: '9', label: 'Freeze timer', toggle: 'freezeTimer' },
  { action: 'cheatInvincible', key: '0', label: 'Plants can\'t wilt', toggle: 'invinciblePlants' },
]);

export function createDevState() {
  let enabled = false;
  try {
    enabled = new URLSearchParams(globalThis.location?.search ?? '').has('dev');
  } catch {
    enabled = false;
  }
  return { open: enabled, freezeTimer: false, invinciblePlants: false };
}

/**
 * Handle the panel toggle and cheat keys.
 * @param {object} api  game actions: { completeLevel, failLevel, skipLevel, inLevel, log }
 */
export function handleDevInput(state, input, api) {
  if (input.wasPressed('devPanel')) state.dev.open = !state.dev.open;
  if (!state.dev.open || !api.inLevel()) return;

  for (const cheat of CHEATS) {
    if (!input.wasPressed(cheat.action)) continue;
    state.levelScore.cheated = true;
    if (cheat.toggle) {
      state.dev[cheat.toggle] = !state.dev[cheat.toggle];
      api.log(`DEV: ${cheat.label} ${state.dev[cheat.toggle] ? 'ON' : 'OFF'}`);
    } else {
      api.log(`DEV: ${cheat.label}`);
      cheat.run(api, state);
    }
  }
}

/** Per-frame effects of toggle cheats (called after the growth rules). */
export function applyDevToggles(state) {
  if (!state.dev.invinciblePlants) return;
  forLiving(state, (plant) => {
    plant.dryTime = 0;
    plant.hydration = Math.max(plant.hydration, 1);
  });
}

// ---------- Panel ----------
const PANEL = { x: 44, y: 210, w: 238, rowH: 15 };

export function drawDevPanel(ctx, state) {
  if (!state.dev.open) return;
  const h = 34 + CHEATS.length * PANEL.rowH;

  ctx.save();
  ctx.fillStyle = 'rgba(30, 6, 24, 0.9)';
  ctx.strokeStyle = THEME.bad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(PANEL.x, PANEL.y, PANEL.w, h, 8);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = 'bold 11px ui-monospace, Consolas, monospace';
  ctx.fillStyle = THEME.bad;
  ctx.fillText('DEV PANEL  ( ` to close )', PANEL.x + 10, PANEL.y + 13);
  if (state.levelScore?.cheated) {
    ctx.textAlign = 'right';
    ctx.fillText('CHEATED', PANEL.x + PANEL.w - 10, PANEL.y + 13);
    ctx.textAlign = 'left';
  }

  ctx.font = '11px ui-monospace, Consolas, monospace';
  CHEATS.forEach((cheat, i) => {
    const y = PANEL.y + 30 + i * PANEL.rowH;
    const on = cheat.toggle ? state.dev[cheat.toggle] : false;
    ctx.fillStyle = THEME.warn;
    ctx.fillText(`[${cheat.key}]`, PANEL.x + 10, y);
    ctx.fillStyle = on ? THEME.good : THEME.text;
    ctx.fillText(`${cheat.label}${cheat.toggle ? (on ? '  ✓' : '') : ''}`, PANEL.x + 42, y);
  });
  ctx.restore();
}

// ---------- Helpers ----------
function fillPool(pool) {
  pool.amount = pool.max;
}

function forLiving(state, fn) {
  for (const pot of state.entities?.pots ?? []) {
    if (!pot.plant.wilted) fn(pot.plant);
  }
}

/** Seconds the timer should advance this frame (0 while frozen by the dev panel). */
export function timerStep(state, dt) {
  return state.dev.freezeTimer ? 0 : dt;
}
