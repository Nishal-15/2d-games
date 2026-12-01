/**
 * ui.js — all drawing of screens, overlays and debug info.
 * Pure drawing: reads GameState, never changes it.
 */
import { WIDTH, HEIGHT, TOTAL_LEVELS } from './config.js';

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
    lines: ['Grow plants under limited light and water', '', 'Press Enter to start'],
    footer: 'Enter: start   ·   F: debug',
  });
}

export function drawTutorialIntro(ctx, state) {
  messageScreen(ctx, state, {
    title: 'Level 1 — Tutorial',
    titleColor: COLORS.title,
    glow: COLORS.glow,
    lines: ['Your greenhouse pod has limited water and light.', 'Learn to share them so every plant matures.'],
    footer: 'Enter: begin',
  });
}

/** Placeholder play screen until gameplay arrives. */
export function drawPlaying(ctx, state) {
  drawStarfield(ctx, state.animTime);
  centeredText(ctx, `Level ${state.level} of ${TOTAL_LEVELS}`, HEIGHT / 2 - 20, { size: 32, bold: true });
  centeredText(ctx, 'Gameplay coming in a later phase', HEIGHT / 2 + 20, { color: COLORS.subtle });
  hint(ctx, 'P / Esc: pause   ·   F: debug   ·   1: complete level   ·   2: lose');
}

export function drawPauseOverlay(ctx) {
  ctx.fillStyle = 'rgba(5, 6, 15, 0.7)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  centeredText(ctx, 'PAUSED', HEIGHT / 2 - 12, { size: 44, bold: true });
  centeredText(ctx, 'Press P or Esc to resume', HEIGHT / 2 + 30, { size: 16, color: COLORS.subtle });
}

export function drawLevelComplete(ctx, state) {
  messageScreen(ctx, state, {
    title: `Level ${state.level} Complete`,
    titleColor: COLORS.good,
    glow: COLORS.good,
    lines: [`Score: ${state.score}`],
    footer: 'Enter: next level',
  });
}

export function drawWin(ctx, state) {
  messageScreen(ctx, state, {
    title: 'Harvest Complete!',
    titleColor: COLORS.good,
    glow: COLORS.good,
    lines: [`Final score: ${state.score}`],
    footer: 'Enter: main menu',
  });
}

export function drawLose(ctx, state) {
  messageScreen(ctx, state, {
    title: 'Crop Failed',
    titleColor: COLORS.bad,
    glow: COLORS.bad,
    lines: [`Level ${state.level}   ·   Score: ${state.score}`],
    footer: 'Enter: main menu',
  });
}

// ---------- Debug ----------
/** FPS + live GameState inspector, top-left. */
export function drawDebugPanel(ctx, state, fps) {
  const rows = [
    `FPS    ${fps}`,
    `state  ${state.current}`,
    `level  ${state.level}`,
    `score  ${state.score}`,
    `timer  ${state.timer.toFixed(1)}`,
    `water  ${state.water}`,
    `light  ${state.light}`,
  ];
  const lineHeight = 18;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.fillRect(8, 8, 210, rows.length * lineHeight + 12);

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
