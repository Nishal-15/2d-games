/**
 * plant.js — the Plant: growth stage, hydration, light exposure and growth progress,
 * plus distinct procedural art for every stage.
 *
 * Life cycle:  SEED → SPROUT → GROWING → MATURE        (driven by `progress`, 0-100)
 *              any stage can become WILTED (dead)     (a flag on top of the growth stage)
 *
 * The stage is derived from `progress` (see STAGE_PROGRESS), so there is one number
 * to change and the stage can never disagree with it. A wilted plant keeps its
 * progress, so it draws as a wilted version of whatever size it had reached.
 *
 * This class only stores and draws. The rules that change hydration, light and
 * progress over time live in growth.js.
 */
import { THEME, fillInk, drawGlow } from './theme.js';

export const PLANT_STAGES = Object.freeze({
  SEED: 'SEED',
  SPROUT: 'SPROUT',
  GROWING: 'GROWING',
  MATURE: 'MATURE',
  WILTED: 'WILTED',
});
const { SEED, SPROUT, GROWING, MATURE, WILTED } = PLANT_STAGES;

/** Progress (0-100) at which each growth stage begins. */
export const STAGE_PROGRESS = Object.freeze({ [SEED]: 0, [SPROUT]: 25, [GROWING]: 60, [MATURE]: 100 });
const GROWTH_ORDER = [SEED, SPROUT, GROWING, MATURE];

export const STAT_MAX = 100; // hydration, light and progress all run 0-100

export class Plant {
  /**
   * @param {object} [options]
   * @param {string} [options.stage]      starting stage (progress is set to that stage's threshold)
   * @param {number} [options.progress]   0-100, overrides the stage threshold
   * @param {number} [options.hydration]  0-100
   * @param {number} [options.light]      0-100 light exposure
   * @param {boolean} [options.coldSensitive]  only grows while the heater is on (in cold levels)
   */
  constructor({ stage = SEED, progress, hydration = 60, light = 0, coldSensitive = false } = {}) {
    if (!(stage in PLANT_STAGES)) throw new Error(`[plant] Unknown stage "${stage}"`);
    this.wilted = stage === WILTED;
    // A plant created wilted is drawn as a wilted GROWING-size plant unless progress says otherwise.
    this.progress = clampStat(progress ?? STAGE_PROGRESS[this.wilted ? GROWING : stage]);
    this.hydration = clampStat(hydration);
    this.light = clampStat(light);
    this.coldSensitive = coldSensitive;
    this.time = Math.random() * 10; // drives sparkle / idle motion; random so plants differ
    this.swayPhase = Math.random() * Math.PI * 2; // visual only: neighbours don't sway in lockstep

    // Written by growth.js each frame (kept here so UI can read them).
    this.dryTime = 0;       // seconds spent at 0 hydration
    this.growthRate = 0;    // current progress per second
    this.condition = null;  // a growth.js CONDITIONS value
  }

  // ---------- Stage ----------
  /** Stage from progress alone, ignoring wilting. */
  get growthStage() {
    for (let i = GROWTH_ORDER.length - 1; i >= 0; i--) {
      if (this.progress >= STAGE_PROGRESS[GROWTH_ORDER[i]]) return GROWTH_ORDER[i];
    }
    return SEED;
  }

  /** The visible stage: WILTED overrides the growth stage. */
  get stage() {
    return this.wilted ? WILTED : this.growthStage;
  }

  get isMature() {
    return this.stage === MATURE;
  }

  // ---------- Changes ----------
  /** @returns {number} hydration actually added (capped at 100) */
  addWater(amount) {
    const before = this.hydration;
    this.hydration = clampStat(before + amount);
    return this.hydration - before;
  }

  /** @returns {number} light exposure actually added (capped at 100) */
  addLight(amount) {
    const before = this.light;
    this.light = clampStat(before + amount);
    return this.light - before;
  }

  /**
   * Advance growth progress. Wilted plants don't grow.
   * @returns {string[]} every stage entered by this step, in order (usually 0 or 1,
   *          but a big step can cross two — each must still award its points)
   */
  grow(amount) {
    if (this.wilted) return [];
    const before = this.progress;
    this.progress = clampStat(this.progress + amount);
    return GROWTH_ORDER.filter((stage) => STAGE_PROGRESS[stage] > before && STAGE_PROGRESS[stage] <= this.progress);
  }

  /**
   * Knock growth back by `amount`, but never below the start of the current stage
   * (damage slows a plant down; it doesn't un-sprout it).
   * @returns {number} progress actually lost
   */
  setBack(amount) {
    const floor = STAGE_PROGRESS[this.growthStage];
    const before = this.progress;
    this.progress = Math.max(floor, before - amount);
    return before - this.progress;
  }

  /** Wilting is death: permanent, and the plant stops growing. */
  wilt() {
    this.wilted = true;
  }

  update(dt) {
    this.time += dt;
  }

  // ---------- Drawing ----------
  /**
   * Draw the plant growing out of the soil at (x, soilY).
   * The stem sways smoothly (bigger plants sway more, wilted ones hang limp);
   * `breeze` scales the motion, e.g. while the vent blows.
   */
  draw(ctx, x, soilY, breeze = 1) {
    const health = this.hydration / STAT_MAX; // thirsty plants look yellower
    const look = {
      stem: mixColor(THEME.stemDry, THEME.stem, health),
      leaf: mixColor(THEME.leafDry, THEME.leaf, health),
      leafShade: mixColor(THEME.wilt, THEME.leafDark, health),
      leafLight: mixColor(THEME.leafDry, THEME.leafLight, health),
      flutter: (i) => Math.sin(this.time * (2.6 + breeze) + this.swayPhase + i * 1.3) * 0.12 * breeze,
    };
    const amplitude = SWAY_AMPLITUDE[this.stage] * breeze;
    const sway = Math.sin(this.time * 1.7 + this.swayPhase) * amplitude
      + Math.sin(this.time * 3.1 + this.swayPhase * 2) * amplitude * 0.3; // two waves = organic motion

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    switch (this.stage) {
      case SEED: drawSeed(ctx, x, soilY); break;
      case SPROUT: drawSprout(ctx, x, soilY, sway, look); break;
      case GROWING: drawGrowing(ctx, x, soilY, sway, look); break;
      case MATURE: drawMature(ctx, x, soilY, sway, look, this.time); break;
      case WILTED: drawWilted(ctx, x, soilY, this.growthStage, sway); break;
    }
    ctx.restore();
  }
}

// How far (px) the stem tip sways per stage.
const SWAY_AMPLITUDE = { [SEED]: 0, [SPROUT]: 1.5, [GROWING]: 2.5, [MATURE]: 3.2, [WILTED]: 0.5 };

// ---------- Stage art (flat vector, ink-outlined) ----------
/** Half-buried seed on a small mound, with a crack line. */
function drawSeed(ctx, x, y) {
  ctx.fillStyle = THEME.soilWet;
  ctx.beginPath();
  ctx.ellipse(x, y, 11, 4.5, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(x, y - 3, 5, 3.4, -0.35, 0, Math.PI * 2);
  fillInk(ctx, THEME.seed, 1.5);

  ctx.strokeStyle = THEME.wiltDark;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 2, y - 4.5);
  ctx.lineTo(x + 2, y - 2);
  ctx.stroke();
}

/** Short curved stem with two round seed-leaves. */
function drawSprout(ctx, x, y, sway, look) {
  const tip = drawStem(ctx, x, y, 17, sway, look.stem, 3);
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(tip.x + dir * 5.5, tip.y + 1, 5.5, 3.6, dir * -0.5 + look.flutter(dir), 0, Math.PI * 2);
    fillInk(ctx, look.leaf, 1.5);
  }
}

/** Taller stem, two leaf pairs and a closed teal bud. */
function drawGrowing(ctx, x, y, sway, look) {
  const tip = drawStem(ctx, x, y, 35, sway, look.stem, 3.5);
  drawLeafPair(ctx, x + sway * 0.3, y - 12, 10, look, 0);
  drawLeafPair(ctx, x + sway * 0.7, y - 25, 8.5, look, 1);

  ctx.beginPath();
  ctx.ellipse(tip.x, tip.y - 5, 4, 6.5, sway * 0.05, 0, Math.PI * 2);
  fillInk(ctx, THEME.bud, 1.5);
  ctx.fillStyle = THEME.leafDark; // sepals
  ctx.beginPath();
  ctx.ellipse(tip.x, tip.y, 4.5, 2.5, 0, 0, Math.PI);
  ctx.fill();
}

/** Full plant: three leaf pairs and a glowing bloom with orbiting sparkles. */
function drawMature(ctx, x, y, sway, look, time) {
  const tip = drawStem(ctx, x, y, 46, sway, look.stem, 3.5);
  drawLeafPair(ctx, x + sway * 0.2, y - 12, 11, look, 0);
  drawLeafPair(ctx, x + sway * 0.5, y - 24, 10, look, 1);
  drawLeafPair(ctx, x + sway * 0.8, y - 35, 8, look, 2);
  drawBloom(ctx, tip.x, tip.y - 2, time);

  ctx.fillStyle = THEME.bloomLight;
  for (let i = 0; i < 3; i++) {
    const angle = time * 1.5 + (i * Math.PI * 2) / 3;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 4 + i);
    ctx.fillRect(tip.x + Math.cos(angle) * 14 - 1, tip.y - 2 + Math.sin(angle) * 10 - 1, 2, 2);
  }
  ctx.globalAlpha = 1;
}

/** Drooping brown version of whatever size the plant had reached. */
function drawWilted(ctx, x, y, growthStage, sway) {
  if (growthStage === SEED) {
    ctx.beginPath();
    ctx.ellipse(x, y - 1.5, 5, 1.8, 0.15, 0, Math.PI * 2); // shriveled, flattened seed
    fillInk(ctx, THEME.wiltDark, 1.5);
    return;
  }

  const height = { [SPROUT]: 16, [GROWING]: 34, [MATURE]: 46 }[growthStage];
  const tipX = x + height * 0.5 + sway;
  const tipY = y - height * 0.35;

  // Stem rises, then flops over to the right (ink underlay keeps it readable).
  for (const [color, width] of [[THEME.ink, 5], [THEME.wilt, 2.8]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x, y - height * 0.95, tipX, tipY);
    ctx.stroke();
  }

  // Leaves hang straight down from the stem.
  const leafCount = growthStage === SPROUT ? 1 : growthStage === GROWING ? 2 : 3;
  for (let i = 1; i <= leafCount; i++) {
    const t = i / (leafCount + 1);
    const lx = x + (tipX - x) * t * t;
    const ly = y - height * 0.7 * Math.sin(Math.PI * t * 0.9);
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(lx + dir * 3, ly + 5, 2.6, 6, dir * 0.25, 0, Math.PI * 2);
      fillInk(ctx, THEME.wilt, 1.2);
    }
  }

  if (growthStage !== SPROUT) {
    ctx.beginPath(); // dull, drooping bud / bloom
    ctx.ellipse(tipX + 1, tipY + 4, 3.6, 5, 0.4, 0, Math.PI * 2);
    fillInk(ctx, THEME.wiltDark, 1.2);
  }
}

// ---------- Shared parts ----------
/** Gently curved stem with an ink underlay; returns its tip position. */
function drawStem(ctx, x, baseY, length, sway, color, width) {
  const tip = { x: x + sway, y: baseY - length };
  for (const [stroke, w] of [[THEME.ink, width + 2], [color, width]]) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x, baseY - length / 2, tip.x, tip.y);
    ctx.stroke();
  }
  return tip;
}

/** Two leaves with a lighter top-half highlight and a center vein; they flutter. */
function drawLeafPair(ctx, x, y, size, look, index) {
  for (const dir of [-1, 1]) {
    const angle = dir * -0.45 + look.flutter(index * 2 + (dir > 0 ? 1 : 0));
    const cx = x + dir * size * 0.65;
    ctx.beginPath();
    ctx.ellipse(cx, y, size, size * 0.44, angle, 0, Math.PI * 2);
    fillInk(ctx, look.leaf, 1.5);

    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(angle);
    ctx.fillStyle = look.leafLight; // highlight on the upper half
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.12, size * 0.75, size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = look.leafShade; // vein
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-size * 0.8, 0);
    ctx.lineTo(size * 0.8, 0);
    ctx.stroke();
    ctx.restore();
  }
}

/** Alien bloom: soft bloom-light halo, ink-outlined petals, bright core. */
function drawBloom(ctx, x, y, time) {
  drawGlow(ctx, x, y, 26, THEME.bloom, 0.45 + 0.1 * Math.sin(time * 3));
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + time * 0.3;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(angle) * 5, y + Math.sin(angle) * 5, 5, 3.2, angle, 0, Math.PI * 2);
    fillInk(ctx, THEME.bloom, 1.2);
  }
  ctx.beginPath();
  ctx.arc(x, y, 3.2, 0, Math.PI * 2);
  fillInk(ctx, THEME.bloomLight, 1.2);
}

// ---------- Helpers ----------
function clampStat(value) {
  return Math.max(0, Math.min(STAT_MAX, value));
}

/** Blend two #rrggbb colors; t = 0 gives `from`, 1 gives `to`. */
export function mixColor(from, to, t) {
  const amount = Math.max(0, Math.min(1, t));
  const a = parseInt(from.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const channel = (shift) => Math.round(((a >> shift) & 255) + ((((b >> shift) & 255) - ((a >> shift) & 255)) * amount));
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}
