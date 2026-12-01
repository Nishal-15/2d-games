/**
 * game.js — entry point.
 * Owns the canvas, runs the loop, polls input once per frame and
 * routes update/render by GameState.current.
 */
import { WIDTH, HEIGHT } from './config.js';
import { createLoop } from './loop.js';
import * as input from './input.js';
import { STATES, GameState, setState, resetRun, loadLevel, isFinalLevel, getDrawList } from './state.js';
import { loadAssets } from './assets.js';
import * as ui from './ui.js';

// ---------- Canvas setup ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
input.initInput(canvas);
loadAssets(); // non-blocking: sprites draw procedurally until (and unless) images arrive

// ---------- Update ----------
/** Advance the simulation by `dt` seconds. Never draws. */
function update(dt) {
  GameState.stateTime += dt;
  if (GameState.current !== STATES.PAUSED) GameState.animTime += dt;

  handleGlobalInput();

  switch (GameState.current) {
    case STATES.MENU:
    case STATES.TUTORIAL_INTRO:
    case STATES.LEVEL_COMPLETE:
    case STATES.WIN:
    case STATES.LOSE:
      if (confirmPressed()) advanceScreen();
      break;
    case STATES.PLAYING:
      updatePlaying(dt);
      break;
    case STATES.PAUSED:
      break;
  }

  input.endFrame(); // "just pressed" edges last exactly one update
}

/** Keys that work on every screen. */
function handleGlobalInput() {
  if (input.wasPressed('toggleDebug')) GameState.debug.show = !GameState.debug.show;
  if (input.wasPressed('pause')) togglePause();
  if (input.wasPressed('restart')) restart();
}

/** Enter, Space or a click moves past a message screen. */
function confirmPressed() {
  return input.wasPressed('confirm') || input.wasPressed('useTool') || input.pointer.pressed;
}

function updatePlaying(dt) {
  GameState.timer = Math.max(0, GameState.timer - dt);
  for (const sprite of getDrawList()) sprite.update(dt);

  // Placeholder hooks: real player/plant behaviour arrives in later phases.
  if (input.wasPressed('interact')) recordAction('Interact (E)');
  if (input.wasPressed('useTool')) recordAction('Use tool (Space)');
  if (input.pointer.pressed) {
    GameState.feedback.click = { x: input.pointer.x, y: input.pointer.y, at: GameState.animTime };
    recordAction(`Click (${Math.round(input.pointer.x)}, ${Math.round(input.pointer.y)})`);
  }

  if (input.wasPressed('debugCompleteLevel')) completeLevel();
  else if (input.wasPressed('debugLose')) loseLevel();
}

function recordAction(label) {
  GameState.feedback.lastAction = { label, at: GameState.animTime };
}

// ---------- Render ----------
/** Draw the current state. Never mutates game state. */
function render() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  const inputView = input.snapshot();
  const sprites = getDrawList();
  const inWorld = GameState.current === STATES.PLAYING || GameState.current === STATES.PAUSED;

  switch (GameState.current) {
    case STATES.MENU:
      ui.drawMenu(ctx, GameState);
      break;
    case STATES.TUTORIAL_INTRO:
      ui.drawTutorialIntro(ctx, GameState);
      break;
    case STATES.PLAYING:
      ui.drawPlaying(ctx, GameState, inputView, sprites);
      break;
    case STATES.PAUSED:
      ui.drawPlaying(ctx, GameState, inputView, sprites); // frozen game underneath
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

  if (GameState.debug.show) {
    if (inWorld) ui.drawSpriteBounds(ctx, sprites);
    ui.drawDebugPanel(ctx, GameState, loop.fps, inputView);
  }
}

const loop = createLoop({ update, render });

// ---------- Flow actions ----------
/** Move on from whichever message screen is showing. */
function advanceScreen() {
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

/** R: replay the current level, or start a fresh run after winning. */
function restart() {
  switch (GameState.current) {
    case STATES.PLAYING:
    case STATES.PAUSED:
    case STATES.LOSE:
      loadLevel(GameState.level);
      setState(STATES.PLAYING);
      break;
    case STATES.WIN:
      resetRun();
      setState(STATES.TUTORIAL_INTRO);
      break;
  }
}

function completeLevel() {
  setState(isFinalLevel() ? STATES.WIN : STATES.LEVEL_COMPLETE);
}

function loseLevel() {
  setState(STATES.LOSE);
}

// Auto-pause when the tab is hidden so the player doesn't lose time.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && GameState.current === STATES.PLAYING) setState(STATES.PAUSED);
});

loop.start();
