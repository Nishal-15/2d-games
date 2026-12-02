/**
 * switches.js — wall-mounted lever switches (heater, vent, shade shield).
 * The sprite only knows on/off and how to draw itself; what a switch does lives
 * in environment.js. Interact with E (handled in game.js).
 */
import { Sprite } from './sprite.js';
import { FLOOR_Y } from './config.js';
import { THEME, fillInk, drawGlow } from './theme.js';

export const SWITCH_TYPES = Object.freeze({
  HEATER: 'heater',
  VENT: 'vent',
  SHIELD: 'shield',
});

const SIZE = { w: 34, h: 50, aboveFloor: 14 };
const FLIP_SPEED = 8; // lever angle easing per second

const COLORS = {
  plate: THEME.metalDark,
  plateEdge: THEME.metal,
  slot: THEME.spaceDeep,
  handle: THEME.metalShine,
  knobOn: THEME.good,
  knobOff: THEME.bad,
  label: THEME.text,
};

/** Little icon per switch type, drawn on the plate. */
const ICONS = {
  [SWITCH_TYPES.HEATER]: '♨',
  [SWITCH_TYPES.VENT]: '≋',
  [SWITCH_TYPES.SHIELD]: '◐',
};

export class WallSwitch extends Sprite {
  /** @param {{ id, type, label, x, startsOn }} data  from the level's `switches` list */
  constructor(data) {
    super({
      x: data.x - SIZE.w / 2,
      y: FLOOR_Y - SIZE.aboveFloor - SIZE.h,
      w: SIZE.w,
      h: SIZE.h,
      color: COLORS.plate,
      imageKey: null,
    });
    this.id = data.id;
    this.type = data.type;
    this.label = data.label;
    this.on = Boolean(data.startsOn);
    this.leverPosition = this.on ? 1 : 0; // eases toward 1 (up) / 0 (down) for the flip animation
  }

  toggle() {
    this.on = !this.on;
    return this.on;
  }

  update(dt) {
    super.update(dt);
    const target = this.on ? 1 : 0;
    const step = FLIP_SPEED * dt;
    const delta = target - this.leverPosition;
    this.leverPosition += Math.abs(delta) <= step ? delta : Math.sign(delta) * step;
  }

  drawShape(ctx) {
    const { x, y, w, h } = this;

    // Wall plate (ink-outlined, lighter top edge) with a screw in each corner.
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    fillInk(ctx, COLORS.plate);
    ctx.fillStyle = COLORS.plateEdge;
    ctx.fillRect(x + 3, y + 2, w - 6, 2);
    for (const [sx, sy] of [[4, 4], [w - 4, 4], [4, h - 4], [w - 4, h - 4]]) {
      ctx.fillRect(x + sx - 1, y + sy - 1, 2, 2);
    }

    // Lever slot and handle: up = ON, down = OFF.
    const pivotX = x + w / 2;
    const pivotY = y + h / 2 + 4;
    ctx.fillStyle = COLORS.slot;
    ctx.fillRect(pivotX - 3, pivotY - 14, 6, 28);

    // Handle points up-right when ON, down-right when OFF.
    const angle = Math.PI / 4 + (1 - this.leverPosition) * (Math.PI / 2);
    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(angle);
    ctx.lineCap = 'round';
    for (const [color, width] of [[THEME.ink, 5], [COLORS.handle, 3]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -14);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, -15, 4, 0, Math.PI * 2);
    fillInk(ctx, this.on ? COLORS.knobOn : COLORS.knobOff, 1.5);
    ctx.restore();

    // Status light at the top of the plate, glowing while ON.
    const light = this.on ? COLORS.knobOn : COLORS.knobOff;
    drawGlow(ctx, x + w / 2, y + 7, this.on ? 14 : 8, light, this.on ? 0.7 : 0.3);
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 7, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Icon + label above the plate.
    ctx.fillStyle = COLORS.label;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = 'bold 9px ui-monospace, Consolas, monospace';
    ctx.fillText(`${ICONS[this.type] ?? ''} ${this.label.toUpperCase()}`, x + w / 2, y - 3);
  }
}
