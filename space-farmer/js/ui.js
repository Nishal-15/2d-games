/**
 * ui.js — all drawing of screens and HUD.
 * Phase 1: placeholder title screen only.
 */
import { WIDTH, HEIGHT } from './config.js';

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
    // Gentle twinkle: alpha oscillates per star.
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
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('Space Farmer', WIDTH / 2, HEIGHT / 2 - 20);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#8f9bd6';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Grow plants under limited light and water', WIDTH / 2, HEIGHT / 2 + 36);
}
