/**
 * ui.js — all drawing of screens, overlays and debug info.
 * Pure drawing: reads GameState, never changes it.
 */
import { WIDTH, HEIGHT, TOTAL_LEVELS, PLAY_AREA, INTERACTION_RADIUS } from './config.js';
import { drawStation, drawSlots } from './station.js';
import { rectsOverlap, boundsCenter } from './collision.js';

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
  drawInteractionPrompt(ctx, state);

  centeredText(ctx, `Level ${state.level} of ${TOTAL_LEVELS}`, 19, { size: 16, bold: true, color: COLORS.subtle });
  drawLastAction(ctx, state);
  drawClickRipple(ctx, state);
  drawCursor(ctx, inputView.pointer);

  hint(ctx, 'A/D move · W thrust · S dive · E interact · Space tool · R restart · P pause · F debug · H hitboxes · 1/2 win/lose');
}

/** Bobbing "E" key badge above the pot the player can interact with. */
function drawInteractionPrompt(ctx, state) {
  const pot = state.nearbyPot;
  if (!pot) return;

  const x = pot.centerX;
  const y = pot.y - 18 + Math.sin(state.animTime * 4) * 3;

  ctx.save();
  ctx.shadowColor = COLORS.glow;
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(10, 12, 31, 0.85)';
  ctx.strokeStyle = COLORS.glow;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 11, y - 11, 22, 22, 5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = COLORS.glow;
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E', x, y + 1);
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
    `water  ${state.water}`,
    `light  ${state.light}`,
    `move   ${move.x.toFixed(2)}, ${move.y.toFixed(2)}`,
    ...playerDebugRows(state.entities?.player),
    `near   ${state.nearbyPot ? `slot ${state.nearbyPot.slotIndex + 1}` : '-'}`,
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
