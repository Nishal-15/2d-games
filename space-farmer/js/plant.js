/**
 * plant.js — a plant pot sprite with four visual growth stages.
 * Appearance only for now. Growth rules (light/water needs) come later.
 */
import { Sprite } from './sprite.js';
import { Animation } from './animation.js';

export const MAX_STAGE = 3; // 0 seed, 1 sprout, 2 leafy, 3 mature bloom
export const POT_WIDTH = 56;
export const POT_HEIGHT = 80; // full sprite: pot + room for the grown plant

const POT_BODY_HEIGHT = 30;
const SWAY = [0, 1, 0, -1]; // stem-tip offset per animation frame

const COLORS = {
  pot: '#b86b3d',
  rim: '#d4834f',
  potStripe: '#9a5530',
  soil: '#4a2f1f',
  seed: '#c9a26b',
  stem: '#4fd16f',
  leaf: '#3fbf5f',
  bloom: '#7dfcff',
  bloomCore: '#ffffff',
};

export class PlantPot extends Sprite {
  constructor(x, y, { stage = 0 } = {}) {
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
    this.stage = stage;
  }

  /** With a spritesheet, one frame per growth stage. */
  get frame() {
    return this.stage;
  }

  drawShape(ctx) {
    const potTop = this.y + this.h - POT_BODY_HEIGHT;
    this.drawPot(ctx, potTop);
    this.drawPlant(ctx, this.centerX, potTop + 3);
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

    ctx.fillStyle = COLORS.soil;
    ctx.beginPath();
    ctx.ellipse(this.centerX, top + 3, w / 2 - 5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPlant(ctx, baseX, baseY) {
    const sway = SWAY[this.animation.frame];

    switch (this.stage) {
      case 0:
        ctx.fillStyle = COLORS.seed;
        ctx.beginPath();
        ctx.ellipse(baseX, baseY - 1, 3, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 1:
        drawStem(ctx, baseX, baseY, 14, sway);
        drawLeafPair(ctx, baseX + sway, baseY - 12, 6);
        break;
      case 2:
        drawStem(ctx, baseX, baseY, 30, sway);
        drawLeafPair(ctx, baseX + sway * 0.3, baseY - 12, 9);
        drawLeafPair(ctx, baseX + sway * 0.8, baseY - 25, 8);
        break;
      default: {
        drawStem(ctx, baseX, baseY, 44, sway);
        drawLeafPair(ctx, baseX + sway * 0.2, baseY - 12, 10);
        drawLeafPair(ctx, baseX + sway * 0.5, baseY - 24, 10);
        drawLeafPair(ctx, baseX + sway * 0.8, baseY - 35, 8);
        drawBloom(ctx, baseX + sway, baseY - 46);
      }
    }
  }
}

// ---------- Procedural plant parts ----------
function drawStem(ctx, x, baseY, length, sway) {
  ctx.strokeStyle = COLORS.stem;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x, baseY - length / 2, x + sway, baseY - length);
  ctx.stroke();
}

function drawLeafPair(ctx, x, y, size) {
  ctx.fillStyle = COLORS.leaf;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + dir * size * 0.65, y, size, size * 0.42, dir * -0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Alien bloom with a soft glow: the "mature" marker. */
function drawBloom(ctx, x, y) {
  ctx.save();
  ctx.shadowColor = COLORS.bloom;
  ctx.shadowBlur = 14;
  ctx.fillStyle = COLORS.bloom;
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(angle) * 5, y + Math.sin(angle) * 5, 4.5, 3, angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.bloomCore;
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
