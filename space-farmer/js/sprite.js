/**
 * sprite.js — base class for everything drawn in the world.
 *
 * draw() uses the loaded image for `imageKey` if there is one, otherwise it calls
 * drawShape(), which subclasses override with procedural canvas art.
 * getBounds() returns the collision box (the full sprite unless a `hitbox` is given).
 */
import { getAsset } from './assets.js';
import { drawSheetFrame } from './animation.js';

export class Sprite {
  /**
   * @param {object} options
   * @param {number} options.x  top-left, canvas pixels
   * @param {number} options.y
   * @param {number} options.w
   * @param {number} options.h
   * @param {string} [options.color]      fill for the default box / fallback
   * @param {string} [options.imageKey]   key into ASSET_MANIFEST
   * @param {import('./animation.js').Animation} [options.animation]
   * @param {{x:number,y:number,w:number,h:number}} [options.hitbox]  collision box relative to x, y
   * @param {boolean} [options.solid]  blocks the player's movement
   */
  constructor({ x = 0, y = 0, w = 32, h = 32, color = '#ff00ff', imageKey = null, animation = null, hitbox = null, solid = false }) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.color = color;
    this.imageKey = imageKey;
    this.animation = animation;
    this.hitbox = hitbox;
    this.solid = solid;
    this.visible = true;
  }

  update(dt) {
    this.animation?.update(dt);
  }

  /** Frame to show: the animation's frame by default. Subclasses may override. */
  get frame() {
    return this.animation?.frame ?? 0;
  }

  draw(ctx) {
    if (!this.visible) return;
    const asset = this.imageKey ? getAsset(this.imageKey) : null;
    if (asset) {
      drawSheetFrame(ctx, asset.image, asset.sheet, this.frame, this.x, this.y, this.w, this.h);
    } else {
      this.drawShape(ctx);
    }
  }

  /** Procedural art. The base version is a plain colored box. */
  drawShape(ctx) {
    ctx.fillStyle = this.color;
    ctx.fillRect(this.x, this.y, this.w, this.h);
  }

  /** Axis-aligned collision box in canvas pixels. */
  getBounds() {
    const box = this.hitbox ?? { x: 0, y: 0, w: this.w, h: this.h };
    const left = this.x + box.x;
    const top = this.y + box.y;
    return {
      x: left,
      y: top,
      w: box.w,
      h: box.h,
      left,
      top,
      right: left + box.w,
      bottom: top + box.h,
    };
  }

  get centerX() {
    return this.x + this.w / 2;
  }

  get centerY() {
    return this.y + this.h / 2;
  }
}
