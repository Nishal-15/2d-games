/**
 * ui.js — all drawing of screens, overlays and HUD.
 * Pure drawing: reads state, never changes it.
 */
import { WIDTH, HEIGHT } from './config.js';

const FONT = 'system-ui, sans-serif';

// Star positions are generated once so they don't flicker between frames.
const STAR_COUNT = 90;
const stars = Array.from({ length: STAR_COUNT }, () => ({
  x: Math.random() * WIDTH,
  y: Math.random() * HEIGHT,
  size: Math.random() * 1.5 + 0.5,
  phase: Math.random() * Math.PI * 2,
}));

function drawStarfield(ctx, time) {
  ctx.fillStyle = '#0a0c1f';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (const star of stars) {
    // Gentle twinkle: alpha oscillates per star. Freezes while paused (time stops).
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 2 + star.phase);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

/** Placeholder title screen. */
export function drawTitle(ctx, state) {
  drawStarfield(ctx, state.time);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Title with a soft green glow (farm + sci-fi).
  ctx.shadowColor = '#5dffa0';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#c8ffd9';
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillText('Space Farmer', WIDTH / 2, HEIGHT / 2 - 20);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#8f9bd6';
  ctx.font = `18px ${FONT}`;
  ctx.fillText('Grow plants under limited light and water', WIDTH / 2, HEIGHT / 2 + 36);

  ctx.fillStyle = '#5a6499';
  ctx.font = `14px ${FONT}`;
  ctx.fillText('P / Esc: pause   ·   F: FPS counter', WIDTH / 2, HEIGHT - 30);
}

/** Dimmed full-screen overlay shown while paused. */
export function drawPauseOverlay(ctx) {
  ctx.fillStyle = 'rgba(5, 6, 15, 0.65)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText('PAUSED', WIDTH / 2, HEIGHT / 2 - 12);

  ctx.fillStyle = '#8f9bd6';
  ctx.font = `16px ${FONT}`;
  ctx.fillText('Press P or Esc to resume', WIDTH / 2, HEIGHT / 2 + 30);
}

/** Small debug readout in the top-left corner. */
export function drawFpsCounter(ctx, fps) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(8, 8, 76, 24);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fps >= 55 ? '#5dffa0' : fps >= 30 ? '#ffd35d' : '#ff6b6b';
  ctx.font = `bold 13px ui-monospace, Consolas, monospace`;
  ctx.fillText(`FPS ${fps}`, 16, 20);
}
