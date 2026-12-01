/**
 * ui.js — all drawing of screens, overlays and debug info.
 * Pure drawing: reads GameState, never changes it.
 */
import { WIDTH, HEIGHT, FLOOR_Y, TOTAL_LEVELS } from './config.js';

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

/** Play screen: greenhouse backdrop + world sprites (sprite showcase until gameplay arrives). */
export function drawPlaying(ctx, state, inputView, sprites) {
  drawStarfield(ctx, state.animTime);
  drawGreenhouse(ctx);

  for (const sprite of sprites) sprite.draw(ctx);
  drawStageLabels(ctx, state.entities?.pots ?? []);

  centeredText(ctx, `Level ${state.level} of ${TOTAL_LEVELS}`, 36, { size: 24, bold: true });
  drawLastAction(ctx, state);
  drawClickRipple(ctx, state);
  drawCursor(ctx, inputView.pointer);

  hint(ctx, 'E interact · Space tool · Click · R restart · P pause · F debug + hitboxes · 1 win · 2 lose');
}

// ---------- World backdrop ----------
const DOME = { stroke: 'rgba(120, 160, 255, 0.22)', floor: '#161a36', floorEdge: '#2c3370' };

/** Glass dome outline and floor. */
function drawGreenhouse(ctx) {
  const radiusX = 440;
  const radiusY = 380;

  ctx.strokeStyle = DOME.stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(WIDTH / 2, FLOOR_Y, radiusX, radiusY, 0, Math.PI, Math.PI * 2);
  ctx.stroke();

  // Vertical glass ribs, clipped to the dome curve.
  for (let i = 1; i < 8; i++) {
    const x = WIDTH / 2 - radiusX + (i * radiusX * 2) / 8;
    const dx = (x - WIDTH / 2) / radiusX;
    const ribTop = FLOOR_Y - radiusY * Math.sqrt(1 - dx * dx);
    ctx.beginPath();
    ctx.moveTo(x, FLOOR_Y);
    ctx.lineTo(x, ribTop);
    ctx.stroke();
  }

  ctx.fillStyle = DOME.floor;
  ctx.fillRect(0, FLOOR_Y, WIDTH, HEIGHT - FLOOR_Y);
  ctx.fillStyle = DOME.floorEdge;
  ctx.fillRect(0, FLOOR_Y, WIDTH, 2);
}

function drawStageLabels(ctx, pots) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = COLORS.hint;
  for (const pot of pots) ctx.fillText(`stage ${pot.stage}`, pot.centerX, FLOOR_Y + 8);
}

function drawLastAction(ctx, state) {
  const last = state.feedback.lastAction;
  if (!last) return;
  const age = state.animTime - last.at;
  ctx.globalAlpha = Math.max(0.35, 1 - age); // bright when fresh, then settles
  centeredText(ctx, `Last action: ${last.label}`, 66, { size: 16, color: COLORS.warn });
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
/** Outline every sprite's collision box (getBounds). */
export function drawSpriteBounds(ctx, sprites) {
  ctx.save();
  ctx.strokeStyle = '#ff4fd8';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  for (const sprite of sprites) {
    const b = sprite.getBounds();
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
  }
  ctx.restore();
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

function fpsColor(fps) {
  if (fps >= 55) return COLORS.good;
  if (fps >= 30) return COLORS.warn;
  return COLORS.bad;
}
