/**
 * ui.js — all drawing of screens, overlays and debug info.
 * Pure drawing: reads GameState, never changes it.
 */
import { WIDTH, HEIGHT, TOTAL_LEVELS, PLAY_AREA, INTERACTION_RADIUS, CONFIG } from './config.js';
import { drawParticles } from './particles.js';
import { drawStation, drawSlots } from './station.js';
import { rectsOverlap, boundsCenter } from './collision.js';
import { CONDITIONS, wiltCountdown } from './growth.js';

const FONT = 'system-ui, sans-serif';
const MONO = 'ui-monospace, Consolas, monospace';

const COLORS = {
  space: '#0a0c1f',
  title: '#c8ffd9',
  glow: '#5dffa0',
  text: '#ffffff',
  subtle: '#8f9bd6',
  hint: '#5a6499',
  good: '#5dffa0',
  warn: '#ffd35d',
  bad: '#ff6b6b',
};

// ---------- Background ----------
// Star positions are generated once so they don't flicker between frames.
const STAR_COUNT = 90;
const stars = Array.from({ length: STAR_COUNT }, () => ({
  x: Math.random() * WIDTH,
  y: Math.random() * HEIGHT,
  size: Math.random() * 1.5 + 0.5,
  phase: Math.random() * Math.PI * 2,
}));

function drawStarfield(ctx, time) {
  ctx.fillStyle = COLORS.space;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (const star of stars) {
    // Gentle twinkle: alpha oscillates per star. Freezes while paused (animTime stops).
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 2 + star.phase);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

// ---------- Text helpers ----------
function centeredText(ctx, text, y, { size = 18, color = COLORS.text, bold = false, glow = null } = {}) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  ctx.fillStyle = color;
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 18;
  }
  ctx.fillText(text, WIDTH / 2, y);
  ctx.shadowBlur = 0;
}

function hint(ctx, text) {
  centeredText(ctx, text, HEIGHT - 30, { size: 14, color: COLORS.hint });
}

/** Shared layout for simple full-screen message screens. */
function messageScreen(ctx, state, { title, titleColor, glow, lines, footer }) {
  drawStarfield(ctx, state.animTime);
  centeredText(ctx, title, HEIGHT / 2 - 50, { size: 52, bold: true, color: titleColor, glow });
  lines.forEach((line, i) => {
    centeredText(ctx, line, HEIGHT / 2 + 10 + i * 28, { color: COLORS.subtle });
  });
  hint(ctx, footer);
}

// ---------- Screens ----------
export function drawMenu(ctx, state) {
  messageScreen(ctx, state, {
    title: 'Space Farmer',
    titleColor: COLORS.title,
    glow: COLORS.glow,
    lines: ['Grow plants under limited light and water', '', 'Press Enter or click to start'],
    footer: 'Enter / Space / Click: start   ·   F: debug',
  });
}

export function drawTutorialIntro(ctx, state) {
  messageScreen(ctx, state, {
    title: 'Level 1 — Tutorial',
    titleColor: COLORS.title,
    glow: COLORS.glow,
    lines: ['Your greenhouse pod has limited water and light.', 'Learn to share them so every plant matures.'],
    footer: 'Enter / Space / Click: begin',
  });
}

/** Play screen: station backdrop, slot pads, then world sprites. */
export function drawPlaying(ctx, state, inputView, sprites) {
  drawStation(ctx, state.animTime);
  drawSlots(ctx, state.entities?.slots ?? []);
  for (const sprite of sprites) sprite.draw(ctx);
  drawPlantLightGlow(ctx, state.entities?.pots ?? []);
  drawParticles(ctx, state.particles);
  drawPlantStatusDots(ctx, state.entities?.pots ?? [], state.animTime);
  drawHydrationBars(ctx, state.entities?.pots ?? [], state.animTime);
  drawCarriedWaterMeter(ctx, state);
  if (!state.nearTank) drawPlantCard(ctx, state.nearbyPot);
  drawInteractionPrompt(ctx, state);
  drawResourceMeters(ctx, state.resources);

  centeredText(ctx, `Level ${state.level} of ${TOTAL_LEVELS}`, 19, { size: 16, bold: true, color: COLORS.subtle });
  drawLastAction(ctx, state);
  drawClickRipple(ctx, state);
  drawCursor(ctx, inputView.pointer);

  hint(ctx, 'A/D move · W thrust · E fill / water · Space lamp on/off · Z/X or click aim lamp · R restart · P pause · F/H debug');
}

/**
 * Bobbing "E" key badge above whatever the player can interact with (tank first, then pot),
 * with a short label. Red when the action isn't possible right now.
 */
function drawInteractionPrompt(ctx, state) {
  const prompt = state.nearTank ? tankPrompt(state) : potPrompt(state);
  if (!prompt) return;

  const { target, label, color, gap } = prompt;
  const x = target.centerX;
  const y = target.y - gap + Math.sin(state.animTime * 4) * 3;

  ctx.fillStyle = color;
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, x, y - 14);

  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(10, 12, 31, 0.85)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 11, y - 11, 22, 22, 5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = color;
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E', x, y + 1);
}

function tankPrompt(state) {
  return {
    target: state.entities.tank,
    label: state.fillingCanister ? 'filling… (E to stop)' : 'fill canister',
    color: COLORS.glow,
    gap: 18,
  };
}

function potPrompt(state) {
  const pot = state.nearbyPot;
  if (!pot) return null;
  const plant = pot.plant;
  const canPourAmount = state.resources.canister.amount >= CONFIG.resources.canister.pourCost;

  let label = 'water';
  let color = COLORS.glow;
  if (plant.wilted) [label, color] = ['dead', COLORS.hint];
  else if (plant.hydration >= 100) [label, color] = ['full', COLORS.subtle];
  else if (!canPourAmount) [label, color] = ['canister empty', COLORS.bad];

  return { target: pot, label, color, gap: 30 }; // sits above the hydration bar
}

// ---------- Lamp light on plants ----------
/** Warm halo on each plant, as bright as the lamp light actually reaching it. */
function drawPlantLightGlow(ctx, pots) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const pot of pots) {
    const intensity = pot.lightIntensity ?? 0;
    if (intensity <= 0.02 || pot.plant?.wilted) continue;
    const x = pot.centerX;
    const y = pot.y + pot.h - 45;
    const halo = ctx.createRadialGradient(x, y, 2, x, y, 34);
    halo.addColorStop(0, `rgba(255, 236, 150, ${0.35 * intensity})`);
    halo.addColorStop(1, 'rgba(255, 236, 150, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - 34, y - 34, 68, 68);
  }
  ctx.restore();
}

// ---------- Hydration bars (above every living plant) ----------
const HYDRATION_BAR = { w: 40, h: 5, gapAbovePot: 8, flashTime: 0.45 };
const HYDRATION_COLORS = {
  track: 'rgba(10, 12, 31, 0.8)',
  sweetSpot: 'rgba(93, 255, 160, 0.18)', // band where water doesn't hold growth back
  normal: '#4fb4ff',
  wet: '#a8dcff',
  dry: '#ff6b6b',
  tick: 'rgba(255, 255, 255, 0.45)',
};

/**
 * Hydration 0-100 for each plant. The faint green band marks the healthy range
 * (above the growth minimum, below the overwatering line); red = too dry to grow.
 */
function drawHydrationBars(ctx, pots, time) {
  const { minHydration, overwaterThreshold } = CONFIG.growth;
  const { w, h, gapAbovePot, flashTime } = HYDRATION_BAR;

  for (const pot of pots) {
    const plant = pot.plant;
    if (!plant || plant.wilted) continue;

    const x = Math.round(pot.centerX - w / 2);
    const y = Math.round(pot.y - gapAbovePot);
    const toX = (value) => x + (w * value) / 100;

    ctx.fillStyle = HYDRATION_COLORS.track;
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = HYDRATION_COLORS.sweetSpot;
    ctx.fillRect(toX(minHydration), y, toX(overwaterThreshold) - toX(minHydration), h);

    const drying = plant.condition === CONDITIONS.DRYING;
    let color = HYDRATION_COLORS.normal;
    if (plant.hydration <= minHydration) color = HYDRATION_COLORS.dry;
    else if (plant.hydration > overwaterThreshold) color = HYDRATION_COLORS.wet;
    if (!(drying && Math.sin(time * 12) < 0)) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, (w * plant.hydration) / 100, h);
    }

    ctx.fillStyle = HYDRATION_COLORS.tick;
    ctx.fillRect(Math.round(toX(minHydration)), y - 1, 1, h + 2);
    ctx.fillRect(Math.round(toX(overwaterThreshold)), y - 1, 1, h + 2);

    const sinceWatered = time - pot.wateredAt;
    if (sinceWatered < flashTime) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.6 * (1 - sinceWatered / flashTime)})`;
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    }
  }
}

// ---------- Plant status (dots on every pot + card above the pot in reach) ----------
const CONDITION_INFO = {
  [CONDITIONS.GROWING]: { text: 'Growing', severity: 'good' },
  [CONDITIONS.LOW_LIGHT]: { text: 'Slow: low light', severity: 'warn' },
  [CONDITIONS.OVERWATERED]: { text: 'Slow: too wet', severity: 'warn' },
  [CONDITIONS.THIRSTY]: { text: 'Stalled: needs water', severity: 'bad' },
  [CONDITIONS.DARK]: { text: 'Stalled: needs light', severity: 'bad' },
  [CONDITIONS.DRYING]: { text: 'Drying out!', severity: 'bad' },
  [CONDITIONS.MATURE]: { text: 'Ready to harvest', severity: 'done' },
  [CONDITIONS.DEAD]: { text: 'Dead', severity: 'dead' },
};
const SEVERITY_COLORS = { good: '#5dffa0', warn: '#ffd35d', bad: '#ff6b6b', done: '#7dfcff', dead: '#6b6f8f' };

/** Small status light above each pot so the player can watch all plants at once. */
function drawPlantStatusDots(ctx, pots, time) {
  for (const pot of pots) {
    const info = CONDITION_INFO[pot.plant?.condition];
    if (!info) continue;
    const urgent = pot.plant.condition === CONDITIONS.DRYING;
    if (urgent && Math.sin(time * 12) < 0) continue; // blink while drying out

    ctx.save();
    ctx.fillStyle = SEVERITY_COLORS[info.severity];
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = info.severity === 'dead' ? 0 : 6;
    ctx.beginPath();
    ctx.arc(pot.x + pot.w - 4, pot.y + pot.h - 34, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

const CARD = { w: 128, h: 74, gapAbovePot: 62 }; // clears the hydration bar and the E prompt
const STAGE_COLORS = {
  SEED: '#c9a26b',
  SPROUT: '#a6ff9d',
  GROWING: '#5dffa0',
  MATURE: '#7dfcff',
  WILTED: '#ff6b6b',
};

/** Stage name plus hydration, light exposure and growth progress bars. */
function drawPlantCard(ctx, pot) {
  const plant = pot?.plant;
  if (!plant) return;

  const x = Math.round(Math.min(Math.max(pot.centerX - CARD.w / 2, 40), WIDTH - 40 - CARD.w));
  const y = Math.round(pot.y - CARD.gapAbovePot - CARD.h);

  ctx.fillStyle = 'rgba(10, 12, 31, 0.85)';
  ctx.strokeStyle = '#2c3370';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, CARD.w, CARD.h, 6);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.font = `bold 11px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = STAGE_COLORS[plant.stage];
  ctx.fillText(plant.stage, x + 8, y + 11);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hint;
  ctx.fillText(`slot ${pot.slotIndex + 1}`, x + CARD.w - 8, y + 11);

  const rows = [
    ['WATER', plant.hydration, METER_COLORS.water],
    ['LIGHT', plant.light, METER_COLORS.light],
    ['GROW', plant.progress, COLORS.good],
  ];
  rows.forEach(([label, value, color], i) => {
    const rowY = y + 25 + i * 12;
    ctx.textAlign = 'left';
    ctx.font = `9px ${MONO}`;
    ctx.fillStyle = COLORS.subtle;
    ctx.fillText(label, x + 8, rowY);
    ctx.fillStyle = METER_COLORS.track;
    ctx.fillRect(x + 44, rowY - 3, 76, 6);
    ctx.fillStyle = label === 'WATER' && value <= 20 ? METER_COLORS.low : color;
    ctx.fillRect(x + 44, rowY - 3, 76 * (value / 100), 6);
  });

  const info = CONDITION_INFO[plant.condition];
  if (info) {
    const countdown = wiltCountdown(plant);
    const text = countdown === null ? info.text : `${info.text} ${countdown.toFixed(1)}s`;
    ctx.textAlign = 'left';
    ctx.font = `bold 9px ${MONO}`;
    ctx.fillStyle = SEVERITY_COLORS[info.severity];
    ctx.fillText(text, x + 8, y + CARD.h - 10);
  }
}

// ---------- Carried-water meter (follows the player) ----------
const CARRY_METER = { w: 34, h: 6, gapAbovePlayer: 16 };

/** Small bar above the farmer's helmet: how full the carried canister is. */
function drawCarriedWaterMeter(ctx, state) {
  const player = state.entities?.player;
  const canister = state.resources?.canister;
  if (!player || !canister) return;

  const ratio = canister.max > 0 ? canister.amount / canister.max : 0;
  const x = player.centerX - CARRY_METER.w / 2 + 5; // shifted right to make room for the drop icon
  const y = player.y - CARRY_METER.gapAbovePlayer;
  const empty = ratio <= 0;

  // Pulse while filling so the transfer reads as "live".
  ctx.save();
  ctx.globalAlpha = state.fillingCanister ? 0.75 + 0.25 * Math.sin(state.animTime * 10) : 1;

  ctx.fillStyle = 'rgba(10, 12, 31, 0.75)';
  ctx.fillRect(x - 1, y - 1, CARRY_METER.w + 2, CARRY_METER.h + 2);
  ctx.fillStyle = METER_COLORS.water;
  ctx.fillRect(x, y, CARRY_METER.w * ratio, CARRY_METER.h);
  ctx.strokeStyle = empty ? METER_COLORS.low : METER_COLORS.water;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 0.5, y - 0.5, CARRY_METER.w + 1, CARRY_METER.h + 1);

  drawWaterDrop(ctx, x - 8, y + CARRY_METER.h / 2, empty ? METER_COLORS.low : METER_COLORS.water);

  if (state.fillingCanister || state.nearTank) {
    ctx.fillStyle = COLORS.text;
    ctx.font = `bold 10px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${Math.floor(canister.amount)}/${canister.max}`, x + CARRY_METER.w / 2, y - 3);
  }
  ctx.restore();
}

function drawWaterDrop(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 5);
  ctx.quadraticCurveTo(x + 4, y, x, y + 4);
  ctx.quadraticCurveTo(x - 4, y, x, y - 5);
  ctx.fill();
}

// ---------- Resource meters (placeholder until the HUD phase) ----------
const METER = { x: 46, y: 46, w: 150, h: 10, gap: 22 };
const METER_COLORS = { water: '#4fb4ff', light: '#ffd35d', track: 'rgba(255, 255, 255, 0.12)', low: '#ff6b6b' };
const LOW_RATIO = 0.2;

function drawResourceMeters(ctx, resources) {
  if (!resources) return;
  drawMeter(ctx, 0, 'TANK', resources.water, METER_COLORS.water);
  drawMeter(ctx, 1, 'LIGHT', resources.light, METER_COLORS.light);
}

function drawMeter(ctx, row, label, pool, color) {
  const y = METER.y + row * METER.gap;
  const ratio = pool.max > 0 ? pool.amount / pool.max : 0;

  ctx.fillStyle = METER_COLORS.track;
  ctx.fillRect(METER.x + 46, y, METER.w, METER.h);
  ctx.fillStyle = ratio <= LOW_RATIO ? METER_COLORS.low : color;
  ctx.fillRect(METER.x + 46, y, METER.w * ratio, METER.h);

  ctx.font = `bold 11px ${MONO}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  ctx.fillText(label, METER.x, y + METER.h / 2);
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`${Math.ceil(pool.amount)}/${pool.max}`, METER.x + 52 + METER.w, y + METER.h / 2);
}

function drawLastAction(ctx, state) {
  const last = state.feedback.lastAction;
  if (!last) return;
  const age = state.animTime - last.at;
  ctx.globalAlpha = Math.max(0.35, 1 - age); // bright when fresh, then settles
  centeredText(ctx, `Last action: ${last.label}`, HEIGHT - 54, { size: 15, color: COLORS.warn });
  ctx.globalAlpha = 1;
}

const RIPPLE_DURATION = 0.6; // seconds

function drawClickRipple(ctx, state) {
  const click = state.feedback.click;
  if (!click) return;
  const progress = (state.animTime - click.at) / RIPPLE_DURATION;
  if (progress >= 1) return;

  ctx.strokeStyle = COLORS.glow;
  ctx.globalAlpha = 1 - progress;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(click.x, click.y, 6 + progress * 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawCursor(ctx, pointer) {
  if (!pointer.over) return;
  ctx.fillStyle = pointer.down ? COLORS.good : COLORS.text;
  ctx.beginPath();
  ctx.arc(pointer.x, pointer.y, 3, 0, Math.PI * 2);
  ctx.fill();
}

export function drawPauseOverlay(ctx) {
  ctx.fillStyle = 'rgba(5, 6, 15, 0.7)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  centeredText(ctx, 'PAUSED', HEIGHT / 2 - 12, { size: 44, bold: true });
  centeredText(ctx, 'P / Esc: resume   ·   R: restart level', HEIGHT / 2 + 30, { size: 16, color: COLORS.subtle });
}

export function drawLevelComplete(ctx, state) {
  messageScreen(ctx, state, {
    title: `Level ${state.level} Complete`,
    titleColor: COLORS.good,
    glow: COLORS.good,
    lines: [`Score: ${state.score}`],
    footer: 'Enter / Click: next level',
  });
}

export function drawWin(ctx, state) {
  messageScreen(ctx, state, {
    title: 'Harvest Complete!',
    titleColor: COLORS.good,
    glow: COLORS.good,
    lines: [`Final score: ${state.score}`],
    footer: 'Enter / Click: main menu   ·   R: play again',
  });
}

export function drawLose(ctx, state) {
  messageScreen(ctx, state, {
    title: 'Crop Failed',
    titleColor: COLORS.bad,
    glow: COLORS.bad,
    lines: [`Level ${state.level}   ·   Score: ${state.score}`],
    footer: 'Enter / Click: main menu   ·   R: retry level',
  });
}

// ---------- Debug ----------
const HITBOX_COLORS = {
  player: '#4fd8ff',
  solid: '#ff4f6b',
  pot: '#5dffa0',
  other: '#ff4fd8',
  playArea: '#ffd35d',
};

/**
 * Hitbox debug view (H):
 *   cyan = player, red = solid obstacle, green = pot, yellow = play area.
 *   Boxes the player currently overlaps are filled; the dashed circle is the
 *   interaction radius, with a line to the pot in reach.
 */
export function drawHitboxes(ctx, state, sprites) {
  const player = state.entities?.player;
  if (!player) return;
  const playerBounds = player.getBounds();

  ctx.save();
  ctx.lineWidth = 1;

  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = HITBOX_COLORS.playArea;
  ctx.strokeRect(PLAY_AREA.left + 0.5, PLAY_AREA.top + 0.5,
    PLAY_AREA.right - PLAY_AREA.left - 1, PLAY_AREA.bottom - PLAY_AREA.top - 1);
  ctx.setLineDash([]);

  for (const sprite of sprites) {
    const b = sprite.getBounds();
    const color = hitboxColor(sprite, player, state);
    if (sprite !== player && rectsOverlap(playerBounds, b)) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = color;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
  }

  // Interaction radius around the player's hitbox center.
  const center = boundsCenter(playerBounds);
  ctx.strokeStyle = HITBOX_COLORS.player;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(center.x, center.y, INTERACTION_RADIUS, 0, Math.PI * 2);
  ctx.stroke();

  if (state.nearbyPot) {
    const target = boundsCenter(state.nearbyPot.getBounds());
    ctx.strokeStyle = HITBOX_COLORS.pot;
    ctx.beginPath();
    ctx.moveTo(center.x, center.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = HITBOX_COLORS.playArea;
  ctx.font = `11px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('HITBOXES  cyan player · red solid · green pot', WIDTH - 44, 44);
}

function hitboxColor(sprite, player, state) {
  if (sprite === player) return HITBOX_COLORS.player;
  if (sprite.solid) return HITBOX_COLORS.solid;
  if (state.entities.pots.includes(sprite)) return HITBOX_COLORS.pot;
  return HITBOX_COLORS.other;
}

/** FPS + live GameState and input inspector, top-left. */
export function drawDebugPanel(ctx, state, fps, inputView) {
  const { move, heldCodes, pointer } = inputView;
  const rows = [
    `FPS    ${fps}`,
    `state  ${state.current}`,
    `level  ${state.level}`,
    `score  ${state.score}`,
    `timer  ${state.timer.toFixed(1)}`,
    `tank   ${state.resources.water.amount.toFixed(1)} / ${state.resources.water.max}`,
    `can    ${state.resources.canister.amount.toFixed(1)} / ${state.resources.canister.max}${state.fillingCanister ? ' [filling]' : ''}`,
    `light  ${state.resources.light.amount.toFixed(1)} / ${state.resources.light.max}`,
    `move   ${move.x.toFixed(2)}, ${move.y.toFixed(2)}`,
    ...playerDebugRows(state.entities?.player),
    `near   ${describePotForDebug(state.nearbyPot)}`,
    `lamp   ${describeLampForDebug(state.entities?.lamp)}`,
    `mouse  ${Math.round(pointer.x)}, ${Math.round(pointer.y)}${pointer.down ? ' [down]' : ''}`,
    `keys   ${heldCodes.join(' ') || '-'}`,
  ];
  const lineHeight = 18;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.fillRect(8, 8, 260, rows.length * lineHeight + 12);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 13px ${MONO}`;
  rows.forEach((row, i) => {
    ctx.fillStyle = i === 0 ? fpsColor(fps) : COLORS.text;
    ctx.fillText(row, 16, 20 + i * lineHeight);
  });
}

function describeLampForDebug(lamp) {
  if (!lamp) return '-';
  const deg = (radians) => Math.round((radians * 180) / Math.PI);
  return `${lamp.on ? 'on ' : 'off'} ${deg(lamp.angle)}° → ${deg(lamp.targetAngle)}°`;
}

function describePotForDebug(pot) {
  if (!pot) return '-';
  const p = pot.plant;
  return `slot ${pot.slotIndex + 1} ${p.stage} h${Math.round(p.hydration)} l${Math.round(p.light)} g${Math.round(p.progress)}`;
}

function playerDebugRows(player) {
  if (!player) return [];
  return [
    `pos    ${Math.round(player.x)}, ${Math.round(player.y)}`,
    `vel    ${Math.round(player.vx)}, ${Math.round(player.vy)}`,
    `anim   ${player.animationName}${player.onGround ? '' : ' (air)'}`,
  ];
}

function fpsColor(fps) {
  if (fps >= 55) return COLORS.good;
  if (fps >= 30) return COLORS.warn;
  return COLORS.bad;
}
