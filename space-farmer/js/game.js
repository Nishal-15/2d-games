/**
 * game.js — entry point.
 * Owns the canvas, runs the loop, polls input once per frame and
 * routes update/render by GameState.current.
 */
import { WIDTH, HEIGHT, RESOURCE_RULES, PLANT_RULES, CONFIG } from './config.js';
import { THEME } from './theme.js';
import { drawHUD, getHudButtons } from './hud.js';
import { evaluateOutcome } from './outcome.js';
import { getResultButtons, drawResultScreen } from './results.js';
import { getMenuButtons, drawTitleMenu, drawInstructions, drawLevelIntro } from './menus.js';
import { buttonAt } from './buttons.js';
import { STAT_MAX } from './plant.js';
import { createLoop } from './loop.js';
import * as input from './input.js';
import {
  STATES, GameState, setState, getDrawList, getObstacles, refreshScore, finishLevelScore,
} from './state.js';
import { resetRun, loadLevel, isFinalLevel } from './levels.js';
import { updateTutorial } from './tutorial.js';
import { scoreStage, scoreWilt, scoreWaste, scoreDebrisCatch } from './scoring.js';
import { spawnPopup, updatePopups, formatPoints, POPUP_COLORS } from './popups.js';
import { findNearestPot, playerNearSprite, distanceToSprite } from './collision.js';
import { updateEnvironment, modifiersFor, isSwitchOn, canTurnOn } from './environment.js';
import { SWITCH_TYPES } from './switches.js';
import { updateGrowth } from './growth.js';
import { spawnPour, spawnSparks, spawnGrowthBurst, updateParticles } from './particles.js';
import { initAudio, playSound, toggleMute } from './audio.js';
import { addShake, updateShake, drawTransition, drawVignette } from './effects.js';
import { handleDevInput, applyDevToggles, drawDevPanel, timerStep } from './devtools.js';
import { initDisplay, beginFrame } from './display.js';
import { updateDebris } from './debris.js';
import {
  useCanister, canUseLight, fillCanister, isCanisterFull, isSupplyEmpty, updateResources, fillRatio,
} from './resources.js';
import { loadAssets } from './assets.js';
import * as ui from './ui.js';

// ---------- Canvas setup ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
initDisplay(canvas); // fit the window, sharp on high-DPI screens
input.initInput(canvas);
initAudio(); // sound unlocks on the first key press / click (browser autoplay rules)
loadAssets(); // non-blocking: sprites draw procedurally until (and unless) images arrive

// ---------- Update ----------
/** Advance the simulation by `dt` seconds. Never draws. */
function update(dt) {
  GameState.stateTime += dt;
  if (GameState.current !== STATES.PAUSED) GameState.animTime += dt;

  // One state change per input frame: if a global key (restart, pause, a dev cheat)
  // changed the state, this frame's remaining input must not also act on the new
  // screen or level (e.g. R+E restarting AND pouring, or a cheat-win AND skipping
  // the result screen).
  const transitionsBefore = GameState.transitions;
  handleGlobalInput();
  if (GameState.transitions !== transitionsBefore) {
    input.endFrame();
    return;
  }

  switch (GameState.current) {
    case STATES.MENU:
    case STATES.INSTRUCTIONS:
    case STATES.TUTORIAL_INTRO:
      handleMenuInput();
      break;
    case STATES.LEVEL_COMPLETE:
    case STATES.WIN:
    case STATES.LOSE:
      handleResultInput();
      break;
    case STATES.PLAYING:
      updatePlaying(dt);
      break;
    case STATES.PAUSED:
      handleHudClick();
      break;
  }

  if (GameState.current !== STATES.PAUSED) updateShake(GameState, dt);
  input.endFrame(); // "just pressed" edges last exactly one update
}

// ---------- Menus (title, instructions, level briefing) ----------
/**
 * Mouse: hover selects, click activates. Keyboard: W/S/A/D or arrows move the
 * selection, Enter activates it; I opens Instructions; Esc goes back.
 */
function handleMenuInput() {
  const buttons = getMenuButtons(GameState);
  if (buttons.length === 0) return;

  const hovered = input.pointer.over ? buttonAt(buttons, input.pointer.x, input.pointer.y) : null;
  if (hovered) GameState.menuIndex = buttons.indexOf(hovered);

  const step = Number(input.wasPressed('moveDown') || input.wasPressed('moveRight'))
    - Number(input.wasPressed('moveUp') || input.wasPressed('moveLeft'));
  if (step !== 0) GameState.menuIndex = (GameState.menuIndex + step + buttons.length) % buttons.length;

  let chosen = null;
  if (input.pointer.pressed && hovered) chosen = hovered;
  else if (input.wasPressed('confirm')) chosen = buttons[GameState.menuIndex];
  else if (input.wasPressed('instructions') && GameState.current === STATES.MENU) chosen = buttons.find((b) => b.action === 'instructions');
  else if (input.wasPressed('menu') && GameState.current !== STATES.MENU) chosen = buttons.find((b) => b.action === 'back' || b.action === 'menu');
  if (chosen) {
    playSound('click');
    runMenuAction(chosen.action);
  }
}

function runMenuAction(action) {
  switch (action) {
    case 'start':
      resetRun();
      setState(STATES.TUTORIAL_INTRO);
      break;
    case 'instructions':
      setState(STATES.INSTRUCTIONS);
      break;
    case 'back':
    case 'menu':
      setState(STATES.MENU);
      break;
    case 'begin':
      setState(STATES.PLAYING);
      break;
  }
}

/**
 * Clicks on the HUD buttons (Restart). Returns true if a click was used,
 * so it isn't also treated as a lamp-aim click.
 */
function handleHudClick() {
  if (!input.pointer.pressed) return false;
  const button = buttonAt(getHudButtons(), input.pointer.x, input.pointer.y);
  if (!button) return false;
  playSound('click');
  if (button.action === 'restart') restartLevel();
  else if (button.action === 'mute') toggleSound();
  return true;
}

/** Keys that work on every screen (result screens handle R themselves, via their buttons). */
function handleGlobalInput() {
  if (input.wasPressed('toggleDebug')) GameState.debug.show = !GameState.debug.show;
  if (input.wasPressed('toggleHitboxes')) GameState.debug.showHitboxes = !GameState.debug.showHitboxes;
  if (input.wasPressed('mute')) toggleSound();
  handleDevInput(GameState, input, DEV_API);
  if (input.wasPressed('pause')) togglePause();
  if (input.wasPressed('restart') && (GameState.current === STATES.PLAYING || GameState.current === STATES.PAUSED)) {
    restartLevel();
  }
}

// ---------- Result screens ----------
/** Keyboard shortcut for each result button action. */
const RESULT_KEYS = {
  next: ['confirm'],
  'play-again': ['confirm'],
  restart: ['restart'],
  menu: ['menu'],
};

/** Click a button, or press its key. On LOSE, Enter also restarts (it's the primary button). */
function handleResultInput() {
  const buttons = getResultButtons(GameState);
  if (input.pointer.pressed) {
    const clicked = buttonAt(buttons, input.pointer.x, input.pointer.y);
    if (clicked) {
      playSound('click');
      runResultAction(clicked.action);
    }
    return;
  }
  for (const button of buttons) {
    const keys = button.primary ? [...RESULT_KEYS[button.action], 'confirm'] : RESULT_KEYS[button.action];
    if (keys.some((action) => input.wasPressed(action))) {
      playSound('click');
      runResultAction(button.action);
      return;
    }
  }
}

function runResultAction(action) {
  switch (action) {
    case 'next':
      loadLevel(GameState.level + 1);
      setState(STATES.TUTORIAL_INTRO); // briefing for the next level first
      break;
    case 'restart':
      // Replaying a level you already cleared hands its banked points back first.
      if (GameState.current !== STATES.LOSE) unbankLastLevel();
      loadLevel(GameState.level);
      setState(STATES.PLAYING);
      break;
    case 'play-again':
      resetRun();
      setState(STATES.TUTORIAL_INTRO);
      break;
    case 'menu':
      setState(STATES.MENU);
      break;
  }
}

function unbankLastLevel() {
  const last = GameState.levelResults.pop();
  if (last) GameState.bankedScore -= last.total;
}

function updatePlaying(dt) {
  tickTimer(dt);

  if (handleHudClick()) return; // Restart clicked: the level was rebuilt, skip this frame

  const { player, pots, tank, lamp } = GameState.entities;
  player.update(dt, readPlayerControls(), getObstacles());
  aimLamp(dt, lamp);
  for (const sprite of getDrawList()) {
    if (sprite !== player) sprite.update(dt);
  }
  resolveFocus(player, pots, tank);

  applyResourceRules(dt, lamp);
  announceEnvironmentEvents(updateEnvironment(dt, GameState));
  handleResourceActions(dt, lamp);
  syncResourceVisuals(player, tank);
  announceGrowthEvents(updateGrowth(dt, pots, lamp, (pot) => modifiersFor(pot, GameState), GameState.growthRules));
  resolveDebrisEvents(updateDebris(dt, GameState.timerMax - GameState.timer, GameState));
  updateParticles(GameState.particles, dt);
  updatePopups(GameState.popups, dt);

  const finishedStep = updateTutorial(GameState);
  if (finishedStep) {
    playSound('pickup');
    recordAction(`✓ ${finishedStep.title}`);
  }

  applyDevToggles(GameState);
  const outcome = evaluateOutcome(GameState);
  if (outcome) endLevel(outcome);
}

// ---------- Dev panel ----------
/** Game actions the cheat panel may call (see devtools.js). */
const DEV_API = {
  inLevel: () => [STATES.PLAYING, STATES.PAUSED, STATES.TUTORIAL_INTRO].includes(GameState.current),
  log: (message) => recordAction(message),
  completeLevel: () => {
    if (GameState.current === STATES.PLAYING) endLevel({ won: true, reason: 'DEV: level completed by cheat' });
  },
  failLevel: () => {
    if (GameState.current === STATES.PLAYING) endLevel({ won: false, reason: 'DEV: level failed by cheat' });
  },
  /** Jump straight into the next level (no score banked); on the final level, win. */
  skipLevel: () => {
    if (isFinalLevel()) {
      if (GameState.current === STATES.PLAYING) endLevel({ won: true, reason: 'DEV: final level skipped' });
      return;
    }
    loadLevel(GameState.level + 1);
    GameState.levelScore.cheated = true;
    setState(STATES.PLAYING);
  },
};

/**
 * What E will act on: the tank first, otherwise whichever of the nearest
 * switch and nearest pot is closer (so only one prompt shows at a time).
 */
function resolveFocus(player, pots, tank) {
  GameState.nearTank = playerNearSprite(player, tank);
  const pot = findNearestPot(player, pots);
  const sw = findNearestPot(player, GameState.switches); // same reach test works for any sprite
  if (pot && sw) {
    const potCloser = distanceToSprite(player, pot) <= distanceToSprite(player, sw);
    GameState.nearbyPot = potCloser ? pot : null;
    GameState.nearbySwitch = potCloser ? null : sw;
  } else {
    GameState.nearbyPot = pot;
    GameState.nearbySwitch = sw;
  }
}

// ---------- Win / lose ----------
/**
 * Finish the level with an outcome from outcome.js (or a debug key).
 * A win banks the score (end bonuses + breakdown) and shows LEVEL_COMPLETE, or WIN
 * after the final level; a loss shows LOSE with the reason.
 */
function endLevel(outcome) {
  GameState.outcome = outcome;
  GameState.fillingCanister = false;
  if (outcome.won) {
    finishLevelScore();
    setState(isFinalLevel() ? STATES.WIN : STATES.LEVEL_COMPLETE);
    playSound('win');
  } else {
    setState(STATES.LOSE);
    playSound('lose');
    shake('lose');
  }
}

// ---------- Space debris ----------
const SPARK_COLORS = { caught: THEME.warn, hit: THEME.alert };

/**
 * Catch: +points, knockback in the debris' direction, some canister water spills.
 * Hit: the plant loses hydration and some growth.
 */
function resolveDebrisEvents(events) {
  const rules = CONFIG.debris;
  const { player } = GameState.entities;

  for (const event of events) {
    const { piece } = event;
    switch (event.type) {
      case 'warning':
        playSound('warning');
        recordAction(`⚠ Debris incoming → slot ${event.target.slotIndex + 1}: intercept it!`);
        break;

      case 'caught': {
        const points = scoreDebrisCatch(GameState.levelScore);
        refreshScore();
        player.vx = Math.sign(piece.vx || 1) * rules.playerKnockback;
        player.vy = -90;
        const spilled = Math.min(rules.canisterSpill, GameState.resources.canister.amount);
        if (spilled > 0) useCanister(spilled);
        spawnSparks(GameState.particles, piece.centerX, piece.centerY, SPARK_COLORS.caught, 12);
        spawnPopup(GameState.popups, piece.centerX, piece.centerY - 16, points, { text: `+${points} caught!` });
        playSound('pickup');
        shake('debrisCaught');
        recordAction(`Debris intercepted (+${points})${spilled > 0 ? `, ${Math.round(spilled)} water spilled` : ''}`);
        break;
      }

      case 'hit-plant': {
        const plant = event.pot.plant;
        plant.addWater(-rules.plantHydrationLoss);
        const lost = plant.setBack(rules.plantProgressLoss);
        spawnSparks(GameState.particles, piece.centerX, piece.centerY, SPARK_COLORS.hit, 14);
        spawnPopup(GameState.popups, event.pot.centerX, event.pot.y + 10, 0, {
          text: `−${rules.plantHydrationLoss} water${lost > 0 ? `, −${Math.round(lost)}% growth` : ''}`,
          color: POPUP_COLORS.loss,
        });
        playSound('hit');
        shake('debrisHit');
        recordAction(`Debris hit slot ${event.pot.slotIndex + 1}!`);
        break;
      }
    }
  }
}

// ---------- Environment ----------
const ENVIRONMENT_MESSAGES = {
  'flare-warning': '⚠ Solar flare incoming: close the Shield!',
  'flare-start': '☀ Solar flare!',
  'flare-end': 'Solar flare over',
};

function announceEnvironmentEvents(events) {
  for (const event of events) {
    const shielded = isSwitchOn(GameState, SWITCH_TYPES.SHIELD);
    if (event.type === 'switch-starved') {
      playSound('switch');
      recordAction(`${event.sw.label} shut off: battery empty`);
    } else if (event.type === 'flare-start' && shielded) {
      recordAction('☀ Solar flare blocked by the Shield');
    } else {
      recordAction(ENVIRONMENT_MESSAGES[event.type]);
    }
    if (event.type === 'flare-warning') playSound('warning');
    if (event.type === 'flare-start' && !shielded) shake('flare');
  }
}

/** E at a wall switch: flip it, explaining its trade-off. */
function toggleWallSwitch(sw) {
  if (!sw.on && !canTurnOn(sw.type)) {
    recordAction(`Battery too low to run the ${sw.label}`);
    return;
  }
  sw.toggle();
  playSound('switch');
  recordAction(SWITCH_MESSAGES[sw.type][sw.on ? 'on' : 'off']);
}

const SWITCH_MESSAGES = {
  [SWITCH_TYPES.HEATER]: {
    on: 'Heater ON: cold plants can grow (uses battery)',
    off: 'Heater OFF: ❄ plants stop growing',
  },
  [SWITCH_TYPES.VENT]: {
    on: 'Vent ON: no over-watering, but soil dries fast',
    off: 'Vent OFF: humid air, water lingers',
  },
  [SWITCH_TYPES.SHIELD]: {
    on: 'Shield CLOSED: flares blocked, no sunlight',
    off: 'Shield OPEN: free sunlight, exposed to flares',
  },
};

// ---------- Timer, sound and shake helpers ----------
/** Count down; tick every second in the final stretch. */
function tickTimer(dt) {
  const before = Math.ceil(GameState.timer);
  GameState.timer = Math.max(0, GameState.timer - timerStep(GameState, dt)); // dev panel can freeze it
  const after = Math.ceil(GameState.timer);
  if (after < before && after > 0 && after <= CONFIG.effects.timerTickBelow) playSound('tick');
}

function shake(kind) {
  const [magnitude, duration] = CONFIG.effects.shake[kind];
  addShake(GameState, magnitude, duration);
}

function toggleSound() {
  const nowMuted = toggleMute();
  if (!nowMuted) playSound('click');
  recordAction(nowMuted ? 'Sound muted (M)' : 'Sound on (M)');
}

// ---------- Lamp aiming ----------
/** Z / X swing the beam while held; a click points it at that spot. */
function aimLamp(dt, lamp) {
  const direction = Number(input.isDown('aimRight')) - Number(input.isDown('aimLeft'));
  if (direction !== 0) lamp.nudge(direction, dt);

  if (input.pointer.pressed) {
    const { x, y } = input.pointer;
    lamp.aimAt(x, y);
    GameState.feedback.click = { x, y, at: GameState.animTime }; // ripple where the beam is headed
  }
}

// ---------- Growth ----------
const STAGE_MESSAGES = {
  SPROUT: 'sprouted',
  GROWING: 'is growing',
  MATURE: 'is mature!',
};

/** Message for each stage change or death; stage changes also add to the score. */
function announceGrowthEvents(events) {
  for (const { pot, type, stage } of events) {
    const slot = `Slot ${pot.slotIndex + 1}`;
    const points = type === 'wilted'
      ? scoreWilt(GameState.levelScore)
      : scoreStage(GameState.levelScore, stage);
    refreshScore();
    spawnPopup(GameState.popups, pot.centerX, pot.y + 20, points);
    if (type === 'wilted') {
      playSound('wilt');
      shake('wilt');
    } else {
      playSound(stage === 'MATURE' ? 'mature' : 'grow');
      spawnGrowthBurst(GameState.particles, pot.centerX, pot.y + 30, stage);
    }
    recordAction(type === 'wilted'
      ? `${slot} wilted and died (${formatPoints(points)})`
      : `${slot} ${STAGE_MESSAGES[stage]} (${formatPoints(points)})`);
  }
}

// ---------- Resources ----------
/** Water recycler, lamp drain and battery regen. */
function applyResourceRules(dt, lamp) {
  const { lampDepleted } = updateResources(dt, { lampOn: lamp.on });
  if (lampDepleted) {
    lamp.on = false;
    recordAction('Lamp battery empty: lamp switched off');
  }
}

/** Tank gauge, dispenser stream and the canister in the farmer's hand. */
function syncResourceVisuals(player, tank) {
  const { water, canister } = GameState.resources;
  tank.level = fillRatio(water);
  tank.dispensing = GameState.fillingCanister;
  player.canisterFill = fillRatio(canister);
  // Plants sway harder while the vent blows air through the bay.
  const breeze = isSwitchOn(GameState, SWITCH_TYPES.VENT) ? 2.2 : 1;
  for (const pot of GameState.entities.pots) pot.breeze = breeze;
}

/**
 * E at the dispenser: start/stop filling the canister.   E at a pot: pour from the canister
 * (raises that plant's hydration).   Space: switch the grow lamp on/off.
 */
function handleResourceActions(dt, lamp) {
  if (GameState.fillingCanister) continueFilling(dt);

  if (input.wasPressed('interact')) {
    if (GameState.nearTank) toggleFilling();
    else if (GameState.nearbySwitch) toggleWallSwitch(GameState.nearbySwitch);
    else pourOn(GameState.nearbyPot);
  }

  if (input.wasPressed('useTool')) toggleLamp(lamp);
}

function toggleFilling() {
  if (GameState.fillingCanister) {
    stopFilling('Stopped filling');
  } else if (isCanisterFull()) {
    recordAction('Canister is already full');
  } else if (isSupplyEmpty()) {
    recordAction('Dispenser is empty');
  } else {
    GameState.fillingCanister = true;
    playSound('fill');
    recordAction('Filling canister…');
  }
}

/** Fill until the canister is full, the tank runs dry, or the player walks away. */
function continueFilling(dt) {
  if (!GameState.nearTank) {
    stopFilling('Moved away from the dispenser');
    return;
  }
  fillCanister(dt);
  if (isCanisterFull()) {
    playSound('pickup');
    stopFilling(`Canister full (${GameState.resources.canister.max})`);
  }
  else if (isSupplyEmpty()) stopFilling('Dispenser ran dry');
}

function stopFilling(message) {
  GameState.fillingCanister = false;
  recordAction(message);
}

/**
 * E at a pot: pour one measure from the carried canister.
 * Refused (nothing spent) when the plant is dead or full, a pour is still playing,
 * or the canister can't cover a full measure.
 */
function pourOn(pot) {
  if (!pot) {
    recordAction('Nothing in reach');
    return;
  }
  const { player } = GameState.entities;
  if (player.isPouring) return; // let the current pour finish

  const slot = pot.slotIndex + 1;
  const plant = pot.plant;
  if (plant.wilted) {
    recordAction(`Slot ${slot} has died: water can't save it`);
    return;
  }
  if (plant.hydration >= STAT_MAX) {
    recordAction(`Slot ${slot} is already fully watered`); // don't waste water
    return;
  }
  const cost = RESOURCE_RULES.canister.pourCost;
  if (!useCanister(cost)) {
    recordAction(describeEmptyCanister(cost));
    return;
  }

  const absorbed = plant.addWater(PLANT_RULES.hydrationPerPour);
  GameState.stats.pours += 1;
  pot.wateredAt = GameState.animTime; // flashes the hydration bar
  player.startPour(Math.sign(pot.centerX - player.centerX));
  spawnPour(GameState.particles, player.canisterSpout, potSoil(pot), PLANT_RULES);
  playSound('pour');

  // Whatever the plant couldn't absorb (hydration capped at 100) spilled: that water is wasted.
  const spilled = cost * (1 - absorbed / PLANT_RULES.hydrationPerPour);
  const penalty = scoreWaste(GameState.levelScore, spilled);
  if (spilled > 0) {
    refreshScore();
    if (penalty < 0) {
      spawnPopup(GameState.popups, pot.centerX, pot.y + 20, penalty, {
        text: `${formatPoints(penalty)} spilled`,
        color: POPUP_COLORS.waste,
      });
    }
    recordAction(`Watered slot ${slot}: ${Math.round(spilled)} water spilled over (${formatPoints(penalty)})`);
    return;
  }
  recordAction(`Watered slot ${slot}: hydration ${Math.round(plant.hydration)}% (−${cost} water)`);
}

function describeEmptyCanister(cost) {
  const left = GameState.resources.canister.amount;
  return left <= 0
    ? 'Canister empty: fill it at the dispenser'
    : `Canister has only ${Math.floor(left)} water (a pour needs ${cost})`;
}

/** Where droplets land: the soil surface at the top of the pot. */
function potSoil(pot) {
  return { x: pot.centerX, y: pot.y + pot.h - 27 };
}

function toggleLamp(lamp) {
  if (lamp.on) {
    lamp.on = false;
    recordAction('Lamp off: battery recharging');
  } else if (canUseLight(RESOURCE_RULES.light.minToSwitchOn)) {
    lamp.on = true;
    recordAction('Lamp on');
  } else {
    recordAction('Battery too low to switch the lamp on');
  }
}

/** Translate input actions into the plain controls object the Player expects. */
function readPlayerControls() {
  return {
    moveX: Number(input.isDown('moveRight')) - Number(input.isDown('moveLeft')),
    up: input.isDown('moveUp'),
    down: input.isDown('moveDown'),
  };
}

function recordAction(label) {
  GameState.feedback.lastAction = { label, at: GameState.animTime };
}

// ---------- Render ----------
/** Draw the current state. Never mutates game state. */
function render() {
  beginFrame(ctx); // logical 960×540 coordinates → device pixels
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  const inputView = input.snapshot();
  const sprites = getDrawList();
  const inWorld = GameState.current === STATES.PLAYING || GameState.current === STATES.PAUSED;

  switch (GameState.current) {
    case STATES.MENU:
      drawTitleMenu(ctx, GameState, inputView.pointer);
      break;
    case STATES.INSTRUCTIONS:
      drawInstructions(ctx, GameState, inputView.pointer);
      break;
    case STATES.TUTORIAL_INTRO:
      drawLevelIntro(ctx, GameState, inputView.pointer);
      break;
    // Layers: game scene (shakes) → HUD (steady) → (pause overlay) → transition → debug.
    case STATES.PLAYING:
      drawWorld(inputView, sprites);
      drawHUD(ctx, GameState, inputView.pointer);
      break;
    case STATES.PAUSED:
      drawWorld(inputView, sprites); // frozen game underneath
      drawHUD(ctx, GameState, inputView.pointer);
      ui.drawPauseOverlay(ctx);
      break;
    // Result screens: the finished level stays visible, dimmed, behind the panel.
    case STATES.LEVEL_COMPLETE:
    case STATES.WIN:
    case STATES.LOSE:
      drawWorld(inputView, sprites);
      drawResultScreen(ctx, GameState, inputView.pointer);
      break;
  }
  drawTransition(ctx, GameState, WIDTH, HEIGHT);

  if (inWorld && GameState.debug.showHitboxes) {
    ui.drawHitboxes(ctx, GameState, [...sprites, ...(GameState.debris?.active ?? [])]);
  }
  if (GameState.debug.show) ui.drawDebugPanel(ctx, GameState, loop.fps, inputView);
  drawDevPanel(ctx, GameState);
}

/** The game scene, offset by the current screen shake (the HUD is drawn separately, unshaken). */
function drawWorld(inputView, sprites) {
  const { offsetX, offsetY } = GameState.shake;
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ui.drawPlaying(ctx, GameState, inputView, sprites);
  ctx.restore();
  drawVignette(ctx, WIDTH, HEIGHT); // steady (not shaken), under the HUD
}

const loop = createLoop({ update, render });

// ---------- Flow actions ----------
function togglePause() {
  if (GameState.current === STATES.PLAYING) setState(STATES.PAUSED);
  else if (GameState.current === STATES.PAUSED) setState(STATES.PLAYING);
}

/**
 * Restart button / R key during play. loadLevel rebuilds the whole level from its
 * data (entities, resources, timer, hazards, debris schedule, tutorial, score,
 * effects), and nothing in the game uses setTimeout, so no stale timers survive.
 */
function restartLevel() {
  loadLevel(GameState.level);
  setState(STATES.PLAYING);
  recordAction('Level restarted');
}

// Auto-pause when the tab is hidden so the player doesn't lose time.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && GameState.current === STATES.PLAYING) setState(STATES.PAUSED);
});

loop.start();
