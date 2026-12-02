/**
 * input.js — keyboard + pointer (mouse/touch) manager.
 *
 * DOM events only record raw facts. The game polls once per frame:
 *   isDown(action)       held right now
 *   wasPressed(action)   went down since the last frame (once per press, ignores auto-repeat)
 *   wasReleased(action)  went up since the last frame
 *   getMoveVector()      normalized {x, y} from WASD / arrows
 *   pointer              mouse position in logical game coordinates (960×540), button state and click edges
 * endFrame() must run once after each update so "just pressed" lasts exactly one frame.
 * Presses between two processed frames (FPS cap) are kept, not lost.
 */
import { ACTIONS, WIDTH, HEIGHT } from './config.js';

// ---------- Keyboard state (KeyboardEvent.code values) ----------
const held = new Set();
const pressed = new Set();
const released = new Set();

// Only keys the game uses are captured; everything else behaves normally in the browser.
const BOUND_CODES = new Set(Object.values(ACTIONS).flat());

// ---------- Pointer state (canvas pixel coordinates) ----------
/** Read-only for the rest of the game. */
export const pointer = {
  x: 0,
  y: 0,
  over: false,     // pointer is inside the canvas
  down: false,     // primary button held
  pressed: false,  // primary button went down this frame (a click)
  released: false, // primary button went up this frame
};

let canvasEl = null;

/** Attach all listeners. Call once with the game canvas. */
export function initInput(canvas) {
  canvasEl = canvas;

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', releaseEverything); // avoid "stuck" keys after alt-tab

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', () => { pointer.over = false; });
  window.addEventListener('pointerup', onPointerUp); // catch releases outside the canvas
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

// ---------- Queries ----------
function codesFor(action) {
  const codes = ACTIONS[action];
  if (!codes) throw new Error(`[input] Unknown action "${action}"`);
  return codes;
}

export function isDown(action) {
  return codesFor(action).some((code) => held.has(code));
}

export function wasPressed(action) {
  return codesFor(action).some((code) => pressed.has(code));
}

export function wasReleased(action) {
  return codesFor(action).some((code) => released.has(code));
}

/** Movement direction; diagonals are normalized so they aren't faster. */
export function getMoveVector() {
  const x = Number(isDown('moveRight')) - Number(isDown('moveLeft'));
  const y = Number(isDown('moveDown')) - Number(isDown('moveUp'));
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

/** Plain-data copy of the current input, for drawing and debugging. */
export function snapshot() {
  const actions = {};
  for (const action of Object.keys(ACTIONS)) actions[action] = isDown(action);
  return {
    actions,
    move: getMoveVector(),
    heldCodes: [...held],
    pointer: { ...pointer },
  };
}

/** Clear one-frame edges. Call at the end of every update. */
export function endFrame() {
  pressed.clear();
  released.clear();
  pointer.pressed = false;
  pointer.released = false;
}

// ---------- Event handlers ----------
function onKeyDown(event) {
  // Leave browser shortcuts (Ctrl+R, Cmd+P, …) alone.
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (!BOUND_CODES.has(event.code)) return;

  event.preventDefault(); // stop Space/arrows from scrolling the page
  if (!event.repeat && !held.has(event.code)) pressed.add(event.code);
  held.add(event.code);
}

function onKeyUp(event) {
  if (!held.has(event.code)) return;
  held.delete(event.code);
  released.add(event.code);
}

function releaseEverything() {
  for (const code of held) released.add(code);
  held.clear();
  if (pointer.down) pointer.released = true;
  pointer.down = false;
}

function onPointerDown(event) {
  if (event.button !== 0) return; // primary button / touch only
  updatePointerPosition(event);
  pointer.down = true;
  pointer.pressed = true;
}

function onPointerMove(event) {
  updatePointerPosition(event);
}

function onPointerUp(event) {
  if (event.button !== 0 || !pointer.down) return;
  pointer.down = false;
  pointer.released = true;
}

/** Convert page coordinates to canvas pixels (the canvas may be CSS-scaled). */
function updatePointerPosition(event) {
  // Map page pixels onto the game's fixed logical coordinates (not the backing store,
  // which is larger on high-DPI screens — see display.js).
  const rect = canvasEl.getBoundingClientRect();
  const scaleX = WIDTH / canvasEl.clientWidth;
  const scaleY = HEIGHT / canvasEl.clientHeight;
  pointer.x = (event.clientX - rect.left - canvasEl.clientLeft) * scaleX;
  pointer.y = (event.clientY - rect.top - canvasEl.clientTop) * scaleY;
  pointer.over = true;
}
