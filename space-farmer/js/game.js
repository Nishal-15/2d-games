/**
 * game.js — entry point.
 * Owns the canvas, the central game-state object and wires the loop + input.
 * Other modules receive `state` and never keep their own copies of it.
 */
import { WIDTH, HEIGHT, KEYS } from './config.js';
import { createLoop } from './loop.js';
import { bindKeys } from './input.js';
import { drawTitle, drawPauseOverlay, drawFpsCounter } from './ui.js';

// ---------- Canvas setup ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// ---------- Central game state ----------
// Single source of truth. Later phases add level, score, timer and resources here.
export const state = {
  scene: 'title', // 'title' for now; later: 'playing', 'won', 'lost'
  time: 0,        // seconds of unpaused game time, drives animations
  paused: false,
  debug: {
    showFps: false,
  },
};

// ---------- Update / render ----------
/** Advance the simulation by `dt` seconds. Never draws. */
function update(dt) {
  if (state.paused) return;
  state.time += dt;
}

/** Draw the current state. Never mutates game state. */
function render() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  if (state.scene === 'title') drawTitle(ctx, state);
  if (state.paused) drawPauseOverlay(ctx);
  if (state.debug.showFps) drawFpsCounter(ctx, loop.fps);
}

const loop = createLoop({ update, render });

// ---------- Controls ----------
function togglePause() {
  state.paused = !state.paused;
}

bindKeys(KEYS.pause, togglePause);
bindKeys(KEYS.toggleFps, () => {
  state.debug.showFps = !state.debug.showFps;
});

// Auto-pause when the tab is hidden so the player doesn't lose time.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) state.paused = true;
});

loop.start();
