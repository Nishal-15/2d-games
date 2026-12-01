/**
 * game.js — entry point.
 * Owns the canvas, the central game-state object and the main loop.
 * Other modules receive `state` and never keep their own copies of it.
 */
import { WIDTH, HEIGHT } from './config.js';
import { drawTitle } from './ui.js';

// ---------- Canvas setup ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// ---------- Central game state ----------
// Single source of truth. Later phases add level, score, timer and resources here.
export const state = {
  scene: 'title', // 'title' for now; later: 'playing', 'won', 'lost'
  time: 0,        // seconds since start, drives simple animations
};

// ---------- Main loop ----------
let lastTimestamp = 0;

function update(dt) {
  state.time += dt;
}

function render() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  if (state.scene === 'title') {
    drawTitle(ctx, state);
  }
}

function frame(timestamp) {
  // Clamp dt so a backgrounded tab does not produce a huge jump on return.
  const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.1);
  lastTimestamp = timestamp;

  update(dt);
  render();
  requestAnimationFrame(frame);
}

requestAnimationFrame((timestamp) => {
  lastTimestamp = timestamp;
  requestAnimationFrame(frame);
});
