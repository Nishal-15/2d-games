/**
 * pot.js — the plant pot sprite that sits on a slot.
 * Owns position and collision box; the Plant inside owns its stats, stage art
 * and sway. Soil darkens as the plant's hydration rises.
 */
import { Sprite } from './sprite.js';
import { PLANT_STAGES, STAT_MAX, mixColor } from './plant.js';
import { THEME, fillInk, drawContactShadow } from './theme.js';

export const POT_WIDTH = 56;
export const POT_HEIGHT = 80; // full sprite: pot + room for the grown plant

const POT_BODY_HEIGHT = 30;

// Spritesheet frame per stage when real art is used.
const STAGE_FRAME = {
  [PLANT_STAGES.SEED]: 0,
  [PLANT_STAGES.SPROUT]: 1,
  [PLANT_STAGES.GROWING]: 2,
  [PLANT_STAGES.MATURE]: 3,
  [PLANT_STAGES.WILTED]: 4,
};

export class PlantPot extends Sprite {
  /** @param {{ plant?: import('./plant.js').Plant }} [options] */
  constructor(x, y, { plant = null } = {}) {
    super({ x, y, w: POT_WIDTH, h: POT_HEIGHT, color: THEME.pot, imageKey: 'plantPot' });
    this.plant = plant;
    this.slotIndex = -1;         // set by levels.js
    this.wateredAt = -Infinity;  // GameState.animTime of the last pour (UI flash)
    this.lightIntensity = 0;     // lamp light reaching this pot, 0..1 (set by growth.js)
    this.breeze = 1;             // sway strength multiplier (the vent blows harder)
  }

  /** With a spritesheet, one frame per stage. */
  get frame() {
    return this.plant ? STAGE_FRAME[this.plant.stage] : 0;
  }

  update(dt) {
    super.update(dt);
    this.plant?.update(dt);
  }

  draw(ctx) {
    if (!this.visible) return;
    drawContactShadow(ctx, this.centerX, this.y + this.h, this.w - 6); // kept with image art too
    super.draw(ctx);
  }

  drawShape(ctx) {
    const potTop = this.y + this.h - POT_BODY_HEIGHT;
    this.drawPot(ctx, potTop);
    this.plant?.draw(ctx, this.centerX, potTop + 3, this.breeze);
  }

  /** Terracotta pot: tapered body with a shade band, a lighter rim, and soil. */
  drawPot(ctx, top) {
    const { x, w } = this;
    const bottom = top + POT_BODY_HEIGHT;

    ctx.beginPath();
    ctx.moveTo(x + 4, top + 6);
    ctx.lineTo(x + w - 4, top + 6);
    ctx.lineTo(x + w - 10, bottom);
    ctx.lineTo(x + 10, bottom);
    ctx.closePath();
    fillInk(ctx, THEME.pot);

    // Right-side shade and a band, for a little volume.
    ctx.fillStyle = THEME.potDark;
    ctx.beginPath();
    ctx.moveTo(x + w - 16, top + 7);
    ctx.lineTo(x + w - 5, top + 7);
    ctx.lineTo(x + w - 10.5, bottom - 1);
    ctx.lineTo(x + w - 19, bottom - 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x + 9, top + 16, w - 18, 3);

    ctx.beginPath();
    ctx.roundRect(x, top, w, 8, 3);
    fillInk(ctx, THEME.potLight);

    const wetness = this.plant ? this.plant.hydration / STAT_MAX : 0;
    ctx.fillStyle = mixColor(THEME.soilDry, THEME.soilWet, wetness);
    ctx.beginPath();
    ctx.ellipse(this.centerX, top + 3, w / 2 - 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
