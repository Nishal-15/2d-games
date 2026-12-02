/**
 * display.js — fit the canvas to the window and keep it sharp on high-DPI screens.
 *
 * The game always draws in fixed logical coordinates (WIDTH × HEIGHT = 960 × 540).
 * This module:
 *   1. sizes the canvas on the page to the largest 16:9 box that fits the window
 *      (letterboxed, aspect ratio preserved), and
 *   2. gives the canvas a backing store of (CSS size × devicePixelRatio) pixels,
 *      then scales the context so 1 logical unit maps onto that many device pixels.
 * Result: crisp lines and text at any window size and on Retina / 4K screens.
 */
import { WIDTH, HEIGHT } from './config.js';

const PAGE_MARGIN = 16; // px of breathing room around the canvas
const MAX_PIXEL_RATIO = 3; // cap: beyond this the extra pixels cost speed for no visible gain

let canvasEl = null;
let renderScale = 1; // device pixels per logical unit

/** Size the canvas now and whenever the window or pixel ratio changes. */
export function initDisplay(canvas) {
  canvasEl = canvas;
  resize();
  window.addEventListener('resize', resize);
  watchPixelRatio();
}

/** Device pixels per logical unit (offscreen layers use this to stay crisp). */
export function getRenderScale() {
  return renderScale;
}

/** Call at the start of every frame: maps logical coordinates onto the backing store. */
export function beginFrame(ctx) {
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
}

function resize() {
  const availableW = Math.max(1, window.innerWidth - PAGE_MARGIN * 2);
  const availableH = Math.max(1, window.innerHeight - PAGE_MARGIN * 2);
  const cssScale = Math.min(availableW / WIDTH, availableH / HEIGHT);
  const cssW = Math.floor(WIDTH * cssScale);
  const cssH = Math.floor(HEIGHT * cssScale);

  const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  canvasEl.style.width = `${cssW}px`;
  canvasEl.style.height = `${cssH}px`;
  canvasEl.width = Math.round(cssW * pixelRatio);
  canvasEl.height = Math.round(cssH * pixelRatio);
  renderScale = canvasEl.width / WIDTH;
}

/** devicePixelRatio changes when the window moves between monitors or the page zooms. */
function watchPixelRatio() {
  if (!window.matchMedia) return;
  const query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  const onChange = () => {
    resize();
    watchPixelRatio(); // the query is ratio-specific, so re-arm it for the new ratio
  };
  query.addEventListener?.('change', onChange, { once: true });
}
