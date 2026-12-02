/**
 * pot.js — the plant pot sprite that sits on a slot.
 * Owns position, collision box and sway animation; the Plant inside owns its
 * stats and stage art. Soil darkens as the plant's hydration rises.
 */
import { Sprite } from './sprite.js';
import { Animation } from './animation.js';
import { PLANT_STAGES, STAT_MAX, mixColor } from './plant.js';

export const POT_WIDTH = 56;
export const POT_HEIGHT = 80; // full sprite: pot + room for the grown plant

const POT_BODY_HEIGHT = 30;
const SWAY = [0, 1, 0, -1]; // stem-tip offset per animation frame

// Spritesheet frame per stage when real art is used.
const STAGE_FRAME = {
  [PLANT_STAGES.SEED]: 0,
  [PLANT_STAGES.SPROUT]: 1,
  [PLANT_STAGES.GROWING]: 2,
  [PLANT_STAGES.MATURE]: 3,
  [PLANT_STAGES.WILTED]: 4,
};

const COLORS = {
  pot: '#b86b3d',
  rim: '#d4834f',
  potStripe: '#9a5530',
  soilDry: '#6b4a32',
  soilWet: '#2a1a10',
};

export class PlantPot extends Sprite {
  /** @param {{ plant?: import('./plant.js').Plant }} [options] */
  constructor(x, y, { plant = null } = {}) {
    super({
      x,
      y,
      w: POT_WIDTH,
      h: POT_HEIGHT,
      color: COLORS.pot,
      imageKey: 'plantPot',
      // Random start so a row of plants doesn't sway in lockstep.
      animation: new Animation({ frames: SWAY.length, fps: 3, startTime: Math.random() * 2 }),
    });
    this.plant = plant;
    this.slotIndex = -1;         // set by levels.js
    this.wateredAt = -Infinity;  // GameState.animTime of the last pour (UI flash)
    this.lightIntensity = 0;     // lamp light reaching this pot, 0..1 (set by growth.js)
  }

  /** With a spritesheet, one frame per stage. */
  get frame() {
    return this.plant ? STAGE_FRAME[this.plant.stage] : 0;
  }

  update(dt) {
    super.update(dt);
    this.plant?.update(dt);
  }

  drawShape(ctx) {
    const potTop = this.y + this.h - POT_BODY_HEIGHT;
    this.drawPot(ctx, potTop);
    this.plant?.draw(ctx, this.centerX, potTop + 3, SWAY[this.animation.frame]);
  }

  drawPot(ctx, top) {
    const { x, w } = this;

    ctx.fillStyle = COLORS.pot;
    ctx.beginPath();
    ctx.moveTo(x + 4, top + 6);
    ctx.lineTo(x + w - 4, top + 6);
    ctx.lineTo(x + w - 10, top + POT_BODY_HEIGHT);
    ctx.lineTo(x + 10, top + POT_BODY_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = COLORS.potStripe;
    ctx.fillRect(x + 9, top + 16, w - 18, 3);

    ctx.fillStyle = COLORS.rim;
    ctx.beginPath();
    ctx.roundRect(x, top, w, 8, 3);
    ctx.fill();

    const wetness = this.plant ? this.plant.hydration / STAT_MAX : 0;
    ctx.fillStyle = mixColor(COLORS.soilDry, COLORS.soilWet, wetness);
    ctx.beginPath();
    ctx.ellipse(this.centerX, top + 3, w / 2 - 5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
