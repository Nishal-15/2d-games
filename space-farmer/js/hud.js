/**
 * hud.js — the heads-up display, drawn on top of the game scene.
 *
 *   top-left    WATER (station tank + carried canister) and LIGHT ENERGY meters
 *   top-center  level indicator
 *   top-right   countdown timer, score, and a per-plant progress summary
 *
 * Every bar uses the same green / yellow / red thresholds (palette.js).
 * Pure drawing: reads GameState, never changes it.
 */
import { WIDTH, CONFIG } from './config.js';
import { TOTAL_LEVELS } from './levels.js';
import { TUTORIAL_STEPS, currentStep, isStepCompleting } from './tutorial.js';
import { FLARE_PHASES, secondsToFlare } from './environment.js';
import { secondsToDebris } from './debris.js';
import { drawButton, isPointerOver } from './buttons.js';
import { isMuted } from './audio.js';
import { CONDITIONS } from './growth.js';
import { THRESHOLD_COLORS, thresholdColor, CONDITION_INFO, SEVERITY_COLORS, STAGE_COLORS } from './palette.js';
import { THEME } from './theme.js';

const FONT = 'system-ui, sans-serif';
const MONO = 'ui-monospace, Consolas, monospace';

const STYLE = {
  panel: 'rgba(8, 10, 26, 0.78)',
  panelEdge: 'rgba(92, 110, 200, 0.45)',
  track: 'rgba(255, 255, 255, 0.1)',
  label: THEME.textSubtle,
  value: THEME.text,
  dim: THEME.textHint,
};

const MARGIN = 44;   // keeps panels inside the side pillars
const TOP = 44;      // just below the ceiling band
const PANEL_PAD = 10;

// Ratios where bars turn yellow, then red.
const RESOURCE_THRESHOLDS = { warnAt: 0.5, dangerAt: 0.25 };
const TIMER_THRESHOLDS = { warnAt: 0.5, dangerAt: 0.2 };
const TIMER_BLINK_BELOW = 10; // seconds

const STAGE_SHORT = { SEED: 'SEED', SPROUT: 'SPRT', GROWING: 'GROW', MATURE: 'RIPE', WILTED: 'DEAD' };

// ---------- HUD buttons (top-right, in the ceiling band) ----------
const HUD_BUTTON = { w: 116, h: 22, y: 7 };

/** Clickable HUD buttons during play (right to left). Also used by game.js for clicks. */
export function getHudButtons() {
  const right = WIDTH - MARGIN;
  const gap = 8;
  return [
    {
      id: 'restart',
      label: '⟲ Restart',
      keyHint: 'R',
      action: 'restart',
      primary: false,
      rect: { x: right - HUD_BUTTON.w, y: HUD_BUTTON.y, w: HUD_BUTTON.w, h: HUD_BUTTON.h },
    },
    {
      id: 'mute',
      label: isMuted() ? '🔇 Muted' : '🔊 Sound',
      keyHint: 'M',
      action: 'mute',
      primary: false,
      rect: { x: right - HUD_BUTTON.w * 2 - gap, y: HUD_BUTTON.y, w: HUD_BUTTON.w, h: HUD_BUTTON.h },
    },
  ];
}

function drawHudButtons(ctx, pointer) {
  for (const button of getHudButtons()) {
    drawButton(ctx, button, isPointerOver(button, pointer), { compact: true });
  }
}

export function drawHUD(ctx, state, pointer = null) {
  if (!state.entities) return;
  ctx.save();
  drawHudButtons(ctx, pointer);
  drawResourcePanel(ctx, state);
  drawLevelBadge(ctx, state);
  drawStatusPanel(ctx, state);
  drawEnvironmentPanel(ctx, state);
  drawTutorial(ctx, state);
  ctx.restore();
}

// ---------- Left, under the meters: wall switches + solar flare forecast ----------
const SWITCH_EFFECTS = {
  heater: { on: () => `−${CONFIG.environment.heater.energyCost}/s energy`, off: () => '❄ plants stalled' },
  vent: { on: () => 'fast drying', off: () => 'humid: over-water risk' },
  shield: { on: () => 'flares blocked, no sun', off: () => 'sunlight, flare risk' },
};
const SWITCH_STATE_TEXT = { shield: ['OPEN', 'CLOSED'] };

function drawEnvironmentPanel(ctx, state) {
  const env = state.environment;
  if (!env || state.switches.length === 0) return;

  const x = MARGIN;
  const y = TOP + 86;
  const w = 206;
  const rowH = 16;
  const flareRows = env.hazards.solarFlares ? 1 : 0;
  const debrisRows = state.debris ? 1 : 0;
  const h = 22 + (state.switches.length + flareRows + debrisRows) * rowH;
  drawPanel(ctx, x, y, w, h);
  drawLabel(ctx, 'STATION SWITCHES', x + PANEL_PAD, y + 12, 9);

  state.switches.forEach((sw, i) => {
    const rowY = y + 28 + i * rowH;
    const [offText, onText] = SWITCH_STATE_TEXT[sw.type] ?? ['OFF', 'ON'];
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `bold 10px ${MONO}`;
    ctx.fillStyle = STYLE.value;
    ctx.fillText(sw.label.toUpperCase(), x + PANEL_PAD, rowY);
    ctx.fillStyle = sw.on ? THRESHOLD_COLORS.green : STYLE.dim;
    ctx.fillText(sw.on ? onText : offText, x + 64, rowY);
    ctx.font = `9px ${MONO}`;
    ctx.fillStyle = STYLE.label;
    const effect = SWITCH_EFFECTS[sw.type]?.[sw.on ? 'on' : 'off']?.() ?? '';
    ctx.fillText(effect, x + 110, rowY);
  });

  if (flareRows) drawFlareForecast(ctx, state, x + PANEL_PAD, y + 28 + state.switches.length * rowH);
  if (debrisRows) drawDebrisForecast(ctx, state, x + PANEL_PAD, y + 28 + (state.switches.length + flareRows) * rowH);
}

/** "debris in 9s" → blinking "⚠ DEBRIS → SLOT 3" while one is telegraphed or in flight. */
function drawDebrisForecast(ctx, state, x, y) {
  const debris = state.debris;
  const inFlight = debris.active[0];
  const target = debris.warning?.target ?? inFlight?.target;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `bold 10px ${MONO}`;

  if (target) {
    if (Math.sin(state.animTime * 10) < -0.2) return; // blink
    ctx.fillStyle = THRESHOLD_COLORS.red;
    ctx.fillText(`⚠ DEBRIS → SLOT ${target.slotIndex + 1} · INTERCEPT`, x, y);
    return;
  }
  const seconds = secondsToDebris(debris, state.timerMax - state.timer);
  ctx.fillStyle = STYLE.dim;
  ctx.fillText(seconds === null ? 'no more debris' : `debris in ${Math.ceil(seconds)}s`, x, y);
}

/** "Solar flare in 12s" → blinking red warning → orange "FLARE 4s" (green if the shield blocks it). */
function drawFlareForecast(ctx, state, x, y) {
  const env = state.environment;
  const shieldClosed = state.switches.some((sw) => sw.type === 'shield' && sw.on);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `bold 10px ${MONO}`;

  if (env.flarePhase === FLARE_PHASES.ACTIVE) {
    ctx.fillStyle = shieldClosed ? THRESHOLD_COLORS.green : THEME.alert;
    ctx.fillText(`☀ SOLAR FLARE ${Math.ceil(env.flareTimer)}s${shieldClosed ? ' · blocked' : ' · EXPOSED'}`, x, y);
  } else if (env.flarePhase === FLARE_PHASES.WARNING) {
    if (Math.sin(state.animTime * 10) < -0.2) return; // blink
    ctx.fillStyle = shieldClosed ? THRESHOLD_COLORS.yellow : THRESHOLD_COLORS.red;
    ctx.fillText(`⚠ FLARE IN ${Math.ceil(env.flareTimer)}s${shieldClosed ? ' · shield ready' : ' · CLOSE SHIELD'}`, x, y);
  } else {
    ctx.fillStyle = STYLE.dim;
    ctx.fillText(`solar flare in ${Math.ceil(secondsToFlare(env))}s`, x, y);
  }
}

// ---------- Tutorial overlay ----------
const TUTORIAL_PANEL = { w: 420, h: 62, y: 36 };
const ARROW_COLOR = THEME.good;

/** Step panel under the level badge, plus a pulsing arrow and floor ring on the current target. */
function drawTutorial(ctx, state) {
  const step = currentStep(state);
  if (!step) return;
  const completing = isStepCompleting(state);
  drawTutorialTarget(ctx, state, completing);
  drawTutorialPanel(ctx, state, step, completing);
}

function drawTutorialPanel(ctx, state, step, completing) {
  const { w, h, y } = TUTORIAL_PANEL;
  const x = WIDTH / 2 - w / 2;
  const accent = completing ? THRESHOLD_COLORS.green : THEME.waterLight;

  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = completing ? 18 : 8;
  ctx.fillStyle = 'rgba(8, 10, 26, 0.9)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Header: step counter + progress dots.
  const index = state.tutorial.stepIndex;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `bold 10px ${MONO}`;
  ctx.fillStyle = accent;
  ctx.fillText(`TUTORIAL · STEP ${index + 1} OF ${TUTORIAL_STEPS.length}`, x + 14, y + 13);
  TUTORIAL_STEPS.forEach((_, i) => {
    const done = i < index || (i === index && completing);
    ctx.fillStyle = done ? THRESHOLD_COLORS.green : i === index ? accent : STYLE.track;
    ctx.beginPath();
    ctx.arc(x + w - 16 - (TUTORIAL_STEPS.length - 1 - i) * 13, y + 13, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Instruction (with a tick once done) and hint.
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillStyle = completing ? THRESHOLD_COLORS.green : STYLE.value;
  ctx.fillText(`${completing ? '✓ ' : ''}${step.title}`, x + 14, y + 33);

  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = STYLE.label;
  const goal = step.showsGoal ? `  ·  ${countMature(state)}/${state.requiredMature} mature` : '';
  ctx.fillText(`${step.hint}${goal}`, x + 14, y + 51);
}

/** Bobbing, pulsing arrow above the target plus a glowing ring on the floor beneath it. */
function drawTutorialTarget(ctx, state, completing) {
  const target = state.tutorial.target;
  if (!target || completing) return;

  const time = state.animTime;
  const pulse = 0.5 + 0.5 * Math.sin(time * 6);
  const x = target.centerX;
  const tipY = target.y - arrowClearance(state, target) + Math.sin(time * 4) * 5;

  ctx.save();
  // Floor ring.
  ctx.strokeStyle = ARROW_COLOR;
  ctx.globalAlpha = 0.35 + 0.45 * pulse;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, target.y + target.h + 2, target.w / 2 + 8 + pulse * 4, 6 + pulse, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Arrow pointing down at the target.
  ctx.globalAlpha = 1;
  ctx.shadowColor = ARROW_COLOR;
  ctx.shadowBlur = 8 + pulse * 12;
  ctx.fillStyle = ARROW_COLOR;
  const scale = 1 + pulse * 0.15;
  ctx.translate(x, tipY);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-13, -15);
  ctx.lineTo(-5, -15);
  ctx.lineTo(-5, -30);
  ctx.lineTo(5, -30);
  ctx.lineTo(5, -15);
  ctx.lineTo(13, -15);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * How far above the target's top edge the arrow tip sits, so it never covers the
 * E prompt or the plant card that appear when the player is close.
 */
function arrowClearance(state, target) {
  if (target === state.entities.tank) return state.nearTank ? 52 : 12;
  return state.nearbyPot === target && !state.nearTank ? 142 : 40;
}

function countMature(state) {
  return state.entities.pots.filter((pot) => pot.plant.isMature).length;
}

// ---------- Top-left: water + light energy ----------
function drawResourcePanel(ctx, state) {
  const { water, canister, light } = state.resources;
  const lamp = state.entities.lamp;
  const x = MARGIN;
  const y = TOP;
  const w = 206;
  const h = 78;
  drawPanel(ctx, x, y, w, h);

  const barX = x + 62;
  const barW = 96;

  // Water: station supply, with the carried canister as a thinner bar underneath.
  drawLabel(ctx, 'WATER', x + PANEL_PAD, y + 16);
  drawBar(ctx, barX, y + 12, barW, 9, ratio(water), thresholdColor(ratio(water), RESOURCE_THRESHOLDS));
  drawValue(ctx, `${Math.ceil(water.amount)}`, x + w - PANEL_PAD, y + 16);

  drawLabel(ctx, 'carried', x + PANEL_PAD, y + 31, 9);
  drawBar(ctx, barX, y + 28, barW, 5, ratio(canister), thresholdColor(ratio(canister), RESOURCE_THRESHOLDS));
  drawValue(ctx, `${Math.floor(canister.amount)}/${canister.max}`, x + w - PANEL_PAD, y + 31, 9);

  // Light energy: lamp battery, with an ON/OFF pill.
  drawLabel(ctx, 'LIGHT', x + PANEL_PAD, y + 54);
  drawBar(ctx, barX, y + 50, barW, 9, ratio(light), thresholdColor(ratio(light), RESOURCE_THRESHOLDS));
  drawValue(ctx, `${Math.ceil(light.amount)}`, x + w - PANEL_PAD, y + 54);

  const drainText = lamp.on ? `lamp ON  −${CONFIG.resources.light.drainRate}/s` : 'lamp OFF  recharging';
  ctx.font = `9px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = lamp.on ? THRESHOLD_COLORS.yellow : STYLE.dim;
  ctx.fillText(drainText, barX, y + 69);
}

// ---------- Top-center: level ----------
function drawLevelBadge(ctx, state) {
  const name = state.levelConfig.name;
  const text = `LEVEL ${state.level}/${TOTAL_LEVELS}  ·  ${name.toUpperCase()}`;
  ctx.font = `bold 13px ${FONT}`;
  const w = ctx.measureText(text).width + 28;
  const x = WIDTH / 2 - w / 2;
  const y = 6;

  drawPanel(ctx, x, y, w, 24, 12);
  ctx.fillStyle = STYLE.value;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, WIDTH / 2, y + 12.5);
}

// ---------- Top-right: timer, score, plants ----------
function drawStatusPanel(ctx, state) {
  const pots = state.entities.slots;
  const w = 196;
  const rowH = 15;
  const h = 62 + pots.length * rowH;
  const x = WIDTH - MARGIN - w;
  const y = TOP;
  drawPanel(ctx, x, y, w, h);

  drawTimer(ctx, state, x + PANEL_PAD, y + 22);
  drawScore(ctx, state.score, x + w - PANEL_PAD, y + 22);

  // Thin timer bar under the clock.
  const timeRatio = ratio({ amount: state.timer, max: state.timerMax });
  drawBar(ctx, x + PANEL_PAD, y + 38, w - PANEL_PAD * 2, 3, timeRatio, thresholdColor(timeRatio, TIMER_THRESHOLDS));

  drawLabel(ctx, 'PLANTS', x + PANEL_PAD, y + 52, 9);
  // Goal: mature plants needed this level (green once reached).
  const matureCount = pots.filter((slot) => slot.pot?.plant.isMature).length;
  const goalMet = matureCount >= state.requiredMature;
  drawValue(ctx, `${matureCount}/${state.requiredMature} ripe needed`, x + w - PANEL_PAD, y + 52, 9,
    goalMet ? THRESHOLD_COLORS.green : STYLE.value);

  pots.forEach((slot, i) => drawPlantRow(ctx, slot, x + PANEL_PAD, y + 66 + i * rowH, w - PANEL_PAD * 2, state.animTime));
}

function drawTimer(ctx, state, x, y) {
  const seconds = Math.max(0, Math.ceil(state.timer));
  const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const timeRatio = state.timer / state.timerMax;
  const urgent = state.timer <= TIMER_BLINK_BELOW;
  const hidden = urgent && Math.sin(state.animTime * 10) < -0.3;

  drawLabel(ctx, 'TIME', x, y, 9);
  if (hidden) return;
  ctx.font = `bold 22px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = thresholdColor(timeRatio, TIMER_THRESHOLDS);
  ctx.fillText(text, x + 34, y + 1);
}

function drawScore(ctx, score, right, y) {
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.font = `bold 18px ${MONO}`;
  ctx.fillStyle = STYLE.value;
  ctx.fillText(String(score).padStart(4, '0'), right, y + 1);
  ctx.font = `9px ${MONO}`;
  ctx.fillStyle = STYLE.label;
  ctx.fillText('SCORE', right - 54, y);
}

/** "1 GROW [=====---] 64%" — bar colored by how well the plant is doing right now. */
function drawPlantRow(ctx, slot, x, y, w, time) {
  ctx.textBaseline = 'middle';
  ctx.font = `bold 10px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = STYLE.dim;
  ctx.fillText(String(slot.index + 1), x, y);

  const plant = slot.pot?.plant;
  if (!plant) {
    ctx.fillStyle = STYLE.dim;
    ctx.fillText('empty slot', x + 14, y);
    return;
  }

  ctx.fillStyle = STAGE_COLORS[plant.stage];
  ctx.fillText(STAGE_SHORT[plant.stage], x + 14, y);

  const info = CONDITION_INFO[plant.condition] ?? CONDITION_INFO[CONDITIONS.GROWING];
  const blink = plant.condition === CONDITIONS.DRYING && Math.sin(time * 12) < 0;
  const barX = x + 50;
  const barW = w - 50 - 34;
  drawBar(ctx, barX, y - 3, barW, 6, plant.progress / 100, blink ? STYLE.track : SEVERITY_COLORS[info.severity]);

  ctx.textAlign = 'right';
  ctx.font = `10px ${MONO}`;
  ctx.fillStyle = plant.wilted ? STYLE.dim : STYLE.value;
  ctx.fillText(plant.isMature ? 'RIPE' : `${Math.floor(plant.progress)}%`, x + w, y);
}

// ---------- Primitives ----------
function drawPanel(ctx, x, y, w, h, radius = 8) {
  ctx.fillStyle = STYLE.panel;
  ctx.strokeStyle = STYLE.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 0.5, w, h, radius);
  ctx.fill();
  ctx.stroke();
}

/** Track + fill, with a faint highlight line along the top of the fill. */
function drawBar(ctx, x, y, w, h, fill, color) {
  const clamped = Math.max(0, Math.min(1, fill));
  ctx.fillStyle = STYLE.track;
  ctx.fillRect(x, y, w, h);
  if (clamped <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamped, h);
  if (h >= 6) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(x, y, w * clamped, 1);
  }
}

function drawLabel(ctx, text, x, y, size = 11) {
  ctx.font = `bold ${size}px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = STYLE.label;
  ctx.fillText(text, x, y);
}

function drawValue(ctx, text, right, y, size = 11, color = STYLE.value) {
  ctx.font = `${size}px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, right, y);
}

function ratio(pool) {
  return pool.max > 0 ? pool.amount / pool.max : 0;
}
