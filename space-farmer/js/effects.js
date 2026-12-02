/**
 * effects.js — screen shake and screen-to-screen transitions.
 * Visual only: never changes gameplay values. Offsets are computed in update()
 * so render() stays a pure read of state.
 */
import { CONFIG } from './config.js';
import { STATES } from './state.js';

// ---------- Screen shake ----------
/**
 * Start (or strengthen) a shake. Overlapping shakes keep the strongest.
 * @param {number} magnitude  max offset in px
 * @param {number} duration   seconds
 */
export function addShake(state, magnitude, duration) {
  if (!CONFIG.effects.screenShake) return;
  const shake = state.shake;
  const remaining = shake.duration > 0 ? shake.magnitude * (shake.time / shake.duration) : 0;
  if (magnitude >= remaining) {
    shake.magnitude = magnitude;
    shake.duration = duration;
    shake.time = duration;
  }
}

/** Decay the shake and pick this frame's offset (fades out linearly). */
export function updateShake(state, dt) {
  const shake = state.shake;
  shake.time = Math.max(0, shake.time - dt);
  if (shake.time <= 0) {
    shake.offsetX = 0;
    shake.offsetY = 0;
    return;
  }
  const strength = shake.magnitude * (shake.time / shake.duration);
  shake.offsetX = (Math.random() * 2 - 1) * strength;
  shake.offsetY = (Math.random() * 2 - 1) * strength;
}

export function createShake() {
  return { magnitude: 0, duration: 0, time: 0, offsetX: 0, offsetY: 0 };
}

// ---------- Vignette ----------
let vignetteLayer = null;

/**
 * Darkened edges that frame the scene and pull the eye to the middle.
 * Painted once to an offscreen canvas, then stamped each frame (cheap).
 */
export function drawVignette(ctx, width, height) {
  if (!CONFIG.effects.vignette) return;
  if (!vignetteLayer) vignetteLayer = paintVignette(width, height);
  ctx.drawImage(vignetteLayer, 0, 0);
}

function paintVignette(width, height) {
  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  const g = layer.getContext('2d');
  const cx = width / 2;
  const cy = height * 0.55;
  const gradient = g.createRadialGradient(cx, cy, height * 0.35, cx, cy, Math.hypot(cx, cy) * 1.05);
  gradient.addColorStop(0, 'rgba(4, 5, 13, 0)');
  gradient.addColorStop(0.6, 'rgba(4, 5, 13, 0.25)');
  gradient.addColorStop(1, `rgba(4, 5, 13, ${CONFIG.effects.vignetteStrength})`);
  g.fillStyle = gradient;
  g.fillRect(0, 0, width, height);
  return layer;
}

// ---------- Transitions ----------
const FADE_TIME = 0.35;   // seconds for a screen to fade in
const RESTART_FADE = 0.2; // quicker blink when a level restarts

/** Pause / resume happen instantly; every other screen change fades in. */
function fadeDuration(state) {
  if (state.current === STATES.PAUSED || state.previous === STATES.PAUSED) return 0;
  if (state.current === STATES.PLAYING && state.previous === STATES.PLAYING) return RESTART_FADE;
  return FADE_TIME;
}

/** Black overlay that fades out after each screen change (ease-out). */
export function drawTransition(ctx, state, width, height) {
  const duration = fadeDuration(state);
  if (duration <= 0 || state.stateTime >= duration) return;
  const progress = state.stateTime / duration;
  const alpha = 1 - (1 - (1 - progress) ** 3); // ease-out: quick reveal, gentle finish
  ctx.save();
  ctx.fillStyle = `rgba(5, 6, 15, ${alpha})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
