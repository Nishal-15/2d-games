/**
 * game.js — entry point.
 * Owns the canvas, wires loop + input, and routes update/render by GameState.current.
 */
import { WIDTH, HEIGHT, KEYS } from './config.js';
import { createLoop } from './loop.js';
import { bindKeys } from './input.js';
import { STATES, GameState, setState, resetRun, loadLevel, isFinalLevel } from './state.js';
import * as ui from './ui.js';

// ---------- Canvas setup ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// ---------- Update ----------
/** Advance the simulation by `dt` seconds. Never draws. */
function update(dt) {
  GameState.stateTime += dt;
  if (GameState.current !== STATES.PAUSED) GameState.animTime += dt;

  switch (GameState.current) {
    case STATES.PLAYING:
      updatePlaying(dt);
      break;
    case STATES.MENU:
    case STATES.TUTORIAL_INTRO:
    case STATES.PAUSED:
    case STATES.LEVEL_COMPLETE:
    case STATES.WIN:
    case STATES.LOSE:
      break; // static screens: they wait for input
  }
}

function updatePlaying(dt) {
  GameState.timer = Math.max(0, GameState.timer - dt);
}

// ---------- Render ----------
/** Draw the current state. Never mutates game state. */
function render() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  switch (GameState.current) {
    case STATES.MENU:
      ui.drawMenu(ctx, GameState);
      break;
    case STATES.TUTORIAL_INTRO:
      ui.drawTutorialIntro(ctx, GameState);
      break;
    case STATES.PLAYING:
      ui.drawPlaying(ctx, GameState);
      break;
    case STATES.PAUSED:
      ui.drawPlaying(ctx, GameState); // frozen game underneath
      ui.drawPauseOverlay(ctx);
      break;
    case STATES.LEVEL_COMPLETE:
      ui.drawLevelComplete(ctx, GameState);
      break;
    case STATES.WIN:
      ui.drawWin(ctx, GameState);
      break;
    case STATES.LOSE:
      ui.drawLose(ctx, GameState);
      break;
  }

  if (GameState.debug.show) ui.drawDebugPanel(ctx, GameState, loop.fps);
}

const loop = createLoop({ update, render });

// ---------- Flow actions ----------
/** Enter / Space: advance from whichever screen is showing. */
function confirm() {
  switch (GameState.current) {
    case STATES.MENU:
      resetRun();
      setState(STATES.TUTORIAL_INTRO);
      break;
    case STATES.TUTORIAL_INTRO:
      setState(STATES.PLAYING);
      break;
    case STATES.LEVEL_COMPLETE:
      loadLevel(GameState.level + 1);
      setState(STATES.PLAYING);
      break;
    case STATES.WIN:
    case STATES.LOSE:
      setState(STATES.MENU);
      break;
  }
}

function togglePause() {
  if (GameState.current === STATES.PLAYING) setState(STATES.PAUSED);
  else if (GameState.current === STATES.PAUSED) setState(STATES.PLAYING);
}

function completeLevel() {
  if (GameState.current !== STATES.PLAYING) return;
  setState(isFinalLevel() ? STATES.WIN : STATES.LEVEL_COMPLETE);
}

function loseLevel() {
  if (GameState.current !== STATES.PLAYING) return;
  setState(STATES.LOSE);
}

// ---------- Controls ----------
bindKeys(KEYS.confirm, confirm);
bindKeys(KEYS.pause, togglePause);
bindKeys(KEYS.toggleDebug, () => {
  GameState.debug.show = !GameState.debug.show;
});
bindKeys(KEYS.debugCompleteLevel, completeLevel);
bindKeys(KEYS.debugLose, loseLevel);

// Auto-pause when the tab is hidden so the player doesn't lose time.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && GameState.current === STATES.PLAYING) setState(STATES.PAUSED);
});

loop.start();
