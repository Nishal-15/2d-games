/**
 * player.js — the farmer sprite.
 * Phase 5: appearance + idle animation. Movement and interaction come later.
 */
import { Sprite } from './sprite.js';
import { Animation } from './animation.js';

const SUIT = '#e8ecff';
const SUIT_SHADE = '#9aa3c7';
const VISOR = '#1d2a5c';
const ACCENT = '#5dffa0';
const BOOTS = '#3a4170';
const OUTLINE = '#0a0c1f';

export class Farmer extends Sprite {
  constructor(x, y) {
    super({
      x,
      y,
      w: 36,
      h: 56,
      color: SUIT,
      imageKey: 'farmer',
      animation: new Animation({ frames: 2, fps: 2 }), // idle breathing bob
      hitbox: { x: 6, y: 28, w: 24, h: 28 },          // body + feet, not the helmet
    });
    this.facing = 1; // 1 = right, -1 = left
  }

  /** Drawn around the sprite's horizontal center so flipping is a single scale(). */
  drawShape(ctx) {
    const bob = this.frame === 1 ? 1 : 0;

    ctx.save();
    ctx.translate(this.centerX, this.y);
    ctx.scale(this.facing, 1);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;

    // Legs and boots (don't bob).
    ctx.fillStyle = SUIT_SHADE;
    ctx.fillRect(-11, 42, 9, 10);
    ctx.fillRect(2, 42, 9, 10);
    ctx.fillStyle = BOOTS;
    ctx.fillRect(-12, 51, 11, 5);
    ctx.fillRect(1, 51, 11, 5);

    ctx.translate(0, bob);

    // Backpack (oxygen + water pack).
    ctx.fillStyle = SUIT_SHADE;
    ctx.beginPath();
    ctx.roundRect(-18, 22, 9, 18, 3);
    ctx.fill();
    ctx.stroke();

    // Torso with belt stripe.
    ctx.fillStyle = SUIT;
    ctx.beginPath();
    ctx.roundRect(-12, 22, 24, 23, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ACCENT;
    ctx.fillRect(-12, 36, 24, 3);

    // Front arm.
    ctx.fillStyle = SUIT_SHADE;
    ctx.beginPath();
    ctx.roundRect(7, 25, 7, 14, 3);
    ctx.fill();

    // Helmet, visor and glint.
    ctx.fillStyle = SUIT;
    ctx.beginPath();
    ctx.arc(0, 13, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = VISOR;
    ctx.beginPath();
    ctx.roundRect(0, 7, 12, 11, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(7, 9, 3, 2);

    // Antenna.
    ctx.strokeStyle = SUIT_SHADE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, 2);
    ctx.lineTo(-9, -5);
    ctx.stroke();
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.arc(-9, -6, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
